// A modal frame's look as the frame block's own settings (Spec 48 FR-48-95; rules.surfaceOpener.frame.look): the draft's backdrop,
// panel and close control, read from what they declare in the fact record (lib/skeleton-openers.mjs::frameParts, frameLook). The
// values are the frame node's `decided` settings, which Fill writes as they stand (lib/fill-resolve.mjs), so the frame itself is
// never measured: the open overlay's placement (fixed, inset, z-index) cannot reach the closed wrapper.
//
// - The backdrop is the frame's scrim (colour, strength, blur, fade), by the writer the drawers' scrim uses (lib/fill-scrim.mjs).
//   A full-screen frame covers its scrim, so an opaque backdrop is the dialog's background unless the panel paints its own.
// - The panel is the dialog: background, border (each side's width; a side with no line is 0), width (`max-width` where the panel
//   fills what it may, else its own `width`) and one drop shadow, its shape and its colour.
// - The close control is the close button: its colours; a typed glyph on no fill is the block's bare glyph, and any other close
//   on no fill has no disc. A background the draft's code fills is not read.
// - The panel's own padding is the dialog's padding setting (the inner wrapper's): a panel that declares none, its header and body
//   carrying their own, is 0 on every side, so the block's stylesheet padding is not added around them (R115, EC-146).
import { colourHex } from './tokens.mjs';
import { scrimWrites } from './fill-scrim.mjs';
import { shadowParts } from './motion-shadow.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const LENGTH = /^(?:\d*\.)?\d+(?:px|rem|em|vw)$/;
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
	for ( const l of of( F.parts.dialog ) ) {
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
