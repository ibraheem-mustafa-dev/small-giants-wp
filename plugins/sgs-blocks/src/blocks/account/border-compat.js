/**
 * sgs/account — border settings saved as one length per device, read in the shape SgsBorderControl edits.
 *
 * Before the shared border control, this block's width settings (sidebar and tab row lines, the frames around the sign-in and
 * register panels, the reset form, the error notice, the details sections) were `{ desktop, tablet, mobile }` objects of one length
 * each, and its corner settings (menu item, panel, reset form, order row) were the same. SgsBorderControl edits a width as a box
 * `{ top, right, bottom, left }` (or a tier object of boxes) and a corner as a corner object. These helpers read a saved length as
 * the same width on every side (on the one side the line sits on, for a line) and as a uniform corner object, so a block saved
 * before the change opens in the control showing what it already paints. A box, a corner object and an empty value pass through,
 * so the helpers can run on a value any number of times. The PHP twin is includes/account/helpers-account-border-compat.php.
 *
 * @package SGS\Blocks
 */

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];

const isLength = ( value ) =>
	( 'string' === typeof value && '' !== value.trim() ) ||
	'number' === typeof value;

const isTiered = ( value ) =>
	!! value &&
	'object' === typeof value &&
	TIERS.some( ( key ) => key in value );

/**
 * One saved length as a box: the same width on every side, or on the one side a line sits on.
 *
 * @param {string|number} length The saved length.
 * @param {string}        [side] The one side the line sits on; every side when omitted.
 * @return {Object} The box.
 */
function lengthAsBox( length, side ) {
	if ( side ) {
		return { [ side ]: length };
	}
	return Object.fromEntries( SIDES.map( ( key ) => [ key, length ] ) );
}

/**
 * A width attribute as the box (or tier object of boxes) SgsBorderControl edits.
 *
 * @param {*}      stored The width attribute as stored: a box, a tier object of boxes or of lengths, or one length.
 * @param {string} [side] The one side the setting's line sits on; every side when omitted.
 * @return {Object} The `widthValues` prop.
 */
export function accountWidthBox( stored, side ) {
	if ( isLength( stored ) ) {
		return lengthAsBox( stored, side );
	}
	if ( isTiered( stored ) ) {
		const out = {};
		TIERS.forEach( ( tier ) => {
			const value = stored[ tier ];
			if ( isLength( value ) ) {
				out[ tier ] = lengthAsBox( value, side );
			} else if ( value && 'object' === typeof value ) {
				out[ tier ] = value;
			}
		} );
		return out;
	}
	return stored && 'object' === typeof stored ? stored : {};
}

/**
 * A line setting that exists from 1024px only (the sidebar line): the control's next width keeps its desktop box alone, so the
 * editor cannot store a tablet or mobile width that prints nothing.
 *
 * @param {*} next The control's next value: a flat box or a tier object.
 * @return {Object|undefined} The desktop box, or undefined when there is none.
 */
export function desktopWidthOnly( next ) {
	if ( isTiered( next ) ) {
		return next.desktop && Object.keys( next.desktop ).length
			? next.desktop
			: undefined;
	}
	return next && Object.keys( next ).length ? next : undefined;
}

/**
 * A radius attribute with each length saved per device read as a corner object: the desktop length stays one length (the PHP reads
 * it as every corner), a tablet or mobile one becomes a uniform corner object.
 *
 * @param {*} stored The radius attribute as stored.
 * @return {*} The attribute in the shape borderRadiusTiers() reads.
 */
export function accountRadius( stored ) {
	if ( ! isTiered( stored ) ) {
		return stored;
	}
	const out = { ...stored };
	[ 'tablet', 'mobile' ].forEach( ( tier ) => {
		if ( isLength( out[ tier ] ) ) {
			out[ tier ] = Object.fromEntries(
				CORNERS.map( ( corner ) => [ corner, out[ tier ] ] )
			);
		}
	} );
	return out;
}

/**
 * The block's attributes with every radius saved per device read as a corner object.
 *
 * @param {Object}   attributes The block's attributes.
 * @param {string[]} names      The radius attribute names to read.
 * @return {Object} The attributes.
 */
export function accountRadiusAttrs( attributes, names ) {
	const out = { ...attributes };
	names.forEach( ( name ) => {
		if ( undefined !== out[ name ] ) {
			out[ name ] = accountRadius( out[ name ] );
		}
	} );
	return out;
}
