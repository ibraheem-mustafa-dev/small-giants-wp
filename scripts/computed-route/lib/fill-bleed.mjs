// A full-bleed element held by its margins (Spec 48 FR-48-1): a draft element whose code states a viewport-wide width
// (`width: 100vw`) beside a start margin the route already wrote as a viewport rule (`margin-left: calc(50% - 50vw)`,
// lib/resolve.mjs::fluidForm) spans the screen. On a block that leaves its element's width to its margins (its default
// paint of `width` there is `auto` at every width), the end margin that leaves exactly the viewport's width is
// `100% - 100vw - <start margin>`: a box whose width is auto fills its container less its margins. So the width needs
// no Custom CSS rule: the margin setting holds both sides, as a full-bleed section is built by hand (sgs/container
// margin left and right `calc(50% - 50vw)`). lib/fill-residual-css.mjs::residualCssWrites asks this before writing a
// residual `width` rule.

// A whole-viewport inline size: 100 of a viewport-width unit (vw, or its small, large or dynamic form).
const VIEWPORT_WIDE = /^100(?:\.0+)?[sld]?vw$/i;
const squash = ( v ) => String( v ?? '' ).trim().replace( /\s+/g, ' ' );
const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );

// The end margin that, with `start` on the other side and an auto width, gives a box exactly the viewport's width. The
// symmetric bleed `calc(50% - 50vw)` is its own answer; any other start margin takes the general form.
export function endMarginFor( start ) {
	const s = squash( start );
	return /^calc\(50% - 50vw\)$/i.test( s ) ? s : `calc(100% - 100vw - (${ s }))`;
}

// The margin write that holds a residual `width` row of a full-bleed element, or null where it does not apply.
// o: { prop, state, values ({ width: stated value } the rule would write), margin (the node's `margin` attribute), paintWidth
// (w) → the block's default paint of `width` on the element at a read width, rects ({ width: { x, w } } the draft element's
// rendered box at each read width) }.
// Applies when every stated value is a whole viewport width, the node's margin holds a viewport start margin at its base tier
// and no end margin anywhere, the block paints the element's width `auto` at every read width, and the draft's box runs from
// the screen's left edge across the whole screen at every read width (the render confirms the code, R-47-4).
export function bleedMargin( { prop, state = null, values, margin, paintWidth, rects } ) {
	const widths = Object.keys( values || {} ).map( Number );
	if ( 'width' !== prop || state || ! widths.length || ! widths.every( ( w ) => VIEWPORT_WIDE.test( squash( values[ w ] ) ) ) ) {
		return null;
	}
	const base = isObj( margin?.desktop ) ? margin.desktop : null;
	const start = base?.left;
	if ( ! start || ! /\d(?:[sld]?vw)\b/i.test( String( start ) ) ) {
		return null;
	}
	if ( Object.values( margin ).some( ( tier ) => isObj( tier ) && undefined !== tier.right && '' !== tier.right ) ) {
		return null;
	}
	if ( ! widths.every( ( w ) => 'auto' === String( paintWidth( w ) ?? '' ).trim() ) ) {
		return null;
	}
	const spans = ( w ) => rects?.[ w ] && Math.abs( rects[ w ].x ) <= 1 && Math.abs( rects[ w ].w - w ) <= 1;
	if ( ! widths.every( spans ) ) {
		return null;
	}
	return { attr: 'margin', value: { ...margin, desktop: { ...base, right: endMarginFor( start ) } } };
}
