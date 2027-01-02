<?php
/**
 * Server-side render for sgs/buybox.
 *
 * Wires the standalone sgs/option-picker pills to the shipped product-card
 * Interactivity store (sgs/product-card), providing a full PDP buybox:
 * per-axis pickers, live price row, stock status, add-to-cart proxy form,
 * dismissible error region, and availability live region.
 *
 * Requires:  WooCommerce active + a published product in context. A simple product
 *            renders through the same markup as one implicit choice with no
 *            pickers (Product_Manifest::build_simple()). Any other type (gift card,
 *            grouped, external) renders through it too, with that type's own
 *            WooCommerce form where the pickers and the add button stand
 *            (Product_Manifest::build_own_form()).
 * Fallback:  do_blocks() of core woocommerce/product-price +
 *            woocommerce/add-to-cart-with-options for manifest-null, cap-exceeded,
 *            no-product and WC-absent cases.
 *
 * Engine:    mounts data-wp-interactive="sgs/product-card" — INTENTIONAL.
 *            That store IS the shipped configurator (proxy wire, 409 re-sync,
 *            availability). No duplication.
 *
 * Module loading: we resolve the product-card view-script-module IDs from the
 * block type registry and enqueue them so the engine loads on PDPs that have no
 * sgs/product-card block present.
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    InnerBlocks content — optional extras dropped below
 *                            the add-to-cart form (FR-Wave-B, §8g below). Empty
 *                            on every buybox that has no children.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 * @since   1.17.0 (FR-30-7)
 */

defined( 'ABSPATH' ) || exit;

// NOTE: WC class checks are ALL lazy (inside class_exists gates) — never at
// file scope. File-scope WC class references fatal the whole site when this
// file is required before WooCommerce loads (memory: file-scope-wc-class-extends-must-load-lazily).

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-press.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-product-manifest.php';
require_once dirname( __DIR__, 3 ) . '/includes/configurator-seed.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-configurator-pricing.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-value-ladder.php';
require_once dirname( __DIR__, 3 ) . '/includes/product-rrp.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-modal-cta.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-guided.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-pinned-product.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-linked-flow.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-note.php';
require_once __DIR__ . '/configurator-look.php';
require_once __DIR__ . '/extras.php';
require_once __DIR__ . '/picker-label-map.php';
require_once dirname( __DIR__, 3 ) . '/includes/buybox-picker-band.php';
require_once __DIR__ . '/picker-variation-swatch.php';
require_once __DIR__ . '/gallery-saving-badge.php';
require_once __DIR__ . '/gallery-sticker.php';
require_once __DIR__ . '/border-parts.php';
require_once __DIR__ . '/spacing.php';
require_once __DIR__ . '/gallery-width.php';
require_once __DIR__ . '/part-colours.php';
require_once __DIR__ . '/quantity.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-hover-state.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-colour-variants.php';

// ---------------------------------------------------------------------------
// NO-INLINE (Spec 32 / per-block migration contract): a CSS-length sanitiser
// for box/side values (mirrors sgs/label + sgs/heading). Margin has a scoped
// no-inline treatment on this block; padding is off. Colour (background +
// text, flat-or-gradient, resting + hover) is owned by the block-private
// backgroundColour*/textColour* attrs below, emitted via the shared
// five-variant colour helpers — supports.color's sub-flags are all false so
// nothing native competes with the SGS colour panel.
// ---------------------------------------------------------------------------

/* ── 1. Resolve product ──────────────────────────────────────────────────── */

// Core-blocks fallback markup (FR-30-2): WC absent, no product, a product with no manifest (not published, or a simple one
// with no price) and cap-exceeded fall back to the standard WC gallery, price and add-to-cart. The markup lives in
// includes/buybox-linked-flow.php::sgs_buybox_core_fallback_parts().
$buybox_core_fallback_parts = sgs_buybox_core_fallback_parts();
$buybox_core_fallback       = $buybox_core_fallback_parts['head'] . $buybox_core_fallback_parts['cart'];

// usesContext['postId'] resolves to the current queried post on a PDP template.
$buybox_post_id = isset( $block->context['postId'] ) ? absint( $block->context['postId'] ) : 0;
if ( 0 === $buybox_post_id ) {
	$buybox_post_id = absint( get_queried_object_id() );
}

// A pinned product (`buyboxProductId`) replaces the context post for everything below; a pin the viewer may not read
// renders nothing at all (sgs_buybox_resolve_product_id()).
$buybox_pinned_id = absint( $attributes['buyboxProductId'] ?? 0 );
if ( $buybox_pinned_id > 0 ) {
	$buybox_post_id = sgs_buybox_resolve_product_id( $buybox_post_id, $buybox_pinned_id );
	if ( $buybox_post_id <= 0 ) {
		return;
	}
}

// The photo sticker's words from the product's own card badge when galleryStickerSource is "product" (gallery-sticker.php).
$attributes = sgs_buybox_gallery_sticker_from_product( $attributes, $buybox_post_id );

/* ── 2. Guard: WooCommerce absent or no product ──────────────────────────── */

if ( ! class_exists( 'WooCommerce' ) || $buybox_post_id <= 0 ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- do_blocks output is pre-sanitised.
	echo do_blocks( $buybox_core_fallback );
	return;
}

$product = wc_get_product( $buybox_post_id );

if ( ! $product instanceof \WC_Product ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo do_blocks( $buybox_core_fallback );
	return;
}

/* ── 3-4. Build manifest: a variable product's choices, or a simple product's one implicit choice ── */

// A simple product renders through the same markup and settings as a variable one with nothing to choose (the button kit
// applies theme-wide, Bean 2026-11-21): no pickers, and its own Add to Cart posting the product itself. A type the buy box
// has no picker for (gift card, grouped, external) renders the same way, with that type's own WooCommerce form in place of
// the pickers and the add button (8d below): the cart proxy posts none of that form's fields.
$buybox_own_form = ! $product->is_type( array( 'simple', 'variable' ) );
if ( $product->is_type( 'variable' ) ) {
	$manifest = \SGS\Blocks\Product_Manifest::build( $buybox_post_id );
} else {
	$manifest = $buybox_own_form ? \SGS\Blocks\Product_Manifest::build_own_form( $buybox_post_id ) : \SGS\Blocks\Product_Manifest::build_simple( $buybox_post_id );
}

if ( null === $manifest ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo do_blocks( $buybox_core_fallback );
	return;
}

// Whether the product can go in the basket at all. A variation's own stock and purchasability ride in its combination
// (`inStock`) and the cart proxy; a simple product that WooCommerce will not sell (a catalogue-only product) shows its
// price and photos with no Add to Cart, no flow opener, no note and no add-to-basket bar, as WooCommerce would. The same
// parts stay off where the product type's own form does the buying: WooCommerce decides there what can be bought.
$buybox_can_buy = ! $buybox_own_form && ( $product->is_type( 'variable' ) || $product->is_purchasable() );

/*
 * Deep-link preselection: a product card's colour swatch appends
 * `attribute_{taxonomy}={slug}` to the product link, so the page opens on that
 * option instead of the manifest's own default. Applied here, before anything
 * reads `defaultKey`/`defaultAxes`, so the seeded context, the pickers'
 * `defaultSelected`, the SSR price and the SSR photo all agree. The URL value
 * is accepted only when it matches one of this product's own term slugs AND
 * resolves to a real variation — includes/helpers-preselect-url.php.
 */
$manifest = sgs_preselect_apply_to_manifest( $manifest );

/* ── 4b. Guided layout (Spec 43 FR-43-23) — resolved early so both the wrapper class (below) and the 8b picker section can read it. ── */
$buybox_layout = (string) ( $attributes['buyboxLayout'] ?? 'standard' );
if ( $buybox_own_form || ! in_array( $buybox_layout, array( 'standard', 'guided', 'configurator' ), true ) ) {
	$buybox_layout = 'standard';
}
$buybox_is_guided        = ( 'guided' === $buybox_layout );
$buybox_is_configurator  = ( 'configurator' === $buybox_layout );
$buybox_cfg_state        = array();
$buybox_cfg_form_id      = '';
$buybox_cfg_heading_n    = 0;
$buybox_cfg_side_picker  = '';
$buybox_cfg_default_keys = array();
$buybox_cfg_order        = array();
$buybox_cfg_axis_html    = array();
if ( $buybox_is_configurator ) {
	// The "Pick a set" mode: pick-several groups, preview and summary (configurator.php). Loaded only in this mode.
	require_once dirname( __DIR__, 3 ) . '/includes/configurator-picks/functions.php';
	require_once dirname( __DIR__, 3 ) . '/includes/configurator-picks/class-configurator-groups.php';
	require_once __DIR__ . '/configurator.php';
	$buybox_cfg_state = sgs_buybox_configurator_state( $attributes, $buybox_post_id );
}

/* ── 5. Build seeded context (mirrors product-card L444-504 exactly) ─────── */

$decimals = $manifest['decimals'];
$def      = $manifest['combos'][ $manifest['defaultKey'] ];

// Tax-display mode (same logic as product-card — 'auto' default on this block).
$tax_mode     = 'auto';
$price_suffix = wp_strip_all_tags( (string) get_option( 'woocommerce_price_display_suffix', '' ) );
$price_suffix = sanitize_text_field( trim( str_replace( array( '{price_including_tax}', '{price_excluding_tax}' ), '', $price_suffix ) ) );

$price_display   = sgs_configurator_mode_price( $def, $tax_mode, $decimals, $price_suffix );
$show_sale       = ( null !== $def['saleMinor'] );
$regular_display = $show_sale
	? sgs_configurator_mode_regular( $def, $tax_mode, $decimals )
	: '';
$pct_display     = '';
if ( $def['pctOff'] > 0 ) {
	/* translators: %d is the discount percentage, e.g. "30% off". */
	$pct_display = sprintf( __( '%d%% off', 'sgs-blocks' ), $def['pctOff'] );
}

$stock_text = $def['inStock'] ? '' : __( 'Out of stock', 'sgs-blocks' );

// FR-Wave-B: RRP saving pill (extras.php) — SSR-only, default combo, off
// unless an RRP meta key is configured (any-client: no hardcoded meta key).
$buybox_rrp_format = sanitize_key( (string) ( $attributes['rrpSavingFormat'] ?? 'amount' ) );
if ( ! in_array( $buybox_rrp_format, array( 'amount', 'percentage' ), true ) ) {
	$buybox_rrp_format = 'amount';
}
// Customisable saving-pill prefix ("Save" / "You save" / …).
// '' would still resolve to the translated "Save" inside the helper, but the
// block.json default is the literal "Save" (matches soldOutLabel/
// unavailableLabel's own literal-default convention on this block).
$buybox_rrp_prefix = sanitize_text_field( (string) ( $attributes['rrpSavingPrefix'] ?? 'Save' ) );
$buybox_rrp        = sgs_product_rrp_saving(
	$buybox_post_id,
	(string) ( $attributes['rrpMetaKey'] ?? '' ),
	(int) $def['priceMinor'],
	(int) $decimals,
	$buybox_rrp_format,
	$buybox_rrp_prefix
);

// Struck-through "RRP <amount>" beside the price, shown only
// when the saving pill itself applies (same DEFAULT-combo-only, SSR-only
// scope as the pill).
$buybox_rrp_show_price = (bool) ( $attributes['rrpShowPrice'] ?? false );

// FR-Wave-B: stock-status indicator (extras.php) — SSR-only, default combo.
// Existing $stock_text/hidden behaviour is untouched unless showStockStatus is on.
$buybox_show_stock_status = (bool) ( $attributes['showStockStatus'] ?? false );
$buybox_stock_in_label    = (string) ( $attributes['stockInStockLabel'] ?? '' );
// A simple product's combination has no variation: its low-stock reading is the product's own.
$buybox_stock_status      = sgs_buybox_stock_status( (int) $def['variationId'] > 0 ? (int) $def['variationId'] : $buybox_post_id, (bool) $def['inStock'], $stock_text, $buybox_stock_in_label );

// Computed early (ahead of $wrapper_attrs below, which embeds the
// term-label map as a data attribute) rather than inline in the §8b picker
// loop where it is also read.
$buybox_picker_show_selected_value = (bool) ( $attributes['pickerShowSelectedValue'] ?? false );
$buybox_picker_term_label_map      = $buybox_picker_show_selected_value ? sgs_buybox_picker_term_label_map( $manifest['axes'] ?? array() ) : array();

// "Which size am I?"-style link at the right of ONE named axis's
// label row. Computed early for the same reason as the early computation above (the scoped-CSS
// section below needs to know whether the shared '.sgs-buybox__picker-label-row'
// markup is needed at all, for EITHER F1 or F2).
$buybox_picker_link_axis = sanitize_key( (string) ( $attributes['pickerLabelLinkAxis'] ?? '' ) );
$buybox_picker_link_text = (string) ( $attributes['pickerLabelLinkText'] ?? '' );
$buybox_picker_link_url  = esc_url_raw( (string) ( $attributes['pickerLabelLinkUrl'] ?? '' ) );
$buybox_picker_has_link  = '' !== $buybox_picker_link_axis && '' !== $buybox_picker_link_text && '' !== $buybox_picker_link_url;

// Per-unit and discount (mirrors product-card B3 pattern).
// FR-30-8: operator-configurable denomination — sanitised attr wins when non-empty.
$per_unit_denomination_raw = sanitize_text_field( $attributes['perUnitDenomination'] ?? '' );
if ( '' !== $per_unit_denomination_raw ) {
	$per_unit_template = $per_unit_denomination_raw;
} else {
	/* translators: %s is the unit label, e.g. "per bar" or "per 100g". */
	$per_unit_template = __( 'per %s', 'sgs-blocks' );
}
$per_unit_display = sgs_configurator_per_unit_display( $def, $tax_mode, $decimals, $per_unit_template );

// The instalments note under the add-to-cart button (instalmentsNote, the twin of sgs/cart's panelInstalmentsNote):
// its %s is the current price over instalmentsCount, formatted as the price is, and product-card/view.js recomputes
// it from context.instalmentsCount when a variation is picked. The note hides at an amount of 0 (a free product or
// variation) and when the variation is out of stock, as the cart drawer's hides at a 0 total (context.instalmentsHidden).
// The three context keys exist only while a note is set.
$buybox_instalments_note   = trim( (string) ( $attributes['instalmentsNote'] ?? '' ) );
$buybox_instalments_count  = max( 1, absint( $attributes['instalmentsCount'] ?? 3 ) );
$buybox_instalments_minor  = sgs_instalment_minor( (int) $def['priceMinor'], $buybox_instalments_count );
$buybox_instalments_shown  = '' !== $buybox_instalments_note && $buybox_instalments_minor > 0
	? sgs_configurator_format_minor( $buybox_instalments_minor, $decimals )
	: '';
$buybox_instalments_hidden = $buybox_instalments_minor <= 0 || empty( $def['inStock'] );
$discount_label   = ( null !== $def['saleMinor'] )
	? __( 'Sale', 'sgs-blocks' )
	: ( isset( $def['discountLabel'] ) ? (string) $def['discountLabel'] : '' );

// FR-30-8: Comparative value-ladder (mirrors product-card render.php §Step 3).
// Built here — after $manifest is confirmed non-null and $tax_mode / $decimals
// are resolved — and stored in $buybox_ladder / $buybox_ladder_hidden for use
// inside the ob_start() render region below.

// 3a. Reference price with strict attestation guard (legal: FR-28-16).
$buybox_base_pence = (int) absint( get_post_meta( $buybox_post_id, '_sgs_base_price_pence', true ) );
$buybox_attested   = ( '1' === (string) get_post_meta( $buybox_post_id, '_sgs_base_price_attested', true ) );
$buybox_base_pence = ( $buybox_base_pence > 0 && $buybox_attested ) ? $buybox_base_pence : null;

// 3b. Framing mode from block attribute.
$buybox_framing_mode = sanitize_key( $attributes['framingMode'] ?? 'loss-aversion' );
if ( ! in_array( $buybox_framing_mode, array( 'savings', 'loss-aversion', 'neutral' ), true ) ) {
	$buybox_framing_mode = 'loss-aversion';
}

// 3c. Decoy flag from block attribute (no per-product meta override needed for buybox).
$buybox_decoy_enabled = (bool) ( $attributes['decoyEnabled'] ?? false );

// 3d. Enrich a copy of the FULL manifest combos with termLabel (mirrors product-card §3d).
$buybox_size_term_map = array();
$buybox_size_axis_key = '';

if ( ! empty( $manifest['axes'] ) ) {
	$buybox_operator_axis_key = sanitize_key( (string) get_post_meta( $buybox_post_id, '_sgs_pack_size_axis', true ) );
	$buybox_by_operator       = null;
	$buybox_by_label          = null;
	$buybox_by_first          = null;

	foreach ( $manifest['axes'] as $buybox_axis_def ) {
		$buybox_axis_tax = $buybox_axis_def['taxonomy'] ?? '';
		if ( '' === $buybox_axis_tax ) {
			continue;
		}
		if ( '' !== $buybox_operator_axis_key && $buybox_axis_tax === $buybox_operator_axis_key ) {
			$buybox_by_operator = $buybox_axis_def;
		}
		if ( null === $buybox_by_label && preg_match( '/size/i', (string) ( $buybox_axis_def['label'] ?? '' ) ) ) {
			$buybox_by_label = $buybox_axis_def;
		}
		if ( null === $buybox_by_first ) {
			$buybox_by_first = $buybox_axis_def;
		}
	}

	$buybox_size_axis = $buybox_by_operator ?? $buybox_by_label ?? $buybox_by_first;
	if ( null !== $buybox_size_axis ) {
		$buybox_size_axis_key = (string) ( $buybox_size_axis['taxonomy'] ?? '' );
		foreach ( (array) ( $buybox_size_axis['terms'] ?? array() ) as $buybox_term_row ) {
			$buybox_t_slug  = (string) ( $buybox_term_row['slug'] ?? '' );
			$buybox_t_label = (string) ( $buybox_term_row['label'] ?? '' );
			if ( '' !== $buybox_t_slug ) {
				$buybox_size_term_map[ $buybox_t_slug ] = $buybox_t_label;
			}
		}
	}
}

$buybox_ladder_combos = $manifest['combos']; // Full combos, not $seed_combos.
if ( '' !== $buybox_size_axis_key && ! empty( $buybox_size_term_map ) ) {
	foreach ( $buybox_ladder_combos as $buybox_c_key => &$buybox_c_val ) {
		foreach ( explode( '|', $buybox_c_key ) as $buybox_part ) {
			$buybox_colon = strpos( $buybox_part, ':' );
			if ( false === $buybox_colon ) {
				continue;
			}
			$buybox_part_tax  = substr( $buybox_part, 0, $buybox_colon );
			$buybox_part_slug = substr( $buybox_part, $buybox_colon + 1 );
			if ( $buybox_part_tax === $buybox_size_axis_key && isset( $buybox_size_term_map[ $buybox_part_slug ] ) ) {
				$buybox_c_val['termLabel'] = $buybox_size_term_map[ $buybox_part_slug ];
				break;
			}
		}
	}
	unset( $buybox_c_val );
}

// 3e. Build ladder rows.
$buybox_ladder = function_exists( 'sgs_value_ladder' )
	? sgs_value_ladder( $buybox_ladder_combos, $buybox_base_pence, $buybox_framing_mode, $buybox_decoy_enabled, $tax_mode, $decimals )
	: array();

$buybox_ladder_hidden = ( count( $buybox_ladder ) < 2 );

// Operator-configurable labels (from block attributes).
$sold_out_label    = sanitize_text_field( $attributes['soldOutLabel'] ?? __( '(sold out)', 'sgs-blocks' ) );
$unavailable_label = sanitize_text_field( $attributes['unavailableLabel'] ?? __( '(unavailable)', 'sgs-blocks' ) );

// FR-30-10 Step-10a (all-variation fix): build the gallery DATA-ISLAND from the
// FULL combos (not the lean seed). Every combo with a >=2-image gallery is keyed
// by its combo key; the island is emitted as an on-page JSON <script> inside the
// .sgs-buybox wrapper (NOT subject to the builder data limit), so EVERY variation's
// gallery is available to the store on swap, not just the few that fit the seed.
$buybox_gallery_island = array();
foreach ( $manifest['combos'] as $buybox_island_key => $buybox_island_combo ) {
	if ( ! empty( $buybox_island_combo['gallery'] )
		&& is_array( $buybox_island_combo['gallery'] )
		&& count( $buybox_island_combo['gallery'] ) >= 2 ) {
		$buybox_gallery_island[ $buybox_island_key ] = $buybox_island_combo['gallery'];
	}
}

// Lean seed for the builder data limit (mirrors product-card M-C9).
// sgs_lean_seed_combos keeps gallery arrays when count >= 2, empties when < 2.
$seed_combos = sgs_lean_seed_combos( $manifest['combos'] );

// FR-30-10 Step-10a (all-variation fix): shrink the seed so it never trips the
// builder data limit regardless of variation count. Only the DEFAULT combo keeps its
// gallery (for SSR/first-paint parity with gallery-col.php); every other combo's
// gallery is emptied in the seed and comes from the data-island on swap instead.
foreach ( $seed_combos as $buybox_seed_key => &$buybox_seed_combo ) {
	if ( $buybox_seed_key !== $manifest['defaultKey'] ) {
		$buybox_seed_combo['gallery'] = array();
	}
}
unset( $buybox_seed_combo );

// FR-30-10 Step-10a: resolve gallery seed values from the default combo.
// Mirrors product-card context L509-511 exactly.
$uid                = 'sgs-bb-' . sgs_instance_scope_hash( $attributes, $block, wp_json_encode( $block->context ) );
$buybox_def_gallery = isset( $def['gallery'] ) && is_array( $def['gallery'] ) ? $def['gallery'] : array();
$buybox_img_src     = ! empty( $buybox_def_gallery[0]['url'] )
	? $buybox_def_gallery[0]['url']
	: ( '' !== $def['imageUrl'] ? $def['imageUrl'] : '' );

// WCAG fallback: empty image alt falls back to the product name. applyPillSelection
// never updates ctx.imageAlt, so this seeded value persists across swaps too.
$buybox_img_alt = ! empty( $buybox_def_gallery[0]['alt'] )
	? $buybox_def_gallery[0]['alt']
	: ( $product instanceof \WC_Product ? $product->get_name() : '' );

// The main photo goes through the shared renderer with the attachment id, so it prints the file WordPress picks for the
// size (`src`) and every resized copy (`srcset`), not the thumbnail the strip uses. The interactive store binds the
// same two values (`context.imageSrc`, `context.imageSrcset`), so they are seeded from what was printed: a seed that
// differed would replace the printed pair when the page wakes. An entry with no attachment id (an external image
// address) prints its one file with no `srcset`, as before.
$buybox_main_attrs = sgs_pcm_picture_attrs( $attributes, 'main' );
if ( function_exists( 'is_singular' ) && is_singular( 'product' ) && $product instanceof \WC_Product && (int) get_queried_object_id() === (int) $product->get_id() && 'later' !== ( $attributes['mainLoading'] ?? '' ) ) {
	// A product page's own buybox is its page's lead content (single-product.html prints it before the post content), so
	// its main photo asks to load first unless the author chose Later.
	$buybox_main_attrs['mainLoading'] = 'first';
}
$buybox_first = isset( $buybox_def_gallery[0] ) && is_array( $buybox_def_gallery[0] ) ? $buybox_def_gallery[0] : array();
$buybox_main  = array(
	'html'   => '',
	'css'    => '',
	'src'    => '',
	'srcset' => '',
);
if ( '' !== (string) $buybox_img_src ) {
	$buybox_main = sgs_pcm_main_image(
		'main',
		$buybox_main_attrs,
		$uid . '-main',
		array(
			'url'    => (string) $buybox_img_src,
			'width'  => (int) ( $buybox_first['w'] ?? 0 ),
			'height' => (int) ( $buybox_first['h'] ?? 0 ),
			'id'     => (int) ( $buybox_first['id'] ?? 0 ),
			'alt'    => (string) $buybox_img_alt,
		),
		false,
		array(
			'block'       => 'sgs/buybox',
			'class'       => 'product-card-img sgs-buybox__main-photo',
			'bind'        => true,
			// The photo is as wide as its gallery column, not the whole row (gallery-width.php).
			'avail'       => sgs_buybox_gallery_avail( $attributes, class_exists( 'Sgs_Layout_Width' ) ? Sgs_Layout_Width::own() : null ),
			// Unless the `main` slot sizes the photo itself, style.css draws it in a square frame (`.product-card__media`
			// aspect-ratio 1 / 1), so a landscape photo is cropped at the sides and needs a file wider than the column.
			'frame_ratio' => sgs_pcm_sized( $attributes, 'main' ) ? '' : '1 / 1',
		)
	);
	if ( '' !== $buybox_main['src'] ) {
		$buybox_img_src = $buybox_main['src'];
	}
}
$buybox_thumbs_hidden = count( $buybox_def_gallery ) < 2;

/*
 * Draggable + Inertia roster opt-in (Spec 38 FR-38-13, register Step 3),
 * mirroring sgs/gallery / sgs/post-grid / sgs/google-reviews.
 *
 * Emitted on `.product-card__thumbs` — the DESCENDANT that actually scrolls
 * (buybox/style.css: `.sgs-buybox .product-card__thumbs` is the
 * `overflow-x: auto` + `scroll-snap-type: x mandatory` flex row), NOT the
 * block root, which never scrolls (block.json's `providesNatively` entry
 * already suppresses the generic "Scroll & effects" picker for exactly this
 * reason). Gated on the same `!$buybox_thumbs_hidden` condition the strip's
 * own visibility uses — fewer than 2 images means nothing to drag, so the
 * attribute is never emitted onto a strip that's `hidden` anyway. The shared
 * runtime (shared/effects/gsap/fx-draggable.js) structurally re-verifies the
 * element is a genuine native horizontal scroller before touching it.
 */
$buybox_drag_to_scroll = (bool) ( $attributes['dragToScroll'] ?? false );
$buybox_drag_momentum  = (bool) ( $attributes['dragMomentum'] ?? true );

/*
 * Infinite loop (Spec 38 §11 loop FR). A SEPARATE marker from
 * `data-sgs-fx="draggable"` above — Bean's ruling that looping is an
 * independent control, not a value of the shared `fx` grammar, and both can
 * be present on the SAME element at once. `shared/effects/fx-carousel-loop.js`
 * reads this; it never touches `gsap/fx-draggable.js`. Reuses the SAME
 * `!$buybox_thumbs_hidden` gate as drag — fewer than 2 images means nothing
 * to loop, which is exactly when the strip is `hidden` anyway.
 */
$buybox_loop_carousel = (bool) ( $attributes['loopCarousel'] ?? false );

$buybox_thumbs_fx_attr = '';
if ( ! $buybox_thumbs_hidden && $buybox_drag_to_scroll ) {
	$buybox_thumbs_fx_attr = ' data-sgs-fx="draggable"';
	if ( ! $buybox_drag_momentum ) {
		$buybox_thumbs_fx_attr .= ' data-sgs-fx-momentum="false"';
	}
}
if ( ! $buybox_thumbs_hidden && $buybox_loop_carousel ) {
	$buybox_thumbs_fx_attr .= ' data-sgs-loop="1"';
}

// Context array — key shape is IDENTICAL to product-card (L445-504).
// Gallery keys now seeded with real values from the default combo (FR-30-10 Step-10a).
// ctaBehaviour fixed to 'add-to-cart' (buybox always adds, no learn-more mode).
$context = array(
	'productId'           => (string) $buybox_post_id,
	'addToCartId'         => absint( $product->get_id() ),
	'decimals'            => $decimals,
	'currencySymbol'      => $manifest['currencySymbol'],
	'combos'              => $seed_combos,
	'axes'                => $manifest['axes'],
	'selectedAxes'        => $manifest['defaultAxes'],
	'selectedKey'         => $manifest['defaultKey'],
	'selectedVariationId' => (int) $def['variationId'],
	'priceDisplay'        => $price_display,
	'regularDisplay'      => $regular_display,
	'pctDisplay'          => $pct_display,
	'taxDisplayMode'      => $tax_mode,
	'priceSuffix'         => ( 'inc-suffix' === $tax_mode ) ? $price_suffix : '',
	'vatLabel'            => __( 'VAT', 'sgs-blocks' ),
	'showSale'            => $show_sale,
	'hideSale'            => ! $show_sale,
	'stockText'           => $stock_text,
	'inStock'             => (bool) $def['inStock'],
	// FR-30-10 Step-10a: real gallery seed (was neutral '' / '' / [] / true before).
	'imageSrc'            => $buybox_img_src,
	'imageSrcset'         => $buybox_main['srcset'],
	'imageAlt'            => $buybox_img_alt,
	'pending'             => false,
	'restNonce'           => wp_create_nonce( 'wp_rest' ),
	'availabilityNote'    => '',
	'perUnitDisplay'      => $per_unit_display,
	'perUnitHidden'       => ( '' === $per_unit_display ),
	'perUnitTemplate'     => $per_unit_template,
	'discountLabel'       => $discount_label,
	'discountHidden'      => ( '' === $discount_label ),
	'saleLabel'           => __( 'Sale', 'sgs-blocks' ),
	// FR-30-10 Step-10a: real gallery seed (mirrors product-card L509-511).
	'gallery'             => $buybox_def_gallery,
	'thumbsHidden'        => $buybox_thumbs_hidden,
	'selectedThumb'       => 0,
	// buybox always add-to-cart (no buy-now / learn-more modes at P1).
	'ctaBehaviour'        => 'add-to-cart',
	'checkoutUrl'         => '',
	// Operator-configurable unavailability labels (FR-30-7).
	// Seeded into context so applyAvailability() reads them with current literals as defaults.
	'soldOutLabel'        => $sold_out_label,
	'unavailableLabel'    => $unavailable_label,
);
// The shop's symbol side and marks, when they are not the script's own defaults.
$context += sgs_currency_format_context();
if ( '' !== $buybox_instalments_note ) {
	$context['instalmentsCount']   = $buybox_instalments_count;
	$context['instalmentsDisplay'] = $buybox_instalments_shown;
	$context['instalmentsHidden']  = $buybox_instalments_hidden;
}

/* ── 6. Builder data limit: sgs_configurator_context_cap_bytes() (24 KB unless a site raises it per product) ── */

if ( strlen( wp_json_encode( $context ) ) > sgs_configurator_context_cap_bytes( (int) $product->get_id() ) ) {
	// Cap exceeded — fall back to core WC blocks.
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	echo do_blocks( $buybox_core_fallback );
	return;
}

// The quantity control (showQuantity): null where none is printed. Its keys join after the data limit above, so switching
// it on never tips a product into the core fallback.
$buybox_qty = sgs_buybox_quantity_state( $attributes, $product, $manifest, $tax_mode, $decimals, $price_suffix );
if ( null !== $buybox_qty ) {
	$context += sgs_buybox_quantity_context( $buybox_qty, $context['productId'] );
}

/*
 * ── 7. Enqueue the product-card view-script module ──────────────────────────
 * The buybox mounts sgs/product-card's store — we must enqueue it even when
 * no sgs/product-card block is present on this page. Resolve the registered
 * module ID from the block type registry (authoritative, no guessing).
 */
// NOTE: if sgs/product-card is ever deregistered, $card_type is null and the
// module is never enqueued — the buybox renders its SSR HTML with no
// interactivity (the no-JS form fallback still navigates). Silent progressive
// degradation by design; check this first if the configurator "stops working".
$card_type = WP_Block_Type_Registry::get_instance()->get_registered( 'sgs/product-card' );
if ( $card_type ) {
	$module_ids = isset( $card_type->view_script_module_ids ) ? (array) $card_type->view_script_module_ids : array();
	foreach ( $module_ids as $module_id ) {
		wp_enqueue_script_module( $module_id );
	}
}

/* ── 8. Render ───────────────────────────────────────────────────────────── */

$product_permalink = esc_url( get_permalink( $buybox_post_id ) );

// CTA label.
$add_to_cart_label_raw = $attributes['addToCartLabel'] ?? '';
$add_to_cart_label     = '' !== trim( sgs_authored_text_plain( $add_to_cart_label_raw ) )
	? (string) $add_to_cart_label_raw
	: __( 'Add to Cart', 'sgs-blocks' );

// Spec 43 Phase 3/4 §5a — the button either adds to the cart (default) or
// opens an sgs/modal (typically holding a choice-flow) instead. Falls back to
// cart mode when 'modal' is selected but no modal anchor is set — never a
// button that opens nothing.
$add_to_cart_action = sanitize_key( (string) ( $attributes['addToCartAction'] ?? 'cart' ) );
if ( ! in_array( $add_to_cart_action, array( 'cart', 'modal' ), true ) ) {
	$add_to_cart_action = 'cart';
}
$add_to_cart_modal_id    = sanitize_text_field( (string) ( $attributes['addToCartModalId'] ?? '' ) );
$add_to_cart_opens_modal = ( 'modal' === $add_to_cart_action && '' !== $add_to_cart_modal_id );

// Spec 43 FR-43-25 — a product-linked Choice Flow auto-wires this same modal
// mode when no explicit addToCartAction:modal already wins (includes/buybox-
// linked-flow.php owns the decision + the resolved flow post).
// A product that cannot be bought gets no flow (product 0 links none).
$buybox_linked_flow_wire = sgs_buybox_apply_linked_flow( $buybox_can_buy ? $buybox_post_id : 0, $buybox_is_guided, $add_to_cart_action, $add_to_cart_modal_id, $add_to_cart_opens_modal, ! empty( $attributes['keepAddToCartWithFlow'] ) );
$add_to_cart_action      = $buybox_linked_flow_wire['action'];
$add_to_cart_modal_id    = $buybox_linked_flow_wire['modal_id'];
$add_to_cart_opens_modal = $buybox_linked_flow_wire['opens_modal'];
$buybox_linked_flow_post = $buybox_linked_flow_wire['flow'];
$add_to_cart_label       = '' !== $buybox_linked_flow_wire['label'] ? $buybox_linked_flow_wire['label'] : $add_to_cart_label;
$buybox_keep_flow        = $buybox_linked_flow_wire['keep'];
// The words after a good add: the button's, and the bar's where they differ.
$buybox_added_attr     = sgs_added_words_attr( $attributes['addedLabel'] ?? '' );
$buybox_bar_added_attr = sgs_added_words_attr( $attributes['stickyBarAddedLabel'] ?? '' );
$buybox_bar_added_attr = '' !== $buybox_bar_added_attr ? $buybox_bar_added_attr : $buybox_added_attr;
// openerBeforeAddToCart: the kept wrapper prints the flow's opener before the form instead of after it.
$buybox_opener_first     = $buybox_keep_flow && ! empty( $attributes['openerBeforeAddToCart'] );

// Add-to-cart button style preset + optional price display.
// sgs_buybox_add_to_cart_class() allowlists to '' (today's look) or
// primary|secondary|outline (extras.php) — style.css's
// `.buybox__add-to-cart--{style}` rules read the SAME
// `--wp--custom--button-presets--{style}--*` tokens sgs/button's own presets
// do, so the two stay visually matched without depending on sgs/button's
// stylesheet being enqueued on this page.
$add_to_cart_style_class = sgs_buybox_add_to_cart_class( sanitize_key( (string) ( $attributes['addToCartStyle'] ?? '' ) ) );
$add_to_cart_show_price  = (bool) ( $attributes['addToCartShowPrice'] ?? false );
// The joiner printed between the label and the price ("·"), decorative; '' prints none.
$add_to_cart_price_separator = sanitize_text_field( (string) ( $attributes['addToCartPriceSeparator'] ?? '' ) );
// Cart icon show/hide (cart-mode form only — buybox-modal-cta.php's
// own markup is outside this block's file scope) and the hover-lift modifier
// (style.css pairs this class with the site-wide button hover transform and
// timing, falling back to a 2px lift when the site sets none).
$add_to_cart_show_icon  = (bool) ( $attributes['addToCartShowIcon'] ?? true );
$add_to_cart_hover_lift = (bool) ( $attributes['addToCartHoverLift'] ?? false );

$add_to_cart_button_classes = 'wp-element-button buybox__add-to-cart';
if ( '' !== $add_to_cart_style_class ) {
	$add_to_cart_button_classes .= ' buybox__add-to-cart--' . $add_to_cart_style_class;
}
if ( $add_to_cart_show_price ) {
	$add_to_cart_button_classes .= ' buybox__add-to-cart--show-price';
}
if ( $add_to_cart_hover_lift ) {
	$add_to_cart_button_classes .= ' buybox__add-to-cart--hover-lift';
}
// A linked flow without the keep setting turns Add to Cart itself into the flow's opener: the opener's own look settings
// (`flowOpener*`) apply to it, as they do to the opener beside a kept Add to Cart (includes/buybox-linked-flow.php). With no
// setting set the class list is as it always was.
if ( $buybox_linked_flow_post instanceof \WP_Post && ! $buybox_keep_flow ) {
	$add_to_cart_button_classes .= sgs_buybox_flow_opener_cta_classes( $attributes );
}

// ---------------------------------------------------------------------------
// NO-INLINE (Spec 32): uid is a CLASS (mirrors sgs/label/sgs/heading/
// sgs/container). `margin` is a block-private object attr (base + the two
// SGS custom object-attr tiers), scoped here, plus the block-private colour
// attrs below — padding is off, so nothing else to route.
// ---------------------------------------------------------------------------

$root_sel = '.' . $uid . '.wp-block-sgs-buybox';

$scoped_css = array();
if ( $buybox_is_configurator ) {
	$buybox_cfg_form_id = $uid . '-form';
	$scoped_css         = array_merge( $scoped_css, sgs_buybox_configurator_css( $buybox_cfg_state, $attributes, $root_sel, sgs_object_attr_keys( $block ) ) );
	// The summary's own typography and colour (the saving badge's typography set under the prefix pickSummary).
	$buybox_pick_summary_css = sgs_typography_css_rule( $attributes, 'pickSummary', $root_sel . ' .sgs-buybox__pick-summary', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $buybox_pick_summary_css ) {
		$scoped_css[] = $buybox_pick_summary_css;
	}
	$buybox_pick_summary_colour = sgs_colour_value( (string) ( $attributes['pickSummaryColour'] ?? '' ) );
	if ( '' !== $buybox_pick_summary_colour ) {
		$scoped_css[] = $root_sel . ' .sgs-buybox__pick-summary{color:' . $buybox_pick_summary_colour . ';}';
	}
	if ( ! empty( $attributes['pickHideGallery'] ) ) {
		// No photo column: the picker, preview and summary take the full width.
		$scoped_css[] = $root_sel . '.sgs-buybox--no-gallery{grid-template-columns:minmax(0,1fr);}';
	}
}

// Pressed look (helpers-button-press.php): the add-to-cart style's `active-transform` / `active-shadow` preset tokens
// (the `default` preset's when no style is chosen), printed only when a preset sets one. The doubled uid class
// (0,4,0 with :active) outranks the hover rules; a disabled button never presses. The sticky bar's button wears the
// same class, so one rule serves both.
$press_rule = sgs_button_press_rule_for( '.' . $uid . '.' . $uid . ' .buybox__add-to-cart', $add_to_cart_style_class, ':not([disabled])', true );
if ( '' !== $press_rule ) {
	$scoped_css[] = $press_rule;
}

// --- Base margin — `margin` is a single block-owned TIER-of-BOXES envelope
// attr {desktop,tablet,mobile} (folded 2026-09-11 from the wrong 3-sibling
// shape margin/marginTablet/marginMobile), read once via
// sgs_responsive_normalise_object() and emitted scoped via the stable core
// style engine (mirrors sgs/info-box + sgs/star-rating's already-shipped
// margin migration). ---
$sgs_bb_margin_tiers = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$base_margin_obj     = array();
$margin_raw          = is_array( $sgs_bb_margin_tiers['desktop'] ?? null ) ? $sgs_bb_margin_tiers['desktop'] : array();
if ( ! empty( $margin_raw ) ) {
	foreach ( $margin_raw as $margin_side => $margin_value ) {
		if ( is_string( $margin_value ) && '' !== $margin_value ) {
			$base_margin_obj[ $margin_side ] = $margin_value;
		}
	}
}

$base_style_engine_args = array();

if ( ! empty( $base_margin_obj ) ) {
	$base_style_engine_args['spacing'] = array( 'margin' => $base_margin_obj );
}

if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css[] = $base_scoped_styles['css'];
	}
}

// --- Block-private colour (background + text, flat-or-gradient, resting +
// hover) — supports.color's sub-flags are all false, so nothing native can
// write $attributes['style']['color'] any more; these block-private attrs
// (exposed through SgsColourPanel/fillRow/textRow in edit.js) are the SOLE
// owner. Text colour applies to the same root element as the background
// paint, so the background is painted on a `::after` layer rather than the
// root itself — a text gradient (`background-clip:text`) on the root would
// otherwise clip or overwrite the background paint (mirrors sgs/product-card's
// text/background pseudo-element split). ---
// FIXED 2026-09-04 — was sgs_text_decls()/sgs_emit_state_colour_css(), which
// always emits a bare `color:` even for a resolved gradient string (invalid
// CSS, silently dropped — same defect proven live on sgs/info-box and
// sgs/testimonial-slider). sgs_text_colour_decl() is the correct primary
// primitive; the companion fallback rule below was already correct.
$sgs_bb_text_normal_resolved = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColour'] ?? '' ),
	(string) ( $attributes['textColourGradient'] ?? '' )
);
$sgs_bb_text_hover_resolved  = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColourHover'] ?? '' ),
	(string) ( $attributes['textColourHoverGradient'] ?? '' )
);
$sgs_bb_text_normal_decl     = sgs_text_colour_decl( $sgs_bb_text_normal_resolved );
$sgs_bb_text_hover_decl      = sgs_text_colour_decl( $sgs_bb_text_hover_resolved );
if ( '' !== $sgs_bb_text_normal_decl || '' !== $sgs_bb_text_hover_decl ) {
	$scoped_css[] = sgs_emit_state_colour_css(
		$root_sel,
		'' !== $sgs_bb_text_normal_decl ? array( $sgs_bb_text_normal_decl ) : array(),
		'' !== $sgs_bb_text_hover_decl ? array( $sgs_bb_text_hover_decl ) : array()
	);
}
// Gradient companion rule — a no-op for a flat colour, MUST accompany
// sgs_text_colour_decl(): its gradient branch has no @supports fallback of
// its own.

$sgs_bb_text_gradient_rule = sgs_text_colour_gradient_fallback_rule( $root_sel, $sgs_bb_text_normal_resolved );
if ( '' !== $sgs_bb_text_gradient_rule ) {
	$scoped_css[] = $sgs_bb_text_gradient_rule;
}
if ( '' !== $sgs_bb_text_hover_resolved && $sgs_bb_text_hover_resolved !== $sgs_bb_text_normal_resolved ) {
	$sgs_bb_text_hover_gradient_rule = sgs_hover_media_wrap(
		sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $root_sel . ':hover', $sgs_bb_text_hover_resolved )
	) . sgs_text_colour_gradient_fallback_rule( $root_sel . ':focus-visible', $sgs_bb_text_hover_resolved );
	if ( '' !== $sgs_bb_text_hover_gradient_rule ) {
		$scoped_css[] = $sgs_bb_text_hover_gradient_rule;
	}
}

$sgs_bb_bg_decls = sgs_fill_decls(
	$attributes,
	array(
		'base'           => 'backgroundColour',
		'hover'          => 'backgroundColourHover',
		'gradient'       => 'backgroundColourGradient',
		'hover_gradient' => 'backgroundColourHoverGradient',
	)
);

$sgs_bb_bg_layer_css = sgs_block_background_layer_css(
	$root_sel,
	$sgs_bb_bg_decls['normal'][0] ?? '',
	$sgs_bb_bg_decls['hover'][0] ?? ''
);
if ( '' !== $sgs_bb_bg_layer_css ) {
	$scoped_css[] = $sgs_bb_bg_layer_css;
}

// --- Responsive margin tiers — SGS custom object attrs, hand-built shorthand,
// scoped @media on the SAME selector (contract §B2: tablet max-width:1023.98px,
// mobile max-width:767.98px). ---
$margin_tablet_obj = is_array( $sgs_bb_margin_tiers['tablet'] ?? null ) ? $sgs_bb_margin_tiers['tablet'] : array();
$margin_mobile_obj = is_array( $sgs_bb_margin_tiers['mobile'] ?? null ) ? $sgs_bb_margin_tiers['mobile'] : array();

$margin_tab_val = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

if ( null !== $margin_tab_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'tablet' ) . '{' . "{$root_sel}{{$margin_tab_val};}}";
}
if ( null !== $margin_mob_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'mobile' ) . '{' . "{$root_sel}{{$margin_mob_val};}}";
}

// FR-Wave-B: sticky configurator column (extras.php). Off by default — every
// existing buybox keeps rendering exactly as before.
$buybox_sticky          = sgs_buybox_sticky_data( $attributes );
$buybox_bar             = sgs_buybox_sticky_bar_data( $attributes );
$buybox_bar_on          = array_sum( $buybox_bar ) > 0 && ( $buybox_can_buy || $buybox_own_form );
$buybox_wrapper_classes = 'sgs-buybox ' . $uid;
if ( $buybox_sticky['enabled'] ) {
	$buybox_wrapper_classes .= ' sgs-buybox--sticky-config';
}
if ( 'tablet' === ( $attributes['stackBelow'] ?? 'mobile' ) ) {
	$buybox_wrapper_classes .= ' sgs-buybox--stack-tablet';
}
if ( $buybox_is_guided ) {
	$buybox_wrapper_classes .= ' sgs-buybox--guided';
}
if ( $buybox_is_configurator ) {
	$buybox_wrapper_classes .= ' sgs-buybox--configurator';
	if ( ! empty( $attributes['pickHideGallery'] ) ) {
		$buybox_wrapper_classes .= ' sgs-buybox--no-gallery';
	}
}

// Wrapper attributes — includes Interactivity API bindings. uid CLASS added
// (no 'style' key — the root carries ZERO inline property declarations;
// every declaration lives in the scoped <style> below).
// The add-to-basket bar's per-device on/off map rides on the root for sticky-bar.js.
$wrapper_extra = array( 'class' => $buybox_wrapper_classes );
if ( $buybox_is_configurator ) {
	$wrapper_extra['data-sgs-pick-summary'] = '1';
}
if ( $buybox_bar_on ) {
	$wrapper_extra['data-sgs-bar'] = wp_json_encode( $buybox_bar );
}
$wrapper_attrs = get_block_wrapper_attributes( $wrapper_extra );

ob_start();
?>
<?php
// ── Root border: width, style, colour (flat or gradient) and the corner radius
// at three tiers through the shared assembler. The base rule prints before the
// tier rules so a tablet or mobile radius wins inside its media query. ──
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );
if ( $border['tablet'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// FR-Wave-B: sticky column / RRP pill / stock-status scoped CSS (extras.php).
$scoped_css = array_merge(
	$scoped_css,
	sgs_buybox_extras_scoped_css( $attributes, $root_sel, $buybox_rrp, $buybox_sticky, $uid )
);

// Main photo frame: the box is .product-card__media (the photo inside it is the .sgs-buybox__main-photo image). The
// `main` slot's border, corners, shadow and ground print on the box, which also carries the sticker; gallery-col.php
// hands the photo to the renderer without them. All empty prints nothing.
$sgs_bb_frame_css = sgs_pcm_chrome_css( $attributes, 'main', $uid . '-frame' );
$scoped_css[]     = $sgs_bb_frame_css;

// The saving badge is the frame's sibling and counts its corner from inside the frame's border, so each border width
// printed on the frame is also handed to the gallery column, device by device (style.css adds it to the offset).
if ( ! empty( $attributes['gallerySavingBadge'] ) ) {
	$scoped_css[] = sgs_pcm_border_width_props_css( $sgs_bb_frame_css, $uid . '-frame', $root_sel . ' .sgs-buybox__gallery-col', '--sgs-buybox-frame-' );
}

// Colours of the badge, thumbnails, ladder band, fields and buttons (part-colours.php). All empty prints nothing.
$scoped_css[] = sgs_buybox_part_colour_css( $attributes, $root_sel );
if ( null !== $buybox_qty ) {
	$scoped_css[] = sgs_buybox_quantity_css( $attributes, $root_sel );
}

// Price row gap, and the saving pill's corner radius.
$sgs_bb_row_gap = sgs_css_length_value( (string) ( $attributes['priceRowGap'] ?? '' ) );
if ( '' !== $sgs_bb_row_gap ) {
	$scoped_css[] = $root_sel . ' .buybox__price-row{gap:' . $sgs_bb_row_gap . ';}';
}
$scoped_css = array_merge( $scoped_css, sgs_buybox_rrp_pill_border_css( $attributes, $root_sel . ' .buybox__rrp-pill' ) );
// The spacing settings: the price row's margin, between picker groups, a picker's label and options, and the two cart buttons.
$scoped_css = array_merge( $scoped_css, sgs_buybox_spacing_css( $attributes, $root_sel ) );

// Wrap settings of the rows: gallery thumbnails, price row, guided meter and Back/Next.
$scoped_css[] = sgs_flex_wrap_css(
	$attributes,
	$root_sel,
	array(
		'thumbsFlexWrap'   => '.product-card__thumbs',
		'priceRowFlexWrap' => '.buybox__price-row',
		'meterFlexWrap'    => '.sgs-buybox-guided__meter',
		'navFlexWrap'      => '.sgs-buybox-guided__nav',
	)
);

// Add-to-basket bar colours (only while the bar prints).
if ( $buybox_bar_on ) {
	$scoped_css[] = sgs_buybox_sticky_bar_colour_css( $attributes, $root_sel );
	$scoped_css   = array_merge( $scoped_css, sgs_buybox_sticky_bar_border_css( $attributes, $root_sel ) );
}

// Price typography (font-family/size/weight) — shared
// TypographyControls prefix 'price', scoped to the current-price figure only
// (mirrors sgs/product-card's own priceFontFamily/priceFontSize/
// priceFontWeight trio and sgs_typography_css_rule() call).
$sgs_bb_price_typo_css = sgs_typography_css_rule( $attributes, 'price', $root_sel . ' .buybox__price--current', '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $sgs_bb_price_typo_css ) {
	$scoped_css[] = $sgs_bb_price_typo_css;
}
// priceLineHeight/priceLineHeightUnit are already read by the call above —
// sgs_typography_css_rule() emits every set property for the given prefix
// unconditionally, so line-height needed no separate call.

// The Add to Cart button's look: the built-in button kit's `addToCart` button (includes/buybox-linked-flow.php::sgs_buybox_add_to_cart_kit_css).
$sgs_bb_add_to_cart_css = sgs_buybox_add_to_cart_kit_css( $attributes, $root_sel );
// The flow opener's note colour (openerNoteColour); the note prints only where the linked flow sets one.
$sgs_bb_opener_note_css = sgs_buybox_opener_note_css( $attributes, $root_sel );
if ( '' !== $sgs_bb_opener_note_css ) {
	$scoped_css[] = $sgs_bb_opener_note_css;
}
if ( '' !== $sgs_bb_add_to_cart_css ) {
	$scoped_css[] = $sgs_bb_add_to_cart_css;
}

// Picker-label typography, OWN-RENDER path only. When
// pickerShowSelectedValue (F1) OR pickerLabelLinkAxis (F2) replaces
// sgs/option-picker's visible legend with this block's own label(+value/+link)
// row for at least one axis (render.php §8b below), the forwarded
// labelFontSize/labelLetterSpacing/labelTextTransform attributes never reach
// option-picker for THAT axis (its legend is sr-only in that mode) — so this
// block emits the SAME settings itself, scoped to its own
// '.sgs-buybox__picker-label-text' element (shared by every axis using the
// custom row). Every axis still using option-picker's own legend keeps
// getting these forwarded there instead (§8b) — see that section's own
// comment for why forwarding is the default path.
// $buybox_picker_show_selected_value/$buybox_picker_has_link are computed
// early, above the RRP block.
if ( $buybox_picker_show_selected_value || $buybox_picker_has_link || ( $buybox_is_configurator && ! empty( $attributes['pickGroupHeadings'] ) ) ) {
	$sgs_bb_picker_label_typo_css = sgs_typography_css_rule( $attributes, 'pickerLabel', $root_sel . ' .sgs-buybox__picker-label-text', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $sgs_bb_picker_label_typo_css ) {
		$scoped_css[] = $sgs_bb_picker_label_typo_css;
	}
	$sgs_bb_picker_label_colour = sgs_colour_value( (string) ( $attributes['pickerLabelColour'] ?? '' ) );
	if ( '' !== $sgs_bb_picker_label_colour ) {
		$scoped_css[] = $root_sel . ' .sgs-buybox__picker-label-text{color:' . $sgs_bb_picker_label_colour . ';}';
	}
	// The chosen-value element beside that label. style.css gives it a muted
	// colour and nothing else, so without this it inherits the buybox's own font
	// size. Own-render path only — the element does not exist on the forwarding
	// path, so unlike pickerLabel there is no option-picker attribute to relay to.
	$sgs_bb_picker_value_typo_css = sgs_typography_css_rule( $attributes, 'pickerValue', $root_sel . ' .sgs-buybox__picker-selected-value', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $sgs_bb_picker_value_typo_css ) {
		$scoped_css[] = $sgs_bb_picker_value_typo_css;
	}
	// The picker-label link's colour, underline (its bottom border) and padding.
	$sgs_bb_link_sel       = $root_sel . ' .sgs-buybox__picker-label-link';
	$sgs_bb_link_colour    = sgs_colour_value( (string) ( $attributes['pickerLabelLinkColour'] ?? '' ) );
	$sgs_bb_link_underline = sgs_colour_value( (string) ( $attributes['pickerLabelLinkUnderlineColour'] ?? '' ) );
	if ( '' !== $sgs_bb_link_colour ) {
		$scoped_css[] = $sgs_bb_link_sel . '{color:' . $sgs_bb_link_colour . ';}';
	}
	if ( '' !== $sgs_bb_link_underline ) {
		$scoped_css[] = $sgs_bb_link_sel . '{border-bottom-color:' . $sgs_bb_link_underline . ';}';
	}
	// Hover and keyboard focus (touch-guarded, through the shared state emitter): the link's text colour and its underline.
	// Only the hover half prints here, so an unset hover leaves the resting rules above exactly as they were.
	$sgs_bb_link_hover_decls = sgs_text_decls(
		$attributes,
		array(
			'base'  => 'pickerLabelLinkColour',
			'hover' => 'pickerLabelLinkColourHover',
		)
	)['hover'];
	$sgs_bb_link_underline_hover = sgs_colour_value( (string) ( $attributes['pickerLabelLinkUnderlineColourHover'] ?? '' ) );
	if ( '' !== $sgs_bb_link_underline_hover ) {
		$sgs_bb_link_hover_decls[] = 'border-bottom-color:' . $sgs_bb_link_underline_hover;
	}
	if ( $sgs_bb_link_hover_decls ) {
		$scoped_css[] = sgs_emit_state_colour_css( $sgs_bb_link_sel, array(), $sgs_bb_link_hover_decls );
	}
	$sgs_bb_link_padding_css = sgs_label_box_css_rule(
		array( 'padding' => is_array( $attributes['pickerLabelLinkPadding'] ?? null ) ? $attributes['pickerLabelLinkPadding'] : array() ),
		$sgs_bb_link_sel
	);
	if ( '' !== $sgs_bb_link_padding_css ) {
		$scoped_css[] = $sgs_bb_link_padding_css;
	}
	$sgs_bb_picker_value_sel  = $root_sel . ' .sgs-buybox__picker-selected-value';
	$sgs_bb_picker_value_text = sgs_resolve_text_colour_or_gradient( (string) ( $attributes['pickerValueColour'] ?? '' ), '' );
	$sgs_bb_picker_value_decl = sgs_text_colour_decl( $sgs_bb_picker_value_text );
	if ( '' !== $sgs_bb_picker_value_decl ) {
		$scoped_css[] = $sgs_bb_picker_value_sel . '{' . $sgs_bb_picker_value_decl . ';}';
		$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $sgs_bb_picker_value_sel, $sgs_bb_picker_value_text );
	}
}

// Option-tile name (e.g. "Ivory" under a colour tile) typography and colour.
// sgs/option-picker's pill label sits inside its pill, so this block emits a
// scoped rule on it for every tile-style picker rendered inside the buybox
// root. Pill-style pickers (outlined, filled, ghost: the size picker) keep
// their own label, whose colour follows the pill's selected and resting
// states. Emitted whether or not a picker renders: the rules match nothing
// without one.
$sgs_bb_option_sel      = $root_sel . ' .sgs-option-picker--tile .sgs-option-picker__pill-label';
$sgs_bb_option_typo_css = sgs_typography_css_rule( $attributes, 'pickerOption', $sgs_bb_option_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $sgs_bb_option_typo_css ) {
	$scoped_css[] = $sgs_bb_option_typo_css;
}
$sgs_bb_option_colour = sgs_colour_value( (string) ( $attributes['pickerOptionColour'] ?? '' ) );
if ( '' !== $sgs_bb_option_colour ) {
	$scoped_css[] = $sgs_bb_option_sel . '{color:' . $sgs_bb_option_colour . ';}';
}
if ( ! empty( $attributes['pickerOptionFullWidth'] ) ) {
	$scoped_css[] = $root_sel . ' .sgs-option-picker--tile .sgs-option-picker__pill-text{align-self:stretch;padding-inline:0;}';
	$scoped_css[] = $sgs_bb_option_sel . '{align-self:stretch;text-align:center;}';
}
$sgs_bb_option_padding_css = sgs_label_box_css_rule(
	array( 'padding' => is_array( $attributes['pickerOptionPadding'] ?? null ) ? $attributes['pickerOptionPadding'] : array() ),
	$sgs_bb_option_sel
);
if ( '' !== $sgs_bb_option_padding_css ) {
	// The name's own padding is the whole space around it, so a tile's gap under its picture or colour and under the name go. A tile that
	// draws neither (a pack size with its price) keeps the padding of its box.
	$scoped_css[] = $sgs_bb_option_padding_css;
	$scoped_css[] = $root_sel . ' .sgs-option-picker--tile .sgs-option-picker__swatch{margin-bottom:0;}';
	$scoped_css[] = $root_sel . ' .sgs-option-picker--tile .sgs-option-picker__option .sgs-option-picker__pill:is(.sgs-option-picker__pill--has-image,.sgs-option-picker__pill--has-colour){padding-block:0;}';
}

// Value-ladder typography — the wrapper ('valueLadder') and the per-row saving
// text ('valueLadderSaving'), which style.css sizes absolutely so the wrapper
// setting cannot reach it. Emitted whether or not the ladder renders: the rules
// match nothing when it is hidden.
$sgs_bb_ladder_typo_css  = sgs_typography_css_rule( $attributes, 'valueLadder', $root_sel . ' .buybox__value-ladder', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_ladder_typo_css .= sgs_typography_css_rule( $attributes, 'valueLadderSaving', $root_sel . ' .value-ladder__saving', '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $sgs_bb_ladder_typo_css ) {
	$scoped_css[] = $sgs_bb_ladder_typo_css;
}

// Typography for the stock line, the gallery saving badge, the back-in-stock
// notify form and the guided-layout meter and group title. Each prefix paints
// the one element role its selector names; style.css keeps only a zero-
// specificity default for each, so an unset control leaves that default.
// The rules match nothing when the element is not rendered (stock line off,
// no badge, in-stock product, standard layout).
$sgs_bb_surface_typo_css  = sgs_typography_css_rule( $attributes, 'stock', $root_sel . ' .buybox__stock', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'savingBadge', $root_sel . ' .sgs-buybox__saving-badge', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'stickyBarPrice', $root_sel . ' .sgs-buybox__bar-price', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'stickyBarVariant', $root_sel . ' .sgs-buybox__bar-variant', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'stickyBarButton', $root_sel . ' .sgs-buybox__bar .buybox__add-to-cart', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'rrpPrice', $root_sel . ' .buybox__rrp-price', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_rrp_price_colour  = sgs_colour_value( (string) ( $attributes['rrpPriceColour'] ?? '' ) );
if ( '' !== $sgs_bb_rrp_price_colour ) {
	$sgs_bb_surface_typo_css .= $root_sel . ' .buybox__rrp-price{color:' . $sgs_bb_rrp_price_colour . ';}';
}
$sgs_bb_surface_typo_css .= sgs_buybox_gallery_sticker_css( $attributes, $root_sel, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_buybox_gallery_sticker_css( $attributes, $root_sel, sgs_object_attr_keys( $block ), 'galleryTag' );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'rrpChip', $root_sel . ' .buybox__rrp-pill', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_label_box_css_rule(
	array(
		'padding' => is_array( $attributes['rrpPillPadding'] ?? null ) ? $attributes['rrpPillPadding'] : array(),
	),
	$root_sel . ' .buybox__rrp-pill'
);
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifyHeading', $root_sel . ' .sgs-buybox__notify-heading', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifyLabel', $root_sel . ' .sgs-buybox__notify-label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifyLabel', $root_sel . ' .sgs-buybox__notify-consent-label', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifyInput', $root_sel . ' .sgs-buybox__notify-email', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifySubmit', $root_sel . ' .sgs-buybox__notify-submit', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'notifyStatus', $root_sel . ' .sgs-buybox__notify-status', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'instalmentsLine', $root_sel . ' .sgs-buybox__instalments', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_instalments_colour = sgs_colour_value( (string) ( $attributes['instalmentsLineColour'] ?? '' ) );
if ( '' !== $sgs_bb_instalments_colour ) {
	$sgs_bb_surface_typo_css .= $root_sel . ' .sgs-buybox__instalments{color:' . $sgs_bb_instalments_colour . ';}';
}
$sgs_bb_instalments_gap = sgs_css_length_value( (string) ( $attributes['instalmentsLineGap'] ?? '' ) );
if ( '' !== $sgs_bb_instalments_gap ) {
	$sgs_bb_surface_typo_css .= $root_sel . ' .sgs-buybox__instalments{--sgs-instalments-piece-gap:' . $sgs_bb_instalments_gap . ';}';
}
// The note's bold words (a payment provider's name).
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'instalmentsStrong', $root_sel . ' .sgs-buybox__instalments strong', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_strong_colour     = sgs_colour_value( (string) ( $attributes['instalmentsStrongColour'] ?? '' ) );
if ( '' !== $sgs_bb_strong_colour ) {
	$sgs_bb_surface_typo_css .= $root_sel . ' .sgs-buybox__instalments strong{color:' . $sgs_bb_strong_colour . ';}';
}
// The pick a set term badge's size (pickBadgeFontSize); its colours print with configurator.php's badge rule.
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'pickBadge', $root_sel . ' .sgs-buybox__pick-box .sgs-option-picker__term-badge,' . $root_sel . ' .sgs-buybox__pick-box .sgs-buybox-pick__option-badge', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'guidedMeter', $root_sel . ' .sgs-buybox-guided__meter-btn', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'guidedMeter', $root_sel . ' .sgs-buybox-guided__meter-index', '', false, false, sgs_object_attr_keys( $block ) );
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'guidedMeter', $root_sel . ' .sgs-buybox-guided__meter-compact', '', false, false, sgs_object_attr_keys( $block ) );
// The status stock line and each meter step are flex rows as wide as their cell, so text-align
// alone moves nothing there: justify-content places their content (a plain line follows text-align).
$sgs_bb_justify_map   = array(
	'left'    => 'flex-start',
	'start'   => 'flex-start',
	'justify' => 'flex-start',
	'center'  => 'center',
	'right'   => 'flex-end',
	'end'     => 'flex-end',
);
$sgs_bb_justify_value = static function ( $raw ) use ( $sgs_bb_justify_map ) {
	return ( is_string( $raw ) && isset( $sgs_bb_justify_map[ $raw ] ) ) ? $sgs_bb_justify_map[ $raw ] : '';
};
foreach ( array(
	'stockTextAlign'       => ' .buybox__stock--status',
	'guidedMeterTextAlign' => ' .sgs-buybox-guided__meter-btn',
) as $sgs_bb_align_attr => $sgs_bb_align_sel ) {
	$sgs_bb_surface_typo_css .= sgs_emit_responsive_css(
		$root_sel . $sgs_bb_align_sel,
		array(
			array(
				'value'     => $attributes[ $sgs_bb_align_attr ] ?? array(),
				'css'       => 'justify-content',
				'transform' => $sgs_bb_justify_value,
			),
		)
	);
}
$sgs_bb_surface_typo_css .= sgs_typography_css_rule( $attributes, 'guidedGroupTitle', $root_sel . ' .sgs-buybox-guided__group-title', '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $sgs_bb_surface_typo_css ) {
	$scoped_css[] = $sgs_bb_surface_typo_css;
}

// Optional hairline between the price row and an above-pickers
// stock line (render.php §8a/§8c below decide WHERE the stock line renders;
// this only decides whether the rule paints). 'border' is this theme's own
// semantic border-colour preset slug (theme.json settings.color.palette) —
// a component constant, not a per-client value, so it is not read from an
// attribute.
$buybox_stock_position = in_array( (string) ( $attributes['stockLinePosition'] ?? 'below' ), array( 'below', 'above' ), true )
	? (string) ( $attributes['stockLinePosition'] ?? 'below' )
	: 'below';
if ( 'above' === $buybox_stock_position && ! empty( $attributes['stockLineHairline'] ) ) {
	$scoped_css[]           = $root_sel . ' .sgs-buybox__stock-hairline{border-top:1px solid ' . sgs_colour_value( 'border' ) . ';margin:8px 0;}';
	$sgs_bb_hairline_margin = sgs_box_object_longhands(
		is_array( $attributes['stockLineHairlineMargin'] ?? null ) ? $attributes['stockLineHairlineMargin'] : array(),
		'margin'
	);
	if ( null !== $sgs_bb_hairline_margin ) {
		$scoped_css[] = $root_sel . ' .sgs-buybox__stock-hairline{' . $sgs_bb_hairline_margin . ';}';
	}
}

// Gallery/config grid ratio + gap override — style.css's own
// unscoped `.sgs-buybox{grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);
// gap:clamp(1.5rem,4vw,3rem);}` (at min-width:768px) stays the default;
// emitted here only when a value is set, scoped to THIS instance's root
// selector so it wins by equal specificity + later source order (both rules
// carry two classes — .sgs-buybox+uid here, .sgs-buybox+--stack-tablet there
// — and this block's inline <style> always renders after the compiled
// stylesheet). The breakpoint MUST match stackBelow: 'tablet' keeps a single
// column until 1024px (style.css's own .sgs-buybox--stack-tablet rule), so
// overriding at 768px unconditionally would fight that rule in the 768-1023
// range at equal specificity — same breakpoint logic $buybox_wrapper_classes
// already reads stackBelow for, above.
$sgs_bb_gallery_ratio = (float) ( $attributes['galleryColumnRatio'] ?? 0 );
// A saved string is the one desktop-wide value. A {desktop,tablet,mobile} object's desktop value is the gap between the two
// columns, so it stays inside the side-by-side query; its tablet and mobile values are printed after that query, so they also
// space the stacked columns.
$sgs_bb_gallery_gap_raw   = $attributes['galleryColumnGap'] ?? '';
$sgs_bb_gallery_gap_tiers = '';
if ( is_array( $sgs_bb_gallery_gap_raw ) ) {
	$sgs_bb_gallery_gap_spec  = array(
		'css'          => 'gap',
		'unit_default' => 'px',
	);
	$sgs_bb_gallery_gap_tiers = sgs_emit_responsive_css(
		$root_sel,
		array( array( 'value' => array_diff_key( $sgs_bb_gallery_gap_raw, array( 'desktop' => '' ) ) ) + $sgs_bb_gallery_gap_spec )
	);
	$sgs_bb_gallery_gap_wide  = sgs_emit_responsive_css(
		$root_sel,
		array( array( 'value' => array_intersect_key( $sgs_bb_gallery_gap_raw, array( 'desktop' => '' ) ) ) + $sgs_bb_gallery_gap_spec )
	);
} else {
	$sgs_bb_gallery_gap      = sgs_css_length_value( (string) $sgs_bb_gallery_gap_raw );
	$sgs_bb_gallery_gap_wide = '' !== $sgs_bb_gallery_gap ? $root_sel . '{gap:' . $sgs_bb_gallery_gap . ';}' : '';
}
$sgs_bb_gallery_wide = ( $sgs_bb_gallery_ratio > 0 ? $root_sel . '{grid-template-columns:minmax(0,' . $sgs_bb_gallery_ratio . 'fr) minmax(0,1fr);}' : '' ) . $sgs_bb_gallery_gap_wide;
if ( '' !== $sgs_bb_gallery_wide ) {
	$sgs_bb_gallery_media = SGS_Breakpoints::media( 'tablet' === ( $attributes['stackBelow'] ?? 'mobile' ) ? 'desktop' : 'tablet-up' );
	$scoped_css[]         = $sgs_bb_gallery_media . '{' . $sgs_bb_gallery_wide . '}';
}
if ( '' !== $sgs_bb_gallery_gap_tiers ) {
	$scoped_css[] = $sgs_bb_gallery_gap_tiers;
}
$scoped_css[] = sgs_buybox_gallery_tablet_ratio_css( $attributes, $root_sel );
// The flow's opener (FR-43-25), beside a kept Add to Cart or in its place: its own look settings, printed last so that where its
// selector ties with an Add to Cart rule in weight (a hover or pressed state) the opener wins; a setting left unset follows Add to Cart.
if ( $buybox_linked_flow_post instanceof \WP_Post ) {
	$sgs_bb_flow_opener_css = sgs_buybox_flow_opener_kit_css( $attributes, sgs_buybox_flow_opener_selector( $root_sel . ' ' ) );
	if ( '' !== $sgs_bb_flow_opener_css ) {
		$scoped_css[] = $sgs_bb_flow_opener_css;
	}
}
?>
<?php if ( $scoped_css ) : ?>
<?php if ( false !== strpos( implode( '', $scoped_css ), SGS_SHARED_RULES_OPEN ) ) : // A shared group (the flow opener's preset) gets a tag of its own, so the collector keeps one copy a page. ?>
<?php echo sgs_style_tags( wp_strip_all_tags( implode( '', $scoped_css ) ) ), "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised via sgs_css_length_value() / wp_style_engine_get_styles; wp_strip_all_tags guards </style> ?>
<?php else : ?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised via sgs_css_length_value() / wp_style_engine_get_styles; wp_strip_all_tags guards </style> ?></style>
<?php endif; ?>
<?php endif; ?>
<?php
// Ask wp_footer for the one shared toast. It replaces this block's former
// inline cart-status region, which painted a SUCCESS in error colours.
\SGS\Blocks\Sgs_Toast::request();
?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
	data-wp-interactive="sgs/product-card"
	data-wp-init="callbacks.initPillBridge"
	<?php echo wp_interactivity_data_wp_context( $context ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
>

	<?php
	// ── 8-gallery. Gallery column (FR-30-10 Step-10a) — left column, sticky on
	// desktop. An optional saving badge over the main photo, using
	// the SAME genuine-saving rule as the price row's pill (gallery-saving-
	// badge.php) — hidden automatically when there is no saving.
	$buybox_gallery_badge_on   = ! $buybox_own_form && (bool) ( $attributes['gallerySavingBadge'] ?? false );
	$buybox_gallery_badge_text = '';
	if ( $buybox_gallery_badge_on ) {
		$buybox_gallery_saving_amount = sgs_buybox_saving_amount(
			$buybox_post_id,
			(string) ( $attributes['rrpMetaKey'] ?? '' ),
			(int) $def['priceMinor'],
			(int) $decimals
		);
		if ( '' !== $buybox_gallery_saving_amount ) {
			$buybox_gallery_badge_text = sgs_buybox_saving_badge_text(
				(string) ( $attributes['gallerySavingBadgeFormat'] ?? '' ),
				$buybox_gallery_saving_amount
			);
		}
	}
	$buybox_gallery_badge_position = in_array( (string) ( $attributes['gallerySavingBadgePosition'] ?? 'top-right' ), array( 'top-right', 'top-left', 'bottom-right', 'bottom-left' ), true )
		? (string) ( $attributes['gallerySavingBadgePosition'] ?? 'top-right' )
		: 'top-right';
	// Pick a set can drop the photo column (pickHideGallery).
	$buybox_hide_gallery = $buybox_is_configurator && ! empty( $attributes['pickHideGallery'] );
	if ( ! $buybox_hide_gallery ) :
		?>
	<div class="sgs-buybox__gallery-col">
		<?php require __DIR__ . '/gallery-col.php'; ?>
		<?php if ( '' !== $buybox_gallery_badge_text ) : ?>
		<span class="sgs-buybox__saving-badge sgs-buybox__saving-badge--<?php echo esc_attr( $buybox_gallery_badge_position ); ?>"><?php echo esc_html( $buybox_gallery_badge_text ); ?></span>
		<?php endif; ?>
	</div><?php endif; ?>


	<?php
	// ── 8-config. Configurator column — right column, all interactive content.
	// extrasBeforeCount (FR-Wave-B extension): when set, the extras slot's
	// first N children render here, above the price, instead of all of them
	// dropping below the add-to-cart form (8g below). extrasBeforeCartCount
	// The NEXT M children render between the pickers/stock
	// status and the add-to-cart form (8c-iii below). Both 0 keeps the
	// original $content path byte-identical — see sgs_buybox_split_extras()
	// docblock.
	$buybox_extras_before_count      = (int) max( 0, (int) ( $attributes['extrasBeforeCount'] ?? 0 ) );
	$buybox_extras_before_cart_count = (int) max( 0, (int) ( $attributes['extrasBeforeCartCount'] ?? 0 ) );
	$buybox_extras_before_html       = '';
	$buybox_extras_before_cart_html  = '';
	$buybox_extras_after_html        = $content;

	if ( ( $buybox_extras_before_count > 0 || $buybox_extras_before_cart_count > 0 ) && $block->inner_blocks->count() > 0 ) {
		$buybox_extras_split            = sgs_buybox_split_extras( $block->inner_blocks, $buybox_extras_before_count, $buybox_extras_before_cart_count );
		$buybox_extras_before_html      = $buybox_extras_split['before'];
		$buybox_extras_before_cart_html = $buybox_extras_split['beforeCart'];
		$buybox_extras_after_html       = $buybox_extras_split['after'];
	}
	?>
	<div class="sgs-buybox__config-col">

	<?php if ( '' !== trim( (string) $buybox_extras_before_html ) ) : ?>
	<div class="sgs-buybox__extras sgs-buybox__extras--before">
		<?php echo $buybox_extras_before_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WP core InnerBlocks output, already rendered + escaped by WP_Block::render(). ?>
	</div>
	<?php endif; ?>

	<?php
	// ── 8a-0. Stock line markup, built once (stockLinePosition) —
	// buffered here, ahead of both places that can print it: §8a-v below
	// (position 'above', before the pickers) or §8c (position 'below', the
	// default, byte-identical placement it has always rendered at).
	ob_start();
	?>
	<?php if ( $buybox_show_stock_status ) : ?>
	<p
		class="buybox__stock buybox__stock--status <?php echo esc_attr( $buybox_stock_status['class'] ); ?>"
		role="status"
		aria-live="polite"
	>
		<span class="buybox__stock-dot" aria-hidden="true"></span><?php echo sgs_rich_text_kses( (string) $buybox_stock_status['label'], false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_rich_text_kses() is wp_kses over an allowlist. ?>
	</p>
	<?php else : ?>
	<p
		class="buybox__stock"
		role="status"
		aria-live="polite"
		data-wp-bind--hidden="context.inStock"
		data-wp-text="context.stockText"
	><?php echo esc_html( $stock_text ); ?></p>
	<?php endif; ?>
	<?php $buybox_stock_markup = ob_get_clean(); ?>

	<?php
	// ── 8a. Price row FIRST (CRO: price anchor visible before the pickers — uimax e-commerce hierarchy rule). showPriceRow off hides it.
	if ( $buybox_own_form ) :
		// The product's own price line (a range for a gift card or a group), once, with nothing the store rewrites.
		$buybox_own_price = false !== ( $attributes['showPriceRow'] ?? true ) ? (string) $product->get_price_html() : '';
		if ( '' !== $buybox_own_price ) :
			?>
	<div class="buybox__price-row">
		<span class="buybox__price buybox__price--current"><?php echo wp_kses_post( $buybox_own_price ); ?></span>
	</div>
			<?php
		endif;
	elseif ( false !== ( $attributes['showPriceRow'] ?? true ) ) :
		?>
	<div class="buybox__price-row" aria-live="polite">
		<span
			class="buybox__price buybox__price--current"
			data-wp-text="context.priceDisplay"
		><?php echo esc_html( $price_display ); ?></span>
		<s
			class="buybox__price--regular"
			data-wp-bind--hidden="context.hideSale"
			data-wp-text="context.regularDisplay"
		><?php echo esc_html( $regular_display ); ?></s>
		<span
			class="buybox__price--pct-off"
			data-wp-bind--hidden="context.hideSale"
			data-wp-text="context.pctDisplay"
		><?php echo esc_html( $pct_display ); ?></span>
		<?php
		// ── 8a-iii. Struck-through "RRP <amount>" (rrpShowPrice) —
		// same DEFAULT-combo-only, SSR-only scope as the pill directly below.
		?>
		<?php if ( $buybox_rrp_show_price && ! $buybox_rrp['hidden'] ) : ?>
		<span class="buybox__rrp-price">
			<span class="sgs-sr-only"><?php esc_html_e( 'Recommended retail price', 'sgs-blocks' ); ?></span>
			<?php esc_html_e( 'RRP', 'sgs-blocks' ); ?> <s><?php echo esc_html( $buybox_rrp['rrp_display'] ); ?></s>
		</span>
		<?php endif; ?>
		<?php
		// ── 8a-iv. RRP saving pill (FR-Wave-B, SSR-only — same "no data-wp-*"
		// pattern as the value-ladder below: the RRP compares the DEFAULT
		// combo's price only, it does not recompute on a pill swap).
		?>
		<?php if ( ! $buybox_rrp['hidden'] ) : ?>
		<span class="buybox__rrp-pill"><?php echo esc_html( $buybox_rrp['text'] ); ?></span>
		<?php endif; ?>
	</div>
	<p
		class="buybox__price-note buybox__price-note--per-unit"
		data-wp-bind--hidden="context.perUnitHidden"
		data-wp-text="context.perUnitDisplay"
	><?php echo esc_html( $per_unit_display ); ?></p>
<?php endif; ?>

	<?php // ── 8a-ii. Comparative value-ladder (FR-30-8, SSR-only — no data-wp-* on ladder nodes). ?>
	<?php if ( false !== ( $attributes['showLadder'] ?? true ) && ! $buybox_ladder_hidden ) : ?>
		<?php
		// PD-12: aria-current marks the row matching the default-selected combo's unitDivisor.
		$buybox_default_pack = isset( $def['unitDivisor'] ) ? (int) round( (float) $def['unitDivisor'] ) : 0;
		// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_value_ladder_markup() escapes every dynamic value.
		echo sgs_value_ladder_markup( 'buybox__value-ladder', $buybox_ladder, $buybox_default_pack, $buybox_decoy_enabled );
		?>
	<?php endif; ?>

	<?php
	// ── 8a-v. Stock line, ABOVE-pickers position (stockLinePosition
	// 'above') — the draft's price / hairline / stock / colour order. The
	// markup itself is built once, up in §8a-0 above; 'below' (the default)
	// echoes it in §8c instead, byte-identical to before this feature existed.
	?>
	<?php if ( 'above' === $buybox_stock_position ) : ?>
		<?php if ( ! empty( $attributes['stockLineHairline'] ) ) : ?>
		<hr class="sgs-buybox__stock-hairline" aria-hidden="true" />
		<?php endif; ?>
		<?php echo $buybox_stock_markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value inside is already esc_html()/esc_attr()'d before buffering in §8a-0 above. ?>
	<?php endif; ?>

	<?php
	// ── 8b. Per-axis option-picker blocks (single-variant suppression: skip axes with <2 terms) ──
	// pickerSwatchStyle/pickerStyle/pickerSubLabelMetaKey/
	// pickerShowSelectedTick forwarded to every rendered picker below — only a
	// non-empty override is passed on, so an unset value leaves option-picker's
	// OWN default governing (block.json's own contract for these attrs).
	$buybox_allowed_picker_styles = array( '', 'outlined', 'filled', 'ghost', 'tile' );
	$buybox_picker_swatch_style   = sanitize_key( (string) ( $attributes['pickerSwatchStyle'] ?? '' ) );
	$buybox_picker_swatch_style   = in_array( $buybox_picker_swatch_style, $buybox_allowed_picker_styles, true ) ? $buybox_picker_swatch_style : '';
	$buybox_picker_plain_style    = sanitize_key( (string) ( $attributes['pickerStyle'] ?? '' ) );
	$buybox_picker_plain_style    = in_array( $buybox_picker_plain_style, $buybox_allowed_picker_styles, true ) ? $buybox_picker_plain_style : '';
	$buybox_picker_sub_label_key  = sanitize_key( (string) ( $attributes['pickerSubLabelMetaKey'] ?? '' ) );
	$buybox_picker_sub_label_from = 'product-meta' === ( $attributes['pickerSubLabelSource'] ?? '' ) ? 'product-meta' : '';
	$buybox_picker_show_tick      = array_key_exists( 'pickerShowSelectedTick', $attributes ) ? (bool) $attributes['pickerShowSelectedTick'] : false;

	// Axes that always show their picker (single-variant
	// suppression bypass) and the size-band axis + scale (includes/buybox-picker-band.php).
	$buybox_always_show_axes = array_map( 'sanitize_key', array_filter( (array) ( $attributes['pickerAlwaysShowAxes'] ?? array() ), 'is_string' ) );
	$buybox_band_axis        = sanitize_key( (string) ( $attributes['pickerBandAxis'] ?? '' ) );
	$buybox_band_scale       = '' !== $buybox_band_axis ? sgs_buybox_parse_band_scale( (string) ( $attributes['pickerBandScale'] ?? '' ) ) : array();

	// Variation-photo swatch toggle (picker-variation-swatch.php).
	$buybox_variation_swatch_on = (bool) ( $attributes['pickerVariationSwatch'] ?? true );

	// Picker-label typography — forwarded to sgs/option-picker's
	// OWN labelFontSize/labelLetterSpacing/labelTextTransform/labelColour
	// attributes (block.json already declares all four) rather than emitting
	// new CSS, same "only a non-empty override is passed on" contract as the
	// pillStyle forwarding above. $buybox_picker_show_selected_value is
	// computed earlier (scoped-CSS section) since that section also needs it.
	$buybox_picker_label_font_size      = is_array( $attributes['pickerLabelFontSize'] ?? null ) ? $attributes['pickerLabelFontSize'] : array();
	$buybox_picker_label_font_size_unit = (string) ( $attributes['pickerLabelFontSizeUnit'] ?? 'px' );
	$buybox_picker_label_letter_spacing = is_array( $attributes['pickerLabelLetterSpacing'] ?? null ) ? $attributes['pickerLabelLetterSpacing'] : array();
	$buybox_picker_label_letter_unit    = (string) ( $attributes['pickerLabelLetterSpacingUnit'] ?? 'px' );
	$buybox_picker_label_transform_raw  = sanitize_key( (string) ( $attributes['pickerLabelTextTransform'] ?? '' ) );
	$buybox_picker_label_transform      = in_array( $buybox_picker_label_transform_raw, array( 'none', 'uppercase', 'lowercase', 'capitalize' ), true ) ? $buybox_picker_label_transform_raw : '';
	$buybox_picker_label_colour_raw     = (string) ( $attributes['pickerLabelColour'] ?? '' );
	$buybox_picker_pill_font_size       = is_array( $attributes['pickerPillFontSize'] ?? null ) ? $attributes['pickerPillFontSize'] : array();
	$buybox_picker_pill_font_size_unit  = (string) ( $attributes['pickerPillFontSizeUnit'] ?? 'px' );
	$buybox_picker_pill_border_width    = $attributes['pickerPillBorderWidth'] ?? '';
	$buybox_picker_pill_sel_text_colour = sanitize_text_field( (string) ( $attributes['pickerPillSelectedTextColour'] ?? '' ) );
	// $buybox_picker_term_label_map (the "show selected value" slug->label
	// lookup) is computed early, above the RRP block, next to
	// $buybox_picker_show_selected_value.

	if ( $buybox_is_guided ) :
		// Spec 43 FR-43-23 — one decision per screen behind a progress meter,
		// instead of every axis picker at once. New file (includes/buybox-
		// guided.php) so this render.php stays byte-identical in standard
		// layout (the only path this file's size cap allows).
		$buybox_guided_groups = sgs_buybox_guided_groups(
			$product,
			$manifest,
			(bool) ( $attributes['guidedAnswerAttributes'] ?? true )
		);
		echo sgs_buybox_guided_render( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_buybox_guided_render() escapes every value it interpolates.
			$buybox_guided_groups,
			array(
				'swatch_style'     => $buybox_picker_swatch_style,
				'plain_style'      => $buybox_picker_plain_style,
				'sub_label_key'    => $buybox_picker_sub_label_key,
				'sub_label_source' => $buybox_picker_sub_label_from,
				'show_tick'        => $buybox_picker_show_tick,
				// The band axis and scale travel with the other forwarded
				// overrides so a guided tile shows the same letter the
				// standard tile and the bag line show. Without them the
				// guided path printed the raw measurement while the bag
				// printed the letter — two surfaces of one number disagreeing.
				'band_axis'        => $buybox_band_axis,
				'band_scale'       => $buybox_band_scale,
			),
			(bool) ( $attributes['guidedAutoAdvance'] ?? true ),
			array(
				'next_label'   => (string) ( $attributes['guidedNextLabel'] ?? '' ),
				'back_label'   => (string) ( $attributes['guidedBackLabel'] ?? '' ),
				'meter_style'  => (string) ( $attributes['guidedMeterStyle'] ?? 'segments' ),
				'meter_colour' => (string) ( $attributes['guidedMeterColour'] ?? '' ),
			)
		);
	else :
		if ( $buybox_is_configurator ) {
			if ( ! empty( $attributes['pickSideButton'] ) ) {
				// Held until the cart form is built, which then takes its place in the side column (see 8d below).
				ob_start();
			}
			echo sgs_buybox_configurator_open( $buybox_cfg_state, $attributes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside.
			// The draw order of every group (pickGroupOrder): the shown variation pickers, then the pick groups, unless the
			// setting reorders them, when the pickers are held back and printed in that order with the groups.
			foreach ( $manifest['axes'] as $axis ) {
				$buybox_cfg_axis_key = (string) ( $axis['taxonomy'] ?? '' );
				if ( count( $axis['terms'] ?? array() ) >= 2 || in_array( $buybox_cfg_axis_key, $buybox_always_show_axes, true ) ) {
					$buybox_cfg_default_keys[] = $buybox_cfg_axis_key;
				}
			}
			$buybox_cfg_default_keys = array_merge( $buybox_cfg_default_keys, array_map( 'strval', array_keys( $buybox_cfg_state['groups'] ) ) );
			$buybox_cfg_order        = sgs_buybox_configurator_group_order( $buybox_cfg_default_keys, $attributes );
			$buybox_cfg_order        = $buybox_cfg_order !== $buybox_cfg_default_keys ? $buybox_cfg_order : array();
		}
		foreach ( $manifest['axes'] as $axis ) {
			$terms                = $axis['terms'] ?? array();
			$buybox_axis_taxonomy = (string) ( $axis['taxonomy'] ?? '' );

			// Single-variant suppression (QA Gate B from design doc): skip axes where
			// there is only one selectable term — no meaningful choice to present.
			// An axis named in pickerAlwaysShowAxes always shows, even
			// with one term (a one-size frame still shows its single band tile).
			if ( count( $terms ) < 2 && ! in_array( $buybox_axis_taxonomy, $buybox_always_show_axes, true ) ) {
				continue;
			}

			// Pick a set: the group heading settings (text, auto number, hint) rename this axis's label.
			if ( $buybox_is_configurator ) {
				++$buybox_cfg_heading_n;
				$buybox_cfg_place = array() !== $buybox_cfg_order && in_array( $buybox_axis_taxonomy, $buybox_cfg_order, true ) ? (int) array_search( $buybox_axis_taxonomy, $buybox_cfg_order, true ) + 1 : $buybox_cfg_heading_n;
				$axis             = sgs_buybox_configurator_axis_heading( $axis, $attributes, $buybox_cfg_place );
			}

			$buybox_axis_has_swatch = sgs_buybox_axis_has_swatch( $buybox_axis_taxonomy, $terms );
			$buybox_axis_style      = $buybox_axis_has_swatch
				? $buybox_picker_swatch_style
				: $buybox_picker_plain_style;
			// Pick a set: a per-group look (groupStyles, keyed by attribute) maps onto the picker's own style enum.
			if ( $buybox_is_configurator && is_array( $attributes['groupStyles'] ?? null ) ) {
				$buybox_group_style = sanitize_key( (string) ( $attributes['groupStyles'][ $buybox_axis_taxonomy ] ?? '' ) );
				if ( in_array( $buybox_group_style, sgs_buybox_configurator_styles(), true ) ) {
					$buybox_axis_style = $buybox_group_style;
				}
			}

			// Band-letter labels for the configured axis only —
			// every other axis's terms keep their own raw labels.
			$buybox_axis_band_labels = ( $buybox_axis_taxonomy === $buybox_band_axis && ! empty( $buybox_band_scale ) )
				? sgs_buybox_band_labels( $terms, $buybox_band_scale )
				: array();

			// Variation-photo swatch map for this axis only when it
			// carries a colour/image swatch AND the toggle is on.
			$buybox_axis_variation_images = ( $buybox_variation_swatch_on && $buybox_axis_has_swatch )
				? sgs_buybox_variation_image_map( $manifest, $buybox_axis_taxonomy )
				: array();

			$buybox_picker_attrs = array(
				'label'            => $axis['label'],
				'showLabel'        => true,
				'optionItems'      => array_map(
					static function ( $t ) use ( $buybox_axis_band_labels, $buybox_axis_variation_images ) {
						$item = array(
							'key'   => $t['slug'],
							'label' => $buybox_axis_band_labels[ $t['slug'] ] ?? $t['label'],
						);
						// An option's photo is a per-item Source (sgs/option-picker items take source, alt, fit and focal); a file whose
						// size cannot be read prints no photo (FR-49-16), so the option keeps its colour or label.
						$buybox_option_source = ! empty( $buybox_axis_variation_images[ $t['slug'] ] ) ? sgs_pcm_source( (string) $buybox_axis_variation_images[ $t['slug'] ] ) : null;
						if ( null !== $buybox_option_source ) {
							$item['source'] = $buybox_option_source;
						}
						return $item;
					},
					$terms
				),
				'defaultSelected'  => $manifest['defaultAxes'][ $axis['taxonomy'] ] ?? '',
				'typeKey'          => $axis['taxonomy'],
				'showSelectedTick' => $buybox_picker_show_tick,
			);
			if ( '' !== $buybox_axis_style ) {
				$buybox_picker_attrs['pillStyle'] = $buybox_axis_style;
			}
			// Pill border width reaches every style; pill font size reaches the
			// pill styles only, so a tile's caption keeps its own em-relative size.
			if ( is_array( $buybox_picker_pill_border_width ) ? array() !== $buybox_picker_pill_border_width : '' !== trim( (string) $buybox_picker_pill_border_width ) ) {
				$buybox_picker_attrs['pillBorderWidth'] = $buybox_picker_pill_border_width;
			}
			if ( '' !== $buybox_picker_pill_sel_text_colour ) {
				$buybox_picker_attrs['pillSelectedTextColour'] = $buybox_picker_pill_sel_text_colour;
			}
			if ( 'tile' !== $buybox_axis_style && ! empty( $buybox_picker_pill_font_size ) ) {
				$buybox_picker_attrs['pillFontSize']     = $buybox_picker_pill_font_size;
				$buybox_picker_attrs['pillFontSizeUnit'] = $buybox_picker_pill_font_size_unit;
			}
			// The pill's other text members, forwarded to the option picker's own `pill` group when set. A tile's name, number,
			// price and each-line carry their own.
			foreach ( array(
				'pickerPillFontWeight'        => 'pillFontWeight',
				'pickerPillTextColour'        => 'pillTextColour',
				'pickerPillTextColourHover'   => 'pillTextColourHover',
				'pickerPillFontFamily'        => 'pillFontFamily',
				'pickerPillLineHeight'        => 'pillLineHeight',
				'pickerPillLineHeightUnit'    => 'pillLineHeightUnit',
				'pickerPillLetterSpacing'     => 'pillLetterSpacing',
				'pickerPillLetterSpacingUnit' => 'pillLetterSpacingUnit',
				'pickerPillTextTransform'     => 'pillTextTransform',
				'pickerPillPadding'           => 'pillPadding',
			) as $buybox_from => $buybox_to ) {
				if ( 'tile' !== $buybox_axis_style && ! empty( $attributes[ $buybox_from ] ) ) {
					$buybox_picker_attrs[ $buybox_to ] = $attributes[ $buybox_from ];
				}
			}
			if ( '' !== $buybox_picker_sub_label_key ) {
				$buybox_picker_attrs['subLabelMetaKey'] = $buybox_picker_sub_label_key;
			}
			if ( '' !== $buybox_picker_sub_label_from ) {
				$buybox_picker_attrs['subLabelSource'] = $buybox_picker_sub_label_from;
			}

			// This specific axis gets the label-row LINK instead of
			// the selected-value text — mutually exclusive per axis (the draft
			// itself never shows both on the same row).
			$buybox_axis_has_link = $buybox_picker_has_link && $buybox_axis_taxonomy === $buybox_picker_link_axis;

			if ( $buybox_axis_has_link || $buybox_picker_show_selected_value || '' !== (string) ( $axis['hint'] ?? '' ) ) {
				// This block replaces option-picker's own visible legend with
				// its own label(+value/+link) row below — option-picker has no
				// "show selected value"/"label link" concept to forward to, so
				// its legend becomes sr-only (kept for the accessible name)
				// instead of receiving the typography forward below.
				$buybox_picker_attrs['showLabel'] = false;

				if ( $buybox_axis_has_link ) {
					printf(
						'<div class="sgs-buybox__picker-label-row" data-sgs-attribute="%s"><span class="sgs-buybox__picker-label-text">%s</span><a class="sgs-buybox__picker-label-link" href="%s">%s</a></div>',
						esc_attr( sanitize_title( $axis['label'] ) ),
						esc_html( $axis['label'] ),
						esc_url( $buybox_picker_link_url ),
						// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_rich_text_kses() is wp_kses over an allowlist.
						sgs_rich_text_kses( $buybox_picker_link_text, false )
					);
				} elseif ( ! $buybox_picker_show_selected_value ) {
					// Pick a set heading hint: the label and a quiet line beside it.
					printf(
						'<div class="sgs-buybox__picker-label-row" data-sgs-attribute="%s"><span class="sgs-buybox__picker-label-text">%s</span><span class="sgs-buybox__picker-hint">%s</span></div>',
						esc_attr( sanitize_title( $axis['label'] ) ),
						esc_html( $axis['label'] ),
						esc_html( (string) $axis['hint'] )
					);
				} else {
					$buybox_axis_default_slug  = (string) ( $manifest['defaultAxes'][ $buybox_axis_taxonomy ] ?? '' );
					$buybox_axis_default_label = $buybox_picker_term_label_map[ $buybox_axis_taxonomy ][ $buybox_axis_default_slug ] ?? '';
					// The chosen value is a bound span, so the shared @sgs/bound-sync
					// module swaps it when the shopper picks another pill.
					\SGS\Blocks\Product_Field_Variations::request( (int) $buybox_post_id, 'attribute.' . $buybox_axis_taxonomy );
					printf(
						'<div class="sgs-buybox__picker-label-row" data-sgs-attribute="%s"><span class="sgs-buybox__picker-label-text">%s</span><span class="sgs-buybox__picker-selected-value sgs-bound"%s>%s</span></div>',
						esc_attr( sanitize_title( $axis['label'] ) ),
						esc_html( $axis['label'] ),
						\SGS\Blocks\Product_Field_Variations::marker_attrs( (int) $buybox_post_id, 'attribute.' . $buybox_axis_taxonomy ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside marker_attrs().
						esc_html( $buybox_axis_default_label )
					);
				}
			} else {
				// Forward the four typography settings to option-picker's own
				// legend (F1's default path — see the scoped-CSS section's
				// "picker-label typography" comment for the toggle-on path).
				if ( ! empty( $buybox_picker_label_font_size ) ) {
					$buybox_picker_attrs['labelFontSize']     = $buybox_picker_label_font_size;
					$buybox_picker_attrs['labelFontSizeUnit'] = $buybox_picker_label_font_size_unit;
				}
				if ( ! empty( $buybox_picker_label_letter_spacing ) ) {
					$buybox_picker_attrs['labelLetterSpacing']     = $buybox_picker_label_letter_spacing;
					$buybox_picker_attrs['labelLetterSpacingUnit'] = $buybox_picker_label_letter_unit;
				}
				if ( '' !== $buybox_picker_label_transform ) {
					$buybox_picker_attrs['labelTextTransform'] = $buybox_picker_label_transform;
				}
				if ( '' !== $buybox_picker_label_colour_raw ) {
					$buybox_picker_attrs['labelColour'] = $buybox_picker_label_colour_raw;
				}
			}

			if ( $buybox_is_configurator ) {
				$buybox_picker_attrs = sgs_buybox_configurator_picker_attrs(
					$buybox_picker_attrs,
					$attributes,
					$buybox_axis_style,
					$axis,
					$manifest,
					array(
						'mode'      => $tax_mode,
						'suffix'    => $price_suffix,
						'pack_axis' => (string) ( $buybox_cfg_state['pack']['key'] ?? '' ),
					)
				);
			} elseif ( 'tile' !== $buybox_axis_style ) {
				$buybox_picker_attrs = sgs_buybox_pill_look_attrs( $buybox_picker_attrs, $attributes );
			}

			// Pick a set: the no-dot and no-tick lists name variation pickers as they name pick groups.
			if ( $buybox_is_configurator && in_array( $buybox_axis_taxonomy, (array) ( $attributes['pickNoSwatchGroups'] ?? array() ), true ) ) {
				$buybox_picker_attrs['showSwatch'] = false;
			}
			if ( $buybox_is_configurator && in_array( $buybox_axis_taxonomy, (array) ( $attributes['pickNoTickGroups'] ?? array() ), true ) ) {
				$buybox_picker_attrs['showSelectedTick'] = false;
				unset( $buybox_picker_attrs['swatchTickInside'] );
			}

			$buybox_picker_html = render_block(
				array(
					'blockName' => 'sgs/option-picker',
					'attrs'     => $buybox_picker_attrs,
				)
			);
			if ( $buybox_is_configurator && '' !== (string) ( $attributes['pickSideAxis'] ?? '' ) && $buybox_axis_taxonomy === $attributes['pickSideAxis'] ) {
				$buybox_cfg_side_picker .= $buybox_picker_html; // Printed under the preview picture by sgs_buybox_configurator_close().
			} elseif ( array() !== $buybox_cfg_order ) {
				$buybox_cfg_axis_html[ $buybox_axis_taxonomy ] = $buybox_picker_html; // Printed in the draw order by sgs_buybox_configurator_close().
			} else {
				echo $buybox_picker_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- render_block() returns fully-rendered, escaped block markup.
			}
		}
		if ( $buybox_is_configurator ) {
			echo sgs_buybox_configurator_close( $buybox_cfg_state, $attributes, $buybox_cfg_form_id, $uid, $buybox_cfg_heading_n, $buybox_cfg_side_picker, $buybox_cfg_order, $buybox_cfg_axis_html ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside.
		}
	endif;
	?>

	<?php
	// ── 8c. Stock status (FR-Wave-B), 'below' position (today's default,
	// byte-identical placement). Built once in §8a-0 above; the 'above'
	// position prints the same buffered markup earlier instead,
	// in §8a-v.
	if ( 'below' === $buybox_stock_position ) {
		echo $buybox_stock_markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value inside is already esc_html()/esc_attr()'d before buffering in §8a-0 above.
	}
	?>

	<?php
	// ── 8c-ii. Back-in-stock notify-me form (FR-30-10, Step 10).
	// Gated on notifyEnabled attribute (default true). Shown ONLY when the
	// selected variation is out of stock via data-wp-bind--hidden="context.inStock"
	// on the outer wrapper (pure read of existing context — no new store state).
	$notify_enabled = ! $buybox_own_form && (bool) ( $attributes['notifyEnabled'] ?? true );
	if ( $notify_enabled ) {
		$notify_me_label = (string) ( $attributes['notifyMeLabel'] ?? __( 'Notify me', 'sgs-blocks' ) );
		if ( '' === trim( sgs_authored_text_plain( $notify_me_label ) ) ) {
			$notify_me_label = __( 'Notify me', 'sgs-blocks' );
		}
		// Enqueue Turnstile script when configured.
		if ( \SGS\Blocks\Turnstile::is_configured() ) {
			\SGS\Blocks\Turnstile::enqueue_script();
		}
		require __DIR__ . '/notify-form.php';
	}
	?>

	<?php
	// ── 8c-iii. Extras between the pickers/stock status and the add-to-cart
	// form (extrasBeforeCartCount) — the same rendered-child
	// markup sgs_buybox_split_extras() already produced above (8-config).
	?>
	<?php if ( '' !== trim( (string) $buybox_extras_before_cart_html ) ) : ?>
	<div class="sgs-buybox__extras sgs-buybox__extras--before-cart">
		<?php echo $buybox_extras_before_cart_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WP core InnerBlocks output, already rendered + escaped by WP_Block::render(). ?>
	</div>
	<?php endif; ?>

	<?php
	// ── 8c-iv. Optional free-text note (noteField, Spec 27 FR-27-PS8), the last choice before the add. The modal CTA collects nothing, so it gets no note.
	if ( ! $add_to_cart_opens_modal && $buybox_can_buy ) {
		echo sgs_buybox_note_html( sgs_buybox_note_config( $attributes ), (int) $buybox_post_id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside.
	}
	?>

<?php
// Pick a set with the button under the picture (pickSideButton): the CTA below is held, then put in the side column.
$buybox_side_cart = $buybox_is_configurator && ! empty( $attributes['pickSideButton'] );
if ( $buybox_side_cart ) {
	ob_start();
}
?>
	<?php if ( $buybox_own_form ) : ?>
		<?php
		// ── 8d (own form). The product type's own WooCommerce form, where the pickers and add button stand.
		$buybox_type_form = sgs_buybox_type_form_html( $buybox_core_fallback_parts['cart'], $buybox_post_id );
		echo $buybox_type_form; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- core block markup, pre-sanitised.
		?>
	<?php elseif ( $buybox_can_buy && $add_to_cart_opens_modal ) : ?>
		<?php
		// ── 8d (modal mode). Spec 43 Phase 3/4 §5a — opens an sgs/modal instead
		// of submitting the cart. Built in includes/buybox-modal-cta.php so this
		// render.php stays byte-identical in cart mode (the only path this
		// contract's size cap allows). Same hidden-when-out-of-stock gate as the
		// cart-mode form below, and the SAME opener mechanism sgs/modal's own
		// open-anywhere.js already provides — no second mechanism invented.
		echo sgs_buybox_modal_cta_html( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_buybox_modal_cta_html() escapes every value it interpolates.
			$add_to_cart_label,
			$add_to_cart_button_classes,
			$add_to_cart_show_price,
			$price_display,
			$add_to_cart_modal_id,
			true,
			// The flow's note where the flow replaces Add to Cart (its words already come from the flow, above); none in an explicit popup mode.
			$buybox_linked_flow_post instanceof \WP_Post && ! $buybox_keep_flow ? sgs_buybox_linked_flow_note( $buybox_linked_flow_post ) : ''
		);
		?>
	<?php elseif ( $buybox_can_buy ) : ?>
		<?php
		// ── 8d. Add-to-cart form (mirrors product-card L948-963 proxy form pattern).
		// HIDDEN WHEN OUT OF STOCK: `data-wp-bind--disabled` evaluates a single path
		// and the Interactivity API has no `||`, so gating the button on both stock
		// and pending would need new store state; hiding the form is the same read
		// of existing context, uses the `!` negation already used in
		// form/render.php:356,369,377, mirrors the notify-me wrapper 15 lines above,
		// and leaves the notify-me form as the offered action instead of a dead
		// control.
		// keepAddToCartWithFlow: the form and the flow's opener sit in one wrapper, the opener after the form, or before it with
		// openerBeforeAddToCart. cartActionsLayout 'stacked' puts them one above the other.
		if ( $buybox_keep_flow ) {
			echo '<div class="sgs-buybox__cart-actions sgs-buybox__cart-actions--with-flow' . ( 'stacked' === ( $attributes['cartActionsLayout'] ?? 'row' ) ? ' sgs-buybox__cart-actions--stacked' : '' ) . '">';
			if ( $buybox_opener_first ) {
				echo sgs_buybox_flow_opener_html( $buybox_linked_flow_post, $add_to_cart_style_class, $attributes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the helper escapes every value.
			}
		}
		?>
	<form
		class="buybox__cart-form<?php echo null !== $buybox_qty ? ' buybox__cart-form--with-quantity' : ''; ?>"<?php echo $buybox_is_configurator ? ' id="' . esc_attr( $buybox_cfg_form_id ) . '"' : ''; ?>

		data-wp-bind--hidden="!context.inStock"
		method="post"
		action="<?php echo $product_permalink; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- already esc_url'd above. ?>"
		data-wp-on--submit="actions.addToCart"
	>
		<?php
		if ( $buybox_is_configurator ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside.
			echo sgs_buybox_configurator_hidden_inputs( $buybox_post_id, (int) $def['variationId'], (array) $manifest['defaultAxes'] );
		}
		if ( null !== $buybox_qty ) {
			echo sgs_buybox_quantity_html( $buybox_qty ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside.
		}
		// The button follows the closing tag at the start of the next line: PHP drops that one newline, so nothing prints
		// between the hidden inputs and the button.
		?>
<button
			type="submit"
			class="<?php echo esc_attr( $add_to_cart_button_classes ); ?>"
			data-wp-bind--disabled="context.pending"
			data-wp-bind--aria-busy="context.pending"<?php echo $buybox_added_attr . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside sgs_added_words_attr(); the newline stands for the one PHP drops after the closing tag. ?>
		>
			<?php if ( $add_to_cart_show_price ) : ?>
			<span class="buybox__add-to-cart-content">
				<?php if ( $add_to_cart_show_icon ) : ?>
				<svg class="buybox__cart-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
				<?php endif; ?>
				<span class="buybox__cart-label"><?php echo sgs_rich_text_kses( $add_to_cart_label, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_rich_text_kses() is wp_kses over an allowlist. ?></span>
			</span>
				<?php
				// Bound directly to the SAME context.priceDisplay path the price row
				// (8a) already reads — reactive on a variation swap for free, since the
				// button label itself is static (no data-wp-text) and does not need its
				// own re-render logic to stay in sync.
				?>
				<?php if ( '' !== $add_to_cart_price_separator ) : ?>
				<span class="buybox__cart-separator" aria-hidden="true"> <?php echo esc_html( $add_to_cart_price_separator ); ?> </span>
				<?php endif; ?>
				<span class="buybox__cart-price" data-wp-text="context.<?php echo null !== $buybox_qty ? 'totalDisplay' : 'priceDisplay'; ?>"><?php echo esc_html( null !== $buybox_qty ? $buybox_qty['total'] : $price_display ); ?></span>
			<?php else : ?>
				<?php if ( $add_to_cart_show_icon ) : ?>
			<svg class="buybox__cart-icon" aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
				<?php endif; ?>
			<span class="buybox__cart-label"><?php echo sgs_rich_text_kses( $add_to_cart_label, false ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_rich_text_kses() is wp_kses over an allowlist. ?></span>
			<?php endif; ?>
		</button>
	</form>
<?php // phpcs:ignore Generic.WhiteSpace.ScopeIndent.Incorrect -- flush left: indentation before a tag prints.
		if ( $buybox_keep_flow ) {
			echo ( $buybox_opener_first ? '' : sgs_buybox_flow_opener_html( $buybox_linked_flow_post, $add_to_cart_style_class, $attributes ) ) . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the helper escapes every value.
		}
		// The instalments note sits under the button (and under the flow's opener when the two share a row), above the
		// express payment buttons.
		if ( '' !== $buybox_instalments_note ) {
			$buybox_instalments_amount = '<span class="sgs-buybox__instalments-amount" data-wp-text="context.instalmentsDisplay">' . esc_html( $buybox_instalments_shown ) . '</span>';
			echo '<p class="sgs-buybox__instalments" data-wp-bind--hidden="context.instalmentsHidden"' . ( $buybox_instalments_hidden ? ' hidden' : '' ) . '>' . sgs_instalments_note_fill( $buybox_instalments_note, $buybox_instalments_amount ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the note through sgs_rich_text_kses(), the amount esc_html()'d.
		}
		$buybox_express_on_interaction = 'interaction' === ( $attributes['expressLoad'] ?? 'page' );
		sgs_buybox_after_cart_form_action( $buybox_post_id, ! $buybox_is_guided && ! $add_to_cart_opens_modal, $buybox_express_on_interaction );
		?>
	<?php endif; ?>
<?php
if ( $buybox_side_cart ) {
	$buybox_side_cart_html = ob_get_clean();
	echo str_replace( SGS_BUYBOX_SIDE_CART_MARKER, $buybox_side_cart_html, (string) ob_get_clean() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the CTA's own escaped markup, placed in the configurator shell held since its opening.
}
?>

	<?php // ── 8f. Availability live region — polite, visually hidden (mirrors card L900-906). ?>
	<p
		class="buybox__availability sgs-sr-only"
		role="status"
		aria-live="polite"
		data-wp-text="context.availabilityNote"
	></p>

	<?php
	// ── 8g. Optional extras (FR-Wave-B, extended by extrasBeforeCount) — child
	// blocks dropped below the add-to-cart form (a second CTA,
	// sgs/whatsapp-cta, an sgs/icon-list assurance list…), or the trailing
	// remainder once extrasBeforeCount has taken its share above the price
	// (8-config above). $buybox_extras_after_html is $content unchanged when
	// extrasBeforeCount is 0, so a buybox with no children — or the feature
	// left off — renders byte-identical to before this feature existed.
	?>
	<?php if ( '' !== trim( (string) $buybox_extras_after_html ) ) : ?>
	<div class="sgs-buybox__extras">
		<?php echo $buybox_extras_after_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WP core InnerBlocks output, already rendered + escaped by render_block()/WP_Block::render(). ?>
	</div>
	<?php endif; ?>

	</div><?php // end .sgs-buybox__config-col. ?>

	<?php
	// ── 8h. Add-to-basket bar (stickyBar): a fixed bottom bar that sticky-bar.js
	// shows once the Add button has scrolled out of view. Printed only when a
	// device tier turns it on.
	if ( $buybox_bar_on ) {
		$buybox_bar_button_classes = 'wp-element-button buybox__add-to-cart';
		if ( '' !== $add_to_cart_style_class ) {
			$buybox_bar_button_classes .= ' buybox__add-to-cart--' . $add_to_cart_style_class;
		}
		if ( ! $buybox_own_form ) {
			echo sgs_buybox_sticky_bar_html( $manifest, null !== $buybox_qty ? $buybox_qty['total'] : $price_display, $add_to_cart_label, $buybox_bar_button_classes, null !== $buybox_qty ? 'context.totalDisplay' : 'context.priceDisplay', null, $buybox_bar_added_attr ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside sgs_buybox_sticky_bar_html().
		} elseif ( '' !== $buybox_type_form ) {
			// A type's own form: its button does the buying, and its chosen price (data-sgs-price), where it states one, is the bar's.
			$buybox_bar_price = preg_match( '/\sdata-sgs-price="([^"]*)"/', $buybox_type_form, $buybox_bar_match )
				? html_entity_decode( $buybox_bar_match[1], ENT_QUOTES, 'UTF-8' )
				: ( '' === (string) $product->get_price() ? '' : $price_display );
			$buybox_bar_label = $product->is_type( 'external' ) ? esc_html( $product->single_add_to_cart_text() ) : $add_to_cart_label;
			echo sgs_buybox_sticky_bar_html( $manifest, $buybox_bar_price, $buybox_bar_label, $buybox_bar_button_classes, 'context.priceDisplay', $product->get_name() ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped inside sgs_buybox_sticky_bar_html().
		}
	}
	?>

	<?php
	// ── 8-island. Gallery data-island (FR-30-10 Step-10a, all-variation fix).
	// All >=2-image variation galleries, keyed by combo key, emitted as JSON
	// inside the .sgs-buybox wrapper so the product-card store (which registers
	// this wrapper as its cardRef in initPillBridge) can read each variation's
	// gallery on swap WITHOUT the builder data limit. The HEX flags neutralise
	// </script>, &, ', and " so the JSON cannot break out of the script element
	// or inject markup (XSS-safe). wp_json_encode returns false on failure → {}.
	$buybox_island_json = wp_json_encode(
		$buybox_gallery_island,
		JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES
	);
	if ( false === $buybox_island_json ) {
		$buybox_island_json = '{}';
	}

	// The main photo's sharp files, keyed by attachment id: `src` and `srcset` of each photo any variation can show,
	// stored once per photo however many variations share it. It is a second script beside the gallery island, outside
	// the builder data limit. A swap (variation change or thumbnail click) writes the entry's pair to the main photo
	// together (product-card/photo-source.js). Printed only when the manifest has photos with attachment ids; a buy box
	// without the script swaps to the thumbnail with an empty `srcset`, as before. Same JSON flags as above.
	$buybox_images_json = ! empty( $manifest['images'] ) && is_array( $manifest['images'] )
		? wp_json_encode( $manifest['images'], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES )
		: false;
	echo "\t" . '<script type="application/json" class="sgs-buybox-galleries">' . $buybox_island_json . '</script>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_json_encode with JSON_HEX_TAG|AMP|APOS|QUOT neutralises all script-breakout / XSS vectors.
	if ( false !== $buybox_images_json ) {
		echo "\n\t" . '<script type="application/json" class="sgs-buybox-images">' . $buybox_images_json . '</script>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- same flags as the gallery island.
	}
	?>


</div>
<?php
echo ob_get_clean(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- ob_get_clean() returns the buffered HTML built above with esc_* on all dynamic values.

// Spec 43 FR-43-25 — the product-linked flow's full-screen modal, rendered
// after the buybox itself (once per page even with two buyboxes for the
// same product/flow — see buybox-linked-flow.php's static guard).
if ( $buybox_linked_flow_post instanceof \WP_Post ) {
	sgs_buybox_render_linked_flow_modal( $buybox_linked_flow_post );
}

