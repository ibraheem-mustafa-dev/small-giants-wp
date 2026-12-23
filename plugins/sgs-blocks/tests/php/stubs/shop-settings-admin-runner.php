<?php
/**
 * Test scaffolding: runs SGS > Shop settings, Shop wording and Add-on prices against recording WordPress doubles in a
 * fresh process and prints what they did as JSON. State: the SGS_T_STATE environment variable (JSON: `can` bool,
 * `option` value of sgs_shop_hide_zero_decimals, `lines` value of sgs_shop_separate_bag_lines, `scenario` name). Nothing here
 * is shipped.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

define( 'ABSPATH', __DIR__ . '/' );

$GLOBALS['sgs_t'] = json_decode( (string) getenv( 'SGS_T_STATE' ), true ) ?: array();
$GLOBALS['sgs_t'] += array( 'can' => true, 'option' => false, 'lines' => false, 'scenario' => 'register' );
$GLOBALS['sgs_t_log'] = array( 'actions' => array(), 'filters' => array(), 'submenus' => array(), 'settings' => array(), 'fields' => array(), 'died' => null );

class Sgs_T_Die extends RuntimeException {}

function add_action( $tag, $cb, $priority = 10, $args = 1 ) { $GLOBALS['sgs_t_log']['actions'][] = array( $tag, $cb ); return true; }
function add_filter( $tag, $cb, $priority = 10, $args = 1 ) { $GLOBALS['sgs_t_log']['filters'][] = array( $tag, $cb ); return true; }
function add_submenu_page( $parent, $page_title, $menu_title, $cap, $slug, $cb = '' ) {
	$GLOBALS['sgs_t_log']['submenus'][] = compact( 'parent', 'menu_title', 'cap', 'slug' ) + array( 'callback' => is_array( $cb ) ? $cb[1] : $cb );
	return 'hook';
}
function register_setting( $group, $option, $args = array() ) {
	$GLOBALS['sgs_t_log']['settings'][] = array( 'group' => $group, 'option' => $option, 'type' => $args['type'] ?? null, 'sanitize' => is_array( $args['sanitize_callback'] ?? null ) ? $args['sanitize_callback'][1] : null );
}
function settings_fields( $group ) { $GLOBALS['sgs_t_log']['fields'][] = $group; echo '<input type="hidden" name="option_page" value="' . $group . '" /><!--nonce:' . $group . '-options-->'; }
function submit_button() { echo '<p class="submit">submit</p>'; }
function current_user_can( $cap ) { $GLOBALS['sgs_t_log']['cap_asked'][] = $cap; return (bool) $GLOBALS['sgs_t']['can']; }
function get_option( $name, $default = false ) { return array( 'sgs_shop_hide_zero_decimals' => $GLOBALS['sgs_t']['option'], 'sgs_shop_separate_bag_lines' => $GLOBALS['sgs_t']['lines'] )[ $name ] ?? $default; }
function wp_generate_uuid4() { static $n = 0; return 'uuid-' . ( ++$n ); }
// Product 7 is sold one per order; 0 is no product.
function wc_get_product( $id ) { return $id ? new class( $id ) { public function __construct( private int $id ) {} public function is_sold_individually(): bool { return 7 === $this->id; } } : false; }
function wp_die( $message = '', $title = '', $args = array() ) { $GLOBALS['sgs_t_log']['died'] = array( 'message' => (string) $message, 'response' => $args['response'] ?? null ); throw new Sgs_T_Die(); }
function apply_filters( $tag, $value ) {
	foreach ( $GLOBALS['sgs_t_log']['filters'] as $f ) {
		if ( $f[0] === $tag ) {
			$value = call_user_func( $f[1], $value );
		}
	}
	return $value;
}
function is_admin() { return false; }
function wp_doing_ajax() { return false; }
function wp_doing_cron() { return false; }
function wp_get_raw_referer() { return ''; }
function admin_url( $p = '' ) { return 'https://shop.test/wp-admin/' . $p; }
function __( $t, $d = '' ) { return $t; }
function esc_html__( $t, $d = '' ) { return htmlspecialchars( $t, ENT_QUOTES ); }
function esc_html( $t ) { return htmlspecialchars( (string) $t, ENT_QUOTES ); }
function esc_attr( $t ) { return htmlspecialchars( (string) $t, ENT_QUOTES ); }

require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-admin-menu.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-shop-settings-admin.php';
require_once dirname( __DIR__, 3 ) . '/includes/cart-line-summary/class-cart-line-summary-admin.php';
require_once dirname( __DIR__, 3 ) . '/includes/addon-price-list/class-addon-price-list-admin.php';

use SGS\Blocks\Shop_Settings_Admin;
use SGS\Blocks\Cart_Line_Summary_Admin;
use SGS\Blocks\Addon_Price_List_Admin;

$out = array();
switch ( $GLOBALS['sgs_t']['scenario'] ) {
	case 'register':
		Shop_Settings_Admin::register();
		foreach ( $GLOBALS['sgs_t_log']['actions'] as $a ) {
			if ( 'admin_menu' === $a[0] || 'admin_init' === $a[0] ) {
				call_user_func( $a[1] );
			}
		}
		Cart_Line_Summary_Admin::add_menu_page();
		Addon_Price_List_Admin::add_menu_page();
		$out = array(
			'menuSlug'   => SGS\Blocks\Sgs_Admin_Menu::MENU_SLUG,
			'hookTags'   => array_merge( array_column( $GLOBALS['sgs_t_log']['actions'], 0 ), array_column( $GLOBALS['sgs_t_log']['filters'], 0 ) ),
			'consts'     => array( Shop_Settings_Admin::PAGE_SLUG, Shop_Settings_Admin::GROUP_KEY, Shop_Settings_Admin::CAP, Cart_Line_Summary_Admin::PAGE_SLUG, Addon_Price_List_Admin::PAGE_SLUG ),
			'capFilter'  => Shop_Settings_Admin::settings_capability(),
		);
		break;
	case 'sanitise':
		$out = array();
		foreach ( array( '1', 'on', 'yes', 1, true, '0', '', 'false', 'no', 'off', null, array( 'x' ) ) as $v ) {
			$out[ json_encode( $v ) ] = Shop_Settings_Admin::sanitise_flag( $v );
		}
		break;
	case 'page':
		ob_start();
		try {
			Shop_Settings_Admin::render_page();
		} catch ( Sgs_T_Die $e ) {
		}
		$out = array( 'html' => ob_get_clean() );
		break;
	case 'formatter':
		// The shop's own price formatting: WooCommerce asks `woocommerce_price_trim_zeros` through the real
		// price-trim-zeros.php, which asks `sgs_price_trim_zeros`; the saving text asks `sgs_saving_trim_zeros`.
		Shop_Settings_Admin::register();
		require_once dirname( __DIR__, 3 ) . '/includes/price-trim-zeros.php';
		$out = array(
			'enabled'   => sgs_price_trim_zeros_enabled(),
			'applies'   => sgs_price_trim_zeros_applies(),
			'wcTrim'    => apply_filters( 'woocommerce_price_trim_zeros', false ),
			'bodyClass' => apply_filters( 'body_class', array() ),
			'saving'    => apply_filters( 'sgs_saving_trim_zeros', false ),
		);
		break;
	case 'lines':
		Shop_Settings_Admin::register();
		$tags = array_column( $GLOBALS['sgs_t_log']['filters'], 1, 0 );
		$add  = $tags['woocommerce_add_cart_item_data'];
		$item = static fn( int $p, int $v ) => new class( $p, $v ) { public function __construct( private int $p, private int $v ) {} public function get_product_id(): int { return $this->p; } public function get_variation_id(): int { return $this->v; } };
		$again = $tags['woocommerce_order_again_cart_item_data'];
		$out  = array(
			'first'   => $add( array( 'sgs_picks' => 'a' ), 5, 0 ),
			'second'  => $add( array( 'sgs_picks' => 'a' ), 5, 0 ),
			'single'  => $add( array(), 7, 0 ),
			'singleV' => $add( array(), 5, 7 ),
			'again1'  => $again( array(), $item( 5, 6 ) ),
			'again2'  => $again( array(), $item( 5, 6 ) ),
			'again7'  => $again( array(), $item( 7, 0 ) ),
		);
		break;
	case 'filters':
		Shop_Settings_Admin::register();
		$out = array();
		foreach ( $GLOBALS['sgs_t_log']['filters'] as $f ) {
			if ( in_array( $f[0], array( 'sgs_price_trim_zeros', 'sgs_saving_trim_zeros' ), true ) ) {
				$out[ $f[0] ] = call_user_func( $f[1], false );
			}
		}
		break;
}
echo json_encode( array( 'out' => $out ) + $GLOBALS['sgs_t_log'] );
