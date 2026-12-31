<?php
/**
 * SGS Product Block Bindings source — `sgs-product/field`.
 *
 * Registers a single Block Bindings source that resolves product field
 * values for the `sgs/product-card` Bound mode. Routes to WooCommerce
 * (when active) or the `sgs_product` CPT as the data back-end.
 *
 * Source registration: `init` hook, priority 15 (after CPT registration at 5).
 *
 * Usage in block markup:
 *   metadata.bindings = { src: { source: 'sgs-product/field',
 *                                args: { key: 'price', source: 'auto' } } }
 *
 * @package SGS\Blocks
 * @since   1.1.0
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/product-field-values.php';
require_once __DIR__ . '/class-product-field-variations.php';

/**
 * Class Product_Bindings
 *
 * Registers the `sgs-product/field` Block Bindings source and provides
 * the shared product-data resolver used by render.php for Bound mode.
 */
final class Product_Bindings {

	/**
	 * Wire WordPress hooks. Called once from SGS_Blocks constructor.
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_source' ), 15 );
		\add_filter( 'render_block', array( __CLASS__, 'fill_block_tokens' ), 9, 3 );
		\add_action( 'enqueue_block_editor_assets', array( __CLASS__, 'publish_field_list' ), 20 );
	}

	/**
	 * Give the editor's binding picker this site's product fields
	 * (`window.sgsProductFields`, read by src/bindings/product-field.js).
	 * The `sgs-block-bindings` bundle is enqueued at priority 10 by
	 * Sgs_Site_Info_Binding::enqueue_editor_script().
	 */
	public static function publish_field_list(): void {
		if ( ! \function_exists( 'wc_get_product' ) || ! \wp_script_is( 'sgs-block-bindings', 'enqueued' ) ) {
			return;
		}
		\wp_add_inline_script(
			'sgs-block-bindings',
			'window.sgsProductFields = ' . \wp_json_encode( \sgs_product_field_list() ) . ';',
			'before'
		);
	}

	/**
	 * Register the `sgs-product/field` Block Bindings source.
	 *
	 * `uses_context` declares which block-context keys this source reads,
	 * allowing WordPress to inject them into the `get_value_callback`.
	 */
	public static function register_source(): void {
		\register_block_bindings_source(
			'sgs-product/field',
			array(
				'label'              => \__( 'SGS Product Field', 'sgs-blocks' ),
				'uses_context'       => array( 'postId', 'postType' ),
				'get_value_callback' => array( __CLASS__, 'get_value' ),
			)
		);
	}

	/**
	 * Resolve a product field value for the given block context + source_args.
	 *
	 * @param array     $source_args Array of source arguments.
	 *     Supported keys: price, title, image_url, image_alt, stock_status,
	 *     short_description, description, plus the extended set in
	 *     includes/product-field-values.php (brand, brand_logo_url, brand_url,
	 *     sku, rating, rating_count, attribute.<taxonomy>, meta.<key>, dimensions.<side>, weight).
	 *     Optional: source ('wc'|'cpt'|'auto'), product_id.
	 * @param \WP_Block $block       Block instance providing context.
	 * @param string    $attribute   The bound attribute name; decides whether the value follows the size picker.
	 * @return mixed Resolved value, or empty string on failure.
	 */
	public static function get_value( array $source_args, $block, $attribute ) {
		$key        = self::sanitise_key( $source_args );
		$source     = isset( $source_args['source'] ) ? \sanitize_key( $source_args['source'] ) : 'auto';
		$product_id = self::resolve_product_id( $source_args, $block );

		if ( 0 === $product_id || '' === $key ) {
			return '';
		}

		// Route: WC branch when source='wc', or when source='auto' and WC is active.
		$use_wc = ( 'wc' === $source )
			|| ( 'auto' === $source && \function_exists( 'wc_get_product' ) );

		if ( $use_wc ) {
			// A variable product paints the selected variation's value; every
			// other key and product resolves the parent as before.
			$selected = Product_Field_Variations::selected_value( $product_id, $key );
			if ( null !== $selected && ! \in_array( $key, Product_Field_Variations::DESCRIPTION_KEYS, true ) ) {
				$selected = \esc_html( $selected );
			}
			$value = null !== $selected ? $selected : self::resolve_wc_field( $product_id, $key );
			if ( '' === $value ) {
				return self::empty_value( $source_args );
			}
			// A text value follows the size picker: only the value is wrapped, never the block's own markup.
			if ( Product_Field_Variations::follows( $block, (string) $attribute ) && Product_Field_Variations::wraps( $block, $product_id, $key ) ) {
				Product_Field_Variations::request( $product_id, $key );
				$value = Product_Field_Variations::wrap( $value, $product_id, $key );
			}
			// Optional text around the value ("More from " + brand, "58" + " mm"). An empty value stays empty.
			$before = isset( $source_args['before'] ) ? \esc_html( (string) $source_args['before'] ) : '';
			$after  = isset( $source_args['after'] ) ? \esc_html( (string) $source_args['after'] ) : '';
			return $before . $value . $after;
		}

		return self::resolve_cpt_field( $product_id, $key );
	}

	/** Text blocks whose words may hold `{product:<field>}` tokens. */
	private const TOKEN_BLOCKS = array( 'sgs/text', 'sgs/heading', 'sgs/label' );

	/**
	 * A sentence that mixes product fields: every `{product:<field>}` token in typed text ({product:brand},
	 * {product:meta._sgs_code}) is replaced by the current product's value, resolved as a binding of that field is.
	 * Text with no product to read (a page that is not a product, the template in the editor) keeps its tokens.
	 *
	 * @param string $text      Words or markup.
	 * @param mixed  $block     Block instance (\WP_Block) or null.
	 * @param string $attribute The attribute holding the words.
	 * @return string|null The filled text, or null when the product has no value for one of the fields.
	 */
	public static function fill_tokens( string $text, $block, string $attribute ): ?string {
		if ( false === \strpos( $text, '{product:' ) ) {
			return $text;
		}
		$product_id = self::resolve_product_id( array(), $block );
		if ( 0 === $product_id && 'product' === \get_post_type() ) {
			$product_id = (int) \get_the_ID();
		}
		if ( 0 === $product_id ) {
			return $text;
		}
		$missing = false;
		$filled  = (string) \preg_replace_callback(
			'/\{product:([a-z0-9_.\-]+)\}/i',
			static function ( array $found ) use ( $product_id, $block, $attribute, &$missing ): string {
				$value   = (string) self::get_value(
					array(
						'key'        => $found[1],
						'product_id' => $product_id,
					),
					$block,
					$attribute
				);
				$missing = $missing || '' === $value;
				return $value;
			},
			$text
		);
		return $missing ? null : $filled;
	}

	/**
	 * Fills the tokens of a text block's output; a block naming a field the product has no value for prints nothing.
	 *
	 * @param string $content Rendered block.
	 * @param array  $parsed  Parsed block.
	 * @param mixed  $block   Block instance.
	 * @return string
	 */
	public static function fill_block_tokens( $content, $parsed, $block = null ) {
		if ( ! \in_array( $parsed['blockName'] ?? '', self::TOKEN_BLOCKS, true ) ) {
			return $content;
		}
		return self::fill_tokens( (string) $content, $block, 'sgs/heading' === $parsed['blockName'] ? 'content' : 'text' ) ?? '';
	}

	/**
	 * What a binding paints when the product has no value for its field.
	 *
	 * Optional args: `fallback` (plain text, e.g. "Ask us") and `fallback_link`
	 * (a Site Info link source: phone, email or whatsapp) that turns the text into
	 * a link to the business's own contact. Neither set keeps the value empty.
	 *
	 * @param array $source_args Binding arguments.
	 * @return string Escaped text or one anchor; '' when no fallback is set.
	 */
	private static function empty_value( array $source_args ): string {
		$text = isset( $source_args['fallback'] ) ? \trim( (string) $source_args['fallback'] ) : '';
		if ( '' === $text ) {
			return '';
		}
		$link = isset( $source_args['fallback_link'] ) ? \sanitize_key( (string) $source_args['fallback_link'] ) : '';
		if ( \in_array( $link, array( 'phone', 'email', 'whatsapp' ), true ) && \function_exists( 'sgs_resolve_link_source' ) ) {
			$resolved = sgs_resolve_link_source( $link, '' );
			if ( '' !== $resolved['url'] ) {
				// The class paints it as a button from the site's own button tokens
				// (assets/css/extensions.css::a.sgs-field-fallback).
				return '<a class="sgs-field-fallback" href="' . \esc_url( $resolved['url'] ) . '">' . \esc_html( $text ) . '</a>';
			}
		}
		return \esc_html( $text );
	}

	/**
	 * The binding's field key. Dot notation (attribute.pa_material,
	 * meta._sgs_frame_eye) keeps the dot.
	 *
	 * @param array $source_args Binding arguments.
	 * @return string
	 */
	public static function sanitise_key( array $source_args ): string {
		return isset( $source_args['key'] ) ? (string) \preg_replace( '/[^a-z0-9_.\-]/', '', \strtolower( (string) $source_args['key'] ) ) : '';
	}

	/**
	 * The product a binding reads: `args.product_id`, else the block's
	 * `postId` context, else the single product page's own product.
	 *
	 * @param array $source_args Binding arguments.
	 * @param mixed $block       Block instance (\WP_Block) or null.
	 * @return int Product ID, or 0.
	 */
	public static function resolve_product_id( array $source_args, $block ): int {
		$product_id = isset( $source_args['product_id'] ) ? \absint( $source_args['product_id'] ) : 0;

		if ( 0 === $product_id && $block instanceof \WP_Block && ! empty( $block->context['postId'] ) ) {
			$product_id = \absint( $block->context['postId'] );
		}

		// A block placed straight in the single-product template has no loop context: use the page's product.
		if ( 0 === $product_id && \is_singular( 'product' ) ) {
			$product_id = \absint( \get_queried_object_id() );
		}

		return $product_id;
	}

	// ── WooCommerce branch ────────────────────────────────────────────────────

	/**
	 * Availability text for a product, never empty.
	 *
	 * WooCommerce leaves get_availability()['availability'] as an empty string
	 * when stock is not managed, so fall back to the plain in/out-of-stock state.
	 *
	 * @param \WC_Product $product WC product.
	 * @return string Unescaped availability text.
	 */
	private static function availability_text( \WC_Product $product ): string {
		$availability = $product->get_availability();
		$text         = isset( $availability['availability'] ) ? (string) $availability['availability'] : '';
		if ( '' !== $text ) {
			return $text;
		}

		return $product->is_in_stock()
			? \__( 'In stock', 'sgs-blocks' )
			: \__( 'Out of stock', 'sgs-blocks' );
	}

	/**
	 * Resolve a field value from a WooCommerce product.
	 *
	 * @param int    $product_id WC product ID.
	 * @param string $key        Field key.
	 * @return string Escaped field value, or empty string if unavailable.
	 */
	private static function resolve_wc_field( int $product_id, string $key ): string {
		$product = \wc_get_product( $product_id );
		if ( ! $product ) {
			return '';
		}

		switch ( $key ) {
			case 'price':
				// get_price_html() returns variable-product ranges (e.g. "£8.00–£20.00")
				// and is already HTML-formatted. Allowed HTML tags only.
				return \wp_kses_post( $product->get_price_html() );

			case 'title':
				return \esc_html( $product->get_name() );

			case 'image_url':
				$image_id = $product->get_image_id();
				if ( ! $image_id ) {
					return \esc_url( \wc_placeholder_img_src( 'woocommerce_thumbnail' ) );
				}
				$url = \wp_get_attachment_image_url( $image_id, 'woocommerce_thumbnail' );
				return $url ? \esc_url( $url ) : '';

			case 'image_alt':
				$image_id = $product->get_image_id();
				if ( ! $image_id ) {
					return \esc_attr( $product->get_name() );
				}
				$alt = \get_post_meta( $image_id, '_wp_attachment_image_alt', true );
				return $alt ? \esc_attr( $alt ) : \esc_attr( $product->get_name() );

			case 'stock_status':
				return \esc_html( self::availability_text( $product ) );

			case 'short_description':
				return \wp_kses_post( $product->get_short_description() );

			// The long description (the product's main content), filtered to post HTML like the short one.
			case 'description':
				return \wp_kses_post( $product->get_description() );

			// A URL, so it is escaped as one — the fallthrough below escapes
			// for HTML text, which is wrong for an `src`/`href` value.
			case 'brand_logo_url':
			case 'brand_url':
				$brand_url = \sgs_product_field_value( $product, $key );
				return '' !== $brand_url ? \esc_url( $brand_url ) : '';
		}

		// Brand, SKU, rating, rating_count, attribute.<taxonomy>, meta.<key> (includes/product-field-values.php).
		return \esc_html( \sgs_product_field_value( $product, $key ) );
	}

	// ── SGS CPT branch ────────────────────────────────────────────────────────

	/**
	 * Resolve a field value from an `sgs_product` CPT post.
	 *
	 * Uses the public meta keys registered in class-product-cpt.php.
	 * Leading-underscore keys (e.g. `_sgs_variation_sets`) are not
	 * surfaced here — they are read directly in render.php.
	 *
	 * @param int    $product_id Post ID.
	 * @param string $key        Field key.
	 * @return string Escaped field value, or empty string if unavailable.
	 */
	private static function resolve_cpt_field( int $product_id, string $key ): string {
		$post = \get_post( $product_id );
		// No dedicated SGS product CPT is registered by the plugin any more
		// (the standalone product/store system was dropped, D-2026-09-15) — this
		// branch only ever resolves against a literal 'sgs_product' post type
		// supplied by a site-specific integration, never a plugin-owned class.
		if ( ! $post || 'sgs_product' !== $post->post_type ) {
			return '';
		}

		switch ( $key ) {
			case 'price':
				$price = \get_post_meta( $product_id, 'sgs_price', true );
				$note  = \get_post_meta( $product_id, 'sgs_price_note', true );
				// C1 (QC): delegate to shared formatter — no duplication.
				return self::format_cpt_price_html( (string) $price, (string) $note );

			case 'title':
				return \esc_html( \get_the_title( $product_id ) );

			case 'image_url':
				$url = \get_the_post_thumbnail_url( $product_id, 'woocommerce_thumbnail' );
				if ( ! $url ) {
					$url = \get_the_post_thumbnail_url( $product_id, 'medium' );
				}
				return $url ? \esc_url( $url ) : '';

			case 'image_alt':
				$thumb_id = \get_post_thumbnail_id( $product_id );
				if ( $thumb_id ) {
					$alt = \get_post_meta( $thumb_id, '_wp_attachment_image_alt', true );
					if ( $alt ) {
						return \esc_attr( $alt );
					}
				}
				return \esc_attr( \get_the_title( $product_id ) );

			case 'stock_status':
				// CPT has no stock concept — return empty so the card hides the slot.
				return '';

			case 'short_description':
				$desc = \get_post_meta( $product_id, 'sgs_description', true );
				return $desc
					? \wp_kses(
						$desc,
						array(
							'strong' => array(),
							'em'     => array(),
							'br'     => array(),
						)
					)
					: \wp_kses_post( \get_the_excerpt( $product_id ) );
		}

		return '';
	}

	/**
	 * Format a CPT product price as HTML.
	 *
	 * C1 (QC): extracted to eliminate duplicated formatting logic between
	 * resolve_cpt_field() and get_product_data() CPT branch. Both previously
	 * built the same two-span string independently — now they call this.
	 *
	 * @param string $price      Raw price value (numeric string or empty).
	 * @param string $note       Optional price note (e.g. "per pack", "inc. VAT").
	 * @param string $note_class Extra class on the note span: the product card passes its `sgs-product-card__price-note`
	 *                           part class, so a motion layer on that part reaches the note on a bound sgs_product card.
	 * @return string HTML string — amount span + optional note span. Empty if no price.
	 */
	private static function format_cpt_price_html( string $price, string $note, string $note_class = '' ): string {
		$html = '';
		if ( $price ) {
			$html .= '<span class="sgs-product-price__amount">'
				. \esc_html( \number_format( (float) $price, 2 ) )
				. '</span>';
		}
		if ( $note ) {
			$html .= ' <span class="' . \esc_attr( trim( 'sgs-product-price__note ' . $note_class ) ) . '">'
				. \esc_html( $note )
				. '</span>';
		}
		return $html;
	}

	/**
	 * Read + type-guard the `_sgs_variation_sets` meta in a single fetch.
	 *
	 * Keeps both data branches DRY and correct when the meta is absent or
	 * malformed (avoids the double `get_post_meta()` call in the return array).
	 *
	 * @param int $product_id Post ID.
	 * @return array Variation-set definitions, or an empty array.
	 */
	private static function read_variation_sets( int $product_id ): array {
		$vsets = \get_post_meta( $product_id, '_sgs_variation_sets', true );
		return \is_array( $vsets ) ? $vsets : array();
	}

	// ── Shared data resolver (used by render.php directly) ────────────────────

	/**
	 * Build the full product data array for Bound-mode render.php.
	 *
	 * Returns all fields needed to seed `wp_interactivity_state()` and render
	 * the initial server-side HTML for a bound product card.
	 *
	 * Returns null when the product cannot be resolved (triggers empty state).
	 *
	 * @param int    $product_id  The product ID to resolve.
	 * @param string $source_mode 'wc-product' | 'sgs-cpt'.
	 * @return array|null {
	 *     @type int    $id             Product ID.
	 *     @type string $title          Product title (escaped).
	 *     @type string $price_html     Price HTML (wp_kses_post safe).
	 *     @type string $image_url      Full thumbnail URL (escaped).
	 *     @type string $image_alt      Alt text (escaped).
	 *     @type string $short_desc     Short description (wp_kses safe).
	 *     @type string $stock_status   Stock/availability text.
	 *     @type int    $wc_id          WC product ID for add-to-cart (0 if none).
	 *     @type array  $variation_sets Raw _sgs_variation_sets array.
	 * }
	 */
	public static function get_product_data( int $product_id, string $source_mode ): ?array {
		if ( 0 === $product_id ) {
			return null;
		}

		$use_wc = 'wc-product' === $source_mode;
		$wc_id  = 0;

		if ( $use_wc ) {
			if ( ! \function_exists( 'wc_get_product' ) ) {
				// WC not active — fall through to CPT.
				$use_wc = false;
			} else {
				$product = \wc_get_product( $product_id );
				if ( ! $product ) {
					return null;
				}
				$wc_id = $product_id;

				$image_id  = $product->get_image_id();
				$image_url = $image_id
					? \wp_get_attachment_image_url( $image_id, 'woocommerce_thumbnail' )
					: \wc_placeholder_img_src( 'woocommerce_thumbnail' );
				$raw_alt   = $image_id ? \get_post_meta( $image_id, '_wp_attachment_image_alt', true ) : '';
				$image_alt = ( $image_id && $raw_alt ) ? $raw_alt : $product->get_name();

				// "From <min>" for variable products — a single inviting price reads
				// better than a bare range (£9.99–£59.99) before a variation is
				// chosen. Tax-correct via wc_get_price_to_display() (never own
				// division); empty for simple products (they show the exact price).
				$is_variable     = $product->is_type( 'variable' );
				$price_from_html = '';
				// Only when the variations' prices differ: every colour at £139 reads "£139".
				if ( $is_variable && \method_exists( $product, 'get_variation_price' )
					&& (string) $product->get_variation_price( 'min', false ) !== (string) $product->get_variation_price( 'max', false ) ) {
					$min_raw     = $product->get_variation_price( 'min', false );
					$min_display = \function_exists( 'wc_get_price_to_display' )
						? \wc_get_price_to_display( $product, array( 'price' => $min_raw ) )
						: $min_raw;
					if ( '' !== (string) $min_display ) {
						$price_from_html = \wp_kses_post( \wc_price( $min_display ) );
					}
				}

				return array(
					'id'              => $product_id,
					'title'           => \esc_html( $product->get_name() ),
					'price_html'      => \wp_kses_post( $product->get_price_html() ),
					'is_variable'     => $is_variable,
					'price_from_html' => $price_from_html,
					'image_id'        => (int) $image_id,
					'image_url'       => \esc_url( (string) $image_url ),
					'image_alt'       => \sanitize_text_field( (string) $image_alt ),
					'short_desc'      => \wp_kses_post( $product->get_short_description() ),
					'stock_status'    => \esc_html( self::availability_text( $product ) ),
					'wc_id'           => $wc_id,
					'variation_sets'  => self::read_variation_sets( $product_id ),
				);
			}
		}

		// CPT branch. Restrict to sgs_product posts — never expose an
		// arbitrary post (private page, draft, password-protected) just
		// because its ID was passed as productId (IDOR guard).
		$post = \get_post( $product_id );
		if ( ! $post || 'sgs_product' !== $post->post_type ) {
			return null;
		}

		$price      = \get_post_meta( $product_id, 'sgs_price', true );
		$price_note = \get_post_meta( $product_id, 'sgs_price_note', true );
		// C1 (QC): delegate to shared formatter — eliminates duplicated span-building logic.
		$price_html = self::format_cpt_price_html( (string) $price, (string) $price_note, 'sgs-product-card__price-note' );

		$thumb_id  = \get_post_thumbnail_id( $product_id );
		$image_url = \get_the_post_thumbnail_url( $product_id, 'woocommerce_thumbnail' );
		if ( ! $image_url ) {
			$image_url = \get_the_post_thumbnail_url( $product_id, 'medium' );
		}
		if ( ! $image_url ) {
			$image_url = '';
		}
		$image_alt = '';
		if ( $thumb_id ) {
			$image_alt = \get_post_meta( $thumb_id, '_wp_attachment_image_alt', true );
		}
		if ( '' === $image_alt ) {
			$image_alt = \get_the_title( $product_id );
		}

		$desc = \get_post_meta( $product_id, 'sgs_description', true );
		if ( ! $desc ) {
			$desc = \get_the_excerpt( $product_id );
		}

		return array(
			'id'             => $product_id,
			'title'          => \esc_html( \get_the_title( $product_id ) ),
			'price_html'     => $price_html,
			'image_id'       => (int) $thumb_id,
			'image_url'      => \esc_url( (string) $image_url ),
			'image_alt'      => \sanitize_text_field( (string) $image_alt ),
			'short_desc'     => \wp_kses(
				(string) $desc,
				array(
					'strong' => array(),
					'em'     => array(),
					'br'     => array(),
				)
			),
			'stock_status'   => '',
			'wc_id'          => 0,
			'variation_sets' => self::read_variation_sets( $product_id ),
		);
	}
}
