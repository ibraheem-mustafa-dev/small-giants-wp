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
// stays raised).
// A node standing for every item of a loop (`itemTemplate`, `eachRecord`: the shop's product template, the related products) is
// read at its first copy only, so that copy's turn is never given to every item. Its copies' resting turns come from the skeleton
// inventory (lib/skeleton-inventory.mjs records each element's `transform` at rest), in document order: the shortest list of angles
// that, repeated, gives them in order (repeatingList, at most MAX_ANGLES) is written as the hover state's `restRotate` angle list,
// which the framework cycles by the item's place (includes/motion/class-sgs-motion-rotation.php::nth_rules), one angle where every
// copy turns alike. The list's first angle must be the turn the row read at the first copy. Copies that follow no list of up to
// MAX_ANGLES angles, a copy that is more than a turn, and an inventory that records no copy's transform (read before the field
// existed) write nothing, and a note says why.
import { rotationOf } from './layer-box.mjs';
import { copylessKey } from './fact-key.mjs';
import { targetName } from './fill-motion.mjs';
import { rowTarget, rowValues, perNode } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';

// The most angles a restRotate list holds (motion schema angleList; the editor's AngleListAtom).
export const MAX_ANGLES = 12;

// The shortest list that, repeated, gives `angles` in order (its length the smallest period of at most `max`), or null.
export function repeatingList( angles, max = MAX_ANGLES ) {
	for ( let p = 1; p <= Math.min( max, angles.length ); p++ ) {
		if ( angles.every( ( a, i ) => a === angles[ i % p ] ) ) {
			return angles.slice( 0, p );
		}
	}
	return null;
}

// The resting turns of every copy of a loop card's draft element (`ref`, a tpl key), in document order: { angles } or { why }.
export function copyTurns( inventory, ref ) {
	const base = copylessKey( ref );
	const list = base ? ( inventory?.elements || [] ).filter( ( e ) => copylessKey( e.key ) === base ) : [];
	if ( ! list.some( ( e ) => 'transform' in e ) ) {
		return { why: 'the skeleton inventory holds no resting transform of its copies (read it again: lib/skeleton-inventory.mjs records each turn)' };
	}
	const angles = list.map( ( e ) => rotationOf( e.transform ?? 'none' ) );
	return angles.some( ( a ) => null === a ) ? { why: `a copy of it is drawn with more than a turn at rest (${ list[ angles.indexOf( null ) ].key }), which no rest angle holds` } : { angles };
}

// opts: { unmapped (the rows raised so far), writes (the motion pass's writes), nodes, flat, refOf, mdb, reads, schema (the motion
// schema), inventory (the skeleton inventory, for a loop card's copies) }. Returns { writes (one `rest-rotate` write per node turned), notes, turned: [ { node, target, restRotate } ] }; the
// rows themselves are settled by motionSettled.
export function restRotateWrites( { unmapped, writes, nodes, flat, refOf, mdb, reads, schema, inventory = null } ) {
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
		let rest = given[ 0 ];
		if ( hit.rec.node?.itemTemplate || hit.rec.node?.eachRecord ) {
			const said = `${ row.node }: the draft turns this card ${ given[ 0 ] }deg at rest at its first copy; it stands for every item of the loop`;
			const copies = copyTurns( inventory, hit.rec.node?.draftRef?.tpl );
			const list = copies.angles ? repeatingList( copies.angles ) : null;
			if ( ! list ) {
				out.notes.push( `${ said }, and ${ copies.why ?? `its copies' turns (${ copies.angles.join( ', ' ) }) follow no list of up to ${ MAX_ANGLES } angles` }, so no rest turn is written` );
				continue;
			}
			if ( list[ 0 ] !== given[ 0 ] ) {
				out.notes.push( `${ said }, and the inventory's first copy turns ${ list[ 0 ] }deg, so the copies read are not the row's and no rest turn is written` );
				continue;
			}
			rest = 1 === list.length ? list[ 0 ] : list;
		}
		const doc = structuredClone( held );
		doc.elements[ target ].hover.state.values.restRotate = rest;
		const verdict = validateMotionWrite( doc, schema );
		if ( ! verdict.valid ) {
			out.notes.push( `${ row.node }: the rest turn ${ [ rest ].flat().join( ', ' ) }deg is not written: sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` );
			continue;
		}
		const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
		out.writes.push( { node: row.node, index: hit.rec.index, block: hit.rec.name, slot: '', prop: 'transform', attr: 'sgsMotion', before, after, widths: [], how: 'rest-rotate', note: Array.isArray( rest ) ? `the draft turns the copies of this card ${ rest.join( ', ' ) }deg at rest, repeating by place: its hover state's rest pose` : `the draft turns this element ${ rest }deg at rest: its hover state's rest pose` } );
		out.turned.push( { node: row.node, target, restRotate: rest } );
	}
	return out;
}
