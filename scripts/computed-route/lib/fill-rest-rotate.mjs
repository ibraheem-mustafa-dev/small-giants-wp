// The resting turn of an element whose hover layer the motion pass wrote (Spec 48 FR-48-78; Spec 38A hover state `restRotate`).
// A draft that tilts each copy of a card by a template value (`transform: rotate({{ rot }})`, its hover `rotate(0deg) ...`) gives
// the hover record a resting transform the code cannot state, so lib/motion-layers.mjs::hoverLayer writes the hover pose with no
// rest pose, and the render's resting `transform` row is raised with no setting. The element's rest pose is what the render shows
// at rest: where the written hover state of that target holds no rest rotation and the row is a pure turn, the same at every width
// it is read, the turn is written as the state's `restRotate`, and lib/fill-motion-settle.mjs::motionSettled then settles the row
// (restPoseGives). A turn of 0, a matrix that is more than a turn, a turn that differs between widths and a state that already
// holds a rest rotation are left as they are. A node standing for every item of a loop (`itemTemplate`, `eachRecord`) is read at
// its first copy only, so that copy's turn is never given to every item: the row stays raised with a note.
import { rotationOf } from './layer-box.mjs';
import { targetName } from './fill-motion.mjs';
import { rowTarget, rowValues, perNode } from './fill-regap.mjs';

// opts: { unmapped (the rows raised so far), writes (the motion pass's writes), nodes, flat, refOf, mdb, reads }. Sets
// `restRotate` in the written sgsMotion documents (the node's own attribute, which the motion write's `after` is) and returns
// { notes, turned: [ { node, target, restRotate } ] }; the rows themselves are settled by motionSettled.
export function restRotateWrites( { unmapped, writes, nodes, flat, refOf, mdb, reads } ) {
	const out = { notes: [], turned: [] };
	if ( mdb.field && ! mdb.field( 'hover.state', 'values.restRotate' ) ) {
		return out;
	}
	for ( const row of perNode( unmapped ) ) {
		if ( 'transform' !== row.property || '' !== ( row.slot ?? '' ) || row.state ) {
			continue;
		}
		const hit = rowTarget( { nodes, flat, refOf }, row );
		const doc = hit ? writes.find( ( w ) => w.node === row.node && 'motion' === w.how && 'sgsMotion' === w.attr )?.after : null;
		const target = doc ? targetName( hit.rec, hit.target, mdb.targetsOf( hit.rec.name ) ) : null;
		const values = target ? doc.elements?.[ target ]?.hover?.state?.values : null;
		if ( ! values || undefined !== values.restRotate ) {
			continue;
		}
		const given = Object.values( rowValues( row, reads, hit.target ) ).map( rotationOf );
		if ( ! given.length || given.some( ( d ) => null === d ) || new Set( given ).size > 1 || 0 === given[ 0 ] ) {
			continue;
		}
		if ( hit.rec.node?.itemTemplate || hit.rec.node?.eachRecord ) {
			out.notes.push( `${ row.node }: the draft turns this card ${ given[ 0 ] }deg at rest, read at its first copy only; it stands for every item of the loop, so no one copy's turn is written as its rest pose` );
			continue;
		}
		values.restRotate = given[ 0 ];
		out.turned.push( { node: row.node, target, restRotate: given[ 0 ] } );
	}
	return out;
}
