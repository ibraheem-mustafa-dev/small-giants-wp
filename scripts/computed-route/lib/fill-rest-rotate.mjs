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
// read at its first copy only, so that copy's turn is never given to every item; its first copy may also be unturned, with no row
// raised. Such a node is judged on its own: its copies are the elements the skeleton inventory shows at 1440 in the card's own list
// (ownCopies: the same template element, differing from the card only in the innermost copy index that varies, so an outer repeat's
// other copies are another list, as the framework restarts its cycle per list), in document order, each copy's turn the rotation
// of its resting `transform` (lib/skeleton-inventory.mjs, per width) with any translate left out (a copy caught mid-entrance). The
// shortest list of angles that, repeated, gives them in order (repeatingList, at most the motion schema's angleList maxItems) is
// written as the hover state's `restRotate` angle list, which the framework cycles by the item's place
// (includes/motion/class-sgs-motion-rotation.php::nth_rules), one angle where every copy turns alike. A raised transform row (the
// first copy, which Fill read) must be the list's first angle, and motionSettled settles it by that angle; the other copies' turns
// are the inventory's read. Copies all unturned write nothing. A copy turned differently at another width it is shown at, copies
// that follow no list the schema allows, a copy drawn with more than a turn, and an inventory that records no copy's transform
// (read before the field existed) write nothing, and a note says why.
import { rotationOf } from './layer-box.mjs';
import { copylessKey, parseInstanceKey } from './fact-key.mjs';
import { targetName } from './fill-motion.mjs';
import { rowTarget, rowValues, perNode } from './fill-regap.mjs';
import { setAttr } from './tree.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';

// The most angles a restRotate list holds: the motion schema's angleList maxItems, else 12.
export const MAX_ANGLES = 12;
export const maxAngles = ( schema ) => ( schema?.$defs?.angleList?.anyOf || [] ).map( ( x ) => x?.maxItems ).find( Number.isInteger ) ?? MAX_ANGLES;
// The narrower widths a copy's turn is checked at (the inventory reads 1440, 768 and 375).
const NARROW = [ 768, 375 ];

// The shortest list that, repeated, gives `angles` in order (its length the smallest period of at most `max`), or null.
export function repeatingList( angles, max = MAX_ANGLES ) {
	for ( let p = 1; p <= Math.min( max, angles.length ); p++ ) {
		if ( angles.every( ( a, i ) => a === angles[ i % p ] ) ) {
			return angles.slice( 0, p );
		}
	}
	return null;
}

// The turn of a resting transform with any translate left out (a copy caught mid-entrance still shows its turn), or null for a
// matrix that scales or skews.
const turnOf = ( raw ) => {
	const m = /^matrix\(([^)]+)\)$/.exec( String( raw ?? 'none' ).trim() );
	return m ? rotationOf( `matrix(${ m[ 1 ].split( ',' ).slice( 0, 4 ).join( ',' ) }, 0, 0)` ) : rotationOf( raw ?? 'none' );
};
const copiesOf = ( p ) => [ ...p.chain.slice( 1 ).map( ( link ) => Number( /#(\d+)$/.exec( link )[ 1 ] ) ), p.copy ];

// The copies in a loop card's own list: the elements of the same template element as `ref` (a tpl key) that differ from it only
// in the innermost copy index that varies, in document order.
export function ownCopies( elements, ref ) {
	const r = parseInstanceKey( ref );
	if ( ! r ) {
		return [];
	}
	const base = copylessKey( ref );
	const same = elements.map( ( e ) => ( { e, p: copylessKey( e.key ) === base ? parseInstanceKey( e.key ) : null } ) ).filter( ( x ) => x.p );
	const mine = copiesOf( r );
	for ( let at = mine.length - 1; at >= 0; at-- ) {
		const list = same.filter( ( x ) => copiesOf( x.p ).every( ( c, i ) => i === at || c === mine[ i ] ) );
		if ( list.length > 1 ) {
			return list.map( ( x ) => x.e );
		}
	}
	return same.filter( ( x ) => copiesOf( x.p ).every( ( c, i ) => c === mine[ i ] ) ).map( ( x ) => x.e );
}

// The resting turns of the shown copies in a loop card's own list, in document order: { angles } or { why }.
export function copyTurns( inventory, ref ) {
	const list = ownCopies( inventory?.elements || [], ref ).filter( ( e ) => false !== e.visible?.[ 1440 ] );
	if ( ! list.some( ( e ) => e.transform ) ) {
		return { why: 'the skeleton inventory holds no resting transform of its copies (read it again: lib/skeleton-inventory.mjs records each turn)' };
	}
	const at = ( e, w ) => turnOf( e.transform?.[ w ] ?? 'none' );
	const angles = list.map( ( e ) => at( e, 1440 ) );
	if ( angles.some( ( a ) => null === a ) ) {
		return { why: `a copy of it is drawn with more than a turn at rest (${ list[ angles.indexOf( null ) ].key }), which no rest angle holds` };
	}
	const odd = list.find( ( e, i ) => NARROW.some( ( w ) => e.visible?.[ w ] && at( e, w ) !== angles[ i ] ) );
	return odd ? { why: `the turn of a copy (${ odd.key }) differs between widths, and one list is written for every width` } : { angles };
}

// Sets `rest` as the restRotate of the target's hover state in a copy of the node's document, checked against the motion schema.
function writeRest( { out, node, rec, ref, target, held, rest, schema, note } ) {
	const doc = structuredClone( held );
	doc.elements[ target ].hover.state.values.restRotate = rest;
	const verdict = validateMotionWrite( doc, schema );
	if ( ! verdict.valid ) {
		out.notes.push( `${ ref }: the rest turn ${ [ rest ].flat().join( ', ' ) }deg is not written: sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` );
		return;
	}
	const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
	out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'transform', attr: 'sgsMotion', before, after, widths: [], how: 'rest-rotate', note } );
	out.turned.push( { node: ref, target, restRotate: rest } );
}

// The hover state a rest turn may go into, at the node's target, in the document the node holds: { node, held, target, values },
// or null where the motion pass wrote the node no hover layer there or the state already holds a rest turn.
function restHome( { rec, t, flat, writes, ref, mdb } ) {
	const moved = writes.some( ( w ) => w.node === ref && 'motion' === w.how && 'sgsMotion' === w.attr );
	const node = moved ? flat[ rec.index ] : null;
	const held = node?.attributes?.sgsMotion;
	const target = held && t ? targetName( rec, t, mdb.targetsOf( rec.name ) ) : null;
	const values = target ? held.elements?.[ target ]?.hover?.state?.values : null;
	return values && undefined === values.restRotate ? { node, held, target, values } : null;
}
const flatOnly = ( values ) => ! ( [ values.restRotateX, values.restRotateY ].some( ( v ) => undefined !== v && 0 !== Number( v ) ) || values.perspectiveOn );
const loopCard = ( rec ) => !! ( rec.node?.itemTemplate || rec.node?.eachRecord );

// opts: { unmapped (the rows raised so far), writes (the motion pass's writes), nodes, flat, refOf, mdb, reads, schema (the motion
// schema), inventory (the skeleton inventory, for a loop card's copies) }. Returns { writes (one `rest-rotate` write per node
// turned), notes, turned: [ { node, target, restRotate } ] }; the rows themselves are settled by motionSettled.
export function restRotateWrites( { unmapped, writes, nodes, flat, refOf, mdb, reads, schema, inventory = null } ) {
	const out = { writes: [], notes: [], turned: [] };
	if ( mdb.field && ! mdb.field( 'hover.state', 'values.restRotate' ) ) {
		return out;
	}
	const rows = perNode( unmapped ).filter( ( row ) => 'transform' === row.property && '' === ( row.slot ?? '' ) && ! row.state );
	for ( const row of rows ) {
		const hit = rowTarget( { nodes, flat, refOf }, row );
		if ( ! hit || loopCard( hit.rec ) ) {
			continue;
		}
		const home = restHome( { rec: hit.rec, t: hit.target, flat, writes, ref: row.node, mdb } );
		const given = home ? Object.values( rowValues( row, reads, hit.target ) ).map( rotationOf ) : [];
		if ( ! given.length || given.some( ( d ) => null === d ) || new Set( given ).size > 1 || 0 === given[ 0 ] ) {
			continue;
		}
		if ( ! flatOnly( home.values ) ) {
			out.notes.push( `${ row.node }: the draft turns this element ${ given[ 0 ] }deg at rest, and its hover state holds a 3D rest turn or a perspective, which a flat rest turn would not combine with; the transform row stays raised` );
			continue;
		}
		writeRest( { out, ...home, rec: hit.rec, ref: row.node, rest: given[ 0 ], schema, note: `the draft turns this element ${ given[ 0 ] }deg at rest: its hover state's rest pose` } );
	}
	for ( const rec of nodes.filter( loopCard ) ) {
		const ref = refOf( flat[ rec.index ] );
		const t = rec.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		const home = t ? restHome( { rec, t, flat, writes, ref, mdb } ) : null;
		if ( ! home ) {
			continue;
		}
		// The row raised at the first copy, when there is one: its turn must be the list's first angle.
		const row = rows.find( ( x ) => x.node === ref );
		const given = row ? Object.values( rowValues( row, reads, t ) ).map( rotationOf ) : [];
		const copies = copyTurns( inventory, rec.node?.draftRef?.tpl );
		if ( ( ! copies.angles && ! row ) || copies.angles?.every( ( a ) => 0 === a ) ) {
			continue;
		}
		const said = `${ ref }: the draft turns the copies of this card at rest, and it stands for every item of the loop`;
		const max = maxAngles( schema );
		const list = copies.angles ? repeatingList( copies.angles, max ) : null;
		if ( ! list ) {
			out.notes.push( `${ said }; ${ copies.why ?? `its copies' turns (${ copies.angles.join( ', ' ) }) follow no list of up to ${ max } angles` }, so no rest turn is written` );
			continue;
		}
		if ( given.length && ( new Set( given ).size > 1 || given[ 0 ] !== list[ 0 ] ) ) {
			out.notes.push( `${ said }; the turn read at its first copy (${ given.join( ', ' ) }deg) is not the ${ list[ 0 ] }deg the inventory read there, so no rest turn is written` );
			continue;
		}
		if ( ! flatOnly( home.values ) ) {
			out.notes.push( `${ said }; its hover state holds a 3D rest turn or a perspective, which a flat rest turn would not combine with` );
			continue;
		}
		const rest = 1 === list.length ? list[ 0 ] : list;
		writeRest( { out, ...home, rec, ref, rest, schema, note: Array.isArray( rest ) ? `the draft turns the copies of this card ${ rest.join( ', ' ) }deg at rest, repeating by place (read by the skeleton inventory at each shown copy): its hover state's rest pose` : `the draft turns every copy of this card ${ rest }deg at rest (read by the skeleton inventory): its hover state's rest pose` } );
	}
	return out;
}
