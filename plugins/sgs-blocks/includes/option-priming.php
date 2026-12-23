<?php
/**
 * The plugin's own settings that a shop page reads, fetched in one query.
 *
 * Each is stored without autoload (or not stored at all, on a site that never saved it), so WordPress reads it with a
 * query of its own the first time a page asks. A name no page asks for costs nothing here.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * The option names.
 *
 * @return string[]
 */
function sgs_page_view_options(): array {
	return array(
		'sgs_cart_line_summary',
		'sgs_checkout_mobile_field',
		'sgs_configurator_shipping',
		'sgs_css_output_mode',
		'sgs_css_plugin_sig',
		'sgs_floating_ui_back_to_top_enabled',
		'sgs_floating_ui_reading_progress_enabled',
		'sgs_footer_rules',
		'sgs_gift_card_settings',
		'sgs_header_rules',
		'sgs_motion_settings',
		'sgs_touch_hover',
		'sgs_turnstile_site_key',
		'sgs_wishlist_features',
	);
}

/**
 * Fetch them together, before anything asks for one.
 *
 * @return void
 */
function sgs_prime_page_view_options(): void {
	wp_prime_option_caches( sgs_page_view_options() );
}
add_action( 'plugins_loaded', __NAMESPACE__ . '\\sgs_prime_page_view_options', 0 );
