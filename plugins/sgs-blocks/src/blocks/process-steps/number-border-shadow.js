/**
 * The sgs/process-steps number's own border and shadow: the inspector controls and their editor-canvas twin.
 * render.php prints the same settings through sgs_border_element_decls() and sgs_shadow_decls().
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { ToolsPanel, ToolsPanelItem } from '../../components/primitives';
import { SgsBorderControl, ShadowControl } from '../../components';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	colourVar,
	sgsBorderPreview,
	resolveShadowPreviewComposed,
} from '../../utils';

/** Attributes these controls own; the panel resets them. */
const NUMBER_BORDER_SHADOW_ATTRS = {
	numberBorderWidth: {},
	numberBorderStyle: 'solid',
	numberBorderColour: '',
	numberBorderColourGradient: '',
	numberShadow: '',
	numberShadowColour: '',
};

const hasKeys = ( value ) =>
	!! value && 'object' === typeof value && Object.keys( value ).length > 0;

/**
 * The inline style of a step number for its own border and shadow, as render.php prints them. The number has no
 * radius setting: the stylesheet's numberStyle rule shapes it.
 *
 * @param {Object} attributes Block attributes.
 * @param {string} tier       Previewed device tier.
 * @param {Array}  palette    Theme colour palette.
 * @return {Object} React style fragment.
 */
export function numberBorderShadowPreviewStyle( attributes, tier, palette ) {
	const style = sgsBorderPreview(
		{
			widthValues: attributes.numberBorderWidth,
			styleValue: attributes.numberBorderStyle,
			colourValue: attributes.numberBorderColour,
			colourGradientValue: attributes.numberBorderColourGradient,
		},
		tier,
		palette
	);
	const boxShadow = resolveShadowPreviewComposed(
		attributes.numberShadow,
		colourVar( attributes.numberShadowColour )
	);
	if ( boxShadow ) {
		style.boxShadow = boxShadow;
	}
	return style;
}

/**
 * The border and shadow of the step number, shown in the Step number badge panel.
 *
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Attribute writer.
 * @return {JSX.Element} The panel.
 */
export default function NumberBorderShadowControls( {
	attributes,
	setAttributes,
} ) {
	const contrastAgainst =
		attributes.numberBackground && ! attributes.numberBackgroundGradient
			? attributes.numberBackground
			: '';
	return (
		<ToolsPanel
			label={ __( 'Number border and shadow', 'sgs-blocks' ) }
			resetAll={ () => setAttributes( NUMBER_BORDER_SHADOW_ATTRS ) }
		>
			<ToolsPanelItem
				label={ __( 'Number border', 'sgs-blocks' ) }
				hasValue={ () =>
					hasKeys( attributes.numberBorderWidth ) ||
					!! attributes.numberBorderColour ||
					!! attributes.numberBorderColourGradient
				}
				onDeselect={ () =>
					setAttributes( {
						numberBorderWidth: {},
						numberBorderStyle: 'solid',
						numberBorderColour: '',
						numberBorderColourGradient: '',
					} )
				}
				isShownByDefault
			>
				<SgsBorderControl
					styleOptions={ ALL_BORDER_STYLES }
					colourHoverValue={ attributes.numberBorderColourHover }
					onColourHoverChange={ ( val ) =>
						setAttributes( { numberBorderColourHover: val ?? '' } )
					}
					colourHoverGradientValue={
						attributes.numberBorderColourHoverGradient
					}
					onColourHoverGradientChange={ ( val ) =>
						setAttributes( {
							numberBorderColourHoverGradient: val ?? '',
						} )
					}
					widthValues={ attributes.numberBorderWidth ?? {} }
					onWidthChange={ ( next ) =>
						setAttributes( { numberBorderWidth: next } )
					}
					widthPresets={ [ '10', '20', '30' ] }
					styleValue={ attributes.numberBorderStyle }
					onStyleChange={ ( val ) =>
						setAttributes( { numberBorderStyle: val } )
					}
					colourLabel={ __( 'Number border colour', 'sgs-blocks' ) }
					colourValue={ attributes.numberBorderColour }
					onColourChange={ ( val ) =>
						setAttributes( { numberBorderColour: val ?? '' } )
					}
					colourGradientValue={
						attributes.numberBorderColourGradient
					}
					onColourGradientChange={ ( val ) =>
						setAttributes( {
							numberBorderColourGradient: val ?? '',
						} )
					}
					colourLinked
					contrastAgainst={ contrastAgainst }
				/>
			</ToolsPanelItem>
			<ToolsPanelItem
				label={ __( 'Number shadow', 'sgs-blocks' ) }
				hasValue={ () => !! attributes.numberShadow }
				onDeselect={ () =>
					setAttributes( {
						numberShadow: '',
						numberShadowColour: '',
					} )
				}
			>
				<ShadowControl
					label={ __( 'Number shadow', 'sgs-blocks' ) }
					attributes={ attributes }
					setAttributes={ setAttributes }
					attrNames={ {
						base: 'numberShadow',
						colour: 'numberShadowColour',
					} }
				/>
			</ToolsPanelItem>
		</ToolsPanel>
	);
}
