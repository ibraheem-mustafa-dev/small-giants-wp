// The clone ledger's pairing of draft elements that no skeleton node, slot or located part names (lib/ledger-pairs.mjs::unpairedDraft), so each one that paints
// something is read like any pair (tools/clone-ledger.mjs). The draft elements are the route's own records; what is new is only where on the live page each
// one's twin is looked for, and the twin is never guessed from a position:
//   - node: the proposal row names a block (`sgs/site-header-row`), and exactly one skeleton node of that block carries no draft element of its own:
//     that node is the row's block, so the element is its pair;
//   - words: the element's own words are the key. Inside the live block of its nearest paired ancestor (the node or slot that holds its parent in the
//     inventory, else the surface's own block), the innermost shown element whose words are the same (compared lower-cased, the way a transform paints them);
//   - size: an element with no words of its own (a picture, an icon, a ground, a border) is looked for by its tag and its drawn size within 2px, in the same block.
// Twins claim their live element in order, so repeated copies of one element (a row of icons) pair one to one. An element the route removes on purpose
// (proposal row action `remove`) is not applicable, with the row's own reason. Pure functions: no browser, no site.
import { PAINT_INITIAL } from './skeleton-inventory.mjs';
import { unpairedStage } from './ledger-stage.mjs';

export const norm = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
export const SIZE_TOLERANCE = 2;

// What an inventory element may paint, from the record alone: 'words' (own words), 'media' (a drawing or picture), 'box' (a ground, border or shadow the
// inventory recorded where it differs from nothing, or any other element: its draft read says whether it paints), or null (a drawing's inner shape). A width cap is not paint.
export function staticPaint( e ) {
	if ( norm( e?.srcOwnText ) && norm( e?.words ) ) {
		return 'words';
	}
	if ( [ 'svg', 'img', 'picture', 'video' ].includes( String( e?.tag ).toLowerCase() ) ) {
		return 'media';
	}
	const paint = Object.keys( PAINT_INITIAL ).filter( ( k ) => 'max-width' !== k );
	for ( const v of Object.values( e?.resolved || {} ) ) {
		if ( v && 'object' === typeof v && paint.some( ( k ) => undefined !== v[ k ] ) ) {
			return 'box';
		}
	}
	// A wrapper whose ground or picture comes from a bound style value or a class (the record holds no `resolved` paint for it) is found out by the draft read:
	// every element but a drawing's inner shapes is looked for by tag and size, and one whose draft read paints nothing gives no row (tools/clone-ledger.mjs).
	return SVG_INNER.has( String( e?.tag ).toLowerCase() ) ? null : 'box';
}

// The elements inside a drawing: they have no box or paint of their own that a page compares apart from the drawing they belong to.
const SVG_INNER = new Set( [ 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'g', 'use', 'defs', 'stop', 'lineargradient', 'radialgradient', 'clippath', 'mask', 'text', 'tspan', 'symbol', 'pattern', 'filter', 'title', 'desc' ] );

// The plan for the unpaired draft elements `list` (lib/ledger-pairs.mjs::unpairedDraft's rows) of a surface whose targets are `targets`:
//   adopt: [ { target, key } ]  node targets that take the draft element their proposal row names
//   twins: [ target ]           new targets read like parts (`liveNth` set; `twin` says how the live element is looked for)
//   notApplicable: [ { key, reason } ]
// `inventory`: the surface's inventory (its elements' parentKey chain names the nearest paired ancestor).
export function twinPlan( { list, targets, inventory } ) {
	const byKey = new Map( ( inventory?.elements || [] ).map( ( e ) => [ e.key, e ] ) );
	const rootOfIndex = new Map( targets.filter( ( t ) => '' === t.slot ).map( ( t ) => [ t.index, t ] ) );
	const holder = new Map( targets.filter( ( t ) => t.draftKey ).map( ( t ) => [ t.draftKey, rootOfIndex.get( t.index ) ?? t ] ) );
	const top = targets.find( ( t ) => '' === t.slot && t.top ) ?? targets.find( ( t ) => '' === t.slot );
	const draftless = targets.filter( ( t ) => '' === t.slot && ! t.draftFinder );
	const adopted = new Set();
	const plan = { adopt: [], twins: [], notApplicable: [] };
	const ownerOf = ( key ) => {
		for ( let k = byKey.get( key )?.parentKey, n = 0; k && n < 80; n++ ) {
			if ( holder.has( k ) ) {
				return holder.get( k );
			}
			k = byKey.get( k )?.parentKey ?? null;
		}
		return top;
	};
	for ( const u of list ) {
		const kind = staticPaint( u.element );
		if ( ! kind ) {
			continue;
		}
		if ( 'remove' === u.row?.action ) {
			plan.notApplicable.push( { key: u.key, reason: `the route removes this element on purpose (proposal row ${ u.key }, action remove): ${ u.row.reason ?? 'no reason recorded' }` } );
			continue;
		}
		const block = u.row?.block && 'None' !== String( u.row.block ) ? u.row.block : null;
		const nodes = block ? draftless.filter( ( t ) => t.block === block && ! adopted.has( t ) ) : [];
		if ( 1 === nodes.length ) {
			adopted.add( nodes[ 0 ] );
			plan.adopt.push( { target: nodes[ 0 ], key: u.key } );
			continue;
		}
		const root = ownerOf( u.key );
		if ( ! root ) {
			plan.notApplicable.push( { key: u.key, reason: 'the surface has no block to look for it in' } );
			continue;
		}
		const verdict = unpairedStage( u.row, u.owner, u.problems );
		plan.twins.push( { id: `${ root.index }:twin:${ u.key }`, index: root.index, ref: root.ref, block: root.block, slot: `twin:${ u.key }`, parent: root.index, top: false, draftFinder: { tpl: u.key }, scope: null, draftKey: u.key, liveRoot: root.liveRoot, liveSlot: `[${ 'words' === kind ? 'words' : 'tag and size' } twin of ${ u.key }]`, liveNth: 0, twin: { kind, verdict } } );
	}
	return plan;
}

// The live-side description of one twin at one width, from the draft's read of the element there ({ words } | { tag, size } | null when the draft shows
// nothing to look for): its own words, else its tag and drawn size.
export function twinWanted( d ) {
	const s = d?.snap;
	if ( ! d?.shown || ! s ) {
		return null;
	}
	if ( s.text && 'own' === s.textFrom && norm( s.text ) ) {
		return { words: norm( s.text ) };
	}
	const box = s.box || d.box;
	return box && s.tag ? { tag: String( s.tag ).toLowerCase(), size: { w: box.w, h: box.h } } : null;
}

// The live read items of a state at one width for the twins the draft shows: [ { n, liveRoot, liveTwin } ] (lib/ledger-page.mjs::readBatchInPage).
export function twinItems( targets, draft ) {
	const out = [];
	targets.forEach( ( t, n ) => {
		const wanted = t.twin ? twinWanted( draft[ n ] ) : null;
		wanted && out.push( { n, liveRoot: t.liveRoot, liveTwin: wanted } );
	} );
	return out;
}

// The stage and proof of a twin's presence difference: the live block holds no element for it.
export function twinMissing( target ) {
	const how = 'words' === target.twin.kind ? 'its own words' : 'its tag and drawn size (within 2px)';
	return { stage: target.twin.verdict.stage, proof: { ...target.twin.verdict.proof, live: { selector: `${ target.liveRoot } ${ target.liveSlot }` }, lookedFor: `a shown element inside ${ target.liveRoot } with ${ how } that no other pair reads` } };
}
