// Keyboard focus beside a written hover look (Spec 48 FR-48-81, plan decisions 1 and 6 of 2026-10-24). Every SGS hover
// setting also paints :focus-visible (includes/helpers-hover-state.php::sgs_hover_state_rules). Where the draft keeps an
// element's resting look on focus, the block's sgsFocusRests switch (a yes/no setting every SGS block carries, a DB row with
// no css_property) keeps the resting look on keyboard focus for every hover look of that block, so Fill writes it once per
// node. Where the draft's focus look equals its hover look, the default already paints hover on focus and nothing is written.
// The question is asked of every hover look the finished block shows: one a setting was written for, and one the button preset, the
// motion layer or the block itself already gives, for which nothing is written. It is asked of a link or button, and of a plain box
// whose hover setting also paints it while something inside it has keyboard focus (`:has(:focus-visible)`).

import { longhands } from './calibrate-props.mjs';
import { attrRow } from './db.mjs';
import { setAttr } from './tree.mjs';
import { takesRing } from './fill-state-tokens.mjs';
import { stateDrafts } from './fill-state-reach.mjs';
import { needsArgument } from './needs-argument.mjs';

export const FOCUS_RESTS = 'sgsFocusRests';

const FORM_CONTROLS = [ 'input', 'select', 'textarea' ];
const takesFocus = ( { tag, role } = {} ) => takesRing( tag, role ) || FORM_CONTROLS.includes( String( tag || '' ).toLowerCase() );

// Whether a hover setting paints its box while something inside has keyboard focus (`:has(:focus-visible)`), from the framework DB's
// setting_placements. The block helpers print a shadow, a border and a layer drawn on a pseudo-element that way, and a fill or a text
// colour on the box itself for the box's own focus alone (`:focus-visible`). The DB keeps one selector per placement, the box's own.
const paintsFromInside = ( db, block, attr ) => db.prepare( "SELECT part, props, selector FROM setting_placements WHERE block_slug = ? AND setting = ? AND state = 'focus'" ).all( block, attr )
	.some( ( p ) => p.selector.includes( ':has(:focus-visible)' ) || p.part.includes( '::' ) || ! JSON.parse( p.props ).every( ( prop ) => /^(color|background(-color|-image)?)$/.test( prop ) ) );

// Whether a hover look written to `attrs` also paints a box while something inside it has keyboard focus: a setting that paints
// from inside (above), on a box that holds a link, a button or a form control. The box holds the block's own parts below its slot, the
// draft's element for each or the one the block prints itself (cal, the site look: a part with a class of the block's own, so a link in
// the look's sample words does not count), and, at the block's root, every block inside it (rec.children, indexes into nodes).
// snapOf( target ): the target's resting snapshot.
export function focusInside( { db, rec, target, nodes = [], snapOf, cal = null, attrs = [] } ) {
	const slot = target.slot ?? '';
	const below = ( path ) => ( '' === slot ? '' !== path : path.startsWith( `${ slot } > ` ) );
	const printed = () => Object.entries( cal?.elements || {} ).some( ( [ path, widths ] ) => below( path ) && ( cal.pathClasses?.[ path ] || [] ).some( ( c ) => c.includes( '__' ) ) && Object.values( widths || {} ).some( ( v ) => takesFocus( { tag: v?._tag } ) ) );
	const holds = ( n ) => ( n?.children || [] ).some( ( i ) => ( nodes[ i ]?.targets || [] ).some( ( t ) => takesFocus( snapOf( t ) ) ) || holds( nodes[ i ] ) );
	const own = () => rec.targets.some( ( t ) => t !== target && below( String( t.slot ?? '' ) ) && takesFocus( snapOf( t ) ) );
	return attrs.some( ( attr ) => paintsFromInside( db, rec.name, attr ) ) && ( own() || printed() || ( '' === slot && holds( rec ) ) );
}

// A hover look the block shows also paints keyboard focus. Where the draft has no focus look of that property on an
// element that takes focus, or on a box something inside which takes it (`inside`, focusInside above), the draft keeps its
// resting look on focus while the block shows the hover look. Returns that row's reason, or null. attrs: what holds the hover
// look (the settings it was written to, or what already gives it).
export function focusSharesHover( { drafts, pseudo = '', prop, snap = {}, attrs = [], inside = false } ) {
	const own = takesRing( snap.tag, snap.role );
	const focusStates = [ 'focus', 'focus-visible', ...( own ? [] : [ 'focus-within' ] ) ];
	const focusLook = [ ...drafts.values() ].some( ( d ) => d.pseudo === pseudo && ( d.prop === prop || longhands( d.prop ).includes( prop ) ) && String( d.state ).split( '+' ).some( ( s ) => focusStates.includes( s ) ) );
	if ( focusLook || ! ( own || inside ) ) {
		return null;
	}
	return `focus-shares-hover: ${ attrs.join( ', ' ) } paints the draft's hover ${ prop } on ${ own ? ':focus-visible' : ':has(:focus-visible)' } too, and the draft keeps its resting ${ prop } on focus`;
}

// Settles each node's focus-shares-hover rows (collected per node by lib/fill-state.mjs::fillStates). rows: [{ node, ref,
// rec, row }], row the unmapped row the hover write raised; painted: Map ref → [prop] of focus looks the draft paints as
// its hover look on that node (the default hover-on-focus paints them, which sgsFocusRests would cancel). A node whose
// block carries sgsFocusRests and paints no focus as hover gets sgsFocusRests true and its rows are dropped; else every
// row stays, its reason naming why. Returns { writes, unmapped }.
export function settleFocusRests( { rows, painted, db } ) {
	const out = { writes: [], unmapped: [] };
	const byRef = new Map();
	rows.forEach( ( r ) => ( byRef.get( r.ref ) || byRef.set( r.ref, [] ).get( r.ref ) ).push( r ) );
	for ( const [ ref, list ] of byRef ) {
		const { node, rec } = list[ 0 ];
		const hasSwitch = !! attrRow( db, rec.name, FOCUS_RESTS );
		const asHover = painted.get( ref ) || [];
		if ( ! hasSwitch || asHover.length ) {
			const why = hasSwitch
				? `${ FOCUS_RESTS } would also cancel the draft's focus look that equals its hover ${ asHover.join( ', ' ) } on this block`
				: `${ rec.name } has no ${ FOCUS_RESTS } setting`;
			out.unmapped.push( ...list.map( ( { row } ) => ( { ...row, reason: `${ row.reason }; it is not separated: ${ why }` } ) ) );
			continue;
		}
		const { before, after } = setAttr( node, { attr: FOCUS_RESTS, value: true } );
		const props = [ ...new Set( list.map( ( { row } ) => row.property ) ) ];
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: list[ 0 ].row.slot, prop: props.join( ', ' ), state: 'focus', attr: FOCUS_RESTS, before, after, widths: [], how: 'fill-state-focus-rests', rests: `the draft keeps its resting ${ props.join( ', ' ) } on keyboard focus where the hover look changes it` } );
	}
	return out;
}

// The hover looks a pass after the state pass wrote (the width ladder, a host's hold: lib/fill-regap.mjs::commit records the row's state
// on the write) settle their focus the same way, so a hover look the state pass raised as a gap and a later pass wrote still keeps the
// resting look on keyboard focus. writes: the late passes' writes; nodes, flat, refOf: the skeleton nodes and the tree they sit in;
// reads: the draft read; snapOf( target ): the target's resting snapshot (lib/fill-state.mjs::targetSnap); settled: the refs the state pass
// already settled; painted: its Map ref → [prop] of focus looks painted as hover; db; calFor( block name ): the block's
// calibration record, null where none was read. A write of a setting only (a scoped @media rule
// paints :hover alone), on a target found by the row's slot, which takes the ring or holds something that takes focus (focusInside)
// and has no draft focus look of that property.
// Returns { writes, unmapped } as settleFocusRests does.
export function lateFocusRests( { writes, nodes, flat, refOf, reads, snapOf, settled = [], painted = new Map(), db, calFor = needsArgument( 'lateFocusRests', 'calFor' ) } ) {
	const done = new Set( settled );
	const rows = [];
	for ( const w of writes ) {
		if ( 'hover' !== w.state || 'width-gate' === w.how || FOCUS_RESTS === w.attr || done.has( w.node ) ) {
			continue;
		}
		const rec = nodes.find( ( n ) => refOf( flat[ n.index ] ) === w.node );
		const target = rec?.targets.find( ( t ) => ( t.slot ?? '' ) === ( w.slot ?? '' ) );
		if ( ! target ) {
			continue;
		}
		const drafts = stateDrafts( reads, target.id );
		const prop = w.prop;
		const reason = focusSharesHover( { drafts, pseudo: '', prop, snap: snapOf( target ), attrs: [ w.attr ], inside: focusInside( { db, rec, target, nodes, snapOf, attrs: [ w.attr ], cal: calFor?.( rec.name ) ?? null } ) } );
		reason && rows.push( { node: flat[ rec.index ], ref: w.node, rec, row: { node: w.node, block: rec.name, slot: target.slot, property: prop, state: 'focus', value: JSON.stringify( drafts.get( `hover||${ prop }` )?.perWidth ?? w.after ), reason } } );
	}
	return settleFocusRests( { rows, painted, db } );
}
