/**
 * Nav drawer top-row logo box controls (Spec 36 FR-36-6): corner radius,
 * padding and shadow around the top-row logo (`chromeLogoBox*`),
 * mounted under the logo controls in the "Top row" panel. Render side:
 * `includes/nav-drawer-chrome-extras-css.php`. The box's fill is a row in the
 * drawer's Styles-tab colour panel (`chrome-colour-rows.js`).
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import {
	SgsBorderControl,
	SgsBoxControl,
	ShadowControl,
} from '../../components';

import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	radiusTierValues,
	writeRadiusTier,
} from '../../shared/nav-menu-panels/border-radius-tier-props';

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {Element} The controls.
 */
export default function ChromeLogoBoxControls( { attributes, setAttributes } ) {
	const { chromeLogoBoxRadius, chromeLogoBoxPadding } = attributes;

	return (
		<>
			<SgsBorderControl
				showWidth={ false }
				showColour={ false }
				styleOptions={ ALL_BORDER_STYLES }
				radiusLabel={ __( 'Logo box corner radius', 'sgs-blocks' ) }
				radiusValues={ radiusTierValues( chromeLogoBoxRadius ) }
				onRadiusChange={ ( tier, next ) =>
					writeRadiusTier(
						chromeLogoBoxRadius,
						'chromeLogoBoxRadius',
						setAttributes,
						tier,
						next
					)
				}
			/>
			<SgsBoxControl
				label={ __( 'Logo box padding', 'sgs-blocks' ) }
				values={ chromeLogoBoxPadding ?? {} }
				presets
				onChange={ ( next ) =>
					setAttributes( { chromeLogoBoxPadding: next } )
				}
			/>
			<ShadowControl
				label={ __( 'Logo box shadow', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ {
					base: 'chromeLogoBoxShadow',
					colour: 'chromeLogoBoxShadowColour',
				} }
			/>
		</>
	);
}
