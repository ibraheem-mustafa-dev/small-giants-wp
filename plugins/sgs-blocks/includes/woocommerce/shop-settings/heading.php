<?php
/**
 * A shop listing's heading, and the line of text beside it, follow what the shopper picked (the "Shop heading" settings of
 * sgs/heading and sgs/label, settings.json).
 *
 * A listing is the shop, a term's own page, a product search, or a page that holds its own filtered product list (a
 * product collection beside product filters). There a heading that holds either setting prints, in this order:
 *   1. for the first filter in `sgsShopHeadingFilters` that has exactly one chosen term, that row's words round the term
 *      ({term} its name, {term_lower} its name in small letters), or the name alone when the row has no words. A row is a
 *      taxonomy name, or `taxonomy` and `words`;
 *   2. the words `sgsShopHeadingNames` saves under the address's `sgs_heading` key;
 *   3. its own words.
 * A filter's chosen terms come from the address parameter WooCommerce reads for that taxonomy (`?brands=`,
 * `?filter_<attribute>=`) and from the term page being viewed. Text from the address is never printed: only a term's own
 * name or saved words.
 *
 * A line (sgs/label) holding `sgsShopLineFilters`, rows of `taxonomy` and `words`, shows the words of the first listed
 * filter that has exactly one chosen term: the same rule that names the heading, when both hold the same filters in the
 * same order. Empty words, or no such filter, keep the line's own words.
 *
 * On a listing, {count} in that heading's words, in any heading or in a button's label is the number of results; beside it,
 * {s} is the plural "s", left off for one result ("{count} gift{s}").
 *
 * Both blocks, and a counting button, are Interactivity API router regions, so a product filter that navigates without a reload replaces them
 * with the new address's words. A block with none of these settings is untouched.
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
	$reads        = $reads || $mark;
	return $reads;
}

/**
 * Whether this request is a shop listing: the shop, a product search, a term's own page or a page with its own filtered
 * product list.
 *
 * @return bool
 */
function sgs_shop_heading_listing(): bool {
	return function_exists( 'is_shop' ) && ( is_shop() || is_product_taxonomy() || null !== sgs_shop_heading_page_list() );
}

/**
 * The filtered product list the requested page itself holds: its first product collection, when it also has product
 * filters.
 *
 * @return array<string, mixed>|null The parsed product collection block, or null when the page holds no filtered list.
 */
function sgs_shop_heading_page_list(): ?array {
	static $found = array();
	if ( ! function_exists( 'is_singular' ) || ! function_exists( 'has_block' ) || ! function_exists( 'parse_blocks' ) || ! is_singular() ) {
		return null;
	}
	$page = get_queried_object();
	if ( ! $page || empty( $page->post_content ) || ! has_block( 'woocommerce/product-filters', $page->post_content ) ) {
		return null;
	}
	$content = (string) $page->post_content;
	if ( ! array_key_exists( $content, $found ) ) {
		$found[ $content ] = sgs_shop_heading_find_block( parse_blocks( $content ), 'woocommerce/product-collection' );
	}
	return $found[ $content ];
}

/**
 * The first block of a name, at any depth.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param string                           $name   Block name.
 * @return array<string, mixed>|null
 */
function sgs_shop_heading_find_block( array $blocks, string $name ): ?array {
	foreach ( $blocks as $block ) {
		if ( ( $block['blockName'] ?? '' ) === $name ) {
			return $block;
		}
		$inner = sgs_shop_heading_find_block( $block['innerBlocks'] ?? array(), $name );
		if ( null !== $inner ) {
			return $inner;
		}
	}
	return null;
}

/**
 * How many results the listing has, with the shopper's filters applied: the page's own list, built the way WooCommerce
 * builds it, or the request's own query on the shop.
 *
 * @return int
 */
function sgs_shop_heading_count(): int {
	global $wp_query;
	static $counts = array();
	$list          = sgs_shop_heading_page_list();
	if ( null === $list || ! empty( $list['attrs']['query']['inherit'] ) || ! function_exists( 'build_query_vars_from_query_block' ) ) {
		return (int) ( $wp_query->found_posts ?? 0 );
	}
	$key = md5( (string) wp_json_encode( $list['attrs'] ?? array() ) );
	if ( ! isset( $counts[ $key ] ) ) {
		// The collection's product template is what WooCommerce runs the query for; its context is the collection's settings.
		$template               = new \WP_Block(
			array(
				'blockName'    => 'woocommerce/product-template',
				'attrs'        => array(),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			$list['attrs'] ?? array()
		);
		$args                   = build_query_vars_from_query_block( $template, 1 );
		$args['fields']         = 'ids';
		$args['posts_per_page'] = 1;
		$args['no_found_rows']  = false;
		$counts[ $key ]         = (int) ( new \WP_Query( $args ) )->found_posts;
	}
	return $counts[ $key ];
}

/**
 * Words with {count} replaced by the number of results, and {s} by "s" unless there is exactly one.
 *
 * @param string $text The words.
 * @return string|null The counted words, or null when they hold no {count} or this request is no listing.
 */
function sgs_shop_heading_counted( string $text ): ?string {
	if ( false === strpos( $text, '{count}' ) || ! sgs_shop_heading_listing() ) {
		return null;
	}
	require_once dirname( __DIR__, 2 ) . '/accordion-filter.php';
	$count = sgs_shop_heading_count();
	return \sgs_accordion_filter_count_text( str_replace( '{s}', 1 === $count ? '' : 's', $text ), $count );
}

/**
 * The first listed filter with exactly one chosen term.
 *
 * @param array<int, mixed> $taxonomies Taxonomy names, in order of priority.
 * @return array{0: int, 1: string}|null Its place in the list and the chosen term's name, or null when no filter has one.
 */
function sgs_shop_heading_first( array $taxonomies ): ?array {
	$params = sgs_shop_heading_params();
	foreach ( $taxonomies as $place => $taxonomy ) {
		$chosen = is_string( $taxonomy ) && '' !== $taxonomy ? sgs_shop_heading_chosen( $taxonomy, $params ) : array();
		if ( 1 === count( $chosen ) ) {
			return array( (int) $place, $chosen[0] );
		}
	}
	return null;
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
	if ( ! sgs_shop_heading_listing() || ( ! $filters && ! $rows ) ) {
		return null;
	}
	if ( $rows ) {
		sgs_shop_heading_reads_key( true );
	}
	$filters = array_values( $filters );
	$found   = sgs_shop_heading_first(
		array_map(
			static fn( $row ) => is_array( $row ) ? ( $row['taxonomy'] ?? '' ) : $row,
			$filters
		)
	);
	if ( ! $found ) {
		return sgs_shop_heading_named( $rows );
	}
	// A term's name is stored entity-encoded; the block escapes what it prints.
	$name  = html_entity_decode( $found[1], ENT_QUOTES, 'UTF-8' );
	$words = is_array( $filters[ $found[0] ] ) ? trim( (string) ( $filters[ $found[0] ]['words'] ?? '' ) ) : '';
	if ( '' === $words ) {
		return $name;
	}
	return strtr(
		$words,
		array(
			'{term}'       => $name,
			'{term_lower}' => function_exists( 'mb_strtolower' ) ? mb_strtolower( $name, 'UTF-8' ) : strtolower( $name ),
		)
	);
}

/**
 * What a line with the shop setting prints on a shop listing.
 *
 * @param array<string, mixed> $attributes The sgs/label block's attributes.
 * @return string|null The words that replace the line's own ('' keeps them), or null when the line has no setting or this
 *                     request is no shop listing.
 */
function sgs_shop_line( array $attributes ): ?string {
	$rows = is_array( $attributes['sgsShopLineFilters'] ?? null ) ? array_values( $attributes['sgsShopLineFilters'] ) : array();
	if ( ! $rows || ! sgs_shop_heading_listing() ) {
		return null;
	}
	$found = sgs_shop_heading_first(
		array_map(
			static fn( $row ) => is_array( $row ) ? ( $row['taxonomy'] ?? '' ) : '',
			$rows
		)
	);
	return $found ? trim( (string) ( $rows[ $found[0] ]['words'] ?? '' ) ) : '';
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
