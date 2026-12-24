// A modal frame's look as the frame block's own settings (Spec 48 FR-48-95; rules.surfaceOpener.frame.look): the draft's backdrop,
// panel and close control, read from what they declare in the fact record (lib/skeleton-openers.mjs::frameParts, frameLook). The
// values are the frame node's `decided` settings, which Fill writes as they stand (lib/fill-resolve.mjs), so the frame itself is
// never measured: the open overlay's placement (fixed, inset, z-index) cannot reach the closed wrapper.
//
// - The backdrop is the frame's scrim (colour, strength, blur, fade), by the writer the drawers' scrim uses (lib/fill-scrim.mjs).
//   A full-screen frame covers its scrim, so an opaque backdrop is the dialog's background unless the panel paints its own.
// - The panel is the dialog: background, border (each side's width; a side with no line is 0), width (`max-width` where the panel
//   fills what it may, else its own `width`), height limit (its `max-height`) and one drop shadow, its shape and its colour. A
//   percentage limit is a share of the overlay less the padding the overlay keeps above and below, at each width.
// - The close control is the close button: its colours; a typed glyph on no fill is the block's bare glyph, and any other close
//   on no fill has no disc. A background the draft's code fills is not read.
// - The panel's own padding is the dialog's padding setting (the inner wrapper's): a panel that declares none, its header and body
//   carrying their own, is 0 on every side, so the block's stylesheet padding is not added around them (R115, EC-146).
import { colourHex } from './tokens.mjs';
import { scrimWrites } from './fill-scrim.mjs';
import { shadowParts } from './motion-shadow.mjs';
import { tiered } from './layer-box.mjs';
import { copyValue } from './read-logic.mjs';
import { TIER_WIDTHS } from './fill-prop.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const LENGTH = /^(?:\d*\.)?\d+(?:px|rem|em|vw)$/;
const HEIGHT = /^(?:\d*\.)?\d+(?:px|rem|em|vw|vh|dvh|svh|lvh)$/;
const SHARE = /^((?:\d*\.)?\d+)%$/;
const OUT_OF_FLOW = /^(?:absolute|fixed)$/;
const px = ( n ) => ( 0 === n ? '0' : `${ n }px` );

// A panel's padding as { top, right, bottom, left } from its declared styles (the shorthand, then each side's own longhand), every side
// 0 when it declares none, or null where a side is not a plain length (a calc, a variable), which is left unread.
function paddingBox( dialog ) {
	const parts = String( dialog.padding ?? '' ).trim().split( /\s+/ ).filter( Boolean );
	const [ t = '0', r = t, b = t, l = r ] = parts.length > 4 ? [] : parts;
	const box = Object.fromEntries( SIDES.map( ( side, i ) => [ side, dialog[ `padding-${ side }` ] ?? [ t, r, b, l ][ i ] ] ) );
	const lengths = SIDES.map( ( side ) => ( /^0(?:px|rem|em)?$/.test( box[ side ] ) ? '0' : LENGTH.test( box[ side ] ) ? box[ side ] : null ) );
	return parts.length > 4 || lengths.includes( null ) ? null : Object.fromEntries( SIDES.map( ( side, i ) => [ side, lengths[ i ] ] ) );
}

// The { top, bottom } an overlay fixed over the whole screen keeps around its panel at one width: its declared padding, or the
// answer the draft's code gives there for a bound one. null where the overlay is not so fixed or its padding cannot be read.
function overlayGaps( overlay, width ) {
	const style = overlay?.template?.style || {};
	const css = Object.fromEntries( style.static || [] );
	if ( 'fixed' !== css.position || ! [ 'top', 'bottom' ].every( ( s ) => /^0(?:px)?$/.test( css[ s ] ?? '' ) ) ) {
		return null;
	}
	const holes = ( style.holes || [] ).filter( ( h ) => /^style:padding/.test( h ) );
	for ( const hole of holes ) {
		const answer = copyValue( overlay.logic, hole, width, 0 );
		const prop = hole.slice( 'style:'.length ).split( '#' )[ 0 ];
		if ( 'string' !== typeof answer?.v ) {
			return null;
		}
		css[ prop ] = answer.v;
	}
	return paddingBox( css );
}

// The dialog's height limit per tier, or null. A length is the draft's own; a percentage is a share of the screen less the
// overlay's padding (of the whole padded box where the panel itself is positioned).
function heightLimit( dialog, overlay ) {
	const declared = String( dialog[ 'max-height' ] ?? '' ).trim();
	const share = SHARE.exec( declared )?.[ 1 ];
	if ( undefined === share ) {
		return HEIGHT.test( declared ) ? { desktop: declared } : null;
	}
	const at = ( width ) => {
		const gaps = overlayGaps( overlay, width );
		if ( ! gaps ) {
			return undefined;
		}
		const taken = OUT_OF_FLOW.test( dialog.position ?? '' ) ? [] : [ gaps.top, gaps.bottom ].filter( ( g ) => '0' !== g );
		if ( ! taken.length ) {
			return `${ share }dvh`;
		}
		const less = taken.every( ( g ) => g.endsWith( 'px' ) ) ? `${ taken.reduce( ( sum, g ) => sum + parseFloat( g ), 0 ) }px` : taken.join( ' - ' );
		return `calc((100dvh - ${ less }) * ${ Number( ( share / 100 ).toFixed( 4 ) ) })`;
	};
	const out = tiered( Object.fromEntries( TIER_WIDTHS.map( ( width ) => [ width, at( width ) ] ) ) );
	return out.desktop ? out : null;
}

// o: { S (rules.surfaceOpener), parts (frameParts), look (frameLook), factRecord, full (the frame is full screen), has( block,
// attr ), defaultOf( block, attr ) (the setting's default, parsed) }. Returns the settings ({ attr: value }).
export function frameDecided( { S, parts, look, factRecord, full = false, has = () => true, defaultOf = () => undefined } ) {
	const F = S.frame;
	const L = F.look || {};
	const tpl = ( k ) => ( k ? factRecord?.elements?.[ k ]?.template : null );
	const css = ( k ) => Object.fromEntries( tpl( k )?.style?.static || [] );
	const out = {};
	const put = ( attr, value ) => attr && has( F.block, attr ) && null != value && JSON.stringify( value ) !== JSON.stringify( defaultOf( F.block, attr ) ) && ( out[ attr ] = value );
	const colour = ( v ) => colourHex( v )?.toLowerCase() ?? v;
	const of = ( part ) => look.filter( ( l ) => l.part === part );

	const scrim = of( F.parts.backdrop ).find( ( l ) => l.attr === F.scrim );
	if ( parts.backdrop && ! full ) {
		const one = { elements: factRecord.elements, surfaces: { frame: { parts: [ { kind: 'backdrop', roots: [ parts.backdrop ] } ] } } };
		const node = { name: F.block, attributes: {} };
		scrimWrites( { nodes: [ { index: 0, name: F.block } ], flat: [ node ], refOf: () => F.anchor, facts: one, scrimBlocks: new Set( [ F.block ] ), defaultOf, declares: has } );
		Object.assign( out, node.attributes );
	}

	const dialog = css( parts.panel );
	const sides = SIDES.map( ( s ) => ( LENGTH.test( dialog[ `border-${ s }-width` ] ?? '' ) && parseFloat( dialog[ `border-${ s }-width` ] ) > 0 && ! /^(?:none|hidden|initial)$/.test( dialog[ `border-${ s }-style` ] ?? 'none' ) ? dialog[ `border-${ s }-width` ] : '0' ) );
	const lined = SIDES.find( ( s, i ) => '0' !== sides[ i ] );
	// The height limit is worked out below, never taken from the declared value as it stands.
	for ( const l of of( F.parts.dialog ).filter( ( x ) => x.attr !== L.height ) ) {
		const border = /^border-(width|style|color)$/.exec( l.property )?.[ 1 ]; // painted-props-exempt: a framework-database row
		if ( ! border ) {
			put( l.attr, colour( l.value ) );
		} else if ( lined ) {
			put( l.attr, 'width' === border ? Object.fromEntries( SIDES.map( ( s, i ) => [ s, sides[ i ] ] ) ) : 'style' === border ? dialog[ `border-${ lined }-style` ] : colour( dialog[ `border-${ lined }-color` ] ) );
		}
	}
	full && scrim && ! of( F.parts.dialog ).some( ( l ) => l.attr === L.background ) && put( L.background, colour( scrim.value ) );
	const width = [ dialog[ 'max-width' ], dialog.width ].find( ( v ) => LENGTH.test( v ?? '' ) );
	! full && width && put( L.width, { desktop: width } );
	! full && put( L.height, heightLimit( dialog, factRecord?.elements?.[ parts.root ] ) );
	const padded = ( tpl( parts.panel )?.style?.holes || [] ).some( ( h ) => /^style:padding/.test( h ) );
	const padding = full || padded || ! L.padding ? null : paddingBox( dialog );
	padding && put( L.padding, { desktop: padding } );
	const shadow = full ? null : shadowParts( dialog[ 'box-shadow' ] );
	if ( shadow && ! shadow.inset && shadow.colour ) {
		put( L.shadow, [ shadow.x, shadow.y, shadow.blur, ...( shadow.spread ? [ shadow.spread ] : [] ) ].map( px ).join( ' ' ) );
		put( L.shadowColour, shadow.colour );
	}

	of( F.parts.close ).forEach( ( l ) => put( l.attr, colour( l.value ) ) );
	const close = tpl( parts.close );
	const filled = ( close?.style?.holes || [] ).some( ( h ) => /^style:background/.test( h ) ) || of( F.parts.close ).some( ( l ) => l.attr === L.disc );
	if ( close && ! filled ) {
		const words = String( close.words ?? '' ).trim();
		Object.entries( words && ! /[\p{L}\p{N}]/u.test( words ) ? L.glyph || {} : { [ L.disc ]: 'transparent' } ).forEach( ( [ attr, value ] ) => put( attr, value ) );
	}
	return out;
}
