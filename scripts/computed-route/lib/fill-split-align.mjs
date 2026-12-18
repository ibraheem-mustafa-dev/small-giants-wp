// A split block whose draft grid places its items itself, where the clone's media fills the grid cell (Spec 48 FR-48-8, a block's look
// judged where it stands). The skeleton dissolves a split hero's grid wrapper and Fill's host-wrapper pass hands its `align-items` to the
// hero's root (lib/fill-host-wrappers.mjs::foldGrid). When that value is the block's own default paint (a centring hero), the main pass
// settles the row as equal and writes nothing, yet the block fills its media into the whole row unless `alignItems` is set
// (plugins/sgs-blocks/src/blocks/hero/render.php: `sgs-hero--media-aligned`): the draft's picture sits at its own height, centred, and the
// clone's is stretched to the row (a hero picture 399px tall against the draft's 366, a logo 268px tall against 190).
//
// splitMediaAlign( st, readable )   Fill's pass after every node's look is written. It acts on a node whose skeleton named a grid wrapper
//   it dissolved (`draftHostWrappers.grid`), whose root the draft reads as a grid placing its items by something other than stretch at
//   some width, when the block holds a setting for `align-items` and the node holds no value for it: the value is written through the
//   main resolver with no baseline to settle it equal, so the block's own setting for it prints, tiered per device. Returns the nodes
//   written. Never a block name, a slot name or a pixel value of a client: the boxes and styles are the draft's reads.
import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { refOf } from './tree.mjs';
import { apply } from './fill-resolve-element.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const GRID = /(^|-)grid$/;
const STRETCHES = /^(?:normal|stretch)$/;
const isSet = ( v ) => undefined !== v && null !== v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );

export function splitMediaAlign( st, readable ) {
	const written = [];
	for ( const rec of st.nodes.filter( ( r ) => readable.has( r.index ) ) ) {
		const node = st.flat[ rec.index ];
		const root = rec.targets.find( ( t ) => '' === t.slot );
		if ( ! root || ! rec.node?.draftHostWrappers?.grid || isSet( node.attributes?.alignItems ) ) {
			continue;
		}
		const at = ( w ) => {
			const s = st.reads.widths?.[ w ]?.[ root.id ];
			return s && ! s.missing ? s : null;
		};
		const widths = WIDTHS.filter( ( w ) => at( w ) && GRID.test( String( at( w ).layoutDisplay || at( w ).styles?.display || '' ) ) && at( w ).styles?.[ 'align-items' ] );
		if ( ! widths.length || widths.every( ( w ) => STRETCHES.test( String( at( w ).styles[ 'align-items' ] ) ) ) ) {
			continue;
		}
		const cal = st.calFor( rec.name, rec );
		const draft = Object.fromEntries( widths.map( ( w ) => [ w, at( w ).styles[ 'align-items' ] ] ) );
		const res = resolveProperty( { node, block: rec.name, prop: 'align-items', draft, baseline: () => undefined, slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
		if ( 'written' !== res.status ) {
			continue;
		}
		const ref = refOf( node );
		apply( st, rec, ref, root, 'align-items', { ...res, how: 'split-media-align', answers: widths }, res.slot );
		// The row was judged equal to the block's own paint before the grid's value was known to switch the media's fit.
		st.out.settled = ( st.out.settled || [] ).filter( ( r ) => ! ( r.node === ref && '' === ( r.slot ?? '' ) && 'align-items' === r.property && 'equal' === r.reason ) );
		st.out.notes?.push( `${ ref } ${ rec.name } align-items: ${ [ ...new Set( Object.values( draft ) ) ].join( ' / ' ) } written although it equals the block's own paint, because the block fills its media into the row unless the setting is set (lib/fill-split-align.mjs)` );
		written.push( ref );
	}
	return written;
}
