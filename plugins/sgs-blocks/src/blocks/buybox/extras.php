<?php
/**
 * Sgs/buybox — Wave B framework extensions.
 *
 * Kept OUT of render.php (already well over the 300-line file cap; rule is
 * not to grow it further) — every function here is called from render.php,
 * which stays the single source of the render sequence and wrapper markup.
 *
 * The RRP pill's text comes from the shared includes/product-rrp.php.
 *
 * All three features are deliberately SSR-only, mirroring this block's own
 * existing "SSR-only — no data-wp-* on ladder nodes" pattern (see render.php's
 * comparative value-ladder, FR-30-8): the sticky offset is per-instance
 * static, and the RRP pill + stock-status label both read the DEFAULT
 * variation only. Neither updates if the shopper swaps to a different
 * option-picker combination — doing that live would mean writing new
 * client-side logic into the SHARED `sgs/product-card` Interactivity store
 * (plugins/sgs-blocks/src/blocks/product-card/view.js), which is outside
 * this task's file scope (buybox/ only). Flagged explicitly in the task
 * report; not a silent gap.
 *
 * Guarded with function_exists() throughout (render.php::render, this
 * block's render.php doc-comment, and the project-wide no-top-level-function
 * rule) — a PHP file included by a block's render callback runs once per
 * rendered instance of THAT block, so redeclaration must be defended even
 * though only one buybox typically renders per product page.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-preset-names.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-tier-queries.php';

if ( ! function_exists( 'sgs_buybox_sticky_data' ) ) {
	/**
	 * Resolve the sticky-column setting into a clean {enabled, offset} pair.
	 *
	 * Offset is a free CSS length string (Spec 32 S7) — sanitised through the
	 * shared length sanitiser, never a bare cast-to-number, so the operator can
	 * use px/rem/em/% exactly like every other SGS length control.
	 *
	 * @param array $attributes Block attributes.
	 * @return array{enabled: bool, offset: string} offset is a sanitised CSS length or ''.
	 */
	function sgs_buybox_sticky_data( array $attributes ): array {
		$enabled = (bool) ( $attributes['stickyEnabled'] ?? false );
		$offset  = sgs_css_length_value( $attributes['stickyOffset'] ?? '' );

		return array(
			'enabled' => $enabled,
			'offset'  => $offset,
		);
	}
}

if ( ! function_exists( 'sgs_buybox_sticky_bar_data' ) ) {
	/**
	 * Resolve the add-to-basket bar setting into a per-device on/off map.
	 *
	 * `stickyBar` is a `{desktop,tablet,mobile}` object whose value is
	 * 'after-button' or 'off'; a tier left unset follows the next larger one
	 * (sgs_resolve_on_tiers), so unset everywhere is off everywhere. The keys
	 * d, t and m are what sticky-bar.js reads from the root's `data-sgs-bar`.
	 *
	 * @param array $attributes Block attributes.
	 * @return array{d: int, t: int, m: int} 1 where the bar is on at that device, else 0.
	 */
	function sgs_buybox_sticky_bar_data( array $attributes ): array {
		$on = sgs_resolve_on_tiers( $attributes['stickyBar'] ?? array(), 'after-button', 'off' );

		$map = array(
			'd' => (int) in_array( 'desktop', $on, true ),
			't' => (int) in_array( 'tablet', $on, true ),
			'm' => (int) in_array( 'mobile', $on, true ),
		);
		// stickyBarWhen 'off-screen': the bar also shows while the Add to bag button is still below the screen.
		if ( 'off-screen' === ( $attributes['stickyBarWhen'] ?? '' ) ) {
			$map['w'] = 1;
		}

		return $map;
	}
}

if ( ! function_exists( 'sgs_buybox_sticky_bar_colour_css' ) ) {
	/**
	 * The bar's background and text colours as custom properties on the block root.
	 *
	 * Each is printed only when set, through sgs_colour_value() so a palette
	 * slug becomes its token and a custom colour passes through; style.css
	 * reads them with the surface and text tokens as the fallbacks. The border
	 * colour is border-parts.php's.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   The block's scoped root selector.
	 * @return string One CSS rule, or '' when no colour is set.
	 */
	function sgs_buybox_sticky_bar_colour_css( array $attributes, string $root_sel ): string {
		$map   = array(
			'--sgs-buybox-bar-bg'     => 'stickyBarBackground',
			'--sgs-buybox-bar-text'   => 'stickyBarText',
		);
		$decls = array();
		foreach ( $map as $property => $attribute ) {
			$value = sgs_colour_value( (string) ( $attributes[ $attribute ] ?? '' ) );
			if ( '' !== $value ) {
				$decls[] = $property . ':' . $value;
			}
		}

		return array() === $decls ? '' : $root_sel . '{' . implode( ';', $decls ) . ';}';
	}
}

if ( ! function_exists( 'sgs_buybox_sticky_bar_html' ) ) {
	/**
	 * The add-to-basket bar's markup (hidden until sticky-bar.js shows it).
	 *
	 * With `$own_form_line`, the bar belongs to a product type's own WooCommerce
	 * form: that line stands under the price, and nothing is bound to the
	 * Interactivity context, which holds neither that form's price nor its state.
	 *
	 * The price is bound to the same `context.priceDisplay` the price row reads;
	 * the variant line is seeded with the default variation's option labels and
	 * rebuilt by sticky-bar.js when the shopper picks another option; the whole
	 * bar follows the in-stock gate the in-page Add form uses. The button
	 * carries no handler here: sticky-bar.js forwards its click to the in-page
	 * Add control.
	 *
	 * @param array  $manifest        The product manifest (axes, defaultAxes).
	 * @param string $price_display   The price string the bar starts with.
	 * @param string $label           The Add button's label.
	 * @param string $button_classes  The button's classes (the shared add-to-cart classes).
	 * @param string $price_path      The context key the bar's price follows: the total where a quantity control is printed.
	 * @param ?string $own_form_line  The line under the price of an own-form bar; null for every other product.
	 * @param string  $added_attr     The button's words-after-adding attributes (sgs_added_words_attr), already escaped.
	 * @return string Escaped HTML.
	 */
	function sgs_buybox_sticky_bar_html( array $manifest, string $price_display, string $label, string $button_classes, string $price_path = 'context.priceDisplay', ?string $own_form_line = null, string $added_attr = '' ): string {
		$parts = array();
		foreach ( (array) ( $manifest['axes'] ?? array() ) as $axis ) {
			$taxonomy = (string) ( $axis['taxonomy'] ?? '' );
			$chosen   = (string) ( $manifest['defaultAxes'][ $taxonomy ] ?? '' );
			foreach ( (array) ( $axis['terms'] ?? array() ) as $term ) {
				if ( '' !== $chosen && ( $term['slug'] ?? null ) === $chosen ) {
					$parts[] = (string) ( $term['label'] ?? '' );
				}
			}
		}

		$bound = null === $own_form_line;

		return sprintf(
			'<div class="sgs-buybox__bar" data-sgs-bar hidden role="region" aria-label="%1$s"' . ( $bound ? ' data-wp-bind--hidden="!context.inStock"' : '' ) . '>'
			. '<div><span class="sgs-buybox__bar-price"' . ( $bound ? ' data-wp-text="%6$s"' : '' ) . '>%2$s</span>'
			. '<span class="sgs-buybox__bar-variant" data-sgs-bar-variant>%3$s</span></div>'
			. '<button type="button" class="%4$s"' . ( $bound ? ' data-wp-bind--disabled="context.pending" data-wp-bind--aria-busy="context.pending"' : '' ) . '%7$s>'
			. '<span class="buybox__cart-label">%5$s</span></button></div>',
			esc_attr__( 'Quick add to basket', 'sgs-blocks' ),
			esc_html( $price_display ),
			esc_html( $bound ? implode( ' / ', array_filter( $parts ) ) : $own_form_line ),
			esc_attr( $button_classes ),
			sgs_rich_text_kses( $label, false ),
			esc_attr( $price_path ),
			$added_attr
		);
	}
}

if ( ! function_exists( 'sgs_buybox_stock_status' ) ) {
	/**
	 * Resolve the in-stock / low-stock / out-of-stock status for the DEFAULT
	 * variation. Low-stock reads WooCommerce's own per-variation stock
	 * management (falling back to the site's global low-stock notification
	 * threshold) — never a fabricated or hardcoded quantity.
	 *
	 * @param int    $variation_id       The default combo's variation product ID, or a simple product's own ID.
	 * @param bool   $in_stock           The default combo's in-stock flag (manifest).
	 * @param string $fallback_text      The manifest's own out-of-stock text (e.g. "Out of stock"
	 *                                   or the JS store's "Unavailable" — see product-card/view.js).
	 * @param string $custom_in_stock_label Optional (stockInStockLabel). Replaces
	 *                                   the IN-STOCK label only when non-empty — low-stock and
	 *                                   out-of-stock wording are untouched by this parameter.
	 * @return array{class: string, label: string}
	 */
	function sgs_buybox_stock_status( int $variation_id, bool $in_stock, string $fallback_text, string $custom_in_stock_label = '' ): array {
		if ( ! $in_stock ) {
			return array(
				'class' => 'buybox__stock--out-of-stock',
				'label' => '' !== $fallback_text ? $fallback_text : __( 'Out of stock', 'sgs-blocks' ),
			);
		}

		$is_low = false;

		if ( $variation_id > 0 && class_exists( 'WooCommerce' ) && function_exists( 'wc_get_product' ) ) {
			$variation = wc_get_product( $variation_id );
			if ( $variation instanceof \WC_Product && $variation->managing_stock() ) {
				$quantity   = $variation->get_stock_quantity();
				$low_amount = $variation->get_low_stock_amount();
				if ( '' === $low_amount || null === $low_amount ) {
					$low_amount = absint( get_option( 'woocommerce_notify_low_stock_amount', 2 ) );
				}
				if ( null !== $quantity && $quantity > 0 && $quantity <= (int) $low_amount ) {
					$is_low = true;
				}
			}
		}

		if ( $is_low ) {
			return array(
				'class' => 'buybox__stock--low-stock',
				'label' => __( 'Low stock', 'sgs-blocks' ),
			);
		}

		return array(
			'class' => 'buybox__stock--in-stock',
			'label' => '' !== $custom_in_stock_label ? $custom_in_stock_label : __( 'In stock', 'sgs-blocks' ),
		);
	}
}

if ( ! function_exists( 'sgs_buybox_axis_has_swatch' ) ) {
	/**
	 * Whether any of an axis's terms carry a colour or image swatch (term meta
	 * `_sgs_swatch_color` / `_sgs_swatch_image_id`) — mirrors option-picker/
	 * render.php's own swatch_map lookup (§8, FR-27-B2). Used here ONLY to
	 * decide which of the two picker-style overrides (pickerSwatchStyle vs
	 * pickerStyle) a given axis receives; option-picker's own render.php still
	 * does the authoritative per-term lookup that actually paints the swatch.
	 *
	 * @param string $taxonomy The axis's WooCommerce attribute taxonomy.
	 * @param array  $terms    The axis's terms, each {slug, label, ...} (manifest shape).
	 * @return bool True when at least one term has a swatch colour or image.
	 */
	function sgs_buybox_axis_has_swatch( string $taxonomy, array $terms ): bool {
		if ( '' === $taxonomy || ! taxonomy_exists( $taxonomy ) ) {
			return false;
		}

		foreach ( $terms as $term_row ) {
			$slug = (string) ( $term_row['slug'] ?? '' );
			if ( '' === $slug ) {
				continue;
			}

			$term = get_term_by( 'slug', $slug, $taxonomy );
			if ( ! $term instanceof \WP_Term ) {
				continue;
			}

			$colour   = sanitize_hex_color( (string) get_term_meta( $term->term_id, '_sgs_swatch_color', true ) );
			$image_id = absint( get_term_meta( $term->term_id, '_sgs_swatch_image_id', true ) );

			if ( $colour || $image_id > 0 ) {
				return true;
			}
		}

		return false;
	}
}

if ( ! function_exists( 'sgs_buybox_add_to_cart_class' ) ) {
	/**
	 * Allowlist an addToCartStyle value into its BEM modifier class, or '' for
	 * today's look. Mirrors sgs/button's preset names (the starters, and the
	 * snapshot's own on a site that opted in, sgs_button_preset_names()) —
	 * style.css's `.buybox__add-to-cart--{style}` rules read the SAME
	 * `--wp--custom--button-presets--{style}--*` design tokens sgs/button's own
	 * `.sgs-button--{style}` rules do (style.css docblock), so the two stay
	 * visually matched without this block depending on sgs/button's stylesheet
	 * being enqueued (buybox/ file-scope contract — this block's own CSS is
	 * self-contained).
	 *
	 * @param string $style Raw addToCartStyle attribute value.
	 * @return string '' or a preset slug.
	 */
	function sgs_buybox_add_to_cart_class( string $style ): string {
		return sgs_button_preset_resolve( $style );
	}
}

if ( ! function_exists( 'sgs_buybox_extras_scoped_css' ) ) {
	/**
	 * Build the scoped <style> rules for all three Wave B features (Spec 32 —
	 * no inline `style="…"` anywhere; every declaration goes through the
	 * block's own scoped stylesheet, exactly like render.php's existing
	 * margin/colour/border blocks).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   The block's unique root selector (render.php's $root_sel).
	 * @param array  $rrp        Result of sgs_product_rrp_saving() (includes/product-rrp.php).
	 * @param array  $sticky     Result of sgs_buybox_sticky_data().
	 * @param string $uid        The block's scope class, without the dot (the thumbnail buttons carry `{uid}-thumbbtn`).
	 * @return string[] CSS rule strings to append to render.php's $scoped_css.
	 */
	function sgs_buybox_extras_scoped_css( array $attributes, string $root_sel, array $rrp, array $sticky, string $uid = '' ): array {
		$css = array();

		// --- Sticky configurator column. Disabled below 768px unconditionally
		// (a stuck column fights the shopper's scroll on a phone-width screen —
		// task brief). --sgs-header-height is the theme's own live-published
		// custom property (src/header-behaviours/view.js); falls back to 0px
		// on a page with no sticky header at all. ---
		if ( $sticky['enabled'] ) {
			$offset_len = '' !== $sticky['offset'] ? $sticky['offset'] : '0px';
			$css[]      = SGS_Breakpoints::media( 'tablet-up' ) . '{' . $root_sel . ' .sgs-buybox__config-col{position:sticky;top:calc(var(--sgs-header-height, 0px) + ' . $offset_len . ');}}';
		}

		// --- The pinned gallery column follows the same offset. The stylesheet pins it from 1024px at 2rem (position:sticky only there, so `top` is emitted only there: at 768-1023px the column is position:relative and a `top` would shift it over the next row); a
		// stickyOffset set here moves its `top` to the header height plus the offset, whether or not the
		// configurator column is also pinned. Unset prints nothing. ---
		if ( '' !== $sticky['offset'] ) {
			$css[] = SGS_Breakpoints::media( 'desktop' ) . '{' . $root_sel . ' .sgs-buybox__gallery-col{top:calc(var(--sgs-header-height, 0px) + ' . $sticky['offset'] . ');}}';
		}

		// --- RRP saving pill colours. ---
		if ( ! $rrp['hidden'] ) {
			$rrp_bg   = sgs_colour_value( (string) ( $attributes['rrpPillBackgroundColour'] ?? '' ) );
			$rrp_text = sgs_colour_value( (string) ( $attributes['rrpPillTextColour'] ?? '' ) );
			$decls    = array();
			if ( '' !== $rrp_bg ) {
				$decls[] = 'background-color:' . $rrp_bg . ';';
			}
			if ( '' !== $rrp_text ) {
				$decls[] = 'color:' . $rrp_text . ';';
			}
			if ( ! empty( $decls ) ) {
				$css[] = $root_sel . ' .buybox__rrp-pill{' . implode( '', $decls ) . '}';
			}
		}

		// --- Stock-status colours (dot + label share the same colour). ---
		$stock_colour_map = array(
			'in-stock'     => (string) ( $attributes['stockInStockColour'] ?? '' ),
			'low-stock'    => (string) ( $attributes['stockLowStockColour'] ?? '' ),
			'out-of-stock' => (string) ( $attributes['stockOutOfStockColour'] ?? '' ),
		);
		foreach ( $stock_colour_map as $status_key => $raw_colour ) {
			$resolved = sgs_colour_value( $raw_colour );
			if ( '' === $resolved ) {
				continue;
			}
			$status_sel = $root_sel . ' .buybox__stock--' . $status_key;
			$css[]      = $status_sel . '{color:' . $resolved . ';}' . $status_sel . ' .buybox__stock-dot{background-color:' . $resolved . ';}';
		}

		// --- Gallery thumbnails. Defaults (empty width/colours, scale 105) emit
		// nothing, so style.css's 2px transparent border, primary-token selected
		// border and 1.05 scale paint exactly as before. Accessibility: with
		// scale 100 and only a colour change, selection is still conveyed by
		// aria-current (announced to assistive tech) and the border's luminance
		// change; the default keeps scale + border so colour is never the sole cue. ---
		// Thumbnail rail layout. thumbGap (any length) replaces the stylesheet's 0.5rem
		// gap and thumbStripOffset its 0.75rem space under the main image; both are
		// single values. thumbsPerRow is a {desktop,tablet,mobile} tier object: at a
		// tier where N is 1 to 8 the rail becomes N equal fluid columns, each thumbnail
		// square, a column never narrower than the 48px floor; at 0 the tier keeps the
		// stylesheet's fixed-size scrolling rail. A tier left unset inherits the next
		// larger one. A grid rail has no scrolling to do, so where overflow-clip-margin
		// exists it clips with a 24px margin (room for the selected scale and the focus
		// ring, and no page-wide horizontal scroll when the gallery touches the viewport
		// edge) and needs none of the padded scroll container's gutter. Browsers without
		// it keep that padded, scrolling rail. Tiers are exact (no cascade between them),
		// so a tier set to 0 needs no reset rule.
		$thumbs_sel   = $root_sel . ' .product-card__thumbs:not([hidden])';
		$thumb_gap_raw = $attributes['thumbGap'] ?? '';
		$thumb_gap     = is_array( $thumb_gap_raw ) ? '' : sgs_css_length_value( $thumb_gap_raw );
		$thumb_offset  = sgs_css_length_value( $attributes['thumbStripOffset'] ?? '' );
		$thumbs_decls  = '';
		if ( '' !== $thumb_offset ) {
			$thumbs_decls .= '--sgs-buybox-thumb-offset:' . $thumb_offset . ';';
		}
		$thumb_end = sgs_css_length_value( $attributes['thumbStripEndSpace'] ?? '' );
		if ( '' !== $thumb_end ) {
			$thumbs_decls .= '--sgs-buybox-thumb-end:' . $thumb_end . ';';
		}
		$thumb_side = sgs_css_length_value( $attributes['thumbStripSidePad'] ?? '' );
		if ( '' !== $thumb_side ) {
			$thumbs_decls .= 'padding-inline:calc(var(--sgs-buybox-thumb-gutter) + ' . $thumb_side . ');';
		}
		if ( '' !== $thumb_gap ) {
			$thumbs_decls .= 'gap:' . $thumb_gap . ';';
		}
		if ( '' !== $thumbs_decls ) {
			$css[] = $thumbs_sel . '{' . $thumbs_decls . '}';
		}
		// Per-device gap and thumbnail size: the shared emitter, tier by tier.
		$thumb_tier_css = '';
		if ( is_array( $thumb_gap_raw ) ) {
			$thumb_tier_css .= sgs_emit_responsive_css( $thumbs_sel, array( array( 'value' => $thumb_gap_raw, 'css' => 'gap', 'unit_default' => 'px' ) ) );
		}
		if ( is_array( $attributes['galleryThumbSize'] ?? null ) ) {
			$thumb_tier_css .= sgs_emit_responsive_css( $root_sel, array( array( 'value' => $attributes['galleryThumbSize'], 'css' => '--sgs-buybox-thumb-size', 'unit_default' => 'px' ) ) );
		}
		if ( '' !== $thumb_tier_css ) {
			$css[] = $thumb_tier_css;
		}

		$per_row_tiers = sgs_responsive_normalise_object( $attributes['thumbsPerRow'] ?? array() );
		$inherited     = 0;
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier_name ) {
			if ( is_numeric( $per_row_tiers[ $tier_name ] ) ) {
				$inherited = max( 0, min( 8, (int) $per_row_tiers[ $tier_name ] ) );
			}
			if ( $inherited > 0 ) {
				$grid_rules = $thumbs_sel . '{display:grid;grid-template-columns:repeat(' . $inherited . ',minmax(48px,1fr));--sgs-buybox-thumb-gutter:calc(4px + 10% / ' . $inherited . ');}'
					. '@supports(overflow-clip-margin:1px){' . $thumbs_sel . '{overflow:clip;overflow-clip-margin:24px;padding:0;margin:var(--sgs-buybox-thumb-offset,0.75rem) 0 0;' . ( '' !== $thumb_end ? 'margin-bottom:var(--sgs-buybox-thumb-end);' : '' ) . '}}'
					. $root_sel . ' .product-card__thumb{width:100%;height:auto;aspect-ratio:1;}';
				$css[]      = sgs_tier_exact_media_css( array( $tier_name ), $grid_rules );
			}
		}

		// The thumbnails' border and corners are the `thumb` slot's settings, printed on the thumbnail button (it carries the
		// selected state and the clip; the picture inside fills it). Width and style paint only beside a real width, so
		// style.css's 2px transparent border, primary-token selected border and inherited main-photo radius stand when
		// nothing is set. Colour is three states: Normal (thumbBorderColour), Hover (thumbBorderColourHover, touch-guarded,
		// with :focus-within for keyboard users) and Current, the selected thumbnail (galleryThumbBorderColourCurrent).
		$thumb_sel          = $root_sel . ' .product-card__thumb';
		$thumb_button_chrome = sgs_pcm_chrome_css(
			array_diff_key(
				$attributes,
				array(
					'thumbBorderColour'              => 1,
					'thumbBorderColourHover'         => 1,
					'thumbBorderColourGradient'      => 1,
					'thumbBorderColourHoverGradient' => 1,
				)
			),
			'thumb',
			$uid . '-thumbbtn'
		);
		if ( '' !== $thumb_button_chrome ) {
			$css[] = $thumb_button_chrome;
		}

		// A resting colour alone outranks style.css's selected rule (the same specificity, emitted later), so the
		// selected thumbnail keeps the stylesheet's primary-token border unless the client chose a Current colour.
		$thumb_colour_attrs = $attributes;
		if ( array_filter( sgs_border_value_tiers( $attributes['thumbBorderColour'] ?? null ) ) && '' === (string) ( $attributes['galleryThumbBorderColourCurrent'] ?? '' ) ) {
			$thumb_colour_attrs['galleryThumbBorderColourCurrent'] = 'primary';
		}
		// A gradient colour is a ring as wide as the thumbnail's own border: the one width the slot sets on every side, else the
		// stylesheet's 2px.
		$thumb_ring_width = sgs_border_value_tiers( $attributes['thumbBorderWidth'] ?? null )['desktop'];
		$thumb_ring_width = is_string( $thumb_ring_width ) ? sgs_css_single_length_value( $thumb_ring_width ) : '';
		$thumb_colour_css = sgs_border_states_css(
			$thumb_sel,
			$thumb_colour_attrs,
			array(
				'width'          => '' !== $thumb_ring_width ? $thumb_ring_width : '2px',
				'base'           => 'thumbBorderColour',
				'hover'          => 'thumbBorderColourHover',
				'gradient'       => 'thumbBorderColourGradient',
				'hover_gradient' => 'thumbBorderColourHoverGradient',
				'current'        => 'galleryThumbBorderColourCurrent',
				'current_aria'   => 'true',
			)
		);
		if ( '' !== $thumb_colour_css ) {
			$css[] = $thumb_colour_css;
		}

		$thumb_scale     = isset( $attributes['thumbSelectedScale'] ) && is_numeric( $attributes['thumbSelectedScale'] )
			? max( 50.0, min( 150.0, (float) $attributes['thumbSelectedScale'] ) )
			: 105.0;
		$thumb_cur_sel   = $thumb_sel . '[aria-current="true"]';
		$thumb_cur_decls = '';
		if ( 105.0 !== $thumb_scale ) {
			$thumb_cur_decls .= 'transform:scale(' . rtrim( rtrim( number_format( $thumb_scale / 100, 4, '.', '' ), '0' ), '.' ) . ');';
		}
		// The selected thumbnail's own shadow (galleryThumbSelectedShadow, with its colour); off when the shape is empty.
		$thumb_cur_shadow = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'galleryThumbSelectedShadow',
				'colour' => 'galleryThumbSelectedShadowColour',
			),
			'sgs/buybox'
		)['normal'];
		if ( $thumb_cur_shadow ) {
			$thumb_cur_decls .= implode( ';', $thumb_cur_shadow ) . ';';
		}
		// The selected thumbnail's own shift (thumbSelectedOffsetX / Y).
		$thumb_offset_x = sgs_css_length_value( (string) ( $attributes['thumbSelectedOffsetX'] ?? '' ) );
		$thumb_offset_y = sgs_css_length_value( (string) ( $attributes['thumbSelectedOffsetY'] ?? '' ) );
		if ( '' !== $thumb_offset_x || '' !== $thumb_offset_y ) {
			$thumb_cur_decls .= 'translate:' . ( '' !== $thumb_offset_x ? $thumb_offset_x : '0' ) . ' ' . ( '' !== $thumb_offset_y ? $thumb_offset_y : '0' ) . ';';
		}
		if ( '' !== $thumb_cur_decls ) {
			$css[] = $thumb_cur_sel . '{' . $thumb_cur_decls . '}';
		}
		// Reduced motion keeps winning for scale: same selector, emitted after
		// the rule above, so the media rule overrides it when the query matches.
		if ( 105.0 !== $thumb_scale ) {
			$css[] = '@media(prefers-reduced-motion:reduce){' . $thumb_cur_sel . '{transform:none;}}';
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_buybox_split_extras' ) ) {
	/**
	 * Split the extras slot's rendered child markup into three groups: "before"
	 * (the first N children, shown above the price row), "beforeCart" (the NEXT
	 * M children, shown between the pickers/stock status and the add-to-cart
	 * form, extrasBeforeCartCount), and "after" (the rest,
	 * shown below the add-to-cart form — today's default position).
	 *
	 * Renders each child individually via WP_Block::render() rather than
	 * slicing render.php's own $content string, since $content is one
	 * concatenated blob with no per-child boundary to cut on.
	 *
	 * @param \WP_Block_List $inner_blocks     The buybox's InnerBlocks children.
	 * @param int            $before_count     How many leading children go in the "before" group (already sanitised non-negative).
	 * @param int            $before_cart_count Optional. How many children AFTER the "before" group go in the
	 *                                          "beforeCart" group (already sanitised non-negative). Default 0 — every
	 *                                          existing caller (and every buybox with extrasBeforeCartCount unset/0)
	 *                                          gets an empty "beforeCart" group, byte-identical to before this param existed.
	 * @return array{before: string, beforeCart: string, after: string}
	 */
	function sgs_buybox_split_extras( \WP_Block_List $inner_blocks, int $before_count, int $before_cart_count = 0 ): array {
		$before      = '';
		$before_cart = '';
		$after       = '';
		$index       = 0;

		foreach ( $inner_blocks as $inner_block ) {
			$markup = $inner_block->render();
			if ( $index < $before_count ) {
				$before .= $markup;
			} elseif ( $index < $before_count + $before_cart_count ) {
				$before_cart .= $markup;
			} else {
				$after .= $markup;
			}
			++$index;
		}

		return array(
			'before'     => $before,
			'beforeCart' => $before_cart,
			'after'      => $after,
		);
	}
}

if ( ! function_exists( 'sgs_buybox_express_plugin_present' ) ) {
	/**
	 * True when Payment Plugins for Stripe's product-page renderer is loaded: the plugin the express buttons were built and
	 * proved against. A loaded-class check only (no autoload), so it costs nothing and loads nothing.
	 *
	 * @return bool
	 */
	function sgs_buybox_express_plugin_present(): bool {
		return class_exists( 'PaymentPlugins\\Stripe\\Checkout\\ExpressCheckoutRenderer', false );
	}
}

if ( ! function_exists( 'sgs_buybox_after_cart_form_action' ) ) {
	/**
	 * Fire WooCommerce's `woocommerce_after_add_to_cart_form` after the buy box's own cart form, which replaces the core
	 * add-to-cart template that fires it. Payment gateways and add-on plugins print here; WooCommerce core attaches nothing.
	 * Runs once per request and product, only on that product's own singular page (a block pinned onto another page would
	 * print the buttons for the wrong context), with the global `$product` set for the callbacks and restored after, and
	 * does nothing when WooCommerce is absent or nothing is attached.
	 *
	 * Express payment buttons (Apple Pay, Google Pay): Payment Plugins for Stripe 4.x picks its slot on
	 * `woocommerce_before_add_to_cart_form` and prints on `woocommerce_after_add_to_cart_button`. When the express path is
	 * on, both hooks run inside one capture and the result is wrapped in `.sgs-buybox__express`, which prints `inert` (a
	 * marker span carries the store's `initExpress` and `syncExpress` callbacks) until the product-card store has matched
	 * the payment plugin's idea of the product to the buy box's choices and found the "Add to basket" button usable. A
	 * visually hidden note before the wrapper says why the buttons are unavailable (`syncExpress` hides it while they are
	 * usable or the product is out of stock). The payment plugin reads the quantity from a `quantity` field on the page;
	 * the buy box has none, so a hidden 1 sits inside the wrapper, which prints after the cart form: the field is outside
	 * `<form>`, so the buy box's own add never sends it. A guided flow, a modal and a linked flow also collect answers and
	 * add-ons that only the buy box's own add carries, so those print no express buttons (`$plain_flow`).
	 *
	 * The express path is on by default only for a plain add flow on a site where that plugin is loaded
	 * (`sgs_buybox_express_plugin_present`); the filter `sgs_buybox_express_buttons` ( bool $print, WC_Product $product )
	 * forces it on or off. When it is off, only `woocommerce_after_add_to_cart_form` fires and nothing else prints.
	 *
	 * @param int  $product_id The product the buy box shows.
	 * @param bool $plain_flow True when the buy box's button adds straight to the basket (no guided flow, no modal).
	 * @param bool $defer_express True when the block's `expressLoad` is `interaction`: when the express buttons print, the
	 *                            payment plugin's scripts are held until the shopper's first scroll, press, key or touch
	 *                            (`includes/woocommerce/express-defer.php`).
	 * @return void
	 */
	function sgs_buybox_after_cart_form_action( int $product_id, bool $plain_flow = false, bool $defer_express = false ): void {
		static $fired = array();
		if ( $product_id <= 0 || isset( $fired[ $product_id ] ) || ! function_exists( 'wc_get_product' ) || ! is_singular( 'product' ) || get_queried_object_id() !== $product_id || ! ( has_action( 'woocommerce_after_add_to_cart_form' ) || has_action( 'woocommerce_before_add_to_cart_form' ) || has_action( 'woocommerce_after_add_to_cart_button' ) ) ) {
			return;
		}
		$product = wc_get_product( $product_id );
		if ( ! $product ) {
			return;
		}
		$print_express = (bool) apply_filters( 'sgs_buybox_express_buttons', $plain_flow && sgs_buybox_express_plugin_present(), $product );
		if ( ! has_action( 'woocommerce_after_add_to_cart_form' ) && ! ( $print_express && ( has_action( 'woocommerce_before_add_to_cart_form' ) || has_action( 'woocommerce_after_add_to_cart_button' ) ) ) ) {
			return;
		}
		$fired[ $product_id ] = true;
		$previous             = $GLOBALS['product'] ?? null;
		$GLOBALS['product']   = $product;
		try {
			if ( $print_express ) {
				ob_start();
				try {
					do_action( 'woocommerce_before_add_to_cart_form' );
					do_action( 'woocommerce_after_add_to_cart_button' );
				} finally {
					$express = trim( (string) ob_get_clean() );
				}
				if ( '' !== $express ) {
					echo '<span hidden data-wp-init="callbacks.initExpress" data-wp-watch="callbacks.syncExpress"></span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed markup.
					// A product with options waits for a chosen variation; any other product only for its compulsory picks or note,
					// so its shopper is never told to choose options it does not have.
					$express_note = $product->is_type( 'variable' )
						? __( 'Express payment buttons become available once the options above are chosen.', 'sgs-blocks' )
						: __( 'Express payment buttons become available once the choices above are complete.', 'sgs-blocks' );
					echo '<p class="sgs-buybox__express-note sgs-sr-only">' . esc_html( $express_note ) . '</p>';
					echo '<div class="sgs-buybox__express" data-state="unavailable" inert>' . $express . '<input type="hidden" name="quantity" value="1" /></div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the payment plugin's own escaped markup.
					if ( $defer_express && function_exists( 'SGS\Blocks\sgs_express_defer_armed' ) ) {
						\SGS\Blocks\sgs_express_defer_armed( true );
					}
				}
			}
			do_action( 'woocommerce_after_add_to_cart_form' );
		} finally {
			$GLOBALS['product'] = $previous;
		}
	}
}
