// The underline a draft reveals under the current item of a list (Spec 48 FR-48-81, G131). A draft draws the current page's mark as an
// element the item's `current` condition shows: an absolutely positioned bar at the item's bottom edge, `height` high, in one colour.
// lib/fill-current-item.mjs::readCurrentItems reads it as `{ height, colour, left, right, bottom, padLeft, padRight }`. A block with a resting bottom
// border and a current-state border colour on its items paints the same mark: the item rests with a transparent bottom border of that
// width, and the current item's border takes the bar's colour. This writes those settings (the resting width, style and colour, then the
// current colour, and the hover colour held at the resting one) through lib/fill-prop.mjs::resolveProperty, and the scope setting (`label`) where the bar spans the item's text and not its
// whole box. A label's line is the block's own ::after at the bottom edge of the item (a menu item's box), which no setting lifts: the
// draft's gap below the bar is written as a scoped rule on it. Returns { writes, unmapped }; a block with no such setting leaves the mark unmapped.
import { setAttr } from './tree.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { hoverChanges } from './fill-hover-cover.mjs';
import { scopedCssPuts } from './fill-width-gate.mjs';
import { menuBoxSlot } from './menu-item-box.mjs';

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
const near = ( a, b ) => Math.abs( a - b ) <= 1;

// The indicator the draft read for a target: the first width that read one, or null.
export function indicatorOf( reads, id ) {
	for ( const w of READ_WIDTHS ) {
		const i = reads.states?.[ w ]?.indicators?.[ id ];
		if ( i ) {
			return i;
		}
	}
	return null;
}

// The block's scope setting for a border drawn on the item or on its label (an enum of exactly those two values, named *BorderScope).
export function borderScope( db, block ) {
	const row = db.prepare( "SELECT attr_name, enum_values FROM block_attributes WHERE block_slug = ? AND attr_name LIKE '%BorderScope' AND attr_type = 'string'" ).all( block )
		.find( ( r ) => ( JSON.parse( r.enum_values || '[]' ) || [] ).includes( 'label' ) && ( JSON.parse( r.enum_values || '[]' ) || [] ).includes( 'item' ) );
	return row?.attr_name ?? null;
}

export function currentIndicatorWrites( { node, ref, rec, target, cal, db, snapshot, reads, taken = new Map() } ) {
	const out = { writes: [], unmapped: [] };
	const ind = indicatorOf( reads, target.id );
	if ( ! ind ) {
		return out;
	}
	const gap = ( property, state, reason ) => out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property, state, value: JSON.stringify( ind ), reason: `current-indicator: ${ reason }` } );
	const perWidth = ( v ) => Object.fromEntries( READ_WIDTHS.map( ( w ) => [ w, v ] ) );
	// The bar's span decides first, before anything is written: a border paints the item's whole width, or its label's where the block has a scope setting.
	const scope = borderScope( db, rec.name );
	const whole = near( ind.left, 0 ) && near( ind.right, 0 );
	const label = ! whole && undefined !== ind.padLeft && near( ind.left, ind.padLeft ) && near( ind.right, ind.padRight ) && ( ind.padLeft > 0 || ind.padRight > 0 );
	if ( ! whole && ! ( label && scope ) ) {
		gap( 'border-bottom-color', 'current', `the draft's bar sits ${ ind.left }px and ${ ind.right }px in from the item's edges (padding ${ ind.padLeft }px and ${ ind.padRight }px), which is ${ label ? `its label's width, and ${ rec.name } has no setting that scopes a border to the label` : "neither the item's whole width nor its label's" }, so a border would paint a different line and nothing is written` );
		return { writes: [], unmapped: out.unmapped };
	}
	// An item that rests with a bottom border of its own (a divider) is not the item the bar's border settings are for: the resting width and colour would replace its line.
	if ( READ_WIDTHS.some( ( w ) => parseFloat( reads.widths?.[ w ]?.[ target.id ]?.styles?.[ 'border-bottom-width' ] ) > 0 ) ) {
		gap( 'border-bottom-width', null, 'the item rests with a bottom border of its own, which the bar\'s resting border width and transparent colour would replace, so nothing is written' );
		return { writes: [], unmapped: out.unmapped };
	}
	const rows = [
		[ 'border-bottom-width', null, `${ ind.height }px` ],
		[ 'border-bottom-style', null, 'solid' ],
		[ 'border-bottom-color', null, TRANSPARENT ],
		[ 'border-bottom-color', 'current', ind.colour ],
		// The block's hover border colour defaults to its accent, so once the item rests with a border, hovering any item would draw
		// a line the draft's hover never draws: it is held at the resting colour (a hover that equals it prints nothing, and leaves
		// the current item's own bar in place) unless the draft's hover paints the border itself.
		...( hoverChanges( reads, target.id ).has( 'border-bottom-color' ) ? [] : [ [ 'border-bottom-color', 'hover', TRANSPARENT ] ] ),
	];
	const planned = [];
	for ( const [ prop, state, value ] of rows ) {
		const res = resolveProperty( { node, block: rec.name, prop, draft: perWidth( value ), baseline: () => undefined, slots: [ target.slot ], calibration: cal, db, snapshot, log: [], state, siblings: [], rest: undefined } );
		if ( 'written' !== res.status ) {
			// The mark needs its resting width and its current colour; a block that cannot hold them paints no part of it.
			if ( 'border-bottom-width' === prop || 'current' === state ) {
				gap( prop, state, `${ rec.name } has no setting that holds the draft's ${ ind.height }px bar ${ 'current' === state ? 'colour on the current item' : 'at rest' } (${ res.gap ?? res.status }${ res.detail ? `: ${ res.detail }` : '' })` );
				return { writes: [], unmapped: out.unmapped };
			}
			continue;
		}
		planned.push( { prop, state, res } );
	}
	for ( const { prop, state, res } of planned ) {
		for ( const w of res.writes ) {
			if ( taken.has( w.attr ) ) {
				continue;
			}
			const { before, after } = setAttr( node, w );
			state && taken.set( w.attr, w.value );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop, state: state ?? undefined, attr: w.attr, before, after, widths: Object.keys( res.included || {} ).map( Number ), how: 'fill-current-indicator' } );
		}
	}
	if ( label && ! taken.has( scope ) ) {
		const { before, after } = setAttr( node, { attr: scope, value: 'label' } );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop: 'border-bottom-color', state: undefined, attr: scope, before, after, widths: [], how: 'fill-current-indicator' } );
	}
	// Every item of the list, whichever one is current: the element that draws the line (a menu link's box), without its position.
	const part = menuBoxSlot( target.slot.split( /\s*>\s*/ ).at( -1 ) ).replace( /:nth-of-type\(\d+\)/g, '' );
	if ( label && planned.length && ind.bottom >= 1 ) {
		for ( const x of scopedCssPuts( node, { css: `& ${ part }::after { bottom: ${ ind.bottom }px; }`, index: rec.index, why: 'current item line', label: 'Gap under the current item\'s line' } ) ) {
			const { before, after } = setAttr( node, x );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop: `(scoped css) ${ x.prop }`, attr: x.attr, before, after, widths: [], how: 'fill-current-indicator' } );
		}
	}
	return out;
}
