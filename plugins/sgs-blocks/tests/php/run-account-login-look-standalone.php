<?php
/**
 * Child process for AccountLoginRememberRowTest and the account-login-row-wrap check: prints the sign-in form look CSS for the loginLinkPlacement given as the first argument (remember-row by default).
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable
$base = dirname( __DIR__, 2 );
define( 'ABSPATH', $base . '/' );
define( 'SGS_BLOCKS_PATH', ABSPATH );
require $base . '/scripts/qa/lib/wp-stubs.php';
require $base . '/includes/render-helpers.php';
if ( ! function_exists( 'esc_url_raw' ) ) { function esc_url_raw( $u ) { return (string) $u; } }
if ( ! function_exists( 'esc_url' ) ) { function esc_url( $u ) { return (string) $u; } }
if ( ! function_exists( 'add_filter' ) ) { function add_filter() {} }
if ( ! function_exists( 'add_action' ) ) { function add_action() {} }
require_once $base . '/includes/account/helpers-account-look-css.php';
echo sgs_account_login_look_css( array( 'loginLinkPlacement' => $argv[1] ?? 'remember-row' ), '.x' );
