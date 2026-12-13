// The text look of a note the checkout content step places (lib/site-build-checkout-content.mjs): the note lives in the checkout
// PAGE's content, so the template's Fill never reads it, and the draft's own size, weight, line height, spacing, case, style and
// alignment of that line would otherwise be the block's defaults. The draft element's resolved style at each width goes through
// part-look's reader (lib/fill-part-look.mjs::buildLook) against the block's own text-look rows (the framework database, the part
// `wrapper`), so values, per-device tiers, unit companions and "the draft says what the block already does" are decided exactly as
// they are for a block part in a template. Returns { attrs, notes }; no rows, or an element with no resolved style, gives no attrs.
import { READ_PROPS, WIDTHS, buildLook } from './fill-part-look.mjs';

// The text properties a placed note takes from its draft line.
export const NOTE_LOOK_PROPS = [ 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'font-style' ];
const PART = 'wrapper';
const ZERO = /-width$|^margin|^padding|radius$|-gap$/;

export function noteLookAttrs( { block, rows, names, element } ) {
	const out = { attrs: {}, notes: [] };
	const look = ( rows || [] ).filter( ( r ) => PART === r.css_element && ! r.css_state && NOTE_LOOK_PROPS.includes( r.css_property ) );
	if ( ! look.length || ! element?.resolved ) {
		return out;
	}
	const base = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, ZERO.test( p ) ? '0px' : '' ] ) );
	const reads = { [ PART ]: Object.fromEntries( WIDTHS.map( ( w ) => [ w, element.resolved[ w ] && element.visible?.[ w ] ? [ { key: element.key, tag: element.tag ?? 'div', text: element.words ?? '', styles: { ...base, ...element.resolved[ w ] } } ] : [] ] ) ) };
	const built = buildLook( { block, rows: look, names, locators: { anchors: {}, parts: { [ PART ]: { from: 'page', match: {} } } }, reads } );
	for ( const w of built.writes ) {
		out.attrs[ w.attr ] = w.value;
	}
	return out;
}
