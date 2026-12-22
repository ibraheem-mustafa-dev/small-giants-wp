// A panel the draft pins to one screen edge (Spec 48 FR-48-8): a drawer whose own CSS is `position: fixed` with `top: 0`, a
// pinned side (`left: 0` or `right: 0`) and a declared width (`min(88vw, 400px)`). The generic resolver refuses that width as the
// box's used size (`used-value`: the declared value is no plain length), so the clone's drawer kept the block's full-screen
// default. A block whose own settings place an edge panel (a `panelPosition` setting that offers `side-start` and `side-end` beside a
// `panelSize` length per device: the drawer block) takes the pinned side as its panel position and the declared width, verbatim, as its
// panel size, per tier, from the declared values Fill read on the root; a width where the draft's panel covers the screen (both
// sides pinned, or the full width) is the block's full-screen position there. A panel that is a side panel at no width, pinned to
// different sides, or not fixed, below a top offset or short of the bottom edge at some width is not this rule's: the row stays. The same draft element is read at the block's body part
// too, so that part's width row is answered by the root's write.
import { attrRow } from './db.mjs';
import { WIDTHS, TIER_OF, rowTarget, commit } from './fill-regap.mjs';

export const PANEL_POSITION = 'panelPosition';
export const PANEL_SIZE = 'panelSize';
const SIDES = { left: 'side-start', right: 'side-end' };
const FULL_SCREEN = 'full-screen';
const ZERO = /^(?:0|0px|0%|0rem|0em|-?0\.0+px)$/;
const FULL_HEIGHT = /^(?:100%|100vh|100dvh|100svh|100lvh)$/;
const FULL_WIDTH = /^(?:100%|100vw|100dvw|100svw|100lvw|auto)$/;
const clean = ( v ) => String( v ?? '' ).trim();

// What a declared box is at one width: { side: 'side-start' | 'side-end', width } for a full-height panel pinned to one edge
// with a declared width, { side: 'full-screen' } for one that covers the screen (both sides, or the full width), null for
// anything else (not fixed, not pinned to the top, not reaching the bottom).
export function pinnedSide( declared ) {
	if ( 'fixed' !== clean( declared?.position ) || ! ZERO.test( clean( declared?.top ) ) ) {
		return null;
	}
	if ( ! ZERO.test( clean( declared.bottom ) ) && ! FULL_HEIGHT.test( clean( declared.height ) ) ) {
		return null;
	}
	const zero = Object.keys( SIDES ).filter( ( s ) => ZERO.test( clean( declared[ s ] ) ) );
	const width = clean( declared.width );
	if ( 2 === zero.length || ( 1 === zero.length && FULL_WIDTH.test( width ) ) ) {
		return { side: FULL_SCREEN };
	}
	return 1 === zero.length && '' !== width ? { side: SIDES[ zero[ 0 ] ], width } : null;
}

// A tier object that holds a value only where it differs from the wider tier (an absent tier inherits upward).
function tiered( byWidth ) {
	const out = {};
	let held;
	for ( const w of [ 1440, 768, 375 ] ) {
		if ( undefined === byWidth[ w ] ) {
			continue;
		}
		if ( 'desktop' === TIER_OF[ w ] || byWidth[ w ] !== held ) {
			out[ TIER_OF[ w ] ] = byWidth[ w ];
		}
		held = byWidth[ w ];
	}
	return out;
}

// Whether the block places an edge panel by its own settings: the panel position offers both sides and the panel size is a per-device
// length. null, or the reason the block cannot.
const placesEdgePanels = ( db, block ) => {
	const position = attrRow( db, block, PANEL_POSITION );
	const size = attrRow( db, block, PANEL_SIZE );
	return position && size && 'object' === position.attr_type && 'tier_object' === size.tier_shape && [ 'side-start', 'side-end' ].every( ( s ) => String( position.enum_values ?? '' ).includes( `"${ s }"` ) );
};

// A used-value width row on the root of a node whose block places edge panels, or on that block's part reading the same draft
// element. memo: a Map the pass keeps (the node's one write answers each of its width rows). Returns { answered }, { raise }, or
// null (not this rule's row).
export function pinnedPanel( { row, nodes, flat, refOf, reads, db, out, memo } ) {
	const hit = rowTarget( { nodes, flat, refOf }, row );
	if ( ! hit || row.state || 'width' !== row.property ) {
		return null;
	}
	const { rec, target } = hit;
	const root = rec.targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	if ( ! root || ( target !== root && JSON.stringify( target.finder ) !== JSON.stringify( root.finder ) ) || ! placesEdgePanels( db, rec.name ) ) {
		return null;
	}
	if ( ! memo.has( rec.index ) ) {
		const at = Object.fromEntries( WIDTHS.map( ( w ) => [ w, pinnedSide( reads.declared?.[ w ]?.[ root.id ] ) ] ).filter( ( [ , p ] ) => p ) );
		const read = WIDTHS.filter( ( w ) => reads.declared?.[ w ]?.[ root.id ] );
		const sides = new Set( Object.values( at ).map( ( p ) => p.side ).filter( ( x ) => FULL_SCREEN !== x ) );
		const node = flat[ rec.index ];
		if ( ! read.length || Object.keys( at ).length !== read.length || 1 !== sides.size ) {
			memo.set( rec.index, null );
		} else {
			const held = [ PANEL_POSITION, PANEL_SIZE ].filter( ( a ) => node.attributes?.[ a ] && Object.keys( node.attributes[ a ] ).length );
			const position = tiered( Object.fromEntries( Object.entries( at ).map( ( [ w, p ] ) => [ w, p.side ] ) ) );
			const size = tiered( Object.fromEntries( Object.entries( at ).map( ( [ w, p ] ) => [ w, p.width ] ) ) );
			if ( held.length ) {
				memo.set( rec.index, { raise: `${ held.join( ' and ' ) } already hold ${ held.map( ( a ) => JSON.stringify( node.attributes[ a ] ) ).join( ' and ' ) }, so the draft's pinned panel is not written over them` } );
			} else {
				const side = [ ...sides ][ 0 ];
				const widths = [ ...new Set( Object.values( at ).map( ( p ) => p.width ).filter( Boolean ) ) ].join( ' / ' );
				commit( out, { rec, node, row, prop: 'width', res: { writes: [ { attr: PANEL_POSITION, value: position }, { attr: PANEL_SIZE, value: size } ], included: Object.fromEntries( read.map( ( w ) => [ w, at[ w ].width ?? '100%' ] ) ) }, how: 'dimension', note: `the draft pins the panel to its ${ 'side-start' === side ? 'left' : 'right' } edge (position fixed, top 0, ${ 'side-start' === side ? 'left' : 'right' } 0) at ${ read.join( ', ' ) } with the declared width ${ widths }${ Object.values( at ).some( ( p ) => FULL_SCREEN === p.side ) ? `, covering the screen at ${ Object.keys( at ).filter( ( w ) => FULL_SCREEN === at[ w ].side ).join( ', ' ) }` : '' }` } );
				out.notes.push( `${ row.node } ${ rec.name }: panel position ${ side }, panel size ${ widths } (the draft's pinned panel)` );
				memo.set( rec.index, { answered: read } );
			}
		}
	}
	return memo.get( rec.index );
}
