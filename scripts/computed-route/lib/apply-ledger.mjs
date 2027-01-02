// The client's accepted differences (qa/divergences.json) as the applier reads them. A row naming a cr-ref matches on the
// ref, its state and its property; a free-text row matches on its surface (scope) and property, narrowed by its `block`
// (or a block-slug `node`), its `part` and its `surfaces` list: a ruling about one thing that names a page and a property
// must not excuse everything else there. A match is never written.
// The index refuses a ruling that could excuse unrelated work (`refusals`): a property an applier family can write
// (lib/apply-writable.mjs) with no cr-ref node, no block and no part, or a `surfaces` entry naming no surface of the client.
import fs from 'node:fs';
import path from 'node:path';
import { writableProps } from './apply-writable.mjs';
import { addEntries, everySite, load, nextId, OWN_BOX, partCovers } from './ledger.mjs';
import { blockClass } from '../../parity/lib/divergences.mjs';

const words = ( s ) => String( s ?? '' ).toLowerCase().split( /[^a-z0-9*-]+/ ).filter( Boolean );
const BLOCK_SLUG = /^sgs\/[\w-]+$/;

const blockOf = ( r ) => r.block ?? ( BLOCK_SLUG.test( String( r.node ?? '' ).trim() ) ? String( r.node ).trim() : null );

export function ledgerIndex( rows = [], { surfaces = null, writable = null } = {} ) {
	// An entry about what the group sweep saw (lib/sweep-verdict.mjs, `seen`) names no element and rules no write; neither does a
	// text colour not copied (`textColour`) or ruled words (`wording`), which change what Fill reads off the draft.
	const index = rows.filter( ( r ) => undefined === r.seen && undefined === r.textColour && undefined === r.wording ).map( ( r ) => ( {
		id: r.id,
		refs: String( r.node ?? '' ).match( /cr-ref-[\w-]+/g ) || [],
		scope: words( r.scope ),
		state: r.state ?? '*',
		props: words( r.property ),
		block: blockOf( r ),
		part: r.part ? String( r.part ).toLowerCase() : null,
		on: r.on ?? null,
		surfaces: r.surfaces ?? null,
		apply: r.apply ?? null,
	} ) );
	const refused = refusals( index, { surfaces, writable: writable ?? writableProps() } );
	if ( refused.length ) {
		throw new Error( `${ path.join( 'qa', 'divergences.json' ) } holds ${ refused.length } ruling${ 1 === refused.length ? '' : 's' } the applier refuses, because each could excuse work it was never meant to cover:\n${ refused.map( ( x ) => `  ${ x.id }: ${ x.why }` ).join( '\n' ) }` );
	}
	return index;
}

// A property covers its longhands; `gap` is the shorthand of `row-gap` and `column-gap`.
const propHit = ( row, prop ) => row.props.includes( '*' ) || row.props.includes( prop ) || row.props.some( ( p ) => prop.startsWith( `${ p }-` ) ) || ( row.props.includes( 'gap' ) && /^(row|column)-gap$/.test( prop ) );

// [ { id, why } ] for every ruling of the index that is too wide to keep. `surfaces` (names of the client's surfaces; null skips the check)
// and `writable` (the properties a family can write) come from the caller.
export function refusals( index, { surfaces = null, writable = [] } ) {
	const out = [];
	for ( const row of index ) {
		if ( null !== row.surfaces ) {
			const named = Array.isArray( row.surfaces ) ? row.surfaces : [];
			const unknown = surfaces ? named.filter( ( s ) => ! surfaces.includes( s ) ) : [];
			if ( ! named.length || unknown.length ) {
				out.push( { id: row.id, why: named.length ? `\`surfaces\` names ${ unknown.map( ( s ) => `"${ s }"` ).join( ', ' ) }, which is no surface in the page map; use a surface name from the client's surfaces.json` : '`surfaces` is empty; list the surfaces it covers or remove the field' } );
			}
		}
		const keys = Object.keys( row.apply ?? {} ).filter( ( k ) => ! [ 'when', 'remove', 'set' ].includes( k ) );
		if ( keys.length || ( row.apply && ! row.block && ! row.refs.length ) ) {
			out.push( { id: row.id, why: keys.length ? `\`apply\` holds ${ keys.join( ', ' ) }; it takes only when, remove and set` : '`apply` names no block or cr-ref node, so it would change every block' } );
		}
		const reaches = writable.filter( ( p ) => propHit( row, p ) );
		if ( reaches.length && ! row.refs.length && ! row.block && ! row.part ) {
			out.push( { id: row.id, why: `property "${ row.props.join( ', ' ) }" is one the applier writes (${ reaches.slice( 0, 3 ).join( ', ' ) }${ reaches.length > 3 ? ', ...' : '' }) and the ruling names no element: add \`node\` (a cr-ref), \`block\` (a block slug such as sgs/timeline) or \`part\`` } );
		}
	}
	return out;
}

// A client's accepted differences, indexed from its build folder; a ruling the applier refuses throws. A clone's run asks this before
// its first stage, so a wrong page name stops it there and not at Apply.
export function clientLedger( build ) {
	const index = readLedger( build );
	HELD.set( index, build );
	return index;
}

function readLedger( build ) {
	const file = path.join( build, 'qa', 'divergences.json' );
	return ledgerIndex( [ ...everySite( 'writing' ), ...( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [] ) ], { surfaces: surfaceNames( build ) } );
}

// The indexes this process holds, each with the build folder it was read from.
const HELD = new Map();

// The list as the file states it now, put into the index the run holds, so every step holding it asks the same list. An index made
// by hand (a test's) is returned as it is.
export function ledgerNow( index ) {
	if ( HELD.has( index ) ) {
		index.splice( 0, index.length, ...readLedger( HELD.get( index ) ) );
	}
	return index;
}

// Names values a step saved on purpose other than the draft's: `entries` (ledger entries without their number) go into `file` and
// into every index this process holds of it. An entry dated with the requirement it follows is worked out again by the next Fill
// (lib/ledger.mjs::fillLedger), as Fill's own are. Returns the entries added.
export function nameDifferences( file, entries ) {
	const added = entries.flatMap( ( e ) => addEntries( file, [ { id: nextId( load( file ) ), ...e } ] ) );
	added.length && [ ...HELD ].filter( ( [ , build ] ) => path.resolve( build, 'qa', 'divergences.json' ) === path.resolve( file ) ).forEach( ( [ index ] ) => ledgerNow( index ) );
	return added;
}

// The surface names of a client's build folder: its surfaces.json keys and its page map's slugs.
export function surfaceNames( build ) {
	const read = ( f ) => ( fs.existsSync( path.join( build, f ) ) ? JSON.parse( fs.readFileSync( path.join( build, f ), 'utf8' ) ) : null );
	const surfaces = read( 'surfaces.json' );
	const pageMap = read( 'page-map.json' );
	return [ ...new Set( [ ...Object.keys( surfaces ?? {} ), ...( Array.isArray( pageMap ) ? pageMap : [] ).map( ( p ) => p.slug ).filter( Boolean ) ] ) ];
}

const onSurface = ( row, surface ) => ( row.surfaces ? row.surfaces.includes( surface ) : row.scope.includes( surface ) || row.scope.includes( '*' ) || row.scope.includes( 'every' ) );

// How far out from a part the block a ruling names stands, -1 where it covers none: `chain` is the classes of the part's element, then of each
// element holding it. A ruling that names a class (`on`), or a whole block (`block` with no `part`), stands on that element and on what it
// holds that has no framework class of its own (the frame inside a map, the handles of WooCommerce's price slider); anything named inside it
// is another part, covered by its own name only.
const heldBy = ( row, chain, part ) => {
	const bare = ( to ) => to >= 0 && chain.slice( 0, to ).every( ( names ) => ! names.length );
	if ( row.on && bare( chain.findIndex( ( names ) => names.includes( row.on ) ) ) ) {
		return 0;
	}
	const depth = row.block ? chain.findIndex( ( names ) => names.includes( blockClass( row.block ) ) ) : -1;
	if ( depth > 0 && ! row.part && bare( depth ) ) {
		return depth;
	}
	return 0 === depth || ( depth > 0 && row.part ) ? ( partCovers( row.part, depth ? part : 'root' ) ? depth : -1 ) : -1;
};

// Whether a ruling covers a place: a named cr-ref (and its part, where it names one), or its surface (scope or `surfaces`), block and
// part (lib/ledger.mjs::partCovers).
export function placeHit( row, { ref, surface, block = null, part = null } ) {
	const named = onSurface( row, surface );
	const here = partCovers( row.part, part );
	return row.refs.length ? row.refs.includes( ref ) && ( ! row.part || here || ( OWN_BOX.includes( row.part ) && OWN_BOX.includes( part ?? '' ) ) ) : named && ( ! row.block || row.block === block ) && here;
}

// The number of the ruling that covers a write, or null. `chain` (the classes of the part's element, then of each element holding it) asks
// for every block the part stands in, the innermost first; without it the one `block` is asked for.
export function ledgerMatch( index, { ref, surface, block = null, state = '*', prop, part = null, chain = [] } ) {
	let best = null;
	for ( const row of index ) {
		const when = '*' === row.state || '*' === state || row.state === state;
		if ( ! when || ! propHit( row, prop ) ) {
			continue;
		}
		const depth = placeHit( row, { ref, surface, block, part } ) ? 0 : row.refs.length || ! onSurface( row, surface ) ? -1 : heldBy( row, chain, part );
		if ( depth >= 0 && ( ! best || depth < best.depth ) ) {
			best = { id: row.id, depth };
		}
	}
	return best?.id ?? null;
}
