<?php
/**
 * Standalone test: errors under the fields of sgs/account's forms (includes/account/class-account-field-errors.php). A queued WooCommerce message about one
 * box prints under that box, in the block's words where it has them; any other message stays in the bar, and none is ever lost.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-account-field-errors-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
class WP_Error { private $c; private $m; public function __construct( $c = '', $m = '' ) { $this->c = $c; $this->m = $m; } public function get_error_code() { return $this->c; } public function get_error_message() { return $this->m; } }
$GLOBALS['notices'] = array();
$GLOBALS['edit']    = '';
$GLOBALS['in']      = false;
function wc_get_notices() { return $GLOBALS['notices']; }
function wc_set_notices( $n ) { $GLOBALS['notices'] = $n; }
function wc_kses_notice( $m ) { return $m; }
function wc_print_notice( $m, $t, $d, $r ) { return '<ul class="bar">' . $m . '</ul>'; }
function get_query_var( $v ) { return 'edit-address' === $v ? $GLOBALS['edit'] : ''; }
function is_user_logged_in() { return $GLOBALS['in']; }
require dirname( __DIR__, 2 ) . '/scripts/qa/lib/wp-stubs.php';
$root = dirname( __DIR__, 2 ) . '/includes/account';
require $root . '/helpers-account-defaults.php';
require $root . '/class-account-strings.php';
require $root . '/class-account-field-errors.php';
use SGS\Blocks\Account_Field_Errors as E;

$failures = 0;
function ok( bool $c, string $l ): void { global $failures; echo ( $c ? 'PASS ' : 'FAIL ' ) . $l . "\n"; $c || ++$failures; }
$on    = array( 'fieldErrorsInline' => true );
$queue = static function ( ...$errors ): void {
	$GLOBALS['notices'] = array( 'error' => array_map( static fn( $e ): array => is_array( $e ) ? $e : array( 'notice' => $e, 'data' => array() ), $errors ), 'success' => array( array( 'notice' => 'Saved', 'data' => array() ) ) );
};
$field = static fn( string $id ): string => '<p><label for="' . $id . '">x</label><input type="text" id="' . $id . '" value="a" /></p>';

$queue( 'Please provide a valid email address.' );
E::take( array() );
ok( 1 === count( $GLOBALS['notices']['error'] ) && '' === E::words_json( array() ), 'negative control: with the setting off nothing moves and no words print' );

E::take( $on );
ok( ! isset( $GLOBALS['notices']['error'] ) && isset( $GLOBALS['notices']['success'] ), 'a message about one box leaves the bar, and other kinds of message stay' );
$html = E::apply( $field( 'reg_email' ) );
ok( false !== strpos( $html, '<span class="sgs-account__reset-error sgs-account__reset-error--field" id="reg_email-error">Enter an email address like name@example.com</span></p>' ), 'it prints straight after its box, in the block\'s words' );
ok( 1 === preg_match( '#<input[^>]*aria-describedby="reg_email-error"[^>]*aria-invalid="true"\s*/?>#', $html ), 'the box is marked wrong and described by the line' );
ok( $field( 'reg_email' ) === E::apply( $field( 'reg_email' ) ), 'a line prints once' );

$queue( 'Something is broken.', 'Something is broken.' );
E::take( $on );
ok( 1 === count( $GLOBALS['notices']['error'] ), 'a message about no one box stays in the bar, once' );
$queue( 'New passwords do not match.' );
E::take( $on );
ok( '<ul class="bar">New passwords do not match.</ul><form></form>' === E::apply( '<form></form>' ), 'a message whose box this view does not print goes back to a bar' );
$queue( 'New passwords do not match.' );
E::take( $on, true );
ok( 1 === count( $GLOBALS['notices']['error'] ), 'the reset form that prints its own errors keeps them' );

$queue( array( 'notice' => '<strong>First name</strong> is a required field.', 'data' => array( 'id' => 'billing_first_name' ) ) );
E::take( $on );
ok( false !== strpos( E::apply( $field( 'billing_first_name' ) ), '>Enter your first name</span>' ), 'a required box WooCommerce names says so in the block\'s words' );
$GLOBALS['edit'] = 'shipping';
$queue( 'Please enter a valid postcode / ZIP.' );
E::take( $on );
ok( false !== strpos( E::apply( $field( 'shipping_postcode' ) ), 'id="shipping_postcode-error"' ), 'a postcode message goes to the open address form\'s box' );

E::remember_sign_in( 'ann', new WP_Error( 'incorrect_password', '<strong>Error:</strong> The password you entered for ann is incorrect. <a href="/lost">Lost your password?</a>' ) );
$queue( '<strong>Error:</strong> The password you entered for ann is incorrect. <a href="/lost">Lost your password?</a>' );
E::take( $on );
$html = E::apply( $field( 'username' ) . '<span class="password-input"><input type="password" id="password"></span>' );
ok( false !== strpos( $html, 'id="password-error">The password you entered for ann is incorrect. <a href="/lost">' ) && false !== strpos( $html, 'aria-describedby="password-error"' ) && false === strpos( $html, 'username-error' ), 'a wrong password is told by WordPress\'s error code and prints under the password, with no "Error:"' );

$words = json_decode( E::words_json( $on ), true );
ok( 'Enter your {field}' === $words['required'] && '' === $words['short'] && '' === $words['details'] && 'current password' === $words['names']['password_current'], 'the script gets the words the server uses' );
\SGS\Blocks\Account_Strings::begin( array( 'strings' => array( 'errorRequired' => 'We need your {field}', 'errorAddress' => 'Fill in the lot' ) ) );
$words = json_decode( E::words_json( $on ), true );
\SGS\Blocks\Account_Strings::end();
ok( 'We need your {field}' === $words['required'] && 'Fill in the lot' === $words['address'], 'the client\'s own wording wins' );

$declared = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/account/block.json' ), true )['attributes'];
ok( true === ( $declared['fieldErrorsInline']['default'] ?? null ) && true === ( $declared['resetErrorsInline']['default'] ?? null ), 'both error switches start on, so an account block that saved no choice writes each message under its box' );
$queue( 'Please provide a valid email address.' );
E::take( array( 'fieldErrorsInline' => false ) );
ok( 1 === count( $GLOBALS['notices']['error'] ) && '' === E::words_json( array( 'fieldErrorsInline' => false ) ), 'a site that saved the switch off keeps the browser\'s pop-up and the message bar' );
exit( $failures ? 1 : 0 );
