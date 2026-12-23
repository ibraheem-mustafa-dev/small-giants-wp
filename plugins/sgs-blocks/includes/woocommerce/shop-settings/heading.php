<?php
/**
 * A shop listing's heading follows what the shopper picked (sgs/heading's "Shop heading" settings, settings.json).
 *
 * On the shop, a term's own page and a product search, a heading that holds either setting prints, in this order:
 *   1. the name of the one chosen term of the first filter in `sgsShopHeadingFilters` that has exactly one;
 *   2. the words `sgsShopHeadingNames` saves under the address's `sgs_heading` key;
 *   3. its own words.
 * A filter's chosen terms come from the address parameter WooCommerce reads for that taxonomy (`?brands=`,
 * `?filter_<attribute>=`) and from the term page being viewed. Text from the address is never printed: only a term's own
 * name or saved words. The heading is an Interactivity API router region, so a product filter that navigates without a
 * reload replaces it with the new address's heading. A heading with neither setting is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/** The address parameter that picks a saved heading. Prefixed so neither WordPress nor WooCommerce reads it. */
const SGS_SHOP_HEADING_PARAM = 'sgs_heading';

/**
 * The address parameter WooCommerce's product filters read for each taxonomy.
 *
 * @return array<string, string> Taxonomy name => parameter name.
 */
function sgs_shop_heading_params(): array {
	$params = array();
	$class  = 'Automattic\WooCommerce\Internal\ProductFilters\Params';
	if ( function_exists( 'wc_get_container' ) && class_exists( $class ) ) {
		$service = wc_get_container()->get( $class );
		$params  = (array) $service->get_param( 'taxonomy' );
		foreach ( (array) $service->get_param( 'attribute' ) as $slug => $param ) {
			$params[ 'pa_' . $slug ] = $param;
		}
	}
	return $params;
}

/**
 * The parameter for one taxonomy when WooCommerce's map is not there to ask: its attribute and brand conventions.
 *
 * @param string                $taxonomy Taxonomy name.
 * @param array<string, string> $params   WooCommerce's map.
 * @return string
 */
function sgs_shop_heading_param( string $taxonomy, array $params ): string {
	if ( isset( $params[ $taxonomy ] ) ) {
		return (string) $params[ $taxonomy ];
	}
	$built_in = array(
		'product_cat'   => 'categories',
		'product_tag'   => 'tags',
		'product_brand' => 'brands',
	);
	return $built_in[ $taxonomy ] ?? 'filter_' . preg_replace( '/^pa_/', '', $taxonomy );
}

/**
 * The names of a taxonomy's chosen terms: those the address's filter parameter lists, and the term whose page this is.
 *
 * @param string                $taxonomy Taxonomy name.
 * @param array<string, string> $params   WooCommerce's parameter map.
 * @return string[] Names of the terms that exist, each once.
 */
function sgs_shop_heading_chosen( string $taxonomy, array $params ): array {
	$param = sgs_shop_heading_param( $taxonomy, $params );
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput -- a read-only public filter address; each slug is sanitised below.
	$value = isset( $_GET[ $param ] ) && is_string( $_GET[ $param ] ) ? wp_unslash( $_GET[ $param ] ) : '';
	$slugs = explode( ',', $value );
	if ( function_exists( 'is_product_taxonomy' ) && is_product_taxonomy() ) {
		$queried = get_queried_object();
		if ( $taxonomy === ( $queried->taxonomy ?? '' ) ) {
			$slugs[] = (string) $queried->slug;
		}
	}
	$names = array();
	foreach ( array_unique( array_filter( array_map( 'sanitize_title', $slugs ) ) ) as $slug ) {
		$term = get_term_by( 'slug', $slug, $taxonomy );
		if ( $term ) {
			$names[] = (string) $term->name;
		}
	}
	return $names;
}

/**
 * The words the address's heading key picks from the saved rows.
 *
 * @param mixed $rows Saved rows of `value` (the key) and `label` (the words).
 * @return string The words, or '' when the address names no saved key.
 */
function sgs_shop_heading_named( $rows ): string {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput -- only compared with the saved keys, never printed.
	$key = isset( $_GET[ SGS_SHOP_HEADING_PARAM ] ) && is_string( $_GET[ SGS_SHOP_HEADING_PARAM ] ) ? sanitize_title( wp_unslash( $_GET[ SGS_SHOP_HEADING_PARAM ] ) ) : '';
	if ( '' === $key || ! is_array( $rows ) ) {
		return '';
	}
	foreach ( $rows as $row ) {
		if ( is_array( $row ) && sanitize_title( (string) ( $row['value'] ?? '' ) ) === $key ) {
			return trim( (string) ( $row['label'] ?? '' ) );
		}
	}
	return '';
}

/**
 * Whether this page printed a heading that reads the address's heading key (asked by the canonical printer).
 *
 * @param bool $mark True records that it did.
 * @return bool
 */
function sgs_shop_heading_reads_key( bool $mark = false ): bool {
	static $reads = false;
	$reads = $reads || $mark;
	return $reads;
}

/**
 * What a heading with a shop setting prints on a shop listing.
 *
 * @param array<string, mixed> $attributes The sgs/heading block's attributes.
 * @return string|null The words that replace the heading's own ('' keeps them), or null when the heading has neither
 *                     setting or this request is no shop listing.
 */
function sgs_shop_heading( array $attributes ): ?string {
	$filters = is_array( $attributes['sgsShopHeadingFilters'] ?? null ) ? $attributes['sgsShopHeadingFilters'] : array();
	$rows    = is_array( $attributes['sgsShopHeadingNames'] ?? null ) ? $attributes['sgsShopHeadingNames'] : array();
	$listing = function_exists( 'is_shop' ) && ( is_shop() || is_product_taxonomy() );
	if ( ! $listing || ( ! $filters && ! $rows ) ) {
		return null;
	}
	if ( $rows ) {
		sgs_shop_heading_reads_key( true );
	}
	$params = sgs_shop_heading_params();
	foreach ( $filters as $taxonomy ) {
		$chosen = is_string( $taxonomy ) && '' !== $taxonomy ? sgs_shop_heading_chosen( $taxonomy, $params ) : array();
		if ( 1 === count( $chosen ) ) {
			// A term's name is stored entity-encoded; the block escapes what it prints.
			return html_entity_decode( $chosen[0], ENT_QUOTES, 'UTF-8' );
		}
	}
	return sgs_shop_heading_named( $rows );
}

/**
 * An address carrying the heading key is the same listing as the one without it, so it names that one as canonical.
 * Block themes render the template before `wp_head`, so the heading has run by now. An SEO plugin owns the tag when one
 * is active.
 *
 * @return void
 */
function sgs_shop_heading_canonical(): void {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- presence only.
	if ( ! isset( $_GET[ SGS_SHOP_HEADING_PARAM ] ) || ! sgs_shop_heading_reads_key() || defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) ) {
		return;
	}
	$address = remove_query_arg( SGS_SHOP_HEADING_PARAM, get_pagenum_link( max( 1, (int) get_query_var( 'paged' ) ), false ) );
	echo '<link rel="canonical" href="' . esc_url( $address ) . '" />' . "\n";
}
