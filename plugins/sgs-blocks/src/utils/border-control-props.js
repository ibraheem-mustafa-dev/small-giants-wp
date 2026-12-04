/**
 * Props for SgsBorderControl, built from a block's attributes (the one place a call site's state and tier plumbing lives).
 *
 *   borderColourStates()   the `colourStates` array: Normal, plus Hover when the group has a Hover colour, each with its
 *                          gradient when the group has one.
 *   borderWidthProps()     `widthValues` / `onWidthChange` for a width attribute stored as a box, a tier object or (saved
 *                          before the box shape) a bare length string, which reads as the same width on every side.
 *   borderRadiusProps()    `radiusValues` / `onRadiusChange` for a radius attribute stored as a tier object, a corner object
 *                          or (saved before the tier shape) a bare length string; a tier is written through patchTier().
 *
 * A call site spreads what it needs: `<SgsBorderControl { ...borderRadiusProps( attributes, setAttributes, 'tagBorderRadius' ) } />`.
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
 * A width attribute as the box SgsBorderControl edits, and the writer back.
 *
 * @param {Object}   attributes    The block's attributes.
 * @param {Function} setAttributes The block's setAttributes.
 * @param {string}   attrName      The width attribute.
 * @return {{widthValues: Object, onWidthChange: Function}} Spread into SgsBorderControl.
 */
export function borderWidthProps( attributes, setAttributes, attrName ) {
	const stored = attributes[ attrName ];
	let widthValues = {};
	if ( 'string' === typeof stored || 'number' === typeof stored ) {
		widthValues =
			'' === String( stored ).trim()
				? {}
				: {
						top: stored,
						right: stored,
						bottom: stored,
						left: stored,
				  };
	} else if ( stored && 'object' === typeof stored ) {
		widthValues = stored;
	}
	return {
		widthValues,
		onWidthChange: ( next ) => setAttributes( { [ attrName ]: next } ),
	};
}

/**
 * A radius attribute as the three tiers SgsBorderControl's radius row edits, and the tier writer.
 *
 * @param {Object}   attributes    The block's attributes.
 * @param {Function} setAttributes The block's setAttributes.
 * @param {string}   attrName      The radius attribute.
 * @return {{radiusValues: Object, onRadiusChange: Function}} Spread into SgsBorderControl.
 */
export function borderRadiusProps( attributes, setAttributes, attrName ) {
	const stored = attributes[ attrName ];
	// A tier object, or a flat value (a length string or a corner object) that is the desktop tier.
	const tiered = isTierObject( stored )
		? stored
		: { desktop: stored === '' || stored === undefined ? undefined : stored };
	return {
		radiusValues: {
			base: tiered.desktop ?? {},
			tablet: tiered.tablet ?? {},
			mobile: tiered.mobile ?? {},
		},
		onRadiusChange: ( tier, next ) =>
			patchTier(
				{ [ attrName ]: tiered },
				setAttributes,
				attrName,
				'base' === tier ? 'desktop' : tier,
				next
			),
	};
}
