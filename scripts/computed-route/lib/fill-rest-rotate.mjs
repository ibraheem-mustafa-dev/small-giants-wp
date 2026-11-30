// The resting turn of an element whose hover layer the motion pass wrote (Spec 48 FR-48-78; Spec 38A hover state `restRotate`).
// A draft that tilts each copy of a card by a template value (`transform: rotate({{ rot }})`, its hover `rotate(0deg) ...`) gives
// the hover record a resting transform the code cannot state, so lib/motion-layers.mjs::hoverLayer writes the hover pose with no
// rest pose, and the render's resting `transform` row is raised with no setting. The element's rest pose is what the render shows
// at rest: where the written hover state of that target holds no rest rotation and the row is a pure turn, the same at every width
// it is read, the turn is written as the state's `restRotate`, and lib/fill-motion-settle.mjs::motionSettled then settles the row
// (restPoseGives). The turn goes into the sgsMotion document the node holds when this pass runs (a later writer, such as the reveal
// mark's entrance, may have replaced the motion pass's own), checked against the motion schema before it is set.
// Left as they are: a turn of 0, a matrix that is more than a turn, a turn that differs between widths, a state that already holds a
// rest rotation, and a state with a 3D rest turn or a perspective (restPoseGives does not judge those, so a note says why the row
// stays raised). A node standing for every item of a loop (`itemTemplate`, `eachRecord`) is read at its first copy only, so that
// copy's turn is never given to every item: the row stays raised with a note.
import { rotationOf } from './layer-box.mjs';
import { targetName } from './fill-motion.mjs';
import { rowTarget, rowValues, perNode } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';

// opts: { unmapped (the rows raised so far), writes (the motion pass's writes), nodes, flat, refOf, mdb, reads, schema (the motion
// schema) }. Returns { writes (one `rest-rotate` write per node turned), notes, turned: [ { node, target, restRotate } ] }; the
// rows themselves are settled by motionSettled.
export function restRotateWrites( { unmapped, writes, nodes, flat, refOf, mdb, reads, schema } ) {
	const out = { writes: [], notes: [], turned: [] };
	if ( mdb.field && ! mdb.field( 'hover.state', 'values.restRotate' ) ) {
		return out;
	}
	for ( const row of perNode( unmapped ) ) {
		if ( 'transform' !== row.property || '' !== ( row.slot ?? '' ) || row.state ) {
			continue;
		}
		const hit = rowTarget( { nodes, flat, refOf }, row );
		const moved = hit && writes.some( ( w ) => w.node === row.node && 'motion' === w.how && 'sgsMotion' === w.attr );
		const node = moved ? flat[ hit.rec.index ] : null;
		const held = node?.attributes?.sgsMotion;
		const target = held ? targetName( hit.rec, hit.target, mdb.targetsOf( hit.rec.name ) ) : null;
		const values = target ? held.elements?.[ target ]?.hover?.state?.values : null;
		if ( ! values || undefined !== values.restRotate ) {
			continue;
		}
		const given = Object.values( rowValues( row, reads, hit.target ) ).map( rotationOf );
		if ( ! given.length || given.some( ( d ) => null === d ) || new Set( given ).size > 1 || 0 === given[ 0 ] ) {
			continue;
		}
		if ( [ values.restRotateX, values.restRotateY ].some( ( v ) => undefined !== v && 0 !== Number( v ) ) || values.perspectiveOn ) {
			out.notes.push( `${ row.node }: the draft turns this element ${ given[ 0 ] }deg at rest, and its hover state holds a 3D rest turn or a perspective, which a flat rest turn would not combine with; the transform row stays raised` );
			continue;
		}
		if ( hit.rec.node?.itemTemplate || hit.rec.node?.eachRecord ) {
			out.notes.push( `${ row.node }: the draft turns this card ${ given[ 0 ] }deg at rest, read at its first copy only; it stands for every item of the loop, so no one copy's turn is written as its rest pose` );
			continue;
		}
		const doc = structuredClone( held );
		doc.elements[ target ].hover.state.values.restRotate = given[ 0 ];
		const verdict = validateMotionWrite( doc, schema );
		if ( ! verdict.valid ) {
			out.notes.push( `${ row.node }: the rest turn ${ given[ 0 ] }deg is not written: sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` );
			continue;
		}
		const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
		out.writes.push( { node: row.node, index: hit.rec.index, block: hit.rec.name, slot: '', prop: 'transform', attr: 'sgsMotion', before, after, widths: [], how: 'rest-rotate', note: `the draft turns this element ${ given[ 0 ] }deg at rest: its hover state's rest pose` } );
		out.turned.push( { node: row.node, target, restRotate: given[ 0 ] } );
	}
	return out;
}
