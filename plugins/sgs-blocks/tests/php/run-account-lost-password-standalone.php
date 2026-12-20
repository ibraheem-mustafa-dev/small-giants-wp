<?php
/**
 * Standalone test: the lost-password views of sgs/account. The `{email}` token shows the address this visitor typed, the Back
 * link prints in the one place its setting names, the view sits in the sign-in card only on the sign-in page's layout, and the
 * view's width and fill settings reach the form.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-account-lost-password-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
$GLOBALS['nonce_ok'] = true;
class Session { public $d = array(); public $started = false; public function has_session() { return $this->started; } public function set_customer_session_cookie( $v ) { $this->started = $v; } public function set( $k, $v ) { $this->d[ $k ] = $v; } public function get( $k, $f = null ) { return $this->d[ $k ] ?? $f; } }
$GLOBALS['wc'] = (object) array( 'session' => new Session() );
function WC() { return $GLOBALS['wc']; }
function wp_verify_nonce( $n, $a ) { return $GLOBALS['nonce_ok'] && 'lost_password' === $a; }
function wp_unslash( $v ) { return $v; }
function is_email( $e ) { return filter_var( $e, FILTER_VALIDATE_EMAIL ) ?: false; }
function sanitize_email( $e ) { return (string) filter_var( trim( $e ), FILTER_SANITIZE_EMAIL ); }
function is_user_logged_in() { return false; }
function wp_get_current_user() { return (object) array( 'first_name' => '', 'display_name' => '', 'user_email' => '' ); }
function wc_get_page_permalink( $p ) { return 'https://example.test/my-account/'; }
function wp_lostpassword_url() { return '/lost/'; }
require dirname( __DIR__, 2 ) . '/scripts/qa/lib/wp-stubs.php';
$root = dirname( __DIR__, 2 ) . '/includes';
require $root . '/account/helpers-account-header.php';
require $root . '/account/helpers-account-look-css.php';
require $root . '/account/helpers-account-cells-css.php';
use SGS\Blocks\Account_Lost_Password as L;

$failures = 0;
function ok( bool $c, string $l ): void { global $failures; echo ( $c ? 'PASS ' : 'FAIL ' ) . $l . "\n"; $c || ++$failures; }
$post = static function ( string $typed ): void { $_POST = array( 'wc_reset_password' => 'true', 'user_login' => $typed, 'woocommerce-lost-password-nonce' => 'n' ); L::remember_email(); };
$sent = array( 'headerLostSentTitle' => 'Check your inbox', 'headerLostSentIntro' => 'A link for {email} is on its way.' );

ok( false !== strpos( sgs_account_header_html( $sent, 'lost-sent' ), 'A link for your email address is on its way.' ), 'with no address on file the token reads as plain words' );
$GLOBALS['nonce_ok'] = false;
$post( 'reader@example.com' );
ok( '' === L::requested_email(), 'a request with a bad nonce stores nothing' );
$GLOBALS['nonce_ok'] = true;
$post( 'reader@example.com' );
ok( 'reader@example.com' === L::requested_email() && WC()->session->started, 'the typed address is kept in the visitor\'s own session' );
ok( false !== strpos( sgs_account_header_html( $sent, 'lost-sent' ), 'A link for reader@example.com is on its way.' ), 'the confirmation shows it' );
ok( false !== strpos( sgs_account_header_html( array( 'headerLostTitle' => 'Reset {email}' ), 'lost' ), 'Reset {email}' ), 'the request view fills no token' );
$post( 'a-username' );
ok( '' === L::requested_email(), 'a username clears the earlier address' );

$back = array( 'headerLostBackLabel' => 'Back' );
ok( '' !== sgs_account_lost_back_html( $back, 'lost' ) && '' === sgs_account_lost_back_html( $back, 'lost', 'above-title' ), 'the Back link sits under the form by default' );
$back['headerLostBackPlacement'] = 'above-title';
ok( '' === sgs_account_lost_back_html( $back, 'lost' ) && false !== strpos( sgs_account_lost_back_html( $back, 'lost', 'above-title' ), 'sgs-account__header-backline--above' ), 'or above the title' );
$again = array( 'headerLostBackLabel' => 'Back', 'headerLostBackPlacement' => 'above-title', 'headerLostSentAgainLabel' => 'No <mail>?' );
ok( '' === sgs_account_lost_back_html( $again, 'lost-sent', 'above-title' ) && false !== strpos( sgs_account_lost_back_html( $again, 'lost-sent' ), 'sgs-account__header-back--again" href="/lost/">No &lt;mail&gt;?</a>' ), 'a try-again link takes the back link\'s place on the email-sent view, under the message, and leads to the form that asks for the email' );
ok( false !== strpos( sgs_account_lost_back_html( $again, 'lost', 'above-title' ), '>Back</a>' ) && '' === sgs_account_lost_back_html( $again, 'lost' ), 'and leaves the request view alone' );

ok( ! L::in_card( 'lost', 'tabs' ), 'a lost-password view at its usual place is in no card' );
L::$on_sign_in_page = true;
ok( L::in_card( 'lost', 'tabs' ) && L::in_card( 'lost-sent', 'tabs' ) && ! L::in_card( 'lost', 'side-by-side' ) && ! L::in_card( 'signin', 'tabs' ), 'on the sign-in page\'s layout it sits in the tabs card, and only there' );
$render = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/account/render.php' );
ok( (bool) preg_match( '/if \( [^)]*\$in_card[^)]*\) \{\s*\$scoped_css\[\] = sgs_account_auth_card_css\(/', $render ), 'and the card there prints the card\'s own look, as it does round the forms' );

$css = sgs_account_cells_css( array( 'resetFormMaxWidth' => array( 'desktop' => '480px' ), 'resetFormBackground' => 'transparent' ), '.u' );
ok( false !== strpos( $css, '.u.sgs-account--lost' ) && false !== strpos( $css, 'form.lost_reset_password.woocommerce-ResetPassword{max-width:480px' ), 'the width caps the whole view and the form in it' );
ok( (bool) preg_match( '/ResetPassword\{background(-color)?:transparent/', $css ), 'the form takes its own fill' );
ok( false === strpos( sgs_account_cells_css( array(), '.u' ), 'lost' ), 'an unset block prints no rule for the view' );

$icon = $sent + array( 'headerLostSentIcon' => 'mail', 'headerLostSentIconBackground' => '#ffd' );
$html = sgs_account_header_html( $icon, 'lost-sent' );
ok( 1 === preg_match( '#<div class="sgs-account__header-main"><p class="sgs-account__header-mark"><span class="[^"]*sgs-account__button-icon[^"]*"[^>]*aria-hidden="true"#', $html ), 'the picture above the link-sent heading prints first, as decoration' );
ok( false === strpos( sgs_account_header_html( $icon + array( 'headerLostTitle' => 'Lost it?' ), 'lost' ), 'header-mark' ) && false === strpos( sgs_account_header_html( $sent, 'lost-sent' ), 'header-mark' ), 'on that view only, and only when one is chosen' );
$css = implode( '', (array) sgs_account_header_css( $icon + array( 'headerLostSentIconSize' => array( 'desktop' => 36 ), 'headerLostSentIconShapeSize' => array( 'desktop' => 84, 'mobile' => 64 ) ), '.u' ) );
ok( false !== strpos( $css, '--sgs-btn-icon-size:36px' ) && false !== strpos( $css, '--sgs-btn-icon-shape-size:84px' ) && false !== strpos( $css, '--sgs-btn-icon-shape-size:64px' ) && false !== strpos( $css, 'background-color:#ffd' ), 'its sizes and circle fill print' );
exit( $failures ? 1 : 0 );
