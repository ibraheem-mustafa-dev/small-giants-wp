<?php
/**
 * Spacing, size, border and underline settings of sgs/account that replace hand-written Custom CSS, and the type
 * targets beside them.
 *
 * Every attribute is unset by default and prints nothing. Each rule starts with the block's root selector plus the
 * `.sgs-account` class, which is the specificity the Custom CSS rules it replaces carried, so a client that sets a
 * value gets the same cascade result. Lengths go through the shared responsive emitter (a bare number is pixels).
 *
 * Kinds: len (one length per device), num (a unitless number per device), box (four sides per device), edge (a
 * one-side line: the width, solid, in the theme's border colour), rule (a bottom rule in the link's own colour that also
 * drops the underline), sel (a text-decoration choice) and tog (hide the element). The frames and lines that are the
 * block's own borders (the sidebar and tab row lines, the frames round the sign-in and register panels, the reset form,
 * the error notice and the details sections, and the corners of the menu item, panel, reset form and order row) are not
 * rows: sgs_account_cell_borders_css() paints each through the shared border assembler.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/render-helpers.php';
require_once dirname( __DIR__ ) . '/helpers-responsive.php';
require_once dirname( __DIR__ ) . '/helpers-typography.php';
require_once dirname( __DIR__ ) . '/helpers-border-style.php';
require_once dirname( __DIR__ ) . '/helpers-colour-variants.php';
require_once __DIR__ . '/helpers-account-border-compat.php';

if ( ! function_exists( 'sgs_account_cell_rows' ) ) {
	/**
	 * The setting rows: attribute, kind, selector (`@r` = the block root with `.sgs-account`, `@root` = the block root
	 * alone), CSS properties, and an optional device edge (`desktop`) that wraps the rule in `SGS_Breakpoints::media()`.
	 *
	 * @return array[]
	 */
	function sgs_account_cell_rows(): array {
		return array(
		// Menu: frame and items (the sidebar and tab row lines and the item corner are borders: sgs_account_cell_borders_css()).
		array( 'menuTabRowMarginBottom', 'len', '@r nav.woocommerce-MyAccount-navigation', array( 'margin-bottom' ), '' ),
		array( 'menuItemMinHeight', 'len', '@r nav.woocommerce-MyAccount-navigation li a', array( 'min-height' ), '' ),
		array( 'menuItemPadding', 'box', '@r nav.woocommerce-MyAccount-navigation li.woocommerce-MyAccount-navigation-link > a', array( 'padding' ), '' ),
		array( 'menuItemGap', 'len', '@r nav.woocommerce-MyAccount-navigation li.woocommerce-MyAccount-navigation-link:not(.woocommerce-MyAccount-navigation-link--customer-logout) > a', array( 'gap' ), '' ),
		array( 'menuListGap', 'len', '@r nav.woocommerce-MyAccount-navigation ul', array( 'gap' ), '' ),
		array( 'menuListPadding', 'box', '@r nav.woocommerce-MyAccount-navigation ul', array( 'padding', 'scroll-padding' ), '' ),
		// Page header: spacing.
		array( 'headerEyebrowMarginBottom', 'len', '@r .sgs-account__header-eyebrow', array( 'margin-bottom' ), '' ),
		array( 'headerAccountEyebrowMarginBottom', 'len', '@r .sgs-account__header--account .sgs-account__header-eyebrow', array( 'margin-bottom' ), '' ),
		array( 'headerSignInMarginBottom', 'len', '@r .sgs-account__header--signin', array( 'margin-bottom' ), '' ),
		array( 'headerResetMarginBottom', 'len', '@root:has(form.lost_reset_password) .sgs-account__header', array( 'margin-bottom' ), '' ),
		array( 'headerAccountTitleLineHeight', 'num', '@r .sgs-account__header--account .sgs-account__header-title', array( 'line-height' ), '' ),
		array( 'headerBackLineMargin', 'box', '@r .sgs-account__header-backline:not(.sgs-account__header-backline--again)', array( 'margin' ), '' ),
		array( 'headerBackRuleWidth', 'rule', '@r .sgs-account__header-back', array( 'border-bottom' ), '' ),
		array( 'registerHintMarginTop', 'len', '@r .sgs-account__register-hint', array( 'margin-top' ), '' ),
		array( 'registerHintMarginBottom', 'len', '@r .sgs-account__register-hint', array( 'margin-bottom' ), '' ),
		array( 'mobileHintMargin', 'box', '@r .sgs-account__mobile-hint', array( 'margin' ), '' ),
		// Sign-in and register: spacing and size.
		array( 'authPairGap', 'len', '@r .sgs-account__wc > #customer_login.u-columns.col2-set', array( 'gap' ), '' ),
		array( 'authPairCellMaxWidth', 'len', '@r .sgs-account__wc > #customer_login.u-columns.col2-set > div', array( 'max-width' ), '' ),
		array( 'authPairCellPadding', 'box', '@r .sgs-account__wc > #customer_login.u-columns.col2-set > div', array( 'padding' ), '' ),
		array( 'authTabSwitchDuration', 'ms', '@r .sgs-account__auth-panel', array( 'transition-duration' ), '' ),
		array( 'authPanelHeadingMargin', 'box', '@r #customer_login h2', array( 'margin' ), '' ),
		array( 'authFormRowGap', 'len', '@r #customer_login form', array( 'row-gap' ), '' ),
		array( 'loginFormRowGap', 'len', '@r #customer_login form.woocommerce-form-login', array( 'row-gap' ), '' ),
		array( 'loginRowMarginBottom', 'len', '@r #customer_login form.woocommerce-form-login > p.woocommerce-form-row,@r #customer_login form.woocommerce-form-login .woocommerce-form-login__rememberme,@r #customer_login form.woocommerce-form-login .lost_password', array( 'margin-bottom' ), '' ),
		array( 'loginLinkPadding', 'box', '@r .woocommerce-form-login .lost_password', array( 'padding' ), '' ),
		array( 'loginLinkRuleWidth', 'rule', '@r .woocommerce-form-login .lost_password a', array( 'border-bottom' ), '' ),
		array( 'loginRememberMinHeight', 'len', '@r .woocommerce-form-login__rememberme', array( 'min-height' ), '' ),
		array( 'loginRememberGap', 'len', '@r .woocommerce-form-login__rememberme', array( 'gap' ), '' ),
		array( 'rememberCheckboxSize', 'len', '@r .woocommerce-form-login__rememberme input[type="checkbox"]', array( 'width', 'height' ), '' ),
		array( 'hideRequiredMarks', 'tog', '@r form .required', array( 'display:none' ), '' ),
		array( 'privacyLinkTextDecoration', 'sel', '@r .woocommerce-privacy-policy-text a', array( 'text-decoration' ), '' ),
		// Reset view: spacing and size.
		array( 'resetFormMaxWidth', 'len', '@root.sgs-account--lost,@r .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword', array( 'max-width' ), '' ),
		array( 'resetFormPadding', 'box', '@r .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword', array( 'padding' ), '' ),
		// WooCommerce's form is a plain block, which takes no gap: the setting lays it out as a column.
		array( 'resetFormGap', 'col', '@r .sgs-account__wc > form.lost_reset_password', array( 'gap' ), '' ),
		array( 'registerHidePrivacy', 'tog', '@r form.register .woocommerce-privacy-policy-text', array( 'display:none' ), '' ),
		array( 'resetHideIntro', 'tog', '@r form.lost_reset_password > p:not(.form-row):not(.sgs-account__reset-error)', array( 'display:none' ), '' ),
		array( 'resetRowMargin', 'box', '@r form.lost_reset_password .form-row', array( 'margin' ), '' ),
		array( 'resetRowPadding', 'box', '@r form.lost_reset_password .form-row', array( 'padding' ), '' ),
		array( 'resetErrorMargin', 'box', '@r .sgs-account__reset-error:not(.sgs-account__reset-error--field)', array( 'margin' ), '' ),
		array( 'resetNoticePadding', 'box', '@root:has(form.lost_reset_password) .woocommerce-error', array( 'padding' ), '' ),
		array( 'resetNoticeMargin', 'box', '@root:has(form.lost_reset_password) .woocommerce-error', array( 'margin' ), '' ),
		array( 'resetNoticeItemPadding', 'box', '@root:has(form.lost_reset_password) .woocommerce-error li', array( 'padding' ), '' ),
		// Account details: spacing.
		array( 'accountFormMaxWidth', 'len', '@r form.woocommerce-EditAccountForm', array( 'max-width' ), '' ),
		array( 'accountFieldsetMargin', 'box', '@r form.woocommerce-EditAccountForm fieldset', array( 'margin' ), '' ),
		array( 'accountFieldsetPadding', 'box', '@r form.woocommerce-EditAccountForm fieldset', array( 'padding' ), '' ),
		array( 'accountFieldsetGap', 'len', '@r form.woocommerce-EditAccountForm fieldset', array( 'gap' ), '' ),
		array( 'accountLegendPadding', 'box', '@r form.woocommerce-EditAccountForm fieldset > legend', array( 'padding' ), '' ),
		array( 'accountLegendMargin', 'box', '@r form.woocommerce-EditAccountForm fieldset > legend', array( 'margin' ), '' ),
		array( 'accountLegendRuleWidth', 'edge', '@r form.woocommerce-EditAccountForm fieldset > legend', array( 'border-top' ), '' ),
		array( 'accountFormRowMargin', 'box', '@r form.woocommerce-EditAccountForm .form-row', array( 'margin' ), '' ),
		array( 'accountFormRowPadding', 'box', '@r form.woocommerce-EditAccountForm .form-row', array( 'padding' ), '' ),
		array( 'accountPasswordHelperMargin', 'box', '@r form.woocommerce-EditAccountForm fieldset .sgs-account__password-helper', array( 'margin' ), '' ),
		// Addresses: spacing and size.
		array( 'saveAddressMinHeight', 'len', '@r .sgs-account__wc form[method="post"] button[name="save_address"]', array( 'min-height' ), '' ),
		array( 'saveAddressPadding', 'box', '@r .sgs-account__wc form[method="post"] button[name="save_address"]', array( 'padding' ), '' ),
		array( 'addressTitleRowGap', 'len', '@r .woocommerce-Address-title', array( 'gap' ), '' ),
		array( 'addressTitleRowMarginBottom', 'len', '@r .woocommerce-Address-title', array( 'margin-bottom' ), '' ),
		array( 'addressTitleRowPadding', 'box', '@r .woocommerce-Address-title', array( 'padding' ), '' ),
		array( 'addressTitleMargin', 'box', '@r .woocommerce-Address-title :is(h2,h3)', array( 'margin' ), '' ),
		array( 'addressTitlePadding', 'box', '@r .woocommerce-Address-title :is(h2,h3)', array( 'padding' ), '' ),
		array( 'addressEditRuleWidth', 'rule', '@r .woocommerce-Address-title a.edit', array( 'border-bottom' ), '' ),
		array( 'addressEditMargin', 'box', '@r .woocommerce-Address-title a.edit', array( 'margin' ), '' ),
		array( 'addressHelperMarginTop', 'len', '@r .sgs-account__address-helper', array( 'margin-top' ), '' ),
		array( 'addressActionsMarginTop', 'len', '@r .sgs-account__addr-actions', array( 'margin-top' ), '' ),
		// Order page: spacing and underline.
		array( 'orderDetailBackMinHeight', 'len', '@r .sgs-account__od-back', array( 'min-height' ), '' ),
		array( 'orderDetailBackGap', 'len', '@r .sgs-account__od-back', array( 'gap' ), '' ),
		array( 'orderDetailChatUnderline', 'sel', '@r .sgs-account__od-chat,@r .sgs-account__od-chat:hover', array( 'text-decoration' ), '' ),
		array( 'orderDetailBoxTitleMarginBottom', 'len', '@r .sgs-account__od-box-title', array( 'margin-bottom' ), '' ),
		array( 'orderDetailLastBoxTitleMarginBottom', 'len', '@r .sgs-account__od-box:last-child .sgs-account__od-box-title', array( 'margin-bottom' ), '' ),
		array( 'orderDetailTotalRowPaddingTop', 'len', '@r .sgs-account__od-row--total', array( 'padding-top' ), '' ),
		array( 'orderDetailTotalRowMarginTop', 'len', '@r .sgs-account__od-row--total', array( 'margin-top' ), '' ),
		array( 'orderDetailTotalRowRuleWidth', 'edge', '@r .sgs-account__od-row--total', array( 'border-top' ), '' ),
		array( 'orderDetailTitleMarginBottom', 'len', '@r .sgs-account__od-title', array( 'margin-bottom' ), '' ),
		array( 'orderDetailItemMetaMarginTop', 'len', '@r .sgs-account__od-item-meta', array( 'margin-top' ), '' ),
		array( 'ordersRowTextDecoration', 'sel', '@r .sgs-account__order,@r .sgs-account__order:hover,@r .sgs-account__order *', array( 'text-decoration' ), '' ),
		// Orders, tabs and signed-out width.
		array( 'tabHeadingMarginBottom', 'len', '@r .sgs-account__tab-heading,@r .sgs-account__tab-head .sgs-account__tab-heading', array( 'margin-bottom' ), '' ),
		array( 'signedOutMaxWidth', 'len', '@root:not(:has(nav.woocommerce-MyAccount-navigation))', array( 'max-width' ), '' ),
		);
	}
}

if ( ! function_exists( 'sgs_account_cell_line' ) ) {
	/**
	 * The border value a width setting prints.
	 *
	 * @param mixed  $raw    Stored width (a bare number is pixels).
	 * @param string $colour The line colour: a token reference, or currentColor.
	 * @return string '' when the width is unusable.
	 */
	function sgs_account_cell_line( $raw, string $colour ): string {
		$width = sgs_account_length_transform( $raw );
		if ( '' === $width ) {
			return '';
		}
		return $width . ' solid ' . $colour;
	}
}

if ( ! function_exists( 'sgs_account_inline_sides' ) ) {
	/**
	 * The left and right sides of a per-device box: a sideways scroller's snap edge follows them, so it rests unscrolled.
	 *
	 * @param array $value Box per device tier.
	 * @return array
	 */
	function sgs_account_inline_sides( array $value ): array {
		return array_map(
			static function ( $tier ) {
				return is_array( $tier ) ? array_intersect_key( $tier, array_flip( array( 'left', 'right' ) ) ) : array();
			},
			$value
		);
	}
}

if ( ! function_exists( 'sgs_account_cell_css' ) ) {
	/**
	 * One setting row as CSS.
	 *
	 * @param array  $row        A sgs_account_cell_rows() row.
	 * @param array  $attributes Block attributes.
	 * @param array  $ctx        Selector placeholders.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_cell_css( array $row, array $attributes, array $ctx ): string {
		list( $attr, $kind, $sel, $props, $wrap ) = $row;
		$value = $attributes[ $attr ] ?? null;
		if ( null === $value || '' === $value || array() === $value ) {
			return '';
		}
		$selector = strtr( $sel, $ctx );
		if ( 'tog' === $kind ) {
			return true === $value ? $selector . '{' . $props[0] . ';}' : '';
		}
		if ( 'sel' === $kind ) {
			return in_array( $value, array( 'none', 'underline' ), true ) ? $selector . '{' . $props[0] . ':' . $value . ';}' : '';
		}
		if ( 'ms' === $kind ) {
			$ms = sgs_flat_duration_ms( $value, -1 );
			return $ms >= 0 ? $selector . '{' . $props[0] . ':' . $ms . 'ms;}' : '';
		}
		if ( ! is_array( $value ) ) {
			return '';
		}
		if ( '' !== $wrap && isset( $value['desktop'] ) ) {
			$value = array( 'desktop' => $value['desktop'] );
		}
		$specs  = array();
		$border = static function ( string $colour ) {
			return static function ( $raw ) use ( $colour ): string {
				return sgs_account_cell_line( $raw, $colour );
			};
		};
		foreach ( $props as $prop ) {
			if ( 'box' === $kind ) {
				$specs[] = array(
					'value' => 'scroll-padding' === $prop ? sgs_account_inline_sides( $value ) : $value,
					'css'   => $prop,
					'box'   => true,
				);
				continue;
			}
			$transform = 'sgs_account_length_transform';
			if ( 'num' === $kind ) {
				$transform = static function ( $raw ): string {
					return is_numeric( $raw ) ? (string) (float) $raw : '';
				};
			} elseif ( 'edge' === $kind ) {
				$transform = $border( 'var(--wp--preset--color--border)' );
			} elseif ( 'rule' === $kind ) {
				$transform = $border( 'currentColor' );
			}
			$specs[] = array(
				'value'     => $value,
				'css'       => $prop,
				'transform' => $transform,
			);
		}
		if ( 'col' === $kind ) {
			foreach ( array(
				'display'        => 'flex',
				'flex-direction' => 'column',
			) as $layout => $word ) {
				$specs[] = array(
					'value'     => $value,
					'css'       => $layout,
					'transform' => static function () use ( $word ): string {
						return $word;
					},
				);
			}
		}
		if ( 'rule' === $kind ) {
			// A link that draws its own bottom rule drops the underline.
			$specs[] = array(
				'value'     => $value,
				'css'       => 'text-decoration',
				'transform' => static function (): string {
					return 'none';
				},
			);
			// A link under a form is drawn as a box, so its rule counts in its height as a button's border does. The
			// header's back link keeps its own box: above a title it would drop.
			if ( 'headerBackRuleWidth' !== $attr ) {
				$specs[] = array(
					'value'     => $value,
					'css'       => 'display',
					'transform' => static function (): string {
						return 'inline-block';
					},
				);
			}
		}
		$css = sgs_emit_responsive_css( $selector, $specs );
		if ( 'col' === $kind ) {
			// WooCommerce's empty clearing node is no row of the column: it would add a second gap.
			$css .= sgs_emit_responsive_css(
				$selector . ' > .clear',
				array(
					array(
						'value'     => $value,
						'css'       => 'display',
						'transform' => static function (): string {
							return 'none';
						},
					),
				)
			);
		}
		return '' !== $wrap && '' !== $css ? SGS_Breakpoints::media( $wrap ) . '{' . $css . '}' : $css;
	}
}

if ( ! function_exists( 'sgs_account_name_row_css' ) ) {
	/**
	 * The register form's First name and Last name fields in one row of two equal columns, on the devices the
	 * `registerNameRow` setting turns on ({desktop,tablet,mobile} booleans; unset prints nothing). The column gap is the
	 * form's row gap for that device (`authFormRowGap`, cascading down from desktop), or 1rem when that is unset.
	 * Only a form that holds both fields is touched, so a lone First name stays full width. The fields keep their DOM
	 * order; every other row spans both columns.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $r          The block root selector plus `.sgs-account`.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_name_row_css( array $attributes, string $r ): string {
		$on = $attributes['registerNameRow'] ?? null;
		if ( ! is_array( $on ) ) {
			return '';
		}
		$gaps  = is_array( $attributes['authFormRowGap'] ?? null ) ? $attributes['authFormRowGap'] : array();
		$form  = $r . ' #customer_login form.woocommerce-form-register:has(#reg_first_name):has(#reg_last_name)';
		$media = array(
			'desktop' => 'desktop',
			'tablet'  => 'tablet-only',
			'mobile'  => 'mobile',
		);
		$gap   = '';
		$css   = '';
		foreach ( $media as $device => $range ) {
			$own = $gaps[ $device ] ?? null;
			if ( null !== $own && '' !== $own ) {
				$gap = sgs_account_length_transform( $own );
			}
			if ( true !== ( $on[ $device ] ?? null ) ) {
				continue;
			}
			$css .= SGS_Breakpoints::media( $range ) . '{'
				. $form . '{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:' . ( '' !== $gap ? $gap : '1rem' ) . ';}'
				. $form . ' > *{grid-column:1/-1;}'
				. $form . ' > p:has(#reg_first_name),' . $form . ' > p:has(#reg_last_name){grid-column:auto;}'
				. '}';
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_account_cell_borders_css' ) ) {
	/**
	 * The block's own lines, frames and corners as CSS: each element's border goes through sgs_border_element_decls().
	 *
	 * A line or frame is the width the client set, solid, in the theme's border colour (no colour setting exists for them), so the
	 * colour default is that token; a literal zero width paints no border. The sidebar line exists only from 1024px, so only the
	 * desktop value of its setting is read.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_cell_borders_css( array $attributes, string $root_sel ): string {
		$attributes = sgs_account_border_attrs( $attributes );
		$r          = $root_sel . '.sgs-account';

		// The sidebar line sits inside the 1024px query, so only the assembler's desktop declarations print; a tablet or mobile width a
		// block saved before the setting became desktop-only is ignored, as it always was.
		$sidebar_sel    = $root_sel . '.sgs-account--desktop-sidebar nav.woocommerce-MyAccount-navigation';
		$sidebar_border = sgs_border_element_decls( $attributes, 'menuSidebar', $sidebar_sel, array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => false ) );
		$sidebar_css    = sgs_account_cell_border_rules(
			array_merge( $sidebar_border, array( 'tablet' => array(), 'mobile' => array() ) ),
			$sidebar_sel
		);

		// The tab row's line belongs to the tabs layout: from 1024px a sidebar menu shows its own line, or none.
		$tab_row_css = sgs_account_cell_border_rules(
			sgs_border_element_decls( $attributes, 'menuTabRow', $r . ' nav.woocommerce-MyAccount-navigation', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => false ) ),
			$r . ' nav.woocommerce-MyAccount-navigation'
		);
		if ( '' === $sidebar_css && '' !== $tab_row_css ) {
			$sidebar_css = $sidebar_sel . '{border:0;}';
		}

		$parts = array(
			array(
				sgs_border_element_decls( $attributes, 'authPair', $r . ' .sgs-account__wc > #customer_login.u-columns.col2-set', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => false ) ),
				$r . ' .sgs-account__wc > #customer_login.u-columns.col2-set',
			),
			array(
				sgs_border_element_decls( $attributes, 'authPairCell', $r . ' .sgs-account__wc > #customer_login.u-columns.col2-set > div', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => 'authPairCellRadius' ) ),
				$r . ' .sgs-account__wc > #customer_login.u-columns.col2-set > div',
			),
			array(
				sgs_border_element_decls( $attributes, 'resetForm', $r . ' .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => 'resetFormRadius' ) ),
				$r . ' .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword',
			),
			array(
				sgs_border_element_decls( $attributes, 'resetNotice', $root_sel . ':has(form.lost_reset_password) .woocommerce-error', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => false ) ),
				$root_sel . ':has(form.lost_reset_password) .woocommerce-error',
			),
			array(
				sgs_border_element_decls( $attributes, 'accountFieldset', $r . ' form.woocommerce-EditAccountForm fieldset', array( 'colour_default' => 'var(--wp--preset--color--border)', 'radius' => false ) ),
				$r . ' form.woocommerce-EditAccountForm fieldset',
			),
		);
		$css   = $tab_row_css;
		$css  .= '' !== $sidebar_css ? SGS_Breakpoints::media( 'desktop' ) . '{' . $sidebar_css . '}' : '';
		foreach ( $parts as $part ) {
			$css .= sgs_account_cell_border_rules( $part[0], $part[1] );
		}
		return $css . sgs_account_joined_pair_css( $attributes, $r );
	}
}

if ( ! function_exists( 'sgs_account_joined_pair_css' ) ) {
	/**
	 * The line between the sign-in and register cards where they are joined: a frame round the pair and a gap no wider than a line
	 * (1px to 4px) is one box with a divider, so the gap is painted in the frame's colour. The line is each card's own outline, so nothing
	 * beyond the cards is filled. Tabs show one card at a time and have no divider.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $r          Scoped root selector with `.sgs-account`.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_joined_pair_css( array $attributes, string $r ): string {
		$gap = $attributes['authPairGap'] ?? null;
		$gap = is_array( $gap ) ? (string) ( $gap['desktop'] ?? '' ) : (string) $gap;
		if ( ! preg_match( '/^([1-4])px$/', trim( $gap ), $m ) ) {
			return '';
		}
		$pair  = $r . ':not([data-auth-layout="tabs"]) .sgs-account__wc > #customer_login.u-columns.col2-set';
		$frame = sgs_border_element_decls(
			$attributes,
			'authPair',
			$pair,
			array(
				'radius' => false,
				'facts'  => true,
			)
		);
		if ( (float) ( $frame['facts']['edge'] ?? '' ) <= 0 ) {
			return '';
		}
		return $pair . ' > div{outline:' . $m[1] . 'px solid var(--wp--preset--color--border);}';
	}
}

if ( ! function_exists( 'sgs_account_cell_border_rules' ) ) {
	/**
	 * One element's assembled border as rules: the base declarations, each device's own, the assembler's complete rules and, when a
	 * focus pseudo-class is given, the hover colour paired with it.
	 *
	 * @param array<string,mixed> $border   The result of sgs_border_element_decls().
	 * @param string              $selector The element's selector.
	 * @param string              $focus    ':focus-visible' for an element that takes focus itself, ':focus-within' for a container; '' prints no hover.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_cell_border_rules( array $border, string $selector, string $focus = '' ): string {
		$css  = $border['base'] ? $selector . '{' . implode( ';', $border['base'] ) . ';}' : '';
		$css .= implode( '', $border['rules'] );
		$css .= sgs_emit_tier_decls(
			$selector,
			array(
				'tablet' => $border['tablet'],
				'mobile' => $border['mobile'],
			)
		);
		if ( '' !== $focus && $border['hover'] ) {
			$css .= sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), $focus );
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_account_cells_css' ) ) {
	/**
	 * Every setting row and type target of this file for one sgs/account instance.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   Scoped root selector.
	 * @return string CSS text (may be '').
	 */
	function sgs_account_cells_css( array $attributes, string $root_sel ): string {
		$tiered = sgs_object_attr_keys( 'sgs/account' );
		$r      = $root_sel . '.sgs-account';
		$ctx    = array(
			'@r'    => $r,
			'@root' => $root_sel,
		);
		$css    = array();
		foreach ( sgs_account_cell_rows() as $row ) {
			$row_css = sgs_account_cell_css( $row, $attributes, $ctx );
			if ( 'authFormRowGap' === $row[0] && '' !== $row_css ) {
				// WooCommerce's register form is a plain block, where `row-gap` does nothing: give it a grid to space.
				$css[] = $r . ' #customer_login form.woocommerce-form-register{display:grid;}';
			}
			$css[] = $row_css;
		}
		$css[] = sgs_account_cell_borders_css( $attributes, $root_sel );
		$css[] = sgs_fill_states_css( $r . ' .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword', $attributes, array( 'base' => 'resetFormBackground' ) );
		$css[] = sgs_account_name_row_css( $attributes, $r );
		$css[] = sgs_typography_css_rule( $attributes, 'authHeading', $r . ' #customer_login h2', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'loginRememberText', $r . ' .woocommerce-form-login__rememberme', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'lostPasswordRow', $r . ' .woocommerce-form-login .lost_password', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'privacyText', $r . ' .woocommerce-privacy-policy-text', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'resetErrorLine', $r . ' .sgs-account__reset-error', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'resetNoticeText', $root_sel . ':has(form.lost_reset_password) .woocommerce-error', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'addressSaveButton', $r . ' .sgs-account__wc form[method="post"] button[name="save_address"]', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'addressEditLink', $r . ' .woocommerce-Address-title a.edit', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'addressText', $r . ' .woocommerce-Address address', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'orderDetailBackLink', $r . ' .sgs-account__od-back', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'orderDetailPlacedLine', $r . ' .sgs-account__od-placed', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'orderDetailChatText', $r . ' .sgs-account__od-chat-text', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'orderDetailTotalValue', $r . ' .sgs-account__od-row--total > span:last-child', '', false, false, $tiered );
		$css[] = sgs_typography_css_rule( $attributes, 'orderDetailItemBrand', $r . ' .sgs-account__od-item-brand', '', false, false, $tiered );
		return implode( '', array_filter( $css ) );
	}
}
