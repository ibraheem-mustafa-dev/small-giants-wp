/**
 * Reading and writing the border values a block saved before its border moved onto SgsBorderControl.
 *
 * A radius was one CSS length (a string or a bare number of pixels) and a width one length for every side. SgsBorderControl
 * edits a radius as per-corner boxes per device (`{ desktop: { topLeft, ... }, tablet, mobile }`) and a width as a
 * `{ top, right, bottom, left }` box or a `{ desktop, tablet, mobile }` object of boxes. The PHP assembler
 * (`sgs_border_element_decls`) already reads the old strings, so a saved block renders as it did; these helpers make the
 * panel show them and write the new shape on the first edit.
 *
 * @package SGS\Blocks
 */
import { radiusAsCorners } from './inherited-box';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];

const isTierObject = ( raw ) =>
	!! raw &&
	'object' === typeof raw &&
	TIERS.some( ( key ) => key in raw );

/** A bare number is pixels; a string passes through. */
const asLength = ( value ) =>
	'number' === typeof value ? `${ value }px` : value;

/**
 * A radius attribute as SgsBorderControl's `radiusValues`: `{ base, tablet, mobile }`.
 *
 * @param {string|number|Object} raw The stored radius (one length, a corner object or a tier object).
 * @return {{base: (string|Object), tablet: Object, mobile: Object}} One value per device.
 */
export function radiusTiersOf( raw ) {
	if ( isTierObject( raw ) ) {
		return {
			base: raw.desktop ?? {},
			tablet: raw.tablet ?? {},
			mobile: raw.mobile ?? {},
		};
	}
	return { base: raw ? asLength( raw ) : {}, tablet: {}, mobile: {} };
}

/**
 * The next radius attribute value when one device's corners change.
 *
 * @param {string|number|Object} raw  The stored radius.
 * @param {string}               tier 'base' | 'tablet' | 'mobile' (SgsBorderControl's tier key).
 * @param {Object}               next The corners for that device.
 * @return {Object} The whole next attribute value, a tier object.
 */
export function writeRadiusTier( raw, tier, next ) {
	const key = 'base' === tier ? 'desktop' : tier;
	const current = isTierObject( raw )
		? raw
		: { desktop: radiusAsCorners( raw ? asLength( raw ) : undefined ) };
	return { ...current, [ key ]: next };
}

/**
 * A width attribute as the box SgsBorderControl edits: a bare number or one length becomes that width on every side; a
 * box or a tier object passes through.
 *
 * @param {string|number|Object} raw The stored width.
 * @return {Object} A `{ top, right, bottom, left }` box or a tier object.
 */
export function widthBoxOf( raw ) {
	if ( raw && 'object' === typeof raw ) {
		return raw;
	}
	if ( raw === undefined || raw === null || raw === '' || 0 === raw ) {
		return {};
	}
	const length = asLength( raw );
	return { top: length, right: length, bottom: length, left: length };
}
