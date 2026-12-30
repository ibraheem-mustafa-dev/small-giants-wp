// What one Fill wrote, as a list two runs can be compared by, and the comparison (tools/value-check.mjs). Pure: records in, lists out.
//
//   fillValues( run )            one Fill's record: { nodes, values, problems }
//   compareFills( before, after) every value, block and problem line that differs between two such records
//   readIntent( json )           an intent file, checked; intentOf( intents, change ) the entry a change falls under, or null
//
// A block is known by the draft element it stands for (its origin finder), so a block that joins or leaves a page does not turn every
// later block into a change. A value's reason is what Fill's own report says of the write that set it.
import { problemKind } from './route-sweep.mjs';

const text = ( v ) => ( undefined === v ? undefined : JSON.stringify( v ) );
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
const placeless = ( line ) => String( line ).replace( REF, '' );

const reasonOf = ( w ) => [ w.how, w.prop && `draft ${ w.prop }`, w.slot && `on ${ w.slot }`, w.note, w.from && `from ${ text( w.from ) }`, w.group && `group ${ text( w.group ) }` ].filter( Boolean ).join( '; ' );

// run: { tree (filled.tree.json), report (fill-report.json), origin (<surface>.origin.json: ref -> { tpl }), snapshotPatch, siteOptions, handover, stopped }.
export function fillValues( { tree, report = {}, origin = {}, siteOptions = null, stopped = null } ) {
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
	const problems = [];
	const add = ( kind, ref, block, line ) => problems.push( [ kind, at( ref ), block ?? '', placeless( line ) ] );
	stopped && add( 'stopped', null, '', stopped );
	( report.unmapped || [] ).forEach( ( u ) => add( 'unmapped', u.node, u.block, `${ u.state ? `${ u.state } ` : '' }${ u.slot ? `${ u.slot } ` : '' }${ u.property ?? '' } ${ text( u.value ) ?? '' }: ${ u.reason }` ) );
	( report.handover || [] ).forEach( ( h ) => add( 'handover', h.node, h.block, `${ h.owner } ${ h.kind } ${ h.slot ?? '' }: ${ h.reason ?? '' }` ) );
	( report.notes || [] ).forEach( ( n ) => add( 'note', null, '', n ) );
	( report.missingPaint || [] ).forEach( ( m ) => add( 'missing paint', null, '', text( m ) ) );
	( report.emptyPictures || [] ).forEach( ( m ) => add( 'empty picture', m?.node, m?.block, text( m ) ) );
	( report.layoutGaps || [] ).forEach( ( m ) => add( 'layout gap', m?.node, m?.block, text( m ) ) );
	return { nodes, values, problems };
}

// The width tier and state a path names, with the report's own state and widths where the path names none.
export function placeOf( path, state = null, widths = [] ) {
	const parts = path.split( '.' );
	const tier = parts.find( ( p ) => TIERS.includes( p ) ) ?? ( /(Mobile|Tablet|Desktop)$/.exec( parts[ 0 ] )?.[ 1 ].toLowerCase() ?? null );
	return { setting: parts.filter( ( p ) => ! TIERS.includes( p ) ).join( '.' ), tier, state: state ?? ( STATE.exec( parts[ 0 ] )?.[ 1 ].toLowerCase() || null ), widths: widths || [] };
}

const lineKey = ( p ) => p.join( '\t' );
const counted = ( list ) => list.reduce( ( m, p ) => m.set( lineKey( p ), ( m.get( lineKey( p ) ) || 0 ) + 1 ), new Map() );

// Every difference between two records of one surface, each { kind, node, block, ... }:
//   value    a setting whose saved value differs: setting, path, tier, state, widths, before, after, reason (of the after side), wasReason
//   block    a block that joined, left, or changed kind: before, after (block names, null for none)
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
		out.push( { kind: 'value', node, block: ( is.get( node ) ?? was.get( node ) )?.block ?? 'site', path, ...placeOf( path, from[ 2 ], from[ 3 ] ), before: b ? b[ 0 ] : null, after: a ? a[ 0 ] : null, reason: a ? a[ 1 ] : 'no longer written', wasReason: b ? b[ 1 ] : null } );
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
// { "changes": [ { "why", "surfaces", "blocks", "settings", "values", "nodes", "kinds" } ] }: every key but `why` narrows what the entry covers.
//   surfaces  '<client>/<surface>', '<surface>' on any client, or '<client>/*'      blocks    'sgs/text'
//   settings  a setting ('padding') or a path under it ('padding.mobile')            values    the after values allowed ("null" for one no longer written)
//   nodes     draft finders ('Root/12#0')                                            kinds     'value', 'block', 'problem' (value and problem when absent)
const LISTS = [ 'surfaces', 'blocks', 'settings', 'values', 'nodes', 'kinds' ];

export function readIntent( json ) {
	const list = json?.changes;
	if ( ! Array.isArray( list ) ) {
		throw new Error( 'an intent file is { "changes": [ { "why": "...", "surfaces": [...], "blocks": [...], "settings": [...] } ] }' );
	}
	list.forEach( ( e, i ) => {
		const bad = Object.keys( e ).filter( ( k ) => 'why' !== k && ! LISTS.includes( k ) );
		if ( bad.length ) {
			throw new Error( `intent ${ i + 1 }: unknown key ${ bad.join( ', ' ) } (known: why, ${ LISTS.join( ', ' ) })` );
		}
		if ( ! String( e.why ?? '' ).trim() ) {
			throw new Error( `intent ${ i + 1 } has no "why"` );
		}
		LISTS.forEach( ( k ) => {
			if ( undefined !== e[ k ] && ( ! Array.isArray( e[ k ] ) || ! e[ k ].length ) ) {
				throw new Error( `intent ${ i + 1 }: "${ k }" is a list with at least one entry, or left out` );
			}
		} );
		// A change names what it is for: an entry open to any block and any setting would explain a slip as well.
		if ( ! e.blocks && ! e.settings && ! e.nodes ) {
			throw new Error( `intent ${ i + 1 } names no block, setting or node: it would explain every change` );
		}
	} );
	return list;
}

const onSurface = ( key, s ) => s === key || s === key.split( '/' )[ 1 ] || ( s.endsWith( '/*' ) && key.startsWith( s.slice( 0, -1 ) ) );
// `padding` covers `padding.mobile.top`; `padding.top` covers it as well (the tier is no part of the setting); a problem line is covered by a setting it names.
const onSetting = ( c, s ) => {
	if ( 'problem' === c.kind ) {
		return new RegExp( `(^|[^\\w-])${ s.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }($|[^\\w-])` ).test( c.line );
	}
	return [ c.path, c.setting ].some( ( p ) => p === s || p?.startsWith( `${ s }.` ) );
};

export function intentOf( intents, key, c ) {
	return intents.find( ( e ) => ( e.kinds ?? [ 'value', 'problem' ] ).includes( c.kind )
		&& ( ! e.surfaces || e.surfaces.some( ( s ) => onSurface( key, s ) ) )
		&& ( ! e.blocks || e.blocks.includes( c.block ) )
		&& ( ! e.nodes || e.nodes.includes( c.node ) )
		&& ( ! e.settings || ( 'block' !== c.kind && e.settings.some( ( s ) => onSetting( c, s ) ) ) )
		&& ( ! e.values || ( 'value' === c.kind && e.values.some( ( v ) => String( v ) === String( c.after ) || JSON.stringify( v ) === c.after ) ) ) ) ?? null;
}

// ---------------------------------------------------------------- the answer as text
const clip = ( s, n ) => ( String( s ).length > n ? `${ String( s ).slice( 0, n - 1 ) }…` : String( s ) );
const shown = ( v ) => ( null === v ? '(not written)' : clip( v, 90 ) );
const where = ( c ) => [ c.state && `state ${ c.state }`, c.tier && `at ${ c.tier }`, c.widths?.length && `read at ${ c.widths.join( ', ' ) }px` ].filter( Boolean ).join( ', ' );

// The kind of change a line is counted under: many places that change one way read as one line of the summary.
export const groupKey = ( c ) => ( 'value' === c.kind ? `${ c.block } ${ c.path }: ${ shown( c.before ) } -> ${ shown( c.after ) }` : 'block' === c.kind ? `block ${ c.before ?? '(none)' } -> ${ c.after ?? '(gone)' }` : `${ c.after > c.before ? 'new' : 'gone' } ${ c.of } line, ${ c.block || 'no block' }: ${ problemKind( c.line.replace( /^.*?: /, '' ) ) }` );

export function changeLine( key, c ) {
	if ( 'value' === c.kind ) {
		return `${ key } | ${ c.block } ${ c.node } | ${ c.path }${ where( c ) ? ` (${ where( c ) })` : '' } | ${ shown( c.before ) } -> ${ shown( c.after ) } | ${ clip( c.after === null ? `no longer written; was: ${ c.wasReason }` : c.reason, 160 ) }`;
	}
	return 'block' === c.kind ? `${ key } | block ${ c.node } | ${ c.before ?? '(none)' } -> ${ c.after ?? '(gone)' }` : `${ key } | ${ c.of } line ${ c.before } -> ${ c.after } | ${ c.block } ${ c.node } | ${ clip( c.line, 200 ) }`;
}

// result: { surfaces: { key: { changes: [ { ..., intent } ], reasons } }, failed: [ { key, side, error } ], stopped, unseen: [ { what, why } ] }.
export function formatResult( { surfaces, failed = [], unseen = [], filled = 0 }, { lines = 12 } = {} ) {
	const out = [];
	const all = Object.entries( surfaces ).flatMap( ( [ key, s ] ) => s.changes.map( ( c ) => ( { key, c } ) ) );
	const loose = all.filter( ( x ) => ! x.c.intent );
	const count = ( list, kind ) => list.filter( ( x ) => kind === x.c.kind ).length;
	const split = ( list ) => `${ count( list, 'value' ) } value(s), ${ count( list, 'block' ) } block(s), ${ count( list, 'problem' ) } problem line(s)`;
	const table = ( title, list ) => {
		const groups = new Map();
		for ( const x of list ) {
			const g = groupKey( x.c );
			groups.has( g ) || groups.set( g, [] );
			groups.get( g ).push( x );
		}
		out.push( '', `${ title }: ${ split( list ) }, ${ groups.size } kind(s) of change` );
		const order = { value: 0, block: 1, problem: 2 };
		for ( const [ g, xs ] of [ ...groups ].sort( ( a, b ) => order[ a[ 1 ][ 0 ].c.kind ] - order[ b[ 1 ][ 0 ].c.kind ] || b[ 1 ].length - a[ 1 ].length ).slice( 0, lines ) ) {
			out.push( `  ${ String( xs.length ).padStart( 4 ) } x ${ g }`, `         on ${ clip( [ ...new Set( xs.map( ( x ) => x.key ) ) ].join( ', ' ), 200 ) }; e.g. ${ xs[ 0 ].c.node || 'the page' }${ 'value' === xs[ 0 ].c.kind ? `: ${ clip( xs[ 0 ].c.after === null ? `was ${ xs[ 0 ].c.wasReason }` : xs[ 0 ].c.reason, 160 ) }` : '' }` );
		}
		groups.size > lines && out.push( `  and ${ groups.size - lines } more kind(s): see the full list` );
	};
	const touched = Object.keys( surfaces ).filter( ( k ) => surfaces[ k ].changes.length );
	if ( ! all.length && filled ) {
		out.push( `NOTHING CHANGED: Fill writes the same values, blocks and problem lines before and after on all ${ filled } surface(s) compared` );
	} else if ( filled ) {
		out.push( `${ filled } surface(s) compared, ${ touched.length } changed: ${ clip( touched.join( ', ' ), 400 ) }` );
		all.length > loose.length && table( 'Inside the declared intent', all.filter( ( x ) => x.c.intent ) );
		loose.length ? table( 'UNEXPLAINED', loose ) : out.push( '', 'Every change is inside the declared intent' );
	}
	if ( failed.length ) {
		out.push( '', `NOT COMPARED, a Fill ended without a result: ${ failed.length }` );
		failed.forEach( ( f ) => out.push( `  ${ f.key } (${ f.side }): ${ clip( f.error, 200 ) }` ) );
	}
	if ( unseen.length ) {
		out.push( '', 'This run could not see:' );
		unseen.forEach( ( u ) => out.push( `  - ${ u.what }: ${ u.why }` ) );
	}
	return `${ out.join( '\n' ) }\n`;
}
