// A site's register may say that a draft text colour is not copied and which colour is written in its place (Spec 48 FR-48-137): an entry
// holding `textColour: { notCopied: [ colour ], written: colour }`. It rules the colour of words alone: backgrounds, borders, lines,
// outlines, icon fills and shadows in the same colour keep the draft's.
//
// ONE application point: the draft's own text is rewritten as it is read, so every reader (Fill, part-look, the signed-in views, the
// later passes, Solve, the walk and the page comparison) meets the written colour and no reader holds a rule of its own.
//   lib/draft.mjs::serveDraft serves a draft through ruleDraftText, for everything read in a browser.
//   readDraftText() is how draft source is read off disk, for everything read as text.
// The register's ruled words, and the notes to the builder the draft holds (lib/words-ruling.mjs), are written at the same point.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { parseColour } from '../../computed-route/lib/normalise.mjs';
import { noteRules, ruleWords, wordingRules } from './words-ruling.mjs';

// The `property` of a register entry holding `textColour`.
const TEXT_COLOUR = 'text-colour';
// The draft files that can declare a text colour.
const DRAFT_TEXT = /\.(?:html?|css|m?js|json)$/i;
// A declaration or script key that names the colour of words. `border-color`, `borderColor`, `background-color` and `--color` are others.
const KEY = /(?<![\w-])(?:color|colour|textColor|textColour)["']?\s*:(?!:)/g;
// A colour as a value writes it: a custom property (with any fallback), a hex or an rgb().
const COLOUR = /var\(\s*(--[\w-]+)\s*(?:,(?:[^()]|\([^()]*\))*)?\)|#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)/g;

// A colour as one comparable string. null for anything that is no literal colour.
const key = ( v ) => {
	const c = parseColour( v ?? '' );
	return c ? `${ c.r },${ c.g },${ c.b },${ c.a }` : null;
};

// What is wrong with an entry's `textColour`, one line each.
export function textColourProblems( entry ) {
	const t = entry.textColour;
	if ( undefined === t ) {
		return [];
	}
	const out = [];
	if ( ! Array.isArray( t?.notCopied ) || ! t.notCopied.length || t.notCopied.some( ( c ) => null === key( c ) ) ) {
		out.push( `entry ${ entry.id } textColour.notCopied must be a non-empty list of colours` );
	}
	if ( null === key( t?.written ) ) {
		out.push( `entry ${ entry.id } textColour.written must be a colour` );
	}
	// No CSS property is named so: a reader matching entries by property never takes this one for an agreed colour difference.
	if ( TEXT_COLOUR !== entry.property || '*' !== entry.node ) {
		out.push( `entry ${ entry.id } holds textColour, so its property must be "${ TEXT_COLOUR }" and its node "*"` );
	}
	return out;
}

// The register's entries as one lookup: the colour written in place of each colour not copied. null when none rules.
export function textColourRuling( entries ) {
	const map = new Map();
	for ( const { textColour } of entries.filter( ( e ) => e.textColour ) ) {
		textColour.notCopied.forEach( ( colour ) => map.set( key( colour ), textColour.written ) );
	}
	return map.size ? map : null;
}

// Whether an entry holding `textColour` rules a compared row: the words' colour, the draft's one not copied, the page's the one written.
export function rulesTextColour( entry, { property, draft, live } ) {
	return 'color' === property && entry.textColour.notCopied.some( ( c ) => key( c ) === key( draft ) ) && key( entry.textColour.written ) === key( live );
}

const registerOf = ( folder ) => path.join( folder, '..', 'build', 'qa', 'divergences.json' );
const listed = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir ).sort().map( ( f ) => path.join( dir, f ) ) : [] );

// What the site beside a draft folder (`sites/<client>/handoff`) rules: { ruling, names (custom property -> written colour), words }, or null.
export function draftRuling( folder ) {
	const file = registerOf( folder );
	const entries = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [];
	const ruling = textColourRuling( entries ) ?? new Map();
	const pages = listed( folder ).filter( ( f ) => /\.html?$/i.test( f ) );
	const words = [ ...wordingRules( entries ), ...pages.flatMap( ( f ) => noteRules( fs.readFileSync( f, 'utf8' ) ) ) ];
	if ( ! ruling.size && ! words.length ) {
		return null;
	}
	// The draft's own names for those colours, and the names that only point at one of them.
	const sheets = [ ...listed( folder ), ...listed( path.join( folder, 'tokens' ) ) ].filter( ( f ) => /\.(?:css|html)$/i.test( f ) );
	const declared = sheets.flatMap( ( f ) => [ ...fs.readFileSync( f, 'utf8' ).matchAll( /(--[\w-]+)\s*:\s*([^;{}"']+)/g ) ] );
	const names = new Map();
	for ( let size = -1; size !== names.size; ) {
		size = names.size;
		for ( const [ , name, value ] of declared ) {
			const alias = value.trim().match( /^var\(\s*(--[\w-]+)\s*\)$/ )?.[ 1 ];
			const written = alias ? names.get( alias ) : ruling.get( key( value.trim() ) );
			written && names.set( name, written );
		}
	}
	return { ruling, names, words };
}

// Where a declaration's value ends, from just past its colon. A quote opening a script string (after `:`, `?`, `(` and the like)
// belongs to the value; any other quote closes the attribute or object the declaration stands in.
function valueEnd( text, from ) {
	let depth = 0;
	let last = ':';
	let i = from;
	for ( ; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( '"' === ch || "'" === ch ) {
			const close = /[:?(|&+=]/.test( last ) ? text.indexOf( ch, i + 1 ) : -1;
			if ( close < 0 ) {
				break;
			}
			i = close;
		} else if ( '(' === ch ) {
			depth++;
		} else if ( ')' === ch ) {
			if ( ! depth-- ) {
				break;
			}
		} else if ( ! depth && ';{},\n'.includes( ch ) ) {
			break;
		}
		last = /\s/.test( ch ) ? last : ch;
	}
	return i;
}

const recolour = ( value, { ruling, names } ) => value.replace( COLOUR, ( found, name ) => ( name ? names.get( name ) : ruling.get( key( found ) ) ) ?? found );

function ruleDeclarations( text, rule ) {
	let out = '';
	let done = 0;
	for ( const m of text.matchAll( KEY ) ) {
		const from = m.index + m[ 0 ].length;
		if ( from >= done ) {
			const to = valueEnd( text, from );
			out += text.slice( done, from ) + recolour( text.slice( from, to ), rule );
			done = to;
		}
	}
	return out + text.slice( done );
}

// A motion record names its property beside its values: `{ "property": "color", "from": ..., "to": ... }`.
function ruleRecords( node, rule, ofWords = false ) {
	let changed = false;
	if ( ! node || 'object' !== typeof node ) {
		return changed;
	}
	const words = ofWords || /^colou?r$/.test( node.property ?? '' );
	for ( const [ name, held ] of Object.entries( node ) ) {
		if ( words && 'string' === typeof held && 'property' !== name ) {
			node[ name ] = recolour( held, rule );
			changed ||= node[ name ] !== held;
		} else {
			changed = ruleRecords( held, rule, words ) || changed;
		}
	}
	return changed;
}

// One draft file's text with its ruled words, and every text colour the site does not copy written as ruled. Unchanged where nothing rules.
export function ruleDraftText( text, file, rule ) {
	if ( ! rule || ! DRAFT_TEXT.test( file ) ) {
		return text;
	}
	const worded = ruleWords( text, rule.words );
	if ( ! rule.ruling.size ) {
		return worded;
	}
	const declared = ruleDeclarations( worded, rule );
	if ( ! /\.json$/i.test( file ) ) {
		return declared;
	}
	const data = JSON.parse( declared );
	return ruleRecords( data, rule ) ? JSON.stringify( data, null, 2 ) : declared;
}

// The draft folder that rules a file: the nearest folder above it with a site register beside it, or that folder's `handoff`
// sibling (a record saved under `build/` from the draft holds the draft's own colours and token names).
const folderOf = ( file, deep = 3 ) => {
	for ( let dir = path.dirname( path.resolve( file ) ); deep--; dir = path.dirname( dir ) ) {
		if ( fs.existsSync( registerOf( dir ) ) ) {
			const handoff = path.join( dir, '..', 'handoff' );
			return fs.existsSync( handoff ) ? handoff : dir;
		}
	}
	return null;
};

// A draft source file's text as every reader takes it. Use it for any draft file read off disk (never fs.readFileSync), and for
// a saved record of the draft whose colours a writer takes, so a record saved before a ruling is ruled as it is read.
export function readDraftText( file ) {
	const folder = folderOf( file );
	const text = fs.readFileSync( file, 'utf8' );
	return folder ? ruleDraftText( text, String( file ), draftRuling( folder ) ) : text;
}

// What the ruling adds to a draft folder's hash, so a read saved without it, or under another one, is never reused. '' where nothing rules.
export function rulingStamp( folder ) {
	const rule = draftRuling( folder );
	return rule ? [ './words-ruling.mjs', import.meta.url ].reduce( ( h, f ) => h.update( fs.readFileSync( new URL( f, import.meta.url ) ) ), crypto.createHash( 'sha256' ).update( JSON.stringify( [ [ ...rule.ruling ], [ ...rule.names ], rule.words ] ) ) ).digest( 'hex' ) : '';
}

// A hint row's value is the placeholder's colour and opacity, "rgb(1, 2, 3) 1": the colour, and the opacity the ruling leaves alone.
const HINT = /^(.*\))\s+(\S+)$/;

// Splits compared rows (lib/visitor-diff.mjs::diffReadings) into the differences and those the register's text colours rule: a
// word's or a field's colour, and a field's hint. For a check whose draft side was read from a server that does not rule the text.
export function splitRuled( rows, entries ) {
	const held = entries.filter( ( e ) => e.textColour );
	const one = ( draft, live ) => held.some( ( e ) => rulesTextColour( e, { property: 'color', draft, live } ) );
	const ruled = ( r ) => {
		if ( 'words' !== r.kind && 'field' !== r.kind ) {
			return false;
		}
		if ( 'colour' === r.what ) {
			return one( r.draft, r.clone );
		}
		const [ d, c ] = 'hint' === r.what ? [ String( r.draft ).match( HINT ), String( r.clone ).match( HINT ) ] : [];
		return !! d && !! c && d[ 2 ] === c[ 2 ] && one( d[ 1 ], c[ 1 ] );
	};
	return { rows: rows.filter( ( r ) => ! ruled( r ) ), agreed: rows.filter( ruled ) };
}
