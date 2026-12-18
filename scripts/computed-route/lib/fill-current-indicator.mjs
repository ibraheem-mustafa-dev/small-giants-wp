// The underline a draft reveals under the current item of a list (Spec 48 FR-48-81, G131). A draft draws the current page's mark as an
// element the item's `current` condition shows: an absolutely positioned bar at the item's bottom edge, `height` high, in one colour.
// lib/fill-current-item.mjs::readCurrentItems reads it as `{ height, colour, left, right, padLeft, padRight }`. A block with a resting bottom
// border and a current-state border colour on its items paints the same mark: the item rests with a transparent bottom border of that
// width, and the current item's border takes the bar's colour. This writes those settings (the resting width, style and colour, then the
// current colour) through lib/fill-prop.mjs::resolveProperty, and the scope setting (`label`) where the bar spans the item's text and not its
// whole box. Returns { writes, unmapped }; a block with no such setting leaves the mark unmapped.
import { setAttr } from './tree.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { READ_WIDTHS } from './fill-read.mjs';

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
	const rows = [
		[ 'border-bottom-width', null, `${ ind.height }px` ],
		[ 'border-bottom-style', null, 'solid' ],
		[ 'border-bottom-color', null, TRANSPARENT ],
		[ 'border-bottom-color', 'current', ind.colour ],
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
	const scope = borderScope( db, rec.name );
	if ( scope && undefined !== ind.padLeft ) {
		const label = near( ind.left, ind.padLeft ) && near( ind.right, ind.padRight ) && ( ind.padLeft > 0 || ind.padRight > 0 );
		const whole = near( ind.left, 0 ) && near( ind.right, 0 );
		if ( label && ! taken.has( scope ) ) {
			const { before, after } = setAttr( node, { attr: scope, value: 'label' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop: 'border-bottom-color', state: undefined, attr: scope, before, after, widths: [], how: 'fill-current-indicator' } );
		} else if ( ! label && ! whole ) {
			gap( 'border-bottom-color', 'current', `the draft's bar sits ${ ind.left }px and ${ ind.right }px in from the item's edges (padding ${ ind.padLeft }px and ${ ind.padRight }px), which is neither the item's whole width nor its label's, so ${ scope } is left at its default` );
		}
	}
	return out;
}
