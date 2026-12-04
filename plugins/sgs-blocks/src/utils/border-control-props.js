/**
 * Props for SgsBorderControl, built from a block's attributes (the one place a call site's state and tier plumbing lives).
 *
 *   borderColourStates()   the `colourStates` array: Normal, plus Hover when the group has a Hover colour, each with its
 *                          gradient when the group has one.
 *   borderWidthBox()       `widthValues` for a width attribute stored as a box, a tier object or (saved before the box
 *                          shape) a bare length string, which reads as the same width on every side.
 *   borderRadiusTiers()    `radiusValues` for a radius attribute stored as a tier object, a corner object or (saved before
 *                          the tier shape) a bare length string.
 *   borderRadiusWriter()   `onRadiusChange` for the same attribute; a tier is written through patchTier().
 *
 * A call site names each prop, with the attribute in the expression, because scripts/border-settings/calls.py reads the
 * attribute a prop edits from the prop's own text and does not read a `{ ...spread }`:
 *   widthValues={ borderWidthBox( attributes.tagBorderWidth ) }
 *   radiusValues={ borderRadiusTiers( attributes.tagBorderRadius ) }
 *   onRadiusChange={ borderRadiusWriter( attributes, setAttributes, 'tagBorderRadius' ) }
 * (borderWidthProps() and borderRadiusProps() return the same props as one object; do not spread them into a
 * SgsBorderControl, the detector cannot see through a spread.)
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { patchTier } from './patch-tier';

const TIER_KEYS = [ 'desktop', 'tablet', 'mobile' ];

const isTierObject = ( value ) =>
	!! value &&
	'object' === typeof value &&
	TIER_KEYS.some( ( key ) => key in value );

/**
 * The Normal and Hover states SgsBorderControl's colour popover edits.
 *
 * @param {Object}   args
 * @param {Object}   args.attributes    The block's attributes.
 * @param {Function} args.setAttributes The block's setAttributes.
 * @param {Object}   args.names         Attribute names: `colour`, and optionally `hover`, `gradient`, `hoverGradient`.
 * @param {boolean}  [args.linked=true] Store the palette token slug rather than a baked hex (every SGS border does).
 * @return {Array} The `colourStates` prop.
 */
export function borderColourStates( {
	attributes,
	setAttributes,
	names,
	linked = true,
} ) {
	const writer = ( name ) => ( next ) =>
		setAttributes( { [ name ]: next ?? '' } );
	const state = ( key, label, colour, gradient ) => {
		const out = {
			key,
			label,
			value: attributes[ colour ],
			onChange: writer( colour ),
			linked,
		};
		if ( gradient ) {
			out.gradientValue = attributes[ gradient ];
			out.onGradientChange = writer( gradient );
		}
		return out;
	};
	const states = [
		state(
			'normal',
			__( 'Normal', 'sgs-blocks' ),
			names.colour,
			names.gradient
		),
	];
	if ( names.hover ) {
		states.push(
			state(
				'hover',
				__( 'Hover', 'sgs-blocks' ),
				names.hover,
				names.hoverGradient
			)
		);
	}
	return states;
}

/**
 * A width attribute value as the box SgsBorderControl edits.
 *
 * @param {*} stored The width attribute as stored: a box, a tier object or a bare length string.
 * @return {Object} The box or tier object to pass as `widthValues`.
 */
export function borderWidthBox( stored ) {
	if ( 'string' === typeof stored || 'number' === typeof stored ) {
		return '' === String( stored ).trim()
			? {}
			: {
					top: stored,
					right: stored,
					bottom: stored,
					left: stored,
			  };
	}
	return stored && 'object' === typeof stored ? stored : {};
}

/**
 * The tier object a radius attribute holds: its own, or the flat value (a bare length or a corner object) as the desktop tier.
 *
 * @param {*} stored The radius attribute as stored.
 * @return {Object} `{ desktop, tablet, mobile }`, each possibly undefined.
 */
function radiusAsTiers( stored ) {
	if ( isTierObject( stored ) ) {
		return stored;
	}
	return { desktop: '' === stored || undefined === stored ? undefined : stored };
}

/**
 * A radius attribute value as the three tiers SgsBorderControl's radius row edits.
 *
 * @param {*} stored The radius attribute as stored.
 * @return {{base: *, tablet: *, mobile: *}} The `radiusValues` prop.
 */
export function borderRadiusTiers( stored ) {
	const tiered = radiusAsTiers( stored );
	return {
		base: tiered.desktop ?? {},
		tablet: tiered.tablet ?? {},
		mobile: tiered.mobile ?? {},
	};
}

/**
 * The `onRadiusChange` writer for a radius attribute: one tier through patchTier(), the others kept.
 *
 * @param {Object}   attributes    The block's attributes.
 * @param {Function} setAttributes The block's setAttributes.
 * @param {string}   attrName      The radius attribute.
 * @return {Function} Called as ( tier, nextCorners ), tier one of base, tablet, mobile.
 */
export function borderRadiusWriter( attributes, setAttributes, attrName ) {
	const tiered = radiusAsTiers( attributes[ attrName ] );
	return ( tier, next ) =>
		patchTier(
			{ [ attrName ]: tiered },
			setAttributes,
			attrName,
			'base' === tier ? 'desktop' : tier,
			next
		);
}

/**
 * A width attribute as the box SgsBorderControl edits, and the writer back.
 *
 * @param {Object}   attributes    The block's attributes.
 * @param {Function} setAttributes The block's setAttributes.
 * @param {string}   attrName      The width attribute.
 * @return {{widthValues: Object, onWidthChange: Function}} Spread into SgsBorderControl.
 */
export function borderWidthProps( attributes, setAttributes, attrName ) {
	return {
		widthValues: borderWidthBox( attributes[ attrName ] ),
		onWidthChange: ( next ) => setAttributes( { [ attrName ]: next } ),
	};
}

/**
 * A radius attribute as the three tiers SgsBorderControl's radius row edits, and the tier writer, as one object.
 *
 * @param {Object}   attributes    The block's attributes.
 * @param {Function} setAttributes The block's setAttributes.
 * @param {string}   attrName      The radius attribute.
 * @return {{radiusValues: Object, onRadiusChange: Function}} The two props.
 */
export function borderRadiusProps( attributes, setAttributes, attrName ) {
	return {
		radiusValues: borderRadiusTiers( attributes[ attrName ] ),
		onRadiusChange: borderRadiusWriter( attributes, setAttributes, attrName ),
	};
}

/**
 * Does a radius attribute hold any corner at any device? (A tier object whose boxes were cleared is not a value.)
 *
 * @param {*} stored The radius attribute as stored.
 * @return {boolean} True when a length is set.
 */
export function borderRadiusIsSet( stored ) {
	const isLength = ( v ) => undefined !== v && null !== v && '' !== v;
	if ( ! stored || 'object' !== typeof stored ) {
		return isLength( stored );
	}
	return Object.values( stored ).some( ( part ) =>
		part && 'object' === typeof part
			? Object.values( part ).some( isLength )
			: isLength( part )
	);
}
