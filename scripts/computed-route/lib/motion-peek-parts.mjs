// The pieces of a pointer-tracked image reveal (lib/motion-behaviours.mjs::peekOf) that sit as elements in the draft's template
// under the card the reveal's handler names: the layer (an absolutely placed element whose clip-path or mask is a circle), the
// ring (an absolutely placed square with a visible border beside it) and the image the layer holds. The SGS cursor-field effect
// draws the first two itself, so they are values of the effect (the ring's size, width, colour, shadow and lag) and never
// blocks of the page; the image is the effect's Image setting.
import { colourOf } from './motion-effect-element.mjs';

const decl = ( e, name ) => ( e?.style?.static || [] ).find( ( [ n ] ) => n === name )?.[ 1 ];
const px = ( v ) => {
	const m = /^(-?\d*\.?\d+)px$/.exec( String( v ?? '' ).trim() );
	return m ? Number( m[ 1 ] ) : null;
};
const listOf = ( v ) => String( v ?? '' ).split( ',' ).map( ( s ) => s.trim() ).filter( Boolean );

// The milliseconds of one time value (`0.4s`, `400ms`), or null.
function msOf( v ) {
	const m = /^(\d*\.?\d+)(m?s)$/.exec( String( v ?? '' ).trim() );
	return m ? Math.round( Number( m[ 1 ] ) * ( 's' === m[ 2 ] ? 1000 : 1 ) ) : null;
}

// How long the element takes to move to a new left or top: the duration its transition list pairs with that property.
function moveDuration( e ) {
	const props = listOf( decl( e, 'transition-property' ) );
	const times = listOf( decl( e, 'transition-duration' ) );
	const at = props.findIndex( ( p ) => 'left' === p || 'top' === p || 'all' === p );
	return at < 0 || ! times.length ? null : msOf( times[ at % times.length ] );
}

const isCircleClip = ( e ) => /^(?:circle|ellipse)\(/i.test( String( decl( e, 'clip-path' ) ?? '' ).trim() ) || /radial-gradient\(/i.test( String( decl( e, 'mask-image' ) ?? decl( e, 'mask' ) ?? '' ) );
const isAbsolute = ( e ) => 'absolute' === String( decl( e, 'position' ) ?? '' ).trim();

// A square element with a visible border (the ring that follows the pointer): its geometry as the cursor field's ring values.
function ringOf( e ) {
	const size = px( decl( e, 'width' ) );
	const width = px( decl( e, 'border-top-width' ) );
	if ( ! isAbsolute( e ) || ! size || size !== px( decl( e, 'height' ) ) || ! width || 'none' === decl( e, 'border-top-style' ) ) {
		return null;
	}
	const colour = colourOf( decl( e, 'border-top-color' ) );
	const shadow = String( decl( e, 'box-shadow' ) ?? 'none' ).trim();
	const lag = moveDuration( e );
	return Object.fromEntries( Object.entries( { ring: true, ringSize: size, ringWidth: width, ringColour: colour?.hex ?? null, ringShadow: 'none' === shadow || '' === shadow ? null : true, ringLag: lag } ).filter( ( [ , v ] ) => null !== v ) );
}

// The colour the layer is painted with under its image (the effect's Layer colour): its opaque background colour as a hex, else
// nothing (a transparent or translucent background is no colour the reveal can print).
function layerColourOf( e ) {
	const c = colourOf( decl( e, 'background-color' ) );
	return c && 1 === c.alpha ? c.hex : null;
}

// The reveal's pieces under the template element `host`: { layer, ring, ringValues, layerValues, image } with template keys (ring and
// image null when the draft draws none), or null when the host holds no layer. template: lib/motion-behaviour-settings.mjs::templateOf.
export function peekParts( { host, template } ) {
	const elements = template?.elements || {};
	const under = Object.entries( elements ).filter( ( [ key, e ] ) => key !== host && ( e.parentChain || [] ).includes( host ) );
	const layerAt = under.find( ( [ , e ] ) => isAbsolute( e ) && isCircleClip( e ) );
	if ( ! layerAt ) {
		return null;
	}
	const [ layer, layerEl ] = layerAt;
	const ringAt = under.find( ( [ key, e ] ) => key !== layer && e.parent === layerEl.parent && ringOf( e ) );
	const imageAt = Object.entries( elements ).find( ( [ , e ] ) => ( e.parentChain || [] ).includes( layer ) && [ 'image-slot', 'img' ].includes( e.tag ) );
	return {
		layer,
		ring: ringAt ? ringAt[ 0 ] : null,
		ringValues: ringAt ? ringOf( ringAt[ 1 ] ) : null,
		layerValues: layerColourOf( layerEl ) ? { layerColour: layerColourOf( layerEl ) } : null,
		image: imageAt ? { key: imageAt[ 0 ], id: imageAt[ 1 ].attrs?.id ?? imageAt[ 1 ].attrs?.src ?? null } : null,
	};
}
