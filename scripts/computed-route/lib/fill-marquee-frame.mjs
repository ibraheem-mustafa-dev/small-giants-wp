// The frame around a marquee track becomes the strip's own root (lib/skeleton-rules.mjs, verdict `marqueeFrame`), and the running
// marquee does that frame's two jobs itself (assets/css/fx-marquee.css): it clips the lane along its travel, leaving room across
// it for a tile's hover shadow, and it fades the lane's ends when the effect's `edgeFade` is on. So the draft's root clip and end
// fade are the effect's to hold: the fade is written on the effect, and neither goes to Custom CSS, which would cut the shadow and
// mask the whole box.
import { fadeWidth } from './apply-family-motion.mjs';
import { setAttr } from './tree.mjs';
import { perNode, regroup, answer } from './fill-regap.mjs';

const CLIPS = [ 'hidden', 'clip' ];

// nodes: skeletonNodes() records; flat: tree nodes by index; refOf: tree node to ref; unmapped: the rows no setting took.
// Returns { writes, unmapped (less the rows the marquee holds), answered (those rows), notes }.
export function marqueeFrame( { nodes, flat, refOf, unmapped } ) {
	const out = { writes: [], unmapped: [], answered: [], notes: [] };
	const byRef = new Map( nodes.map( ( n ) => [ refOf( flat[ n.index ] ), n ] ) );
	const faded = new Set();
	for ( const row of perNode( unmapped ) ) {
		const n = '' === ( row.slot ?? '' ) && ! row.state ? byRef.get( row.node ) : null;
		const before = n && flat[ n.index ].attributes?.sgsMotion;
		const at = before?.elements?.root?.effects?.findIndex( ( e ) => 'marquee' === e.effect ) ?? -1;
		const clips = at >= 0 && /^overflow(?:-[xy])?$/.test( row.property ) && CLIPS.includes( String( row.value ).trim() );
		const width = at >= 0 && 'mask-image' === row.property ? fadeWidth( row.value ) : null;
		if ( ! clips && null === width ) {
			out.unmapped.push( row );
			continue;
		}
		out.answered.push( answer( row, row.widths || [] ) );
		if ( clips || faded.has( row.node ) ) {
			continue;
		}
		faded.add( row.node );
		const doc = structuredClone( before );
		const layer = doc.elements.root.effects[ at ];
		layer.values = { ...layer.values, edgeFade: true, edgeFadeWidth: width };
		const written = setAttr( flat[ n.index ], { attr: 'sgsMotion', value: doc } );
		out.writes.push( { node: row.node, block: n.name, slot: '', prop: `marquee edge fade ${ width }%`, attr: 'sgsMotion', before: written.before, after: written.after, widths: row.widths || [], how: 'motion' } );
	}
	out.unmapped = regroup( out.unmapped );
	if ( out.answered.length ) {
		out.notes.push( ...[ ...new Set( out.answered.map( ( r ) => r.node ) ) ].map( ( node ) => ( { node, block: byRef.get( node ).name, slot: '', text: 'the draft\'s clip and end fade on the marquee\'s frame are the running marquee\'s own: no Custom CSS' } ) ) );
	}
	return out;
}
