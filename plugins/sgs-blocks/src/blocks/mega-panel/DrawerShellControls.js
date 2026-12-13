/**
 * SGS Mega Panel — "In the drawer" extras: the drawer copy's card shell
 * (radius, padding, shadow), the link-row radius and the aside card layout and shadow.
 * Mounted inside edit.js's "In the drawer" panel; the link-row fill is a row
 * in the block's Styles-tab colour panel (`section-colour-rows.js`). Render
 * side: `includes/mega-panel-drawer-extras-css.php`; canvas twin:
 * `drawer-preview-extras.js`.
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { SelectControl, TextControl } from '@wordpress/components';
import {
	ResponsiveControl,
	SgsBorderControl,
	SgsBoxControl,
	SgsLengthControl,
	ShadowControl,
	shadowAttrKeys,
	DesignTokenPicker,
} from '../../components';
import {
	ToggleGroupControl,
	ToggleGroupControlOption,
} from '../../components/primitives';

import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	radiusTierValues,
	writeRadiusTier,
} from '../../shared/nav-menu-panels/border-radius-tier-props';

const LAYOUT_OPTIONS = [
	{ label: __( 'Compact', 'sgs-blocks' ), value: '' },
	{ label: __( 'Stacked', 'sgs-blocks' ), value: 'stacked-overlay' },
];

/**
 * @param {Object}   props               Props.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Setter.
 * @return {Element} The controls.
 */
export default function DrawerShellControls( { attributes, setAttributes } ) {
	const {
		drawerShellRadius,
		drawerShellPadding,
		drawerLinkRadius,
		drawerCardLayout,
		drawerCardMediaRatio,
		drawerCardMediaHeight,
		drawerCardTagRadius,
		drawerLinkTrailingIcon,
		drawerLinkTrailingColour,
	} = attributes;

	return (
		<>
			<SgsBorderControl
				showWidth={ false }
				showColour={ false }
				styleOptions={ ALL_BORDER_STYLES }
				radiusLabel={ __( 'Panel corner radius in the drawer', 'sgs-blocks' ) }
				radiusValues={ radiusTierValues( drawerShellRadius ) }
				onRadiusChange={ ( tier, next ) =>
					writeRadiusTier(
						drawerShellRadius,
						'drawerShellRadius',
						setAttributes,
						tier,
						next
					)
				}
			/>
			<SgsBoxControl
				label={ __( 'Panel padding in the drawer', 'sgs-blocks' ) }
				values={
					drawerShellPadding && 'object' === typeof drawerShellPadding
						? drawerShellPadding
						: {}
				}
				presets
				onChange={ ( next ) =>
					setAttributes( { drawerShellPadding: next || {} } )
				}
			/>
			<ShadowControl
				label={ __( 'Panel shadow in the drawer', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ {
					base: 'drawerShellShadow',
					colour: 'drawerShellShadowColour',
				} }
			/>
			<ShadowControl
				label={ __( 'Side card shadow in the drawer', 'sgs-blocks' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
				attrNames={ shadowAttrKeys( 'drawerCardShadow', {
					hover: true,
					hoverColour: true,
				} ) }
			/>
			<SgsBorderControl
				showWidth={ false }
				showColour={ false }
				styleOptions={ ALL_BORDER_STYLES }
				radiusLabel={ __( 'Link row corner radius', 'sgs-blocks' ) }
				radiusValues={ radiusTierValues( drawerLinkRadius ) }
				onRadiusChange={ ( tier, next ) =>
					writeRadiusTier(
						drawerLinkRadius,
						'drawerLinkRadius',
						setAttributes,
						tier,
						next
					)
				}
			/>
			<ToggleGroupControl
				label={ __( 'Side card layout', 'sgs-blocks' ) }
				help={ __(
					'Stacked: the card spans the panel, its tag sits over the photo and its link is an arrow in a circle.',
					'sgs-blocks'
				) }
				value={ drawerCardLayout || '' }
				onChange={ ( value ) =>
					setAttributes( { drawerCardLayout: value } )
				}
				isBlock
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			>
				{ LAYOUT_OPTIONS.map( ( option ) => (
					<ToggleGroupControlOption
						key={ option.value }
						value={ option.value }
						label={ option.label }
					/>
				) ) }
			</ToggleGroupControl>
			<TextControl
				label={ __( 'Side card photo ratio', 'sgs-blocks' ) }
				help={ __(
					'Width / height, for example 2 / 1. Blank uses 2 / 1.',
					'sgs-blocks'
				) }
				value={ drawerCardMediaRatio || '' }
				onChange={ ( value ) =>
					setAttributes( { drawerCardMediaRatio: value } )
				}
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<ResponsiveControl
				label={ __( 'Side card photo height', 'sgs-blocks' ) }
			>
				{ ( breakpoint ) => (
					<SgsLengthControl
						label={ __( 'Photo height', 'sgs-blocks' ) }
						hideLabelFromVision
						value={ drawerCardMediaHeight?.[ breakpoint ] || '' }
						onChange={ ( value ) =>
							setAttributes( {
								drawerCardMediaHeight: {
									...drawerCardMediaHeight,
									[ breakpoint ]: value || undefined,
								},
							} )
						}
						presets={ false }
					/>
				) }
			</ResponsiveControl>
			<SgsBorderControl
				showWidth={ false }
				showColour={ false }
				styleOptions={ ALL_BORDER_STYLES }
				radiusLabel={ __( 'Side card tag corner radius (stacked)', 'sgs-blocks' ) }
				radiusValues={ radiusTierValues( drawerCardTagRadius ) }
				onRadiusChange={ ( tier, next ) =>
					writeRadiusTier(
						drawerCardTagRadius,
						'drawerCardTagRadius',
						setAttributes,
						tier,
						next
					)
				}
			/>
			<SelectControl
				label={ __( 'Link row trailing icon', 'sgs-blocks' ) }
				value={ drawerLinkTrailingIcon || '' }
				options={ [
					{ label: __( 'None', 'sgs-blocks' ), value: '' },
					{ label: __( 'Arrow', 'sgs-blocks' ), value: 'arrow' },
				] }
				onChange={ ( value ) =>
					setAttributes( { drawerLinkTrailingIcon: value } )
				}
				__nextHasNoMarginBottom
				__next40pxDefaultSize
			/>
			<DesignTokenPicker
				label={ __( 'Link row trailing icon colour', 'sgs-blocks' ) }
				value={ drawerLinkTrailingColour }
				onChange={ ( value ) =>
					setAttributes( { drawerLinkTrailingColour: value ?? '' } )
				}
				linked
			/>
		</>
	);
}
