<?php
/**
 * Whole-pound prices: "£139", not "£139.00", across the shop's own pages.
 *
 * When the `sgs_price_trim_zeros` filter returns true (SGS > Shop settings, "Hide .00
 * on whole-pound prices and savings", read by `Shop_Settings_Admin::hide_zero_decimals()`), WooCommerce's own
 * `woocommerce_price_trim_zeros` is switched on for every price the shop
 * formats through wc_price(): product page, product cards, live search, pack
 * pricing and the lens pop-up (choice-flow seeds the same filter into its
 * script). A price with pennies keeps them (£59.50), since wc_trim_zeros()
 * strips the decimals only when they are all zero.
 *
 * Pennies stay on order records: admin screens and the AJAX/REST calls they
 * send, scheduled jobs (which build alert emails), every WooCommerce email
 * (HTML and plain, whatever request sends it), the checkout page with its
 * order-received endpoint, and the account's order views.
 *
 * Prices formatted in the browser follow the same switch: the product card
 * through its Interactivity context (`trimZeros`), the bag and wishlist panel
 * through the `sgs-trim-zeros` body class. Their symbol side and thousand and
 * decimal marks come from `sgs_currency_format()` or the Store API totals.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_currency_format' ) ) {
	/**
	 * The shop's currency format for prices written in the browser, in the
	 * shape of the Store API's `currency_*` fields, which
	 * `shared/cart-live/money.js::formatMoney` reads.
	 *
	 * @return array{currency_minor_unit:int,currency_decimal_separator:string,currency_thousand_separator:string,currency_prefix:string,currency_suffix:string}
	 */
	function sgs_currency_format(): array {
		$symbol   = function_exists( 'get_woocommerce_currency_symbol' ) ? html_entity_decode( (string) get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' ) : '£';
		$position = (string) get_option( 'woocommerce_currency_pos', 'left' );
		$prefixes = array(
			'left'       => $symbol,
			'left_space' => $symbol . ' ',
		);
		$suffixes = array(
			'right'       => $symbol,
			'right_space' => ' ' . $symbol,
		);
		return array(
			'currency_minor_unit'         => function_exists( 'wc_get_price_decimals' ) ? (int) wc_get_price_decimals() : 2,
			'currency_decimal_separator'  => function_exists( 'wc_get_price_decimal_separator' ) ? wc_get_price_decimal_separator() : '.',
			'currency_thousand_separator' => function_exists( 'wc_get_price_thousand_separator' ) ? wc_get_price_thousand_separator() : ',',
			'currency_prefix'             => $prefixes[ $position ] ?? ( isset( $suffixes[ $position ] ) ? '' : $symbol ),
			'currency_suffix'             => $suffixes[ $position ] ?? '',
		);
	}
}

if ( ! function_exists( 'sgs_currency_format_context' ) ) {
	/**
	 * The `currency` entry for a card context that already carries `currencySymbol` and `decimals`: empty for a shop
	 * with the symbol straight before the amount, "." for decimals and "," for thousands, which is what the scripts
	 * assume without it.
	 *
	 * @return array{currency?:array}
	 */
	function sgs_currency_format_context(): array {
		$format = sgs_currency_format();
		$usual  = '' !== $format['currency_prefix'] && rtrim( $format['currency_prefix'] ) === $format['currency_prefix']
			&& '.' === $format['currency_decimal_separator'] && ',' === $format['currency_thousand_separator'];
		return $usual ? array() : array( 'currency' => $format );
	}
}

if ( ! function_exists( 'sgs_price_trim_zeros_enabled' ) ) {
	/**
	 * Whether the site drops ".00" from whole-pound prices.
	 *
	 * @return bool
	 */
	function sgs_price_trim_zeros_enabled(): bool {
		/**
		 * Whether whole-pound prices drop ".00" on the shop's own pages.
		 *
		 * @param bool $trim Default false.
		 */
		return (bool) apply_filters( 'sgs_price_trim_zeros', false );
	}
}

if ( ! function_exists( 'sgs_price_trim_email_depth' ) ) {
	/**
	 * Track how deep the current render is inside an email template.
	 *
	 * Every WooCommerce email renders through wc_get_template() with a
	 * template name under `emails/`, so the before/after template-part
	 * actions bracket all of its prices.
	 *
	 * @param int|null $delta +1 on entering, -1 on leaving, null to read.
	 * @return int Current depth.
	 */
	function sgs_price_trim_email_depth( $delta = null ): int {
		static $depth = 0;
		if ( null !== $delta ) {
			$depth = max( 0, $depth + (int) $delta );
		}
		return $depth;
	}
}

if ( ! function_exists( 'sgs_price_trim_enter_template' ) ) {
	/**
	 * Count entry into an email template part.
	 *
	 * @param string $template_name Template name relative to the templates dir.
	 */
	function sgs_price_trim_enter_template( $template_name ) {
		if ( is_string( $template_name ) && 0 === strpos( $template_name, 'emails/' ) ) {
			sgs_price_trim_email_depth( 1 );
		}
	}
	add_action( 'woocommerce_before_template_part', 'sgs_price_trim_enter_template' );
}

if ( ! function_exists( 'sgs_price_trim_leave_template' ) ) {
	/**
	 * Count exit from an email template part.
	 *
	 * @param string $template_name Template name relative to the templates dir.
	 */
	function sgs_price_trim_leave_template( $template_name ) {
		if ( is_string( $template_name ) && 0 === strpos( $template_name, 'emails/' ) ) {
			sgs_price_trim_email_depth( -1 );
		}
	}
	add_action( 'woocommerce_after_template_part', 'sgs_price_trim_leave_template' );
}

if ( ! function_exists( 'sgs_price_trim_from_admin_screen' ) ) {
	/**
	 * Whether an AJAX or REST request was sent from an admin screen (an order edit,
	 * an editor preview), where prices keep their pennies. is_admin() is true for
	 * every admin-ajax.php call, front end included, so the referer decides; a
	 * request with no referer keeps pennies.
	 *
	 * @return bool
	 */
	function sgs_price_trim_from_admin_screen(): bool {
		$is_rest = defined( 'REST_REQUEST' ) && REST_REQUEST;
		if ( ! wp_doing_ajax() && ! $is_rest ) {
			return false;
		}
		$referer = (string) wp_get_raw_referer();
		if ( '' === $referer ) {
			return wp_doing_ajax() && is_admin();
		}
		return 0 === strpos( $referer, admin_url() );
	}
}

if ( ! function_exists( 'sgs_price_trim_body_class' ) ) {
	/**
	 * Page-wide flag for prices formatted in the browser (the bag, the wishlist
	 * panel): `sgs-trim-zeros` on <body> when this page drops ".00".
	 *
	 * @param array $classes Body classes.
	 * @return array
	 */
	function sgs_price_trim_body_class( $classes ) {
		if ( sgs_price_trim_zeros_applies() ) {
			$classes[] = 'sgs-trim-zeros';
		}
		return $classes;
	}
	add_filter( 'body_class', 'sgs_price_trim_body_class' );
}

if ( ! function_exists( 'sgs_price_trim_zeros_applies' ) ) {
	/**
	 * Whether a price formatted right now should drop ".00".
	 *
	 * @return bool
	 */
	function sgs_price_trim_zeros_applies(): bool {
		if ( ! sgs_price_trim_zeros_enabled() ) {
			return false;
		}
		if ( is_admin() && ! wp_doing_ajax() ) {
			return false;
		}
		// Scheduled jobs build emails and stored text (e.g. the wishlist price-drop alert).
		if ( wp_doing_cron() ) {
			return false;
		}
		if ( sgs_price_trim_from_admin_screen() ) {
			return false;
		}
		if ( sgs_price_trim_email_depth() > 0 ) {
			return false;
		}
		if ( function_exists( 'is_checkout' ) && is_checkout() ) {
			return false;
		}
		if ( function_exists( 'is_wc_endpoint_url' ) && ( is_wc_endpoint_url( 'view-order' ) || is_wc_endpoint_url( 'orders' ) ) ) {
			return false;
		}
		return true;
	}
}

if ( ! function_exists( 'sgs_price_trim_zeros_filter' ) ) {
	/**
	 * Switch WooCommerce's trim on where the shop's own prices render.
	 *
	 * @param bool $trim Whether WooCommerce already trims.
	 * @return bool
	 */
	function sgs_price_trim_zeros_filter( $trim ) {
		return $trim || sgs_price_trim_zeros_applies();
	}
	add_filter( 'woocommerce_price_trim_zeros', 'sgs_price_trim_zeros_filter' );
}
