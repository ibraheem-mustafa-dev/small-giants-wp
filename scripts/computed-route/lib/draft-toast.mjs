// The draft's add-to-bag message, read into the two places a site holds it (Spec 48 FR-48-87, EC-027): its look is the theme snapshot's
// `settings.custom.toast.*` tokens (assets/toast/toast.css reads each as `--wp--custom--toast--<kebab-name>`), its words are the
// `addedToBag` key of the `sgs_cart_line_summary` option (includes/cart-line-summary/wording.php). Neither is a block setting, so
// neither belongs to part-look: the toast is one page-level element the whole site shares, shown only after an add-to-bag action.
//
//   the read         lib/draft-add-press.mjs presses the draft's own add button and reads the floating message that appears: its box,
//                    its words, its action link and its icon disc, as computed styles (TOAST_PROPS).
//   toastTokens      pure: the read as { tokens, words, notes, unmapped } (tokens in the snapshot's own shape, a colour snapped to the
//                    site's palette like Fill's scrollbar tokens, a length as written); an unset key keeps the framework's look.
//
// The caller (toast-read.mjs) writes `theme-snapshot.patch.json` (laid over the snapshot by the theme extractor's `--patch`) and
// `site-options.json` (promoted by `site-build.mjs --promote-options`), the same two files Fill writes for the other site-wide looks.
import { snapColour, toHex, parseColour } from './normalise.mjs';

const px = ( v ) => {
	const m = /^(-?[\d.]+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const isNone = ( v ) => ! v || /^(none|initial|normal)$/i.test( String( v ).trim() );
// A colour as the token value: the palette's own slug as a var() where one is within the colour tolerance, else the literal as the
// browser reports it (hex when opaque).
function colourToken( value, snapshot ) {
	const c = parseColour( value );
	if ( ! c ) {
		return null;
	}
	if ( 0 === c.a ) {
		return 'transparent';
	}
	if ( 1 !== c.a ) {
		return String( value ).trim();
	}
	const s = snapshot ? snapColour( toHex( c ), snapshot ) : null;
	return s && 'slug' === s.form ? `var(--wp--preset--color--${ s.value })` : toHex( c );
}
const box4 = ( s, prefix ) => [ 'top', 'right', 'bottom', 'left' ].map( ( d ) => px( s?.[ `${ prefix }-${ d }` ] ) );
// A padding as the shorthand the token holds ("14px 22px"), shortest form.
function paddingText( [ t, r, b, l ] ) {
	if ( [ t, r, b, l ].some( ( n ) => null === n ) ) {
		return null;
	}
	const p = ( n ) => `${ n }px`;
	return t === b && r === l ? ( t === r ? p( t ) : `${ p( t ) } ${ p( r ) }` ) : `${ p( t ) } ${ p( r ) } ${ p( b ) } ${ p( l ) }`;
}

// read: { text, words, box, message, action, actionHover, icon, iconSize, place, duration } (lib/draft-add-press.mjs::readMessage)
// where each element is a plain object of the computed properties asked for below (TOAST_PROPS); null where the draft draws no
// such part. snapshot: lib/normalise.mjs::loadSnapshot (or null: literals).
export function toastTokens( { read, snapshot = null } ) {
	const out = { tokens: {}, words: null, notes: [], unmapped: [] };
	if ( ! read?.box ) {
		out.notes.push( 'the draft shows no add-to-bag message: no toast tokens and no words written' );
		return out;
	}
	const t = out.tokens;
	const set = ( key, value ) => {
		null !== value && undefined !== value && '' !== value && ( t[ key ] = value );
	};
	const b = read.box;
	set( 'background', colourToken( b[ 'background-color' ], snapshot ) );
	set( 'colour', colourToken( b.color, snapshot ) );
	set( 'padding', paddingText( box4( b, 'padding' ) ) );
	const radius = px( b[ 'border-top-left-radius' ] );
	null !== radius && set( 'radius', `${ radius }px` );
	set( 'shadow', isNone( b[ 'box-shadow' ] ) ? 'none' : String( b[ 'box-shadow' ] ).trim() );
	const gap = px( b[ 'column-gap' ] );
	null !== gap && set( 'gap', `${ gap }px` );
	// A border the draft does not draw is a 0 width (the framework's own is 1px of a tint).
	const bw = px( b[ 'border-top-width' ] ) ?? 0;
	set( 'borderWidth', `${ bw }px` );
	if ( bw > 0 ) {
		set( 'borderColour', colourToken( b[ 'border-top-color' ], snapshot ) );
	}
	const size = px( read.message?.[ 'font-size' ] ?? b[ 'font-size' ] );
	null !== size && set( 'fontSize', `${ size }px` );
	if ( read.icon ) {
		set( 'iconBackground', colourToken( read.icon[ 'background-color' ], snapshot ) );
		set( 'iconColour', colourToken( read.icon.color, snapshot ) );
		const ir = String( read.icon[ 'border-top-left-radius' ] ?? '' ).trim();
		'' !== ir && set( 'iconRadius', ir );
		const w = px( read.icon.width );
		w && set( 'iconBox', `${ w }px` );
	}
	const offset = px( read.place?.bottom );
	if ( read.place && ! read.place.lower ) {
		out.unmapped.push( { property: 'toast position', value: 'the upper half of the screen', reason: 'the toast sits at the foot of the screen; only its distance from there is a token' } );
	} else if ( null !== offset ) {
		set( 'offsetBottom', `${ offset }px` );
	}
	// A message with no motion of its own is timed by the draft's script, which this read does not see: the framework's time stays.
	const seconds = /^([\d.]+)s$/.exec( String( read.duration ?? '' ) );
	seconds && Number( seconds[ 1 ] ) > 0 && set( 'duration', read.duration );
	const glyph = px( read.iconSize );
	glyph && set( 'iconSize', `${ glyph }px` );
	if ( read.action ) {
		set( 'actionColour', colourToken( read.action.color, snapshot ) );
		const af = px( read.action[ 'font-size' ] );
		null !== af && set( 'actionFontSize', `${ af }px` );
		set( 'actionWeight', String( read.action[ 'font-weight' ] ?? '' ).trim() );
		// The drawn action's height is the note's: its link, and the close cross the framework adds beside it (the cross keeps a
		// 24px press box, assets/toast/toast.css).
		const ah = px( read.action.height );
		if ( ah > 0 ) {
			set( 'actionHeight', `${ ah }px` );
			set( 'closeSize', `${ ah }px` );
		}
		// The framework pads the action left and right only.
		const side = [ px( read.action[ 'padding-left' ] ), px( read.action[ 'padding-right' ] ) ];
		null !== side[ 0 ] && null !== side[ 1 ] && set( 'actionPadding', side[ 0 ] === side[ 1 ] ? `${ side[ 0 ] }px` : `${ side[ 0 ] }px ${ side[ 1 ] }px` );
		const over = read.actionHover;
		if ( over ) {
			set( 'actionHoverBackground', colourToken( over[ 'background-color' ], snapshot ) );
			// The rule under the hovered action: the draft's drawn border, else its own underline's thickness.
			const rule = px( over[ 'border-bottom-width' ] ) > 0 && ! isNone( over[ 'border-bottom-style' ] ) ? px( over[ 'border-bottom-width' ] ) : px( over[ 'text-decoration-thickness' ] );
			null !== rule && set( 'actionHoverUnderlineThickness', `${ rule }px` );
		}
		// The framework underlines the action with text-decoration in a colour of its own; a draft that rules it with a bottom
		// border (the rule's colour) gives that colour, and the rule's thickness has no token.
		const drawn = px( read.action[ 'border-bottom-width' ] ) > 0 && ! isNone( read.action[ 'border-bottom-style' ] );
		if ( drawn ) {
			set( 'actionUnderlineColour', colourToken( read.action[ 'border-bottom-color' ], snapshot ) );
			if ( 1 !== px( read.action[ 'border-bottom-width' ] ) ) {
				out.unmapped.push( { property: 'toast action underline thickness', value: read.action[ 'border-bottom-width' ], reason: 'the toast action link has no underline thickness token beyond its hover thickness' } );
			}
		} else if ( ! /underline/.test( read.action[ 'text-decoration-line' ] ?? '' ) ) {
			out.unmapped.push( { property: 'toast action text-decoration', value: read.action[ 'text-decoration-line' ] ?? 'none', reason: 'the draft draws the toast action with no underline or rule; the framework always underlines it (no token switches it off)' } );
		}
	}
	const message = String( read.words ?? '' ).replace( /\s+/g, ' ' ).trim();
	message && ( out.words = message );
	out.notes.push( `the draft's add-to-bag message "${ message }" gives ${ Object.keys( t ).length } toast tokens` );
	return out;
}

// The computed properties the read asks of each part.
export const TOAST_PROPS = [ 'background-color', 'color', 'font-size', 'font-weight', 'column-gap', 'box-shadow', 'width', 'height', 'text-decoration-line', 'text-decoration-thickness',
	...[ 'top', 'right', 'bottom', 'left' ].map( ( d ) => `padding-${ d }` ),
	'border-top-width', 'border-top-color', 'border-top-left-radius', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color' ];
