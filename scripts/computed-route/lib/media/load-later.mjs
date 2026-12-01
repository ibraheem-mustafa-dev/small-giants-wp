// An image the draft draws below the first screen loads later (Bean, 2026-12-01). The framework loads an image eagerly
// when it sits in a page's first screen; a page whose screen was never measured (a template such as the Shop) counts its
// first two sections as that screen (includes/motion/class-sgs-motion-fold.php::FOLD_SECTIONS), so an image deep inside
// the second section (a promo after a product grid) loaded at once. The image's own Load priority setting ("later") says
// otherwise for that image alone; the shared rule, and the motion that reads it, stay as they are.
//
// The image is "below the first screen" when its top, read from the draft at each width it is drawn at, starts at least
// `SCREENS_DOWN` screen heights down: the draft read's viewport (lib/fill-read.mjs::openPage: 812 px tall at a phone width,
// 900 px otherwise). A taller window than the read's, or a live header shorter than the draft's, shows a picture just below
// the read's screen at once, and a browser fetches a lazy image near the screen early anyway, so only a picture two screens
// down is surely off it. Every width it is drawn at must agree, and at least one must be read. A Load priority the block already holds
// (chosen by hand, or "first") is kept. The position belongs to the node's one picture, so the rule writes only where the
// block has exactly one content slot with a Load priority setting.

// The draft read's screen height at a width (lib/fill-read.mjs::openPage).
export const FIRST_SCREEN = ( width ) => ( Number( width ) < 500 ? 812 : 900 );

// How many draft screens down a picture's top must start.
export const SCREENS_DOWN = 2;

// slots: the block's media slots (lib/media/slots.mjs::blockMediaSlots, each with `loading`: its Load priority setting or
// null). attributes: what the node holds. rects: { width: { y, h } } the picture's page position per read width (absent
// where the draft does not draw it). Returns { writes, notes, unmapped }.
export function loadLaterWrites( { slots, attributes = {}, rects = {} } ) {
	const out = { writes: [], notes: [], unmapped: [] };
	const own = ( slots || [] ).filter( ( s ) => 'content' === s.context && s.loading );
	if ( 1 !== own.length ) {
		return out;
	}
	const attr = own[ 0 ].loading;
	const held = attributes[ attr ];
	if ( undefined !== held && null !== held && '' !== held && 'auto' !== held ) {
		return out;
	}
	const widths = Object.keys( rects ).filter( ( w ) => Number.isFinite( rects[ w ]?.y ) ).map( Number ).sort( ( a, b ) => a - b );
	if ( ! widths.length || ! widths.every( ( w ) => rects[ w ].y >= SCREENS_DOWN * FIRST_SCREEN( w ) ) ) {
		return out;
	}
	out.writes.push( { attr, value: 'later', merge: 'replace' } );
	out.notes.push( `load-later: the draft draws the picture below the first screen at ${ widths.join( ', ' ) } (top ${ widths.map( ( w ) => `${ Math.round( rects[ w ].y ) }px` ).join( ' / ' ) }), at least ${ SCREENS_DOWN } screens down, so ${ attr } is "later"` );
	return out;
}
