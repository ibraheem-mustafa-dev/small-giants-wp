<?php
/**
 * Standalone test: sgs/account's last-name field, "email me" tick, create-account row spacing and signed-in redirect
 * (includes/account/class-account-extras.php, helpers-account-cells-css.php, class-account-redirect.php).
 *
 * Run: php plugins/sgs-blocks/tests/php/run-account-register-redirect-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );

$GLOBALS['hooks'] = array();
$GLOBALS['meta']  = array();
function add_filter( $tag, $cb, $prio = 10, $args = 1 ) { $GLOBALS['hooks'][ $tag ][] = array( $cb, $prio ); }
function add_action( $tag, $cb, $prio = 10, $args = 1 ) { add_filter( $tag, $cb, $prio ); }
function __( $t, $d = null ) { return $t; }
function esc_html__( $t, $d = null ) { return $t; }
function wp_unslash( $v ) { return $v; }
function wp_verify_nonce( $nonce, $action ) { return 'good-nonce' === $nonce && 'woocommerce-register' === $action ? 1 : false; }
function update_user_meta( $id, $k, $v ) { $GLOBALS['meta'][ $id ][ $k ] = $v; return true; }
function get_user_meta( $id, $k, $single = false ) { return $GLOBALS['meta'][ $id ][ $k ] ?? ''; }
function delete_user_meta( $id, $k ) { unset( $GLOBALS['meta'][ $id ][ $k ] ); return true; }
function get_current_user_id() { return 3; }
function home_url( $path = '' ) { return ( $GLOBALS['sgs_test_home'] ?? 'https://example.test' ) . $path; }
function wp_parse_url( $url, $component = -1 ) { return parse_url( $url, $component ); }
function wc_get_page_permalink( $p ) { return 'https://example.test/my-account/'; }
function wp_login_url() { return 'https://example.test/wp-login.php'; }
function is_post_publicly_viewable( $p ) { return true; }
class WooCommerce {}
class WP_Error {
	public $codes = array();
	public function add( $code, $msg ) { $this->codes[] = $code; }
}
require dirname( __DIR__, 2 ) . '/scripts/qa/lib/wp-stubs.php';
if ( ! function_exists( 'sgs_object_attr_keys' ) ) {
	function sgs_object_attr_keys( $block ) { return array(); }
}

$root = dirname( __DIR__, 2 ) . '/includes';
require $root . '/render-helpers.php';
require $root . '/helpers-responsive.php';
require $root . '/account/helpers-account-look-css.php';
require $root . '/account/helpers-account-cells-css.php';
require $root . '/account/class-account-strings.php';
require $root . '/account/class-account-endpoints.php';
require $root . '/account/class-account-dashboard.php';
require $root . '/account/class-account-extras.php';
require $root . '/account/class-account-redirect.php';

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
function capture( callable $fn ): string {
	ob_start();
	$fn();
	return (string) ob_get_clean();
}
use SGS\Blocks\Account_Endpoints as EP;
use SGS\Blocks\Account_Extras as EX;
use SGS\Blocks\Account_Redirect as RD;

// 1) Last name field: printed only when on.
EP::$active = array();
ok( '' === capture( array( EX::class, 'register_last_name_field' ) ), '1 last name: nothing printed while off' );
EP::$active = array( 'registerShowLastName' => true );
$html = capture( array( EX::class, 'register_last_name_field' ) );
ok( str_contains( $html, 'id="reg_last_name"' ) && str_contains( $html, 'name="last_name"' ) && str_contains( $html, '<label for="reg_last_name">Last name' ) && str_contains( $html, ' required aria-required="true"' ), '1 last name: field, default label, required when on' );
EP::$active = array( 'registerShowLastName' => true, 'registerLastNameLabel' => 'Surname <b>' );
ok( str_contains( capture( array( EX::class, 'register_last_name_field' ) ), 'Surname &lt;b&gt;' ), '1 last name: custom label is escaped' );
$_POST = array( 'last_name' => '<i>Khan</i> ' );
EX::save_last_name( 5 );
ok( array() === ( $GLOBALS['meta'][5] ?? array() ), '1 last name: nothing saved when the form did not carry the field' );
$_POST['sgs_register_last_name'] = '1';
EX::save_last_name( 5 );
ok( 'Khan' === ( $GLOBALS['meta'][5]['last_name'] ?? '' ) && 'Khan' === ( $GLOBALS['meta'][5]['billing_last_name'] ?? '' ), '1 last name: sanitised value saved to last_name and billing_last_name' );
$_POST['last_name'] = '  ';
$err = new WP_Error();
EX::validate_last_name( $err );
ok( array( 'registration-error-missing-last-name' ) === $err->codes, '1 last name: blank is rejected when the field was on the form' );
$_POST = array();
$err = new WP_Error();
EX::validate_last_name( $err );
ok( array() === $err->codes, '1 last name: no error when the form did not carry the field' );

// 2) Marketing tick: printed only when on, unticked, label escaped; meta only when ticked.
EP::$active = array();
ok( '' === capture( array( EX::class, 'register_marketing_opt_in_field' ) ), '2 tick: nothing printed while off' );
EP::$active = array( 'registerShowMarketingOptIn' => true );
$html = capture( array( EX::class, 'register_marketing_opt_in_field' ) );
ok( str_contains( $html, 'type="checkbox"' ) && ! str_contains( $html, 'checked' ) && ! str_contains( $html, 'required' ) && str_contains( $html, 'Email me news and offers' ), '2 tick: checkbox, unticked, not required, default label' );
EP::$active = array( 'registerShowMarketingOptIn' => true, 'registerMarketingOptInLabel' => 'Mail <script>' );
ok( str_contains( capture( array( EX::class, 'register_marketing_opt_in_field' ) ), 'Mail &lt;script&gt;' ), '2 tick: custom label is escaped' );
$GLOBALS['meta'] = array();
$_POST = array( 'sgs_register_marketing' => '1', 'woocommerce-register-nonce' => 'good-nonce' );
EX::save_marketing_opt_in( 9 );
ok( array() === ( $GLOBALS['meta'][9] ?? array() ), '2 tick: unticked records nothing' );
$_POST['sgs_marketing_opt_in'] = '1';
$_POST['woocommerce-register-nonce'] = 'bad';
EX::save_marketing_opt_in( 9 );
ok( array() === ( $GLOBALS['meta'][9] ?? array() ), '2 tick: ticked with a bad nonce records nothing' );
$_POST['woocommerce-register-nonce'] = 'good-nonce';
unset( $_POST['sgs_register_marketing'] );
EX::save_marketing_opt_in( 9 );
ok( array() === ( $GLOBALS['meta'][9] ?? array() ), '2 tick: a form without the field records nothing (checkout account creation)' );
$_POST['sgs_register_marketing'] = '1';
EX::save_marketing_opt_in( 9 );
ok( '1' === ( $GLOBALS['meta'][9]['sgs_marketing_opt_in'] ?? '' ) && 1 === preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', (string) ( $GLOBALS['meta'][9]['sgs_marketing_opt_in_at'] ?? '' ) ), '2 tick: ticked with a good nonce records the flag and a GMT datetime' );
$_POST = array();

// 3) Hooks are wired on WooCommerce's registration flow.
EX::register();
$tags = array_keys( $GLOBALS['hooks'] );
ok( in_array( 'woocommerce_register_form', $tags, true ) && in_array( 'woocommerce_created_customer', $tags, true ) && in_array( 'woocommerce_registration_errors', $tags, true ), '3 register hooks are wired' );
RD::register();
ok( isset( $GLOBALS['hooks']['template_redirect'], $GLOBALS['hooks']['woocommerce_registration_redirect'], $GLOBALS['hooks']['woocommerce_login_redirect'] ), '3 redirect hooks are wired' );

// 4) Row spacing: defaults off keeps the stored output; the setting gives the register form a grid to space.
$attrs    = array( 'loginFormRowGap' => array( 'desktop' => 12, 'mobile' => 8 ), 'authPairGap' => array( 'desktop' => 20 ), 'registerHintMarginTop' => array( 'desktop' => 4 ) );
$expected = trim( (string) file_get_contents( __DIR__ . '/fixtures/account-defaults-off.expected.css' ) );
ok( '' !== $expected && $expected === sgs_account_cells_css( $attrs, '.u1.wp-block-sgs-account' ), '4 defaults off: scoped CSS is byte-identical to the stored expectation' );
ok( '' === sgs_account_cells_css( array(), '.u1.wp-block-sgs-account' ), '4 defaults off: no settings print nothing' );
$on = sgs_account_cells_css( $attrs + array( 'authFormRowGap' => array( 'desktop' => 14 ) ), '.u1.wp-block-sgs-account' );
ok( str_contains( $on, '#customer_login form.woocommerce-form-register{display:grid;}' ) && str_contains( $on, '#customer_login form{row-gap:14px' ), '4 authFormRowGap: register form becomes a grid and the gap applies' );
ok( ! str_contains( sgs_account_cells_css( array( 'authFormRowGap' => 'bad' ), '.u1.wp-block-sgs-account' ), 'display:grid' ), '4 authFormRowGap: an unusable value prints no grid rule' );

// 4b) First and last name in one row: off prints nothing new; on prints the two-column rule only for the chosen devices.
$row = array( 'registerNameRow' => array( 'desktop' => true, 'tablet' => true, 'mobile' => false ) );
ok( $expected === sgs_account_cells_css( $attrs + array( 'registerNameRow' => array() ), '.u1.wp-block-sgs-account' ), '4b setting empty: output byte-identical to the stored expectation' );
$nr = sgs_account_cells_css( $row, '.u1.wp-block-sgs-account' );
ok( 2 === substr_count( $nr, 'grid-template-columns:repeat(2,minmax(0,1fr))' ), '4b default-on: two-column rule for desktop and tablet only' );
ok( str_contains( $nr, SGS_Breakpoints::media( 'desktop' ) ) && str_contains( $nr, SGS_Breakpoints::media( 'tablet-only' ) ) && ! str_contains( $nr, SGS_Breakpoints::media( 'mobile' ) ), '4b mobile stays stacked: no mobile rule' );
ok( str_contains( $nr, 'column-gap:1rem' ) && ! str_contains( $nr, 'style=' ), '4b no row gap set: fallback column gap, no inline style' );
$nr2 = sgs_account_cells_css( array( 'registerNameRow' => array( 'mobile' => true ), 'authFormRowGap' => array( 'desktop' => 20, 'mobile' => 8 ) ), '.u1.wp-block-sgs-account' );
ok( 1 === substr_count( $nr2, 'grid-template-columns' ) && str_contains( $nr2, 'column-gap:8px' ), '4b mobile only: one rule, column gap follows the mobile row gap' );
ok( str_contains( $nr, ':has(#reg_first_name):has(#reg_last_name)' ) && str_contains( $nr, '> *{grid-column:1/-1;}' ), '4b only a form with both fields is touched; other rows span both columns' );

// 5) Redirect decision (pure).
$base = array( 'logged_in' => true, 'method' => 'GET', 'request_url' => '/sign-in/', 'destination' => 'https://example.test/my-account/' );
ok( 'https://example.test/my-account/' === RD::decide( $base ), '5 signed in on a sign-in page: redirect' );
ok( null === RD::decide( array( 'logged_in' => false ) + $base ), '5 signed out: no redirect' );
ok( null === RD::decide( array( 'destination' => '' ) + $base ), '5 setting empty: no redirect' );
ok( null === RD::decide( array( 'request_url' => '/my-account/' ) + $base ), '5 already the destination: no loop' );
ok( null === RD::decide( array( 'request_url' => '/My-Account?x=1' ) + $base ), '5 destination with another case, no slash and a query: no loop' );
foreach ( array( 'is_rest', 'is_ajax', 'is_cron', 'is_admin', 'is_preview', 'has_endpoint' ) as $flag ) {
	ok( null === RD::decide( array( $flag => true ) + $base ), "5 {$flag}: no redirect" );
}
ok( null === RD::decide( array( 'method' => 'POST' ) + $base ), '5 a POST: no redirect' );
ok( 'https://example.test/my-account/?a=1' === RD::decide( array( 'destination' => 'https://example.test/my-account/?a=1', 'request_url' => '/my-account/' ) + $base ), '5 destination with a query differs from the bare page' );

// 6) After login or registration: one hop, only from a referring page that holds the setting.
$acct = 'https://example.test/my-account/';
ok( $acct === RD::after_auth_target( 'https://example.test/sign-in/', 'https://example.test/sign-in/', $acct ), '6 WooCommerce would return to the sign-in page: go to the destination' );
ok( 'https://example.test/sign-in/' === RD::after_auth_target( 'https://example.test/sign-in/', 'https://example.test/sign-in/', '' ), '6 referring page holds no setting: unchanged' );
ok( 'https://example.test/checkout/' === RD::after_auth_target( 'https://example.test/checkout/', 'https://example.test/sign-in/', $acct ), '6 an explicit redirect elsewhere (checkout) is kept' );
ok( $acct === RD::after_auth_target( $acct, $acct, $acct ), '6 referrer is the destination: unchanged' );

// 7) Finding the setting in parsed blocks (typed address, account source, nested, and the stated limit).
$tree = array( array( 'blockName' => 'core/group', 'attrs' => array(), 'innerBlocks' => array( array( 'blockName' => 'sgs/account', 'attrs' => array( 'signedInRedirectUrl' => '/welcome/' ), 'innerBlocks' => array() ) ) ) );
ok( 'https://example.test/welcome/' === RD::destination_in_blocks( $tree ), '7 typed site-relative address is found in a nested block and made absolute' );
ok( 'https://example.test/my-account/' === RD::destination_in_blocks( array( array( 'blockName' => 'sgs/account', 'attrs' => array( 'signedInRedirectUrlSource' => 'account' ), 'innerBlocks' => array() ) ) ), '7 the account source resolves to the My Account page' );
ok( '' === RD::destination_in_blocks( array( array( 'blockName' => 'sgs/account', 'attrs' => array(), 'innerBlocks' => array() ) ) ), '7 a block without the setting finds nothing' );
ok( '' === RD::destination_in_blocks( array( array( 'blockName' => 'core/template-part', 'attrs' => array( 'slug' => 'x' ), 'innerBlocks' => array() ) ) ), '7 limit: a template part is not searched' );

// 8) Signed-out visitor on the bare account page goes to the sign-in page.
$so = array( 'logged_in' => false, 'method' => 'GET', 'request_url' => '/my-account/', 'sign_in_url' => 'https://example.test/sign-in/' );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' ) === RD::decide_signed_out( $so ), '8 signed out on the account page: sign-in page, redirect_to kept' );
ok( null === RD::decide_signed_out( array( 'logged_in' => true ) + $so ), '8 signed in: no redirect' );
ok( null === RD::decide_signed_out( array( 'sign_in_url' => '' ) + $so ), '8 no separate sign-in page set: no redirect' );
ok( null === RD::decide_signed_out( array( 'request_url' => '/sign-in/' ) + $so ), '8 already on the sign-in page: no loop' );
foreach ( array( 'is_rest', 'is_ajax', 'is_cron', 'is_admin', 'is_preview', 'has_endpoint', 'has_key' ) as $flag ) {
	ok( null === RD::decide_signed_out( array( $flag => true ) + $so ), "8 {$flag}: no redirect" );
}
ok( null === RD::decide_signed_out( array( 'method' => 'POST' ) + $so ), '8 a POST: no redirect' );
ok( 'https://example.test/sign-in/?a=1&redirect_to=' . rawurlencode( 'https://example.test/my-account/' ) === RD::decide_signed_out( array( 'sign_in_url' => 'https://example.test/sign-in/?a=1' ) + $so ), '8 sign-in address with a query: redirect_to appended' );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/?x=1' ) === RD::decide_signed_out( array( 'request_url' => '/my-account/?x=1' ) + $so ), '8 the visitor query comes back through redirect_to' );
$GLOBALS['sgs_test_home'] = 'https://example.test/shop';
ok( 'https://example.test/shop/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/shop/my-account/' ) === RD::decide_signed_out( array( 'request_url' => '/shop/my-account/', 'sign_in_url' => 'https://example.test/shop/sign-in/' ) + $so ), '8 a site in a subdirectory: the folder appears once in redirect_to' );
unset( $GLOBALS['sgs_test_home'] );

// 9) Finding the sign-in page in parsed blocks: only a card-view block with a sign-in address counts.
$blk = static fn( array $a ) => array( array( 'blockName' => 'sgs/account', 'attrs' => $a, 'innerBlocks' => array() ) );
ok( 'https://example.test/sign-in/' === RD::sign_in_url_in_blocks( $blk( array( 'signedOutView' => 'card', 'signedOutSignInUrl' => '/sign-in/' ) ) ), '9 card view with a typed address: found and made absolute' );
ok( '' === RD::sign_in_url_in_blocks( $blk( array( 'signedOutView' => 'card' ) ) ), '9 card view with no address: none' );
ok( '' === RD::sign_in_url_in_blocks( $blk( array( 'signedOutSignInUrl' => '/sign-in/' ) ) ), '9 not the card view: none' );

// 10) Account-details marketing tick: off prints nothing; on shows the saved choice; saving ticks on, keeps the first time, clears honestly.
$GLOBALS['meta'] = array();
EP::$active      = array();
ok( '' === capture( array( EX::class, 'account_marketing_opt_in_field' ) ), '10 tick: nothing printed while off' );
EP::$active = array( 'accountShowMarketingOptIn' => true, 'accountMarketingOptInLabel' => 'Mail <b>' );
$html       = capture( array( EX::class, 'account_marketing_opt_in_field' ) );
ok( str_contains( $html, 'type="checkbox"' ) && ! str_contains( $html, ' checked' ) && str_contains( $html, 'Mail &lt;b&gt;' ), '10 tick: unticked with no saved choice, label from the setting and escaped' );
$GLOBALS['meta'][3]['sgs_marketing_opt_in'] = '1';
ok( str_contains( capture( array( EX::class, 'account_marketing_opt_in_field' ) ), ' checked' ), '10 tick: ticked from the saved choice' );
$GLOBALS['meta'] = array();
$_POST           = array( 'sgs_marketing_opt_in' => '1' );
EX::save_account_marketing_opt_in( 4 );
ok( array() === ( $GLOBALS['meta'][4] ?? array() ), '10 save: a form without the tick field changes nothing' );
$_POST['sgs_account_marketing'] = '1';
EX::save_account_marketing_opt_in( 4 );
$at = $GLOBALS['meta'][4]['sgs_marketing_opt_in_at'] ?? '';
ok( '1' === ( $GLOBALS['meta'][4]['sgs_marketing_opt_in'] ?? '' ) && 1 === preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', (string) $at ), '10 save: ticking on records the flag and a GMT time' );
$GLOBALS['meta'][4]['sgs_marketing_opt_in_at'] = '2020-01-01 00:00:00';
EX::save_account_marketing_opt_in( 4 );
ok( '2020-01-01 00:00:00' === $GLOBALS['meta'][4]['sgs_marketing_opt_in_at'], '10 save: saving again while on keeps the first time' );
$_POST = array( 'sgs_account_marketing' => '1' );
EX::save_account_marketing_opt_in( 4 );
ok( ! isset( $GLOBALS['meta'][4]['sgs_marketing_opt_in'] ) && ! isset( $GLOBALS['meta'][4]['sgs_marketing_opt_in_at'] ), '10 save: unticking removes the flag and the time' );
$_POST = array();
EX::register();
ok( isset( $GLOBALS['hooks']['woocommerce_edit_account_form_fields'], $GLOBALS['hooks']['woocommerce_save_account_details'] ), '10 hooks wired on WooCommerce account-details form and save' );
EP::$active = null;

// 11) Tab headings: the heading setting wins, an empty one falls back to the tab label.
EP::$active = array();
ok( 'Orders' === EP::heading_text( 'ordersTabHeading', 'Orders' ), '11 no setting: the tab label' );
EP::$active = array( 'ordersTabHeading' => ' Your orders ', 'addressesTabHeading' => '  ' );
ok( 'Your orders' === EP::heading_text( 'ordersTabHeading', 'Orders' ), '11 setting set: it replaces the label' );
ok( 'Addresses' === EP::heading_text( 'addressesTabHeading', 'Addresses' ), '11 blank setting: the tab label' );
ob_start();
EP::$active = array( 'tabHeadings' => true, 'ordersTabHeading' => 'Your <orders>' );
EP::render_orders_heading();
$h = (string) ob_get_clean();
ok( str_contains( $h, '>Your &lt;orders&gt;</h2>' ), '11 the printed heading carries the setting, escaped' );
EP::$active = null;

// 12) Signed-out deep links: orders, addresses and account details redirect; lost password, reset and key links do not.
foreach ( array( 'orders', 'edit-address', 'edit-account' ) as $ep ) {
	ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' . $ep . '/' ) === RD::decide_signed_out( array( 'has_endpoint' => true, 'endpoint' => $ep, 'request_url' => '/my-account/' . $ep . '/' ) + $so ), "12 signed out on /{$ep}/: sign-in page, redirect_to kept" );
}
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/orders/2/' ) === RD::decide_signed_out( array( 'has_endpoint' => true, 'endpoint' => 'orders', 'request_url' => '/my-account/orders/2/' ) + $so ), '12 a later orders page keeps its address in redirect_to' );
foreach ( array( 'lost-password', 'customer-logout', 'view-order', 'downloads', '' ) as $ep ) {
	ok( null === RD::decide_signed_out( array( 'has_endpoint' => true, 'endpoint' => $ep, 'request_url' => '/my-account/' . $ep . '/' ) + $so ), "12 endpoint '{$ep}': left as WooCommerce shows it" );
}
ok( null === RD::decide_signed_out( array( 'has_endpoint' => true, 'endpoint' => 'orders', 'has_key' => true, 'request_url' => '/my-account/orders/?key=x' ) + $so ), '12 a key in the address stops the redirect even on an orders endpoint' );
ok( null === RD::decide_signed_out( array( 'has_endpoint' => true, 'endpoint' => 'orders', 'logged_in' => true, 'request_url' => '/my-account/orders/' ) + $so ), '12 signed in on orders: no redirect' );
ok( null === RD::decide_signed_out( array( 'has_endpoint' => true, 'request_url' => '/my-account/lost-password/' ) + $so ), '12 an endpoint with no name given (old callers): no redirect' );

// 14) A same-site `redirect_to` the visitor arrived with wins over the request address (checkout's "sign in" link, Baymard's return-to-where-you-were-heading rule); anything off-site is dropped.
$chk = 'https://example.test/checkout/';
$in  = array( 'request_url' => '/my-account/?redirect_to=' . rawurlencode( $chk ), 'redirect_to' => $chk );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( $chk ) === RD::decide_signed_out( $in + $so ), '14 a same-site redirect_to (the checkout) is carried to the sign-in page, not replaced by the account page' );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/cart/' ) === RD::decide_signed_out( array( 'redirect_to' => '/cart/' ) + $so ), '14 a root-relative redirect_to is carried as given' );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' ) === RD::decide_signed_out( array( 'redirect_to' => '' ) + $so ), '14 no redirect_to: the request address, as before' );
foreach ( array(
	'an off-site address'          => 'https://evil.example/x',
	'a scheme-relative address'    => '//evil.example/x',
	'a look-alike host'            => 'https://example.test.evil.example/x',
	'user info before the host'    => 'https://example.test@evil.example/x',
	'a backslash'                  => '/\\evil.example/x',
	'a javascript address'         => 'javascript:alert(1)',
	'a control character'          => "https://example.test/x\r\nSet-Cookie: a=b",
	'another port on the same host' => 'https://example.test:8443/x',
) as $why => $bad ) {
	ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' ) === RD::decide_signed_out( array( 'redirect_to' => $bad ) + $so ), "14 open-redirect negative, {$why}: dropped, the request address is used" );
	ok( '' === RD::same_site_target( $bad ), "14 same_site_target rejects {$why}" );
}
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' ) === RD::decide_signed_out( array( 'redirect_to' => 'https://example.test/sign-in/' ) + $so ), '14 a redirect_to that is the sign-in page itself is dropped (no loop)' );
ok( null === RD::decide_signed_out( array( 'has_key' => true ) + $in + $so ), '14 a reset or verification key still stops the redirect, redirect_to or not' );
ok( null === RD::decide_signed_out( array( 'logged_in' => true ) + $in + $so ), '14 signed in: no redirect' );
$GLOBALS['sgs_test_home'] = 'https://example.test/shop';
ok( 'https://example.test/shop/cart/' === RD::same_site_target( 'https://example.test/shop/cart/' ), '14 a site in a subdirectory: its own address is accepted' );
unset( $GLOBALS['sgs_test_home'] );
// The order after sign-in: an explicit same-site redirect (WooCommerce's hidden field) first, then the page's setting, then WooCommerce's own.
ok( $chk === RD::after_auth_target( $chk, 'https://example.test/sign-in/?redirect_to=' . rawurlencode( $chk ), $acct ), '14 order: redirect_to first, over the page setting' );
ok( $acct === RD::after_auth_target( 'https://example.test/sign-in/?redirect_to=x', 'https://example.test/sign-in/?redirect_to=x', $acct ), '14 order: no redirect_to, the page setting' );
ok( 'https://example.test/sign-in/' === RD::after_auth_target( 'https://example.test/sign-in/', 'https://example.test/sign-in/', '' ), '14 order: neither, WooCommerce default' );

// 15) Security review follow-ups: the scheme is the site's own, a self-reference is told by path, more address shapes, the raw request value and registration.
$dropped = 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test/my-account/' );
foreach ( array(
	'an encoded double slash (%2F%2Fevil.com)'  => '%2F%2Fevil.com',
	'an encoded backslash after the slash'      => '/%5Cevil.com',
	'an encoded slash after the slash'          => '/%2Fevil.com',
	'a scheme with no slashes (https:evil.com)' => 'https:evil.com',
	'a UNC path (\\\\evil.com)'                 => '\\\\evil.com',
	'a data address'                            => 'data:text/html,<script>1</script>',
	'a bare host and path (evil.com/x)'         => 'evil.com/x',
	'an encoded CRLF'                           => '/ok%0d%0aSet-Cookie:a=b',
	'http on an https site'                     => 'http://example.test/checkout/',
	'an off-site address with the site as its path' => 'https://evil.example/https://example.test/',
) as $why => $bad ) {
	ok( '' === RD::same_site_target( $bad ), "15 same_site_target rejects {$why}" );
	ok( $dropped === RD::decide_signed_out( array( 'redirect_to' => $bad ) + $so ), "15 {$why}: dropped by the signed-out decision" );
}
ok( 'HTTPS://EXAMPLE.test/checkout/' === RD::same_site_target( 'HTTPS://EXAMPLE.test/checkout/' ), '15 an upper-case scheme and host on the site are accepted' );
ok( 'https://example.test:443/checkout/' === RD::same_site_target( 'https://example.test:443/checkout/' ), '15 an explicit :443 on an https site is accepted' );
ok( '' === RD::same_site_target( 'https://example.test:444/checkout/' ), '15 another port is rejected' );
ok( '' === RD::same_site_target( 'http://example.test:443/checkout/' ), '15 http carrying the https port on an https site is another origin: rejected' );
ok( 'https://example.test/sign-in/?redirect_to=' . rawurlencode( 'https://example.test:443/checkout/' ) === RD::decide_signed_out( array( 'redirect_to' => 'https://example.test:443/checkout/' ) + $so ), '15 an explicit :443 reaches the sign-in address' );
$GLOBALS['sgs_test_home'] = 'http://example.test';
ok( 'http://example.test/checkout/' === RD::same_site_target( 'http://example.test/checkout/' ), '15 http on an http site is accepted' );
ok( '' === RD::same_site_target( 'https://example.test/checkout/' ), '15 https on an http site is another origin: rejected' );
ok( '' === RD::same_site_target( 'https://example.test:80/checkout/' ), '15 https carrying the http port on an http site is another origin: rejected' );
ok( 'http://example.test:80/x' === RD::same_site_target( 'http://example.test:80/x' ), '15 an explicit :80 on an http site is accepted' );
unset( $GLOBALS['sgs_test_home'] );
// The sign-in address carries a query: a return address that is the sign-in page, with or without its query, is dropped.
$sq = array( 'sign_in_url' => 'https://example.test/sign-in/?sgs-login=1' ) + $so;
$ra = 'https://example.test/sign-in/?sgs-login=1&redirect_to=' . rawurlencode( 'https://example.test/my-account/' );
foreach ( array( '/sign-in/', 'https://example.test/sign-in/', 'https://example.test/sign-in/?other=1', '/sign-in/?sgs-login=1' ) as $self ) {
	ok( $ra === RD::decide_signed_out( array( 'redirect_to' => $self ) + $sq ), "15 sign-in address with a query: redirect_to {$self} is the sign-in page, dropped" );
}
ok( true === RD::same_path( '/sign-in/', 'https://example.test/sign-in/?sgs-login=1' ) && false === RD::same_path( '/sign-in-two/', '/sign-in/?a=1' ), '15 same_path compares paths only' );
ok( 'https://example.test/sign-in/?sgs-login=1&redirect_to=' . rawurlencode( 'https://example.test/checkout/' ) === RD::decide_signed_out( array( 'redirect_to' => '/checkout/' ) + $sq ), '15 sign-in address with a query: another page is carried' );
// 16: following the redirect must stop. The sign-in address is a page plus a query, on the account page itself or elsewhere.
$chain = static function ( string $start, string $sign_in ): array {
	$url  = $start;
	$back = '';
	$hops = array();
	for ( $i = 0; $i < 5; $i++ ) {
		$next = RD::decide_signed_out( array( 'logged_in' => false, 'method' => 'GET', 'request_url' => $url, 'sign_in_url' => $sign_in, 'redirect_to' => $back, 'has_endpoint' => false ) );
		if ( null === $next ) {
			break;
		}
		$hops[] = $next;
		$url    = $next;
		parse_str( (string) parse_url( $next, PHP_URL_QUERY ), $query );
		$back = (string) ( $query['redirect_to'] ?? '' );
	}
	return $hops;
};
ok( 1 === count( $chain( '/my-account/', '/my-account/?sgs-login=1' ) ), '16 sign-in on the account page itself: one redirect, then it stays' );
ok( 1 === count( $chain( '/members/', 'https://example.test/sign-in/?a=1' ) ), '16 sign-in on another page with a query: one redirect' );
ok( 0 === count( $chain( '/my-account/?sgs-login=1&mode=register', '/my-account/?sgs-login=1' ) ), '16 a further parameter (the register tab) stays on the sign-in page' );
ok( 0 === count( $chain( '/sign-in/?utm_source=mail&b=2&a=1', '/sign-in/?a=1&b=2' ) ), '16 the same parameters in another order, with tracking added' );
ok( 1 === count( $chain( '/my-account/?sgs-login=0', '/my-account/?sgs-login=1' ) ), '16 a different value is not the sign-in page: one redirect' );
ok( 1 === count( $chain( '/members/', '/sign-in/?redirect_to=%2Fshop%2F' ) ), '16 a sign-in address that already names a redirect_to: one redirect' );
ok( false === RD::same_page( '/my-account/', '/my-account/?sgs-login=1' ) && false === RD::same_page( '/?page_id=7', '/?page_id=5' ), '16 a missing or different parameter is another page' );
// The raw request value: only a plain, same-site string survives (esc_url_raw, then wp_validate_redirect).
ok( '' === RD::incoming_redirect_to( null ), '15 incoming_redirect_to: missing' );
ok( '' === RD::incoming_redirect_to( array( 'https://example.test/x' ) ), '15 incoming_redirect_to: an array in the query (redirect_to[]=) is ignored' );
ok( '' === RD::incoming_redirect_to( array( 'a' => array( 'b' ) ) ), '15 incoming_redirect_to: a nested array is ignored' );
$warned = 0;
set_error_handler( static function () use ( &$warned ) { ++$warned; return true; } );
RD::incoming_redirect_to( array( 'https://example.test/x' ) );
restore_error_handler();
ok( 0 === $warned, '15 incoming_redirect_to: an array never reaches esc_url_raw (no array-to-string conversion)' );
ok( '' === RD::incoming_redirect_to( 'evil.com/x' ), '15 incoming_redirect_to: a bare evil.com/x' );
ok( '' === RD::incoming_redirect_to( 'https://evil.example/x' ), '15 incoming_redirect_to: off-site' );
ok( '' === RD::incoming_redirect_to( 'javascript:alert(1)' ), '15 incoming_redirect_to: a javascript address' );
ok( '/checkout/' === RD::incoming_redirect_to( '/checkout/' ), '15 incoming_redirect_to: a root-relative path passes' );
ok( 'https://example.test/checkout/' === RD::incoming_redirect_to( 'https://example.test/checkout/' ), '15 incoming_redirect_to: a same-site address passes' );
// Registration and login share one filter: a redirect WooCommerce took from the hidden `redirect` field is kept; the page's setting applies only when WooCommerce would return the shopper to the page they came from.
foreach ( array( 'woocommerce_registration_redirect', 'woocommerce_login_redirect' ) as $hook ) {
	ok( in_array( array( array( 'SGS\Blocks\Account_Redirect', 'after_auth' ), 20 ), $GLOBALS['hooks'][ $hook ] ?? array(), true ), "15 {$hook} runs after_auth at priority 20" );
}
if ( ! function_exists( 'wp_get_referer' ) ) {
	function wp_get_referer() { return $GLOBALS['t_referer'] ?? false; }
}
if ( ! function_exists( 'url_to_postid' ) ) {
	function url_to_postid( $url ) { return 5; }
}
$GLOBALS['sgs_qa_post'] = (object) array( 'post_content' => '<!-- wp:sgs/account {"signedInRedirectUrl":"/welcome/"} /-->' );
$GLOBALS['t_referer']   = 'https://example.test/sign-in/?redirect_to=' . rawurlencode( $chk );
ok( $chk === RD::after_auth( $chk ), '15 registration or login with a return address: the shopper goes there, not to the page setting' );
$GLOBALS['t_referer'] = 'https://example.test/sign-in/';
ok( 'https://example.test/welcome/' === RD::after_auth( 'https://example.test/sign-in/' ), '15 no return address: WooCommerce would reload the sign-in page, so the page setting applies' );
ok( 'https://example.test/my-account/' === RD::after_auth( 'https://example.test/my-account/' ), '15 WooCommerce already goes elsewhere: left alone' );
ok( array( 'x' ) === RD::after_auth( array( 'x' ) ), '15 a non-string redirect passes through' );
$GLOBALS['t_referer'] = '';
ok( 'https://example.test/sign-in/' === RD::after_auth( 'https://example.test/sign-in/' ), '15 no referer: unchanged' );
unset( $GLOBALS['sgs_qa_post'], $GLOBALS['t_referer'] );

// 13) Side tab counts: Addresses count and Account details tick, each behind a setting.
function get_userdata( $id ) { return $GLOBALS['sgs_user'][ $id ] ?? false; }
$GLOBALS['sgs_user'] = array( 3 => (object) array( 'first_name' => 'Aisha', 'last_name' => 'Khan', 'user_email' => 'a@example.test' ) );
$GLOBALS['meta']     = array( 3 => array( 'billing_address_1' => '1 High St', 'shipping_address_1' => '' ) );
$nav = '<nav><ul><li class="woocommerce-MyAccount-navigation-link woocommerce-MyAccount-navigation-link--orders"><a href="/o/">Orders</a></li><li class="woocommerce-MyAccount-navigation-link woocommerce-MyAccount-navigation-link--edit-address"><a href="/a/">Addresses</a></li><li class="woocommerce-MyAccount-navigation-link woocommerce-MyAccount-navigation-link--edit-account"><a href="/d/">Account details</a></li></ul></nav>';
$run = static function ( array $attrs ) use ( $nav ): string {
	EP::$active = $attrs;
	ob_start();
	EX::start_menu_buffer();
	echo $nav;
	EX::end_menu_buffer();
	return (string) ob_get_clean();
};
$ob_level = ob_get_level();
ok( 1 === EX::filled_address_count( 3 ), '13 filled_address_count: one of two addresses filled' );
ok( EX::account_details_complete( 3 ), '13 account_details_complete: names and email present' );
$out = $run( array( 'menuAddressesCount' => true ) );
ok( str_contains( $out, '>Addresses<span class="sgs-account__menu-count">1</span></a>' ) && ! str_contains( $out, 'menu-tick' ), '13 addresses count: a count after Addresses only' );
$out = $run( array( 'menuAccountTick' => true, 'menuAccountTickLabel' => 'Done <b>' ) );
ok( str_contains( $out, 'sgs-account__menu-tick' ) && str_contains( $out, 'Done &lt;b&gt;' ) && str_contains( $out, 'aria-hidden="true"' ) && ! str_contains( $out, '>Addresses<span' ), '13 tick: after Account details, decorative mark plus escaped screen-reader text' );
ok( str_contains( $out, '<span aria-hidden="true">&#10003;</span>' ) && ! str_contains( $out, '<svg' ), '13 tick: the mark is the typed tick character, not a drawn icon' );
$GLOBALS['sgs_user'][3]->last_name = '';
ok( ! str_contains( $run( array( 'menuAccountTick' => true ) ), 'menu-tick' ), '13 tick: not shown while the details are incomplete' );
$GLOBALS['meta'][3] = array();
ok( ! str_contains( $run( array( 'menuAddressesCount' => true ) ), 'menu-count' ), '13 addresses count: none shown for no addresses' );
ok( str_contains( $run( array() ), 'Addresses</a>' ) && ! str_contains( $run( array() ), 'menu-count' ), '13 all off: markup untouched' );
ok( ob_get_level() === $ob_level, '13 no output buffer left open' );
EP::$active = null;

$GLOBALS['hooks'] = array();
\SGS\Blocks\Account_Extras::register();
ok( in_array( array( array( 'SGS\Blocks\Account_Extras', 'view_order_gift_note' ), 20 ), $GLOBALS['hooks']['woocommerce_view_order'] ?? array(), true ), 'view_order_gift_note is hooked to woocommerce_view_order' );

echo $failures ? "\n{$failures} FAILED\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
