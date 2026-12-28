// A decorative layer's resting rotation (sgs/decorative-image `rotation`, degrees per device). The draft rotates a layer with a
// `transform: rotate(...)`, read as the computed matrix; the generic resolver cannot turn a matrix into the degrees a setting holds,
// so the row is left UNMAPPED. This pass runs after the motion pass and writes the degrees where nothing else holds the rotation:
//   - a layer whose hover state carries a resting pose (sgsMotion `restRotate`) has its rotation held there, and the motion pass
//     settles the row (lib/fill-motion-settle.mjs::restPoseGives); writing `rotation` as well would turn the layer twice;
//   - a turn joined to a move that only centres the layer (`translateX(-50%) rotate(-3deg)`) is taken apart: the turn is written
//     here and the move is the layer's own centre position (`centredTurn`);
//   - any other shape that is more than a turn (a pixel offset, a scale, a skew) is left raised.
// The setting is the one the database ties to `transform` on the layer's wrapper (lib/layer-box.mjs::settingFor).
import { LAYER_BLOCK, rotationOf, settingFor, tiered } from './layer-box.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { WIDTHS, rowTarget, rowValues, commit, perNode, regroup, answer } from './fill-regap.mjs';

// A move that only centres a box, in the transform as the draft writes it: translate by -50% or 0, beside at most a rotate.
const CENTRING_TURN = /^(?:(?:translate[XY]?\((?:-50%|0(?:px|%)?)(?:,\s*(?:-50%|0(?:px|%)?))?\)|rotate\([^)]*\))\s*)+$/;
// The position settings that hold a layer's centre on each axis, and those that anchor it to an edge instead.
const PLACE = { x: { centre: 'positionX', edges: [ 'positionLeft', 'positionRight' ] }, y: { centre: 'positionY', edges: [ 'positionTop', 'positionBottom' ] } };
const isSet = ( v ) => Object.values( v && 'object' === typeof v ? v : { desktop: v } ).some( ( x ) => undefined !== x && null !== x && '' !== x );

// The degrees of a computed matrix that turns and also moves the layer by its own centring, or null. The move is held by the
// layer's place only on an axis its centre position prints (no edge anchors it: includes/helpers-layer-edges.php), at 50%.
// raw: the computed transform; declared: the transform as the draft writes it; attributes: the layer block's.
export function centredTurn( raw, declared, attributes = {} ) {
	const m = /^matrix\(([^)]+)\)$/.exec( String( raw ?? '' ).trim() );
	const written = String( declared ?? '' ).trim();
	if ( ! m || ! written.includes( '-50%' ) || ! CENTRING_TURN.test( written ) ) {
		return null;
	}
	const parts = m[ 1 ].split( ',' ).map( ( x ) => x.trim() );
	const moves = { x: Math.abs( Number( parts[ 4 ] ) ) > PX_TOL, y: Math.abs( Number( parts[ 5 ] ) ) > PX_TOL };
	const held = Object.entries( PLACE ).every( ( [ axis, p ] ) => ! moves[ axis ] || ( p.edges.every( ( a ) => ! isSet( attributes[ a ] ) ) && 50 === Number( attributes[ p.centre ]?.desktop ?? 50 ) ) );
	return held ? rotationOf( `matrix(${ parts.slice( 0, 4 ).join( ',' ) }, 0, 0)` ) : null;
}

// The pass's outcome: { writes, unmapped (the rows left), answered (the rows written) }.
export function layerRotationWrites( { nodes, flat, refOf, reads, db, unmapped, motionWrites = [] } ) {
	const out = { writes: [], unmapped: [], answered: [] };
	const setting = db ? settingFor( db, 'transform' ) : null;
	for ( const row of perNode( unmapped ) ) {
		const mine = 'transform' === row.property && LAYER_BLOCK === row.block && '' === ( row.slot ?? '' ) && ! row.state && setting;
		const hit = mine ? rowTarget( { nodes, flat, refOf }, row ) : null;
		// The document the node holds now (the rest-turn pass, lib/fill-rest-rotate.mjs, writes restRotate after the motion pass); a
		// motion write's own document only where the node is missing.
		const node0 = hit ? flat[ hit.rec.index ] : null;
		const held = hit && ( node0 ? /"restRotate"/.test( JSON.stringify( node0.attributes?.sgsMotion ?? null ) ) : motionWrites.some( ( w ) => w.node === row.node && 'sgsMotion' === w.attr && /"restRotate"/.test( JSON.stringify( w.after ) ) ) );
		const given = hit && ! held ? rowValues( row, reads, hit.target ) : {};
		const degrees = Object.fromEntries( WIDTHS.filter( ( w ) => undefined !== given[ w ] ).map( ( w ) => [ w, rotationOf( given[ w ] ) ?? centredTurn( given[ w ], reads?.declared?.[ w ]?.[ hit.target.id ]?.transform, node0?.attributes ) ] ) );
		if ( ! hit || held || ! Object.keys( degrees ).length || Object.values( degrees ).some( ( d ) => null === d ) ) {
			out.unmapped.push( row );
			continue;
		}
		const node = flat[ hit.rec.index ];
		const res = { writes: [ { attr: setting.attr_name, value: tiered( degrees ) } ], included: Object.fromEntries( Object.keys( degrees ).map( ( w ) => [ w, true ] ) ) };
		commit( out, { rec: hit.rec, node, row, prop: 'transform', res, how: 'layer-rotation', note: `the draft turns the layer ${ Object.entries( degrees ).map( ( [ w, d ] ) => `${ d }deg at ${ w }` ).join( ', ' ) }` } );
		out.answered.push( answer( row, Object.keys( degrees ) ) );
	}
	out.unmapped = regroup( out.unmapped );
	return out;
}
