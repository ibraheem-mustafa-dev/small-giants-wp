/**
 * sgs/buybox: border declarations for the editor canvas's preview CSS, from a setting saved as one length, a box, a corner
 * object or a per-device object.
 *
 * Twins what render.php prints through sgs_border_element_decls() for the same setting at the previewed device: a width reads
 * as a `border-width` value (one length is every side), a radius as the corners the setting names.
 *
 * @package SGS\Blocks
 */
import { pillWidthValue } from '../option-picker/pill-border-preview';
import { borderRadiusLonghands } from '../../utils/radius-preview';

const SAFE_LENGTH = /^[\w.%() ,-]+$/;

const kebab = ( name ) =>
	name.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` );

/**
 * The `border-width` and `border-style` declarations for a width setting.
 *
 * @param {*}      stored The stored width: a length, a box or a per-device object.
 * @param {string} tier   Previewed device.
 * @param {string} style  The border style painted beside a width.
 * @return {string[]} Declarations, empty when no width is set.
 */
export function borderWidthDecls( stored, tier, style = 'solid' ) {
	const width = pillWidthValue( stored, tier );
	return width && SAFE_LENGTH.test( width )
		? [ `border-width:${ width }`, `border-style:${ style }` ]
		: [];
}

/**
 * The corner declarations for a radius setting: only the corners it sets.
 *
 * @param {*}      stored The stored radius: a length, a corner object or a per-device object.
 * @param {string} tier   Previewed device.
 * @return {string[]} Declarations, empty when no corner is set.
 */
export function borderRadiusDecls( stored, tier ) {
	return Object.entries( borderRadiusLonghands( stored, tier ) )
		.filter( ( [ , value ] ) => SAFE_LENGTH.test( String( value ) ) )
		.map( ( [ corner, value ] ) => `${ kebab( corner ) }:${ value }` );
}
