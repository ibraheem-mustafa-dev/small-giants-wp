<?php
/**
 * Everything this framework adds to each cart line of the WooCommerce Store API.
 *
 * The Store API's cart item carries no brand and no summary, so this adds
 * them as extension data under the `sgs` namespace:
 *   - `items[].extensions.sgs.brand`       the first brand term's name, or ''
 *   - `items[].extensions.sgs.brandLogo`   that brand's logo {url,width,height}
 *   - `items[].extensions.sgs.lineSummary` the line's summary lines (0, 1 or 2)
 *   - `items[].extensions.sgs.hasLenses`   whether the line carries priced add-ons
 *   - `items[].extensions.sgs.hasChoiceFlow` whether the line's product links a published choice flow
 *   - `items[].extensions.sgs.nameValue` / `nameAttribute` the attribute the item's name carries (shop wording), or ''
 *
 * ⚠️ A brand LOGO can only be drawn where this framework owns the renderer —
 * the bag drawer (src/blocks/cart/item-row-template.js). WooCommerce's own
 * cart and checkout line items run every value through their `ProductDetails`
 * component, which sanitises to `a, b, em, i, strong, br, abbr, span`: an
 * `<img>` is silently stripped there, with no warning and no error. Those two
 * surfaces can therefore only ever show the brand NAME. That is a documented
 * WooCommerce ceiling, not an unfinished edge — do not "fix" it by injecting
 * markup into a cart-item-data filter, which cannot work.
 *
 * ⚠️ ONE registration carries ALL of them, and it has to.
 * ExtendSchema::register_endpoint_data() stores each registration as
 * `$extend_data[ $endpoint ][ $namespace ]` — a plain assignment keyed on the
 * namespace. A SECOND registration naming `sgs` on the same endpoint does not
 * merge and does not raise an error: it silently REPLACES the first, and
 * whichever registered last is the only one the response carries. Splitting
 * these fields across two files would therefore drop one set with no warning.
 * Verified against the installed WooCommerce (11.1.0) at
 * src/StoreApi/Schemas/ExtendSchema.php.
 *
 * `hasLenses` is named for the shopper-facing QUESTION the bag asks, not for
 * any trade: it is true when the line has resolved priced add-ons, and the bag
 * drawer uses it to stop offering an action the shopper has already taken.
 *
 * Read-only data on WooCommerce's own endpoint: no new route, nothing written.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// The shared brand lookup. Required HERE rather than relying on
// render-helpers.php: this file is loaded from the plugin bootstrap, and its
// data callback runs inside a Store API response where a missing function
// would fatal the whole cart rather than one line.
require_once __DIR__ . '/helpers-brand-logo.php';
// The pop-up address the buy box gives a product's linked flow (sgs_buybox_linked_flow_modal_anchor).
require_once __DIR__ . '/buybox-linked-flow.php';

/**
 * The brand name and logo for one cart line, from the framework's shared
 * brand lookup (includes/helpers-brand-logo.php) — so a bag line, a product
 * card and the brand strip all resolve a brand the same way, through the
 * `sgs_product_card_brand_taxonomy` filter rather than a hardcoded taxonomy.
 *
 * @param array $cart_item A WooCommerce cart item.
 * @return array{name:string,url:string,width:int,height:int}
 */
function sgs_cart_item_brand( $cart_item ) {
	$brand = sgs_brand_logo_for_product( absint( $cart_item['product_id'] ?? 0 ) );

	return array(
		'name'   => $brand['name'],
		'url'    => $brand['url'],
		'width'  => $brand['width'],
		'height' => $brand['height'],
	);
}

/**
 * Whether a cart line's product links a published choice flow (the product's `_sgs_choice_flow` meta naming a published
 * `sgs_choice_flow` post, resolved as the buy box resolves it). The bag drawer offers its "finish configuring" link only on
 * such a line, since the link leads to the product page where that flow opens.
 *
 * @param array $cart_item A WooCommerce cart item.
 * @return bool
 */
function sgs_cart_item_has_choice_flow( $cart_item ) {
	$product_id = absint( $cart_item['product_id'] ?? 0 );
	if ( $product_id <= 0 || ! class_exists( '\SGS\Blocks\Sgs_Block_CPTs' ) ) {
		return false;
	}
	$slug = (string) get_post_meta( $product_id, '_sgs_choice_flow', true );
	return '' !== $slug && null !== \SGS\Blocks\Sgs_Block_CPTs::resolve_choice_flow( $slug );
}

/**
 * Where the bag's "add options" link leads (Spec 43 FR-43-31): the line's own product page with its colour and size, naming
 * the line (`sgs_line`, so finishing the flow replaces it) and the flow's pop-up (`#…`, so the flow opens over the page).
 * '' when the line has no flow left to finish, or its product has no page on this site.
 *
 * @param array $cart_item A WooCommerce cart item.
 * @return string
 */
function sgs_cart_item_configure_url( $cart_item ) {
	$product = $cart_item['data'] ?? null;
	$key     = (string) ( $cart_item['key'] ?? '' );
	if ( '' === $key || ! is_object( $product ) || ! sgs_cart_item_has_choice_flow( $cart_item ) ) {
		return '';
	}
	$permalink = (string) $product->get_permalink( $cart_item );
	$host      = (string) wp_parse_url( $permalink, PHP_URL_HOST );
	if ( '' === $permalink || ( '' !== $host && wp_parse_url( home_url(), PHP_URL_HOST ) !== $host ) ) {
		return '';
	}
	$slug = (string) get_post_meta( absint( $cart_item['product_id'] ?? 0 ), '_sgs_choice_flow', true );
	$flow = \SGS\Blocks\Sgs_Block_CPTs::resolve_choice_flow( $slug );
	if ( null === $flow ) {
		return '';
	}
	return esc_url_raw( add_query_arg( 'sgs_line', rawurlencode( $key ), $permalink ) . '#' . sgs_buybox_linked_flow_modal_anchor( $flow->post_name ) );
}

/**
 * All of this framework's extension data for one cart line.
 *
 * @param array $cart_item A WooCommerce cart item.
 * @return array{productId:int,nameValue:string,nameAttribute:string,brand:string,brandLogo:array,lineSummary:array<int,string>,hasLenses:bool,hasChoiceFlow:bool,configureUrl:string}
 */
function sgs_cart_item_extension_data( $cart_item ) {
	$cart_item = is_array( $cart_item ) ? $cart_item : array();
	$brand     = sgs_cart_item_brand( $cart_item );

	// The summary builder loads from includes/cart-line-summary/load.php. This
	// callback runs inside a REST response, where a missing function would
	// fatal the whole cart rather than one row, so an absent builder degrades
	// to no summary — the bag then falls back to WooCommerce's own rows.
	$has_builder = function_exists( '\SGS\Blocks\sgs_cart_line_summary_for_cart_item' );

	$named = $has_builder ? \SGS\Blocks\sgs_cart_line_summary_name_part( $cart_item ) : null;

	return array(
		'productId'     => absint( $cart_item['product_id'] ?? 0 ),
		'nameValue'     => null === $named ? '' : $named['value'],
		'nameAttribute' => null === $named ? '' : $named['key'],
		'brand'         => $brand['name'],
		'brandLogo'     => array(
			'url'    => $brand['url'],
			'width'  => $brand['width'],
			'height' => $brand['height'],
		),
		'lineSummary'   => $has_builder ? \SGS\Blocks\sgs_cart_line_summary_for_cart_item( $cart_item ) : array(),
		'hasLenses'     => $has_builder && \SGS\Blocks\sgs_cart_line_summary_has_addons( $cart_item ),
		'hasChoiceFlow' => sgs_cart_item_has_choice_flow( $cart_item ),
		'configureUrl'  => sgs_cart_item_configure_url( $cart_item ),
	);
}

/**
 * Register the extension data once the Store API is loaded.
 */
function sgs_register_cart_item_extensions() {
	if ( ! function_exists( 'woocommerce_store_api_register_endpoint_data' ) || ! class_exists( '\Automattic\WooCommerce\StoreApi\Schemas\V1\CartItemSchema' ) ) {
		return;
	}
	woocommerce_store_api_register_endpoint_data(
		array(
			'endpoint'        => \Automattic\WooCommerce\StoreApi\Schemas\V1\CartItemSchema::IDENTIFIER,
			'namespace'       => 'sgs',
			'data_callback'   => 'sgs_cart_item_extension_data',
			'schema_callback' => static function () {
				return array(
					'productId'     => array(
						'description' => __( 'The line\'s product: for a variation, the product it belongs to.', 'sgs-blocks' ),
						'type'        => 'integer',
						'readonly'    => true,
					),
					'nameValue'     => array(
						'description' => __( 'The attribute value the item name carries, or empty. Cleared once the name has it.', 'sgs-blocks' ),
						'type'        => 'string',
						'readonly'    => true,
					),
					'nameAttribute' => array(
						'description' => __( 'The attribute the item name carries, as the line\'s variation key, or empty.', 'sgs-blocks' ),
						'type'        => 'string',
						'readonly'    => true,
					),
					'brand'         => array(
						'description' => __( 'The product brand name.', 'sgs-blocks' ),
						'type'        => 'string',
						'readonly'    => true,
					),
					'brandLogo'     => array(
						'description' => __( 'The brand logo, when the brand has one. `url` is empty otherwise, and the bag line shows the brand name instead. The logo is always labelled with the brand name, never with the attachment alt text.', 'sgs-blocks' ),
						'type'        => 'object',
						'readonly'    => true,
						'properties'  => array(
							'url'    => array( 'type' => 'string' ),
							'width'  => array( 'type' => 'integer' ),
							'height' => array( 'type' => 'integer' ),
						),
					),
					'lineSummary'   => array(
						'description' => __( 'The line summary, one entry per display line.', 'sgs-blocks' ),
						'type'        => 'array',
						'items'       => array( 'type' => 'string' ),
						'readonly'    => true,
					),
					'hasLenses'     => array(
						'description' => __( 'Whether this line already carries priced add-ons.', 'sgs-blocks' ),
						'type'        => 'boolean',
						'readonly'    => true,
					),
					'hasChoiceFlow' => array(
						'description' => __( 'Whether the product on this line links a published choice flow.', 'sgs-blocks' ),
						'type'        => 'boolean',
						'readonly'    => true,
					),
					'configureUrl'  => array(
						'description' => __( 'The link that opens this line\'s choice flow and replaces the line when it is finished, or empty.', 'sgs-blocks' ),
						'type'        => 'string',
						'readonly'    => true,
					),
				);
			},
			'schema_type'     => ARRAY_A,
		)
	);
}
add_action( 'woocommerce_blocks_loaded', 'sgs_register_cart_item_extensions' );
