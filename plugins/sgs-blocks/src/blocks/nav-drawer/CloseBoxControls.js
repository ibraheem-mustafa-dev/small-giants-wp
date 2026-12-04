/**
 * Nav drawer close-button box controls, in the "Top row" panel: the box's
 * border (closeBorderWidth / closeBorderStyle / closeBorderColour through the
 * shared SgsBorderControl), the glyph size per device (closeIconSize) and the
 * thickness of its lines (closeIconStrokeWidth, one length). The
 * rest of the close family (style, placement, size, radius, label, icon,
 * colour) stays where it was in edit.js; the button's background is a row in
 * the drawer's Styles-tab colour panel (`chrome-colour-rows.js`). Render side:
 * `includes/nav-drawer-chrome-css.php`.
 *
 * @package SGS\Blocks
 */

import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import { __ } from '@wordpress/i18n';
import { RangeControl } from '@wordpress/components';
import {
	SgsBorderControl,
	ResponsiveBoxControl,
	ResponsiveLengthControl,
	SgsLengthControl,
} from '../../components';

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {Element} The controls.
 */
export default function CloseBoxControls( { attributes, setAttributes } ) {
	const {
		closeBorderWidth,
		closeBorderStyle,
		closeBorderColour,
		closeBorderColourHover,
		closeIconSize,
		closeIconStrokeWidth,
		closePadding,
		closeHoverOpacity,
	} = attributes;

	return (
		<>
			<SgsBorderControl
				colourStates={ [
					{
						key: 'normal',
						label: __( 'Normal', 'sgs-blocks' ),
						value: closeBorderColour,
						onChange: ( value ) =>
					setAttributes( { closeBorderColour: value ?? '' } ),
						linked: true,
					},
					{
						key: 'hover',
						label: __( 'Hover', 'sgs-blocks' ),
						value: closeBorderColourHover,
						onChange: ( val ) =>
							setAttributes( { closeBorderColourHover: val ?? '' } ),
						linked: true,
					},
				] }
				styleOptions={ ALL_BORDER_STYLES }
				label={ __( 'Close button border', 'sgs-blocks' ) }
				widthValues={ closeBorderWidth ?? {} }
				onWidthChange={ ( next ) =>
					setAttributes( { closeBorderWidth: next } )
				}
				styleValue={ closeBorderStyle }
				onStyleChange={ ( value ) =>
					setAttributes( { closeBorderStyle: value } )
				}
				colourLabel={ __( 'Close button border colour', 'sgs-blocks' ) }
			/>
			<ResponsiveLengthControl
				label={ __( 'Close icon size', 'sgs-blocks' ) }
				value={ closeIconSize }
				onChange={ ( obj ) => setAttributes( { closeIconSize: obj } ) }
			/>
			<SgsLengthControl
				label={ __( 'Close icon line thickness', 'sgs-blocks' ) }
				help={ __(
					'How thick the icon lines are. Leave empty for the default (2).',
					'sgs-blocks'
				) }
				scale="spacing"
				max={ 8 }
				value={ closeIconStrokeWidth || '' }
				onChange={ ( val ) =>
					setAttributes( { closeIconStrokeWidth: val ?? '' } )
				}
			/>
			<ResponsiveBoxControl
				label={ __( 'Close button padding', 'sgs-blocks' ) }
				presets
				values={ {
					base: closePadding?.desktop ?? {},
					tablet: closePadding?.tablet ?? {},
					mobile: closePadding?.mobile ?? {},
				} }
				onChange={ ( tier, next ) => {
					const key = 'base' === tier ? 'desktop' : tier;
					setAttributes( {
						closePadding: {
							...( closePadding || {} ),
							[ key ]: next,
						},
					} );
				} }
			/>
			<RangeControl
				label={ __( 'Close button hover opacity', 'sgs-blocks' ) }
				help={ __( '1 switches the hover fade off.', 'sgs-blocks' ) }
				value={ closeHoverOpacity ?? 0.75 }
				onChange={ ( value ) =>
					setAttributes( { closeHoverOpacity: value ?? 0.75 } )
				}
				min={ 0 }
				max={ 1 }
				step={ 0.05 }
				allowReset
				resetFallbackValue={ 0.75 }
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
		</>
	);
}
