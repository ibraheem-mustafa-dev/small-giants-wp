/**
 * sgs/buybox: the editor canvas's preview of the photo sticker and the add-to-cart shadow.
 *
 * Twins gallery-sticker.php and render.php's add-to-cart shadow rules: the same settings print
 * the same declarations, scoped to the editor instance.
 *
 * @package
 */

import { resolveColourToken } from '../../components';
import { typographyPreviewCss } from '../../utils';
import { composeShadow } from '../../utils/shadow-layers';
import { borderRadiusDecls } from './border-mock';

const CORNERS = [ 'top-left', 'top-right', 'bottom-left', 'bottom-right' ];
const SAFE_LENGTH = /^[\w.%() ,-]+$/;
const UNSAFE = /[;{}<>]/;

/**
 * The corner of a photo label, defaulting to bottom right.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     Settings prefix: gallerySticker or galleryTag.
 * @return {string} One of the four corners.
 */
export function stickerCorner( attributes, prefix = 'gallerySticker' ) {
	return CORNERS.includes( attributes[ `${ prefix }Position` ] )
		? attributes[ `${ prefix }Position` ]
		: 'bottom-right';
}

/**
 * The two labels over the photo, in print order: the one definition's two prefixes.
 */
export const PHOTO_LABEL_PREFIXES = [ 'gallerySticker', 'galleryTag' ];

/**
 * The class list of one label over the photo (the markup gallery-sticker.php prints), or '' when the label is off.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     Settings prefix: gallerySticker or galleryTag.
 * @return {string} The class list.
 */
export function photoLabelClass( attributes, prefix ) {
	if ( ! attributes[ `${ prefix }Text` ] ) {
		return '';
	}
	const base = photoLabelBase( prefix );
	return `${ base } ${ base }--${ stickerCorner( attributes, prefix ) }`;
}

/**
 * The class of one label over the photo.
 *
 * @param {string} prefix Settings prefix: gallerySticker or galleryTag.
 * @return {string} Class name.
 */
function photoLabelBase( prefix ) {
	return 'galleryTag' === prefix
		? 'sgs-buybox__gallery-tag'
		: 'sgs-buybox__gallery-sticker';
}

const length = ( value ) =>
	SAFE_LENGTH.test( String( value || '' ) ) ? String( value ) : '';

/**
 * Preview CSS for the sticker and the add-to-cart shadow.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} root       Scoped root selector of the editor instance.
 * @param {Array}  palette    Theme colour palette.
 * @param {string} tier       Previewed tier.
 * @return {string} CSS text.
 */
export function galleryStickerPreviewCss( attributes, root, palette, tier ) {
	const colourOf = ( value ) => {
		const resolved = value
			? resolveColourToken( value, palette ) || value
			: '';
		return resolved && ! UNSAFE.test( resolved ) ? resolved : '';
	};
	let css = '';
	const cartShadow = attributes.addToCartShadow
		? composeShadow(
				attributes.addToCartShadow,
				attributes.addToCartShadowColour
		  )
		: '';
	if ( cartShadow && ! UNSAFE.test( cartShadow ) ) {
		css += `${ root } .buybox__add-to-cart{box-shadow:${ cartShadow };}`;
	}
	// Each label's typography is called with its prefix as a literal, so the editor's wiring gate can read which
	// settings the canvas shows (a prefix held in a variable reaches the helpers but not the gate).
	if ( attributes.galleryStickerText ) {
		css += photoLabelPreviewCss(
			attributes,
			'gallerySticker',
			root,
			palette,
			tier
		);
		css += typographyPreviewCss(
			attributes,
			'gallerySticker',
			photoLabelSelector( root, 'gallerySticker' ),
			tier
		);
	}
	if ( attributes.galleryTagText ) {
		css += photoLabelPreviewCss(
			attributes,
			'galleryTag',
			root,
			palette,
			tier
		);
		css += typographyPreviewCss(
			attributes,
			'galleryTag',
			photoLabelSelector( root, 'galleryTag' ),
			tier
		);
	}
	return css;
}

/**
 * The scoped selector of one label over the photo.
 *
 * @param {string} root   Scoped root selector of the editor instance.
 * @param {string} prefix Settings prefix: gallerySticker or galleryTag.
 * @return {string} Selector.
 */
function photoLabelSelector( root, prefix ) {
	return `${ root } .${ photoLabelBase( prefix ) }`;
}

/**
 * Preview CSS for one label over the photo (everything but its typography): the sticker or the tag.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} prefix     Settings prefix: gallerySticker or galleryTag.
 * @param {string} root       Scoped root selector of the editor instance.
 * @param {Array}  palette    Theme colour palette.
 * @param {string} tier       Previewed tier.
 * @return {string} CSS text.
 */
export function photoLabelPreviewCss( attributes, prefix, root, palette, tier ) {
	const colourOf = ( value ) => {
		const resolved = value
			? resolveColourToken( value, palette ) || value
			: '';
		return resolved && ! UNSAFE.test( resolved ) ? resolved : '';
	};
	let css = '';
	const sel = photoLabelSelector( root, prefix );
	const decls = [];
	const fill = colourOf( attributes[ `${ prefix }BackgroundColour` ] );
	if ( fill ) {
		decls.push( `background:${ fill }` );
	}
	const ink = colourOf( attributes[ `${ prefix }TextColour` ] );
	if ( ink ) {
		decls.push( `color:${ ink }` );
	}
	const shape = attributes[ `${ prefix }Shape` ] || 'rounded';
	if ( 'pill' === shape ) {
		decls.push( 'border-radius:999px' );
	} else if ( 'tag' === shape ) {
		decls.push( 'clip-path:polygon(0 0,100% 0,88% 50%,100% 100%,0 100%)' );
	} else {
		decls.push(
			...borderRadiusDecls( attributes[ `${ prefix }Radius` ], tier )
		);
	}
	const rotation = Number( attributes[ `${ prefix }Rotation` ] ) || 0;
	if ( 0 !== rotation ) {
		decls.push(
			`transform:rotate(${ Math.max(
				-180,
				Math.min( 180, rotation )
			) }deg)`
		);
	}
	const corner = stickerCorner( attributes, prefix );
	if ( length( attributes[ `${ prefix }OffsetY` ] ) ) {
		decls.push(
			`${ corner.startsWith( 'top' ) ? 'top' : 'bottom' }:${ length(
				attributes[ `${ prefix }OffsetY` ]
			) }`
		);
	}
	if ( length( attributes[ `${ prefix }OffsetX` ] ) ) {
		decls.push(
			`${ corner.endsWith( 'left' ) ? 'left' : 'right' }:${ length(
				attributes[ `${ prefix }OffsetX` ]
			) }`
		);
	}
	const width = attributes[ `${ prefix }BorderWidth` ] || {};
	const box = width.desktop || width;
	const sides = [ 'top', 'right', 'bottom', 'left' ].map( ( side ) =>
		length( box[ side ] )
	);
	if ( sides.some( Boolean ) ) {
		decls.push(
			`border-style:${
				attributes[ `${ prefix }BorderStyle` ] || 'solid'
			}`,
			`border-width:${ sides.map( ( side ) => side || '0' ).join( ' ' ) }`
		);
		const borderColour = colourOf(
			attributes[ `${ prefix }BorderColour` ]
		);
		if ( borderColour ) {
			decls.push( `border-color:${ borderColour }` );
		}
	}
	const padding = attributes[ `${ prefix }Padding` ] || {};
	[ 'top', 'right', 'bottom', 'left' ].forEach( ( side ) => {
		if ( length( padding[ side ] ) ) {
			decls.push( `padding-${ side }:${ length( padding[ side ] ) }` );
		}
	} );
	if ( decls.length ) {
		css += `${ sel }{${ decls.join( ';' ) };}`;
	}
	return css;
}
