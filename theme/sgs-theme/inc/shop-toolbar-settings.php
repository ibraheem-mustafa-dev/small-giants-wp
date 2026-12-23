<?php
/**
 * Shop toolbar and filter-panel settings the theme reads from the shop template's
 * blocks: the result count's wording, the sort menu's options and labels, and the
 * colour swatches' stylesheet.
 *
 * Kept apart from inc/shop-filters-settings.php, which is near its size cap.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

/**
 * The sort menu's longest label as a custom property woocommerce.css reads (the joined sort button is as wide as its list).
 * The filter column's width, the gap beside it and the sticky gap are painted by the shop layout containers (the
 * sgs-blocks plugin, includes/woocommerce/shop-settings/css.php).
 *
 * @return void
 */
function output_shop_layout_style(): void {
	if ( ! wp_style_is( 'sgs-woocommerce', 'enqueued' ) ) {
		return;
	}
	$longest = shop_sort_longest_label();
	if ( $longest > 0 ) {
		wp_add_inline_style( 'sgs-woocommerce', ':root{--sgs-shop-sort-chars:' . $longest . ';}' );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\output_shop_layout_style', 20 );

/**
 * The character count of the longest label in the site's own sort menu
 * (`sgs_shop_sort_menu`), or 0 when the site keeps WooCommerce's menu. The
 * joined sort button reads it to be as wide as its list and no wider.
 *
 * @return int
 */
function shop_sort_longest_label(): int {
	$menu = trim( (string) shop_block_setting( 'sgs_shop_sort_menu', '' ) );
	if ( '' === $menu ) {
		return 0;
	}
	$longest = 0;
	foreach ( preg_split( '/\r\n|\r|\n/', $menu ) as $line ) {
		$parts = array_map( 'trim', explode( '|', $line, 2 ) );
		if ( 2 === count( $parts ) && '' !== $parts[1] ) {
			$length  = function_exists( 'mb_strlen' ) ? mb_strlen( $parts[1] ) : strlen( $parts[1] );
			$longest = max( $longest, $length );
		}
	}
	return $longest;
}

/**
 * Rebuild the sort menu from `sgs_shop_sort_menu`: its lines set which of the
 * available options show, in what order, under what label. Runs after the
 * custom options are added (priority 10), so they can be listed too.
 *
 * @param array<string,string> $options Available orderby value => label.
 * @return array<string,string>
 */
function apply_shop_sort_menu( array $options ): array {
	$menu = trim( (string) shop_block_setting( 'sgs_shop_sort_menu', '' ) );
	if ( '' === $menu ) {
		return $options;
	}
	$out = array();
	foreach ( preg_split( '/\r\n|\r|\n/', $menu ) as $line ) {
		$parts = array_map( 'trim', explode( '|', $line, 2 ) );
		if ( 2 === count( $parts ) && isset( $options[ $parts[0] ] ) && '' !== $parts[1] ) {
			$out[ $parts[0] ] = $parts[1];
		}
	}
	return $out ? $out : $options;
}
add_filter( 'woocommerce_catalog_orderby', __NAMESPACE__ . '\apply_shop_sort_menu', 20 );
add_filter( 'woocommerce_default_catalog_orderby_options', __NAMESPACE__ . '\apply_shop_sort_menu', 20 );

/**
 * The result count in `sgs_shop_count_label`'s wording ("16 frames"). The
 * number is the loop's total, or the last number WooCommerce printed. An empty
 * shop, brand or category list, for which WooCommerce prints no line, is
 * counted too ("0 frames").
 *
 * @param string $html Rendered woocommerce/product-results-count block.
 * @return string
 */
function apply_shop_count_label( string $html ): string {
	$plural = trim( (string) shop_block_setting( 'sgs_shop_count_label', '' ) );
	if ( '' === $plural || false === strpos( $plural, '%d' ) ) {
		return $html;
	}
	$total = function_exists( 'wc_get_loop_prop' ) ? (int) wc_get_loop_prop( 'total' ) : 0;
	if ( $total <= 0 && preg_match_all( '/\d+/', wp_strip_all_tags( $html ), $m ) ) {
		$total = (int) end( $m[0] );
	}
	$single = trim( (string) shop_block_setting( 'sgs_shop_count_label_single', '' ) );
	$label  = sprintf( 1 === $total && false !== strpos( $single, '%d' ) ? $single : $plural, $total );
	if ( preg_match( '#<p\b#', $html ) ) {
		$result = preg_replace( '#(<p\b[^>]*>).*?(</p>)#s', '${1}' . esc_html( $label ) . '${2}', $html, 1 );
	} elseif ( 0 === $total && function_exists( 'is_shop' ) && ( is_shop() || is_product_taxonomy() ) ) {
		$result = preg_replace( '#</div>\s*$#', '<p class="woocommerce-result-count">' . esc_html( $label ) . '</p></div>', $html, 1 );
	} else {
		return $html;
	}
	return is_string( $result ) ? $result : $html;
}
add_filter( 'render_block_woocommerce/product-results-count', __NAMESPACE__ . '\apply_shop_count_label' );

/**
 * One rule per attribute term with a swatch colour (`_sgs_swatch_color`,
 * edited on the attribute term screen), giving its filter chip the colour a
 * swatch group (heading class sgs-filter-swatches) paints with. A stylesheet, so no
 * element carries an inline style.
 *
 * @return void
 */
function add_shop_swatch_styles(): void {
	if ( ! wp_style_is( 'sgs-woocommerce', 'enqueued' ) || ! function_exists( 'wc_get_attribute_taxonomy_names' ) ) {
		return;
	}
	$rules = array();
	foreach ( wc_get_attribute_taxonomy_names() as $taxonomy ) {
		$terms = get_terms(
			array(
				'taxonomy'   => $taxonomy,
				'hide_empty' => false,
				'meta_key'   => '_sgs_swatch_color', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- a handful of attribute terms.
			)
		);
		if ( is_wp_error( $terms ) ) {
			continue;
		}
		$attribute = substr( $taxonomy, 3 );
		foreach ( $terms as $term ) {
			$hex = sanitize_hex_color( (string) get_term_meta( $term->term_id, '_sgs_swatch_color', true ) );
			if ( $hex ) {
				$id      = 'attribute/' . $attribute . '-' . $term->slug;
				$rules[] = '#sgs-shop-filters [id="' . esc_attr( $id ) . '"]{--sgs-swatch:' . $hex . '}';
			}
		}
	}
	if ( $rules ) {
		wp_add_inline_style( 'sgs-woocommerce', implode( '', $rules ) );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\add_shop_swatch_styles', 20 );

/**
 * Load the per-group looks (sgs-shop-filters-groups.js) wherever the filter
 * drawer loads, with the search placeholder merged into its settings object.
 *
 * @return void
 */
function enqueue_shop_filter_groups(): void {
	if ( ! wp_script_is( 'sgs-shop-filters', 'enqueued' ) ) {
		return;
	}
	wp_enqueue_script(
		'sgs-shop-filters-groups',
		get_theme_file_uri( 'assets/js/sgs-shop-filters-groups.js' ),
		array( 'sgs-shop-filters' ),
		asset_version( 'assets/js/sgs-shop-filters-groups.js', wp_get_theme()->get( 'Version' ) ),
		array(
			'in_footer' => true,
			'strategy'  => 'defer',
		)
	);
	$extra = array(
		'segmentedAllLabel' => __( 'All', 'sgs-theme' ),
	);
	wp_add_inline_script(
		'sgs-shop-filters-groups',
		'window.sgsShopFilters = Object.assign( window.sgsShopFilters || {}, ' . wp_json_encode( $extra ) . ' );',
		'before'
	);
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\enqueue_shop_filter_groups', 21 );
