<?php
/**
 * Scoped CSS for the Round 9 look settings of sgs/account: the menu bar width and Orders count, the orders list,
 * the address cards, the account details form and the sign-in button, link and Remember me row.
 *
 * Every attribute is unset by default and prints nothing; the shared emitters (fill, text, border, shadow, type and
 * the responsive tiers) do the writing, so no setting has its own emitter. Each rule starts with the block's root
 * selector, which out-ranks the stylesheet's fixed rules without `!important`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/render-helpers.php';
require_once dirname( __DIR__ ) . '/helpers-responsive.php';
require_once dirname( __DIR__ ) . '/helpers-typography.php';
require_once dirname( __DIR__ ) . '/helpers-border-style.php';
require_once dirname( __DIR__ ) . '/helpers-colour-variants.php';
require_once dirname( __DIR__ ) . '/helpers-button-preset.php';
require_once dirname( __DIR__ ) . '/helpers-button-style.php';
require_once __DIR__ . '/helpers-account-header.php';
require_once __DIR__ . '/helpers-account-cells-css.php';
require_once __DIR__ . '/helpers-account-border-compat.php';

if ( ! function_exists( 'sgs_account_box_shape_css' ) ) {
	/**
	 * Fill, border and shadow of one element. The caller runs `sgs_border_element_decls()` with a literal prefix and
	 * hands the result in, so the border gate can read which attributes the call reads.
	 *
	 * @param array  $attributes Block attributes.
	 * @param array  $border     The result of sgs_border_element_decls() for this element.
	 * @param string $selector   Fully scoped selector.
	 * @param array  $map        Names: background, shadow, shadow_colour.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_box_shape_css( array $attributes, array $border, string $selector, array $map ): string {
		$fill   = sgs_fill_decls( $attributes, array( 'base' => $map['background'] ) );
		$shadow = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => $map['shadow'],
				'colour' => $map['shadow_colour'],
			),
			'sgs/account'
		);
		$base   = array_merge( $fill['normal'], $border['base'], $shadow['normal'] );
		$css    = $base ? $selector . '{' . implode( ';', $base ) . ';}' : '';
		$css   .= implode( '', $border['rules'] );
		$css   .= sgs_emit_tier_decls(
			$selector,
			array(
				'tablet' => $border['tablet'],
				'mobile' => $border['mobile'],
			)
		);
		if ( $border['hover'] ) {
			$css .= sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-within' );
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_account_length_transform' ) ) {
	/**
	 * Responsive-emitter transform for a single CSS length: the shared `sgs_length_transform()` (helpers-responsive.php).
	 *
	 * @param mixed $raw Stored value.
	 * @return string
	 */
	function sgs_account_length_transform( $raw ): string {
		return sgs_length_transform( $raw );
	}
}

if ( ! function_exists( 'sgs_account_menu_look_css' ) ) {
	/**
	 * Menu: the active bar's width per device, and the Orders count's type and colour.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_menu_look_css( array $attributes, string $root_sel ): string {
		$attributes = sgs_account_border_attrs( $attributes );
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$css    = array();
		$bar    = $root_sel . ' nav.woocommerce-MyAccount-navigation .woocommerce-MyAccount-navigation-link.is-active > a::after';
		if ( ! empty( $attributes['menuActiveIndicatorWidth'] ) && is_array( $attributes['menuActiveIndicatorWidth'] ) ) {
			$css[] = sgs_emit_responsive_css(
				$bar,
				array(
					array(
						'value'     => $attributes['menuActiveIndicatorWidth'],
						'css'       => 'width',
						'transform' => 'sgs_account_length_transform',
					),
				)
			);
		}
		if ( 'line' === ( $attributes['menuActiveIndicatorStyle'] ?? '' ) ) {
			$link   = $root_sel . ' nav.woocommerce-MyAccount-navigation .woocommerce-MyAccount-navigation-link.is-active > a';
			$colour = sgs_colour_value( (string) ( $attributes['menuActiveIndicatorColour'] ?? '' ) );
			$colour = '' !== $colour ? $colour : 'currentColor';
			$width  = is_array( $attributes['menuActiveIndicatorWidth'] ?? null ) ? (string) ( $attributes['menuActiveIndicatorWidth']['desktop'] ?? '' ) : '';
			$width  = '' !== $width ? sgs_account_length_transform( $width ) : '';
			$width  = '' !== $width ? $width : '3px';
			// The focus ring replaces box-shadow, so the line is also handed to it as --sgs-focus-under.
			$side   = 'inset ' . $width . ' 0 0 0 ' . $colour;
			// A plain length takes a minus sign; calc(), var() and the like need calc(-1 * W).
			$negated = 1 === preg_match( '/^\d+(\.\d+)?[a-z%]+$/i', $width ) ? '-' . $width : 'calc(-1 * ' . $width . ')';
			$under  = 'inset 0 ' . $negated . ' 0 0 ' . $colour;
			$css[]  = SGS_Breakpoints::media( 'desktop' ) . '{' . $link . '{box-shadow:' . $side . ';--sgs-focus-under:' . $side . ';}}';
			$css[]  = SGS_Breakpoints::media( 'tablet' ) . '{' . $link . '{background:transparent;box-shadow:' . $under . ';--sgs-focus-under:' . $under . ';}}';
			// Forced colours drop box-shadow, so the current item keeps a system-colour line there.
			$css[]  = '@media (forced-colors:active){' . $link . '{border-inline-start:' . $width . ' solid CanvasText;}}';
			$css[]  = $link . '::after{content:none;}';
		}
		// Every menu item's own frame and shadow (the current item's indicator line, drawn as a shadow, stays on top).
		$item   = $root_sel . '.sgs-account nav.woocommerce-MyAccount-navigation li.woocommerce-MyAccount-navigation-link > a';
		$border = sgs_border_element_decls(
			$attributes,
			'menuItem',
			$item,
			array(
				'colour' => array(
					'base'  => 'menuItemBorderColour',
					'hover' => 'menuItemBorderColourHover',
				),
				'radius' => 'menuItemRadius',
			)
		);
		$shadow = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'menuItemShadow',
				'colour' => 'menuItemShadowColour',
			),
			'sgs/account'
		);
		$decls  = array_merge( $border['base'], $shadow['normal'] );
		$css[]  = $decls ? $item . '{' . implode( ';', $decls ) . ';}' : '';
		$css[]  = implode( '', $border['rules'] );
		$css[]  = sgs_emit_tier_decls(
			$item,
			array(
				'tablet' => $border['tablet'],
				'mobile' => $border['mobile'],
			)
		);
		$css[]  = $border['hover'] ? sgs_hover_state_rules( $item, implode( ';', $border['hover'] ), ':focus-visible' ) : '';
		$css[] = sgs_typography_css_rule( $attributes, 'menuCount', $root_sel . ' .sgs-account__menu-count', '', false, false, $tiered );
		$css[] = sgs_text_states_css( $root_sel . ' .sgs-account__menu-count', $attributes, array( 'base' => 'menuCountColour' ) );
		return implode( '', array_filter( $css ) );
	}
}

if ( ! function_exists( 'sgs_account_order_pill_settings' ) ) {
	/**
	 * The status pill colour settings, shared by the orders list and the order page's badge.
	 *
	 * @return array<string, array{0:string,1:string}> Status slug => background attribute, text attribute.
	 */
	function sgs_account_order_pill_settings(): array {
		return array(
			'pending'    => array( 'ordersPillPendingBackground', 'ordersPillPendingText' ),
			'processing' => array( 'ordersPillProcessingBackground', 'ordersPillProcessingText' ),
			'on-hold'    => array( 'ordersPillOnHoldBackground', 'ordersPillOnHoldText' ),
			'completed'  => array( 'ordersPillCompletedBackground', 'ordersPillCompletedText' ),
			'cancelled'  => array( 'ordersPillCancelledBackground', 'ordersPillCancelledText' ),
			'refunded'   => array( 'ordersPillRefundedBackground', 'ordersPillRefundedText' ),
			'failed'     => array( 'ordersPillFailedBackground', 'ordersPillFailedText' ),
		);
	}
}

if ( ! function_exists( 'sgs_account_orders_look_css' ) ) {
	/**
	 * Orders list: row fill, hairlines, hover, padding, the cell type and colours, the status pills, and the empty state card.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_orders_look_css( array $attributes, string $root_sel ): string {
		$attributes = sgs_account_border_attrs( $attributes );
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$css    = array();

		$row_list = ! empty( $attributes['ordersRowList'] );
		if ( ! empty( $attributes['ordersLook'] ) || $row_list ) {
			$table = $row_list ? $root_sel . ' .sgs-account__orders-list' : $root_sel . '.sgs-account--orders-rows table.woocommerce-orders-table';
			$row   = $row_list ? $table . ' .sgs-account__order' : $table . ' .woocommerce-orders-table__row';
			// The rows' border colour, read only through the shared border helper: each row's own frame
			// (ordersRowBorderWidth, a box or one per device, and ordersRowBorderStyle), and as a fact the colour that
			// paints the hairlines between joined rows.
			$row_border = sgs_border_element_decls(
				$attributes,
				'ordersRow',
				$row,
				array(
					'colour'         => array(
						'base'  => 'ordersRowBorderColour',
						'hover' => 'ordersRowBorderColourHover',
					),
					'colour_default' => 'var(--wp--preset--color--border, #e2e2e2)',
					'radius'         => 'ordersRowRadius',
					'facts'          => true,
				)
			);
			$paint      = (string) ( $row_border['facts']['paint'] ?? '' );
			$line       = 0 === strpos( $paint, 'background-color:' ) ? substr( $paint, strlen( 'background-color:' ) ) : '';
			if ( '' !== $line ) {
				$css[] = ( $row_list ? $table : $table . ' tbody' ) . '{background-color:' . $line . ';border-color:' . $line . ';}';
			}
			$css[] = sgs_fill_states_css(
				$row,
				$attributes,
				array(
					'base'  => 'ordersRowBackground',
					'hover' => 'ordersRowBackgroundHover',
				)
			);
			$css[] = sgs_emit_responsive_css(
				$row,
				array(
					array(
						'value' => $attributes['ordersRowPadding'] ?? array(),
						'css'   => 'padding',
						'box'   => true,
					),
				)
			);
			$row_shadow = sgs_shadow_decls(
				$attributes,
				array(
					'base'   => 'ordersRowShadow',
					'colour' => 'ordersRowShadowColour',
				),
				'sgs/account'
			);
			$css[]      = $row_shadow['normal'] ? $row . '{' . implode( ';', $row_shadow['normal'] ) . ';}' : '';
			$frame      = '' !== $line ? $line : 'var(--wp--preset--color--border, #e2e2e2)';
			// A frame is a width (or the style none) the setting holds; the colour alone paints the hairlines, not a frame.
			$has_frame  = array() !== preg_grep( '/^border-(?:width|style)\b/', array_merge( $row_border['base'], $row_border['tablet'], $row_border['mobile'] ) ) || array() !== $row_border['rules'];
			if ( $has_frame ) {
				$css[] = sgs_account_cell_border_rules( $row_border, $row, ':focus-within' );
			} else {
				// No frame: the colour alone paints the hairlines, so only the corners print.
				$corners = static function ( array $decls ): array {
					return array_values( preg_grep( '/^border(?:-[a-z]+){0,2}-radius:/', $decls ) );
				};
				$css[]   = sgs_account_cell_border_rules(
					array(
						'base'   => $corners( $row_border['base'] ),
						'tablet' => $corners( $row_border['tablet'] ),
						'mobile' => $corners( $row_border['mobile'] ),
						'hover'  => array(),
						'rules'  => array(),
					),
					$row
				);
			}
			// A gap makes the rows separate cards: the list drops its hairline fill and frame, and a row with no frame of
			// its own takes a 1px one in the rows' border colour so the cards stay outlined.
			$list = $row_list ? $table : $table . ' tbody';
			$gap  = sgs_emit_responsive_css(
				$list,
				array(
					array(
						'value'     => $attributes['ordersRowGap'] ?? array(),
						'css'       => 'gap',
						'transform' => 'sgs_account_length_transform',
					),
				)
			);
			if ( '' !== $gap ) {
				$css[] = $list . '{background:none;border:0;}' . ( $has_frame ? '' : $row . '{border:1px solid ' . $frame . ';}' ) . $gap;
			}
			$cells = array(
				'ordersNumber' => array( $row_list ? '.sgs-account__order-number' : '.woocommerce-orders-table__cell-order-number', 'ordersNumberColour' ),
				'ordersDate'   => array( $row_list ? '.sgs-account__order-date' : '.woocommerce-orders-table__cell-order-date', 'ordersDateColour' ),
				'ordersTotal'  => array( $row_list ? '.sgs-account__order-total' : '.woocommerce-orders-table__cell-order-total', 'ordersTotalColour' ),
			);
			foreach ( $cells as $prefix => $cell ) {
				$css[] = sgs_typography_css_rule( $attributes, $prefix, $row . ' ' . $cell[0], '', false, false, $tiered );
				$css[] = sgs_text_states_css( $row . ' ' . $cell[0], $attributes, array( 'base' => $cell[1] ) );
			}
			$css[] = sgs_typography_css_rule( $attributes, 'ordersSummary', $row . ' ' . ( $row_list ? '.sgs-account__order-summary' : '.woocommerce-orders-table__cell-order-summary' ), '', false, false, $tiered );
			$pill  = $row . ( $row_list ? ' .sgs-account__order-status' : ' .woocommerce-orders-table__cell-order-status' );
			$css[] = sgs_typography_css_rule( $attributes, 'ordersPill', $pill, '', false, false, $tiered );
			$css[] = sgs_fill_states_css( $pill, $attributes, array( 'base' => 'ordersPillBackground' ) );
			$css[] = sgs_text_states_css( $pill, $attributes, array( 'base' => 'ordersPillText' ) );
			$css[] = sgs_emit_responsive_css(
				$pill,
				array(
					array(
						'value' => $attributes['ordersPillPadding'] ?? array(),
						'css'   => 'padding',
						'box'   => true,
					),
				)
			);
			foreach ( sgs_account_order_pill_settings() as $slug => $pair ) {
				$status_pill = $row_list
					? $table . ' .sgs-account__order--status-' . $slug . ' .sgs-account__order-status'
					: $table . ' .woocommerce-orders-table__row--status-' . $slug . ' .woocommerce-orders-table__cell-order-status';
				$css[]       = sgs_fill_states_css( $status_pill, $attributes, array( 'base' => $pair[0] ) );
				$css[]       = sgs_text_states_css( $status_pill, $attributes, array( 'base' => $pair[1] ) );
			}
		}

		if ( ! empty( $attributes['ordersEmptyState'] ) ) {
			$card  = $root_sel . ' .sgs-account__orders-empty';
			$css[] = sgs_fill_states_css( $card, $attributes, array( 'base' => 'ordersEmptyBackground' ) );
			$css[] = sgs_account_cell_border_rules(
				sgs_border_element_decls(
					$attributes,
					'ordersEmpty',
					$card,
					array(
						'colour' => array(
							'base'  => 'ordersEmptyBorderColour',
							'hover' => 'ordersEmptyBorderColourHover',
						),
						'radius' => false,
					)
				),
				$card,
				':focus-within'
			);
			$css[] = sgs_emit_responsive_css(
				$card,
				array(
					array(
						'value' => $attributes['ordersEmptyPadding'] ?? array(),
						'css'   => 'padding',
						'box'   => true,
					),
				)
			);
			$css[] = sgs_typography_css_rule( $attributes, 'ordersEmptyTitle', $root_sel . ' .sgs-account__orders-empty-title', '', false, false, $tiered );
			$css[] = sgs_text_states_css( $root_sel . ' .sgs-account__orders-empty-title', $attributes, array( 'base' => 'ordersEmptyTitleColour' ) );
			$css[] = sgs_typography_css_rule( $attributes, 'ordersEmptyTextType', $root_sel . ' .sgs-account__orders-empty-text', '', false, false, $tiered );
			$css[] = sgs_text_states_css( $root_sel . ' .sgs-account__orders-empty-text', $attributes, array( 'base' => 'ordersEmptyTextColour' ) );
		}
		return implode( '', array_filter( $css ) );
	}
}

if ( ! function_exists( 'sgs_account_address_look_css' ) ) {
	/**
	 * Address cards, their small-capitals titles and the helper line.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_address_look_css( array $attributes, string $root_sel ): string {
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$card   = $root_sel . ' .woocommerce-Address';
		$css    = array();
		$border = sgs_border_element_decls(
			$attributes,
			'addressCard',
			$card,
			array(
				'colour' => array(
					'base'  => 'addressCardBorderColour',
					'hover' => 'addressCardBorderColourHover',
				),
				'radius' => 'addressCardBorderRadius',
			)
		);
		$css[]  = sgs_account_box_shape_css(
			$attributes,
			$border,
			$card,
			array(
				'background'    => 'addressCardBackgroundColour',
				'shadow'        => 'addressCardShadow',
				'shadow_colour' => 'addressCardShadowColour',
			)
		);
		$css[]  = sgs_emit_responsive_css(
			$card,
			array(
				array(
					'value' => $attributes['addressCardPadding'] ?? array(),
					'css'   => 'padding',
					'box'   => true,
				),
			)
		);
		$css[]  = sgs_typography_css_rule( $attributes, 'addressTitle', $root_sel . ' .woocommerce-Address-title :is(h2,h3)', '', false, false, $tiered );
		$css[]  = sgs_text_states_css( $root_sel . ' .woocommerce-Address-title :is(h2,h3)', $attributes, array( 'base' => 'addressTitleColour' ) );
		$css[]  = sgs_typography_css_rule( $attributes, 'addressHelper', $root_sel . ' .sgs-account__address-helper', '', false, false, $tiered );
		$css[]  = sgs_text_states_css( $root_sel . ' .sgs-account__address-helper', $attributes, array( 'base' => 'addressHelperColour' ) );
		return implode( '', array_filter( $css ) );
	}
}

if ( ! function_exists( 'sgs_account_details_look_css' ) ) {
	/**
	 * Account details form: one or two columns, the gap, the password section's rows, heading and rule, helper text and Save button width.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_details_look_css( array $attributes, string $root_sel ): string {
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$form   = $root_sel . ' .woocommerce-EditAccountForm';
		// With accountDetailsCards the form holds two cards (details, password change) and the columns, gap and spans lay
		// out each card's own fields; off, they lay out the single form.
		$two_cards = ! empty( $attributes['accountDetailsCards'] );
		$cards     = $two_cards ? $form . ' .sgs-account__edit-card' : $form;
		$css    = array();

		$cols = (string) ( $attributes['accountFormColumns'] ?? '' );
		if ( in_array( $cols, array( '1', '2' ), true ) ) {
			// Each field takes one cell; WooCommerce's floats and 47% widths are neutralised, its empty clearing nodes are out of
			// the grid (each would be a row of its own, so a second gap), and the password section, the marketing tick (two
			// cards) and the Save row span the card.
			$cell  = $cards . ' > p{float:none;width:auto;margin:0;}' . $cards . ' > .clear{display:none;}';
			$span  = $cards . ' > fieldset,' . ( $two_cards ? $cards . ' > .sgs-account__marketing-opt-in,' : '' ) . $cards . ' > p:has(> button[type="submit"]){grid-column:1/-1;}';
			$one   = $cards . '{display:grid;grid-template-columns:minmax(0,1fr);}';
			$two   = '@container sgs-account (min-width:640px){' . $cards . '{grid-template-columns:repeat(2,minmax(0,1fr));}}';
			$css[] = $one . $cell . $span . ( '2' === $cols ? $two : '' );
		}
		$css[] = sgs_emit_responsive_css(
			$two_cards ? $form . ',' . $cards : $form,
			array(
				array(
					'value'     => $attributes['accountFormGap'] ?? array(),
					'css'       => 'gap',
					'transform' => static function ( $raw ): string {
						return sgs_css_length_value( (string) $raw );
					},
				),
			)
		);
		$set   = $form . ' fieldset';
		$pairs = (string) ( $attributes['accountPasswordPairs'] ?? '' );
		if ( in_array( $pairs, array( 'current-new', 'new-repeat' ), true ) ) {
			// Two password boxes to a row where the account area is wide enough: from the first box on (current beside new), or
			// with the current password on a row of its own and the new one beside its repeat. The helper line spans the row.
			$alone = $set . ' > .sgs-account__password-helper' . ( 'new-repeat' === $pairs ? ',' . $set . ' > .form-row:has(#password_current)' : '' );
			$css[] = $set . '{display:grid;grid-template-columns:minmax(0,1fr);gap:1rem;}'
				. $set . ' > .form-row{float:none;width:auto;margin:0;}'
				. $set . ' > .clear{display:none;}'
				. $alone . '{grid-column:1/-1;}'
				. '@container sgs-account (min-width:640px){' . $set . '{grid-template-columns:repeat(2,minmax(0,1fr));}}';
		} elseif ( ! empty( $attributes['accountFieldsetGap'] ) ) {
			// A gap spaces the password section's rows only in a grid.
			$css[] = $set . '{display:grid;grid-template-columns:minmax(0,1fr);}';
		}
		if ( ! empty( $attributes['accountLegendRuleWidth'] ) ) {
			// A legend is as wide as its words; its line runs across the section.
			$css[] = $set . ' > legend{box-sizing:border-box;width:100%;}';
		}
		$css[] = sgs_typography_css_rule( $attributes, 'accountSection', $form . ' fieldset > legend', '', false, false, $tiered );
		$css[] = sgs_text_states_css( $form . ' fieldset > legend', $attributes, array( 'base' => 'accountSectionColour' ) );
		$rule  = sgs_colour_value( (string) ( $attributes['accountSectionRuleColour'] ?? '' ) );
		if ( '' !== $rule ) {
			$css[] = $form . ' fieldset{border-width:1px 0 0;border-style:solid;border-color:' . $rule . ';padding-inline:0;}';
		}
		$css[] = sgs_typography_css_rule( $attributes, 'accountPasswordHelperType', $root_sel . ' .sgs-account__password-helper', '', false, false, $tiered );
		$css[] = sgs_text_states_css( $root_sel . ' .sgs-account__password-helper', $attributes, array( 'base' => 'accountPasswordHelperColour' ) );
		if ( ! empty( $attributes['accountSaveFullWidth'] ) ) {
			$css[] = $form . ' button[type="submit"]{width:100%;}';
		}
		return implode( '', array_filter( $css ) );
	}
}

if ( ! function_exists( 'sgs_account_login_look_css' ) ) {
	/**
	 * The sign-in button (and with the all-forms scope the other form buttons and the buttons inside the account content), the lost-password link, its
	 * placement and the Remember me row.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_login_look_css( array $attributes, string $root_sel ): string {
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$css    = array();
		$form   = $root_sel . ' .sgs-account__wc form';

		$buttons = array( $form . ' .woocommerce-form-login__submit' );
		// The signed-in forms' Save buttons share the look, never the width: theirs is `accountSaveFullWidth`, else their natural width.
		$saves = array(
			$form . '.woocommerce-EditAccountForm button[type="submit"]',
			$form . ' button[name="save_address"]',
		);
		if ( 'all-forms' === ( $attributes['loginButtonScope'] ?? '' ) ) {
			$buttons[] = $form . ' .woocommerce-form-register__submit';
			$buttons[] = $form . '.lost_reset_password button[type="submit"]';
			$buttons   = array_merge( $buttons, $saves );
		}
		// The buttons WooCommerce and the wishlist panel print inside the account content (the saved-items empty
		// link, Select options, an order's Pay or Cancel, Browse products) are not form buttons, so the theme paints
		// them in its own button colour; with the all-forms scope they take the same preset, at their natural width.
		// A block notice's action link (Confirm email, View cart) is a text link in the notice look, so it is left out.
		$extra = array();
		if ( 'all-forms' === ( $attributes['loginButtonScope'] ?? '' ) ) {
			$content = $root_sel . ' .woocommerce-MyAccount-content';
			$extra   = array(
				$root_sel . ' .sgs-wishlist-panel__empty-cta',
				$root_sel . ' .sgs-wishlist-panel__choose-options',
				$content . ' a.button:not(.view):not(.wc-block-components-notice-banner__content *)',
				$content . ' a.woocommerce-button:not(.view):not(.wc-block-components-notice-banner__content *)',
				$content . ' button.button:not([type="submit"])',
				$content . ' button.woocommerce-button:not([type="submit"])',
			);
			$buttons = array_merge( $buttons, $extra );
		}
		$preset   = (string) ( $attributes['loginButtonStyle'] ?? '' );
		$reg_pre  = (string) ( $attributes['registerButtonStyle'] ?? '' );
		$register = $form . ' .woocommerce-form-register__submit';
		foreach ( $buttons as $btn ) {
			$css[] = sgs_button_preset_css( $btn, $btn === $register && '' !== $reg_pre ? $reg_pre : $preset );
		}
		if ( ! in_array( $register, $buttons, true ) ) {
			// Create account takes its own preset even when the login scope stops at the sign-in button.
			$css[] = sgs_button_preset_css( $register, $reg_pre );
		}
		// The sign-in button's look is the built-in button kit's `loginButton` button (block.json supports.sgs.builtinButtons), printed on every
		// button above (the preset above stays this function's own: it is per button and per scope). The signed-in Save buttons and the buttons
		// inside the account content (`$extra`) are handed no width choice. The look prints no automatic hover lift on a shadow (there
		// never was one here); a hover shadow prints when `loginButtonShadowHover` or its colour is set.
		foreach ( $buttons as $btn ) {
			$look = in_array( $btn, array_merge( $extra, $saves ), true ) ? array_diff_key( $attributes, array( 'loginButtonWidthType' => true ) ) : $attributes;
			$css[] = sgs_button_kit_css(
				$look,
				'loginButton',
				$btn,
				array(
					'preset'      => false,
					'shadow_lift' => false,
				)
			);
		}
		// Create account's own look prints last on its button, so it wins a tie with the sign-in look the all-forms scope shares with it.
		$css[] = sgs_button_kit_css(
			$attributes,
			'registerButton',
			$register,
			array(
				'preset'      => false,
				'shadow_lift' => false,
			)
		);

		$link  = $form . ' .lost_password a';
		$css[] = sgs_typography_css_rule( $attributes, 'loginLink', $link, '', false, false, $tiered );
		if ( '' !== (string) ( $attributes['loginLinkTextDecoration'] ?? '' ) ) {
			// The block's own decoration wins over the global hover underline sweep (extensions.css).
			$css[] = $link . '::after{content:none;}' . $form . ' .woocommerce-privacy-policy-text a::after{content:none;}';
		}
		$css[] = sgs_text_states_css(
			$link,
			$attributes,
			array(
				'base'  => 'loginLinkColour',
				'hover' => 'loginLinkColourHover',
			)
		);

		$login  = $form . '.woocommerce-form-login';
		$place  = (string) ( $attributes['loginLinkPlacement'] ?? '' );
		$remind = $login . ' .woocommerce-form-login__rememberme';
		$lost   = $login . ' .lost_password';
		$submit = $login . ' .woocommerce-form-login__submit';
		// WooCommerce's clearfix (`.woocommerce form .form-row::before/::after{content:" ";display:table}`) is a zero-width flex or grid item
		// once the row dissolves into the form with `display:contents`, and under space-between it pushes the tick off the left edge.
		$clearfix = $login . ' > .form-row:has(.woocommerce-form-login__submit)::before,' . $login . ' > .form-row:has(.woocommerce-form-login__submit)::after{display:none;}';
		if ( 'remember-row' === $place ) {
			// The row holding the checkbox and the button dissolves into the form's wrapping flex row: the checkbox and the link share
			// the row above the full-width button while both fit at their own widths, and the link drops to its own row under the
			// checkbox when they do not. The form's other rows and the button are full-width items; `order` keeps the tick row
			// between them and the button last.
			$css[] = $login . '{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;column-gap:1rem;}'
				. $login . ' > *{flex:1 1 100%;}'
				. $login . ' > .form-row:has(.woocommerce-form-login__submit){display:contents;}'
				. $clearfix
				. $remind . '{flex:0 1 auto;order:3;}' . $lost . '{flex:0 0 auto;order:3;margin:0;}'
				. $submit . '{flex:1 1 100%;order:4;}';
		} elseif ( in_array( $place, array( 'beside-button', 'button-row-end' ), true ) ) {
			// Both put the link in the button's row: next to the button, or at the far end of the row. The row wraps, so where there is
			// no room for both the link drops to its own line at its own width. The button and the link carry the same room below them
			// (the gap between the two lines), which keeps them level side by side, and the form takes the last line's room back. The second link
			// selector outranks the sign-in row spacing (`loginRowMarginBottom`), which is for the rows above the button.
			$room  = 'margin:0 0 .75rem;';
			$css[] = $login . '{display:flex;flex-wrap:wrap;align-items:center;justify-content:' . ( 'button-row-end' === $place ? 'space-between' : 'flex-start' ) . ';column-gap:1.5rem;margin-bottom:-.75rem;}'
				. $login . ' > *{flex:1 1 100%;}'
				. $login . ' > .form-row:has(.woocommerce-form-login__submit){display:contents;}'
				. $clearfix
				. $remind . '{flex:1 1 100%;order:3;}' . $submit . '{flex:0 1 auto;order:4;' . $room . '}' . $lost . '{flex:0 1 auto;order:5;' . $room . '}'
				. $root_sel . '.sgs-account.sgs-account #customer_login form.woocommerce-form-login .lost_password{' . $room . '}';
		}
		if ( ! empty( $attributes['hideRememberMe'] ) ) {
			$css[] = $remind . '{display:none;}';
		}
		return implode( '', array_filter( $css ) );
	}
}

if ( ! function_exists( 'sgs_account_order_detail_look_css' ) ) {
	/**
	 * Order page: the type of the address and payment text.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_order_detail_look_css( array $attributes, string $root_sel ): string {
		// The order page's status badge takes the same pill colours as the order's row in the list.
		$badge = $root_sel . ' .sgs-account__od-status';
		$css   = sgs_fill_states_css( $badge, $attributes, array( 'base' => 'ordersPillBackground' ) )
			. sgs_text_states_css( $badge, $attributes, array( 'base' => 'ordersPillText' ) );
		foreach ( sgs_account_order_pill_settings() as $slug => $pair ) {
			$css .= sgs_fill_states_css( $badge . '--status-' . $slug, $attributes, array( 'base' => $pair[0] ) )
				. sgs_text_states_css( $badge . '--status-' . $slug, $attributes, array( 'base' => $pair[1] ) );
		}
		return $css . sgs_typography_css_rule( $attributes, 'orderDetailText', $root_sel . ' .sgs-account__od-text', '', false, false, sgs_object_attr_keys( 'sgs/account' ) );
	}
}

if ( ! function_exists( 'sgs_account_look_css' ) ) {
	/**
	 * All Round 9 look rules for one sgs/account instance.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_look_css( array $attributes, string $root_sel ): string {
		$attributes = sgs_account_border_attrs( $attributes );
		return sgs_account_menu_look_css( $attributes, $root_sel )
			. sgs_account_orders_look_css( $attributes, $root_sel )
			. sgs_account_order_detail_look_css( $attributes, $root_sel )
			. sgs_account_address_look_css( $attributes, $root_sel )
			. sgs_account_details_look_css( $attributes, $root_sel )
			. sgs_account_login_look_css( $attributes, $root_sel )
			. sgs_account_header_css( $attributes, $root_sel )
			. sgs_account_cells_css( $attributes, $root_sel );
	}
}
