// Every wording a draft can say, read from its own code (Spec 48 FR-48-7). A read of the draft records only the wording
// that shows in the state it reads; the logic holds the others. So every place the code chooses between words (a ternary,
// a `||`/`??`/`&&` fallback, an `if`, a template `sc-if` holding fixed words) is listed with all its sides, a part the code
// fills in at run time written `%s`. Read from the syntax tree, never run: a side no click or state reaches is read like any
// other, and no shop, price or state is assumed.
//
// Two readers use the list:
// - part-look's mode rules (lib/part-look-modes.mjs): a setting pair told apart by an amount (an "away from free delivery"
//   sentence and its "unlocked" one) takes the side the read did not show from the draft's own condition.
// - the wording report (`wordingReport`, printed by site-run and wordings.mjs): every side is held by a saved value, said by
//   a placed block itself (lib/block-wordings.mjs), or listed as a wording that would be missing, so none is dropped without
//   saying so.
import fs from 'node:fs';
import path from 'node:path';
import { loadDraft, resolveName, snippet } from './intake-ast.mjs';
import { blockWords } from './block-wordings.mjs';

const DEPTH = 3;
const SIDES_MAX = 12;
export const HOLE = '%s';
// Strings the logic holds that no visitor reads: CSS values, addresses, asset paths, tokens and code words.
const NOT_WORDS = /^(#|rgb|hsl|var\(|url\(|translate|rotate|scale|calc\(|cubic|assets\/|https?:|data:|\.|\/|M\d)|\d(px|%|s|ms|em|rem|vh|vw|deg)\b|^(none|flex|block|grid|auto|hidden|visible|center|solid|dashed|transparent|pointer|default|absolute|relative|fixed|sticky|inherit|normal|bold|row|column|wrap|nowrap|uppercase|underline|smooth|instant|true|false|page|date|step|location)$|^[a-z]+([-_:][a-z0-9]+)+$|^[a-z]{1,3}$/i;

export const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
// Words compared as a reader compares them: a curly apostrophe is a straight one.
const loose = ( s ) => squash( s ).replace( /[‘’]/g, "'" );
const literalLetters = ( s ) => squash( s ).split( HOLE ).join( '' ).replace( /[^\p{L}]/gu, '' );
// A CSS value however many parts it has (`0 0 auto`, a zero shadow in `currentColor`): every part, its functions taken out,
// is a number with or without a unit, or a CSS keyword.
const CSS_PART = /^(?:-?\d*\.?\d+(?:px|em|rem|%|s|ms|vh|vw|deg|fr)?|auto|none|inherit|initial|unset|currentcolor|inset|transparent|solid|dashed|px|em|rem|[,/+*-])$/i;
const CSS_CALL = /\b(?:var|calc|min|max|clamp|minmax|repeat|fit-content|rgba?|hsla?|url|cubic-bezier|(?:translate|scale|rotate)[xyz3d]{0,2}|(?:repeating-)?(?:linear|radial|conic)-gradient)\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/gi;
const cssValue = ( t ) => t.replace( CSS_CALL, ' 0 ' ).split( /[\s,]+/ ).filter( Boolean ).every( ( part ) => CSS_PART.test( part ) );
export const isWords = ( s ) => {
	const t = squash( String( s ?? '' ).split( HOLE ).join( ' ' ) );
	return /\p{L}{2}/u.test( t ) && ! NOT_WORDS.test( t ) && ! cssValue( t ) && ( /\s/.test( t ) || /^\p{Lu}/u.test( t ) );
};

const joins = ( a, b ) => a.flatMap( ( x ) => b.map( ( y ) => `${ x }${ y }` ) ).slice( 0, SIDES_MAX );
const either = ( ...lists ) => [ ...new Set( lists.flat() ) ].slice( 0, SIDES_MAX );
const chooses = ( n ) => 'ConditionalExpression' === n?.type || 'LogicalExpression' === n?.type;
const concat = ( n ) => ( 'BinaryExpression' === n?.type && '+' === n.operator ) || 'TemplateLiteral' === n?.type;

// Every string an expression can be: its sides where it chooses, joined where it concatenates, `%s` for what only the run knows.
export function sidesOf( idx, node, depth = 0 ) {
	switch ( node?.type ) {
		case 'StringLiteral':
		case 'NumericLiteral':
			return [ String( node.value ) ];
		case 'TemplateLiteral':
			return node.quasis.reduce( ( out, q, i ) => {
				const text = joins( out, [ q.value.cooked ?? '' ] );
				return i < node.expressions.length ? joins( text, sidesOf( idx, node.expressions[ i ], depth ) ) : text;
			}, [ '' ] );
		case 'BinaryExpression':
			return '+' === node.operator ? joins( sidesOf( idx, node.left, depth ), sidesOf( idx, node.right, depth ) ) : [ HOLE ];
		case 'ConditionalExpression':
			return either( sidesOf( idx, node.consequent, depth ), sidesOf( idx, node.alternate, depth ) );
		case 'LogicalExpression':
			return '&&' === node.operator ? either( sidesOf( idx, node.right, depth ), [ '' ] ) : either( sidesOf( idx, node.left, depth ), sidesOf( idx, node.right, depth ) );
		case 'Identifier': {
			const r = depth < DEPTH ? resolveName( idx, node ) : null;
			return 'var' === r?.kind && ! r.key && r.init ? sidesOf( idx, r.init, depth + 1 ) : [ HOLE ];
		}
		default:
			return [ HOLE ];
	}
}

// The whole sentence a choice sits in: the outermost concatenation or choice around it.
const sentenceOf = ( idx, node ) => {
	let n = node;
	for ( let up = idx.parent.get( n ); up && ( concat( up ) || ( chooses( up ) && up.test !== n ) ); up = idx.parent.get( n ) ) {
		n = up;
	}
	return n;
};

const wordedUnder = ( idx, branch ) => ( branch ? idx.all.filter( ( n ) => n.start >= branch.start && n.end <= branch.end && ( 'StringLiteral' === n.type || 'TemplateLiteral' === n.type ) ).flatMap( ( n ) => sidesOf( idx, n ) ).filter( isWords ) : [] );

// The choices in a draft's logic: [ { line, test, sides } ], `sides` the distinct strings, at least one of them words.
function logicChoices( idx ) {
	const out = [];
	const seen = new Set();
	const add = ( node, test, sides ) => {
		const list = [ ...new Set( sides.map( squash ) ) ];
		list.length > 1 && list.some( isWords ) && out.push( { line: idx.line( node ), test: snippet( idx, test ?? node, 90 ), sides: list.map( ( s ) => ( isWords( s ) ? s : '' ) ).filter( ( s, i, all ) => all.indexOf( s ) === i ) } );
	};
	for ( const n of idx.all ) {
		if ( chooses( n ) ) {
			const root = sentenceOf( idx, n );
			if ( ! seen.has( root ) ) {
				seen.add( root );
				add( root, n.test ?? n.left, sidesOf( idx, root ) );
			}
		} else if ( 'IfStatement' === n.type ) {
			const [ yes, no ] = [ wordedUnder( idx, n.consequent ), wordedUnder( idx, n.alternate ) ];
			( yes.length || no.length ) && add( n, n.test, [ ...( yes.length ? yes : [ '' ] ), ...( no.length ? no : [ '' ] ) ] );
		}
	}
	return out;
}

// The template's `sc-if` blocks that hold fixed words of their own (not those of a block nested inside).
function templateChoices( d ) {
	const out = [];
	const ifs = d.tags.filter( ( t ) => 'sc-if' === t.name );
	const closeOf = ( open ) => {
		const tag = /<sc-if\b|<\/sc-if\s*>/g;
		tag.lastIndex = open.end;
		let depth = 1;
		for ( let m = tag.exec( d.text ); m; m = tag.exec( d.text ) ) {
			depth += m[ 0 ].startsWith( '</' ) ? -1 : 1;
			if ( 0 === depth ) {
				return m.index;
			}
		}
		return d.cut.templateEnd;
	};
	for ( const t of ifs ) {
		const inner = d.text.slice( t.end, closeOf( t ) ).replace( /<sc-if\b[\s\S]*?<\/sc-if\s*>/g, '<>' ).replace( /<!--[\s\S]*?-->|<(style|script)\b[\s\S]*?<\/\1\s*>/g, '<>' );
		const words = inner.split( /<[^>]*>/ ).map( ( s ) => squash( s.replace( /\{\{[\s\S]*?\}\}/g, HOLE ) ) ).filter( isWords );
		const test = t.attrs.find( ( a ) => 'value' === a.name )?.value ?? '';
		words.forEach( ( w ) => out.push( { line: t.line, test: squash( test ), sides: [ w, '' ] } ) );
	}
	return out;
}

// Every wording choice of every draft in a folder: [ { file, line, test, sides } ].
export function wordingConditions( folder ) {
	const files = fs.existsSync( folder ) ? fs.readdirSync( folder ).filter( ( f ) => f.endsWith( '.dc.html' ) ).sort() : [];
	return files.flatMap( ( file ) => {
		const d = loadDraft( folder, file );
		return d.cut ? [ ...( d.idx ? logicChoices( d.idx ) : [] ), ...templateChoices( d ) ].map( ( c ) => ( { file, ...c } ) ) : [];
	} );
}

// A side as a pattern for the words a page shows: `%s` stands for any text.
const patternOf = ( side ) => new RegExp( `^${ loose( side ).split( HOLE ).map( ( s ) => s.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) ).join( '(.+?)' ) }$`, 'iu' );
// Enough fixed letters that a match means this sentence, not any sentence.
const distinct = ( side ) => literalLetters( side ).length >= 4;

// The other sides of every choice one of whose sides is what `shown` says.
export function siblingWordings( conditions, shown ) {
	const text = loose( shown );
	return [ ...new Set( ( conditions || [] ).flatMap( ( c ) => {
		const mine = c.sides.filter( ( s ) => distinct( s ) && patternOf( s ).test( text ) );
		return mine.length ? c.sides.filter( ( s ) => isWords( s ) && ! mine.includes( s ) ) : [];
	} ) ) ];
}

// The parsed JSON documents of the route outputs named (files, and every file under a named folder).
export function savedDocuments( files ) {
	const out = [];
	const open = ( at ) => {
		if ( ! fs.existsSync( at ) ) {
			return;
		}
		if ( fs.statSync( at ).isDirectory() ) {
			fs.readdirSync( at ).forEach( ( f ) => open( path.join( at, f ) ) );
		} else if ( at.endsWith( '.json' ) ) {
			try {
				out.push( JSON.parse( fs.readFileSync( at, 'utf8' ) ) );
			} catch {
				// A file that is not JSON holds no setting.
			}
		}
	};
	files.forEach( open );
	return out;
}

// Every string a route output holds (a tree's settings, the site options, the theme snapshot), squashed.
export function savedStrings( files ) {
	const out = new Set();
	const walk = ( v ) => {
		if ( 'string' === typeof v ) {
			out.add( squash( v.replace( /<[^>]*>/g, ' ' ) ) );
		} else if ( v && 'object' === typeof v ) {
			Object.values( v ).forEach( walk );
		}
	};
	savedDocuments( files ).forEach( walk );
	return [ ...out ].filter( Boolean );
}

// Whether a saved value says a side: the whole value, or the side inside it (a heading that holds the sentence). A value
// writes a run-time part as `%s` or as a `{token}`.
const holds = ( saved, side ) => {
	const want = loose( side ).toLowerCase();
	const re = patternOf( side );
	return saved.some( ( value ) => {
		const s = loose( value );
		const text = s.replace( /\{[a-z_-]+\}/gi, HOLE ).replace( /[£$€]\s?(?=%s)/g, '' ).toLowerCase();
		return text === want.replace( /[£$€]\s?(?=%s)/g, '' ) || ( distinct( side ) && ( re.test( s ) || ( ! side.includes( HOLE ) && literalLetters( side ).length >= 12 && text.includes( want ) ) ) );
	} );
};

// Every worded side of every choice: { rows: [ { file, line, test, wording, held (a saved value says it), block (the placed
// block that says it itself, where none is saved), other (another side of the same choice a setting holds) } ], conditions,
// wordings, said (by a block), unheld (neither) }. blocks: lib/block-wordings.mjs::blockWords.
export function wordingReport( { conditions, saved, blocks = [] } ) {
	const rows = conditions.flatMap( ( c ) => {
		const worded = c.sides.filter( isWords );
		const held = worded.filter( ( s ) => holds( saved, s ) );
		return worded.map( ( s ) => {
			const by = held.includes( s ) ? null : blocks.find( ( b ) => holds( b.words, s ) )?.block;
			return { file: c.file, line: c.line, test: c.test, wording: s, held: held.includes( s ), ...( by ? { block: by } : {} ), ...( held.includes( s ) || by || ! held.length ? {} : { other: held[ 0 ] } ) };
		} );
	} );
	const said = rows.filter( ( r ) => r.block ).length;
	return { rows, conditions: conditions.length, wordings: rows.length, said, unheld: rows.filter( ( r ) => ! r.held && ! r.block ).length };
}

// Where a client's build keeps the values the route writes.
export const savedFilesOf = ( repo, client ) => [ 'build/trees', 'build/content', 'build/foundation', 'build/seo', 'theme-snapshot.json', 'theme-snapshot.patch.json', 'site-options.json', 'build/site-options.json' ].map( ( p ) => path.join( repo, 'sites', client, p ) );

const cell = ( s ) => String( s ).replace( /\|/g, '\\|' );

// Writes <out>.json and <out>.md for a client and returns the one-line summary. `saved`: files and folders read for the
// written values (savedFilesOf by default).
export function writeWordingReport( { repo, client, out = path.join( repo, 'sites', client, 'build', 'qa', 'draft-wordings' ), saved = savedFilesOf( repo, client ), plugin = path.join( repo, 'plugins', 'sgs-blocks' ) } ) {
	const blocks = blockWords( { plugin, values: savedDocuments( saved ) } ).map( ( b ) => ( { ...b, words: [ ...new Set( b.words.map( squash ) ) ].filter( isWords ) } ) );
	const report = wordingReport( { conditions: wordingConditions( path.join( repo, 'sites', client, 'handoff' ) ), saved: savedStrings( saved ), blocks } );
	fs.mkdirSync( path.dirname( out ), { recursive: true } );
	fs.writeFileSync( `${ out }.json`, `${ JSON.stringify( report, null, 2 ) }\n` );
	const lines = report.rows.filter( ( r ) => ! r.held && ! r.block ).map( ( r ) => `| ${ r.file }:${ r.line } | ${ cell( r.test ) } | ${ cell( r.wording ) } | ${ r.other ? `no saved value (its other side is held: ${ cell( r.other ) })` : 'no saved value holds it or any other side' } |` );
	const said = report.rows.filter( ( r ) => r.block ).map( ( r ) => `| ${ r.file }:${ r.line } | ${ cell( r.wording ) } | ${ r.block } |` );
	fs.writeFileSync( `${ out }.md`, `# Draft wordings no saved setting holds: ${ client }\n\n${ report.unheld } of ${ report.wordings } wordings, from ${ report.conditions } places where the draft's code chooses its words, would be missing: no saved value holds them and no placed block says them. A wording here either has no setting yet or has one the route did not write; a sentence the shop's own data fills (a product's note) is listed too.\n\n| Where | When | The draft says | State |\n|---|---|---|---|\n${ lines.join( '\n' ) }\n\n## The block says it itself\n\n${ report.said } wordings no saved value holds are a placed block's own (a default the content leaves unset, or a fixed string of its source).\n\n| Where | The draft says | Block |\n|---|---|---|\n${ said.join( '\n' ) }\n` );
	return `draft wordings: ${ report.wordings } in ${ report.conditions } conditions, ${ report.said } said by the block itself, ${ report.unheld } held by neither a saved setting nor a block (${ path.relative( repo, `${ out }.md` ) })`;
}
