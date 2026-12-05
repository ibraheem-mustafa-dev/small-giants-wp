/**
 * Read and write one stored radius attribute for SgsBorderControl's radius row (`radiusValues`, `onRadiusChange`).
 *
 * The attribute may be stored three ways and all three render today (includes/helpers-box.php::sgs_border_radius_tiers):
 * a single CSS length string (every corner), a flat corner box `{ topLeft, ... }` (the desktop radius) or a
 * `{ desktop, tablet, mobile }` object of corner boxes. A string or flat box reads as the desktop tier; the first edit
 * stores the tier object, with the earlier desktop value kept as the desktop tier. Tiers are written with patchTier().
 *
 * Usage:
 *   radiusValues={ radiusTierValues( attributes.cardRadius ) }
 *   onRadiusChange={ ( tier, next ) =>
 *       writeRadiusTier( attributes.cardRadius, 'cardRadius', setAttributes, tier, next ) }
 *
 * @package SGS\Blocks
 */

import { patchTier } from '../../utils/patch-tier';
import { borderRadiusLonghands } from '../../utils/radius-preview';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];

const unset = ( value ) =>
	undefined === value || null === value || '' === value;

const isTierObject = ( stored ) =>
	stored &&
	'object' === typeof stored &&
	! Array.isArray( stored ) &&
	TIERS.some( ( key ) => key in stored );

/**
 * @param {string|Object|undefined} stored The radius attribute as stored.
 * @return {{base: (string|Object), tablet: Object, mobile: Object}} SgsBorderControl's `radiusValues`.
 */
export function radiusTierValues( stored ) {
	const tiered = isTierObject( stored );
	const desktop = tiered ? stored.desktop : stored;
	return {
		base: unset( desktop ) ? {} : desktop,
		tablet: ( tiered ? stored.tablet : undefined ) ?? {},
		mobile: ( tiered ? stored.mobile : undefined ) ?? {},
	};
}

/**
 * The desktop radius as CSS declarations for a canvas preview that builds a CSS string (a length string stays
 * `border-radius:X;`; a corner box or tier object becomes the longhands it sets).
 *
 * @param {string|Object|undefined} stored The radius attribute as stored.
 * @return {string} Declarations ending `;`, or '' when no radius is set.
 */
export function radiusPreviewDecls( stored ) {
	if ( 'string' === typeof stored && '' !== stored ) {
		return `border-radius:${ stored };`;
	}
	return Object.entries( borderRadiusLonghands( stored ) )
		.map(
			( [ key, value ] ) =>
				`${ key.replace( /[A-Z]/g, ( c ) => '-' + c.toLowerCase() ) }:${ value };`
		)
		.join( '' );
}

/**
 * @param {string|Object|undefined} stored        The radius attribute as stored.
 * @param {string}                  attrName      The attribute's name.
 * @param {Function}                setAttributes The block's setAttributes.
 * @param {string}                  tier          'base' | 'tablet' | 'mobile' (SgsBorderControl's own tier names).
 * @param {Object}                  next          The corner box for that tier.
 */
export function writeRadiusTier(
	stored,
	attrName,
	setAttributes,
	tier,
	next
) {
	const key = 'base' === tier ? 'desktop' : tier;
	const current = isTierObject( stored )
		? stored
		: { desktop: radiusTierValues( stored ).base };
	patchTier(
		{ [ attrName ]: current },
		setAttributes,
		attrName,
		key,
		next
	);
}
