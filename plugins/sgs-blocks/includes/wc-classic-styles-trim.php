<?php
/**
 * WooCommerce's classic stylesheets, trimmed on shop archives and product pages built from blocks.
 *
 * WooCommerce loads four classic stylesheets on every shop page (`woocommerce-general`, `woocommerce-layout`,
 * `woocommerce-smallscreen` and `woocommerce-blocktheme`, about 130 KB). A page built from blocks with no classic markup
 * (`sgs_wc_page_is_block_built()`) uses a handful of their rules: CSS coverage on a live shop's shop and
 * product pages at 375 and 1440 px matched the screen-reader helper, the sort dropdown's placement, image sizing inside
 * the WooCommerce body class and form label spacing, plus `:root` colour variables that only classic markup reads.
 *
 * On such a page the `woocommerce-general` handle is pointed at `assets/css/wc-classic-kept.css` (the general and layout
 * rules that match, printed in their place, since the two files print side by side), `woocommerce-blocktheme` at
 * `assets/css/wc-blocktheme-kept.css` (its two rules, printed where it printed, before the theme's sheets), and
 * `woocommerce-layout` and `woocommerce-smallscreen` are dropped. Every kept rule keeps its position in the cascade, so
 * nothing that won or lost against it before changes. Cart, checkout, account pages, pages holding classic markup and
 * pages that are not shop pages are untouched (the last already drop all four: `sgs_dequeue_wc_styles_off_wc_pages()`).
 *
 * The `sgs_trim_wc_classic_styles_on_block_shop` filter (default true) turns it off without a redeploy.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Point a registered stylesheet handle at one of the plugin's own files, keeping its place in the print order.
 *
 * @param string $handle   The registered handle.
 * @param string $relative The plugin-relative path of the replacement file.
 * @return bool Whether the handle now points at the file.
 */
function sgs_point_style_at_plugin_file( string $handle, string $relative ): bool {
	$styles = wp_styles();
	$path   = SGS_BLOCKS_PATH . $relative;
	if ( ! isset( $styles->registered[ $handle ] ) || ! is_file( $path ) ) {
		return false;
	}

	$styles->registered[ $handle ]->src   = SGS_BLOCKS_URL . $relative;
	$styles->registered[ $handle ]->ver   = (string) filemtime( $path );
	$styles->registered[ $handle ]->extra = array_diff_key( $styles->registered[ $handle ]->extra, array_flip( array( 'rtl', 'suffix' ) ) );
	$styles->add_data( $handle, 'path', $path );
	return true;
}

/**
 * Whether this is a shop archive, product taxonomy archive or single product that a block template printed with no
 * classic WooCommerce markup.
 *
 * A block template that holds only SGS blocks (a product page built from `sgs/buybox`) renders no `woocommerce/*` block,
 * so `sgs_wc_page_runs_without_classic_scripts()` (which reads "no WooCommerce block" as "a classic PHP template printed
 * the page", and gates the script stripping) would leave it out. WordPress records the block template it rendered in
 * `$_wp_current_template_content`, which a classic PHP template never sets, and a WooCommerce block that prints classic
 * markup (the legacy template, a shortcode) marks `sgs_wc_classic_markup_rendered()`. The site-wide store notice is styled
 * by `woocommerce-general`, so a page showing it keeps the classic sheets.
 *
 * @return bool
 */
function sgs_wc_page_is_block_built(): bool {
	if ( ! function_exists( 'is_woocommerce' ) || ! wp_is_block_theme() ) {
		return false;
	}
	if ( ! is_woocommerce() || is_cart() || is_checkout() || is_account_page() ) {
		return false;
	}
	if ( function_exists( 'is_store_notice_showing' ) && is_store_notice_showing() ) {
		return false;
	}
	if ( empty( $GLOBALS['_wp_current_template_content'] ) ) {
		return false;
	}

	return ! ( function_exists( __NAMESPACE__ . '\\sgs_wc_classic_markup_rendered' ) && sgs_wc_classic_markup_rendered() );
}

/**
 * Trim WooCommerce's classic stylesheets to the rules a block-built shop archive or product page uses.
 *
 * Hooked at `wp_enqueue_scripts` priority 99, after WooCommerce and everything else has enqueued.
 *
 * @return void
 */
function sgs_trim_wc_classic_styles_on_block_shop(): void {
	if ( ! apply_filters( 'sgs_trim_wc_classic_styles_on_block_shop', true ) ) {
		return;
	}
	if ( ! sgs_wc_page_is_block_built() ) {
		return;
	}

	if ( wp_style_is( 'woocommerce-general', 'enqueued' ) ) {
		sgs_point_style_at_plugin_file( 'woocommerce-general', 'assets/css/wc-classic-kept.css' );
	}
	if ( wp_style_is( 'woocommerce-blocktheme', 'enqueued' ) ) {
		sgs_point_style_at_plugin_file( 'woocommerce-blocktheme', 'assets/css/wc-blocktheme-kept.css' );
	}
	wp_dequeue_style( 'woocommerce-layout' );
	wp_dequeue_style( 'woocommerce-smallscreen' );
}

add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\\sgs_trim_wc_classic_styles_on_block_shop', 99 );
