// What one Fill wrote, as a list two runs can be compared by, and the comparison (tools/value-check.mjs). Pure: records in, lists out.
//
//   fillValues( run )            one Fill's record: { nodes, values, problems, drafts, tokens }
//   compareFills( before, after) every value, block and problem line that differs between two such records, each value with its direction from the draft
//   readIntent( json )           an intent file, checked; intentOf( intents, change ) the entry a change falls under, or null; unmetClaims() what an intent named and nothing changed
//   readerFaults()               what a planted difference shows of a broken reader; floorFault() a record that reads too little to be compared
//
// A block is known by the draft element it stands for (its origin finder), so a block that joins or leaves a page does not turn every
// later block into a change. A value's reason is what Fill's own report says of the write that set it.
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { evaluateLength, isLengthExpression } from './length-expression.mjs';
import { problemKind } from './route-sweep.mjs';

// The draft is served on a port of its own each time: its address reads as one mark, so the port is no change and an address in place of a path is one.
const SERVED = /http:\/\/127\.0\.0\.1:\d+(?=\/)/g;
const DRAFT = '(the served draft)';
const text = ( v ) => ( undefined === v ? undefined : JSON.stringify( v ).replace( SERVED, DRAFT ) );
const isPlain = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );
const REF = /\s*\bcr-ref-[\w-]+-\d+\b/g;

// The tier and state words of a setting's path, told apart from the setting itself: `padding.mobile.top` is `padding` at mobile.
export const TIERS = [ 'mobile', 'tablet', 'desktop', 'wide' ];
const STATE = /(Hover|Focus|Active|Current|Open|Checked|Disabled|Selected)(?=$|[A-Z.])/;

// A settings object as { 'padding.mobile.top': '4px' }: lists stay whole, an empty object is a value of its own.
export function flatSettings( attributes, at = '' ) {
	const out = {};
	for ( const [ k, v ] of Object.entries( attributes || {} ) ) {
		const here = at ? `${ at }.${ k }` : k;
		if ( isPlain( v ) && Object.keys( v ).length ) {
			Object.assign( out, flatSettings( v, here ) );
		} else {
			out[ here ] = v;
		}
	}
	return out;
}

const cleanClass = ( v ) => ( 'string' === typeof v ? v.replace( REF, '' ).trim() : v );
export const refIn = ( attributes ) => /\bcr-ref-[\w-]+-\d+\b/.exec( attributes?.className || '' )?.[ 0 ] ?? null;
// Text of a report that names blocks by their place in the page: the place is dropped, so a line about an unmoved block stays the same line.
const placeless = ( line ) => String( line ).replace( REF, '' ).replace( SERVED, DRAFT );

const reasonOf = ( w ) => [ w.how, w.prop && `draft ${ w.prop }`, w.slot && `on ${ w.slot }`, w.note, w.from && `from ${ text( w.from ) }`, w.group && `group ${ text( w.group ) }` ].filter( Boolean ).join( '; ' );

// A problem line about a property an endless animation moves, with the numbers of its readings left out: where the animation stood when it was read is the moment's.
const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/g;
const unplaced = ( line, value ) => {
	let read = value;
	try {
		read = JSON.parse( value );
	} catch {
		// One reading for every width is plain text.
	}
	const said = [ ...new Set( ( isPlain( read ) ? Object.values( read ) : [ value ] ).map( String ) ) ].filter( ( v ) => /\d/.test( v ) ).sort( ( a, b ) => b.length - a.length );
	return said.reduce( ( s, v ) => s.replace( new RegExp( `(?<![\\d.])${ v.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }(?![\\d.])`, 'g' ), v.replace( NUMBER, '#' ) ), line );
};
// How long an entrance the sample saw took, in a note that says nothing was written for it: a stopwatch reading, never twice the same.
const TIMED = /^(.*the render shows a \S+ entrance )\(\d+ms\)(?= that no code record explains)/;

// run: { tree (filled.tree.json), report (fill-report.json), origin (<surface>.origin.json: ref -> { tpl }), siteOptions, stopped,
//   agreed (the agreed differences this Fill wrote, qa/divergences.json), tokens ({ slug: value } of the theme's colours and sizes),
//   moving ([ [ number of the draft element, slot, property ] ]: what an endless animation was moving when the draft was read) }.
// Besides the lists, `drafts` holds what the draft renders for each setting: { '<block>\t<setting>': [ [ property, state, slot, width, value ] ] }.
export function fillValues( { tree, report = {}, origin = {}, siteOptions = null, stopped = null, agreed = [], tokens = {}, moving = [] } ) {
	const nodes = [];
	const values = {};
	const seen = new Map();
	const idOfRef = new Map();
	const writes = new Map();
	for ( const w of report.writes || [] ) {
		const k = `${ w.node }|${ w.attr }`;
		writes.has( k ) || writes.set( k, [] );
		writes.get( k ).push( w );
	}
	const whyOf = ( ref, path ) => {
		const attr = path.split( '.' )[ 0 ];
		const all = ( writes.get( `${ ref }|${ path }` ) || writes.get( `${ ref }|${ attr }` ) || [] ).filter( ( w ) => ! w.supersededBy );
		if ( ! all.length ) {
			return { reason: 'the skeleton\'s own setting (no write in Fill\'s report)', widths: [], state: null };
		}
		const rest = path.split( '.' ).slice( 1 ).join( '.' );
		// The write that holds this part of the value, else the last one of the setting.
		const w = all.filter( ( x ) => ! rest || undefined !== rest.split( '.' ).reduce( ( v, k ) => v?.[ k ], x.after ) ).at( -1 ) ?? all.at( -1 );
		return { reason: reasonOf( w ), widths: [ ...new Set( w.widths || [] ) ], state: w.state ?? null };
	};
	const walk = ( list, parent ) => ( list || [] ).forEach( ( n ) => {
		const ref = refIn( n.attributes );
		const tpl = origin[ ref ]?.tpl ?? null;
		const base = tpl ?? `${ parent } > ${ n.name }`;
		const nth = ( seen.get( base ) || 0 ) + 1;
		seen.set( base, nth );
		const id = nth > 1 ? `${ base } (${ nth })` : base;
		ref && idOfRef.set( ref, id );
		nodes.push( { id, block: n.name, parent } );
		const flat = flatSettings( n.attributes );
		for ( const [ path, v ] of Object.entries( flat ) ) {
			const value = 'className' === path ? cleanClass( v ) : v;
			if ( 'className' === path && ! value ) {
				continue;
			}
			const why = whyOf( ref, path );
			values[ `${ id }\t${ path }` ] = [ text( value ), why.reason, why.state, why.widths ];
		}
		// What the tree tells the site build about a block, beside its settings.
		for ( const [ k, v ] of Object.entries( n ).filter( ( [ x ] ) => ! [ 'name', 'attributes', 'innerBlocks' ].includes( x ) ) ) {
			values[ `${ id }\t(for the site build) ${ k }` ] = [ placeless( text( v ) ), 'the tree\'s own note for the site build', null, [] ];
		}
		walk( n.innerBlocks, id );
	} );
	walk( Array.isArray( tree ) ? tree : tree?.blocks || [], 'page' );
	const site = ( path, v, why, block = '' ) => {
		values[ `site: ${ block }\t${ path }` ] = [ text( v ), why, null, [] ];
	};
	for ( const e of report.snapshotPatch?.entries || [] ) {
		site( e.path, e.value, `theme snapshot patch${ e.state ? `; state ${ e.state }` : '' }` );
	}
	for ( const [ k, v ] of Object.entries( flatSettings( siteOptions || {} ) ) ) {
		site( k, v, 'site option' );
	}
	const at = ( ref ) => idOfRef.get( ref ) ?? '';
	for ( const e of agreed ) {
		const base = `${ at( e.node ) || e.node }\tagreed ${ e.property }`;
		let key = base;
		for ( let n = 2; values[ key ]; n++ ) {
			key = `${ base } (${ n })`;
		}
		values[ key ] = [ text( { expected: e.expected, state: e.state, ...( e.path ? { path: placeless( e.path ) } : {} ), widths: e.widths ?? 'every width' } ), `agreed difference Fill wrote: ${ e.reason }`, '*' === e.state ? null : e.state, e.widths ?? [] ];
	}
	const drafts = {};
	for ( const c of report.confirm || [] ) {
		if ( null !== c.renderedDraft && undefined !== c.renderedDraft && idOfRef.has( c.node ) ) {
			const key = `${ at( c.node ) }\t${ c.attribute }`;
			( drafts[ key ] ??= [] ).push( [ c.property, c.state, c.slot, c.width, String( c.renderedDraft ) ] );
		}
	}
	const still = new Set( moving.map( ( [ index, slot, property ] ) => `${ index }\t${ slot }\t${ property }` ) );
	const problems = [];
	const add = ( kind, ref, block, line ) => problems.push( [ kind, at( ref ), block ?? '', placeless( line ) ] );
	stopped && add( 'stopped', null, '', stopped );
	( report.unmapped || [] ).forEach( ( u ) => {
		const line = `${ u.state ? `${ u.state } ` : '' }${ u.slot ? `${ u.slot } ` : '' }${ u.property ?? '' } ${ text( u.value ) ?? '' }: ${ u.reason }`;
		add( 'unmapped', u.node, u.block, still.has( `${ /-(\d+)$/.exec( u.node ?? '' )?.[ 1 ] }\t${ u.slot ?? '' }\t${ u.property }` ) ? unplaced( line, u.value ) : line );
	} );
	( report.handover || [] ).forEach( ( h ) => add( 'handover', h.node, h.block, `${ h.owner } ${ h.kind } ${ h.slot ?? '' }: ${ h.reason ?? '' }` ) );
	( report.notes || [] ).forEach( ( n ) => add( 'note', null, '', String( n ).replace( TIMED, '$1(timed)' ) ) );
	( report.missingPaint || [] ).forEach( ( m ) => add( 'missing paint', null, '', text( m ) ) );
	( report.emptyPictures || [] ).forEach( ( m ) => add( 'empty picture', m?.node, m?.block, text( m ) ) );
	( report.layoutGaps || [] ).forEach( ( m ) => add( 'layout gap', m?.node, m?.block, text( m ) ) );
	return { nodes, values, problems, drafts, tokens };
}

// The colours and sizes a theme's snapshot names, with what Fill would add to it: { slug: value }.
export function tokensOf( ...sources ) {
	const out = {};
	const walk = ( v ) => {
		if ( v && 'object' === typeof v ) {
			const value = v.color ?? v.size;
			'string' === typeof v.slug && [ 'string', 'number' ].includes( typeof value ) && ( out[ v.slug ] = String( value ) );
			Object.values( v ).forEach( walk );
		}
	};
	sources.forEach( walk );
	return out;
}

// ---------------------------------------------------------------- nearer to the draft, or further from it
const TIER_WIDTH = { mobile: 375, tablet: 768, desktop: 1440, wide: 1920 };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const colourOf = ( v ) => {
	const hex = /^#([0-9a-f]{3,8})$/i.exec( v )?.[ 1 ];
	if ( hex ) {
		const full = hex.length < 6 ? [ ...hex ].map( ( c ) => c + c ).join( '' ) : hex;
		return [ 0, 2, 4 ].map( ( i ) => parseInt( full.slice( i, i + 2 ), 16 ) ).concat( full.length > 6 ? parseInt( full.slice( 6, 8 ), 16 ) / 255 * 100 : 100 );
	}
	const rgb = /^rgba?\(([^)]+)\)$/.exec( v )?.[ 1 ].split( /[\s,/]+/ ).filter( Boolean ).map( Number );
	return rgb && ! rgb.some( Number.isNaN ) ? [ ...rgb.slice( 0, 3 ), ( rgb[ 3 ] ?? 1 ) * 100 ] : 'transparent' === v ? [ 0, 0, 0, 0 ] : null;
};
// A saved value as px at a width, given the property and the font size its em and unitless forms rest on; null for one that is no length.
const lengthOf = ( v, property, font, width ) => {
	const m = /^(-?[\d.]+)(px|em|rem)?$/.exec( String( v ).trim() );
	if ( ! m || Number.isNaN( Number( m[ 1 ] ) ) ) {
		return isLengthExpression( v ) ? evaluateLength( v, width, font ).px ?? null : null;
	}
	const n = Number( m[ 1 ] );
	const unit = m[ 2 ] ?? ( ( 'line-height' === property && n < 5 ) || ( 'letter-spacing' === property && Math.abs( n ) < 1 ) ? 'em' : 'px' );
	return 'px' === unit ? n : 'rem' === unit ? n * 16 : font ? n * font : 0 === n ? 0 : null;
};
const distance = ( v, draft, property, font, tokens, width ) => {
	const plain = 'string' === typeof v ? tokens[ v.replace( /^var:preset\|[\w-]+\|/, '' ) ] ?? v : v;
	const [ a, b ] = [ colourOf( String( plain ) ), colourOf( draft ) ];
	if ( a && b ) {
		return a.reduce( ( sum, x, i ) => sum + Math.abs( x - b[ i ] ), 0 );
	}
	if ( property.startsWith( 'grid-template' ) && 'number' === typeof v ) {
		return Math.abs( v - draft.split( /\s+/ ).length );
	}
	const [ x, y ] = [ lengthOf( plain, property, font, width ), lengthOf( draft, property, font, width ) ];
	return null !== x && null !== y ? Math.abs( x - y ) : String( plain ).toLowerCase() === draft.toLowerCase() ? 0 : null;
};

const parsed = ( v ) => ( null === v ? null : JSON.parse( v ) );
// What the draft renders for a changed setting, at the width of the tier the path names and at the side it names, each with the font size its em rests on.
function readingsOf( c, drafts ) {
	const [ attr, ...rest ] = c.path.split( '.' );
	const side = rest.at( -1 );
	const rows = ( drafts[ `${ c.node }\t${ attr }` ] || [] ).filter( ( [ property, , , width ] ) => ( ! c.tier || width === TIER_WIDTH[ c.tier ] ) && ( ! SIDES.includes( side ) || property.includes( side ) ) );
	const sizes = Object.entries( drafts ).filter( ( [ k ] ) => k.startsWith( `${ c.node }\t` ) ).flatMap( ( [ , l ] ) => l ).filter( ( r ) => 'font-size' === r[ 0 ] );
	return rows.map( ( [ property, state, slot, width, draft ] ) => ( { property, width, draft, font: parseFloat( sizes.find( ( r ) => r[ 1 ] === state && r[ 2 ] === slot && r[ 3 ] === width )?.[ 4 ] ) || null } ) );
}
const farFrom = ( v, { property, draft, font, width }, tokens ) => ( null === v || 'object' === typeof v ? null : distance( v, draft, property, font, tokens, width ) );

// Whether a changed value is now what the draft renders in every reading of that setting (at least one).
export function onDraft( c, { drafts = {}, tokens = {} } ) {
	const far = readingsOf( c, drafts ).map( ( r ) => farFrom( parsed( c.after ), r, tokens ) );
	return far.length > 0 && far.every( ( x ) => null !== x && x <= PX_TOL );
}

// Where a changed value went against what the draft renders for that setting: 'nearer', 'further', or null when the record cannot say
// (no reading, a value of another form, one side not written).
export function directionOf( c, { drafts = {}, tokens = {} } ) {
	const [ was, is ] = [ parsed( c.before ), parsed( c.after ) ];
	const steps = readingsOf( c, drafts ).map( ( r ) => {
		const [ a, b ] = [ was, is ].map( ( v ) => farFrom( v, r, tokens ) );
		// A word that is not the draft's, beside one that is. A share, a token or an expression nothing here can measure is no such word: no claim is made on it.
		const apart = ( v ) => null !== v && ! /[(|%]/.test( String( v ) );
		const [ x, y ] = [ a ?? ( 0 === b && apart( was ) ? Infinity : null ), b ?? ( 0 === a && apart( is ) ? Infinity : null ) ];
		return { draft: r.draft, by: null === x || null === y ? null : y - x };
	} );
	const told = steps.filter( ( s ) => null !== s.by );
	if ( ! told.length || told.every( ( s ) => Math.abs( s.by ) <= PX_TOL ) ) {
		return null;
	}
	const far = told.filter( ( s ) => s.by > PX_TOL );
	const near = told.filter( ( s ) => s.by < -PX_TOL );
	return far.length && ! near.length ? { to: 'further', draft: far[ 0 ].draft } : near.length && ! far.length ? { to: 'nearer', draft: near[ 0 ].draft } : null;
}

// The width tier and state a path names, with the report's own state and widths where the path names none.
export function placeOf( path, state = null, widths = [] ) {
	const parts = path.split( '.' );
	const tier = parts.find( ( p ) => TIERS.includes( p ) ) ?? ( /(Mobile|Tablet|Desktop)$/.exec( parts[ 0 ] )?.[ 1 ].toLowerCase() ?? null );
	return { setting: parts.filter( ( p ) => ! TIERS.includes( p ) ).join( '.' ), tier, state: state ?? ( STATE.exec( parts[ 0 ] )?.[ 1 ].toLowerCase() || null ), widths: widths || [] };
}

// ---------------------------------------------------------------- Custom CSS, one declaration at a time
const CSS = 'sgsCustomCss';
// CSS as { '<at-rule and selector>\t<property>': value } in its own order; a declaration written twice under one selector is counted, '(2)'.
export function cssDeclarations( css ) {
	const out = {};
	const at = [];
	let [ word, quote, depth ] = [ '', null, 0 ];
	const end = () => {
		const said = word.trim();
		word = '';
		if ( ! said ) {
			return;
		}
		const colon = said.indexOf( ':' );
		const key = `${ at.join( ' ' ) }\t${ colon > 0 ? said.slice( 0, colon ).trim() : said }`;
		let one = key;
		for ( let n = 2; Object.hasOwn( out, one ); n++ ) {
			one = `${ key } (${ n })`;
		}
		out[ one ] = colon > 0 ? said.slice( colon + 1 ).trim() : '';
	};
	const list = css.replace( /\/\*[\s\S]*?\*\//g, ' ' );
	for ( let i = 0; i < list.length; i++ ) {
		const ch = list[ i ];
		if ( quote ) {
			quote = ch === quote && '\\' !== list[ i - 1 ] ? null : quote;
			word += ch;
		} else if ( '"' === ch || "'" === ch ) {
			quote = ch;
			word += ch;
		} else if ( '{' === ch && ! depth ) {
			at.push( word.trim().replace( /\s+/g, ' ' ) );
			word = '';
		} else if ( '}' === ch && ! depth ) {
			end();
			at.pop();
		} else if ( ';' === ch && ! depth ) {
			end();
		} else {
			depth += '(' === ch ? 1 : ')' === ch && depth ? -1 : 0;
			word += ch;
		}
	}
	end();
	return out;
}

// What differs between two Custom CSS texts (as a record holds them), each { setting, path, before, after }: a declaration, or the order when the declarations are the same.
export function cssChanges( before, after ) {
	const [ b, a ] = [ before, after ].map( ( v ) => cssDeclarations( null === v ? '' : JSON.parse( v ) ) );
	const said = ( v ) => ( undefined === v ? null : JSON.stringify( v ) );
	const out = [ ...new Set( [ ...Object.keys( b ), ...Object.keys( a ) ] ) ].filter( ( k ) => b[ k ] !== a[ k ] ).map( ( k ) => {
		const [ under, property ] = k.split( '\t' );
		return { setting: `${ CSS }.${ property.replace( / \(\d+\)$/, '' ) }`, path: `${ CSS }.${ property } [${ under }]`, before: said( b[ k ] ), after: said( a[ k ] ) };
	} );
	const shared = ( one, other ) => Object.keys( one ).filter( ( k ) => Object.hasOwn( other, k ) ).join( '\n' );
	return ! out.length || shared( b, a ) !== shared( a, b ) ? [ ...out, { setting: `${ CSS }.(order)`, path: `${ CSS }.(order)`, before, after } ] : out;
}

const lineKey = ( p ) => p.join( '\t' );
const counted = ( list ) => list.reduce( ( m, p ) => m.set( lineKey( p ), ( m.get( lineKey( p ) ) || 0 ) + 1 ), new Map() );

// Every difference between two records of one surface, each { kind, node, block, ... }:
//   value    a setting whose saved value differs: setting, path, tier, state, widths, before, after, reason (of the after side), wasReason;
//            Custom CSS is one change per declaration, setting `sgsCustomCss.<property>`, path `sgsCustomCss.<property> [<at-rule and selector>]`
//   block    a block that joined, left, or changed kind: before, after (block names, null for none)
//            towards ('nearer' to or 'further' from the draft's own reading `draft`; absent when the record cannot say); onDraft (true when it now is that reading)
//   problem  a problem line that is new or gone: line, before / after (how many times each side prints it), of (unmapped, note, ...)
// `reasons` counts the values that stayed while the write behind them changed: nothing differs on the page, so none is listed.
export function compareFills( before, after ) {
	const out = [];
	const was = new Map( before.nodes.map( ( n ) => [ n.id, n ] ) );
	const is = new Map( after.nodes.map( ( n ) => [ n.id, n ] ) );
	for ( const id of new Set( [ ...was.keys(), ...is.keys() ] ) ) {
		const b = was.get( id );
		const a = is.get( id );
		if ( b?.block !== a?.block ) {
			out.push( { kind: 'block', node: id, block: a?.block ?? b.block, before: b?.block ?? null, after: a?.block ?? null } );
		} else if ( b.parent !== a.parent ) {
			out.push( { kind: 'block', node: id, block: a.block, before: `${ b.block } in ${ b.parent }`, after: `${ a.block } in ${ a.parent }` } );
		}
	}
	// The order of the blocks both sides hold in the same parent: one change per parent, an added block shifts none.
	const inOrder = ( nodes ) => {
		const byParent = new Map();
		nodes.filter( ( n ) => was.get( n.id )?.parent === is.get( n.id )?.parent ).forEach( ( n ) => byParent.set( n.parent, [ ...( byParent.get( n.parent ) ?? [] ), n.id ] ) );
		return byParent;
	};
	const orderIs = inOrder( after.nodes );
	for ( const [ parent, ids ] of inOrder( before.nodes ) ) {
		const now = orderIs.get( parent );
		if ( ids.join( '\n' ) !== now.join( '\n' ) ) {
			out.push( { kind: 'block', node: parent, block: is.get( parent )?.block ?? 'site', before: `holds in order ${ ids.join( ', ' ) }`, after: `holds in order ${ now.join( ', ' ) }` } );
		}
	}
	let reasons = 0;
	for ( const key of new Set( [ ...Object.keys( before.values ), ...Object.keys( after.values ) ] ) ) {
		const b = before.values[ key ];
		const a = after.values[ key ];
		if ( b?.[ 0 ] === a?.[ 0 ] ) {
			reasons += b[ 1 ] === a[ 1 ] ? 0 : 1;
			continue;
		}
		const [ node, path ] = key.split( '\t' );
		const from = a ?? b;
		const it = { kind: 'value', node, block: ( is.get( node ) ?? was.get( node ) )?.block ?? 'site', path, ...placeOf( path, from[ 2 ], from[ 3 ] ), before: b ? b[ 0 ] : null, after: a ? a[ 0 ] : null, reason: a ? a[ 1 ] : 'no longer written', wasReason: b ? b[ 1 ] : null };
		if ( CSS === path ) {
			out.push( ...cssChanges( it.before, it.after ).map( ( d ) => ( { ...it, ...d } ) ) );
			continue;
		}
		out.push( it );
		const way = directionOf( out.at( -1 ), a ? after : before );
		way && Object.assign( out.at( -1 ), { towards: way.to, draft: way.draft } );
		a && onDraft( out.at( -1 ), after ) && ( out.at( -1 ).onDraft = true );
	}
	const lb = counted( before.problems );
	const la = counted( after.problems );
	for ( const k of new Set( [ ...lb.keys(), ...la.keys() ] ) ) {
		if ( ( lb.get( k ) || 0 ) !== ( la.get( k ) || 0 ) ) {
			const [ of, node, block, line ] = k.split( '\t' );
			out.push( { kind: 'problem', of, node, block, line, before: lb.get( k ) || 0, after: la.get( k ) || 0 } );
		}
	}
	return { changes: out, reasons };
}

// ---------------------------------------------------------------- the intent of a change
// { "changes": [ { "why", "fault", "surfaces", "settings", "nodes", "values", "blocks", "lines", "kinds" } ] }. Every entry names its fault, its surfaces and the
// blocks' places or the values it writes, and every name in it must have changed: a wide entry explains nothing, and one that did not come true fails. A changed
// value is explained by its own after value among `values`; one that now is what the draft renders needs only its node.
//   why       what the change does                                 fault     '<cause record>#<id>', '<id>' when one record alone holds it, or 'other: <the work>'
//   surfaces  '<client>/<surface>', each by name                   settings  a setting ('padding') or a path under it ('padding.mobile'); a property for an agreed difference;
//                                                                            one declaration of a block's Custom CSS by its full path ('sgsCustomCss.gap [&]')
//   nodes     draft finders ('Root/12#0')                          values    the after values ("null" for one no longer written, "agreed by D-4" for an agreed difference)
//   blocks    'sgs/text'                                           lines     a problem line whole, or its start in 30 characters or more
//   kinds     'value', 'agreed', 'block', 'problem' ('value' and 'agreed' when absent, so a new problem line is never covered unasked)
const LISTS = [ 'surfaces', 'blocks', 'settings', 'values', 'nodes', 'kinds', 'lines' ];
const KINDS = [ 'value', 'agreed', 'block', 'problem' ];
const kindsOf = ( e ) => e.kinds ?? [ 'value', 'agreed' ];

export function readIntent( json ) {
	const list = json?.changes;
	if ( ! Array.isArray( list ) ) {
		throw new Error( 'an intent file is { "changes": [ { "why": "...", "fault": "...", "surfaces": [...], "settings": [...], "nodes": [...] } ] }' );
	}
	list.forEach( ( e, i ) => {
		const say = ( words ) => {
			throw new Error( `intent ${ i + 1 }${ words }` );
		};
		const bad = Object.keys( e ).filter( ( k ) => ! [ 'why', 'fault', ...LISTS ].includes( k ) );
		bad.length && say( `: unknown key ${ bad.join( ', ' ) } (known: why, fault, ${ LISTS.join( ', ' ) })` );
		for ( const k of [ 'why', 'fault' ] ) {
			String( e[ k ] ?? '' ).trim() || say( ` has no "${ k }"` );
		}
		LISTS.forEach( ( k ) => undefined !== e[ k ] && ( ! Array.isArray( e[ k ] ) || ! e[ k ].length ) && say( `: "${ k }" is a list with at least one entry, or left out` ) );
		( e.kinds ?? [] ).filter( ( k ) => ! KINDS.includes( k ) ).forEach( ( k ) => say( `: "${ k }" is no kind of change (${ KINDS.join( ', ' ) })` ) );
		e.surfaces || say( ' names no surfaces' );
		e.surfaces.filter( ( s ) => ! /^[\w-]+\/[\w-]+$/.test( s ) ).forEach( ( s ) => say( `: "${ s }" is no surface: name each as <client>/<surface>` ) );
		kindsOf( e ).some( ( k ) => [ 'value', 'agreed' ].includes( k ) ) && ! e.settings && say( ' names no settings' );
		e.nodes || e.values || e.lines || say( ' names neither the nodes nor the values it changes: it would explain a slip on the same pages' );
		e.settings?.filter( ( s ) => CSS === s || ( s.startsWith( `${ CSS }.` ) && ! / \[.*\]$/.test( s ) && `${ CSS }.(order)` !== s ) ).forEach( ( s ) => say( `: "${ s }" covers more than one rule of a block's Custom CSS: name each property with its rule as the change list prints it, ${ CSS }.<property> [<selector>]` ) );
		! e.nodes && e.values?.some( ( v ) => 'null' === String( v ) ) && say( ': "null" would explain every setting that goes: name the nodes it goes from' );
		e.lines?.some( ( l ) => ! String( l ).trim() ) && say( ': a blank line is in every problem line' );
	} );
	return list;
}

// Whether every fault an intent names is one a cause record holds. records: { '<record name>': [ ids ] }. Throws on one it cannot place.
export function checkFaults( intents, records ) {
	intents.forEach( ( e, i ) => {
		if ( /^other: \S/.test( e.fault ) ) {
			return;
		}
		const [ id, record = null ] = e.fault.split( '#' ).reverse();
		const held = Object.keys( records ).filter( ( r ) => ( ! record || r === record ) && records[ r ].includes( id ) );
		if ( 1 !== held.length ) {
			throw new Error( `intent ${ i + 1 }: fault "${ e.fault }" is ${ held.length ? `in ${ held.length } cause records (${ held.join( ', ' ) }): write <record>#${ id }` : `in no cause record (${ Object.keys( records ).join( ', ' ) || 'none found' })` }` );
		}
	} );
}

// `padding` covers `padding.mobile.top`; `padding.top` covers it as well (the tier is no part of the setting); a problem line is covered by a setting it names.
const onSetting = ( c, s ) => {
	if ( 'problem' === c.kind ) {
		return new RegExp( `(^|[^\\w-])${ s.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }($|[^\\w-])` ).test( c.line );
	}
	return [ c.path, c.setting ].some( ( p ) => p === s || p === `agreed ${ s }` || p?.startsWith( `${ s }.` ) );
};
const onValue = ( c, v ) => [ 'value', 'agreed' ].includes( c.kind ) && ( String( v ) === String( c.after ) || JSON.stringify( v ) === c.after );
const LINE_START = 30;
const onLine = ( c, l ) => 'problem' === c.kind && ( c.line === l || ( l.trim().length >= LINE_START && c.line.startsWith( l ) ) );
const TESTS = { surfaces: ( key, c, x ) => x === key, blocks: ( key, c, x ) => x === c.block, nodes: ( key, c, x ) => x === c.node, settings: ( key, c, x ) => 'block' !== c.kind && onSetting( c, x ), values: ( key, c, x ) => onValue( c, x ), lines: ( key, c, x ) => onLine( c, x ) };

const isValue = ( c ) => [ 'value', 'agreed' ].includes( c.kind );
const covers = ( e, key, c, but = null ) => kindsOf( e ).includes( c.kind ) && Object.entries( TESTS ).every( ( [ k, on ] ) => ! e[ k ] || k === but || ( 'lines' === k && 'problem' !== c.kind ) || e[ k ].some( ( x ) => on( key, c, x ) ) );

// The entry that explains a change, or null. A value is explained when the entry names it, or names its node and the value is now the draft's own.
export function intentOf( intents, key, c ) {
	return intents.find( ( e ) => ( isValue( c ) && ! e.values ? c.onDraft && covers( e, key, c ) : covers( e, key, c ) || ( isValue( c ) && c.onDraft && e.nodes && covers( e, key, c, 'values' ) ) ) ) ?? null;
}
// The entry that names a changed value's setting and node, whatever value it says.
export const namedBy = ( intents, key, c ) => ( isValue( c ) ? intents.find( ( e ) => e.nodes && covers( e, key, c, 'values' ) ) ?? null : null );

// What each intent named that nothing covered by it changed: [ { why, claimed, unmet: [ '<list> <name>' ] } ], for the entries with a shortfall. matched: [ { key, c, entry } ].
export function unmetClaims( intents, matched ) {
	return intents.map( ( e ) => {
		const mine = matched.filter( ( m ) => m.entry === e );
		const names = Object.keys( TESTS ).flatMap( ( k ) => ( e[ k ] ?? [] ).map( ( x ) => [ k, x ] ) );
		return { why: e.why, fault: e.fault, claimed: names.length, matched: mine.length, unmet: names.filter( ( [ k, x ] ) => ! mine.some( ( m ) => TESTS[ k ]( m.key, m.c, x ) ) ).map( ( [ k, x ] ) => `${ k.replace( /s$/, '' ) } ${ x }` ) };
	} );
}

// ---------------------------------------------------------------- is the reader itself working
// A small page read and compared with a copy that differs in four known ways: every fault the answer shows, [] when it finds exactly those four.
export function readerFaults() {
	const page = ( top, extra, words ) => fillValues( {
		tree: { blocks: [ { name: 'sgs/container', attributes: { className: 'cr-ref-planted-0', padding: { mobile: { top }, desktop: { top: '8px' } } }, innerBlocks: [ { name: 'sgs/text', attributes: { className: 'cr-ref-planted-1', textColour: 'ink' }, innerBlocks: [] }, ...extra ] } ] },
		report: {
			writes: [ { node: 'cr-ref-planted-0', attr: 'padding', prop: 'padding-top', how: 'tiers', widths: [ 375 ], after: { mobile: { top } } } ],
			confirm: [ { node: 'cr-ref-planted-0', attribute: 'padding', property: 'padding-top', state: 'default', slot: '', width: 375, renderedDraft: '4px' } ], notes: [ words ],
		},
		origin: { 'cr-ref-planted-0': { tpl: 'Root/1#0' }, 'cr-ref-planted-1': { tpl: 'Root/2#0' } },
	} );
	const { changes } = compareFills( page( '4px', [], 'one' ), page( '9px', [ { name: 'sgs/icon', attributes: {}, innerBlocks: [] } ], 'two' ) );
	const found = changes.map( ( c ) => [ c.kind, c.path ?? c.block, c.before, c.after, c.towards ?? '' ].join( ' ' ) ).sort();
	const planted = [ 'block sgs/icon  sgs/icon ', 'problem  0 1 ', 'problem  1 0 ', 'value padding.mobile.top "4px" "9px" further' ];
	const faults = planted.filter( ( p ) => ! found.includes( p ) ).map( ( p ) => `planted and not found: ${ p }` ).concat( found.filter( ( f ) => ! planted.includes( f ) ).map( ( f ) => `found and not planted: ${ f }` ) );
	changes.some( ( c ) => intentOf( [], 'a/b', c ) ) && faults.push( 'a change was explained with no intent' );
	return faults;
}

// The same Fill read again with one setting added to a block of it and one problem line more: words when those two are not what the comparison finds, else null.
export function plantedFault( run ) {
	const copy = structuredClone( { tree: run.tree, report: { ...run.report, notes: [ ...( run.report.notes || [] ), 'a planted problem line' ] } } );
	const blocks = [];
	const walk = ( list ) => list.forEach( ( b ) => ( blocks.push( b ), walk( b.innerBlocks || [] ) ) );
	walk( Array.isArray( copy.tree ) ? copy.tree : copy.tree.blocks || [] );
	if ( ! blocks.length ) {
		return 'the page Fill wrote holds no block';
	}
	const block = blocks[ Math.floor( blocks.length / 2 ) ];
	block.attributes = { ...block.attributes, plantedSetting: { mobile: '9px' } };
	const { changes } = compareFills( fillValues( run ), fillValues( { ...run, ...copy } ) );
	const found = changes.map( ( c ) => ( 'value' === c.kind ? `${ c.path } ${ c.after }` : `${ c.kind } ${ c.line }` ) ).sort();
	return 2 === found.length && 'plantedSetting.mobile "9px"' === found[ 0 ] && found[ 1 ].includes( 'a planted problem line' ) ? null : `two planted differences came back as ${ found.length } (${ clip( found.join( '; ' ), 200 ) })`;
}

// Why one surface's record cannot be compared, or null: it holds nothing, or a value changed in a copy of it is not found.
export function recordFault( record ) {
	const all = Object.keys( record.values );
	if ( ! record.nodes.length || ! all.length ) {
		return `it reads ${ record.nodes.length } block(s) and ${ all.length } value(s)`;
	}
	const keys = all.filter( ( k ) => ! k.endsWith( `\t${ CSS }` ) );
	if ( ! keys.length ) {
		return null;
	}
	const at = keys[ Math.floor( keys.length / 2 ) ];
	const { changes } = compareFills( record, { ...record, values: { ...record.values, [ at ]: [ '"a planted value"', ...record.values[ at ].slice( 1 ) ] } } );
	return 1 === changes.length && '"a planted value"' === changes[ 0 ].after ? null : `a value planted in it came back as ${ changes.length } change(s)`;
}

const FLOOR = 0.9;
export const farLess = ( n, was ) => n < was * FLOOR && was - n > 2;
// Whether the after side reads far less of a surface than the before side: words, or null.
export function floorFault( before, after ) {
	const size = ( r ) => [ [ 'block', r.nodes.length ], [ 'value', Object.keys( r.values ).length ] ];
	const fell = size( after ).map( ( [ what, n ], i ) => [ what, size( before )[ i ][ 1 ], n ] ).find( ( [ , was, n ] ) => farLess( n, was ) );
	return fell ? `it reads ${ fell[ 2 ] } ${ fell[ 0 ] }(s) after and ${ fell[ 1 ] } before` : null;
}

// ---------------------------------------------------------------- the answer as text
const clip = ( s, n ) => ( String( s ).length > n ? `${ String( s ).slice( 0, n - 1 ) }…` : String( s ) );
const shown = ( v ) => ( null === v ? '(not written)' : clip( v, 90 ) );
// A change of value as words. Two long texts that share most of themselves (a block's Custom CSS) show the rules or words that differ, in full as far as 240 characters.
export function shownChange( before, after ) {
	if ( null === before || null === after || Math.max( before.length, after.length ) <= 90 ) {
		return `${ shown( before ) } -> ${ shown( after ) }`;
	}
	const least = Math.min( before.length, after.length );
	let from = 0;
	while ( from < least && before[ from ] === after[ from ] ) {
		from++;
	}
	let end = 0;
	while ( end < least - from && before.at( -1 - end ) === after.at( -1 - end ) ) {
		end++;
	}
	// Back to the start of the rule or word the difference is in.
	from = Math.max( before.lastIndexOf( '& ', from ), before.lastIndexOf( '; ', from ) + 1, before.lastIndexOf( ' ', from - 1 ) - 20, 0 );
	const part = ( v ) => clip( v.slice( from, v.length - end ).trim(), 240 ) || '(nothing)';
	return `${ from ? '…' : '' }${ part( before ) } -> ${ from ? '…' : '' }${ part( after ) }`;
}
const drift = ( c ) => ( c.towards ? `, ${ c.towards } ${ 'nearer' === c.towards ? 'to' : 'from' } the draft's ${ c.draft }` : '' );
const where = ( c ) => [ c.state && `state ${ c.state }`, c.tier && `at ${ c.tier }`, c.widths?.length && `read at ${ c.widths.join( ', ' ) }px` ].filter( Boolean ).join( ', ' );

// The kind of change a line is counted under: many places that change one way read as one line of the summary.
export const groupKey = ( c ) => ( [ 'value', 'agreed' ].includes( c.kind ) ? `${ 'agreed' === c.kind ? 'row excused or opened, ' : '' }${ c.block } ${ c.path }: ${ shownChange( c.before, c.after ) }${ 'further' === c.towards ? ' (AWAY FROM THE DRAFT)' : c.otherValue ? ' (an intent names this setting and not this value: add the value to its "values" if it is meant)' : '' }` : 'block' === c.kind ? `block ${ c.before ?? '(none)' } -> ${ c.after ?? '(gone)' }` : `${ c.after > c.before ? 'new' : 'gone' } ${ c.of } line, ${ c.block || 'no block' }: ${ problemKind( c.line.replace( /^.*?: /, '' ) ) }` );

export function changeLine( key, c ) {
	if ( [ 'value', 'agreed' ].includes( c.kind ) ) {
		return `${ key } | ${ c.block } ${ c.node } | ${ c.path }${ where( c ) ? ` (${ where( c ) })` : '' } | ${ shownChange( c.before, c.after ) }${ drift( c ) } | ${ clip( c.after === null ? `no longer written; was: ${ c.wasReason }` : c.reason, 160 ) }`;
	}
	return 'block' === c.kind ? `${ key } | block ${ c.node } | ${ c.before ?? '(none)' } -> ${ c.after ?? '(gone)' }` : `${ key } | ${ c.of } line ${ c.before } -> ${ c.after } | ${ c.block } ${ c.node } | ${ clip( c.line, 200 ) }`;
}

// result: { surfaces: { key: { changes: [ { ..., intent, why } ], reasons, blocks, values } }, failed: [ { key, side, error } ], refused: [ key ], claims (unmetClaims), readers: [ faults ],
//   needs: [ { what, files, check } ], unseen: [ { what, why } ], filled }. The verdict is judge()'s own (lib/value-judge.mjs).
export function formatResult( { surfaces, failed = [], refused = [], claims = [], readers = [], needs = [], unseen = [], filled = 0 }, { lines = 12 } = {} ) {
	const out = [];
	const all = Object.entries( surfaces ).flatMap( ( [ key, s ] ) => s.changes.map( ( c ) => ( { key, c } ) ) );
	const loose = all.filter( ( x ) => ! x.c.intent );
	const count = ( list, kind ) => list.filter( ( x ) => kind === x.c.kind ).length;
	const split = ( list ) => `${ count( list, 'value' ) } value(s), ${ count( list, 'block' ) } block(s), ${ count( list, 'problem' ) } problem line(s)${ count( list, 'agreed' ) ? `, ${ count( list, 'agreed' ) } row(s) an agreed difference excuses or opens` : '' }`;
	const table = ( title, list, cap = lines ) => {
		const groups = new Map();
		for ( const x of list ) {
			const g = groupKey( x.c );
			groups.has( g ) || groups.set( g, [] );
			groups.get( g ).push( x );
		}
		out.push( '', `${ title }: ${ split( list ) }, ${ groups.size } kind(s) of change` );
		const order = { value: 0, agreed: 1, block: 2, problem: 3 };
		const away = ( xs ) => ( 'further' === xs[ 0 ].c.towards ? 0 : 1 );
		for ( const [ g, xs ] of [ ...groups ].sort( ( a, b ) => away( a[ 1 ] ) - away( b[ 1 ] ) || order[ a[ 1 ][ 0 ].c.kind ] - order[ b[ 1 ][ 0 ].c.kind ] || b[ 1 ].length - a[ 1 ].length ).slice( 0, cap ) ) {
			const c = xs[ 0 ].c;
			out.push( `  ${ String( xs.length ).padStart( 4 ) } x ${ g }`, `         on ${ clip( [ ...new Set( xs.map( ( x ) => x.key ) ) ].join( ', ' ), 200 ) }; e.g. ${ c.node || 'the page' }${ [ 'value', 'agreed' ].includes( c.kind ) ? `${ drift( c ) }: ${ clip( null === c.after ? `was ${ c.wasReason }` : c.reason, 160 ) }` : '' }` );
		}
		groups.size > cap && out.push( `  and ${ groups.size - cap } more kind(s): see the full list` );
	};
	if ( readers.length ) {
		out.push( `READER BROKEN, nothing below can be relied on: ${ readers.join( '; ' ) }`, '' );
	}
	const touched = Object.keys( surfaces ).filter( ( k ) => surfaces[ k ].changes.length );
	const read = Object.values( surfaces );
	const sum = ( k ) => read.reduce( ( n, s ) => n + ( s[ k ] ?? 0 ), 0 );
	if ( filled ) {
		out.push( `Compared: ${ filled } surface(s), ${ sum( 'blocks' ) } blocks, ${ sum( 'values' ) } saved values, a planted difference found in every one` );
	}
	if ( ! all.length && filled ) {
		out.push( `NOTHING CHANGED in what Fill writes: the same values, blocks and problem lines before and after on all ${ filled }` );
	} else if ( all.length ) {
		out.push( `${ touched.length } surface(s) changed: ${ clip( touched.join( ', ' ), 400 ) }` );
		all.length > loose.length && table( 'Inside the declared intent', all.filter( ( x ) => x.c.intent ) );
		// A value written before and by nothing now is listed apart and in full: a rare one must not fall among the kinds left out.
		const removed = ( x ) => [ 'value', 'agreed' ].includes( x.c.kind ) && null === x.c.after;
		const gone = loose.filter( removed );
		const rest = loose.filter( ( x ) => ! removed( x ) );
		gone.length && table( 'UNEXPLAINED AND REMOVED (written before, nothing now)', gone, Infinity );
		rest.length && table( 'UNEXPLAINED', rest );
		loose.length || out.push( '', 'Every change is inside the declared intent' );
	}
	const short = claims.filter( ( c ) => c.unmet.length );
	if ( claims.length ) {
		out.push( '', 'What each intent said, against what changed:' );
		claims.forEach( ( c ) => out.push( `  ${ c.fault }: covers ${ c.matched } change(s); ${ c.claimed - c.unmet.length } of the ${ c.claimed } names in it changed${ c.unmet.length ? `. DID NOT CHANGE: ${ clip( c.unmet.join( ', ' ), 400 ) }` : '' }` ) );
		short.length && out.push( '  An intent that names something the change does not alter is wrong, or the change did not act there' );
	}
	if ( failed.length ) {
		out.push( '', `NOT COMPARED, no usable result: ${ failed.length }` );
		failed.forEach( ( f ) => out.push( `  ${ f.key } (${ f.side }): ${ clip( f.error, 260 ) }` ) );
	}
	if ( refused.length ) {
		out.push( '', `Fill refuses ${ refused.length } surface(s) with the same words before and after, so they hold no value to compare: ${ refused.map( ( x ) => `${ x.key } (${ clip( x.words, 140 ) })` ).join( '; ' ) }` );
	}
	if ( needs.length ) {
		out.push( '', 'NOT JUDGED is never a pass: do not clone on it. The change also touches code or records this comparison cannot see, and harm there shows only once each check below has run:' );
		needs.forEach( ( n ) => out.push( `  - ${ n.what } (${ n.files.length } file(s): ${ clip( n.files.join( ', ' ), 300 ) })`, `    needs: ${ n.check }` ) );
	}
	if ( unseen.length ) {
		out.push( '', 'Never seen by this comparison, whatever the change:' );
		unseen.forEach( ( u ) => out.push( `  - ${ u.what }: ${ u.why }` ) );
	}
	return `${ out.join( '\n' ) }\n`;
}
