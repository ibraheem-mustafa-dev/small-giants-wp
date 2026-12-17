// The link look of a note the checkout plan places (lib/site-build-checkout-content.mjs): the settings the builder decides for the link
// inside it, which the draft's own link gives. The note's text look is Fill's, read from the draft line the node carries (`draftRef`).
import { WIDTHS } from './fill-part-look.mjs';
import { parseColour, snapColour } from './normalise.mjs';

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
