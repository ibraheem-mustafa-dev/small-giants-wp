/**
 * The sgs/timeline entry card and milestone picture in the editor canvas: the twin of the card
 * and media rules render.php prints (background gradient, border, radius, shadow, widest card,
 * text-to-image gap, picture shape).
 *
 * @package SGS\Blocks
 */

import {
	colourVar,
	sgsBorderPreview,
	resolveShadowPreviewComposed,
	tierBoxLonghands,
	tierValueOf,
} from '../../utils';
import { cssSingleLengthValue } from '../../utils/css-length';

const RATIO_RE = /^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*)?$/;

/**
 * A length as CSS: a bare number is pixels, as the front end prints it.
 *
 * @param {*} raw Stored length.
 * @return {string|undefined} The CSS length, or undefined when unset.
 */
function lengthOf( raw ) {
	if ( undefined === raw || null === raw || '' === raw ) {
		return undefined;
	}
	return /^-?\d+(\.\d+)?$/.test( String( raw ) )
		? `${ raw }px`
		: String( raw );
}

/**
 * The card shadow of a tablet or mobile preview: the mobile pair, then the tablet pair, as render.php prints them.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       'tablet' | 'mobile'.
 * @return {string} The box-shadow value, or '' when neither pair is set.
 */
function tierShadowOf( attributes, tier ) {
	const pairs = [
		[ attributes.cardShadowTablet, attributes.cardShadowTabletColour ],
		[ attributes.cardShadowMobile, attributes.cardShadowMobileColour ],
	];
	const order =
		'mobile' === tier ? [ pairs[ 1 ], pairs[ 0 ] ] : [ pairs[ 0 ] ];
	for ( const [ shape, colour ] of order ) {
		if ( shape ) {
			return (
				resolveShadowPreviewComposed( shape, colourVar( colour ) ) || ''
			);
		}
	}
	return '';
}

/**
 * The text alignment the entry alignment setting (cardAlign) gives an entry's date, title and description at a device,
 * as card-device.php prints it. Apply it to the entry, its text area and its description.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @return {Object} React style fragment.
 */
export function timelineEntryAlignPreviewStyle( attributes, tier ) {
	const align = tierValueOf( attributes.cardAlign, tier );
	if (
		'horizontal' !== attributes.orientation ||
		'same-side' === attributes.contentLayout ||
		( 'start' !== align && 'center' !== align )
	) {
		return {};
	}
	return { textAlign: align };
}

/**
 * The inline style a horizontal timeline entry card gets beyond its background colour and padding.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @return {Object} React style fragment.
 */
export function timelineCardPreviewStyle( attributes, tier ) {
	const style = sgsBorderPreview(
		{
			widthValues: attributes.cardBorderWidth,
			styleValue: attributes.cardBorderStyle,
			colourValue: attributes.cardBorderColour,
			colourGradientValue: attributes.cardBorderColourGradient,
			radiusValues: attributes.cardBorderRadius,
		},
		tier
	);
	if ( attributes.cardBackgroundColourGradient ) {
		style.backgroundImage = attributes.cardBackgroundColourGradient;
	}
	const boxShadow = resolveShadowPreviewComposed(
		attributes.cardShadow,
		colourVar( attributes.cardShadowColour )
	);
	if ( boxShadow ) {
		style.boxShadow = boxShadow;
	}
	const tierShadow =
		'desktop' === tier ? null : tierShadowOf( attributes, tier );
	if ( tierShadow ) {
		style.boxShadow = tierShadow;
	}
	if (
		'stacked' === tierValueOf( attributes.cardLayout, tier ) &&
		'same-side' === attributes.contentLayout
	) {
		style.display = 'grid';
		style.gridTemplateColumns = 'minmax(0, 1fr)';
		style.gridTemplateAreas = "'media' 'date' 'content'";
		style.rowGap = 0;
	}
	const maxWidth = lengthOf( tierValueOf( attributes.cardMaxWidth, tier ) );
	if ( maxWidth ) {
		style.maxWidth = maxWidth;
	}
	const columnGap = lengthOf( tierValueOf( attributes.cardColumnGap, tier ) );
	if ( columnGap ) {
		style.columnGap = columnGap;
	}
	Object.assign( style, timelineEntryAlignPreviewStyle( attributes, tier ) );
	if ( 'desktop' === tier || 'tablet' === tier ) {
		const align = tierValueOf( attributes.cardAlign, tier );
		if (
			'same-side' !== attributes.contentLayout &&
			( 'start' === align || 'center' === align )
		) {
			style.alignItems = 'start' === align ? 'flex-start' : 'center';
		}
	}
	return style;
}

/**
 * The card strip's preview style: the space between neighbouring cards for the previewed device (cardGap), as
 * card-device.php prints it on the list.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @return {Object} React style fragment.
 */
export function timelineStripPreviewStyle( attributes, tier ) {
	const gap = lengthOf( tierValueOf( attributes.cardGap, tier ) );
	const style = gap ? { columnGap: gap } : {};
	const rowGap = lengthOf( tierValueOf( attributes.cardRowGap, tier ) );
	if ( rowGap ) {
		style.rowGap = rowGap;
	}
	if (
		attributes.cardsShareRow &&
		'pinned-horizontal' !== attributes.scrollEffect
	) {
		// The equal-column row (style.scss `.sgs-timeline--cards-share`); the editor's list is the block root.
		Object.assign( style, {
			display: 'grid',
			gridAutoFlow: 'column',
			gridAutoColumns: 'minmax(0, 1fr)',
		} );
	}
	// The swipeable card row's own padding (_switch-groups.scss), a phone layout.
	if ( 'mobile' === tier ) {
		Object.assign(
			style,
			tierBoxLonghands( attributes.stripPadding, tier, 'padding' )
		);
	}
	return style;
}

/**
 * The inline style of an entry's date for the year ring: the ring's box (background, border, radius, shadow, padding),
 * as date-ring.php prints it.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @return {Object} React style fragment.
 */
export function timelineDateRingPreviewStyle( attributes, tier ) {
	if ( 'horizontal' !== attributes.orientation ) {
		return {};
	}
	const style = sgsBorderPreview(
		{
			widthValues: attributes.dateRingBorderWidth,
			styleValue: attributes.dateRingBorderStyle,
			colourValue: attributes.dateRingBorderColour,
			colourGradientValue: attributes.dateRingBorderColourGradient,
			radiusValues: attributes.dateRingBorderRadius,
		},
		tier
	);
	if ( attributes.dateRingBackgroundColour ) {
		style.backgroundColor = colourVar(
			attributes.dateRingBackgroundColour
		);
	}
	if ( attributes.dateRingBackgroundColourGradient ) {
		style.backgroundImage = attributes.dateRingBackgroundColourGradient;
	}
	const boxShadow = resolveShadowPreviewComposed(
		attributes.dateRingShadow,
		colourVar( attributes.dateRingShadowColour )
	);
	if ( boxShadow ) {
		style.boxShadow = boxShadow;
	}
	return {
		...style,
		...tierBoxLonghands( attributes.dateRingPadding, tier, 'padding' ),
	};
}

/**
 * The inline style of an entry's milestone picture slot: its aspect ratio and corner radius.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @return {Object} React style fragment.
 */
export function timelineMediaPreviewStyle( attributes, tier ) {
	const style = sgsBorderPreview(
		{ radiusValues: attributes.entryRadius },
		tier
	);
	const ratio = RATIO_RE.exec(
		String( tierValueOf( attributes.entryRatio, tier ) ?? '' )
	);
	if ( ratio && Number( ratio[ 1 ] ) > 0 && Number( ratio[ 2 ] ?? 1 ) > 0 ) {
		style.aspectRatio = ratio[ 2 ]
			? `${ ratio[ 1 ] } / ${ ratio[ 2 ] }`
			: ratio[ 1 ];
	}
	const height = lengthOf( tierValueOf( attributes.entryHeight, tier ) );
	if ( height ) {
		style.height = height;
		style.aspectRatio = 'auto';
	}
	if ( style.aspectRatio || Object.keys( style ).length ) {
		style.overflow = 'hidden';
	}
	return style;
}

/**
 * The media column's width at a device (the Width setting of the entry media), as the custom property the stylesheet
 * reads.
 *
 * @param {Object} entryWidth The stored Width, one value per device.
 * @param {string} tier       Previewed device tier.
 * @return {string} A CSS length, or '' for the stylesheet's own default.
 */
export function timelineMediaWidth( entryWidth, tier ) {
	const value = lengthOf( tierValueOf( entryWidth, tier ) );
	// One length only, as the page prints it (a track list would break the card's grid).
	return 'none' === value ? value : cssSingleLengthValue( value ) || undefined;
}
