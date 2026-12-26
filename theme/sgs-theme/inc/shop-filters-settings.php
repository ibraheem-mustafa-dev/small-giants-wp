<?php
/**
 * SGS Shop Filters — the drawer script's settings.
 *
 * Generic, per-client configuration surface for the shop filter drawer
 * (assets/js/sgs-shop-filters.js + sgs-shop-filters-extras.js). No client
 * word, colour, price or copy is hardcoded — every value here is a neutral
 * default, and every new behaviour stays off until a client sets it.
 *
 * The settings are attributes of the shop template's blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/settings.json) and are read through `shop_block_setting()`.
 *
 * Required by functions.php next to the other inc/ files.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

require_once __DIR__ . '/shop-filters-layout-settings.php';

/**
 * Localise the shop filter drawer's JS-facing settings onto the already
 * enqueued `sgs-shop-filters` handle. Runs at a later priority than the
 * handle's own registration (functions.php::enqueue_styles, default
 * priority 10) so the handle exists by the time this fires; wp_localize_script
 * itself only requires the handle be registered/enqueued, not yet printed —
 * both scripts print in the footer, well after this runs.
 *
 * @return void
 */
function localise_shop_filter_settings(): void {
	if ( ! wp_script_is( 'sgs-shop-filters', 'enqueued' ) ) {
		return;
	}

	$settings = array(
		// The width the drawer CSS switches at too (inc/shop-filters-drawer-css.php).
		'breakpoint'    => shop_filter_drawer_breakpoint(),
		'resultCount'   => null,
		'clearLabel'    => (string) shop_block_setting( 'sgs_shop_clear_label', __( 'Clear all', 'sgs-theme' ) ),
		// A string: wp_localize_script() turns scalars into strings (false would read "").
		'stickyTrigger' => wp_validate_boolean( shop_block_setting( 'sgs_shop_sticky_trigger', true ) ) ? 'on' : 'off',
	);

	// The price group's heading names the price chosen only where its block words it.
	$price_value = (string) shop_block_setting( 'sgs_shop_price_heading_value', '' );
	if ( '' !== $price_value ) {
		$settings['priceHeadingValue'] = $price_value;
	}

	if (
		shop_block_setting( 'sgs_shop_result_count_enabled', false ) &&
		class_exists( 'WooCommerce' ) &&
		function_exists( 'rest_url' )
	) {
		/* translators: %d: number of matching products. */
		$default_label           = __( 'Show %d results', 'sgs-theme' );
		$settings['resultCount'] = array(
			'endpoint'      => rest_url( 'wc/store/v1/products' ),
			'label'         => (string) shop_block_setting( 'sgs_shop_result_count_label', $default_label ),
			// The Store API takes prices in the currency's smallest unit.
			'priceDecimals' => function_exists( 'wc_get_price_decimals' ) ? wc_get_price_decimals() : 2,
			// The count covers the products this page lists: the shop's, or on a search page the search's.
			'visibility'    => is_search() ? 'search' : 'catalog',
			'search'        => is_search() ? (string) get_search_query( false ) : '',
		);
	}

	wp_localize_script( 'sgs-shop-filters', 'sgsShopFilters', $settings );

	// The extras module reads the same object; only enqueue it where the
	// drawer itself is enqueued, as its own dependent handle.
	wp_enqueue_script(
		'sgs-shop-filters-extras',
		get_theme_file_uri( 'assets/js/sgs-shop-filters-extras.js' ),
		array( 'sgs-shop-filters' ),
		asset_version( 'assets/js/sgs-shop-filters-extras.js', wp_get_theme()->get( 'Version' ) ),
		array(
			'in_footer' => true,
			'strategy'  => 'defer',
		)
	);
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\localise_shop_filter_settings', 20 );
