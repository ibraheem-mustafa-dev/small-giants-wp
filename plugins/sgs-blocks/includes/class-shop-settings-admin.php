<?php
/**
 * SGS > Shop settings: the shop-wide choices that belong to no single block.
 *
 * One checkbox today:
 *
 * - `sgs_shop_hide_zero_decimals`: drop ".00" from whole-pound prices and savings on the shop's own pages
 *   ("£139", "Save £32"; £59.50 keeps its pennies, and emails, checkout and order views always show them). The
 *   option answers the plugin's `sgs_price_trim_zeros` and `sgs_saving_trim_zeros` filters
 *   (`includes/price-trim-zeros.php`, `includes/product-rrp.php`), so every price the shop draws follows it.
 *
 * The page sits in the SGS menu beside Shop wording (`includes/cart-line-summary/`) and Add-on prices
 * (`includes/addon-price-list/`), so every SGS shop admin page is in one place. WooCommerce shop managers
 * (`manage_woocommerce`) edit it; the Settings API prints the nonce and `options.php` checks it on save.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Class Shop_Settings_Admin
 */
final class Shop_Settings_Admin {

	/** Capability gate, the same one WooCommerce's own settings screens use. */
	const CAP = 'manage_woocommerce';

	/** The admin page's own slug. */
	const PAGE_SLUG = 'sgs-shop-settings';

	/** Settings group (the nonce and allow-list name `settings_fields()` prints). */
	const GROUP_KEY = 'sgs_shop_settings';

	/** The option behind the whole-pound prices checkbox. */
	const OPTION_HIDE_ZERO = 'sgs_shop_hide_zero_decimals';

	/**
	 * Wire the menu page, the setting and the two filters that read it. The filters run on the front end too, so
	 * this is called on every request.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'admin_menu', array( __CLASS__, 'add_menu_page' ) );
		\add_action( 'admin_init', array( __CLASS__, 'register_settings' ) );
		\add_filter( 'option_page_capability_' . self::GROUP_KEY, array( __CLASS__, 'settings_capability' ) );
		\add_filter( 'sgs_price_trim_zeros', array( __CLASS__, 'hide_zero_decimals' ) );
		\add_filter( 'sgs_saving_trim_zeros', array( __CLASS__, 'hide_zero_decimals' ) );
	}

	/**
	 * Add SGS > Shop settings.
	 *
	 * @return void
	 */
	public static function add_menu_page(): void {
		\add_submenu_page(
			Sgs_Admin_Menu::MENU_SLUG,
			\__( 'Shop settings', 'sgs-blocks' ),
			\__( 'Shop settings', 'sgs-blocks' ),
			self::CAP,
			self::PAGE_SLUG,
			array( __CLASS__, 'render_page' )
		);
	}

	/**
	 * Register the option with its sanitiser.
	 *
	 * @return void
	 */
	public static function register_settings(): void {
		\register_setting(
			self::GROUP_KEY,
			self::OPTION_HIDE_ZERO,
			array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => array( __CLASS__, 'sanitise_flag' ),
			)
		);
	}

	/**
	 * The capability `options.php` demands before it saves this group (WordPress defaults to `manage_options`).
	 *
	 * @return string
	 */
	public static function settings_capability(): string {
		return self::CAP;
	}

	/**
	 * A checkbox as `1` or nothing.
	 *
	 * @param mixed $value Submitted value.
	 * @return string
	 */
	public static function sanitise_flag( $value ): string {
		return ( \is_scalar( $value ) && ! \in_array( \strtolower( (string) $value ), array( '', '0', 'false', 'no', 'off' ), true ) ) ? '1' : '';
	}

	/**
	 * Whether the site drops ".00" from whole-pound prices and savings. The value of both `sgs_price_trim_zeros` and
	 * `sgs_saving_trim_zeros`.
	 *
	 * @return bool
	 */
	public static function hide_zero_decimals(): bool {
		return (bool) \get_option( self::OPTION_HIDE_ZERO, false );
	}

	/**
	 * Print the settings page.
	 *
	 * @return void
	 */
	public static function render_page(): void {
		if ( ! \current_user_can( self::CAP ) ) {
			\wp_die( \esc_html__( 'You do not have permission to manage shop settings.', 'sgs-blocks' ), '', array( 'response' => 403 ) );
		}

		echo '<div class="wrap"><h1>' . \esc_html__( 'Shop settings', 'sgs-blocks' ) . '</h1>';
		echo '<form method="post" action="options.php">';
		\settings_fields( self::GROUP_KEY );
		echo '<table class="form-table" role="presentation"><tr>';
		echo '<th scope="row">' . \esc_html__( 'Prices', 'sgs-blocks' ) . '</th><td>';
		echo '<label for="sgs-shop-hide-zero-decimals"><input type="checkbox" id="sgs-shop-hide-zero-decimals" name="' . \esc_attr( self::OPTION_HIDE_ZERO ) . '" value="1" aria-describedby="sgs-shop-hide-zero-decimals-help"' . ( self::hide_zero_decimals() ? ' checked' : '' ) . ' /> ';
		echo \esc_html__( 'Hide ".00" on whole-pound prices and savings across the shop', 'sgs-blocks' ) . '</label>';
		echo '<p class="description" id="sgs-shop-hide-zero-decimals-help">' . \esc_html__( 'Shows "£139" and "Save £32" instead of "£139.00" and "Save £32.00". A price with pennies keeps them (£59.50), and emails, checkout and order views always show them.', 'sgs-blocks' ) . '</p>';
		echo '</td></tr></table>';
		\submit_button();
		echo '</form></div>';
	}
}
