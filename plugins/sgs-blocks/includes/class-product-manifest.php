<?php
/**
 * SGS Variable-Product Manifest builder (configurator U3).
 *
 * Builds the sparse live-variations manifest for a WooCommerce variable product
 * — the per-instance data the product-card seeds into `data-wp-context` so the
 * option-pickers can swap price/image/stock client-side with no per-select XHR.
 *
 * WooCommerce is the single source of truth (read-through). The manifest is a
 * short-lived read-through CACHE reconciled server-side on every render against
 * `get_date_modified()` (M-C1), NOT a durable mirror of WC commerce data.
 *
 * Kept in its own class (not in class-product-bindings.php) so each file stays
 * within the SGS 300-line limit and the security/SSR-sensitive manifest logic is
 * isolated and independently reviewable.
 *
 * @package SGS\Blocks
 * @since   1.5.0
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-configurator-meta.php';

/**
 * Class Product_Manifest
 *
 * Builds the sparse valid-combinations manifest for a WC variable product.
 */
final class Product_Manifest {

	/**
	 * The one combination key of a simple product's manifest (`build_simple()`): it has no option, so no "taxonomy:slug" key.
	 */
	public const SIMPLE_KEY = 'product';

	/**
	 * The largest original, in bytes, that structured data, Open Graph and the feed will point at (Facebook's 8 MB limit).
	 */
	private const SHARE_MAX_BYTES = 8388608;

	/**
	 * The key an axis carries in the manifest: the key WooCommerce gives the variation's own attribute.
	 *
	 * `WC_Product_Variable::get_variation_attributes()` keys a product-local attribute by its raw name ("Pack"),
	 * while every variation's `get_attributes()` (the combo keys and `defaultAxes`) keys it `sanitize_title()`d
	 * ("pack"). A global taxonomy ('pa_size') is already in that form. The add-to-cart store looks the shopper's
	 * selection up by this key, so an axis left as "Pack" found no selection and the add sent no variation list.
	 *
	 * @param string $attribute The key as get_variation_attributes() returns it.
	 * @return string
	 */
	public static function axis_key( string $attribute ): string {
		// A registered taxonomy keeps its own name (a non-Latin 'pa_' name would be percent-encoded by sanitize_title()).
		if ( \function_exists( 'taxonomy_exists' ) && \taxonomy_exists( $attribute ) ) {
			return $attribute;
		}
		return \sanitize_title( $attribute );
	}

	/**
	 * Short fingerprint of the shop's tax configuration.
	 *
	 * Folded into the manifest cache key so any tax-config change (enabling VAT,
	 * switching incl/excl display, editing a rate value or class) becomes a cache
	 * miss and forces a rebuild at the now-correct prices. Tax-config changes do
	 * NOT bump product post_modified, so the post_modified freshness probe cannot
	 * catch them on its own.
	 *
	 * @return string 12-char hash, or 'notax' when tax calculation is disabled.
	 */
	private static function tax_fingerprint(): string {
		if ( ! \function_exists( 'wc_tax_enabled' ) || ! \wc_tax_enabled() ) {
			return 'notax';
		}

		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- small rates table; this IS a cache-key freshness probe.
		$rates_hash = $wpdb->get_var(
			"SELECT MD5( GROUP_CONCAT( CONCAT_WS( '|', tax_rate_id, tax_rate, tax_rate_country, tax_rate_state, tax_rate_class ) ORDER BY tax_rate_id ) )
			 FROM {$wpdb->prefix}woocommerce_tax_rates"
		);

		$signature = \implode(
			'|',
			array(
				(string) \get_option( 'woocommerce_tax_display_shop' ),
				(string) \get_option( 'woocommerce_prices_include_tax' ),
				(string) $rates_hash,
			)
		);

		return \substr( \md5( $signature ), 0, 12 );
	}

	/**
	 * One gallery item for an attachment id: the thumbnail-strip entry.
	 *
	 * The lookup returns [ url, w, h, is_intermediate ] in one
	 * call, so dimensions need no second lookup. The entry carries the small
	 * `woocommerce_thumbnail` copy (the strip's picture) and the attachment `id`,
	 * which keys the manifest's `images` map (the main photo's sharp `src` and
	 * `srcset`, stored once per attachment).
	 *
	 * @param int $attachment_id Attachment id.
	 * @return array{id:int,url:string,w:int,h:int,alt:string}|null Null when the attachment does not resolve.
	 */
	private static function gallery_item( int $attachment_id ): ?array {
		$src = \wp_get_attachment_image_src( $attachment_id, 'woocommerce_thumbnail' );
		if ( ! $src ) {
			return null;
		}

		return array(
			'id'  => $attachment_id,
			'url' => \esc_url_raw( (string) $src[0] ),
			'w'   => (int) $src[1],
			'h'   => (int) $src[2],
			'alt' => \sanitize_text_field(
				(string) \get_post_meta( $attachment_id, '_wp_attachment_image_alt', true )
			),
		);
	}

	/**
	 * What a sharp main photo needs for one attachment: the `src` and `srcset` WordPress prints for the full size.
	 *
	 * These are the same two values `wp_get_attachment_image( $id, 'full' )` prints (the shared media renderer's
	 * file for an attachment), so the first paint and a later swap give the browser the same candidates. The
	 * `srcset` lists every resized copy (AVIF for a new upload) and the original.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return array{src:string,srcset:string,w:int,h:int}|null Null when the attachment has no file.
	 */
	private static function image_data( int $attachment_id ): ?array {
		$full = \wp_get_attachment_image_src( $attachment_id, 'full' );
		if ( ! $full ) {
			return null;
		}
		$srcset = \function_exists( 'wp_get_attachment_image_srcset' )
			? (string) \wp_get_attachment_image_srcset( $attachment_id, 'full' )
			: '';

		return array(
			'src'    => \esc_url_raw( (string) $full[0] ),
			'srcset' => $srcset,
			'w'      => (int) $full[1],
			'h'      => (int) $full[2],
		);
	}

	/**
	 * A large address of an attachment that every consumer reads: structured data, Open Graph and the product feed.
	 *
	 * The attachment's original file, because a new upload's resized copies are AVIF and some crawlers and merchant
	 * feeds do not read AVIF, while the original keeps the format it was uploaded in. An original that is itself
	 * AVIF (or another format those consumers may refuse) falls back to the largest copy in a safe format, then to
	 * the original as the last resort. An original over 8 MB (`SHARE_MAX_BYTES`) is not offered at all: the largest
	 * resized copy stands in.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return string URL, or '' when the attachment has no file.
	 */
	public static function share_url( int $attachment_id ): string {
		$safe = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp' );
		$url  = (string) \wp_get_attachment_url( $attachment_id );
		if ( '' === $url ) {
			return '';
		}
		$original_safe = \in_array( (string) \get_post_mime_type( $attachment_id ), $safe, true );
		$too_big       = $original_safe && ! self::original_within_share_limit( $attachment_id );
		if ( $original_safe && ! $too_big ) {
			return \esc_url_raw( $url );
		}
		// An original in a format crawlers may refuse (AVIF) looks for a resized copy in a safe format; one over the size
		// limit looks for a resized copy of any format, since the original itself is not offered.
		$resized = array( 'large', 'woocommerce_single' );
		foreach ( $too_big ? array() : array_merge( array( 'full' ), $resized ) as $size ) {
			$copy = \wp_get_attachment_image_src( $attachment_id, $size );
			if ( $copy && \preg_match( '/\.(jpe?g|png|gif|webp)(\?|$)/i', (string) $copy[0] ) ) {
				return \esc_url_raw( (string) $copy[0] );
			}
		}
		if ( $too_big ) {
			foreach ( $resized as $size ) {
				$copy = \wp_get_attachment_image_src( $attachment_id, $size );
				if ( $copy && ! empty( $copy[3] ) ) {
					return \esc_url_raw( (string) $copy[0] );
				}
			}
		}
		return \esc_url_raw( $url );
	}

	/**
	 * Whether the original file is small enough to hand to a crawler or a feed.
	 *
	 * Facebook refuses an Open Graph image over 8 MB, so a larger original (a heavy PNG) is not offered; the largest
	 * resized copy stands in. A size WordPress did not record is read from the file; one that cannot be read is let through.
	 *
	 * @param int $attachment_id Attachment id.
	 * @return bool
	 */
	private static function original_within_share_limit( int $attachment_id ): bool {
		$meta  = \wp_get_attachment_metadata( $attachment_id );
		$bytes = \is_array( $meta ) ? (int) ( $meta['filesize'] ?? 0 ) : 0;
		if ( $bytes <= 0 ) {
			$file  = \get_attached_file( $attachment_id );
			$bytes = \is_string( $file ) && '' !== $file && \is_readable( $file ) ? (int) \filesize( $file ) : 0;
		}
		return $bytes <= self::SHARE_MAX_BYTES;
	}

	/**
	 * One manifest combination: the price, tax parts, stock, photos, per-unit and schema fields of one buyable item (a variation of a
	 * variable product, or a simple product itself). `build()` and `build_simple()` both write their combinations here, so the two
	 * shapes cannot drift.
	 *
	 * @param \WC_Product $item          The variation or the simple product.
	 * @param int         $item_id       Its post ID (its per-unit meta lives there).
	 * @param int[]       $gallery_ids   Its photo attachment IDs, highest authority first (gallery[0] is the main photo).
	 * @param bool        $has_own_image Whether the item has a photo of its own (a variation's, not its parent's).
	 * @param int         $decimals      The shop's price decimals.
	 * @param array       $images        The manifest's `images` map (attachment id => sharp src and srcset), added to.
	 * @param array       $shares        Attachment id => the large share address, added to.
	 * @return array The combination.
	 */
	private static function combo( \WC_Product $item, int $item_id, array $gallery_ids, bool $has_own_image, int $decimals, array &$images, array &$shares ): array {
		// Price minor-int (tax-display correct; never own division).
		$multiplier    = (int) \round( 10 ** $decimals );
		$price_minor   = (int) \round( (float) \wc_get_price_to_display( $item ) * $multiplier );
		$regular_price = $item->get_regular_price();
		$regular_minor = (int) \round(
			(float) \wc_get_price_to_display( $item, array( 'price' => $regular_price ) ) * $multiplier
		);

		$sale_minor = null;
		if ( $item->is_on_sale() ) {
			$sale_price = $item->get_sale_price();
			$sale_minor = (int) \round(
				\wc_get_price_to_display( $item, array( 'price' => $sale_price ) ) * $multiplier
			);
		}

		// Tax components for the per-card taxDisplayMode (FR-27-H3 / TAX-UI).
		// Computed directly from WC tax functions so they are correct whether
		// the shop displays prices inc or ex tax: the active price ex-tax, the
		// VAT amount on it, and the regular price ex-tax for the struck line.
		// When tax is disabled / zero-rated, $tax_minor is 0 and ex == display
		// (the ex-plus-vat mode then shows no VAT line).
		$ex_minor         = (int) \round( (float) \wc_get_price_excluding_tax( $item ) * $multiplier );
		$inc_minor        = (int) \round( (float) \wc_get_price_including_tax( $item ) * $multiplier );
		$tax_minor        = \max( 0, $inc_minor - $ex_minor );
		$regular_ex_minor = (int) \round(
			(float) \wc_get_price_excluding_tax( $item, array( 'price' => $regular_price ) ) * $multiplier
		);

		// pctOff: guarded /0, capped at 95.
		$pct_off = 0;
		if ( $regular_minor > 0 && $item->is_on_sale() ) {
			$pct_off = (int) \floor( ( $regular_minor - $price_minor ) / $regular_minor * 100 );
			// Clamp both ends: a custom woocommerce_get_price_to_display filter
			// (subscriptions / wholesale / VAT plugins) could invert sale vs
			// regular and yield a negative; never surface "-21% off" to U4.
			if ( $pct_off < 0 ) {
				$pct_off = 0;
			} elseif ( $pct_off > 95 ) {
				$pct_off = 95;
			}
		}

		// inStock: MUST use is_in_stock() — is_purchasable() lies for OOS (fixture 546).
		$in_stock = (bool) $item->is_in_stock();

		$gallery = array();
		foreach ( $gallery_ids as $gid ) {
			$gallery_item = self::gallery_item( $gid );
			if ( null !== $gallery_item ) {
				$gallery[] = $gallery_item;
				if ( ! isset( $images[ $gid ] ) ) {
					$data = self::image_data( $gid );
					if ( null !== $data ) {
						$images[ $gid ] = $data;
					}
					$shares[ $gid ] = self::share_url( $gid );
				}
			}
		}

		// imageUrl is gallery[0].url ('' when no image resolves); the SSR main
		// <img>, the no-image gate and the view.js swap all read it.
		$image_url = '' !== ( $gallery[0]['url'] ?? '' ) ? $gallery[0]['url'] : '';
		$image_id  = (int) ( $gallery[0]['id'] ?? 0 );

		// Translated "% off" label seeded per combo so view.js shows the SAME
		// (localised) string on swap that the SSR literal shows (i18n parity).
		$pct_display = $pct_off > 0
			/* translators: %d is the discount percentage, e.g. "30% off". */
			? sprintf( \__( '%d%% off', 'sgs-blocks' ), $pct_off )
			: '';

		// B3: per-unit pricing + cosmetic discount label (FR-27-B3).
		// Reads the item's postmeta registered in class-configurator-meta.php.
		// Sanitiser methods are called here as a second defence-in-depth layer;
		// the registered sanitize_callback already ran at save time.
		$unit_divisor = Configurator_Meta::sanitize_divisor( \get_post_meta( $item_id, '_sgs_unit_divisor', true ) );
		$unit_label   = \sanitize_text_field( (string) \get_post_meta( $item_id, '_sgs_unit_label', true ) );
		$discount_lbl = Configurator_Meta::sanitize_discount_label( \get_post_meta( $item_id, '_sgs_discount_label', true ) );

		// E1 schema fields (SEC-1: computed here so the JSON-LD emitter reads
		// them from the manifest and never re-reads WC).
		// - incMinor: the VAT-INCLUSIVE price as a minor int, ALWAYS inc-VAT
		// regardless of the shop's tax-display setting (SEC-2). Schema/OG
		// price must be inc-VAT or Google Merchant suspends the account for a
		// price mismatch. exMinor + taxMinor == the inclusive price.
		// - sku: the item's SKU (plain text).
		// - gtin: GTIN-13 etc. from WC's global_unique_id field (WC 9.2+),
		// digits only; '' when unset or WC too old.
		// - saleEndDate: scheduled sale-end as Y-m-d for Offer.priceValidUntil;
		// '' when not a scheduled sale (the emitter then OMITS priceValidUntil
		// rather than fabricating a rolling date).
		$inc_price_minor = $ex_minor + $tax_minor;
		$sku             = \sanitize_text_field( (string) $item->get_sku() );
		$gtin            = '';
		if ( \method_exists( $item, 'get_global_unique_id' ) ) {
			$gtin = \preg_replace( '/\D/', '', (string) $item->get_global_unique_id() );
		}
		$sale_end_date = '';
		if ( $item->is_on_sale() ) {
			$sale_to = $item->get_date_on_sale_to();
			if ( $sale_to ) {
				$sale_end_date = $sale_to->date( 'Y-m-d' );
			}
		}

		return array(
			'variationId'    => $item_id,
			'priceMinor'     => $price_minor,
			'regularMinor'   => $regular_minor,
			'saleMinor'      => $sale_minor,
			'pctOff'         => $pct_off,
			'pctDisplay'     => $pct_display,
			'inStock'        => $in_stock,
			'imageUrl'       => $image_url,
			// The main photo's attachment id (keys the manifest `images` map; 0 when no image resolves).
			'imageId'        => $image_id,
			// The large, format-safe address of the main photo for structured data, Open Graph and the feed
			// ('' when no image resolves). Server-only: the lean seed strips it.
			'imageFull'      => $image_id > 0 ? (string) ( $shares[ $image_id ] ?? '' ) : '',
			// True when the variation has its own featured image (not the parent's).
			'hasOwnImage'    => $has_own_image,
			// Tax components for the per-card taxDisplayMode (TAX-UI / FR-27-H3).
			'exMinor'        => $ex_minor,
			'taxMinor'       => $tax_minor,
			'regularExMinor' => $regular_ex_minor,
			// B3: per-unit pricing + cosmetic discount label.
			'unitDivisor'    => $unit_divisor,
			'unitLabel'      => $unit_label,
			'discountLabel'  => $discount_lbl,
			// E1: schema fields read by the JSON-LD emitter (SEC-1/SEC-2).
			'incMinor'       => $inc_price_minor,
			'sku'            => $sku,
			'gtin'           => $gtin,
			'saleEndDate'    => $sale_end_date,
			// Ordered { id, url, w, h, alt } items; imageUrl == gallery[0].url.
			// Empty array when no image resolves.
			'gallery'        => $gallery,
		);
	}

	/**
	 * Build the sparse live-variations manifest for a WooCommerce variable product.
	 *
	 * Returns null when: product is not variable, WC is not active, or the product
	 * has no usable variations. The 24 KB serialised-context hard cap (M-C9) is
	 * enforced by the caller (render.php) on the full seeded context, since only
	 * the caller knows the final context size.
	 *
	 * FR-27-A1 COMPLIANCE: this path reads ZERO _sgs_variation_sets meta for
	 * commerce data (price/stock/image/availability). All commerce values come
	 * from WooCommerce variation objects via wc_get_product().
	 * <!-- CI_GREP_ASSERT: sgs_variation_sets_not_read_on_wc_manifest_path -->
	 *
	 * @param int $product_id WC product ID.
	 * @return array|null Manifest array, or null on failure.
	 */
	public static function build( int $product_id ): ?array {
		if ( ! \function_exists( 'wc_get_product' ) ) {
			return null;
		}

		$product = \wc_get_product( $product_id );
		if ( ! $product || ! $product->is_type( 'variable' ) ) {
			return null;
		}

		// Publish-status gate (mirrors the cart-proxy FR-27-G2 gate): never expose
		// a draft/private/trashed product's per-variation prices on a public page.
		// A non-published bound product falls through to the basic non-interactive
		// card (or empty state) instead of the live manifest.
		if ( 'publish' !== \get_post_status( $product_id ) ) {
			return null;
		}

		// ── M-C1 read-through transient cache (variation-aware staleness) ─────
		// The manifest is cached under the PARENT product id, but WooCommerce
		// does NOT bump the parent's post_modified when only a variation changes
		// (a single-variation price edit, or a scheduled-sale start/end that
		// rewrites a child's price). A parent-only date_modified check therefore
		// MISSES variation changes and serves a stale price for the whole TTL —
		// the M-C1 / UK-Consumer-Rights-Act exposure (empirically confirmed, U8:
		// changing a variation price left the parent manifest STALE). The
		// freshness key must be the MAX post_modified_gmt across the product AND
		// all its variations — one indexed query, write-path-agnostic (catches
		// every write regardless of which WC hook did or did not fire).
		// The seeded prices are tax-context-dependent (wc_get_price_to_display
		// honours the shop's tax-display + rate settings). A tax-config change
		// (enabling VAT, switching incl/excl display, editing a rate) does NOT
		// bump any product's post_modified, so the post_modified freshness probe
		// below would serve ex-VAT prices for the whole TTL — a UK Price-Marking /
		// Consumer-Rights exposure when an agency enables VAT AFTER products are
		// cached. Folding a tax fingerprint into the cache key makes any tax-config
		// change a cache miss → rebuild. (This shared transient assumes a single
		// tax context; per-customer / B2B multi-context is the deferred dual-seed,
		// FR-27-H3 / M-C10 — out of scope for UK B2C single-rate selling.)
		// 'v4' = manifest combo schema version. Bump when the combo array shape
		// changes so old cached manifests lacking the new keys miss and rebuild
		// rather than serving a shape the renderer/view.js no longer expect.
		// v2 added exMinor/taxMinor/regularExMinor (TAX-UI).
		// v3 adds unitDivisor/unitLabel/discountLabel (B3 per-unit pricing).
		// v4 adds gallery (A4 per-variation image gallery).
		// v5: imageUrl authoritative = gallery[0] when a gallery exists (A4 fix).
		// v6 adds sku/gtin/incMinor/saleEndDate per combo + variesBy per axis
		// (E1 ProductGroup JSON-LD: the schema emitter reads these from the
		// manifest, never re-reading WC — SEC-1 single source of truth).
		// v7: gallery merges operator gallery, variation image, parent image and
		// the parent's WooCommerce gallery; adds hasOwnImage per combo.
		// v8: hasOwnImage reads the variation image in 'edit' context, so it is
		// false when WC would have substituted the parent's image.
		// v10: gallery entries carry the attachment id, each combo carries imageId and
		// imageFull, and the manifest carries the `images` map (sharp src + srcset).
		$cache_key = 'sgs_manifest_v10_' . $product_id . '_' . self::tax_fingerprint();
		$cached    = \get_transient( $cache_key );

		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- this IS the cache-freshness probe; caching it would defeat its purpose.
		$max_modified_gmt = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT MAX( post_modified_gmt ) FROM {$wpdb->posts}
				 WHERE post_type IN ( 'product', 'product_variation' )
				 AND ( ID = %d OR post_parent = %d )",
				$product_id,
				$product_id
			)
		);
		$mod_ts           = $max_modified_gmt ? (int) \strtotime( $max_modified_gmt . ' UTC' ) : 0;

		// Only trust a cache hit when we have a real modified timestamp to compare
		// against. A null/empty result yields $mod_ts = 0; comparing 0 >= 0 would
		// pin a stale manifest for the whole TTL, so those always rebuild
		// (freshness over the cache micro-win).
		if ( $mod_ts > 0 && \is_array( $cached ) && isset( $cached['generatedAt'] ) && (int) $cached['generatedAt'] >= $mod_ts ) {
			return $cached;
		}

		$decimals = \wc_get_price_decimals();
		// Decode the currency symbol to a real character (e.g. "£", not "&pound;")
		// so client-side price formatting (U4) and any seed use is correct.
		$symbol = \html_entity_decode(
			(string) \get_woocommerce_currency_symbol(),
			ENT_QUOTES,
			'UTF-8'
		);

		// ── Axes ──────────────────────────────────────────────────────────────
		$raw_attrs = $product->get_variation_attributes(); // ['pa_size'=>['12-pack',...], ...]
		$axes      = array();

		foreach ( $raw_attrs as $taxonomy => $slugs ) {
			$axis_label = \wc_attribute_label( $taxonomy );
			$terms      = array();
			// E1: the axis-level Google `variesBy` enum value (color/size/material/
			// pattern/suggestedAge/suggestedGender). Stored per-term as
			// `_sgs_variesby_value` (an axis classification — every term on one axis
			// shares it); take the first non-empty mapped value. '' = unmapped axis,
			// which the schema emitter renders as a free-text additionalProperty
			// rather than an invalid enum (SEC-8). The sanitiser already guarantees
			// only an enum value or '' is ever stored.
			$varies_by = '';
			foreach ( $slugs as $slug ) {
				if ( '' === $slug ) {
					continue; // "Any" — skip from term list.
				}
				$term       = \get_term_by( 'slug', $slug, $taxonomy );
				$term_label = ( $term && ! \is_wp_error( $term ) )
					? \sanitize_text_field( $term->name )
					: \sanitize_text_field( $slug );

				if ( '' === $varies_by && $term && ! \is_wp_error( $term ) ) {
					$mapped = Configurator_Meta::sanitize_variesby(
						\get_term_meta( $term->term_id, '_sgs_variesby_value', true )
					);
					if ( '' !== $mapped ) {
						$varies_by = $mapped;
					}
				}

				$terms[] = array(
					'slug'  => $slug,           // Slug is safe (WC sanitises at save).
					'label' => $term_label,
				);
			}

			if ( ! empty( $terms ) ) {
				$axes[] = array(
					'taxonomy' => self::axis_key( (string) $taxonomy ), // e.g. 'pa_size', or 'pack' for a product-local attribute.
					'label'    => \sanitize_text_field( $axis_label ), // e.g. 'Size'.
					'variesBy' => $varies_by,                          // Enum value or ''.
					'terms'    => $terms,
				);
			}
		}

		// ── Combos ────────────────────────────────────────────────────────────
		$combos   = array();
		$images   = array(); // attachment id => { src, srcset, w, h }, stored once per photo.
		$shares   = array(); // attachment id => the large address structured data, Open Graph and the feed print.
		$children = $product->get_children();

		// Loop-invariant gallery sources: the parent's featured image and the
		// parent's own WooCommerce product gallery (featured image excluded).
		$parent_image_id    = (int) $product->get_image_id();
		$parent_gallery_ids = \method_exists( $product, 'get_gallery_image_ids' )
			? \array_map( 'intval', (array) $product->get_gallery_image_ids() )
			: array();

		foreach ( $children as $child_id ) {
			$variation = \wc_get_product( $child_id );
			if ( ! $variation || ! $variation->exists() ) {
				continue;
			}

			$attrs = $variation->get_attributes(); // ['pa_size'=>'12-pack','pa_flavour'=>'vanilla']

			// Build combo key: sort by taxonomy, skip empty ("Any") axes.
			$key_parts = array();
			foreach ( $attrs as $tax => $slug ) {
				if ( '' !== $slug ) {
					$key_parts[ $tax ] = $tax . ':' . $slug;
				}
			}
			if ( empty( $key_parts ) ) {
				continue; // Skip all-Any variations.
			}
			\ksort( $key_parts ); // Sort by taxonomy ascending for a stable key.
			$combo_key = \implode( '|', $key_parts );

			// Image set, highest authority first: the operator's per-variation
			// gallery (`_sgs_variation_gallery`), the variation's own featured
			// image, the parent featured image, then the parent's WooCommerce
			// gallery. Deduped on the attachment id (first occurrence wins; a URL
			// differs per size). gallery[0] is the main image either way: the
			// operator's gallery keeps position 0 when it is set, and the
			// variation->parent chain holds it otherwise. The rest is the
			// thumbnail strip. The meta goes through the sanitiser first because it also
			// explodes a legacy CSV/JSON value; the merged list goes through it
			// again as the trust boundary (image attachments only).
			// 'edit' context, because WC_Product_Variation::get_image_id() substitutes
			// the PARENT's image in the default 'view' context when the variation has
			// none of its own. hasOwnImage below must mean the variation's own photo,
			// so a view-context read would mark every variation of a product as having
			// one and show the same parent photo on every swatch instead of the colour.
			// The merged gallery is unaffected: the parent featured image is the next
			// entry in the list anyway, so the deduped result is identical either way.
			$vid         = (int) $variation->get_image_id( 'edit' );
			$gallery_ids = Configurator_Meta::sanitize_id_array(
				\array_merge(
					Configurator_Meta::sanitize_id_array(
						\get_post_meta( $child_id, '_sgs_variation_gallery', true )
					),
					array( $vid, $parent_image_id ),
					$parent_gallery_ids
				)
			);
			$combos[ $combo_key ] = self::combo( $variation, (int) $child_id, $gallery_ids, $vid > 0, (int) $decimals, $images, $shares );
		}

		if ( empty( $combos ) ) {
			return null;
		}

		// ── Default variation ─────────────────────────────────────────────────
		// e.g. ['pa_size' => '12-pack', 'pa_flavour' => 'vanilla'].
		$wc_defaults = $product->get_default_attributes();

		$default_key = '';
		if ( ! empty( $wc_defaults ) ) {
			$def_parts = array();
			foreach ( $wc_defaults as $tax => $slug ) {
				if ( '' !== $slug ) {
					$def_parts[ $tax ] = $tax . ':' . $slug;
				}
			}
			if ( ! empty( $def_parts ) ) {
				\ksort( $def_parts );
				$candidate = \implode( '|', $def_parts );
				if ( isset( $combos[ $candidate ] ) ) {
					$default_key = $candidate;
				}
			}
		}

		// Fallback: first in-stock combo, then first combo.
		if ( '' === $default_key ) {
			foreach ( $combos as $key => $combo ) {
				if ( $combo['inStock'] ) {
					$default_key = $key;
					break;
				}
			}
		}
		if ( '' === $default_key ) {
			\reset( $combos );
			$default_key = (string) \key( $combos );
		}

		// Build defaultAxes from the resolved defaultKey.
		$default_axes = array();
		foreach ( \explode( '|', $default_key ) as $part ) {
			$colon_pos = \strpos( $part, ':' );
			if ( false !== $colon_pos ) {
				$default_axes[ \substr( $part, 0, $colon_pos ) ] = \substr( $part, $colon_pos + 1 );
			}
		}

		// ── Assemble manifest ─────────────────────────────────────────────────
		$manifest = array(
			'decimals'       => (int) $decimals,
			'currencySymbol' => $symbol,
			'generatedAt'    => $mod_ts,
			'axes'           => $axes,
			'combos'         => $combos,
			'images'         => $images,
			'defaultKey'     => $default_key,
			'defaultAxes'    => $default_axes,
		);

		\set_transient( $cache_key, $manifest, \DAY_IN_SECONDS );

		return $manifest;
	}
	/**
	 * The manifest of a simple product: the same shape `build()` returns, holding one combination (`SIMPLE_KEY`) and no axes,
	 * so sgs/buybox renders a simple product through its own markup and settings, as a variable product with nothing to
	 * choose. The combination's `variationId` is 0: the add-to-cart store then posts the product's own ID (`addToCartId`).
	 * Its photos are the product's featured image followed by its WooCommerce gallery.
	 *
	 * Returns null when WooCommerce is absent, the product is not a published simple product, or it has no price (WooCommerce
	 * then shows neither a price nor an Add to Cart, and the buy box keeps WooCommerce's own blocks). Not cached: one product
	 * is a handful of reads, and every render reads it fresh. Every caller of `build()` keeps reading variable products only.
	 *
	 * @param int $product_id WC product ID.
	 * @return array|null Manifest array, or null.
	 */
	public static function build_simple( int $product_id ): ?array {
		if ( ! \function_exists( 'wc_get_product' ) ) {
			return null;
		}
		$product = \wc_get_product( $product_id );
		if ( ! $product || ! $product->is_type( 'simple' ) || 'publish' !== \get_post_status( $product_id ) || '' === (string) $product->get_price() ) {
			return null;
		}
		return self::one_choice( $product, $product_id );
	}

	/**
	 * The one-choice manifest of a product the buy box has no picker for and no add button of its own (any type other than
	 * variable and simple): the buy box draws its gallery and text from it, and the product type's own WooCommerce form stands
	 * where the pickers would. Such a product may have no price of its own.
	 *
	 * @param int $product_id WC product ID.
	 * @return array|null Manifest array, or null when the product is absent, simple, variable or not published.
	 */
	public static function build_own_form( int $product_id ): ?array {
		if ( ! \function_exists( 'wc_get_product' ) ) {
			return null;
		}
		$product = \wc_get_product( $product_id );
		if ( ! $product || $product->is_type( array( 'simple', 'variable' ) ) || 'publish' !== \get_post_status( $product_id ) ) {
			return null;
		}
		return self::one_choice( $product, $product_id );
	}

	/**
	 * The manifest of a product with nothing to choose: its one combination under SIMPLE_KEY, with no axes.
	 *
	 * @param \WC_Product $product    The product.
	 * @param int         $product_id Its ID.
	 * @return array Manifest array.
	 */
	private static function one_choice( \WC_Product $product, int $product_id ): array {
		$decimals    = (int) \wc_get_price_decimals();
		$images      = array();
		$shares      = array();
		$image_id    = (int) $product->get_image_id();
		$gallery_ids = Configurator_Meta::sanitize_id_array(
			\array_merge(
				array( $image_id ),
				\method_exists( $product, 'get_gallery_image_ids' ) ? \array_map( 'intval', (array) $product->get_gallery_image_ids() ) : array()
			)
		);
		$combo                = self::combo( $product, $product_id, $gallery_ids, $image_id > 0, $decimals, $images, $shares );
		$combo['variationId'] = 0;

		return array(
			'decimals'       => $decimals,
			'currencySymbol' => \html_entity_decode( (string) \get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' ),
			'generatedAt'    => 0,
			'axes'           => array(),
			'combos'         => array( self::SIMPLE_KEY => $combo ),
			'images'         => $images,
			'defaultKey'     => self::SIMPLE_KEY,
			'defaultAxes'    => array(),
		);
	}
}
