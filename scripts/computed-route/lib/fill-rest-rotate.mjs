// The resting turn of an element (Spec 48 FR-48-78; Spec 38A hover state `restRotate` and `restOrigin`). No block has a setting for a
// still `transform: rotate(...)`, so the resolver raises the render's resting `transform` row with no setting; the motion layer holds
// that turn for any block as its hover state's rest pose (the rest fields are painted at rest whatever the hover does). Where the row
// is a pure turn, the same at every width it is read, on the block's root or on a part the block declares a motion target for, the
// turn is written as that target's hover state `restRotate` in the sgsMotion document the node holds when this pass runs (a later
// writer, such as the reveal mark's entrance, may have replaced the motion pass's own), creating the document, the target and its
// hover state where none exists, checked against the motion schema before it is set; lib/fill-motion-settle.mjs::motionSettled then
// settles the row (restPoseGives). The pivot goes with it: the element's resting `transform-origin` row (the computed origin, in px of
// the element's own box) is written as `restOrigin` (the centre, an edge) or `restOriginCustom` (two percentages), the box read from
// the skeleton inventory's outline of the element with its own turn taken out (an ancestor's turn is not taken out), a tier whose
// pivot differs from the tier above it taking its own as the hover state's per-device override; that row is answered here.
// Left raised, with a note naming why: a turn that differs between widths, a state that already holds another rest rotation, a state
// with a 3D rest turn or a perspective (restPoseGives does not judge those), a part the block declares no motion target for
// (`rest-turn-no-motion-target`), a part that is the root's own draft element (the root's turn holds it), and a turn the draft writes
// through a custom property whose fallback is not that turn (`transform: var(--tt, rotate(-90deg))` rests at its fallback, which is written;
// a variable some other rule sets at rest is `rest-turn-hover-driven`, read with the hover-variable read). A matrix that is more than a turn (a pixel offset, a scale, a skew) and a turn of 0 are not this pass's.
// Each row left raised with a note is listed in `noted`. A pure resting turn refused as `no-setting` that is still raised once
// motionSettled has run, on a part that has a motion target, not written through a custom property and not noted here, is unplaced
// (restTurnsUnplaced, `rest-turn-unplaced`), which stops Fill.
// A repeated part (a slot whose last step names one copy, `.sgs-gallery__item:nth-of-type(1)`) and a node standing for every item of
// a loop (`itemTemplate`, `eachRecord`: the shop's product template, the related products) are read at their first copy only, so that
// copy's turn is never given to every copy; a loop card's first copy may also be unturned, with no row raised. Their copies are the
// elements the skeleton inventory shows at 1440 in the copy's own list (ownCopies: the same template element, differing from the copy
// only in the innermost copy index that varies, so an outer repeat's other copies are another list, as the framework restarts its
// cycle per list), in document order, each copy's turn the rotation of its resting `transform` (lib/skeleton-inventory.mjs, per width)
// with any translate left out (a copy caught mid-entrance). The shortest list of angles that, repeated, gives them in order
// (repeatingList, at most the motion schema's angleList maxItems) is written as the target's `restRotate` angle list, which the
// framework cycles by the item's place (includes/motion/class-sgs-motion-rotation.php::nth_rules), one angle where every copy turns
// alike. A raised transform row (the first copy, which Fill read) must be the list's first angle, and motionSettled settles it by that
// angle; the other copies' turns are the inventory's read. Copies all unturned write nothing. A copy turned differently at another
// width it is shown at, copies that follow no list the schema allows, a copy drawn with more than a turn, and an inventory that records
// no copy's transform (read before the field existed) write nothing, and a note says why.
import { rotationOf } from './layer-box.mjs';
import { copylessKey, parseInstanceKey } from './fact-key.mjs';
import { targetName } from './fill-motion.mjs';
import { WIDTHS, rowTarget, rowValues, perNode, regroup, answer } from './fill-regap.mjs';
import { restPoseGives } from './fill-motion-settle.mjs';
import { setAttr } from './tree.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';
import { shownWidth } from './per-width.mjs';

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
	const list = ownCopies( inventory?.elements || [], ref ).filter( ( e ) => ! e.visible || null !== shownWidth( e ) );
	if ( ! list.some( ( e ) => e.transform ) ) {
		return { why: 'the skeleton inventory holds no resting transform of its copies (read it again: lib/skeleton-inventory.mjs records each turn)' };
	}
	const at = ( e, w ) => turnOf( e.transform?.[ w ] ?? 'none' );
	const angles = list.map( ( e ) => at( e, shownWidth( e ) ?? 1440 ) );
	if ( angles.some( ( a ) => null === a ) ) {
		return { why: `a copy of it is drawn with more than a turn at rest (${ list[ angles.indexOf( null ) ].key }), which no rest angle holds` };
	}
	const odd = list.find( ( e, i ) => NARROW.some( ( w ) => e.visible?.[ w ] && at( e, w ) !== angles[ i ] ) );
	return odd ? { why: `the turn of a copy (${ odd.key }) differs between widths, and one list is written for every width` } : { angles };
}

// The widths a draft element's `transform` is written through a custom property at (declaredWritten holds a declaration written
// with var() as written; declared holds it as written where the variable has no value).
// The turn (degrees) a `var( --x, rotate( … ) )` declaration rests at: its fallback, which is the value while no ancestor's hover sets the
// variable. null for any other shape (no fallback, a fallback that is not one plain rotate).
export function fallbackTurn( raw ) {
	const m = /^var\(\s*--[\w-]+\s*,\s*([\s\S]*)\)$/.exec( String( raw ?? '' ).trim() );
	const r = m ? /^rotate\(\s*(-?[\d.]+)\s*(deg|turn|rad|grad)\s*\)$/.exec( m[ 1 ].trim() ) : null;
	return r ? Math.round( Number( r[ 1 ] ) * { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[ r[ 2 ] ] * 100 ) / 100 : null;
}

// Whether the draft element's resting turn is the fallback of the custom property it is written through at every width it is read at:
// the variable is only set by an ancestor's hover, so at rest the turn is the fallback, which is the rest turn restRotate holds.
const fallbackIsRest = ( reads, t, given ) => WIDTHS.every( ( w, i ) => {
	const written = reads?.declaredWritten?.[ w ]?.[ t.id ]?.transform;
	return undefined === written || fallbackTurn( written ) === given[ i ] || fallbackTurn( written ) === given[ 0 ];
} );

const throughVariable = ( reads, t ) => WIDTHS.some( ( w ) => [ reads?.declaredWritten, reads?.declared ].some( ( d ) => /var\(\s*--/.test( String( d?.[ w ]?.[ t.id ]?.transform ?? '' ) ) ) );
// A slot whose last step names one copy of a repeated part.
const COPY_STEP = /:nth-(?:of-type|child)\(\d+\)\s*$/;
const tplOf = ( finder ) => ( finder && 'object' === typeof finder ? finder.tpl ?? null : null );

// The restOrigin fields of a resting transform-origin: { pivot: the widest width's fields, devices: { tablet?, mobile? } (a tier's
// own fields where its width's pivot differs from the tier above it, as the hover state's per-device overrides) } or { why }.
// origins: { width: computed origin ("Xpx Ypx") }; boxes: { width: the element's outline { w, h } }; deg: the element's own turn,
// taken out of each outline. A keyword within a point of a percent; pivots within a point of each other are the same.
const KEYWORDS = [ [ 'left', 0, 50 ], [ 'right', 100, 50 ], [ 'top', 50, 0 ], [ 'bottom', 50, 100 ], [ 'centre', 50, 50 ] ];
// The read width of each device tier, widest first.
const TIERS = [ [ 1440, null ], [ 768, 'tablet' ], [ 375, 'mobile' ] ];
export function pivotOf( origins, boxes, deg ) {
	const rad = ( Math.abs( deg ) * Math.PI ) / 180;
	const [ c, s ] = [ Math.cos( rad ), Math.sin( rad ) ];
	const det = ( c * c ) - ( s * s );
	if ( det <= 0.1 ) {
		return { why: `a turn of ${ deg }deg hides the element's own box in its outline` };
	}
	const per = {};
	for ( const [ w, raw ] of Object.entries( origins ) ) {
		const box = boxes?.[ w ];
		const [ x, y ] = String( raw ).trim().split( /\s+/ ).map( ( v ) => ( /^-?[\d.]+px$/.test( v ) ? parseFloat( v ) : NaN ) );
		if ( ! box || ! ( box.w > 0 ) || ! ( box.h > 0 ) || ! Number.isFinite( x ) || ! Number.isFinite( y ) ) {
			return { why: `its pivot (${ raw } at ${ w }) or its box at ${ w } is not read` };
		}
		const ow = ( ( box.w * c ) - ( box.h * s ) ) / det;
		const oh = ( ( box.h * c ) - ( box.w * s ) ) / det;
		per[ w ] = [ ( x / ow ) * 100, ( y / oh ) * 100 ];
	}
	const read = TIERS.filter( ( [ w ] ) => per[ w ] );
	if ( ! read.length ) {
		return { why: 'its pivot is not read' };
	}
	const pct = ( n ) => `${ Math.round( n * 10 ) / 10 }%`;
	const fields = ( [ px, py ] ) => {
		const word = KEYWORDS.find( ( [ , kx, ky ] ) => Math.abs( px - kx ) <= 1 && Math.abs( py - ky ) <= 1 );
		return word ? { restOrigin: word[ 0 ] } : { restOrigin: 'custom', restOriginCustom: `${ pct( px ) } ${ pct( py ) }` };
	};
	const near = ( a, b ) => Math.abs( a[ 0 ] - b[ 0 ] ) <= 1 && Math.abs( a[ 1 ] - b[ 1 ] ) <= 1;
	let above = per[ read[ 0 ][ 0 ] ];
	const devices = {};
	for ( const [ w, tier ] of read.slice( 1 ) ) {
		if ( ! near( per[ w ], above ) ) {
			devices[ tier ] = fields( per[ w ] );
		}
		above = per[ w ];
	}
	return { pivot: fields( per[ read[ 0 ][ 0 ] ] ), devices };
}

// Sets `rest` (and the pivot's fields) as the target's hover state rest pose in a copy of the node's document, checked against the
// motion schema. True when written.
function writeRest( { out, node, rec, ref, row = null, slot, target, held, rest, pivot = {}, devices = {}, schema, note } ) {
	const doc = structuredClone( held );
	doc.elements ??= {};
	const el = ( doc.elements[ target ] ??= {} );
	const hover = ( el.hover ??= {} );
	const state = ( hover.state ??= {} );
	state.values = { ...( state.values || {} ), restRotate: rest, ...pivot };
	for ( const [ tier, own ] of Object.entries( devices ) ) {
		state.devices ??= {};
		state.devices[ tier ] = { ...( state.devices[ tier ] || {} ), ...own };
	}
	const verdict = validateMotionWrite( doc, schema );
	if ( ! verdict.valid ) {
		out.notes.push( `${ ref }: the rest turn ${ [ rest ].flat().join( ', ' ) }deg is not written: sgsMotion refused: ${ verdictProblems( verdict ).join( '; ' ) }` );
		row && out.noted.push( row );
		return false;
	}
	const { before, after } = setAttr( node, { attr: 'sgsMotion', value: doc } );
	out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: slot ?? '', prop: 'transform', attr: 'sgsMotion', before, after, widths: [], how: 'rest-rotate', note } );
	out.turned.push( { node: ref, target, restRotate: rest, ...pivot } );
	return true;
}

// The hover state a rest turn goes into, at the node's target, in the document the node holds (a new document where it holds none):
// { node, held, target, values }, or null where the block declares no motion target for the part.
function restHome( { rec, t, flat, mdb } ) {
	const node = flat[ rec.index ];
	const target = node && t ? targetName( rec, t, mdb.targetsOf( rec.name ), null, node.attributes ) : null;
	if ( ! target ) {
		return null;
	}
	const own = node.attributes?.sgsMotion;
	const held = own && 'object' === typeof own && ! Array.isArray( own ) ? own : { v: 1, elements: {} };
	return { node, held, target, values: held.elements?.[ target ]?.hover?.state?.values ?? {} };
}
const flatOnly = ( values ) => ! ( [ values.restRotateX, values.restRotateY ].some( ( v ) => undefined !== v && 0 !== Number( v ) ) || values.perspectiveOn );
const loopCard = ( rec ) => !! ( rec.node?.itemTemplate || rec.node?.eachRecord );
const sameRow = ( a, b ) => a.node === b.node && ( a.slot ?? '' ) === ( b.slot ?? '' ) && a.property === b.property && String( a.value ) === String( b.value ) && ( a.state ?? null ) === ( b.state ?? null );

// The block above a node that stands for the same draft element and has a resting turn row of its own (the skeleton splits one tilted
// draft box into a block holding another block, both reading that element): the box takes the turn, and the block inside it, which
// the box already turns, takes none. A block inside the box that reads a different draft element keeps its own turn. null where none.
function turnedAbove( { rec, nodes, flat, refOf, rows, tpl } ) {
	if ( ! tpl ) {
		return null;
	}
	for ( let up = rec.parent; null !== up && undefined !== up; up = nodes[ up ].parent ) {
		const above = nodes[ up ];
		const root = above.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		if ( tplOf( root?.finder ) === tpl && rows.some( ( r ) => r.node === refOf( flat[ above.index ] ) && ! ( r.slot ?? '' ) ) ) {
			return above;
		}
	}
	return null;
}

// The pivot of a turned element: { pivot, devices, answered } from its resting transform-origin row, {} where it has none, or { why }.
function pivotFor( { rows, row, hit, reads, inventory, deg, mdb } ) {
	const origin = rows.find( ( r ) => 'transform-origin' === r.property && r.node === row.node && ( r.slot ?? '' ) === ( row.slot ?? '' ) && ! r.state );
	if ( ! origin || ( mdb.field && ! mdb.field( 'hover.state', 'values.restOrigin' ) ) ) {
		return {};
	}
	const values = rowValues( origin, reads, hit.target );
	const el = ( inventory?.elements || [] ).find( ( e ) => e.key === tplOf( hit.target.finder ) );
	const got = pivotOf( values, el?.box, deg );
	return got.why ? { why: got.why } : { ...got, answered: answer( origin, Object.keys( values ) ) };
}

// opts: { unmapped (the rows raised so far), nodes, flat, refOf, mdb, reads, schema (the motion schema), inventory (the skeleton
// inventory: a repeated part's and a loop card's copies, an element's box) }. Returns { writes (one `rest-rotate` write per target
// turned), notes, turned: [ { node, target, restRotate } ], unmapped (the rows left: the pivot rows written are answered),
// answered, noted (the rows left raised with a note) }; the transform rows themselves are settled by motionSettled.
export function restRotateWrites( { unmapped, nodes, flat, refOf, mdb, reads, schema, inventory = null } ) {
	const out = { writes: [], notes: [], turned: [], unmapped, answered: [], noted: [] };
	const hold = ( row, text ) => {
		out.notes.push( text );
		row && out.noted.push( row );
	};
	if ( mdb.field && ! mdb.field( 'hover.state', 'values.restRotate' ) ) {
		return out;
	}
	const all = perNode( unmapped );
	const rows = all.filter( ( row ) => 'transform' === row.property && ! row.state );
	const max = maxAngles( schema );
	for ( const row of rows ) {
		const hit = rowTarget( { nodes, flat, refOf }, row );
		const slot = row.slot ?? '';
		if ( ! hit || ( ! slot && loopCard( hit.rec ) ) ) {
			continue;
		}
		const given = Object.values( rowValues( row, reads, hit.target ) ).map( rotationOf );
		if ( ! given.length || given.some( ( d ) => null === d ) || given.every( ( d ) => 0 === d ) ) {
			continue;
		}
		const said = `${ row.node }${ slot ? ` (${ slot })` : '' }: the draft turns this element ${ [ ...new Set( given ) ].join( ', ' ) }deg at rest`;
		// A turn written as `var( --tt, rotate( -90deg ) )`: the parent's hover sets the variable, so at rest the turn is the fallback and
		// that is the rest turn (the hover-variable read writes the pose it moves to). Where the fallback is not the rest turn the render
		// shows, another rule sets the variable at rest and the row stays raised.
		const variable = throughVariable( reads, hit.target );
		if ( variable && ! fallbackIsRest( reads, hit.target, given ) ) {
			hold( row, `${ said } through a custom property whose fallback is not that turn (rest-turn-hover-driven): the hover-variable read holds it, and the transform row stays raised` );
			continue;
		}
		const root = hit.rec.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		const box = slot ? null : turnedAbove( { rec: hit.rec, nodes, flat, refOf, rows, tpl: tplOf( hit.target.finder ) } );
		if ( box ) {
			hold( row, `${ said }, and ${ box.name } above it already carries the turn of the same draft element: the box's rest turn holds it, and this block's transform row stays raised` );
			continue;
		}
		if ( slot && root && tplOf( root.finder ) && tplOf( root.finder ) === tplOf( hit.target.finder ) ) {
			hold( row, `${ said }, and it is the block's own draft element: the root's rest turn holds it, and the part's transform row stays raised` );
			continue;
		}
		const home = restHome( { rec: hit.rec, t: hit.target, flat, mdb } );
		if ( ! home ) {
			hold( row, `${ said }, and ${ hit.rec.name } declares no motion target for this part (rest-turn-no-motion-target), so the transform row stays raised` );
			continue;
		}
		if ( new Set( given ).size > 1 ) {
			hold( row, `${ said }: the turn differs between widths, and one rest turn is written for every width, so the transform row stays raised` );
			continue;
		}
		if ( undefined !== home.values.restRotate ) {
			restPoseGives( row.value, home.values ) || hold( row, `${ said }, and its hover state already holds the rest turn ${ [ home.values.restRotate ].flat().join( ', ' ) }deg, which is kept` );
			continue;
		}
		if ( ! flatOnly( home.values ) ) {
			hold( row, `${ row.node }: the draft turns this element ${ given[ 0 ] }deg at rest, and its hover state holds a 3D rest turn or a perspective, which a flat rest turn would not combine with; the transform row stays raised` );
			continue;
		}
		let rest = given[ 0 ];
		if ( COPY_STEP.test( slot ) ) {
			const copies = copyTurns( inventory, tplOf( hit.target.finder ) );
			const list = copies.angles ? repeatingList( copies.angles, max ) : null;
			if ( ! list ) {
				hold( row, `${ said }, at the first copy of a repeated part; ${ copies.why ?? `its copies' turns (${ copies.angles.join( ', ' ) }) follow no list of up to ${ max } angles` }, so no rest turn is written` );
				continue;
			}
			if ( list[ 0 ] !== given[ 0 ] ) {
				hold( row, `${ said }, at the first copy of a repeated part, which is not the ${ list[ 0 ] }deg the inventory read there, so no rest turn is written` );
				continue;
			}
			rest = 1 === list.length ? list[ 0 ] : list;
		}
		const pin = pivotFor( { rows: all, row, hit, reads, inventory, deg: given[ 0 ], mdb } );
		pin.why && out.notes.push( `${ said }: the turn is written without its pivot: ${ pin.why }, so the transform-origin row stays raised` );
		const what = Array.isArray( rest ) ? `the draft turns the copies of this part ${ rest.join( ', ' ) }deg at rest, repeating by place (read by the skeleton inventory at each shown copy)` : `the draft turns this element ${ rest }deg at rest`;
		const wrote = writeRest( { out, ...home, rec: hit.rec, ref: row.node, row, slot, rest, pivot: pin.pivot, devices: pin.devices, schema, note: `${ what }${ pin.pivot ? `, pivoting at ${ [ pin.pivot, ...Object.values( pin.devices ) ].map( ( f ) => f.restOriginCustom ?? f.restOrigin ).join( ', then ' ) }` : '' }: its hover state's rest pose` } );
		wrote && pin.answered && out.answered.push( { ...pin.answered, settledDetail: 'lib/fill-rest-rotate.mjs wrote the pivot as the hover state\'s restOrigin' } );
	}
	for ( const rec of nodes.filter( loopCard ) ) {
		const ref = refOf( flat[ rec.index ] );
		const t = rec.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		const home = t ? restHome( { rec, t, flat, mdb } ) : null;
		// The row raised at the first copy, when there is one: its turn must be the list's first angle.
		const row = rows.find( ( x ) => x.node === ref && '' === ( x.slot ?? '' ) );
		if ( ! home ) {
			continue;
		}
		if ( undefined !== home.values.restRotate ) {
			row && ! restPoseGives( row.value, home.values ) && hold( row, `${ ref }: the draft turns the first copy of this card at rest, and its hover state already holds the rest turn ${ [ home.values.restRotate ].flat().join( ', ' ) }deg, which is kept` );
			continue;
		}
		const given = row ? Object.values( rowValues( row, reads, t ) ).map( rotationOf ) : [];
		const copies = copyTurns( inventory, rec.node?.draftRef?.tpl );
		if ( ( ! copies.angles && ! row ) || copies.angles?.every( ( a ) => 0 === a ) ) {
			copies.angles && row && hold( row, `${ ref }: the inventory reads every copy of this card unturned at rest, unlike the transform row read at its first copy, so no rest turn is written` );
			continue;
		}
		const said = `${ ref }: the draft turns the copies of this card at rest, and it stands for every item of the loop`;
		const list = copies.angles ? repeatingList( copies.angles, max ) : null;
		if ( ! list ) {
			hold( row, `${ said }; ${ copies.why ?? `its copies' turns (${ copies.angles.join( ', ' ) }) follow no list of up to ${ max } angles` }, so no rest turn is written` );
			continue;
		}
		if ( given.length && ( new Set( given ).size > 1 || given[ 0 ] !== list[ 0 ] ) ) {
			hold( row, `${ said }; the turn read at its first copy (${ given.join( ', ' ) }deg) is not the ${ list[ 0 ] }deg the inventory read there, so no rest turn is written` );
			continue;
		}
		if ( ! flatOnly( home.values ) ) {
			hold( row, `${ said }; its hover state holds a 3D rest turn or a perspective, which a flat rest turn would not combine with` );
			continue;
		}
		const rest = 1 === list.length ? list[ 0 ] : list;
		writeRest( { out, ...home, rec, ref, row, slot: '', rest, schema, note: Array.isArray( rest ) ? `the draft turns the copies of this card ${ rest.join( ', ' ) }deg at rest, repeating by place (read by the skeleton inventory at each shown copy): its hover state's rest pose` : `the draft turns every copy of this card ${ rest }deg at rest (read by the skeleton inventory): its hover state's rest pose` } );
	}
	if ( out.answered.length ) {
		out.unmapped = regroup( all.filter( ( r ) => ! out.answered.some( ( a ) => sameRow( r, a ) ) ) );
	}
	return out;
}

// An entrance's angles count from the element's resting turn: the sheet adds the rest pose to the entrance's turn
// (motion-triggers.css), while a draft's keyframes replace it. Where an entrance lands on the resting turn (its last
// keyframe, or its end pose, is that angle) its angles are the element's own, so the rest turn is taken off each. One that
// ends elsewhere is left as written.
export function relativeTurns( values, rest ) {
	if ( 'number' !== typeof rest || 0 === rest ) {
		return false;
	}
	const last = Array.isArray( values?.keyframes ) ? values.keyframes[ values.keyframes.length - 1 ] : values?.to;
	if ( 'number' !== typeof last?.rotate || Math.abs( last.rotate - rest ) > 0.5 ) {
		return false;
	}
	for ( const pose of Array.isArray( values.keyframes ) ? values.keyframes : [ values.from, values.to ] ) {
		if ( 'number' === typeof pose?.rotate ) {
			pose.rotate = Math.round( ( pose.rotate - rest ) * 100 ) / 100;
		}
	}
	return true;
}

// The entrance layer `element` (its part of an sgsMotion document) should hold: `layer` with the element's resting turn taken
// off where the entrance lands on it, else `layer` itself. Apply's writers ask it before they compare or write.
export function overRest( layer, element ) {
	const out = structuredClone( layer );
	return relativeTurns( out?.values, element?.hover?.state?.values?.restRotate ) ? out : layer;
}

// opts: { nodes, flat, refOf, writes (this run's motion and rest-turn writes: only a document written this run is changed),
// schema }. Returns { writes (one per node whose entrance angles were made relative to its rest turn), notes }.
export function entranceOverRest( { nodes, flat, refOf, writes, schema } ) {
	const out = { writes: [], notes: [] };
	const written = new Set( writes.filter( ( w ) => 'sgsMotion' === w.attr ).map( ( w ) => w.node ) );
	for ( const n of nodes ) {
		// The ref is a class of the tree's node; Fill's record carries none.
		const node = n ? flat[ n.index ] : null;
		const ref = node && refOf( node );
		const held = written.has( ref ) ? node.attributes?.sgsMotion : null;
		if ( ! held ) {
			continue;
		}
		const doc = structuredClone( held );
		const turned = [];
		for ( const [ target, el ] of Object.entries( doc.elements ?? {} ) ) {
			const rest = el.hover?.state?.values?.restRotate;
			for ( const layer of Object.values( el.entrance ?? {} ) ) {
				relativeTurns( layer?.values, rest ) && turned.push( `${ target } (${ rest }deg)` );
			}
		}
		if ( ! turned.length || ! validateMotionWrite( doc, schema ).valid ) {
			continue;
		}
		const { before, after } = setAttr( flat[ n.index ], { attr: 'sgsMotion', value: doc } );
		const note = `the entrance lands on the resting turn, so its angles count from it: ${ turned.join( ', ' ) }`;
		out.writes.push( { node: ref, index: n.index, block: n.name, slot: '', prop: 'transform', attr: 'sgsMotion', before, after, widths: [], how: 'rest-rotate', note } );
		out.notes.push( `${ ref }: ${ note }` );
	}
	return out;
}

// The pure resting turns refused as `no-setting` that are still raised once motionSettled has run, on the block's root or a part the
// block declares a motion target for, whose draft element does not take its transform from a custom property, that is not the
// root's own draft element and that restRotateWrites left with no note (`noted`): each { node, slot, value }. Fill stops on any
// (`rest-turn-unplaced`).
export function restTurnsUnplaced( { unmapped, noted = [], nodes, flat, refOf, mdb, reads } ) {
	return perNode( unmapped ).filter( ( row ) => {
		if ( 'transform' !== row.property || row.state || ! /^no-setting/.test( String( row.reason ?? '' ) ) || noted.some( ( n ) => sameRow( n, row ) ) ) {
			return false;
		}
		const hit = rowTarget( { nodes, flat, refOf }, row );
		const given = hit ? Object.values( rowValues( row, reads, hit.target ) ).map( rotationOf ) : [];
		if ( ! given.length || given.some( ( d ) => null === d ) || given.every( ( d ) => 0 === d ) || throughVariable( reads, hit.target ) ) {
			return false;
		}
		const root = hit.rec.targets.find( ( x ) => '' === ( x.slot ?? '' ) );
		const ownRoot = ( row.slot ?? '' ) && root && tplOf( root.finder ) && tplOf( root.finder ) === tplOf( hit.target.finder );
		return ! ownRoot && !! targetName( hit.rec, hit.target, mdb.targetsOf( hit.rec.name ), null, flat[ hit.rec.index ]?.attributes );
	} ).map( ( c ) => ( { node: c.node, slot: c.slot ?? '', value: c.value } ) );
}

// The message Fill stops with when a resting turn is unplaced.
export const unplacedMessage = ( surface, rows ) => `rest-turn-unplaced: fill ${ surface }: ${ rows.length } resting turn${ 1 === rows.length ? '' : 's' } the draft gives found no rest pose (lib/fill-rest-rotate.mjs): ${ rows.map( ( r ) => `${ r.node }${ r.slot ? ` (${ r.slot })` : '' } ${ r.value }` ).join( '; ' ) }`;
