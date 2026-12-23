<?php
/**
 * SGS > Shop settings: the shop-wide choices that belong to no single block.
 *
 * The checkboxes, each off by default:
 *
 * - `sgs_shop_hide_zero_decimals`: drop ".00" from whole-pound prices and savings on the shop's own pages
 *   ("£139", "Save £32"; £59.50 keeps its pennies, and emails, checkout and order views always show them). The
 *   option answers the plugin's `sgs_price_trim_zeros` and `sgs_saving_trim_zeros` filters
 *   (`includes/price-trim-zeros.php`, `includes/product-rrp.php`), so every price the shop draws follows it.
 * - `sgs_shop_separate_bag_lines`: each add to the bag makes a line of its own, where WooCommerce raises the quantity
 *   of a matching line. For a shop whose items are finished one by one (glasses that each take a prescription).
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

	/** The option behind the separate bag lines checkbox. */
	const OPTION_SEPARATE_LINES = 'sgs_shop_separate_bag_lines';

	/** Cart item data key that keeps a line apart: WooCommerce matches lines on their data, so a unique value never matches. */
	const LINE_KEY = 'sgs_separate_line';

	/**
	 * Wire the menu page, the settings and the filters that read them. The filters run on the front end too, so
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
		\add_filter( 'woocommerce_add_cart_item_data', array( __CLASS__, 'separate_added_line' ), 20, 3 );
		\add_filter( 'woocommerce_order_again_cart_item_data', array( __CLASS__, 'separate_reordered_line' ), 20, 2 );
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
	 * Register each option with its sanitiser.
	 *
	 * @return void
	 */
	public static function register_settings(): void {
		foreach ( array( self::OPTION_HIDE_ZERO, self::OPTION_SEPARATE_LINES ) as $option ) {
			\register_setting(
				self::GROUP_KEY,
				$option,
				array(
					'type'              => 'string',
					'default'           => '',
					'sanitize_callback' => array( __CLASS__, 'sanitise_flag' ),
				)
			);
		}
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
	 * Whether every add to the bag makes a line of its own.
	 *
	 * @return bool
	 */
	public static function separate_bag_lines(): bool {
		return (bool) \get_option( self::OPTION_SEPARATE_LINES, false );
	}

	/**
	 * Give an added item a line of its own.
	 *
	 * @param mixed $data         Cart item data.
	 * @param int   $product_id   Product id.
	 * @param int   $variation_id Variation id, 0 for none.
	 * @return array<string,mixed>
	 */
	public static function separate_added_line( $data, $product_id, $variation_id = 0 ): array {
		return self::with_line_key( (array) $data, (int) ( $variation_id ? $variation_id : $product_id ) );
	}

	/**
	 * Give each line of a repeated order a line of its own: WooCommerce keys the new bag by the item's data, so two
	 * matching lines would otherwise leave one.
	 *
	 * @param mixed  $data Cart item data.
	 * @param object $item The order's product line.
	 * @return array<string,mixed>
	 */
	public static function separate_reordered_line( $data, $item ): array {
		$variation_id = (int) $item->get_variation_id();
		return self::with_line_key( (array) $data, $variation_id ? $variation_id : (int) $item->get_product_id() );
	}

	/**
	 * The data with a unique line key while the switch is on. A product sold one per order keeps WooCommerce's own
	 * match, which is what refuses a second one.
	 *
	 * @param array<string,mixed> $data       Cart item data.
	 * @param int                 $product_id The product or variation being added.
	 * @return array<string,mixed>
	 */
	private static function with_line_key( array $data, int $product_id ): array {
		if ( ! self::separate_bag_lines() ) {
			return $data;
		}
		$product = \wc_get_product( $product_id );
		if ( $product && ! $product->is_sold_individually() ) {
			$data[ self::LINE_KEY ] = \wp_generate_uuid4();
		}
		return $data;
	}

	/**
	 * Print one checkbox row.
	 *
	 * @param string $option  Option name.
	 * @param string $heading Row heading.
	 * @param string $label   Checkbox label.
	 * @param string $help    Help text under it.
	 * @param bool   $checked Whether it is on.
	 * @return void
	 */
	private static function checkbox_row( string $option, string $heading, string $label, string $help, bool $checked ): void {
		$id = \str_replace( '_', '-', $option );
		echo '<tr><th scope="row">' . \esc_html( $heading ) . '</th><td>';
		echo '<label for="' . \esc_attr( $id ) . '"><input type="checkbox" id="' . \esc_attr( $id ) . '" name="' . \esc_attr( $option ) . '" value="1" aria-describedby="' . \esc_attr( $id ) . '-help"' . ( $checked ? ' checked' : '' ) . ' /> ';
		echo \esc_html( $label ) . '</label>';
		echo '<p class="description" id="' . \esc_attr( $id ) . '-help">' . \esc_html( $help ) . '</p></td></tr>';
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
		echo '<table class="form-table" role="presentation">';
		self::checkbox_row(
			self::OPTION_HIDE_ZERO,
			\__( 'Prices', 'sgs-blocks' ),
			\__( 'Hide ".00" on whole-pound prices and savings across the shop', 'sgs-blocks' ),
			\__( 'Shows "£139" and "Save £32" instead of "£139.00" and "Save £32.00". A price with pennies keeps them (£59.50), and emails, checkout and order views always show them.', 'sgs-blocks' ),
			self::hide_zero_decimals()
		);
		self::checkbox_row(
			self::OPTION_SEPARATE_LINES,
			\__( 'Bag', 'sgs-blocks' ),
			\__( 'Give every item added to the bag its own line', 'sgs-blocks' ),
			\__( 'Adding the same item twice shows two lines instead of one line with a quantity of 2, so each one can have its own details, such as a prescription.', 'sgs-blocks' ),
			self::separate_bag_lines()
		);
		echo '</table>';
		\submit_button();
		echo '</form></div>';
	}
}
