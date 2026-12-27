/**
 * The editor canvas copy of the card-part colours, scoped to one block instance
 * (includes/product-card-card-parts.php and the "needs a choice" button look).
 * The canvas draws these parts through the server render, so each rule repaints
 * that markup from the current attributes. An empty setting adds nothing.
 */
import {
	BORDER_SIDES,
	borderSidedBoxForTier,
	borderUniformForTier,
} from '../../utils/border-sides';
import { colourVar } from '../../utils/tokens';

/**
 * @param {Object} attributes Block attributes.
 * @param {string} root       The instance's own selector.
 * @param {string} tier       The device being previewed.
 * @return {string} CSS text.
 */
export function cardPartPreviewCss( attributes, root, tier = 'desktop' ) {
	const card = '.product-card--needs-choice';
	const view = `${ card } .product-card__view`;
	const add = `${ card } .product-card__add-to-cart`;
	const buttons = ( state ) => `${ view }${ state },${ root } ${ add }${ state }`;
	// A border colour is one colour, a box of sides or a value per device.
	const edge = ( part, stored ) => {
		const shared = borderUniformForTier( stored, tier );
		const sides = null === shared ? borderSidedBoxForTier( stored, tier ) : {};
		return null === shared
			? BORDER_SIDES.map( ( side ) => [ part, `border-${ side }-color`, sides[ side ] ] )
			: [ [ part, 'border-color', shared ] ];
	};
	// [ selector, CSS property, stored value ].
	const rules = [
		[ '.product-card__thumbs', 'background-color', attributes.thumbsBackgroundColour ],
		[ '.product-card__thumbs:hover', 'background-color', attributes.thumbsBackgroundColourHover ],
		[ '.product-card__thumbs', 'border-color', attributes.thumbsBorderColour ],
		[ '.product-card__thumbs:hover', 'border-color', attributes.thumbsBorderColourHover ],
		[ '.product-card__value-ladder', 'background-color', attributes.valueLadderBackgroundColour ],
		[ '.product-card__value-ladder:hover', 'background-color', attributes.valueLadderBackgroundColourHover ],
		[ '.product-card__value-ladder', 'border-color', attributes.valueLadderBorderColour ],
		[ '.product-card__value-ladder:hover', 'border-color', attributes.valueLadderBorderColourHover ],
		[ '.sgs-product-card__swatch-more', 'color', attributes.swatchMoreColour ],
		[ '.sgs-product-card__swatch-more:hover', 'color', attributes.swatchMoreColourHover ],
		[ '.sgs-product-card__rating-empty-text', 'color', attributes.ratingEmptyColour ],
		[ '.sgs-product-card__rating-empty-text:hover', 'color', attributes.ratingEmptyColourHover ],
		[ '.sgs-product-card__wishlist', 'background-color', attributes.wishlistBackgroundColour ],
		[ '.sgs-product-card__wishlist:hover', 'background-color', attributes.wishlistBackgroundColourHover ],
		[ '.sgs-product-card__wishlist[aria-pressed="true"]', 'background-color', attributes.wishlistBackgroundColourSaved ],
		[ '.sgs-product-card__wishlist', 'color', attributes.wishlistIconColour ],
		[ '.sgs-product-card__wishlist:hover', 'color', attributes.wishlistIconColourHover ],
		[ '.sgs-product-card__wishlist[aria-pressed="true"]', 'color', attributes.wishlistIconColourSaved ],
		[ buttons( '' ), 'background-color', attributes.ctaChoiceColourBackground ],
		[ buttons( ':hover' ), 'background-color', attributes.ctaChoiceColourBackgroundHover ],
		[ buttons( '' ), 'color', attributes.ctaChoiceColourText ],
		[ buttons( ':hover' ), 'color', attributes.ctaChoiceColourTextHover ],
		...edge( buttons( '' ), attributes.ctaChoiceColourBorder ),
		...edge( buttons( ':hover' ), attributes.ctaChoiceColourBorderHover ),
	];
	return rules
		.map( ( [ part, property, stored ] ) => {
			const colour = stored ? colourVar( stored ) : undefined;
			return colour && ! /[;{}<>]/.test( colour )
				? `${ root } ${ part }{${ property }:${ colour };}`
				: '';
		} )
		.join( '' );
}
