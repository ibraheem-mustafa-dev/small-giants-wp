// The text look of a note the checkout content step places (lib/site-build-checkout-content.mjs): the note lives in the checkout
// PAGE's content, so the template's Fill never reads it, and the draft's own size, weight, line height, spacing, case, style and
// alignment of that line would otherwise be the block's defaults. The draft element's resolved style at each width goes through
// part-look's reader (lib/fill-part-look.mjs::buildLook) against the block's own text-look rows (the framework database, the part
// `wrapper`), so values, per-device tiers, unit companions and "the draft says what the block already does" are decided exactly as
// they are for a block part in a template. Returns { attrs, notes }; no rows, or an element with no resolved style, gives no attrs.
import { READ_PROPS, WIDTHS, buildLook } from './fill-part-look.mjs';
import { parseColour, snapColour } from './normalise.mjs';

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

// The height of the link inside a placed note. The block holds its link at a 44px tap box (commerceNoteLinkMinHeight unset keeps the
// stylesheet's 44px), which makes a one-line note 44px tall where the draft's inline link is one text line; a draft control's size
// overrules that default in clones, so where the draft draws a link in the note the setting takes the link's own height: the minimum
// height it states (`resolved[w]['min-height']`), else its smallest drawn box height across the widths it shows at (the one-line
// height: a link wrapped on two lines at a phone width is taller only for the wrap). One value, the desktop tier, which the narrower
// devices inherit. No link, no width it shows at, or a block without the setting writes nothing.
// The link's colour is `commerceNoteLinkColour` (the draft link's resolved `color` at the widest width it shows at), written as the
// palette slug the client's snapshot holds that colour as (lib/normalise.mjs::snapColour) and as a hex literal only where the palette
// holds no such colour or no snapshot is given. A link with no colour, or a block without the setting, writes none.
export const LINK_MIN_HEIGHT = 'commerceNoteLinkMinHeight';
export const LINK_COLOUR = 'commerceNoteLinkColour';
const PX = /^(\d+(?:\.\d+)?)px$/;

export function noteLinkAttrs( { rows, link, snapshot = null } ) {
	const out = { attrs: {}, notes: [] };
	if ( link && ( rows || [] ).some( ( r ) => LINK_COLOUR === r.attr_name ) ) {
		const at = WIDTHS.find( ( w ) => link.visible?.[ w ] && parseColour( link.resolved?.[ w ]?.color )?.a > 0 );
		const colour = at ? snapColour( link.resolved[ at ].color, snapshot?.palette ? snapshot : { palette: [] } ) : null;
		colour && ( out.attrs[ LINK_COLOUR ] = colour.value );
	}
	if ( ! link || ! ( rows || [] ).some( ( r ) => LINK_MIN_HEIGHT === r.attr_name ) ) {
		return out;
	}
	const shown = WIDTHS.filter( ( w ) => link.visible?.[ w ] );
	const stated = shown.map( ( w ) => PX.exec( String( link.resolved?.[ w ]?.[ 'min-height' ] ?? '' ).trim() ) ).filter( Boolean ).map( ( m ) => Number( m[ 1 ] ) ).filter( ( n ) => n > 0 );
	const drawn = shown.map( ( w ) => Number( link.box?.[ w ]?.h ) ).filter( ( n ) => n > 0 );
	const height = ( stated.length ? stated : drawn ).reduce( ( least, n ) => Math.min( least, n ), Infinity );
	Number.isFinite( height ) && ( out.attrs[ LINK_MIN_HEIGHT ] = { desktop: `${ Math.round( height * 10 ) / 10 }px` } );
	return out;
}
