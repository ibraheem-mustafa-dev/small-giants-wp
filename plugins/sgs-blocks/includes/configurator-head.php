<?php
/**
 * Configurator <head> emitter — ProductGroup+hasVariant JSON-LD (E1),
 * canonical (E2), Open Graph (E3).
 *
 * WHY a wp_head hook (in includes/), not an include inside product-card/render.php:
 *  - Open Graph + canonical MUST be emitted in <head>. A block's render.php runs
 *    during `the_content`, AFTER <head> has already been sent — too late.
 *  - Keeping it here ALSO keeps schema/OG/canonical entirely OFF the shared
 *    product-card/render.php, which the Cluster-A visible units edit serially
 *    (the concurrency-safety goal from the Spec 27 Phase 2 plan).
 *  - It lives in includes/ (not src/) because it is plugin infrastructure, not a
 *    block render template — src/ is not deployed and webpack only copies render.php.
 *
 * SEC-9 detect-and-defer: when an SEO plugin (Yoast / RankMath) is active it
 * already emits product OG + canonical, so SGS does NOT duplicate those. SGS still
 * adds the per-variation ProductGroup JSON-LD (which those plugins do not produce
 * for SGS's configurator).
 *
 * STEP 0 = SCAFFOLD ONLY. This detects a bound (wc-product) configurator on the
 * current page and emits a marker comment proving the hook fires here and nowhere
 * else. FR-27-E1/E2/E3 replace the marker with real JSON-LD / canonical / OG and
 * read every commerce value from Product_Manifest::build() (SEC-1, single source
 * of truth) at the inc-VAT display price (SEC-2).
 *
 * Self-contained (its own block walker) so it carries no dependency on any other
 * include (lesson: a shared helper must require its own deps).
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Collect bound (wc-product) configurator product IDs from a parsed-block tree.
 *
 * @param array $blocks Parsed blocks (parse_blocks() output).
 * @param int[] $ids    Accumulator (by reference).
 * @return void
 */
function sgs_collect_bound_configurator_ids( array $blocks, array &$ids ): void {
	foreach ( $blocks as $block ) {
		if ( 'sgs/product-card' === ( $block['blockName'] ?? '' )
			&& 'wc-product' === ( $block['attrs']['sourceMode'] ?? '' )
			&& empty( $block['attrs']['linkedProductKind'] ) ) {
			$product_id = \absint( $block['attrs']['productId'] ?? 0 );
			if ( $product_id > 0 ) {
				$ids[] = $product_id;
			}
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			sgs_collect_bound_configurator_ids( $block['innerBlocks'], $ids );
		}
	}
}

/**
 * Unique bound configurator product IDs in the current singular view.
 *
 * @return int[] Empty when not singular or no bound configurator present.
 */
function sgs_get_bound_configurator_product_ids(): array {
	$queried = \get_queried_object();
	$post    = $queried instanceof \WP_Post ? $queried : null;

	if ( ! $post || ! \has_block( 'sgs/product-card', $post ) ) {
		return array();
	}

	$ids = array();
	sgs_collect_bound_configurator_ids( \parse_blocks( $post->post_content ), $ids );

	// SEC: gate — filter before returning so draft/private/hidden products
	// never reach the ProductGroup JSON-LD or OG price emit.
	// Leak class: non-public products' URLs/prices in public schema + OG tags.
	require_once __DIR__ . '/class-product-item-list.php';
	$ids = array_values(
		array_filter(
			array_unique( $ids ),
			static function ( int $id ): bool {
				return \SGS\Blocks\Product_Item_List::is_publicly_listable( $id );
			}
		)
	);

	return $ids;
}

/**
 * Whether an SEO plugin owns OG/canonical/sitemap on this site (SEC-9).
 *
 * Presence of any recognised SEO plugin ({@see \SGS\Blocks\Org_Website_Schema::seo_plugin_active()}),
 * so the product Open Graph tags are never printed twice. It governs only the
 * Open Graph deferral: the Organisation/WebSite data follows
 * {@see \SGS\Blocks\Org_Website_Schema::seo_plugin_owns_schema()}, and the
 * ProductGroup data is always printed.
 *
 * @return bool
 */
function sgs_configurator_seo_plugin_active(): bool {
	return \defined( 'WPSEO_VERSION' )
		|| \class_exists( 'RankMath' )
		|| \defined( 'RANK_MATH_VERSION' )
		|| ( \class_exists( '\SGS\Blocks\Org_Website_Schema' ) && \SGS\Blocks\Org_Website_Schema::seo_plugin_active() );
}

/**
 * Emit the configurator <head> tags. Hooked at priority 11 so it runs just after
 * core/SEO-plugin <head> output.
 *
 * @return void
 */
function sgs_configurator_emit_head(): void {
	$product_ids = sgs_get_bound_configurator_product_ids();
	if ( empty( $product_ids ) ) {
		return;
	}

	// Debug marker (kept): proves the hook fired here and shows the SEO-plugin
	// ownership state. FR-27-E2 adds the canonical; FR-27-E3 adds OG — those defer
	// to an active SEO plugin (SEC-9). The ProductGroup JSON-LD below does NOT
	// defer: variant-level schema is the thing SGS uniquely adds that Yoast /
	// RankMath do not produce for the configurator.
	\printf(
		"\n<!-- sgs-configurator-head: %s (%d bound product%s) -->\n",
		\esc_html( sgs_configurator_seo_plugin_active() ? 'seo-plugin-active' : 'sgs-owned' ),
		\count( $product_ids ),
		1 === \count( $product_ids ) ? '' : 's'
	);

	// FR-27-E1 — ProductGroup + hasVariant JSON-LD, one per bound product. The
	// returned string is already wp_json_encode'd with HEX flags + size-capped
	// (SEC-3); echo it verbatim. Reads commerce data only from the manifest (SEC-1)
	// at the inc-VAT price (SEC-2). NOT guarded by SEC-9: the ProductGroup schema
	// is the thing Yoast / RankMath do NOT produce for the configurator, so SGS
	// always emits it.
	//
	// SINGLE-PRODUCT-FOCUS GATE: Google awards product rich results only to
	// pages that "focus on a single product" (research:
	// workspace/memory/research/2026-06-10-product-card-block-schema.md).
	// A page surfacing MULTIPLE distinct products (e.g. the canary test page:
	// 4 distinct products) must NOT carry a ProductGroup node. WC product
	// pages (is_product()) are single-product by definition — cheap guard
	// first, no walk. Otherwise count DISTINCT connected product IDs via
	// Product_Item_List's shared walker (cards + wc-product grids; never
	// re-implement the walk — duplicated-calculation-drifts) and emit ONLY
	// when exactly ONE is connected. Nothing else changes when 2+ (marker
	// comment + OG section above/below are untouched).
	$sgs_single_product_focus = \function_exists( 'is_product' ) && \is_product();
	if ( ! $sgs_single_product_focus ) {
		require_once __DIR__ . '/class-product-item-list.php';
		$sgs_page_products        = Product_Item_List::collect_page_product_ids();
		$sgs_single_product_focus = 1 === \count( $sgs_page_products['ids'] );
	}

	// A product page's own schema comes from Product_Page_Schema (the queried product,
	// whatever block shows it), so this loop covers pages that are not a product page.
	if ( $sgs_single_product_focus && ! ( \function_exists( 'is_product' ) && \is_product() ) ) {
		require_once __DIR__ . '/class-product-schema.php';
		foreach ( $product_ids as $product_id ) {
			echo Product_Schema::build_script( $product_id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- pre-encoded ld+json (wp_json_encode HEX flags), not HTML.
		}
	}

	// FR-27-E3 — Open Graph product meta tags.
	// SEC-9 detect-and-defer: an active Yoast / RankMath already emits product OG;
	// duplicating it causes validation warnings and confuses crawlers. Emit OG ONLY
	// when no SEO plugin is active. The JSON-LD block above is intentionally OUTSIDE
	// this guard — that is the thing the SEO plugins do not produce.
	// One set of sharing tags a page: a product page's own product, or the one product a page is about. A page showing
	// several products is shared as itself, with the theme's tags.
	$sgs_og_id = 0;
	if ( \function_exists( 'is_product' ) && \is_product() ) {
		$sgs_og_id = \in_array( (int) \get_queried_object_id(), $product_ids, true ) ? (int) \get_queried_object_id() : 0;
	} elseif ( $sgs_single_product_focus ) {
		$sgs_og_id = (int) \reset( $product_ids );
	}

	if ( $sgs_og_id > 0 && ! sgs_configurator_seo_plugin_active() ) {
		// Manifest class carries its own require_once; safe to call here.
		require_once __DIR__ . '/class-product-manifest.php';

		sgs_emit_og_tags( $sgs_og_id );
	}
}

/**
 * Emit Open Graph meta tags for a single bound product (FR-27-E3 / SEC-9).
 *
 * Price values come exclusively from Product_Manifest::build() (SEC-1/SEC-2).
 * Product name / description / permalink are read via wc_get_product() — the
 * manifest does not cache those, and they are not commerce values.
 *
 * Called only when ! sgs_configurator_seo_plugin_active() (SEC-9 guard applied
 * by the caller, sgs_configurator_emit_head()).
 *
 * @param int $product_id WC variable product ID.
 * @return void
 */
function sgs_emit_og_tags( int $product_id ): void {
	if ( ! \function_exists( 'wc_get_product' ) ) {
		return;
	}

	// SEC-1: all commerce values (price/stock/image) come from the manifest.
	// wc_get_product() is used below for name/description/permalink ONLY.
	$manifest = Product_Manifest::build( $product_id );
	if ( null === $manifest || empty( $manifest['combos'] ) || '' === $manifest['defaultKey'] ) {
		return;
	}

	$default_key = $manifest['defaultKey'];
	if ( ! isset( $manifest['combos'][ $default_key ] ) ) {
		return;
	}
	$combo = $manifest['combos'][ $default_key ];

	// Safety: combo must carry a usable incMinor (numeric) for the price tag.
	if ( ! isset( $combo['incMinor'] ) || ! \is_numeric( $combo['incMinor'] ) ) {
		return;
	}

	// Parent product — name / description / permalink only (NOT price; SEC-1).
	$product = \wc_get_product( $product_id );
	if ( ! $product ) {
		return;
	}

	$decimals = (int) $manifest['decimals'];

	// SEC-2: inc-VAT price from the manifest's incMinor field — never
	// wc_get_price_to_display / wc_get_price_including_tax / get_children.
	$price_string = \number_format(
		(int) $combo['incMinor'] / ( 10 ** $decimals ),
		$decimals,
		'.',
		''
	);

	$currency  = \get_woocommerce_currency();
	$permalink = (string) \get_permalink( $product_id );
	$site_name = \get_bloginfo( 'name' );

	// Tells the theme's sharing tags (priority 12) that this page already has its set.
	\do_action( 'sgs_share_tags_printed' );

	\printf( "<meta name=\"twitter:card\" content=\"summary_large_image\" />\n" );

	// og:type — always 'product' for a WC variable product.
	\printf( "<meta property=\"og:type\" content=\"%s\" />\n", \esc_attr( 'product' ) );

	// og:title — product name.
	\printf(
		"<meta property=\"og:title\" content=\"%s\" />\n",
		\esc_attr( \wp_strip_all_tags( $product->get_name() ) )
	);

	// og:description — short description → skip if empty.
	$description = \trim( \wp_strip_all_tags( $product->get_short_description() ) );
	if ( '' !== $description ) {
		\printf(
			"<meta property=\"og:description\" content=\"%s\" />\n",
			\esc_attr( $description )
		);
	}

	// og:url — product permalink.
	\printf(
		"<meta property=\"og:url\" content=\"%s\" />\n",
		\esc_url( $permalink )
	);

	// og:image — default combo's large format-safe copy (imageFull), else its thumbnail, from the manifest (SEC-1); skip if empty.
	$image_url = (string) ( '' !== (string) ( $combo['imageFull'] ?? '' ) ? $combo['imageFull'] : ( $combo['imageUrl'] ?? '' ) );
	if ( '' !== $image_url ) {
		\printf(
			"<meta property=\"og:image\" content=\"%s\" />\n",
			\esc_url( $image_url )
		);
	}

	// og:site_name — blog name.
	\printf(
		"<meta property=\"og:site_name\" content=\"%s\" />\n",
		\esc_attr( $site_name )
	);

	// product:price:amount — inc-VAT display price (SEC-2).
	\printf(
		"<meta property=\"product:price:amount\" content=\"%s\" />\n",
		\esc_attr( $price_string )
	);

	// product:price:currency — WooCommerce store currency.
	\printf(
		"<meta property=\"product:price:currency\" content=\"%s\" />\n",
		\esc_attr( $currency )
	);

	// product:availability — instock / outofstock from manifest combo (SEC-1).
	$availability = ! empty( $combo['inStock'] ) ? 'instock' : 'outofstock';
	\printf(
		"<meta property=\"product:availability\" content=\"%s\" />\n",
		\esc_attr( $availability )
	);
}

\add_action( 'wp_head', __NAMESPACE__ . '\\sgs_configurator_emit_head', 11 );
