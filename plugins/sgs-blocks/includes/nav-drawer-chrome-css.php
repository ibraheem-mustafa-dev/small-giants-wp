<?php
/**
 * Scoped CSS for the nav drawer chrome row (Spec 36 FR-36-6): the row's
 * height, padding, gap and fill; the logo's size and per-device visibility;
 * the free slot's type, colour and (for a button) the shared built-in button
 * look; and the × box's border and glyph size. Every rule is keyed to the
 * drawer's own `.{uid}` selector and returned as a string for the drawer's
 * scoped `<style>` (Spec 32: never an inline declaration). The static layout
 * (flex row, the × at the end, the 44px hit area) lives in
 * `nav-drawer/style.css`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/helpers-tiered-border.php';
require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-typography.php';
require_once __DIR__ . '/helpers-colour-variants.php';
require_once __DIR__ . '/helpers-button-style.php';
require_once __DIR__ . '/helpers-box.php';
require_once __DIR__ . '/class-sgs-breakpoints.php';

if ( ! function_exists( 'sgs_nav_drawer_chrome_display' ) ) {
	/**
	 * One tier's visibility flag as a `display` value (the emitter's
	 * transform): false hides, true shows, anything else is "not set".
	 *
	 * @param mixed $raw Raw tier value.
	 * @return string|null
	 */
	function sgs_nav_drawer_chrome_display( $raw ) {
		if ( false === $raw || 'false' === $raw || 0 === $raw ) {
			return 'none';
		}
		if ( true === $raw || 'true' === $raw || 1 === $raw ) {
			return 'flex';
		}
		return null;
	}
}

if ( ! function_exists( 'sgs_nav_drawer_chrome_close_margin_beside_rating' ) ) {
	/**
	 * The close button's start margin on a tier where an end-placed rating is
	 * shown or hidden: beside a shown rating it needs none (the rating's own
	 * auto margin pushes both to the end); with the rating hidden it takes the
	 * auto margin back so it still sits at the row's end.
	 *
	 * @param mixed $raw Raw tier value of chromeRatingShow.
	 * @return string|null
	 */
	function sgs_nav_drawer_chrome_close_margin_beside_rating( $raw ) {
		$display = sgs_nav_drawer_chrome_display( $raw );
		if ( null === $display ) {
			return null;
		}
		return 'none' === $display ? 'auto' : '0';
	}
}

if ( ! function_exists( 'sgs_nav_drawer_chrome_auto_height' ) ) {
	/**
	 * The logo image's height wherever a width is set (the emitter's
	 * transform): `auto`, so the image keeps its own ratio.
	 *
	 * @param mixed $raw Raw tier width.
	 * @return string|null
	 */
	function sgs_nav_drawer_chrome_auto_height( $raw ) {
		return ( null === $raw || '' === $raw || 'inherit' === $raw ) ? null : 'auto';
	}
}

if ( ! function_exists( 'sgs_nav_drawer_chrome_no_max_height' ) ) {
	/**
	 * The logo image's height cap wherever a width is set (the emitter's
	 * transform): `none`, so the stylesheet's default cap does not hold the
	 * set width back.
	 *
	 * @param mixed $raw Raw tier width.
	 * @return string|null
	 */
	function sgs_nav_drawer_chrome_no_max_height( $raw ) {
		return null === sgs_nav_drawer_chrome_auto_height( $raw ) ? null : 'none';
	}
}

if ( ! function_exists( 'sgs_nav_drawer_chrome_show_tiers' ) ) {
	/**
	 * The resolved show flag per tier: the operator's per-device switch AND,
	 * for the logo, whether that tier has an image at all. Returns an empty
	 * array when every tier shows (nothing to emit).
	 *
	 * @param mixed      $raw  The `…Show` tier object.
	 * @param array|null $urls Logo URLs per tier, or null for the slot.
	 * @return array<string,bool>
	 */
	function sgs_nav_drawer_chrome_show_tiers( $raw, ?array $urls ): array {
		$raw  = is_array( $raw ) ? $raw : array();
		$out  = array();
		$hide = false;
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$show         = false !== sgs_resolve_tier( $raw, $tier, true )['value'];
			$show         = $show && ( null === $urls || '' !== $urls[ $tier ] );
			$out[ $tier ] = $show;
			$hide         = $hide || ! $show;
		}
		return $hide ? $out : array();
	}
}

if ( ! function_exists( 'sgs_nav_drawer_chrome_css' ) ) {
	/**
	 * Build the chrome row's scoped CSS.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   The drawer's scoped root selector.
	 * @param array  $urls       Logo URLs per tier (sgs_nav_drawer_chrome_logo_urls()).
	 * @param bool   $has_logo   Whether a logo rendered.
	 * @param bool   $has_slot   Whether the free slot rendered.
	 * @param bool   $has_rating Whether the Google rating rendered.
	 * @return string CSS text (no `<style>` wrapper).
	 */
	function sgs_nav_drawer_chrome_css( array $attributes, string $root_sel, array $urls, bool $has_logo, bool $has_slot, bool $has_rating = false ): string {
		$row_sel   = $root_sel . ' .sgs-nav-drawer__chrome';
		$close_sel = $root_sel . ' .sgs-nav-drawer__close';

		// The row: height (the band the old 64px body padding reserved), gap, padding.
		$css  = sgs_emit_responsive_css(
			$row_sel,
			array(
				array(
					'value'        => $attributes['chromeRowHeight'] ?? array(),
					'css'          => 'min-height',
					'unit_default' => 'px',
				),
				array(
					'value'        => $attributes['chromeRowGap'] ?? array(),
					'css'          => 'gap',
					'unit_default' => 'px',
				),
				array(
					'value'        => $attributes['chromeRowPadding'] ?? array(),
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_fill_states_css(
			$row_sel,
			$attributes,
			array(
				'base'     => 'chromeRowBg',
				'gradient' => 'chromeRowBgGradient',
			)
		);

		// The row's bottom border (chromeRowBorder), per device.
		$css .= sgs_emit_responsive_css( $row_sel, sgs_tiered_border_specs( $attributes['chromeRowBorder'] ?? array(), 'border-bottom' ) );

		// The × box border (closeBorderWidth / closeBorderStyle / closeBorderColour, its hover colour and gradient): the
		// shared assembler, so a width, style or colour per side or per device paints like every other SGS border. It
		// prints no style without a width (G5).
		$close_border = sgs_border_element_decls(
			$attributes,
			'close',
			$close_sel,
			array(
				'colour' => array(
					'base'  => 'closeBorderColour',
					'hover' => 'closeBorderColourHover',
				),
				'radius' => 'closeRadius',
			)
		);
		if ( $close_border['base'] ) {
			$css .= $close_sel . '{' . implode( ';', $close_border['base'] ) . ';}';
		}
		$css .= implode( '', $close_border['rules'] );
		if ( $close_border['hover'] ) {
			$css .= sgs_hover_state_rules( $close_sel, implode( ';', $close_border['hover'] ) );
		}
		if ( $close_border['tablet'] ) {
			$css .= sgs_emit_tier_decls( $close_sel, array( 'tablet' => $close_border['tablet'] ) );
		}
		if ( $close_border['mobile'] ) {
			$css .= sgs_emit_tier_decls( $close_sel, array( 'mobile' => $close_border['mobile'] ) );
		}

		// The × box padding (closePadding), per device. The scoped selector
		// out-ranks style.css's `--close-text-swap`/`--close-icon-and-text`
		// `padding:0 12px` (0,2,0) with the drawer root's second class.
		$css .= sgs_emit_responsive_css(
			$close_sel,
			array(
				array(
					'value'        => $attributes['closePadding'] ?? array(),
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);

		// The × hover fade (closeHoverOpacity). style.css reads the custom
		// property with the 0.75 default, so only a differing value is emitted.
		$hover_opacity = isset( $attributes['closeHoverOpacity'] ) && is_numeric( $attributes['closeHoverOpacity'] )
			? min( 1.0, max( 0.0, (float) $attributes['closeHoverOpacity'] ) )
			: 0.75;
		if ( abs( $hover_opacity - 0.75 ) > 0.001 ) {
			$css .= $close_sel . '{--sgs-nd-close-hover-opacity:' . round( $hover_opacity, 2 ) . ';}';
		}

		// The × glyph's size (closeIconSize, per device) and line thickness (closeIconStrokeWidth, one length for every device):
		// the close-button set every block shares (includes/helpers-close-icon.php).
		$css .= sgs_close_icon_size_css( $root_sel . ' .sgs-nav-drawer__close svg', $attributes['closeIconSize'] ?? array() );
		$css .= sgs_close_icon_stroke_css( $root_sel . ' .sgs-nav-drawer__close svg', $attributes['closeIconStrokeWidth'] ?? '' );

		if ( $has_logo ) {
			$logo_sel = $row_sel . ' .sgs-nav-drawer__chrome-logo';
			$css     .= sgs_emit_responsive_css(
				$logo_sel . ' :is(img, svg)',
				array(
					array(
						'value'        => $attributes['chromeLogoWidth'] ?? array(),
						'css'          => 'width',
						'unit_default' => 'px',
					),
					array(
						'value'     => $attributes['chromeLogoWidth'] ?? array(),
						'css'       => 'height',
						'transform' => 'sgs_nav_drawer_chrome_auto_height',
					),
					array(
						'value'     => $attributes['chromeLogoWidth'] ?? array(),
						'css'       => 'max-height',
						'transform' => 'sgs_nav_drawer_chrome_no_max_height',
					),
				)
			);
			$show     = sgs_nav_drawer_chrome_show_tiers( $attributes['chromeLogoShow'] ?? array(), $urls );
			if ( $show ) {
				$css .= sgs_emit_responsive_css(
					$logo_sel,
					array(
						array(
							'value'     => $show,
							'css'       => 'display',
							'transform' => 'sgs_nav_drawer_chrome_display',
						),
					)
				);
			}
		}

		if ( $has_slot ) {
			$slot_sel = $row_sel . ' .sgs-nav-drawer__chrome-slot';
			$css     .= sgs_typography_css_rule( $attributes, 'chromeSlot', $slot_sel );
			if ( 'button' === ( $attributes['chromeSlotType'] ?? '' ) ) {
				$css .= sgs_button_element_style_css( $attributes, 'chromeButton', $slot_sel, true );
			} else {
				$text = sgs_resolve_text_colour_or_gradient(
					(string) ( $attributes['chromeSlotColour'] ?? '' ),
					(string) ( $attributes['chromeSlotColourGradient'] ?? '' )
				);
				if ( '' !== $text ) {
					$css .= $slot_sel . '{' . sgs_text_colour_decl( $text ) . '}';
					$css .= sgs_text_colour_gradient_fallback_rule( $slot_sel, $text );
				}
			}
			$show = sgs_nav_drawer_chrome_show_tiers( $attributes['chromeSlotShow'] ?? array(), null );
			if ( $show ) {
				$css .= sgs_emit_responsive_css(
					$slot_sel,
					array(
						array(
							'value'     => $show,
							'css'       => 'display',
							'transform' => 'sgs_nav_drawer_chrome_display',
						),
					)
				);
			}
		}

		if ( $has_rating ) {
			$show = sgs_nav_drawer_chrome_show_tiers( $attributes['chromeRatingShow'] ?? array(), null );
			if ( $show ) {
				$css .= sgs_emit_responsive_css(
					$row_sel . ' .sgs-nav-drawer__chrome-rating',
					array(
						array(
							'value'     => $show,
							'css'       => 'display',
							'transform' => 'sgs_nav_drawer_chrome_display',
						),
					)
				);
				$slot_at_end = $has_slot && 'end' === ( $attributes['chromeSlotPlacement'] ?? 'after-logo' );
				if ( 'center' !== ( $attributes['chromeRatingPlacement'] ?? 'end' ) && ! $slot_at_end ) {
					// style.css zeroes the ×'s auto margin beside an end rating; a tier that hides the rating gives it back
					// (an end slot already carries that auto margin, so then the × keeps none).
					$css .= sgs_emit_responsive_css(
						$row_sel . ' > .sgs-nav-drawer__close',
						array(
							array(
								'value'     => $show,
								'css'       => 'margin-inline-start',
								'transform' => 'sgs_nav_drawer_chrome_close_margin_beside_rating',
							),
						)
					);
				}
			}
		}

		return $css;
	}
}
