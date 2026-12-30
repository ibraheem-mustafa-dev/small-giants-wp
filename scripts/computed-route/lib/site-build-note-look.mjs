// The link look of a note the checkout plan places (lib/site-build-checkout-content.mjs): the settings the builder decides for the link
// inside it, which the draft's own link gives. The note's text look is Fill's, read from the draft line the node carries (`draftRef`).
import { WIDTHS } from './fill-part-look.mjs';
import { parseColour, snapColour } from './normalise.mjs';

// The height of the link of a placed note that is nothing but its link (`alone`). The block holds that link in a 44px tap box
// (commerceNoteLinkMinHeight unset keeps the stylesheet's 44px); a draft control's size overrules that default in clones, so the setting
// takes the link's own height. A link that follows words is drawn as words are, has no box and is given no height. The height is the minimum
// height it states (`resolved[w]['min-height']`), else its smallest drawn box height across the widths it shows at (the one-line
// height: a link wrapped on two lines at a phone width is taller only for the wrap). One value, the desktop tier, which the narrower
// devices inherit. No link, words beside it, no width it shows at, or a block without the setting writes nothing.
// The link's colour is `commerceNoteLinkColour` (the draft link's resolved `color` at the widest width it shows at), written as the
// palette slug the client's snapshot holds that colour as (lib/normalise.mjs::snapColour) and as a hex literal only where the palette
// holds no such colour or no snapshot is given. A link with no colour, or a block without the setting, writes none.
// The link's weight is `commerceNoteLinkFontWeight`, written only where the draft draws the link in another weight than the line it
// sits in (`note`, the draft line's own reading): a link of the line's weight takes it from the note's text look.
export const LINK_WEIGHT = 'commerceNoteLinkFontWeight';
export const LINK_MIN_HEIGHT = 'commerceNoteLinkMinHeight';
export const LINK_COLOUR = 'commerceNoteLinkColour';
const PX = /^(\d+(?:\.\d+)?)px$/;

// A note that is nothing but its link (`alone`) is one element in the draft, whose padding makes the link's press height. The link's height
// holds the top and bottom padding, so the note's own padding setting takes the sides only; Fill reads the whole padding from the same
// element and would add it a second time. A note with words of its own beside the link keeps what Fill reads.
export const NOTE_PADDING = 'padding';
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };

function notePadding( link ) {
	const out = {};
	let above = null;
	for ( const w of WIDTHS.filter( ( x ) => link.visible?.[ x ] && link.resolved?.[ x ] ) ) {
		const pad = Object.fromEntries( SIDES.map( ( s ) => [ s, parseFloat( link.resolved[ w ][ `padding-${ s }` ] ) || 0 ] ) );
		if ( pad.top + pad.bottom + pad.left + pad.right > 0 || above ) {
			const box = { top: '0px', right: `${ pad.right }px`, bottom: '0px', left: `${ pad.left }px` };
			JSON.stringify( box ) !== above && ( out[ TIER[ w ] ] = box );
			above = JSON.stringify( box );
		}
	}
	return Object.keys( out ).length ? out : null;
}

export function noteLinkAttrs( { rows, link, note = null, snapshot = null, alone = false } ) {
	const out = { attrs: {}, notes: [] };
	const padding = alone && link && ( rows || [] ).some( ( r ) => NOTE_PADDING === r.attr_name ) ? notePadding( link ) : null;
	padding && ( out.attrs[ NOTE_PADDING ] = padding );
	if ( link && ( rows || [] ).some( ( r ) => LINK_COLOUR === r.attr_name ) ) {
		const at = WIDTHS.find( ( w ) => link.visible?.[ w ] && parseColour( link.resolved?.[ w ]?.color )?.a > 0 );
		const colour = at ? snapColour( link.resolved[ at ].color, snapshot?.palette ? snapshot : { palette: [] } ) : null;
		colour && ( out.attrs[ LINK_COLOUR ] = colour.value );
	}
	if ( link && note && ( rows || [] ).some( ( r ) => LINK_WEIGHT === r.attr_name ) ) {
		const weight = ( e, w ) => String( e.resolved?.[ w ]?.[ 'font-weight' ] ?? '' );
		const at = WIDTHS.find( ( w ) => link.visible?.[ w ] && weight( link, w ) && weight( note, w ) && weight( link, w ) !== weight( note, w ) );
		at && ( out.attrs[ LINK_WEIGHT ] = weight( link, at ) );
	}
	if ( ! alone || ! link || ! ( rows || [] ).some( ( r ) => LINK_MIN_HEIGHT === r.attr_name ) ) {
		return out;
	}
	const shown = WIDTHS.filter( ( w ) => link.visible?.[ w ] );
	const stated = shown.map( ( w ) => PX.exec( String( link.resolved?.[ w ]?.[ 'min-height' ] ?? '' ).trim() ) ).filter( Boolean ).map( ( m ) => Number( m[ 1 ] ) ).filter( ( n ) => n > 0 );
	const drawn = shown.map( ( w ) => Number( link.box?.[ w ]?.h ) ).filter( ( n ) => n > 0 );
	const height = ( stated.length ? stated : drawn ).reduce( ( least, n ) => Math.min( least, n ), Infinity );
	Number.isFinite( height ) && ( out.attrs[ LINK_MIN_HEIGHT ] = { desktop: `${ Math.round( height * 10 ) / 10 }px` } );
	return out;
}
