<?php
/**
 * SGS Cart Proxy — REST controller for /sgs/v1/cart/add-item.
 *
 * Validates an add-to-cart request (CSRF + IDOR + attribute-match + stock +
 * qty-cap + rate-limit) then adds the item IN-PROCESS via WC()->cart.
 * Returns the updated cart summary (items_count + cart_total).
 *
 * WC is the single source of truth for price + stock.  The client never
 * sends a price; any price field in the request body is ignored.
 *
 * Permission model: `permission_callback` is `__return_true` so guests may
 * add to cart, but the handler verifies the X-WP-Nonce header (wp_rest
 * nonce) for CSRF protection on every request.
 *
 * Cache-purge: a companion set of WooCommerce hooks invalidates the
 * per-product manifest transient and (when LiteSpeed is active) the
 * full-page cache for the product whenever price or stock changes.
 *
 * Direct Store-API bypass stub: see the todo comment near the bottom of
 * this file (FR-MISSING-3).
 *
 * @package SGS\Blocks
 * @since   1.4.0
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-cart-limits.php';
require_once __DIR__ . '/helpers-quantity-limits.php';
require_once __DIR__ . '/class-cart-cache-purge.php';
require_once __DIR__ . '/class-cart-line-replace.php';

/**
 * Class Cart_Proxy
 *
 * Registers POST /sgs/v1/cart/add-item. Delegates cart-limit enforcement
 * to Cart_Limits and cache-purge hooks to Cart_Cache_Purge.
 */
final class Cart_Proxy {

	/** REST namespace and routes. */
	const REST_NAMESPACE   = 'sgs/v1';
	const REST_ROUTE       = 'cart/add-item';
	const REST_ROUTE_AVAIL = 'cart/availability';
	const REST_ROUTE_GIFT  = 'cart/gift';

	/**
	 * Rate-limit window in seconds.
	 *
	 * @var int
	 */
	const RL_WINDOW_SECONDS = 30;

	/**
	 * Per-fingerprint cooldown window in seconds. After a successful add, the
	 * same visitor (IP + cart token) cannot add that product or variation for
	 * this long, unless it is already in their cart: topping up an item that is
	 * already in the bag is never put on cooldown.
	 *
	 * @var int
	 */
	const COOLDOWN_SECONDS = 30;

	/**
	 * Wire WordPress hooks. Called once from SGS_Blocks constructor.
	 */
	public static function register(): void {
		\add_action( 'rest_api_init', array( __CLASS__, 'register_route' ) );
		Cart_Cache_Purge::register();
		Cart_Limits::register();
	}

	// ── REST route ────────────────────────────────────────────────────────────

	/**
	 * Register POST /sgs/v1/cart/add-item and GET /sgs/v1/cart/availability/{id}.
	 */
	public static function register_route(): void {
		\register_rest_route(
			self::REST_NAMESPACE,
			'/' . self::REST_ROUTE_AVAIL . '/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'handle_availability' ),
				// Public read — handler enforces nonce + rate-limit.
				'permission_callback' => '__return_true',
				'args'                => array(
					'id' => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
						'description'       => \__( 'WooCommerce variable product ID.', 'sgs-blocks' ),
					),
				),
			)
		);

		// POST /sgs/v1/cart/gift: the gift-order value (Spec 27, FR-30-21). The handler
		// enforces the nonce, sanitisation and rate limit; guests may use it.
		\register_rest_route(
			self::REST_NAMESPACE,
			'/' . self::REST_ROUTE_GIFT,
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( \SGS\Blocks\Gift_Order\Gift_Order_Rest::class, 'handle' ),
				'permission_callback' => '__return_true',
				'args'                => \SGS\Blocks\Gift_Order\Gift_Order_Rest::args(),
			)
		);

		\register_rest_route(
			self::REST_NAMESPACE,
			'/' . self::REST_ROUTE,
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'handle' ),
				// Guests may add to cart — the CSRF nonce is enforced in the
				// handler, not here.
				'permission_callback' => '__return_true',
				'args'                => array(
					'id'            => array(
						'required'          => true,
						'type'              => 'integer',
						'sanitize_callback' => 'absint',
						'description'       => \__( 'WooCommerce product or variation ID.', 'sgs-blocks' ),
					),
					'quantity'      => array(
						'required'          => false,
						'type'              => 'integer',
						'default'           => 1,
						'sanitize_callback' => 'absint',
						'description'       => \__( 'Quantity to add.', 'sgs-blocks' ),
					),
					'variation'     => array(
						'required'    => false,
						'type'        => 'array',
						'default'     => array(),
						'description' => \__( 'Array of {attribute, value} objects (display name + term slug).', 'sgs-blocks' ),
						'items'       => array(
							'type'       => 'object',
							'properties' => array(
								'attribute' => array(
									'type'              => 'string',
									'sanitize_callback' => 'sanitize_text_field',
								),
								'value'     => array(
									'type'              => 'string',
									'sanitize_callback' => 'sanitize_text_field',
								),
							),
						),
					),
					// Spec 43 FR-43-18 — the add-on price list is the only price
					// authority: the browser sends only {group, key} pairs, never
					// a price or a label. Resolved server-side by
					// SGS\Blocks\sgs_addon_resolve() inside the
					// woocommerce_add_cart_item_data hook this call fires (see
					// Addon_Price_List_Cart::add_cart_item_data()) — an unknown
					// group/key or a duplicate group aborts the add.
					'addons'        => array(
						'required'          => false,
						'type'              => 'array',
						'default'           => array(),
						'description'       => \__( 'Array of {group, key} add-on selections, resolved and priced server-side.', 'sgs-blocks' ),
						'items'             => array(
							'type'       => 'object',
							'properties' => array(
								'group' => array(
									'type'              => 'string',
									'sanitize_callback' => 'sanitize_key',
								),
								'key'   => array(
									'type'              => 'string',
									'sanitize_callback' => 'sanitize_key',
								),
							),
						),
						'validate_callback' => array( __CLASS__, 'validate_addons_shape' ),
					),
					// Spec 43 FR-43-21 — a flow's unpriced answers and the fields
					// in its purchase step ({label, value} or {label, file_id}).
					// Accepted or refused in SGS\Blocks\Flow_Fields_Cart::
					// add_cart_item_data() (length limits, and a file only when
					// this cart session uploaded it); a refusal aborts the add.
					'fields'        => array(
						'required'    => false,
						'type'        => 'array',
						'default'     => array(),
						'description' => \__( 'Array of {label, value} or {label, file_id} answers carried to the cart line.', 'sgs-blocks' ),
						'items'       => array( 'type' => 'object' ),
					),
					// Buy box "Pick a set" mode — {attributeKey: [{slug, count}]}. Checked against the
					// product's own groups in SGS\Blocks\Configurator_Picks::add_cart_item_data(); the
					// server builds the cart row, so no label or value comes from the browser.
					'picks'         => array(
						'required'          => false,
						'type'              => 'object',
						'default'           => array(),
						'description'       => \__( 'Picks per option group: {attributeKey: [{slug, count}]}, checked and turned into a cart row server-side.', 'sgs-blocks' ),
						'validate_callback' => array( __CLASS__, 'validate_picks_shape' ),
					),
					// Spec 43 FR-43-31 — the basket line these choices replace (the bag's "add options" link names it).
					'replaces'      => array(
						'required'          => false,
						'type'              => 'string',
						'default'           => '',
						'description'       => \__( 'Key of the basket line to replace with this one.', 'sgs-blocks' ),
						'sanitize_callback' => array( Cart_Line_Replace::class, 'sanitise_key' ),
					),
					'own_variation' => array(
						'required'    => false,
						'type'        => 'boolean',
						'default'     => false,
						'description' => \__( 'With replaces: the flow asked for the product option itself, so the one sent here is used and not the replaced line\'s.', 'sgs-blocks' ),
					),
				),
			)
		);
	}

	/**
	 * `validate_callback` for the `picks` REST arg: at most 8 groups, each an array of at most 12 `{slug, count}` with a
	 * slug matching [a-z0-9_-]{1,64} and an integer count 0..999.
	 *
	 * @param mixed $value The raw `picks` param.
	 * @return bool
	 */
	public static function validate_picks_shape( $value ): bool {
		if ( null === $value || array() === $value ) {
			return true;
		}
		if ( ! \is_array( $value ) || \count( $value ) > 8 ) {
			return false;
		}
		foreach ( $value as $key => $list ) {
			if ( ! \is_string( $key ) || 1 !== \preg_match( '/^[a-z0-9_-]{1,64}$/', $key ) || ! \is_array( $list ) || \count( $list ) > 12 ) {
				return false;
			}
			foreach ( $list as $entry ) {
				if ( ! \is_array( $entry ) || ! \is_string( $entry['slug'] ?? null ) || 1 !== \preg_match( '/^[a-z0-9_-]{1,64}$/', $entry['slug'] ) ) {
					return false;
				}
				$count = $entry['count'] ?? 0;
				if ( ! \is_int( $count ) || $count < 0 || $count > 999 ) {
					return false;
				}
			}
		}
		return true;
	}

	/**
	 * `validate_callback` for the `addons` REST arg — every entry must be an
	 * object shaped {group, key} with non-empty scalar values. Sanitisation
	 * of the individual values happens per-item via `sanitize_key` above;
	 * this only rejects a malformed shape before it reaches the handler.
	 *
	 * @param mixed $value The raw `addons` param.
	 * @return bool
	 */
	public static function validate_addons_shape( $value ): bool {
		if ( ! \is_array( $value ) ) {
			return false;
		}
		foreach ( $value as $pair ) {
			if ( ! \is_array( $pair ) || ! isset( $pair['group'], $pair['key'] )
				|| ! \is_scalar( $pair['group'] ) || ! \is_scalar( $pair['key'] )
				|| '' === \trim( (string) $pair['group'] ) || '' === \trim( (string) $pair['key'] ) ) {
				return false;
			}
		}
		return true;
	}

	// ── Availability handler ──────────────────────────────────────────────────

	/**
	 * Which manifest answers the availability of a product: 'variable' (`Product_Manifest::build()`), 'simple'
	 * (`Product_Manifest::build_simple()`, the buy box's own form for a simple product), or null for any other product
	 * (grouped, external, none), which the endpoint refuses as an invalid product.
	 *
	 * @param mixed $product The `wc_get_product()` result.
	 * @return string|null
	 */
	public static function availability_source( $product ): ?string {
		if ( $product instanceof \WC_Product_Variable ) {
			return 'variable';
		}
		return ( $product instanceof \WC_Product && $product->is_type( 'simple' ) ) ? 'simple' : null;
	}

	/**
	 * Handle GET /sgs/v1/cart/availability/{id}.
	 *
	 * Returns the current in-stock status for every combo of the given variable
	 * product, or the one combo of a simple product, so the client can re-grey
	 * option-picker pills (or hide a simple product's form) after a post-load
	 * out-of-stock event (409 from add-item). No price data is returned —
	 * only the availability booleans needed for the client-side greying pass.
	 *
	 * Security chain:
	 *   1. CSRF   — X-WP-Nonce (wp_rest) header, identical to add-item.
	 *   2. IDOR   — product must be published + a WooCommerce variable or simple product.
	 *   3. Rate-limit — 20 requests per IP per 60 s (read-only, lighter cap).
	 *   4. No price leak — combos are stripped to { inStock: bool } only.
	 *
	 * @param \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function handle_availability( \WP_REST_Request $request ) {
		// ── Step 1: CSRF nonce ───────────────────────────────────────────────
		$nonce = (string) $request->get_header( 'X-WP-Nonce' );
		if ( ! \wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new \WP_Error(
				'sgs_bad_nonce',
				\__( 'Security token invalid or expired. Reload the page and try again.', 'sgs-blocks' ),
				array( 'status' => 403 )
			);
		}

		// ── Step 2: IDOR — a published variable or simple product only ───────
		$product_id = \absint( $request->get_param( 'id' ) );

		if ( 'product' !== \get_post_type( $product_id ) ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 404 )
			);
		}

		if ( 'publish' !== \get_post_status( $product_id ) ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 404 )
			);
		}

		if ( ! \function_exists( 'wc_get_product' ) ) {
			return new \WP_Error(
				'sgs_wc_unavailable',
				\__( 'WooCommerce is not active.', 'sgs-blocks' ),
				array( 'status' => 503 )
			);
		}

		$product = \wc_get_product( $product_id );
		$source  = self::availability_source( $product );
		if ( null === $source ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 404 )
			);
		}

		// Resource guard: the configurator does not render above the manifest
		// cap (~80 combos / M-C9), so refuse to build live availability for an
		// oversized catalogue — bounds the per-request build cost so this
		// read-only endpoint cannot be turned into a CPU sink on a huge product.
		if ( 'variable' === $source && \count( $product->get_children() ) > 200 ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 404 )
			);
		}

		// ── Step 3: Per-IP rate-limit (20 req / 60 s) ────────────────────────
		// Read-only endpoint so the cap is lighter than add-item. Reuses the
		// WC_Geolocation IP resolution pattern from the add-item handler.
		$client_ip = \class_exists( 'WC_Geolocation' )
			? \WC_Geolocation::get_ip_address()
			: ( isset( $_SERVER['REMOTE_ADDR'] )
				? \sanitize_text_field( \wp_unslash( $_SERVER['REMOTE_ADDR'] ) )
				: 'unknown' );

		$avail_rl_key    = 'sgs_avrl_' . \sha1( $client_ip );
		$avail_rl_raw    = \get_transient( $avail_rl_key );
		$now             = \time();
		$avail_rl_limit  = 20;
		$avail_rl_window = 60;

		if ( \is_array( $avail_rl_raw )
			&& isset( $avail_rl_raw['t'], $avail_rl_raw['c'] )
			&& ( $now - (int) $avail_rl_raw['t'] ) < $avail_rl_window ) {
			$avail_rl_count = (int) $avail_rl_raw['c'];
			$avail_rl_start = (int) $avail_rl_raw['t'];
		} else {
			$avail_rl_count = 0;
			$avail_rl_start = $now;
		}

		if ( $avail_rl_count >= $avail_rl_limit ) {
			return new \WP_Error(
				'sgs_rate_limited',
				\__( 'Too many requests. Please wait before trying again.', 'sgs-blocks' ),
				array( 'status' => 429 )
			);
		}

		// Increment within the fixed window.
		$avail_remaining = \max( 1, $avail_rl_window - ( $now - $avail_rl_start ) );
		\set_transient(
			$avail_rl_key,
			array(
				't' => $avail_rl_start,
				'c' => $avail_rl_count + 1,
			),
			$avail_remaining
		);

		// ── Step 4: Build manifest + strip to availability-only ──────────────
		// Product_Manifest::build() uses a 60 s transient — no extra DB hit when
		// the manifest is already warm from the page render.
		require_once __DIR__ . '/class-product-manifest.php';

		// A simple product's manifest holds one combination (`Product_Manifest::SIMPLE_KEY`), the key the buy box's context
		// holds for it, so a simple product that sold out after the page loaded is marked out of stock like a variation.
		$manifest = 'simple' === $source ? Product_Manifest::build_simple( $product_id ) : Product_Manifest::build( $product_id );
		if ( null === $manifest ) {
			return new \WP_Error(
				'sgs_manifest_error',
				\__( 'Could not build product availability data.', 'sgs-blocks' ),
				array( 'status' => 500 )
			);
		}

		// Strip to { comboKey: { inStock: bool } } — no price data returned.
		$availability = array();
		foreach ( $manifest['combos'] as $combo_key => $combo ) {
			$availability[ $combo_key ] = array(
				'inStock' => (bool) $combo['inStock'],
			);
		}

		return new \WP_REST_Response(
			array( 'combos' => $availability ),
			200
		);
	}

	// ── Handler ───────────────────────────────────────────────────────────────

	/**
	 * Handle POST /sgs/v1/cart/add-item.
	 *
	 * Validation chain (fail-fast, in order):
	 *   1. CSRF nonce  (X-WP-Nonce, 'wp_rest')
	 *   2. IDOR        (post type + wc_get_product())
	 *   3. Purchasable + in-stock
	 *   4. Attribute-match
	 *   5. Qty cap     (min(req, floor(stock*0.3), stock), min 1)
	 *   6. Rate-limit  (global per-variation + per-fingerprint cooldown)
	 *   7. add_to_cart
	 *
	 * With `replaces` naming a line of this basket (Spec 43 FR-43-31) the request replaces one unit of that line, through
	 * Cart_Line_Replace: the line's own product and options are used (unless `own_variation`), and no rate limit or cooldown
	 * applies since no unit is added. A line that has gone is added as normal.
	 *
	 * @param \WP_REST_Request $request Incoming REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function handle( \WP_REST_Request $request ) {
		// ── Step 1: CSRF nonce ───────────────────────────────────────────────
		$nonce = (string) $request->get_header( 'X-WP-Nonce' );
		if ( ! \wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			return new \WP_Error(
				'sgs_bad_nonce',
				\__( 'Security token invalid or expired. Reload the page and try again.', 'sgs-blocks' ),
				array( 'status' => 403 )
			);
		}

		// ── Step 2: IDOR ─────────────────────────────────────────────────────
		$id        = \absint( $request->get_param( 'id' ) );
		$post_type = \get_post_type( $id );

		if ( ! \in_array( $post_type, array( 'product', 'product_variation' ), true ) ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 400 )
			);
		}

		if ( ! \function_exists( 'wc_get_product' ) ) {
			return new \WP_Error(
				'sgs_wc_unavailable',
				\__( 'WooCommerce is not active.', 'sgs-blocks' ),
				array( 'status' => 503 )
			);
		}

		$obj = \wc_get_product( $id );
		if ( ! $obj ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Product not found.', 'sgs-blocks' ),
				array( 'status' => 404 )
			);
		}

		// Determine parent ID and variation object.
		if ( 'product_variation' === $post_type ) {
			$variation_id = $id;
			$variation    = $obj; // WC_Product_Variation.
			$parent_id    = $variation->get_parent_id();
		} else {
			// Client sent the parent product ID directly.
			$variation_id = 0;
			$variation    = null;
			$parent_id    = $id;
		}

		// Step 2b: publish-status gate (FR-27-G2 — reject draft/private/trash).
		// get_post_type() + wc_get_product() both pass non-published posts.
		if ( 'publish' !== \get_post_status( $id ) ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 400 )
			);
		}
		if ( 'product_variation' === $post_type
			&& 'publish' !== \get_post_status( $parent_id ) ) {
			return new \WP_Error(
				'sgs_invalid_product',
				\__( 'Invalid product ID.', 'sgs-blocks' ),
				array( 'status' => 400 )
			);
		}

		// Step 2d: replacing a basket line (FR-43-31). The line must be this product's.
		$replaces = Cart_Line_Replace::sanitise_key( $request->get_param( 'replaces' ) );
		$line     = Cart_Line_Replace::line( $replaces );
		if ( null !== $line && (int) $line['product_id'] !== (int) $parent_id ) {
			return new \WP_Error(
				'sgs_line_mismatch',
				\__( 'That item in your basket is a different product.', 'sgs-blocks' ),
				array( 'status' => 400 )
			);
		}
		if ( null !== $line && ! $request->get_param( 'own_variation' ) ) {
			return self::replace_line( $request, $replaces, (int) $line['product_id'], (int) $line['variation_id'], (array) $line['variation'] );
		}

		// Step 2c: a parent variable-product ID with no variation is invalid —
		// add_to_cart($parent, $qty, 0, []) adds an un-checkout-able item but
		// returns 200. Close the path explicitly (Review M1 / BUG 3).
		if ( $obj instanceof \WC_Product_Variable && 0 === $variation_id ) {
			return new \WP_Error(
				'sgs_variation_required',
				\__( 'Please select a product variation before adding to the basket.', 'sgs-blocks' ),
				array( 'status' => 400 )
			);
		}

		// ── Step 3: Purchasable + in-stock ───────────────────────────────────
		// is_purchasable() returns true even when OOS; both checks are required.
		if ( null !== $variation ) {
			if ( ! $variation->is_purchasable() || ! $variation->is_in_stock() ) {
				return new \WP_Error(
					'sgs_out_of_stock',
					\__( 'This variation is currently out of stock.', 'sgs-blocks' ),
					array( 'status' => 409 )
				);
			}
		} elseif ( ! $obj->is_purchasable() || ! $obj->is_in_stock() ) {
			// Simple product — check the parent object.
			return new \WP_Error(
				'sgs_out_of_stock',
				\__( 'This product is currently out of stock.', 'sgs-blocks' ),
				array( 'status' => 409 )
			);
		}

		// ── Step 3b: SEC-5 £0 price guard (HTTP 422) ────────────────────────────
		// Independently reject a zero/unset-price item at the proxy layer before
		// any cart mutation occurs. The universal filter (enforce_add_to_cart_limits)
		// also catches this on the Store-API path; having both layers means the
		// 422 is returned cleanly on the proxy path without reaching add_to_cart().
		if ( \function_exists( 'wc_get_price_to_display' ) ) {
			$price_target  = null !== $variation ? $variation : $obj;
			$display_price = \wc_get_price_to_display( $price_target );
			if ( $display_price <= 0 ) {
				return new \WP_Error(
					'sgs_price_not_set',
					\__( 'This item does not have a valid price and cannot be added to the basket.', 'sgs-blocks' ),
					array( 'status' => 422 )
				);
			}
		}

		// ── Step 4: Attribute-match ───────────────────────────────────────────
		//
		// The client sends attribute taxonomies + term slugs:
		// variation: [ { attribute: "pa_size", value: "12-pack" }, ... ]
		//
		// WC variation->get_attributes() returns taxonomy form:
		// [ 'pa_size' => '12-pack', 'pa_flavour' => 'vanilla' ]
		// An empty string value means "Any" — it matches any submitted value.
		//
		// The parent's get_attributes() carries the attribute set; the client key
		// is resolved against it by taxonomy slug.
		//
		// $variation_attributes_for_wc is built in taxonomy form for add_to_cart().
		$client_variation            = (array) $request->get_param( 'variation' );
		$variation_attributes_for_wc = array(); // Taxonomy-form attrs for add_to_cart().

		// Require attributes when the variation defines non-"Any" axes but the
		// client sent none — otherwise the attribute-match below is skipped and
		// the proxy stops being the security gate (Review M2 / S5).
		if ( null !== $variation && empty( $client_variation ) ) {
			$required = \array_filter(
				$variation->get_attributes(),
				static function ( $v ) {
					return '' !== (string) $v;
				}
			);
			if ( ! empty( $required ) ) {
				return new \WP_Error(
					'sgs_attribute_mismatch',
					\__( 'Variation attributes are required.', 'sgs-blocks' ),
					array( 'status' => 400 )
				);
			}
		}

		if ( null !== $variation && ! empty( $client_variation ) ) {
			/*
			 * WC variation->get_attributes() returns taxonomy form:
			 * [ 'pa_size' => '12-pack', 'pa_flavour' => 'vanilla' ]
			 */
			$wc_attrs = $variation->get_attributes();

			// Map of normalised attribute key to the parent's attribute key. Keys are
			// compared through sanitize_title() on both sides, so a global taxonomy
			// ('pa_frame-size', or its bare 'frame-size') and a product-local
			// attribute (posted by its raw name, e.g. 'Size (cm)', which
			// get_variation_attributes() keys it by, while get_attributes() keys it
			// 'size-cm') resolve alike. Never a display label: labels are filtered.
			$parent_product  = \wc_get_product( $parent_id );
			$attr_key_to_tax = array();

			if ( $parent_product ) {
				foreach ( $parent_product->get_attributes() as $tax_slug => $attr_obj ) {
					$attr_key_to_tax[ \sanitize_title( (string) $tax_slug ) ] = $tax_slug;

					$bare = \preg_replace( '/^pa_/', '', (string) $tax_slug );
					if ( \is_string( $bare ) && '' !== $bare ) {
						$attr_key_to_tax[ \sanitize_title( $bare ) ] = $tax_slug;
					}
					if ( \is_object( $attr_obj ) && \method_exists( $attr_obj, 'get_name' ) ) {
						$attr_key_to_tax[ \sanitize_title( (string) $attr_obj->get_name() ) ] = $tax_slug;
					}
				}
			}

			foreach ( $client_variation as $pair ) {
				if ( ! isset( $pair['attribute'], $pair['value'] ) ) {
					continue;
				}

				$client_attr  = \sanitize_text_field( (string) $pair['attribute'] );
				$client_value = \sanitize_text_field( (string) $pair['value'] );

				// Translate the client's attribute key → taxonomy slug.
				$attr_key = \sanitize_title( $client_attr );
				if ( isset( $attr_key_to_tax[ $attr_key ] ) ) {
					$tax_slug = $attr_key_to_tax[ $attr_key ];
				} else {
					// Unrecognised attribute key — reject.
					return new \WP_Error(
						'sgs_attribute_mismatch',
						\sprintf(
							/* translators: %s: the unrecognised attribute name. */
							\__( 'Unrecognised attribute: %s', 'sgs-blocks' ),
							\esc_html( $client_attr )
						),
						array( 'status' => 400 )
					);
				}

				// Check against variation's own attributes.
				// A variation attr value of '' means "Any" → matches any submitted value.
				if ( ! \array_key_exists( $tax_slug, $wc_attrs ) ) {
					return new \WP_Error(
						'sgs_attribute_mismatch',
						\sprintf(
							/* translators: %s: the attribute name. */
							\__( 'Attribute not valid for this variation: %s', 'sgs-blocks' ),
							\esc_html( $client_attr )
						),
						array( 'status' => 400 )
					);
				}

				$variation_attr_value = (string) $wc_attrs[ $tax_slug ];
				// '' = "Any" — accept any submitted value; non-empty must match exactly.
				if ( '' !== $variation_attr_value && $variation_attr_value !== $client_value ) {
					return new \WP_Error(
						'sgs_attribute_mismatch',
						\sprintf(
							/* translators: 1: attribute name, 2: submitted value, 3: expected value. */
							\__( 'Attribute value mismatch for %1$s: got "%2$s", expected "%3$s".', 'sgs-blocks' ),
							\esc_html( $client_attr ),
							\esc_html( $client_value ),
							\esc_html( $variation_attr_value )
						),
						array( 'status' => 400 )
					);
				}

				// Populate the taxonomy-form array for add_to_cart().
				// WC add_to_cart() expects keys like 'attribute_pa_size' (prefixed).
				$variation_attributes_for_wc[ 'attribute_' . $tax_slug ] = $client_value;
			}
		}

		// ── Step 5: Qty cap ───────────────────────────────────────────────────
		//
		// Cap = max(1, floor(stock * 0.3)), sgs_stock_share_cap(), which the buy box's quantity control reads too.
		// This ensures stock=1 stays purchasable (max(1, floor(1*0.3)) = max(1,0) = 1).
		// If requested qty exceeds the cap, clamp — do NOT reject.
		$requested_qty = \absint( $request->get_param( 'quantity' ) );
		if ( 0 === $requested_qty ) {
			$requested_qty = 1;
		}

		$target_obj = null !== $variation ? $variation : $obj;
		$stock_qty  = $target_obj->get_stock_quantity();
		$stock_qty  = ( null === $stock_qty ) ? PHP_INT_MAX : (int) $stock_qty;

		// Determine the add_to_cart target IDs.
		// For a variation: parent_id + variation_id.
		// For a simple product: product_id + 0.
		$cart_product_id   = $parent_id;
		$cart_variation_id = $variation_id;

		if ( $stock_qty < PHP_INT_MAX ) {
			$cap       = \sgs_stock_share_cap( $stock_qty );
			$final_qty = \min( $requested_qty, $cap, $stock_qty );
		} else {
			// Unlimited / unmanaged stock — use the requested qty directly.
			$final_qty = $requested_qty;
		}
		$final_qty = \max( 1, $final_qty );

		// The flow asked for the option itself: the checks above apply to it, and it replaces the line.
		if ( null !== $line ) {
			return self::replace_line( $request, $replaces, $cart_product_id, $cart_variation_id, $variation_attributes_for_wc );
		}

		// ── Step 6: Rate-limit ────────────────────────────────────────────────
		//
		// Two layers:
		// (a) Global per-variation — transient keyed on variation ID; not
		// bypassable by rotating the Cart-Token or spinning up new tabs.
		// (b) Per-fingerprint cooldown — sha1(IP|cart_token); 30 s cooldown
		// per variation per fingerprint.
		//
		// Effective variation key: for simple products, use the parent ID.
		$rl_target_id = ( 0 !== $variation_id ) ? $variation_id : $parent_id;

		// (a) Global per-variation FIXED window. The window-start timestamp is
		// stored IN the transient value so re-saving the count does not slide the
		// window forward — a slow drip (1 add every 29 s) can no longer evade it.
		// (Review M4 / BUG 2 — set_transient resets TTL, so a fixed anchor is required.)
		$global_rl_key = 'sgs_rl_v_' . $rl_target_id;
		$global_rl_raw = \get_transient( $global_rl_key );
		$now           = \time();
		if ( \is_array( $global_rl_raw )
			&& isset( $global_rl_raw['t'], $global_rl_raw['c'] )
			&& ( $now - (int) $global_rl_raw['t'] ) < self::RL_WINDOW_SECONDS ) {
			$global_rl_count = (int) $global_rl_raw['c'];
		} else {
			// No active window (absent or elapsed) → count starts at zero.
			$global_rl_count = 0;
		}
		$global_rl_cap = ( $stock_qty < PHP_INT_MAX )
			? \max( 3, (int) \floor( $stock_qty * 0.3 ) )
			: 50; // Reasonable cap for unmanaged stock.

		if ( $global_rl_count >= $global_rl_cap ) {
			return new \WP_Error(
				'sgs_rate_limited',
				\__( 'Too many requests for this product. Please try again shortly.', 'sgs-blocks' ),
				array( 'status' => 429 )
			);
		}

		// (b) Per-fingerprint cooldown.
		// Use WC_Geolocation::get_ip_address() — respects WC's trusted-proxy config
		// and handles X-Forwarded-For correctly.  NOT raw $_SERVER['REMOTE_ADDR'].
		// VERIFIED: WC_Geolocation::get_ip_address() is available in WC >= 2.3.
		// Ensure the WC cart + session are loaded in this REST context BEFORE
		// reading the session ID (raw REST requests do not boot the cart/session
		// automatically — calling WC()->session->... unguarded would fatal).
		if ( \function_exists( 'wc_load_cart' ) && ( ! isset( \WC()->cart ) || ! \WC()->cart ) ) {
			\wc_load_cart();
		}

		// Load the saved bag before anything reads or writes cart contents.
		// wc_load_cart() only CONSTRUCTS WC_Cart and the session; the saved items
		// load lazily, and WC_Cart::get_cart() is what triggers
		// WC_Cart_Session::get_cart_from_session(). WC_Cart::add_to_cart() reads
		// $this->cart_contents directly and never triggers it, so without this an
		// added line is written into an unloaded cart and then discarded:
		// woocommerce_add_to_cart fires, calculate_totals() (priority 20) calls
		// is_empty() -> get_cart(), that first call loads the session and replaces
		// the in-memory contents, and set_session at priority 1000 saves the
		// old-only bag. This mirrors WooCommerce's own CartController::load_cart(),
		// which is why the Store API route has never shown the fault.
		if ( isset( \WC()->cart ) && \WC()->cart ) {
			\WC()->cart->get_cart();
		}

		$cart_token = '';
		$ct_header  = $request->get_header( 'Cart-Token' );
		if ( $ct_header ) {
			$cart_token = \sanitize_text_field( (string) $ct_header );
		} elseif ( isset( \WC()->session ) && \WC()->session ) {
			// Fallback: use the WC session customer ID if no Cart-Token header.
			$cart_token = \sanitize_text_field( (string) \WC()->session->get_customer_id() );
		}

		$client_ip = \class_exists( 'WC_Geolocation' )
			? \WC_Geolocation::get_ip_address()
			: ( isset( $_SERVER['REMOTE_ADDR'] ) ? \sanitize_text_field( \wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : 'unknown' );

		$fingerprint  = \sha1( $client_ip . '|' . $cart_token );
		$cooldown_key = 'sgs_cd_' . $fingerprint . '_' . $rl_target_id;
		$on_cooldown  = \get_transient( $cooldown_key );

		// The cooldown only guards a first add. An item already in the bag may
		// always be topped up.
		$already_in_cart = false;
		if ( false !== $on_cooldown && isset( \WC()->cart ) && \WC()->cart ) {
			foreach ( \WC()->cart->get_cart() as $existing_item ) {
				if ( (int) $existing_item['product_id'] === (int) $cart_product_id
					&& (int) $existing_item['variation_id'] === (int) $cart_variation_id ) {
					$already_in_cart = true;
					break;
				}
			}
		}

		if ( false !== $on_cooldown && ! $already_in_cart ) {
			return new \WP_Error(
				'sgs_rate_limited',
				\__( 'You have just added this item. Please wait a few seconds before adding it again.', 'sgs-blocks' ),
				array( 'status' => 429 )
			);
		}

		$cart_item_data = self::cart_item_data_from( $request );

		// ── Step 7: Add to cart ───────────────────────────────────────────────
		// WC()->cart->add_to_cart() recomputes price + re-validates stock.
		// Returns a cart item key string on success, false on failure.
		if ( ! isset( \WC()->cart ) || ! \WC()->cart ) {
			// Cart not yet initialised — boot it.
			\wc_load_cart();
		}

		$cart_item_key = \WC()->cart->add_to_cart(
			$cart_product_id,
			$final_qty,
			$cart_variation_id,
			$variation_attributes_for_wc,
			$cart_item_data
		);

		if ( false === $cart_item_key ) {
			// WC returned false — collect its notices for the client.
			$wc_notices = \wc_get_notices( 'error' );
			$message    = ! empty( $wc_notices )
				? \wp_strip_all_tags( $wc_notices[0]['notice'] )
				: \__( 'Could not add this item to the cart. Please try again.', 'sgs-blocks' );
			\wc_clear_notices();

			return new \WP_Error(
				'sgs_add_to_cart_failed',
				$message,
				array( 'status' => 409 )
			);
		}

		// NOTE: the global per-variation window is incremented by the universal
		// `enforce_add_to_cart_limits` filter (which fires inside add_to_cart on
		// EVERY path), NOT here — so a direct Store-API add also counts. Step 6a
		// above is a fast-fail pre-check that returns a clean 429 on this path.

		// Set the per-fingerprint cooldown.
		\set_transient( $cooldown_key, 1, self::COOLDOWN_SECONDS );

		// Clear any WC notices queued by a successful add (e.g. a quantity-adjusted
		// notice) so they do not leak into the next frontend render (Review S1).
		\wc_clear_notices();

		return self::summary( array( 'added' => true ) );
	}

	/**
	 * The cart item data a request carries. Only {group, key}, the raw answers and the raw picks ever leave the browser;
	 * the `woocommerce_add_cart_item_data` hooks resolve, price and check them as `add_to_cart()` runs, and abort the add on
	 * a refusal.
	 *
	 * @param \WP_REST_Request $request The request.
	 * @return array<string,mixed>
	 */
	private static function cart_item_data_from( \WP_REST_Request $request ): array {
		$data = array();
		// Spec 43 FR-43-18: resolved and priced by SGS\Blocks\Addon_Price_List_Cart::add_cart_item_data().
		$addon_pairs = (array) $request->get_param( 'addons' );
		if ( ! empty( $addon_pairs ) ) {
			$data['sgs_addon_pairs'] = $addon_pairs;
		}
		$flow_fields = $request->get_param( 'fields' );
		if ( ! empty( $flow_fields ) ) {
			$data['sgs_flow_fields_raw'] = $flow_fields;
		}
		$picks = $request->get_param( 'picks' );
		if ( ! empty( $picks ) ) {
			$data['sgs_picks_raw'] = $picks;
		}
		return $data;
	}

	/**
	 * Replace one unit of a basket line with the request's choices (FR-43-31). A request with no choices changes nothing.
	 *
	 * @param \WP_REST_Request     $request      The request.
	 * @param string               $key          The line's key.
	 * @param int                  $product_id   Parent or simple product.
	 * @param int                  $variation_id Variation, 0 for none.
	 * @param array<string,string> $variation    `attribute_*` values.
	 * @return \WP_REST_Response|\WP_Error
	 */
	private static function replace_line( \WP_REST_Request $request, string $key, int $product_id, int $variation_id, array $variation ) {
		$data = self::cart_item_data_from( $request );
		if ( ! Cart_Line_Replace::brings_choices( $data ) ) {
			return self::summary(
				array(
					'added'     => false,
					'replaced'  => false,
					'unchanged' => true,
				)
			);
		}
		$done = Cart_Line_Replace::replace( $key, $product_id, $variation_id, $variation, $data );
		if ( \is_wp_error( $done ) ) {
			return $done;
		}
		return self::summary(
			array(
				'added'    => true,
				'replaced' => true,
			)
		);
	}

	/**
	 * The basket summary a successful request answers with.
	 *
	 * @param array<string,mixed> $outcome What the request did.
	 * @return \WP_REST_Response
	 */
	private static function summary( array $outcome ): \WP_REST_Response {
		$cart = \WC()->cart;
		return new \WP_REST_Response(
			$outcome + array(
				'items_count' => (int) $cart->get_cart_contents_count(),
				'cart_total'  => \html_entity_decode(
					\wp_strip_all_tags( $cart->get_cart_total() ),
					ENT_QUOTES,
					'UTF-8'
				),
			),
			200
		);
	}

	// ── Direct Store-API bypass stub ──────────────────────────────────────────
	//
	// TODO (FR-MISSING-3 — Abuse Red-Team M-C5):
	// Implement a `woocommerce_store_api_validate_add_to_cart` filter to
	// enforce the same per-SKU qty cap on direct /wc/store/v1/cart/add-item
	// calls so clients cannot bypass the proxy by posting directly to the
	// Store API.
	//
	// Filter signature (unverified — confirm before implementing):
	// apply_filters(
	// 'woocommerce_store_api_validate_add_to_cart',
	// $product,          // WC_Product
	// $request_data      // array from the Store-API add-item request
	// )
	//
	// UNVERIFIED — confirm: search WooCommerce source for
	// `woocommerce_store_api_validate_add_to_cart` in
	// src/StoreApi/Routes/V1/CartAddItem.php (as of WC 10.x).
	// If the filter exists, throw a \Automattic\WooCommerce\StoreApi\Exceptions\RouteException
	// with code 'woocommerce_rest_cart_invalid_key' and a 400 status.
	// If it does not exist, use a different hook or a Store-API filter that
	// fires before the cart mutation.
}
