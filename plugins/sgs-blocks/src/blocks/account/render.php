<?php
/**
 * Server-side render for sgs/account.
 *
 * Wraps `WC_Shortcode_My_Account::output()` (verified against the installed
 * WooCommerce 11.1 source, 2026-09-26 — the shortcode class's own public
 * static `output( array $atts )` method) in the block's own scoped wrapper,
 * setting a request-scoped flag (`Account_Endpoints::$active`) for the
 * duration of that call so the menu/dashboard/endpoint hooks in
 * includes/account/*.php act ONLY on this block's own output — never on a
 * bare `[woocommerce_my_account]` shortcode elsewhere on the same site.
 *
 * NO INLINE STYLE (Spec 32): every dynamic value is a scoped `<style>` block
 * built from $scoped_css, exactly like sgs/wishlist-panel's render.php.
 *
 * No top-level function is declared in this file (a second instance on one
 * page would redeclare it and fatal) — every helper lives in
 * includes/account/*.php, each function_exists()-guarded.
 *
 * BEM: .sgs-account (root) / __wc (WooCommerce's own output) / __card /
 * __card-title / __heading / __chip / __progress / __progress-step /
 * __tracking-card / __guest-line.
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    Unused — no InnerBlocks.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-defaults.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-render-css.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-field-css.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-signed-out.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-look-css.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-header.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-edit-account.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-order-detail.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-orders-list.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-address-editor.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-register.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/helpers-account-button-icon.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/class-account-strings.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/class-account-extras.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/class-account-field-errors.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/class-account-endpoints.php';
require_once dirname( __DIR__, 3 ) . '/includes/account/class-account-dashboard.php';

$uid      = 'sgs-account-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-account';

if ( ! class_exists( 'WooCommerce' ) ) {
	$wrapper_attrs = get_block_wrapper_attributes( array( 'class' => 'sgs-account ' . $uid ) );
	?>
	<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- pre-sanitised. ?>>
		<p class="sgs-account__editor-notice"><?php esc_html_e( 'sgs/account needs WooCommerce active to render the My Account page.', 'sgs-blocks' ); ?></p>
	</div>
	<?php
	return;
}

// Menu layout per tier — 'sidebar' | 'tabs', desktop defaults to 'sidebar',
// tablet/mobile default to 'tabs' (Bean's signed-off design, §4a).
$menu_layout_raw = sgs_responsive_normalise_object( $attributes['navLayout'] ?? null, false );
$allowed_layouts = array( 'sidebar', 'tabs' );
$menu_layout     = array(
	'desktop' => in_array( $menu_layout_raw['desktop'] ?? null, $allowed_layouts, true ) ? $menu_layout_raw['desktop'] : 'sidebar',
	'tablet'  => in_array( $menu_layout_raw['tablet'] ?? null, $allowed_layouts, true ) ? $menu_layout_raw['tablet'] : 'tabs',
	'mobile'  => in_array( $menu_layout_raw['mobile'] ?? null, $allowed_layouts, true ) ? $menu_layout_raw['mobile'] : 'tabs',
);

$auth_layout = in_array( $attributes['authLayout'] ?? '', array( 'side-by-side', 'stacked', 'tabs' ), true ) ? $attributes['authLayout'] : 'side-by-side';

// Menu icons — client overrides merged over the framework defaults.
$show_menu_icons = ! isset( $attributes['showMenuIcons'] ) || ! empty( $attributes['showMenuIcons'] );
$menu_icons      = wp_parse_args(
	is_array( $attributes['navIcons'] ?? null ) ? $attributes['navIcons'] : array(),
	sgs_account_default_menu_icons()
);

// -- Scoped CSS ---------------------------------------------------------
$scoped_css   = array();
$scoped_css[] = sgs_account_scoped_css( $attributes, $root_sel );
$scoped_css[] = sgs_account_field_css( $attributes, $root_sel );
$scoped_css[] = sgs_account_look_css( $attributes, $root_sel );
$scoped_css[] = sgs_account_button_icon_css( $attributes, $root_sel );
$scoped_css[] = sgs_account_button_kit_css( $attributes, $root_sel );
$show_card    = sgs_account_signed_out_card_active( $attributes );
if ( $show_menu_icons ) {
	$scoped_css[] = sgs_account_menu_icon_css( $menu_icons, $root_sel );
}

// -- Render WooCommerce's own output, flag set for its full duration ----
// try/finally: a throw inside WooCommerce's output must not leave the gettext filter on, the flag set or this buffer open.
$sgs_buffer_level = ob_get_level();
$wc_output        = '';
$sgs_view         = sgs_account_current_view();
// Just after a new password the page's own blocks are the screen (Show to), so the forms and their header stand down.
if ( 'password-saved' === $sgs_view ) {
	return;
}
$sgs_error_words  = '';
try {
	\SGS\Blocks\Account_Endpoints::$active = $attributes;
	\SGS\Blocks\Account_Strings::begin( $attributes );
	// The reset form prints its own errors while resetErrorsInline is on.
	\SGS\Blocks\Account_Field_Errors::take( $attributes, 'lost-reset' === $sgs_view && ! empty( $attributes['resetErrorsInline'] ) );
	$sgs_error_words = $show_card ? '' : \SGS\Blocks\Account_Field_Errors::words_json( $attributes );
	ob_start();
	if ( $show_card ) {
		echo sgs_account_signed_out_html( $attributes ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in the helper.
	} elseif ( class_exists( 'WC_Shortcode_My_Account' ) ) {
		\WC_Shortcode_My_Account::output( array() );
	}
	$wc_output = \SGS\Blocks\Account_Strings::password_fields( \SGS\Blocks\Account_Strings::register_heading( sgs_account_register_markup( sgs_account_edit_account_markup( (string) ob_get_clean(), $attributes ), $attributes ) ) );
	$wc_output = \SGS\Blocks\Account_Field_Errors::apply( sgs_account_button_icons( $wc_output, $attributes ) );
} finally {
	while ( ob_get_level() > $sgs_buffer_level ) {
		ob_end_clean();
	}
	\SGS\Blocks\Account_Strings::end();
	\SGS\Blocks\Account_Endpoints::$active = null;
}

// A sign-in or register form's nonce belongs to the visitor's basket session, so a page showing one is never served from
// a page cache (LiteSpeed_Compat::mark_response_nocache has the measured failure).
if ( ! is_user_logged_in() && preg_match( '/name="woocommerce-(?:login|register)-nonce"/', $wc_output ) ) {
	\SGS\Blocks\LiteSpeed_Compat::mark_response_nocache( 'sgs/account: a signed-out sign-in or register form' );
}

// Sign in / Create account tabs: only the two-column log-in form, never the card or an endpoint.
$use_tabs = 'tabs' === $auth_layout && ! $show_card && sgs_account_registration_enabled() && ! is_user_logged_in();
if ( $use_tabs ) {
	$wc_output = sgs_account_apply_tabs(
		$wc_output,
		sgs_account_register_mode_requested(),
		$uid,
		(string) ( $attributes['authTabSignInLabel'] ?? __( 'Sign in', 'sgs-blocks' ) ),
		(string) ( $attributes['authTabRegisterLabel'] ?? __( 'Create account', 'sgs-blocks' ) )
	);
	$use_tabs  = false !== strpos( $wc_output, 'role="tablist"' );
}
// A field marked wrong needs the script too: it takes the visitor there, where a screen reader says the error.
sgs_account_view_module( $block, $use_tabs || '' !== $sgs_error_words || false !== strpos( (string) $wc_output, 'aria-invalid="true"' ) || ( ! empty( $attributes['addressEditor'] ) && is_user_logged_in() ) );
// On the sign-in page's layout a lost-password view takes the place of the forms, so it sits in their card.
$in_card = ! $show_card && \SGS\Blocks\Account_Lost_Password::in_card( $sgs_view, $auth_layout );
if ( $show_card || $use_tabs || $in_card ) {
	$scoped_css[] = sgs_account_auth_card_css( $attributes, $root_sel );
}
if ( $use_tabs ) {
	$scoped_css[] = sgs_account_auth_tabs_css( $attributes, $root_sel );
}

// The menu becomes a sideways-scrolling row where its layout is tabs (below 1024px, and in a box narrower than 480px for
// the Mobile tier, as style.css lays it out); its scrollbar (includes/helpers-scrollbar.php) is hidden unless the block
// chooses otherwise.
$sgs_account_menu_bar = sgs_scrollbar_style( $attributes['scrollbarStyle'] ?? null, 'hidden' );
$sgs_account_menu_ul  = ' nav.woocommerce-MyAccount-navigation ul';
$sgs_account_tab_rows = array();
foreach ( array( 'tablet', 'mobile' ) as $sgs_account_tier ) {
	if ( 'tabs' === $menu_layout[ $sgs_account_tier ] ) {
		$sgs_account_tab_rows[] = $root_sel . '.sgs-account--' . $sgs_account_tier . '-tabs' . $sgs_account_menu_ul;
	}
}
if ( array() !== $sgs_account_tab_rows ) {
	$scoped_css[] = sgs_scrollbar_css( implode( ',', $sgs_account_tab_rows ), $sgs_account_menu_bar, \SGS_Breakpoints::query_fractional( 'tablet' ) );
}
if ( 'tabs' === $menu_layout['mobile'] ) {
	$scoped_css[] = sgs_scrollbar_css( $root_sel . '.sgs-account--mobile-tabs' . $sgs_account_menu_ul, $sgs_account_menu_bar, '@container sgs-account (max-width:479.98px)' );
}

$logged_out = ! is_user_logged_in();

// Optional page header for the view being shown (nothing prints while its settings are empty).
$header_html = $show_card ? '' : sgs_account_lost_back_html( $attributes, $sgs_view, 'above-title' ) . sgs_account_header_html( $attributes, $sgs_view );
$back_html   = $show_card ? '' : sgs_account_lost_back_html( $attributes, $sgs_view );

$wrapper_classes = array(
	'sgs-account',
	$uid,
	'sgs-account--desktop-' . $menu_layout['desktop'],
	'sgs-account--tablet-' . $menu_layout['tablet'],
	'sgs-account--mobile-' . $menu_layout['mobile'],
);
if ( 0 === strpos( $sgs_view, 'lost' ) ) {
	$wrapper_classes[] = 'sgs-account--lost';
}
if ( ! empty( $attributes['ordersLook'] ) ) {
	$wrapper_classes[] = 'sgs-account--orders-rows';
}
if ( 'cards' === ( $attributes['wishlistLayout'] ?? '' ) ) {
	$wrapper_classes[] = 'sgs-account--wishlist-cards';
}

if ( ! empty( $attributes['accountDetailsCards'] ) ) {
	$wrapper_classes[] = 'sgs-account--details-cards';
}

if ( ! empty( $attributes['registerHidePasswordStrength'] ) ) {
	$wrapper_classes[] = 'sgs-account--no-password-strength';
}

if ( ! empty( $attributes['orderDetailOrderAgain'] ) ) {
	$wrapper_classes[] = 'sgs-account--order-again';
}

if ( ! empty( $attributes['menuAddressesCount'] ) ) {
	$wrapper_classes[] = 'sgs-account--menu-addresses-count';
}
if ( ! empty( $attributes['menuAccountTick'] ) ) {
	$wrapper_classes[] = 'sgs-account--menu-account-tick';
}

$wrapper_attrs = get_block_wrapper_attributes( array( 'class' => implode( ' ', $wrapper_classes ) ) );

?>
<?php if ( array_filter( $scoped_css ) ) : ?>
<style>
	<?php echo wp_strip_all_tags( implode( '', array_filter( $scoped_css ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- pre-sanitised. ?> data-auth-layout="<?php echo esc_attr( $auth_layout ); ?>"<?php echo '' !== $sgs_error_words ? ' data-sgs-field-errors="' . esc_attr( $sgs_error_words ) . '"' : ''; ?>>
<?php echo $in_card ? '<div class="sgs-account__auth-card sgs-account__lost-card">' : ''; ?>
<?php echo $header_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in sgs_account_header_html(). ?>
<?php if ( $show_card ) : echo $wc_output; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the signed-out card, escaped in sgs_account_signed_out_html(); it sits outside .sgs-account__wc so WooCommerce's content-link rules do not restyle its buttons.
else : ?>
	<div class="sgs-account__wc">
		<?php echo $wc_output; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- WooCommerce's own already-escaped shortcode output. ?>
	</div>
<?php endif; ?>
<?php echo $back_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in sgs_account_lost_back_html(). ?>
<?php echo $in_card ? '</div>' : ''; ?>

	<?php if ( $logged_out && ! empty( $attributes['showOrderTracking'] ) && class_exists( 'WC_Shortcode_Order_Tracking' ) ) : ?>
		<div class="sgs-account__card sgs-account__tracking-card">
			<h2 class="sgs-account__heading"><?php echo sgs_rich_text_kses( (string) ( $attributes['orderTrackingHeading'] ?? __( 'Track an order', 'sgs-blocks' ) ) ); ?></h2>
			<?php \WC_Shortcode_Order_Tracking::output( array() ); // Echoes its own already-escaped markup directly — no return value to print. ?>
		</div>
	<?php endif; ?>

	<?php if ( $logged_out && ( ! isset( $attributes['showGuestLine'] ) || ! empty( $attributes['showGuestLine'] ) ) ) : ?>
		<p class="sgs-account__guest-line"><?php echo sgs_rich_text_kses( (string) ( $attributes['guestLineText'] ?? __( 'No account? You can check out as a guest.', 'sgs-blocks' ) ) ); ?></p>
	<?php endif; ?>
</div>
