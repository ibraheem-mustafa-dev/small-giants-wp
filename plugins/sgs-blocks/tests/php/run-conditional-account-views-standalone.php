<?php
/**
 * Standalone test: the account-page Show-to rules (`account-sign-in`, the two form-tab rules and the lost-password
 * rules) follow the view the account page is showing, and the lost-password screens take the sign-in page's content only
 * when the card-view account block asks for it.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-conditional-account-views-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
$GLOBALS['t'] = array( 'user' => false, 'lost' => false );
function is_user_logged_in() { return $GLOBALS['t']['user']; }
function add_filter() {}
function add_action() {}
function __( $t, $d = null ) { return $t; }
function home_url( $p = '' ) { return 'https://example.test' . $p; }
function wp_parse_url( $u, $c = -1 ) { return parse_url( $u, $c ); }
function is_post_publicly_viewable( $p ) { return true; }
function is_singular() { return true; }
function get_queried_object() { return $GLOBALS['account_page']; }
function is_wc_endpoint_url( $e = null ) { return $GLOBALS['t']['lost'] && ( null === $e || 'lost-password' === $e ); }
function url_to_postid( $u ) { return 'https://example.test/sign-in/' === $u ? 628 : 0; }
class WP_Post { public $ID; public $post_content; public $post_status = 'publish'; public $post_password = ''; public $post_type = 'page'; public function __construct( $id, $c ) { $this->ID = $id; $this->post_content = $c; } }
function get_post( $id ) { return $GLOBALS['posts'][ $id ] ?? null; }
function parse_blocks( $c ) { return $GLOBALS['parsed'][ $c ] ?? array(); }
require dirname( __DIR__, 2 ) . '/scripts/qa/lib/wp-stubs.php';
if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
	class WP_HTML_Tag_Processor {
		private $h; private $at = -1; private $tag = '';
		public function __construct( $h ) { $this->h = $h; }
		public function next_tag() { if ( preg_match( '/<([a-z0-9]+)/i', $this->h, $m, PREG_OFFSET_CAPTURE, $this->at + 1 ) ) { $this->at = $m[0][1]; $this->tag = strtoupper( $m[1][0] ); return true; } return false; }
		public function get_tag() { return $this->tag; }
		public function add_class( $c ) { $this->h = substr_replace( $this->h, ' class="' . $c . '"', $this->at + 1 + strlen( $this->tag ), 0 ); }
		public function get_updated_html() { return $this->h; }
	}
}
$root = dirname( __DIR__, 2 ) . '/includes';
require $root . '/conditional-visibility.php';
require $root . '/account/class-account-redirect.php';

$failures = 0;
function ok( bool $c, string $l ): void { global $failures; echo ( $c ? 'PASS ' : 'FAIL ' ) . $l . "\n"; $c || ++$failures; }
$html  = '<style>.a{}</style><p>x</p>';
$run   = static fn( string $rule ) => SGS\Blocks\check_conditional_visibility( $html, array( 'blockName' => 'sgs/text', 'attrs' => array( 'sgsConditionLoggedIn' => $rule ) ) );
$passes = static fn(): array => array_values( array_filter( SGS\Blocks\ACCOUNT_RULES, static fn( $r ) => '' !== $run( $r ) ) );
$set   = static function ( bool $lost, array $get = array(), bool $user = false ): void { $GLOBALS['t'] = array( 'user' => $user, 'lost' => $lost ); $_GET = $get; };

$set( false );
ok( array( 'account-sign-in', 'account-tab-sign-in', 'account-tab-register' ) === $passes(), 'the sign-in view passes the sign-in rule and the two tab rules only' );
ok( '<style>.a{}</style><p class="sgs-with-register-tab">x</p>' === $run( 'account-tab-register' ), 'a register-tab block carries its class on its own root, past its scoped style' );
ok( false !== strpos( $run( 'account-tab-sign-in' ), 'sgs-with-sign-in-tab' ) && $html === $run( 'account-sign-in' ), 'a sign-in-tab block carries the other class and a plain sign-in block none' );
$set( true );
ok( array( 'account-lost', 'account-lost-request' ) === $passes(), 'the request form' );
$set( true, array( 'reset-link-sent' => 'true' ) );
ok( array( 'account-lost', 'account-lost-sent' ) === $passes(), 'the confirmation' );
$set( true, array( 'show-reset-form' => 'true' ) );
ok( array( 'account-lost', 'account-lost-reset' ) === $passes(), 'the new-password form' );
$done_page = new WP_Post( 7, '<!-- wp:sgs/heading {"sgsConditionLoggedIn":"account-password-saved"} /-->' );
$before = $GLOBALS['account_page'] ?? null;
$GLOBALS['account_page'] = $done_page;
$set( false, array( 'password-reset' => 'true' ) );
ok( 'password-saved' === sgs_account_current_view() && array( 'account-password-saved' ) === $passes(), 'just after a new password, on a page with blocks for it' );
$set( false );
ok( 'signin' === sgs_account_current_view() && ! in_array( 'account-password-saved', $passes(), true ), 'the same page without the flag is the sign-in view' );
$set( true, array( 'password-reset' => 'true' ) );
ok( 'lost' === sgs_account_current_view(), 'the flag does not take over a lost-password screen' );
$GLOBALS['account_page'] = new WP_Post( 7, '<!-- wp:sgs/account /-->' );
$set( false, array( 'password-reset' => 'true' ) );
ok( 'signin' === sgs_account_current_view(), 'a page with no blocks for that moment keeps the sign-in form and its notice' );
$GLOBALS['account_page'] = $before;
$set( false, array(), true );
ok( array() === $passes(), 'a signed-in visitor on an account view passes none' );

use SGS\Blocks\Account_Redirect as RD;
$sign_in = 'wp:sgs/account sign-in page';
$tree    = static fn( array $attrs ) => array( array( 'blockName' => 'sgs/container', 'attrs' => array(), 'innerBlocks' => array( array( 'blockName' => 'sgs/account', 'attrs' => $attrs ) ) ) );
$card    = array( 'signedOutView' => 'card', 'signedOutSignInUrl' => '/sign-in/' );
$GLOBALS['parsed'] = array( 'off' => $tree( $card ), 'on' => $tree( $card + array( 'lostPasswordOnSignInPage' => true ) ), 'form' => $tree( array( 'lostPasswordOnSignInPage' => true, 'signedOutSignInUrl' => '/sign-in/' ) ), 'away' => $tree( array( 'signedOutView' => 'card', 'signedOutSignInUrl' => 'https://other.test/x/', 'lostPasswordOnSignInPage' => true ) ) );
$GLOBALS['posts']  = array( 628 => new WP_Post( 628, $sign_in ) );
$shown = static function ( string $content, bool $lost = true ) use ( $set ): string { $set( $lost ); $GLOBALS['account_page'] = new WP_Post( 103, $content ); $GLOBALS['wp_query'] = (object) array( 'posts' => array( $GLOBALS['account_page'] ) ); RD::show_sign_in_layout(); return $GLOBALS['account_page']->post_content; };
ok( 'off' === $shown( 'off' ), 'with the setting off the account page keeps its own content' );
ok( $sign_in === $shown( 'on' ), 'with it on the lost-password screen shows the sign-in page content' );
ok( 'on' === $shown( 'on', false ), 'no other account view is touched' );
ok( 'form' === $shown( 'form' ) && 'away' === $shown( 'away' ), 'a form-view block or a link off the site changes nothing' );
$GLOBALS['posts'][628]->post_status = 'draft';
ok( 'on' === $shown( 'on' ), 'an unpublished sign-in page never stands in' );

$facts = array( 'logged_in' => false, 'method' => 'GET', 'request_url' => '/my-account/?password-reset=true', 'sign_in_url' => 'https://example.test/sign-in/', 'password_reset' => true );
ok( 'https://example.test/sign-in/?password-reset=true' === RD::decide_signed_out( $facts ), 'a visitor who has just set a password takes the notice flag to the sign-in page' );
echo 0 === $failures ? "ALL PASS\n" : "{$failures} FAILED\n";
exit( 0 === $failures ? 0 : 1 );
