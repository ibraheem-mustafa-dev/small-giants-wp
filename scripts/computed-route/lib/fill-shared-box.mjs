// A part the draft draws as the same box as the block's root (Spec 48 FR-48-8, EC-019). A draft link that is both the card and
// the shape (a bordered, filled box with a glyph in it) is one element: the block draws it as a root holding a link holding
// a shape, and its box is the shape's. Fill read that element's width as the used size (nothing declared: the row or column
// laid it out, lib/fill-resolve-element.mjs `used-size`) and its `min-height` as a root rule no setting holds (Custom CSS), so
// the clone's shape kept the block's own size (the 44px tap floor) inside a root the layout had already stretched to 102px.
// After a node's looks are written, a part whose calibrated box is the root's (lib/fill-same-box.mjs::calSameBox) takes the
// draft's size through its own size setting (`shapeSize`):
//   - width `100%` where the draft declares no width at any read width and the root's cell is handed to the part by the
//     block's child sizing (`sgsChildSizing` fill: a percentage shape width then resolves against the cell, not the glyph);
//   - height from the root's declared `height` or `min-height` where it is a length, the same at every read width, and the
//     box the draft rendered is exactly that tall (a minimum that content never raised), with the setting's `...Linked`
//     switch off where the block has one (the height follows the width while it is on);
// and the root's `min-height` row, now held by the size setting, is not left for Custom CSS. A part the block already sized
// (a value the skeleton or an earlier pass wrote) is never written over; a block whose part has no size setting writes nothing.
import { attrsFor } from './db.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { blockSchema } from './resolve.mjs';
import { apply } from './fill-resolve-element.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { setAttr } from './tree.mjs';
import { parseColour } from './normalise.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { LEFT_TO_LAYOUT } from './fill-stretched-width.mjs';

const WIDTHS = [ 375, 768, 1440 ];
const SIZE_PROPS = [ 'min-height', 'height' ];
const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : NaN );

// The size setting of a part of the block that is the root's own box: a setting that paints width and height on a part
// (not the root) whose calibrated box is the root's in the look. Returns { attr, slot } or null.
export function sharedBoxSetting( st, rec, cal ) {
	for ( const r of attrsFor( st.db, rec.name ) ) {
		const home = cal?.settings?.[ r.attr_name ]?.slot;
		const props = String( r.css_property ).split( ',' ).map( ( p ) => p.trim() );
		if ( r.css_element && ! r.css_state && undefined !== home && '' !== home && props.includes( 'width' ) && props.includes( 'height' ) && calSameBox( cal, '', home ) ) {
			return { attr: r.attr_name, slot: home };
		}
	}
	return null;
}

// Whether a node's child sizing is `fill` at some tier, which hands the cell's width to the part.
const fills = ( node ) => Object.values( node.attributes?.sgsChildSizing ?? {} ).includes( 'fill' );

// Whether writing `res` would change a size the tree already holds on the same axis (a different axis of the object merges).
const overwrites = ( node, res ) => res.writes.some( ( w ) => {
	const held = node.attributes?.[ w.attr ];
	return held && 'object' === typeof held && Object.entries( w.value ?? {} ).some( ( [ tier, v ] ) => v && 'object' === typeof v && Object.entries( v ).some( ( [ k, x ] ) => undefined !== held[ tier ]?.[ k ] && JSON.stringify( held[ tier ][ k ] ) !== JSON.stringify( x ) ) );
} );

// Fill's pass for one node. st: Fill's state (lib/fill-resolve-state.mjs::makeState). Returns the settings written: the part that is the
// root's own box, then a tile the glyph's ink sizing would have shrunk (pinInkTile).
export function placeSharedBox( st, rec, ref, cal ) {
	return [ ...placeRootBox( st, rec, ref, cal ), ...pinInkTile( st, rec, ref, cal ) ];
}

function placeRootBox( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const node = st.flat[ rec.index ];
	const setting = st.db && root && node ? sharedBoxSetting( st, rec, cal ) : null;
	if ( ! setting ) {
		return [];
	}
	const drawn = WIDTHS.filter( ( w ) => {
		const snap = st.reads.widths?.[ w ]?.[ root.id ];
		return snap && ! snap.missing && Number.isFinite( snap.rect?.w ) && Number.isFinite( snap.rect?.h );
	} );
	if ( ! drawn.length ) {
		return [];
	}
	const declared = ( w, p ) => String( st.reads.declared?.[ w ]?.[ root.id ]?.[ p ] ?? '' ).trim();
	const written = [];
	const put = ( prop, draft ) => {
		const res = resolveProperty( { node, block: rec.name, prop, draft, baseline: () => 'auto', slots: [ setting.slot ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
		if ( 'written' !== res.status || ! res.writes.every( ( w ) => w.attr === setting.attr ) || overwrites( node, res ) ) {
			return false;
		}
		apply( st, rec, ref, root, prop, { ...res, how: 'shared-box', answers: drawn }, setting.slot );
		written.push( ...res.writes.map( ( w ) => w.attr ) );
		return true;
	};
	// Width: nothing declared at any read width, the cell handed to the part.
	if ( fills( node ) && drawn.every( ( w ) => LEFT_TO_LAYOUT.test( declared( w, 'width' ) ) ) ) {
		put( 'width', Object.fromEntries( drawn.map( ( w ) => [ w, '100%' ] ) ) );
	}
	// Height: a declared length the box is exactly as tall as, the same at every read width.
	const lengths = drawn.map( ( w ) => {
		const prop = SIZE_PROPS.find( ( p ) => Number.isFinite( px( declared( w, p ) ) ) );
		return prop ? { prop, value: px( declared( w, prop ) ) } : null;
	} );
	const [ first ] = lengths;
	const steady = first && lengths.every( ( l ) => l && l.prop === first.prop && l.value === first.value );
	if ( steady && drawn.every( ( w ) => Math.abs( st.reads.widths[ w ][ root.id ].rect.h - first.value ) <= PX_TOL ) && put( 'height', Object.fromEntries( drawn.map( ( w ) => [ w, `${ first.value }px` ] ) ) ) ) {
		// The height follows the width while the setting's own `...Linked` switch (on by default) is on.
		const linked = `${ setting.attr }Linked`;
		if ( undefined !== blockSchema( rec.name )?.[ linked ] ) {
			const l = setAttr( node, { attr: linked, value: false } );
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(switch)', attr: linked, before: l.before, after: l.after, widths: [], how: 'shared-box' } );
		}
		// The root's `min-height` is the part's height now: its Custom CSS row goes.
		st.out.unmapped = st.out.unmapped.filter( ( u ) => ! ( u.node === ref && '' === ( u.slot ?? '' ) && first.prop === u.property ) );
	}
	return written;
}

// Whether a draft element read paints a ground or an edge of its own (a visible background colour or image, or a border).
function paintsTile( snap ) {
	const st = snap?.styles ?? {};
	const colour = String( st[ 'background-color' ] ?? '' ).trim();
	const clear = ! colour || 'transparent' === colour || 0 === parseColour( colour )?.a;
	const image = String( st[ 'background-image' ] ?? 'none' ).trim();
	const edge = [ 'top', 'right', 'bottom', 'left' ].some( ( side ) => parseFloat( st[ `border-${ side }-width` ] ) > 0 && ! /^(none|hidden)$/.test( String( st[ `border-${ side }-style` ] ?? 'solid' ).trim() ) );
	return ! clear || ( 'none' !== image && '' !== image ) || edge;
}

// A tile the draft draws (a part with a background or border, holding the glyph) keeps the size the draft draws it at when the glyph
// was sized by its ink (lib/fill-glyph-ink.mjs). While a block's size setting for that part is unset, the part follows the glyph's size
// (icon size plus the spacing either side), so a glyph sized smaller would shrink the tile, and a draft tile that equals the block's default
// is judged equal and written nowhere. Where Fill wrote a glyph size by ink (`st.inkSized`) and the part's size setting is still unset,
// the rendered tile is written through that setting, with its `...Linked` switch off. Returns the settings written.
export function pinInkTile( st, rec, ref, cal ) {
	const node = st.flat[ rec.index ];
	if ( ! st.db || ! node || ! st.inkSized?.has( rec.index ) ) {
		return [];
	}
	const written = [];
	for ( const r of attrsFor( st.db, rec.name ) ) {
		const home = cal?.settings?.[ r.attr_name ]?.slot;
		const props = String( r.css_property ).split( ',' ).map( ( p ) => p.trim() );
		const target = r.css_element && ! r.css_state && home ? rec.targets.find( ( t ) => t.slot === home ) : null;
		if ( ! target || ! props.includes( 'width' ) || ! props.includes( 'height' ) || Object.keys( node.attributes?.[ r.attr_name ] ?? {} ).length ) {
			continue;
		}
		const snaps = WIDTHS.map( ( w ) => [ w, st.reads.widths?.[ w ]?.[ target.id ] ] );
		if ( ! snaps.every( ( [ , s ] ) => s && ! s.missing && s.rect?.w > 0 && s.rect?.h > 0 && paintsTile( s ) ) ) {
			continue;
		}
		const drawn = WIDTHS.slice();
		for ( const [ prop, side ] of [ [ 'width', 'w' ], [ 'height', 'h' ] ] ) {
			const res = resolveProperty( { node, block: rec.name, prop, draft: Object.fromEntries( snaps.map( ( [ w, s ] ) => [ w, `${ Math.round( s.rect[ side ] * 100 ) / 100 }px` ] ) ), baseline: () => 'auto', slots: [ home ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
			if ( 'written' === res.status && res.writes.every( ( w ) => w.attr === r.attr_name ) && ! overwrites( node, res ) ) {
				apply( st, rec, ref, target, prop, { ...res, how: 'ink-tile', answers: drawn }, home );
				written.push( r.attr_name );
			}
		}
		const linked = `${ r.attr_name }Linked`;
		if ( written.includes( r.attr_name ) && undefined !== blockSchema( rec.name )?.[ linked ] ) {
			const l = setAttr( node, { attr: linked, value: false } );
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(switch)', attr: linked, before: l.before, after: l.after, widths: [], how: 'ink-tile' } );
		}
	}
	return written;
}
