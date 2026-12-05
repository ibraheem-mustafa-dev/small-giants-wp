<?php
/**
 * Grid-item defaults (Spec 32 FR-32-12) for SGS_Container_Wrapper.
 *
 * A grid container (`layout: grid`) carries default values for its cells:
 * padding, ground, border and corner radius, shadow and text colour. Padding,
 * ground, shadow and text colour travel as `--sgs-gi-*` custom-property VALUES
 * on the grid element; the one zero-specificity consumer in
 * `src/blocks/container/style.css` paints them on every direct cell, whatever
 * block the cell is, at both depths (cells directly under the container and
 * cells under its `.sgs-container__inner` band). The border (width, style,
 * colour, gradient ring, hover colour and corner radius, `gridItem*` through
 * `SgsBorderControl`) is assembled by `sgs_border_element_decls()`: its resting
 * declarations print on a zero-specificity rule over the same two cell depths
 * (a default a cell's own styling beats), its ring and hover rules at (0,1,0).
 * The other states a custom property cannot express (background/text-colour
 * gradients and hover) are scoped rules emitted here against the same two cell
 * depths, at specificity (0,1,0) so they beat the zero-specificity consumer
 * whatever the stylesheet order, while a cell's own scoped rule (printed later
 * in the document, inside the grid) still wins a tie.
 *
 * A cell is any direct child that is neither the band wrapper nor a decorative
 * layer the wrapper itself renders (background image/video/SVG/overlay/shape
 * divider, all `aria-hidden="true"`, and the Lottie background) nor a <style> or
 * <script> element. The chained `:not()` form (never a selector list) keeps
 * every selector comma-free, so the comma-splitting hover helpers stay correct.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_grid_item_cell_filter' ) ) {
	/**
	 * The `:not()` chain that turns "any direct child" into "a grid cell".
	 *
	 * @param bool $under_inner True for children of the band wrapper (which
	 *                          contains no further band wrapper to exclude).
	 * @return string Compound selector, e.g. `:not(.sgs-container__inner):not(...)`.
	 */
	function sgs_grid_item_cell_filter( bool $under_inner = false ): string {
		return ( $under_inner ? '' : ':not(.sgs-container__inner)' )
			. ':not([aria-hidden="true"]):not(.sgs-container__lottie-bg):not(style):not(script)';
	}
}

if ( ! function_exists( 'sgs_grid_item_cell_selectors' ) ) {
	/**
	 * The two scoped cell selectors of one grid container instance, each at
	 * specificity (0,1,0): `.{uid} > :where(cell)` and
	 * `.{uid} > :where(.sgs-container__inner) > :where(cell)`.
	 *
	 * @param string $uid The grid container's scope class.
	 * @return string[] Two selectors, or none without a uid.
	 */
	function sgs_grid_item_cell_selectors( string $uid ): array {
		if ( '' === $uid ) {
			return array();
		}
		return array(
			'.' . $uid . ' > :where(' . sgs_grid_item_cell_filter() . ')',
			'.' . $uid . ' > :where(.sgs-container__inner) > :where(' . sgs_grid_item_cell_filter( true ) . ')',
		);
	}
}

if ( ! function_exists( 'sgs_grid_item_settings' ) ) {
	/**
	 * Read the flat (scalar) grid-item attributes. A value of the wrong shape
	 * (an array where a string belongs) reads as unset, so a malformed stored
	 * value can never reach a string-typed helper.
	 *
	 * Padding is a tier-of-box object and emits through the wrapper's responsive
	 * tier path; the border and its corner radius are assembled by
	 * sgs_grid_item_border_css(). Neither is read here.
	 *
	 * @param array $attributes Block attributes.
	 * @return array<string,string> Normalised settings keyed by attribute name.
	 */
	function sgs_grid_item_settings( array $attributes ): array {
		$keys = array(
			'gridItemBackground',
			'gridItemBackgroundHover',
			'gridItemBackgroundGradient',
			'gridItemBackgroundHoverGradient',
			'gridItemShadow',
			'gridItemShadowColour',
			'gridItemTextColour',
			'gridItemTextColourHover',
			'gridItemTextColourGradient',
			'gridItemTextColourHoverGradient',
		);
		$out  = array();
		foreach ( $keys as $key ) {
			$value       = $attributes[ $key ] ?? '';
			$out[ $key ] = is_array( $value ) || is_object( $value ) ? '' : (string) $value;
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_grid_item_vars' ) ) {
	/**
	 * The resting `--sgs-gi-*` declarations from the flat settings (ground,
	 * shadow, text colour). The background gradient, when valid, is the
	 * ground value itself: the consumer's `background` shorthand takes either.
	 *
	 * @param array<string,string> $s Settings from sgs_grid_item_settings().
	 * @return string[] Declarations without trailing semicolons.
	 */
	function sgs_grid_item_vars( array $s ): array {
		$gi     = array();
		$ground = sgs_css_gradient_value( $s['gridItemBackgroundGradient'] );
		if ( '' === $ground && '' !== $s['gridItemBackground'] ) {
			$ground = sgs_colour_value( $s['gridItemBackground'] );
		}
		if ( '' !== $ground ) {
			$gi[] = '--sgs-gi-bg:' . esc_attr( $ground );
		}
		if ( '' !== $s['gridItemShadow'] ) {
			$shadow = sgs_shadow_value_composed( $s['gridItemShadow'], $s['gridItemShadowColour'] );
			if ( '' !== $shadow ) {
				$gi[] = '--sgs-gi-shadow:' . $shadow;
			}
		}
		if ( '' !== $s['gridItemTextColour'] ) {
			$gi[] = '--sgs-gi-color:' . esc_attr( sgs_colour_value( $s['gridItemTextColour'] ) );
		}
		return $gi;
	}
}

if ( ! function_exists( 'sgs_grid_item_value_is_set' ) ) {
	/**
	 * Does a stored border setting hold any value? A string, or a box or tier object with a non-empty string or number
	 * anywhere inside it.
	 *
	 * @param mixed $value Stored attribute value.
	 * @return bool
	 */
	function sgs_grid_item_value_is_set( $value ): bool {
		if ( is_array( $value ) ) {
			foreach ( $value as $inner ) {
				if ( sgs_grid_item_value_is_set( $inner ) ) {
					return true;
				}
			}
			return false;
		}
		return is_scalar( $value ) && '' !== trim( (string) $value );
	}
}

if ( ! function_exists( 'sgs_grid_item_border_is_set' ) ) {
	/**
	 * Does the grid-item border group hold any value? Every attribute of the group (`gridItemBorderWidth`, `...Style`,
	 * `...Colour`, `...ColourHover`, `...Gradient`, `...GradientHover`, `...Radius`) starts with the prefix; the paint itself
	 * reads them only through sgs_border_element_decls().
	 *
	 * @param array $attributes Block attributes.
	 * @return bool
	 */
	function sgs_grid_item_border_is_set( array $attributes ): bool {
		foreach ( $attributes as $key => $value ) {
			if ( is_string( $key ) && str_starts_with( $key, 'gridItemBorder' ) && sgs_grid_item_value_is_set( $value ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_grid_item_needs_scoped_css' ) ) {
	/**
	 * Does any grid-item state need a scoped rule (and so a uid)?
	 *
	 * @param array<string,string> $s          Settings from sgs_grid_item_settings().
	 * @param array                $attributes Block attributes, read for the border group.
	 * @return bool
	 */
	function sgs_grid_item_needs_scoped_css( array $s, array $attributes = array() ): bool {
		foreach ( array( 'gridItemBackgroundHover', 'gridItemBackgroundHoverGradient', 'gridItemTextColourHover', 'gridItemTextColourGradient', 'gridItemTextColourHoverGradient', 'gridItemShadow' ) as $key ) {
			if ( '' !== $s[ $key ] ) {
				return true;
			}
		}
		return sgs_grid_item_border_is_set( $attributes );
	}
}

if ( ! function_exists( 'sgs_grid_item_border_css' ) ) {
	/**
	 * The grid-item border and corner radius at both cell depths, assembled by sgs_border_element_decls().
	 *
	 * The resting declarations (width, style, colour, radius, at each device) print on a ZERO-specificity rule, so the
	 * border stays a default a cell's own styling beats, as the `--sgs-gi-border` consumer was. The gradient ring, the
	 * `none` override and the hover colour print at (0,1,0) like the other grid-item states.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $uid        The grid container's scope class.
	 * @return string CSS, '' when nothing is set.
	 */
	function sgs_grid_item_border_css( array $attributes, string $uid ): string {
		if ( ! sgs_grid_item_border_is_set( $attributes ) ) {
			return '';
		}
		$css = '';
		foreach ( sgs_grid_item_cell_selectors( $uid ) as $cell ) {
			$border = sgs_border_element_decls(
				$attributes,
				'gridItem',
				$cell,
				array(
					'colour'     => array(
						'base'           => 'gridItemBorderColour',
						'hover'          => 'gridItemBorderColourHover',
						'gradient'       => 'gridItemBorderGradient',
						'hover_gradient' => 'gridItemBorderGradientHover',
					),
					'ring_width' => '2px',
				)
			);
			$css .= sgs_emit_tier_decls(
				':where(' . $cell . ')',
				array(
					'desktop' => $border['base'],
					'tablet'  => $border['tablet'],
					'mobile'  => $border['mobile'],
				)
			);
			$css .= implode( '', $border['rules'] );
			if ( $border['hover'] ) {
				$css .= sgs_hover_state_rules( $cell, implode( ';', $border['hover'] ), ':focus-within' );
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_grid_item_state_css' ) ) {
	/**
	 * The scoped grid-item state rules at both cell depths: the border (sgs_grid_item_border_css()), background hover,
	 * text-colour gradient and hover, and the shadow's
	 * automatic lift on hover (sgs_shadow_hover_rules(): on unless the block's
	 * `shadowLiftOnHover` switch is off or a hover shadow preset replaces it).
	 *
	 * @param array<string,string> $s          Settings from sgs_grid_item_settings().
	 * @param string               $uid        The grid container's scope class.
	 * @param array                $attributes Block attributes, read for the lift switch.
	 * @param string               $block_name Registered block name, read for `supports.sgs.shadowLift`.
	 * @return string CSS, '' when nothing is set.
	 */
	function sgs_grid_item_state_css( array $s, string $uid, array $attributes = array(), string $block_name = '' ): string {
		$css = sgs_grid_item_border_css( $attributes, $uid );
		foreach ( sgs_grid_item_cell_selectors( $uid ) as $cell ) {
			if ( '' !== $s['gridItemShadow'] ) {
				$css .= sgs_shadow_hover_rules( $cell, $s['gridItemShadow'], $s['gridItemShadowColour'], $attributes, $block_name );
			}

			$bg_hover = sgs_background_paint_decl( $s['gridItemBackgroundHover'], $s['gridItemBackgroundHoverGradient'] );
			if ( '' !== $bg_hover ) {
				$css .= sgs_hover_state_rules( $cell, $bg_hover . ';', ':focus-within' );
			}

			$text_resting = sgs_resolve_text_colour_or_gradient( $s['gridItemTextColour'], $s['gridItemTextColourGradient'] );
			if ( '' !== $s['gridItemTextColourGradient'] && '' !== $text_resting ) {
				$decl = sgs_text_colour_decl( $text_resting );
				if ( '' !== $decl ) {
					$css .= $cell . '{' . $decl . ';}';
					$css .= sgs_text_colour_gradient_fallback_rule( $cell, $text_resting );
				}
			}

			$text_hover = sgs_resolve_text_colour_or_gradient( $s['gridItemTextColourHover'], $s['gridItemTextColourHoverGradient'] );
			if ( '' !== $text_hover ) {
				$decl = sgs_text_colour_decl( $text_hover );
				if ( '' !== $decl ) {
					$css .= sgs_hover_state_rules( $cell, $decl . ';', ':focus-within' );
					$css .= sgs_hover_media_wrap( sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $cell . ':hover', $text_hover ) );
				}
			}
		}
		return $css;
	}
}
