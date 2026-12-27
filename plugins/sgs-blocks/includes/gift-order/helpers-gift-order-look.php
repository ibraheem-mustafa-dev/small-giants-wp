<?php
/**
 * Look settings for sgs/gift-order: the panel (with its outside spacing), the choice tiles, the tick box row and the name and note fields (Spec 27, FR-30-21).
 *
 * The block prints one placeholder that WooCommerce replaces with its React component, so the look is a single scoped
 * `<style>` printed beside it. One page can hold several (the page's own and one in each basket drawer), so every
 * selector starts at the instance's own class (`sgs_gift_order_scope_class`) and a box never styles another. Fill, border, corner radius and shadow go through the shared emitters
 * (`sgs_border_element_decls`, `sgs_background_paint_decl`, `sgs_shadow_box_decls`) and the fields through the form's
 * own writer (`SGS\Blocks\Forms\field_own_style_css`). Every attribute is unset by default, so a block that sets none
 * prints nothing.
 *
 * @package SGS\Blocks\Gift_Order
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/render-helpers.php';
require_once dirname( __DIR__ ) . '/helpers-responsive.php';
require_once dirname( __DIR__ ) . '/forms/field-own-style.php';

if ( ! function_exists( 'sgs_gift_order_element_css' ) ) {
	/**
	 * Fill, border, corner radius and shadow rules for one element of the gift component.
	 *
	 * @param string   $selector Selector of the element.
	 * @param string   $fill     The fill declaration (`sgs_background_paint_decl()`), or ''.
	 * @param array    $border   Result of `sgs_border_element_decls()` for the element.
	 * @param string[] $shadow   Declarations from `sgs_shadow_box_decls()`.
	 * @return string CSS text (may be '').
	 */
	function sgs_gift_order_element_css( string $selector, string $fill, array $border, array $shadow ): string {
		return sgs_emit_tier_decls(
			$selector,
			array(
				'desktop' => array_merge( '' !== $fill ? array( $fill ) : array(), $border['base'], $shadow ),
				'tablet'  => $border['tablet'],
				'mobile'  => $border['mobile'],
			)
		) . implode( '', $border['rules'] )
			. ( $border['hover'] ? sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-within' ) : '' );
	}
}

if ( ! function_exists( 'sgs_gift_order_tiered_keys' ) ) {
	/**
	 * Typography attributes of the gift component that are stored as `{desktop,tablet,mobile}` objects (the
	 * emitter reads a key as per-device only when it is listed here).
	 *
	 * @return string[]
	 */
	function sgs_gift_order_tiered_keys(): array {
		return array( 'giftLabelFontSize', 'giftLabelLineHeight', 'giftNoteFontSize', 'giftNoteLineHeight', 'giftHelpFontSize', 'giftCountFontSize', 'giftCountTextAlign', 'giftTileLabelFontSize', 'giftTileLabelLineHeight', 'giftTileTextFontSize', 'giftTileTextLineHeight', 'giftOnlyFontSize', 'giftOnlyLineHeight', 'giftOnlyLetterSpacing' );
	}
}

if ( ! function_exists( 'sgs_gift_order_margin_css' ) ) {
	/**
	 * The block's outside margin: one custom property per set side at each tier, and one `!important` consumption per side
	 * set at any tier in the desktop rule.
	 *
	 * The stylesheet reads each side through `var( --sgs-gift-margin-<side>, <default> )` at specificity (0,1,0), the same
	 * as core's flow block gap `:root :where(.is-layout-flow) > *`, which loads later and so cancels it inside a product
	 * tab. A margin the author sets must win, so the desktop rule also prints `margin-<side>: var( --sgs-gift-margin-<side> )
	 * !important` (the framework's rule for a block's own set margin, as `SGS_Container_Wrapper` prints it). The tier media
	 * rules change only the variable, so the one important declaration follows them. A side set only at tablet or mobile
	 * has no desktop variable, so its consumption carries the stylesheet's default for that side. A block with no margin
	 * prints nothing and renders as the stylesheet and the theme decide.
	 *
	 * @param mixed  $margin The `margin` attribute: a `{desktop,tablet,mobile}` object of boxes.
	 * @param string $root   The block root selector.
	 * @return string CSS text; '' when no side is set.
	 */
	function sgs_gift_order_margin_css( $margin, string $root ): string {
		$css = sgs_emit_responsive_css(
			$root,
			array(
				array(
					'value'        => $margin,
					'css'          => '--sgs-gift-margin',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
		if ( '' === $css ) {
			return '';
		}

		// The stylesheet's value for each side, which a side set only at a narrower tier keeps on desktop.
		$defaults = array(
			'top'    => '0',
			'right'  => '0',
			'bottom' => '1.5em',
			'left'   => '0',
		);
		$set      = array();
		foreach ( array_keys( $defaults ) as $side ) {
			if ( false !== strpos( $css, '--sgs-gift-margin-' . $side . ':' ) ) {
				$set[] = $side;
			}
		}
		if ( ! $set ) {
			return $css;
		}

		// The desktop rule is the first rule when it carries any variable; otherwise it is added in front of the tier rules.
		$base_open = $root . '{';
		$has_base  = 0 === strpos( $css, $base_open );
		$base_end  = $has_base ? (int) strpos( $css, '}' ) : 0;
		$base      = $has_base ? substr( $css, strlen( $base_open ), $base_end - strlen( $base_open ) ) : '';
		$consume   = '';
		foreach ( $set as $side ) {
			$var      = '--sgs-gift-margin-' . $side;
			$fallback = false !== strpos( $base, $var . ':' ) ? '' : ', ' . $defaults[ $side ];
			$consume .= 'margin-' . $side . ':var(' . $var . $fallback . ') !important;';
		}

		return $has_base
			? $base_open . $base . $consume . substr( $css, $base_end )
			: $base_open . $consume . '}' . $css;
	}
}

if ( ! function_exists( 'sgs_gift_order_scope_class' ) ) {
	/**
	 * The class that ties a gift box to its own look rules: the same settings give the same class. The block editor draws
	 * the box itself and asks here only for the rules, so it names the class it put on its own box in `className`.
	 *
	 * @param array $attributes Block attributes.
	 * @return string The class name.
	 */
	function sgs_gift_order_scope_class( array $attributes ): string {
		if ( preg_match( '/(?:^|\s)(sgs-gift-order-[0-9a-f]{8})(?=\s|$)/', (string) ( $attributes['className'] ?? '' ), $named ) ) {
			return $named[1];
		}
		return 'sgs-gift-order-' . substr( md5( (string) wp_json_encode( $attributes ) ), 0, 8 );
	}
}

if ( ! function_exists( 'sgs_gift_order_look_css' ) ) {
	/**
	 * The look rules for the gift component, on the box that carries `sgs_gift_order_scope_class( $attributes )`.
	 *
	 * @param array $attributes Block attributes.
	 * @return string CSS text without a `<style>` wrapper; '' when nothing is set.
	 */
	function sgs_gift_order_look_css( array $attributes ): string {
		$uid   = sgs_gift_order_scope_class( $attributes );
		$root  = ".{$uid}.sgs-gift-order";
		$tile  = $root . ' .sgs-gift-order__tile';
		$field = $root . ' .sgs-gift-order__input,' . $root . ' .sgs-gift-order__textarea';

		$css  = sgs_gift_order_element_css(
			$root,
			sgs_background_paint_decl( (string) ( $attributes['giftPanelBackground'] ?? '' ), '' ),
			sgs_border_element_decls(
				$attributes,
				'giftPanel',
				$root,
				array(
					'colour' => array(
						'base'  => 'giftPanelBorderColour',
						'hover' => 'giftPanelBorderColourHover',
					),
				)
			),
			sgs_shadow_box_decls( (string) ( $attributes['giftPanelShadow'] ?? '' ), (string) ( $attributes['giftPanelShadowColour'] ?? '' ) )
		);
		$css .= sgs_emit_responsive_css(
			$root,
			array(
				array(
					'value'        => $attributes['giftPanelPadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_gift_order_margin_css( $attributes['margin'] ?? null, $root );
		$css .= sgs_gift_order_element_css(
			$tile,
			sgs_background_paint_decl( (string) ( $attributes['giftTileBackground'] ?? '' ), '' ),
			sgs_border_element_decls(
				$attributes,
				'giftTile',
				$tile,
				array(
					'colour' => array(
						'base'  => 'giftTileBorderColour',
						'hover' => 'giftTileBorderColourHover',
					),
				)
			),
			array()
		);

		$tile_hover = sgs_colour_value( (string) ( $attributes['giftTileBackgroundHover'] ?? '' ) );
		if ( '' !== $tile_hover ) {
			$css .= sgs_hover_state_rules( $tile, 'background-color:' . $tile_hover, ':focus-within' );
		}

		$css .= sgs_emit_responsive_css(
			$root,
			array(
				array(
					'value'        => $attributes['giftTileMinHeight'] ?? null,
					'css'          => '--sgs-gift-tile-min-height',
					'unit_default' => 'px',
				),
			)
		);

		$css .= sgs_emit_responsive_css(
			$tile,
			array(
				array(
					'value'        => $attributes['giftTilePadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);

		$selected = array();
		$fill     = sgs_background_paint_decl( (string) ( $attributes['giftTileSelectedBackground'] ?? '' ), '' );
		if ( '' !== $fill ) {
			$selected[] = $fill;
		}
		$edge = sgs_colour_value( (string) ( $attributes['giftTileSelectedBorderColour'] ?? '' ) );
		if ( '' !== $edge ) {
			$selected[] = 'border-color:' . $edge;
		}
		$selected = array_merge( $selected, sgs_shadow_box_decls( (string) ( $attributes['giftTileSelectedShadow'] ?? '' ), (string) ( $attributes['giftTileSelectedShadowColour'] ?? '' ) ) );
		if ( array() !== $selected ) {
			$css .= $tile . '.sgs-gift-order__tile--selected{' . implode( ';', $selected ) . ';}';
		}
		// The stylesheet rings the chosen tile with a second outline; an edge or a shadow of its own marks it instead. The outline goes
		// transparent, not away: forced colours still draw it, and a tile in keyboard focus keeps its ring.
		if ( '' !== $edge || '' !== (string) ( $attributes['giftTileSelectedShadow'] ?? '' ) ) {
			$css .= $tile . '.sgs-gift-order__tile--selected:not(:has(:focus-visible)){outline-color:transparent;}';
		}

		$input_sel = $root . ' .sgs-gift-order__input';
		$note_sel  = $root . ' .sgs-gift-order__textarea';
		$css .= sgs_emit_responsive_css(
			$input_sel,
			array(
				array(
					'value'        => $attributes['giftInputMinHeight'] ?? null,
					'css'          => 'min-height',
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_emit_responsive_css(
			$note_sel,
			array(
				array(
					'value'        => $attributes['giftNoteMinHeight'] ?? null,
					'css'          => 'min-height',
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_emit_responsive_css(
			$field,
			array(
				array(
					'value'        => $attributes['giftFieldPadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_emit_responsive_css(
			$root . ' .sgs-gift-order__switch',
			array(
				array(
					'value'        => $attributes['giftSwitchMinHeight'] ?? null,
					'css'          => 'min-height',
					'unit_default' => 'px',
				),
			)
		);
		$switch_align = (string) ( $attributes['giftSwitchAlign'] ?? '' );
		if ( in_array( $switch_align, array( 'start', 'center', 'end' ), true ) ) {
			$css .= $root . ' .sgs-gift-order__switch{align-items:' . $switch_align . ';}';
			// The stylesheet nudges the box down to meet the first line of text when it sits at the top; any other
			// alignment places the box by the row alone.
			if ( 'start' !== $switch_align ) {
				$css .= $root . ' .sgs-gift-order__checkbox{margin-top:0;}';
			}
		}
		$tick = sgs_colour_value( (string) ( $attributes['giftCheckboxColour'] ?? '' ) );
		if ( '' !== $tick ) {
			$css .= $root . ' .sgs-gift-order__checkbox{accent-color:' . $tick . ';}';
		}
		$help_sel  = $root . ' .sgs-gift-order__help';
		$count_sel = $root . ' .sgs-gift-order__count';
		$css      .= sgs_typography_css_rule( $attributes, 'giftHelp', $help_sel, '', false, false, sgs_gift_order_tiered_keys() );
		$css      .= sgs_text_states_css( $help_sel, $attributes, array( 'base' => 'giftHelpColour' ) );
		$css      .= sgs_typography_css_rule( $attributes, 'giftCount', $count_sel, '', false, false, sgs_gift_order_tiered_keys() );
		$css      .= sgs_text_states_css( $count_sel, $attributes, array( 'base' => 'giftCountColour' ) );
		$css .= sgs_typography_css_rule( $attributes, 'giftLabel', $root . ' .sgs-gift-order__label', '', false, false, sgs_gift_order_tiered_keys() );
		$css .= sgs_typography_css_rule( $attributes, 'giftTileLabel', $root . ' .sgs-gift-order__tile-label', '', false, false, sgs_gift_order_tiered_keys() );
		$css .= sgs_typography_css_rule( $attributes, 'giftTileText', $root . ' .sgs-gift-order__tile-text', '', false, false, sgs_gift_order_tiered_keys() );

		// The space between a field's words and its box: the label's bottom margin, in place of the field column's gap.
		$length = static function ( $raw ): ?string {
			$value = sgs_css_length_value( (string) $raw );
			return '' === $value ? null : $value;
		};
		$css   .= sgs_emit_responsive_css(
			$root . ' .sgs-gift-order__label',
			array(
				array(
					'value'     => $attributes['giftLabelGap'] ?? null,
					'css'       => 'margin',
					'transform' => static function ( $raw ) use ( $length ): ?string {
						$value = $length( $raw );
						return null === $value ? null : '0 0 ' . $value;
					},
				),
			)
		);
		$css   .= sgs_emit_responsive_css(
			$root . ' .sgs-gift-order__field',
			array(
				array(
					'value'     => $attributes['giftLabelGap'] ?? null,
					'css'       => 'gap',
					'transform' => static function ( $raw ) use ( $length ): ?string {
						return null === $length( $raw ) ? null : '0';
					},
				),
			)
		);
		$css   .= sgs_text_states_css( $field, $attributes, array( 'base' => 'fieldTextColour' ) );

		// The note box's own padding, after the padding it shares with the name field.
		$css .= sgs_emit_responsive_css(
			$note_sel,
			array(
				array(
					'value'        => $attributes['giftNotePadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);

		// The line shown only for a gift, and the fill of its tick.
		$css .= sgs_typography_css_rule( $attributes, 'giftOnly', $root . ' .sgs-gift-order__gift-only', '', false, false, sgs_gift_order_tiered_keys() );
		$css .= sgs_fill_states_css( $root . ' .sgs-gift-order__tick', $attributes, array( 'base' => 'giftOnlyTickBackground' ) );
		$css .= sgs_border_states_css( $root . ' .sgs-gift-order__tick', $attributes, array( 'base' => 'giftOnlyTickBorderColour' ) );

		// The switch's words: hovering or focusing anywhere on the switch row shows the hover colour.
		$switch_text = sgs_text_decls(
			$attributes,
			array(
				'base'  => 'giftSwitchTextColour',
				'hover' => 'giftSwitchTextColourHover',
			)
		);
		if ( $switch_text['normal'] ) {
			$css .= $root . ' .sgs-gift-order__switch-text{' . implode( ';', $switch_text['normal'] ) . '}';
		}
		if ( $switch_text['hover'] ) {
			$css .= sgs_hover_state_rules( $root . ' .sgs-gift-order__switch', implode( ';', $switch_text['hover'] ), ':focus-within', ' .sgs-gift-order__switch-text' );
		}

		// The opened fields: a fill and a 1px line round them, each drawn only when its colour is set.
		$fields_sel = $root . ' .sgs-gift-order__fields';
		$css       .= sgs_fill_states_css(
			$fields_sel,
			$attributes,
			array(
				'base'  => 'giftFieldsBackground',
				'hover' => 'giftFieldsBackgroundHover',
			)
		);
		$line       = sgs_colour_value( (string) ( $attributes['giftFieldsBorderColour'] ?? '' ) );
		$line_hover = sgs_colour_value( (string) ( $attributes['giftFieldsBorderColourHover'] ?? '' ) );
		if ( '' !== $line || '' !== $line_hover ) {
			$css .= $fields_sel . '{border:1px solid ' . ( '' !== $line ? $line : 'transparent' ) . '}';
		}
		if ( '' !== $line_hover ) {
			$css .= sgs_hover_state_rules( $fields_sel, 'border-color:' . $line_hover, ':focus-within' );
		}

		$css .= sgs_emit_responsive_css(
			$root . ' .sgs-gift-order__tiles',
			array(
				array(
					'value'     => $attributes['giftTileGap'] ?? null,
					'css'       => 'gap',
					'transform' => $length,
				),
			)
		);

		// One space down the step: between the fields, and above them under the choices.
		foreach ( array(
			' .sgs-gift-order__fields' => array( 'gap', 'margin-top' ),
			' .sgs-gift-order__tiles:not(:last-child)' => array( 'margin-bottom' ),
		) as $part => $properties ) {
			$css .= sgs_emit_responsive_css(
				$root . $part,
				array_map(
					static fn( string $property ): array => array(
						'value'     => $attributes['giftFieldGap'] ?? null,
						'css'       => $property,
						'transform' => $length,
					),
					$properties
				)
			);
		}

		// Tiles side by side per device: a count of 1 to 4 equal columns (unset keeps the stylesheet's auto-fit columns).
		$css .= sgs_emit_responsive_css(
			$root . ' .sgs-gift-order__tiles',
			array(
				array(
					'value'     => $attributes['giftTileColumns'] ?? null,
					'css'       => 'grid-template-columns',
					'transform' => static function ( $raw ): ?string {
						$count = is_numeric( $raw ) ? (int) $raw : 0;
						return ( $count >= 1 && $count <= 4 && (string) $count === trim( (string) $raw ) ) ? 'repeat(' . $count . ',minmax(0,1fr))' : null;
					},
				),
			)
		);
		$css .= sgs_typography_css_rule( $attributes, 'giftNote', $note_sel, '', false, false, sgs_gift_order_tiered_keys() );

		$css .= \SGS\Blocks\Forms\field_own_style_css( $attributes, 'sgs-gift-order', $field, true );
		return $css;
	}
}
