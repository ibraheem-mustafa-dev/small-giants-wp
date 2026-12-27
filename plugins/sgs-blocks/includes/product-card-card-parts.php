<?php
/**
 * Product card (sgs/product-card): scoped CSS for the card parts that have their own
 * inspector controls outside the shared typography and colour emitters —
 * the RRP colour, the colour dots' size, ring (border colour and its hover) and
 * hover growth, the photo's fill, the brand overlay's padding and the
 * wishlist heart's ring, fill and icon colour; the thumbnail strip, value ladder band, "+N" count text and no-reviews line colours; plus the helpers the render uses to place each part's
 * border from the shared assembler (sgs_product_card_border_css()), to read a
 * corner radius saved as one length (sgs_product_card_radius_attr()) and to
 * forward a border value to the in-card option pickers.
 *
 * Kept out of the block's render.php (over the PHP file-length limit); the
 * render appends this function's result to its one scoped <style> rule.
 * Loaded via require_once, so the function is declared once however many
 * cards the page renders.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_product_card_radius_attr' ) ) {
	/**
	 * A corner radius saved as one length, as the shared assembler reads it.
	 *
	 * The card's trial tag and saving badge read a radius saved before the tier shape as a CSS length where a bare number
	 * is px and a zero (or a value that is not a length) is no radius at all. An object (the per-corner or per-device shape)
	 * passes through for the assembler to read.
	 *
	 * @param mixed $value The radius attribute as saved.
	 * @return string|array<mixed> A CSS length, '' for none, or the object as saved.
	 */
	function sgs_product_card_radius_attr( $value ) {
		if ( is_array( $value ) ) {
			return $value;
		}
		if ( ! is_scalar( $value ) ) {
			return '';
		}
		$length = trim( (string) $value );
		if ( '' === $length || 0.0 === floatval( $length ) ) {
			return '';
		}
		return preg_match( '/^\d+(\.\d+)?$/', $length ) ? $length . 'px' : $length;
	}
}

if ( ! function_exists( 'sgs_product_card_border_css' ) ) {
	/**
	 * One part's border rules from the shared assembler's result: the resting rule, its hover rule, the tablet and mobile
	 * lists and the assembler's own whole rules (gradient ring, per-device hover).
	 *
	 * @param string               $selector The part's scoped selector.
	 * @param array<string, mixed> $border   Result of sgs_border_element_decls().
	 * @param string               $focus    Focus state the hover rule pairs with (see sgs_hover_state_rules()).
	 * @return string CSS, or '' when the part sets no border.
	 */
	function sgs_product_card_border_css( string $selector, array $border, string $focus = ':focus-within' ): string {
		$css = '';
		if ( $border['base'] ) {
			$css .= $selector . '{' . implode( ';', $border['base'] ) . ';}';
		}
		if ( $border['hover'] ) {
			$css .= sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ) . ';', $focus );
		}
		if ( $border['tablet'] ) {
			$css .= sgs_emit_tier_decls( $selector, array( 'tablet' => $border['tablet'] ) );
		}
		if ( $border['mobile'] ) {
			$css .= sgs_emit_tier_decls( $selector, array( 'mobile' => $border['mobile'] ) );
		}
		return $css . implode( '', $border['rules'] );
	}
}

if ( ! function_exists( 'sgs_product_card_forward_border_value' ) ) {
	/**
	 * A border setting the card forwards to its option pickers: a colour or corner object passes whole (the picker's own
	 * border assembler reads and sanitises it), anything else is the sanitised string it always was.
	 *
	 * @param mixed $value The card's attribute as saved, or null when unset.
	 * @return string|array<mixed>
	 */
	function sgs_product_card_forward_border_value( $value ) {
		if ( is_array( $value ) ) {
			return $value;
		}
		return null === $value ? '' : sanitize_text_field( (string) $value );
	}
}

if ( ! function_exists( 'sgs_product_card_parts_css' ) ) {
	/**
	 * Build the card-part rules for one card instance.
	 *
	 * @param string $root_sel   The instance's root selector (".{uid}.wp-block-sgs-product-card").
	 * @param array  $attributes Block attributes.
	 * @return string CSS, or '' when nothing is set.
	 */
	function sgs_product_card_parts_css( string $root_sel, array $attributes ): string {
		$css = '';

		$rrp_colour = (string) ( $attributes['rrpColour'] ?? '' );
		if ( '' !== $rrp_colour ) {
			$css .= $root_sel . ' .sgs-product-card__rrp{color:' . sgs_colour_value( $rrp_colour ) . ';}';
		}

		$swatch_size = min( 40, absint( $attributes['swatchSize'] ?? 0 ) );
		if ( $swatch_size > 0 ) {
			// Read by style.css's `.sgs-product-card__swatch` width and height.
			$css .= $root_sel . '{--sgs-pc-swatch-size:' . $swatch_size . 'px;}';
		}

		// Read by style.css's `.sgs-product-card__swatch:hover` transform.
		$swatch_hover = min( 200, absint( $attributes['swatchHoverGrow'] ?? 0 ) );
		if ( $swatch_hover > 100 ) {
			$css .= $root_sel . '{--sgs-pc-swatch-hover-scale:' . number_format( $swatch_hover / 100, 2 ) . ';}';
		}

		// The colour dots, their count chip and the wishlist heart: a border colour (and its hover) each, through the assembler.
		$swatch_sel = $root_sel . ' .sgs-product-card__swatch';
		$css       .= sgs_product_card_border_css(
			$swatch_sel,
			sgs_border_element_decls(
				$attributes,
				'swatch',
				$swatch_sel,
				array(
					'colour' => array(
						'base'  => 'swatchBorderColour',
						'hover' => 'swatchBorderColourHover',
					),
					'radius' => false,
				)
			)
		);

		$swatch_more_sel = $root_sel . ' .sgs-product-card__swatch-more';
		$css            .= sgs_product_card_border_css(
			$swatch_more_sel,
			sgs_border_element_decls(
				$attributes,
				'swatchMore',
				$swatch_more_sel,
				array(
					'colour' => array(
						'base'  => 'swatchMoreBorderColour',
						'hover' => 'swatchMoreBorderColourHover',
					),
					'radius' => false,
				)
			)
		);

		// Hover shadow: the shared composer, with the stylesheet's own resting shadow left as it is (the card has no
		// resting-shadow attribute, so only the hover pair is mapped). A touch-guarded hover rule plus its focus-within twin.
		$shadow = sgs_shadow_decls(
			$attributes,
			array(
				'base'         => 'cardShadow',
				'hover'        => 'cardShadowHover',
				'hover_colour' => 'cardShadowColourHover',
			),
			'sgs/product-card'
		);
		if ( array() !== $shadow['hover'] ) {
			// sgs-shadow-fallback: hover state only; the resting card shadow is the stylesheet's.
			$css .= sgs_hover_state_rules( $root_sel, implode( ';', $shadow['hover'] ) . ';', ':focus-within' );
		}

		// The photo slot's Background also fills the photo box and the no-photo box, so a contained photo or an empty card shows one ground.
		$media_bg = (string) ( $attributes['imageBackground'] ?? '' );
		if ( '' !== $media_bg ) {
			$css .= $root_sel . ' .product-card__media,' . $root_sel . ' .sgs-product-card__media-wrap{background:' . sgs_colour_value( $media_bg ) . ';}';
			// The no-photo box is the photo area too: the same fill, no rule under it.
			$css .= $root_sel . ' .product-card__no-image{background:' . sgs_colour_value( $media_bg ) . ';border-bottom:0;}';
		}

		// The wishlist heart is a button, so its hover rule pairs with its own keyboard focus.
		$wishlist_sel = $root_sel . ' .sgs-product-card__wishlist';
		$css         .= sgs_product_card_border_css(
			$wishlist_sel,
			sgs_border_element_decls(
				$attributes,
				'wishlist',
				$wishlist_sel,
				array(
					'colour' => array(
						'base'  => 'wishlistBorderColour',
						'hover' => 'wishlistBorderColourHover',
					),
					'radius' => false,
				)
			),
			':focus-visible'
		);

		// The heart's fill and icon colour: rest, hover or keyboard focus, and while the product is saved (aria-pressed).
		$wishlist_fill = sgs_fill_decls(
			$attributes,
			array(
				'base'    => 'wishlistBackgroundColour',
				'hover'   => 'wishlistBackgroundColourHover',
				'current' => 'wishlistBackgroundColourSaved',
			)
		);
		$wishlist_ink  = sgs_text_decls(
			$attributes,
			array(
				'base'    => 'wishlistIconColour',
				'hover'   => 'wishlistIconColourHover',
				'current' => 'wishlistIconColourSaved',
			)
		);
		$css          .= sgs_emit_state_colour_css(
			$wishlist_sel,
			array_merge( $wishlist_fill['normal'], $wishlist_ink['normal'] ),
			array_merge( $wishlist_fill['hover'], $wishlist_ink['hover'] ),
			array(
				'saved' => array(
					'suffix' => '[aria-pressed="true"]',
					'decls'  => array_merge( $wishlist_fill['current'], $wishlist_ink['current'] ),
				),
			)
		);

		// Parts only the stylesheet coloured: the thumbnail strip, the value ladder band, the "+N" count text and the no-reviews line.
		foreach ( array(
			'.product-card__thumbs'       => 'thumbs',
			'.product-card__value-ladder' => 'valueLadder',
		) as $band_part => $band_prefix ) {
			$band_sel = $root_sel . ' ' . $band_part;
			$css     .= sgs_fill_states_css(
				$band_sel,
				$attributes,
				array(
					'base'  => $band_prefix . 'BackgroundColour',
					'hover' => $band_prefix . 'BackgroundColourHover',
				)
			);
			$css     .= sgs_border_states_css(
				$band_sel,
				$attributes,
				array(
					'base'  => $band_prefix . 'BorderColour',
					'hover' => $band_prefix . 'BorderColourHover',
				)
			);
		}
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-product-card__swatch-more',
			$attributes,
			array(
				'base'  => 'swatchMoreColour',
				'hover' => 'swatchMoreColourHover',
			)
		);
		$css .= sgs_text_states_css(
			$root_sel . ' .sgs-product-card__rating-empty-text',
			$attributes,
			array(
				'base'  => 'ratingEmptyColour',
				'hover' => 'ratingEmptyColourHover',
			)
		);

		// Brand overlay padding: the same box helper as the saving badge.
		if ( is_array( $attributes['brandPadding'] ?? null ) && array() !== $attributes['brandPadding'] && function_exists( 'sgs_label_box_css_rule' ) ) {
			$css .= sgs_label_box_css_rule(
				array(
					'padding'    => $attributes['brandPadding'],
					'radius'     => '',
					'background' => '',
					'fullWidth'  => false,
				),
				$root_sel . ' .sgs-product-card__brand'
			);
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_product_card_tag_box_css' ) ) {
	/**
	 * The tag's box look: padding, background (flat, gradient and hover), border width, colour and corners, and text
	 * colour, on the selector given. The box padding, background and display go through the shared
	 * sgs_label_box_css_rule() (the same renderer sgs/label uses, so a trial tag and a full-width sgs/label print the same
	 * box CSS); the border through the shared assembler, whose corners keep the label box's rule for a single length (a
	 * bare number is px and zero is no radius, sgs_product_card_radius_attr()). Unset values print nothing.
	 *
	 * @param array<string, mixed> $attributes The card's attributes (only the tag* keys are read).
	 * @param string               $selector   Fully formed scoped selector of the tag.
	 * @param bool                 $full_width Whether tagFullWidth may set the full-width display.
	 * @return string Scoped CSS, or '' when nothing is set.
	 */
	function sgs_product_card_tag_box_css( array $attributes, string $selector, bool $full_width ): string {
		$css  = sgs_label_box_css_rule(
			array(
				'padding'    => is_array( $attributes['tagPadding'] ?? null ) ? $attributes['tagPadding'] : array(),
				'background' => (string) ( $attributes['tagBackgroundColour'] ?? '' ),
				'fullWidth'  => $full_width && ! empty( $attributes['tagFullWidth'] ),
			),
			$selector
		);
		$css .= sgs_product_card_border_css(
			$selector,
			sgs_border_element_decls(
				array_merge( $attributes, array( 'tagBorderRadius' => sgs_product_card_radius_attr( $attributes['tagBorderRadius'] ?? '' ) ) ),
				'tag',
				$selector,
				array(
					'colour' => array(
						'base'  => 'tagBorderColour',
						'hover' => 'tagBorderColourHover',
					),
				)
			)
		);
		// Shadow: the chosen shape replaces the stylesheet's, and `none` removes it. Resting only: a tag is not a control.
		$shadow = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'tagShadow',
				'colour' => 'tagShadowColour',
			)
		)['normal'];
		if ( $shadow ) {
			$css .= $selector . '{' . implode( ';', $shadow ) . ';}';
		}
		// Text colour: the box helper prints the background, not the colour. A set, valid gradient wins over the flat colour.
		$text = sgs_resolve_text_colour_or_gradient(
			(string) ( $attributes['tagTextColour'] ?? '' ),
			(string) ( $attributes['tagTextColourGradient'] ?? '' )
		);
		if ( '' !== $text ) {
			$decl = sgs_text_colour_decl( $text );
			if ( '' !== $decl ) {
				$css .= $selector . '{' . $decl . ';}';
			}
			$css .= sgs_text_colour_gradient_fallback_rule( $selector, $text );
		}
		$gradient = (string) ( $attributes['tagBackgroundColourGradient'] ?? '' );
		if ( '' !== $gradient ) {
			$css .= sgs_text_colour_gradient_fallback_rule( $selector, $gradient );
		}
		// Hover and keyboard focus background (flat and gradient).
		$hover_flat     = sgs_colour_value( (string) ( $attributes['tagBackgroundColourHover'] ?? '' ) );
		$hover_gradient = (string) ( $attributes['tagBackgroundColourHoverGradient'] ?? '' );
		if ( '' !== $hover_flat || '' !== $hover_gradient ) {
			$decls = array();
			if ( '' !== $hover_flat ) {
				$decls[] = "background-color:{$hover_flat}";
			}
			if ( '' !== $hover_gradient ) {
				$decls[] = "background-image:{$hover_gradient}";
			}
			$css .= sgs_hover_state_rules( $selector, implode( ';', $decls ) . ';' );
			if ( '' !== $hover_gradient ) {
				$css .= sgs_text_colour_gradient_fallback_rule( $selector . ':hover', $hover_gradient );
				$css .= sgs_text_colour_gradient_fallback_rule( $selector . ':focus-visible', $hover_gradient );
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_product_card_saved_tag_attrs' ) ) {
	/**
	 * The tag settings the card's saved block holds, without the block.json defaults. A live card's tags (the featured
	 * badge over the photo and the in-body badge) keep the stylesheet's tinted look until a setting is saved: the
	 * defaults tagBackgroundColour 'accent' and tagTextColour 'text' belong to the typed trial tag.
	 *
	 * @param array<string, mixed> $attributes The card's attributes.
	 * @param object|null          $block      The rendering block (WP_Block), whose parsed_block holds the saved attributes.
	 * @return array<string, mixed> The saved tag* attributes.
	 */
	function sgs_product_card_saved_tag_attrs( array $attributes, $block ): array {
		$saved = ( is_object( $block ) && isset( $block->parsed_block['attrs'] ) && is_array( $block->parsed_block['attrs'] ) )
			? $block->parsed_block['attrs']
			: array();
		$out   = array();
		foreach ( $attributes as $key => $value ) {
			if ( 0 === strpos( (string) $key, 'tag' ) && array_key_exists( $key, $saved ) ) {
				$out[ $key ] = $value;
			}
		}
		return $out;
	}
}
