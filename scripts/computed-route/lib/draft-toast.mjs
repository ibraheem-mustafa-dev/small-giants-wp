// The draft's add-to-bag message, read into the two places a site holds it (Spec 48 FR-48-87, EC-027): its look is the theme snapshot's
// `settings.custom.toast.*` tokens (assets/toast/toast.css reads each as `--wp--custom--toast--<kebab-name>`), its words are the
// `addedToBag` key of the `sgs_cart_line_summary` option (includes/cart-line-summary/wording.php). Neither is a block setting, so
// neither belongs to part-look: the toast is one page-level element the whole site shares, shown only after an add-to-bag action.
//
//   readDraftToast   opens the draft at a width, performs the draft's own add-to-bag handler on its component instance (the handler name
//                    is the one `rules.choiceFlow.addToBag.handlers` of data/skeleton-decisions.json names), and reads the fixed
//                    status element that appears: its box, its words, its action link and its icon disc, as computed styles.
//   toastTokens      pure: the read as { tokens, words, notes, unmapped } (tokens in the snapshot's own shape, a colour snapped to the
//                    site's palette like Fill's scrollbar tokens, a length as written); an unset key keeps the framework's look.
//
// The caller (toast-read.mjs) writes `theme-snapshot.patch.json` (laid over the snapshot by the theme extractor's `--patch`) and
// `site-options.json` (promoted by `site-build.mjs --promote-options`), the same two files Fill writes for the other site-wide looks.
import fs from 'node:fs';
import { snapColour, toHex, parseColour } from './normalise.mjs';

const DECISIONS = new URL( '../data/skeleton-decisions.json', import.meta.url );

// The patterns that name a draft's add-to-bag handler, from the skeleton decisions (never typed here).
export function addHandlerPatterns( decisions = JSON.parse( fs.readFileSync( DECISIONS, 'utf8' ) ) ) {
	const found = [];
	const walk = ( o ) => {
		if ( o && 'object' === typeof o ) {
			if ( o.addToBag?.handlers?.patterns ) {
				found.push( ...o.addToBag.handlers.patterns );
			}
			Object.values( o ).forEach( walk );
		}
	};
	walk( decisions );
	return [ ...new Set( found ) ];
}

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

// read: { text, words, box, message, action, icon } where each element is a plain object of the computed properties asked for below
// (TOAST_PROPS); null where the draft draws no such part. snapshot: lib/normalise.mjs::loadSnapshot (or null: literals).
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
	if ( read.action ) {
		set( 'actionColour', colourToken( read.action.color, snapshot ) );
		const af = px( read.action[ 'font-size' ] );
		null !== af && set( 'actionFontSize', `${ af }px` );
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
export const TOAST_PROPS = [ 'background-color', 'color', 'font-size', 'font-weight', 'column-gap', 'box-shadow', 'width', 'height', 'text-decoration-line',
	...[ 'top', 'right', 'bottom', 'left' ].map( ( d ) => `padding-${ d }` ),
	'border-top-width', 'border-top-color', 'border-top-left-radius', 'border-bottom-width', 'border-bottom-style', 'border-bottom-color' ];

// Runs in the page: performs the add-to-bag handler named by `patterns` on the draft's component instance, then reads the toast.
// Returns { found, why } or { found: true, read }. The status element is the fixed, shown element with role="status" or aria-live that
// holds words and is not on screen before the action.
export async function readToastInPage( { patterns, props, lines = null } ) {
	const doc = document;
	const re = patterns.map( ( p ) => new RegExp( p ) );
	const instance = () => {
		const root = doc.getElementById( 'dc-root' );
		const key = root && Object.keys( root ).find( ( k ) => k.startsWith( '__reactContainer' ) );
		let found = null;
		const walk = ( f, d ) => {
			if ( ! f || found || d > 80 ) {
				return;
			}
			const logic = f.stateNode && f.stateNode.logic;
			if ( logic && logic.state && Object.getOwnPropertyNames( Object.getPrototypeOf( logic ) ).concat( Object.keys( logic ) ).some( ( n ) => re.some( ( r ) => r.test( n ) ) ) ) {
				found = logic;
				return;
			}
			walk( f.child, d + 1 );
			walk( f.sibling, d + 1 );
		};
		key && walk( root[ key ], 0 );
		return found;
	};
	const toastEls = () => [ ...doc.querySelectorAll( '[role="status"], [aria-live]' ) ].filter( ( e ) => e.getClientRects().length && 'fixed' === getComputedStyle( e ).position && e.textContent.trim() );
	const logic = instance();
	if ( ! logic ) {
		return { found: false, why: 'no component instance carries an add-to-bag handler' };
	}
	const before = new Set( toastEls() );
	const names = Object.getOwnPropertyNames( Object.getPrototypeOf( logic ) ).concat( Object.keys( logic ) ).filter( ( n ) => 'function' === typeof logic[ n ] && re.some( ( r ) => r.test( n ) ) );
	let called = null;
	for ( const name of names ) {
		for ( const args of [ [ { id: 1 }, null ], [ { id: 0 }, null ], [ { id: 1 } ] ] ) {
			try {
				logic[ name ]( ...args );
				called = name;
			} catch ( e ) {
				continue;
			}
			// A deliberate dwell: a toast the draft's method raises shows within this time or the method raised none, so the absence of a toast is the answer and no condition could end the wait earlier.
			await new Promise( ( r ) => setTimeout( r, 700 ) );
			if ( toastEls().some( ( e ) => ! before.has( e ) ) ) {
				break;
			}
		}
		if ( toastEls().some( ( e ) => ! before.has( e ) ) ) {
			break;
		}
	}
	const el = toastEls().find( ( e ) => ! before.has( e ) );
	if ( ! el ) {
		return { found: false, why: `calling ${ names.join( ', ' ) || 'no handler' } showed no fixed status element` };
	}
	// A line width that is a fraction of a px is read as the draft states it (lib/fill-declared.mjs::lineStylesInPage).
	// eslint-disable-next-line no-new-func
	const lineStyles = lines ? new Function( `return ( ${ lines.styles } )` )() : null;
	const style = ( e ) => {
		if ( ! e ) {
			return null;
		}
		const styles = Object.fromEntries( props.map( ( p ) => [ p, getComputedStyle( e ).getPropertyValue( p ) ] ) );
		return lineStyles ? lineStyles( e, styles, lines.line ) : styles;
	};
	const leaves = [ ...el.querySelectorAll( '*' ) ].filter( ( e ) => e.children.length === 0 && e.textContent.trim() );
	const action = el.querySelector( 'a, button' ) && [ ...el.querySelectorAll( 'a, button' ) ].find( ( e ) => e.textContent.trim().length > 1 );
	const message = leaves.find( ( e ) => e !== action && ! action?.contains( e ) && e.textContent.trim().length > 3 );
	// The icon disc: a leaf-level box before the message with a size of its own, a background and a rounded corner or a glyph.
	const icon = [ ...el.querySelectorAll( '*' ) ].find( ( e ) => e !== message && e !== action && ! e.contains( message ) && ! e.contains( action ) && ( e.querySelector( 'svg' ) || e.textContent.trim().length <= 2 ) && parseFloat( getComputedStyle( e ).width ) <= 48 );
	return { found: true, called, read: { text: el.textContent.replace( /\s+/g, ' ' ).trim(), words: message ? message.textContent : '', box: style( el ), message: style( message ), action: style( action ), icon: style( icon ), actionText: action ? action.textContent.trim() : '' } };
}
