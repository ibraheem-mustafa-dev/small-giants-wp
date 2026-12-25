/**
 * "Shop settings" extension for WooCommerce's shop blocks.
 *
 * The settings that used to sit in the Customizer (theme/sgs-theme/inc/shop-*.php) are attributes of the blocks that draw them, edited
 * in the Site Editor with the standard controls: the product list's columns, gaps and card width, the filter panel's drawer and
 * heading, the sort menu, the result count, the load-more words, the checkbox list's look, the chosen filters and the price slider,
 * and the Filter button. includes/woocommerce/shop-settings/settings.json defines each one; no attribute carries a default, so an
 * unset block keeps the theme's look and WooCommerce's. The front end is painted by includes/woocommerce/shop-settings/css.php or read
 * by the theme from the saved template (read.php).
 *
 * @package SGS\Blocks
 */
import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { InspectorControls } from '@wordpress/block-editor';
import { SHOP_SETTINGS_ATTRIBUTES } from './attributes.generated';
import { SHOP_SETTING_ROWS, ShopSettingPanels } from './panels';
import './canvas';

/** The attributes each owner block receives. */
const ATTRIBUTES_BY_BLOCK = Object.fromEntries(
	Object.entries( SHOP_SETTING_ROWS ).map( ( [ block, rows ] ) => [
		block,
		Object.fromEntries(
			rows.map( ( row ) => [
				row.attr,
				SHOP_SETTINGS_ATTRIBUTES[ row.attr ],
			] )
		),
	] )
);

/** Guard against double registration (a CJS + ESM double-load would register every filter twice). */
if ( ! window.__sgsShopSettingsRegistered ) {
	window.__sgsShopSettingsRegistered = true;

	addFilter(
		'blocks.registerBlockType',
		'sgs/shop-settings/attributes',
		( settings, name ) => {
			if ( ! ATTRIBUTES_BY_BLOCK[ name ] ) {
				return settings;
			}
			return {
				...settings,
				attributes: {
					...settings.attributes,
					...ATTRIBUTES_BY_BLOCK[ name ],
				},
			};
		}
	);

	const withShopSettingsControls = createHigherOrderComponent(
		( BlockEdit ) => ( props ) => {
			if ( ! ATTRIBUTES_BY_BLOCK[ props.name ] ) {
				return <BlockEdit { ...props } />;
			}
			return (
				<>
					<BlockEdit { ...props } />
					<InspectorControls>
						<ShopSettingPanels
							name={ props.name }
							attributes={ props.attributes }
							setAttributes={ props.setAttributes }
						/>
					</InspectorControls>
				</>
			);
		},
		'withShopSettingsControls'
	);

	addFilter(
		'editor.BlockEdit',
		'sgs/shop-settings/controls',
		withShopSettingsControls
	);
} // end guard: window.__sgsShopSettingsRegistered
