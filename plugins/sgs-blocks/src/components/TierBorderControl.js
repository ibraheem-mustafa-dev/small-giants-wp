/**
 * TierBorderControl: the border panel for a composite border, stored as one border per device,
 * `{desktop|tablet|mobile: {width, style, colour}}`. It is `SgsBorderControl`, so it looks and works like every other
 * border panel (width with the device switcher, the sides toggle, the colour popover, the nine styles); the stored shape
 * is unchanged and `utils/tier-border-shape.js` converts each way: a device keeps one width, one style and one colour,
 * and a member left empty on a device takes the device above's. The PHP side is
 * `includes/helpers-tiered-border.php::sgs_tiered_border_specs`. A composite has no hover colour, so the colour popover
 * has no Hover tab, and no radius row.
 *
 * Usage:
 *   <TierBorderControl
 *     label={ __( 'Badge border', 'sgs-blocks' ) }
 *     value={ attributes.badgeBorder }
 *     onChange={ ( obj ) => setAttributes( { badgeBorder: obj } ) }
 *   />
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import SgsBorderControl from './SgsBorderControl';
import { ALL_BORDER_STYLES } from './BorderStyleControl';
import {
	tierBorderControlValues,
	writeTierBorderMember,
} from '../utils/tier-border-shape';

/**
 * @param {Object}   props          Props.
 * @param {string}   props.label    Visible label (the width row's heading).
 * @param {Object}   props.value    The stored composite.
 * @param {Function} props.onChange Receives the whole next composite.
 * @return {Element} The control.
 */
export default function TierBorderControl( { label, value, onChange } ) {
	const shown = tierBorderControlValues( value );
	const write = ( member ) => ( next ) =>
		onChange( writeTierBorderMember( value, member, next ) );
	return (
		<SgsBorderControl
			label={ label }
			widthValues={ shown.width }
			onWidthChange={ write( 'width' ) }
			styleValue={ shown.style }
			onStyleChange={ write( 'style' ) }
			styleOptions={ ALL_BORDER_STYLES }
			colourLabel={ __( 'Colour', 'sgs-blocks' ) }
			colourStates={ [
				{
					key: 'normal',
					label: __( 'Normal', 'sgs-blocks' ),
					value: shown.colour,
					onChange: write( 'colour' ),
				},
			] }
		/>
	);
}
