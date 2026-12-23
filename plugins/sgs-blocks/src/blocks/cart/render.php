<?php
/**
 * Server-side render for the SGS Cart block.
 *
 * Cache strategy: always renders count 0 server-side (LiteSpeed/Hostinger
 * page cache would otherwise serve stale counts to all visitors); view.js
 * hydrates the real count from the WooCommerce Store API within ~200 ms.
 * WooCommerce inactive → renders nothing at all (no per-client carve-out
 * needed; edit.js shows admins a Notice instead).
 *
 * FR-36-19 (mini-cart): `displayMode` is `link` (badge link, no panel),
 * `flyout` (DISCLOSURE per FR-36-10 — a plain toggle
 * button, non-modal popover, no Tab trap, page stays usable) or `drawer`
 * (DIALOG per FR-36-10 — a native `<dialog>` opened via the SHARED
 * `store('sgs/nav')` used by `sgs/nav-bar-menu`/`sgs/nav-drawer`,
 * zero duplicated open/close/focus logic). Item data/qty-edit/remove/
 * totals are populated client-side by view.js — the SSR panel is a
 * loading skeleton only (as cache-sensitive as the count).
 * `hideOnCartCheckoutPages` (default true) demotes the effective mode to
 * `link` on `is_cart()`/`is_checkout()` — a popover there is redundant.
 *
 * WCAG 2.2 AA: `link` mode's trigger is an `<a>` (full no-JS fallback);
 * `flyout`/`drawer` triggers are a real `<button>` (mirrors the
 * `sgs/nav-bar-menu` burger — a click handler on an `<a>` would race the
 * anchor's default navigation). aria-label carries the live count;
 * `role="status"`/`aria-live="polite"` on the badge, and the panel
 * carries its own SEPARATE status live region for mutation feedback
 * ("Item removed"/"Quantity updated") — never a duplicate of the badge
 * node, so FR-36-19's "no double-announce" holds by construction. Min
 * 44×44 px touch targets in style.css.
 *
 * BEM: .sgs-cart (root) / __trigger / __icon / __badge / --has-items /
 * __panel (flyout|drawer surface) / __panel-close (drawer × only).
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    Rendered inner blocks: the panel's extras area.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/media/render-item-slot.php';

// Sibling PHP files in this folder are copied to build/ together with render.php.
// render.php is required once per cart instance, so code here uses closures on
// local variables and never a top-level `function`, which would fatal with
// "Cannot redeclare" when two carts render on one page.

// ---------------------------------------------------------------------------
// NO-INLINE (Spec 32 FR-32-4): margin is a block-private object attr,
// emitted scoped via the core style engine below (mirrors sgs/label).
// marginTablet/marginMobile are SGS object attrs, scoped @media (tablet
// max-width:1023.98px, mobile max-width:767.98px). The `--sgs-cart-*` custom-
// property VALUES (icon/badge/panel colours) land in the same scoped
// `.{uid}.wp-block-sgs-cart{…}` rule — the root carries ZERO inline
// `style="…"`.

// ── Attribute resolution ──────────────────────────────────────────────────────
$allowed_display_modes = array( 'link', 'flyout', 'drawer' );
$display_mode          = in_array( $attributes['displayMode'] ?? 'link', $allowed_display_modes, true )
	? (string) $attributes['displayMode']
	: 'link';
$icon_name             = preg_replace( '/[^a-z0-9-]/', '', strtolower( $attributes['iconName'] ?? 'shopping-cart' ) );
// Per-breakpoint settings are { desktop, tablet, mobile } objects: an empty tier inherits the tier above through the CSS cascade
// (desktop is the base rule, tablet applies up to 1023px, mobile up to 767px). A scalar is not read back (FP-14).
$sgs_cart_tier_keys    = array( 'desktop', 'tablet', 'mobile' );
$sgs_cart_tier_media   = array(
	'desktop' => '',
	'tablet'  => SGS_Breakpoints::media( 'tablet' ),
	'mobile'  => SGS_Breakpoints::media( 'mobile' ),
);
$sgs_cart_tier_ranges  = array(
	'desktop' => SGS_Breakpoints::query( 'desktop' ),
	'tablet'  => SGS_Breakpoints::query( 'tablet-only' ),
	'mobile'  => SGS_Breakpoints::query( 'mobile' ),
);
$icon_size_obj         = is_array( $attributes['iconSize'] ?? null ) ? $attributes['iconSize'] : array();
$icon_size_own         = array();
foreach ( $sgs_cart_tier_keys as $sgs_cart_tier_key ) {
	$icon_size_raw = $icon_size_obj[ $sgs_cart_tier_key ] ?? null;
	if ( is_numeric( $icon_size_raw ) && (float) $icon_size_raw > 0 ) {
		$icon_size_own[ $sgs_cart_tier_key ] = absint( $icon_size_raw );
	}
}
$icon_size_set         = ! empty( $icon_size_own );
$icon_size             = $icon_size_own['desktop'] ?? 24;
// Custom pasted SVG: re-sanitised here (the editor's sanitiser is a second layer, never the only one); an empty or
// rejected SVG falls back to the Lucide icon named by iconName.
$icon_custom_svg       = ( 'custom' === ( $attributes['iconSource'] ?? 'lucide' ) && '' !== trim( (string) ( $attributes['iconSvg'] ?? '' ) ) )
	? wp_kses( (string) $attributes['iconSvg'], sgs_svg_kses_allowed_tags() )
	: '';
$icon_colour           = (string) ( $attributes['iconColour'] ?? '' );
// Icon/SVG gradient sibling — non-empty wins over iconColour above.
$icon_colour_gradient       = $attributes['iconColourGradient'] ?? '';
$icon_colour_hover          = $attributes['iconColourHover'] ?? '';
$icon_colour_hover_gradient = $attributes['iconColourHoverGradient'] ?? '';
$badge_colour               = $attributes['badgeColour'] ?? 'accent';
$badge_text_colour          = $attributes['badgeTextColour'] ?? '';
$aria_label                 = sanitize_text_field( $attributes['ariaLabel'] ?? __( 'View your cart', 'sgs-blocks' ) );
$show_zero_obj              = is_array( $attributes['showZero'] ?? null ) ? $attributes['showZero'] : array();
$show_zero_tiers            = array();
foreach ( $sgs_cart_tier_keys as $sgs_cart_tier_key ) {
	$show_zero_tiers[ $sgs_cart_tier_key ] = true === sgs_resolve_tier( $show_zero_obj, $sgs_cart_tier_key, false )['value'];
}
// True when any breakpoint shows the badge on an empty cart (view.js reads it as data-show-zero-any).
$show_zero                  = in_array( true, $show_zero_tiers, true );
$hide_when_empty            = ! empty( $attributes['hideWhenEmpty'] );

// Wave B, U-1 — text-pill trigger style. 'icon' (default) keeps the existing
// icon+badge trigger; 'pill' swaps the icon for an editable word (pillLabel)
// beside the live item count (same badge element, restyled — see style.css).
$trigger_style     = ( 'pill' === ( $attributes['triggerStyle'] ?? 'icon' ) ) ? 'pill' : 'icon';
// Per-tier trigger style: triggerStyle is the desktop value; the tablet (up to 1023px)
// and mobile (up to 767px) overrides are empty to inherit the tier above. One button
// prints at every width, so the tiers switch parts by class and stylesheet, not by markup.
$trigger_style_tablet = in_array( $attributes['triggerStyleTablet'] ?? '', array( 'icon', 'pill' ), true )
	? (string) $attributes['triggerStyleTablet']
	: $trigger_style;
$trigger_style_mobile = in_array( $attributes['triggerStyleMobile'] ?? '', array( 'icon', 'pill' ), true )
	? (string) $attributes['triggerStyleMobile']
	: $trigger_style_tablet;
$trigger_tiers        = array(
	'lg' => $trigger_style,
	'md' => $trigger_style_tablet,
	'sm' => $trigger_style_mobile,
);
// A block that sets no tier override keeps the single-style markup and rules exactly as before.
$trigger_mixed    = count( array_unique( $trigger_tiers ) ) > 1;
$trigger_has_pill = in_array( 'pill', $trigger_tiers, true );
// The pill's icon and its word are each per device (lg desktop, md tablet, sm mobile). A saved boolean pillShowIcon means every device;
// an object inherits up like the other per-device settings. The word shows unless a device says otherwise. Only a device that
// shows the pill reads either value.
$pill_icon_setting = $attributes['pillShowIcon'] ?? false;
$pill_icon_obj     = is_array( $pill_icon_setting ) ? $pill_icon_setting : array( 'desktop' => (bool) $pill_icon_setting );
$pill_word_obj     = is_array( $attributes['pillShowWord'] ?? null ) ? $attributes['pillShowWord'] : array();
$pill_icon_off     = array();
$pill_word_off     = array();
$pill_show_icon    = false;
foreach ( array(
	'lg' => 'desktop',
	'md' => 'tablet',
	'sm' => 'mobile',
) as $pill_tier_key => $pill_tier_name ) {
	if ( 'pill' !== $trigger_tiers[ $pill_tier_key ] ) {
		continue;
	}
	if ( ! empty( sgs_resolve_tier( $pill_icon_obj, $pill_tier_name, false )['value'] ) ) {
		$pill_show_icon = true;
	} else {
		$pill_icon_off[] = $pill_tier_key;
	}
	if ( empty( sgs_resolve_tier( $pill_word_obj, $pill_tier_name, true )['value'] ) ) {
		$pill_word_off[] = $pill_tier_key;
	}
}
// A pill device that shows neither its icon nor its word shows its count, zero included, so the pill is never an empty outline.
foreach ( array(
	'lg' => 'desktop',
	'md' => 'tablet',
	'sm' => 'mobile',
) as $pill_tier_key => $pill_tier_name ) {
	if ( 'pill' === $trigger_tiers[ $pill_tier_key ] && in_array( $pill_tier_key, $pill_word_off, true ) && ( ! $pill_show_icon || in_array( $pill_tier_key, $pill_icon_off, true ) ) ) {
		$show_zero_tiers[ $pill_tier_name ] = true;
	}
}
$show_zero = in_array( true, $show_zero_tiers, true );
// The icon is printed when any pill device shows it; the devices that do not carry an off class (none when every pill device agrees).
if ( ! $pill_show_icon ) {
	$pill_icon_off = array();
}
// Media ranges where each style is live (merged where adjacent tiers share a style); used only when mixed.
$trigger_ranges = array( 'pill' => array(), 'icon' => array() );
if ( $trigger_mixed ) {
	foreach ( array( 'pill', 'icon' ) as $range_style ) {
		$lg_on = $range_style === $trigger_tiers['lg'];
		$md_on = $range_style === $trigger_tiers['md'];
		$sm_on = $range_style === $trigger_tiers['sm'];
		if ( $lg_on && $md_on ) {
			$trigger_ranges[ $range_style ][] = SGS_Breakpoints::query( 'tablet-up' );
			$lg_on                            = false;
			$md_on                            = false;
		}
		if ( $md_on && $sm_on ) {
			$trigger_ranges[ $range_style ][] = SGS_Breakpoints::query( 'tablet' );
			$md_on                            = false;
			$sm_on                            = false;
		}
		if ( $lg_on ) {
			$trigger_ranges[ $range_style ][] = SGS_Breakpoints::query( 'desktop' );
		}
		if ( $md_on ) {
			$trigger_ranges[ $range_style ][] = SGS_Breakpoints::query( 'tablet-only' );
		}
		if ( $sm_on ) {
			$trigger_ranges[ $range_style ][] = SGS_Breakpoints::query( 'mobile' );
		}
	}
}
$pill_label        = (string) ( $attributes['pillLabel'] ?? __( 'Cart', 'sgs-blocks' ) );
$pill_text_colour  = (string) ( $attributes['pillTextColour'] ?? '' );
// Spec 38A FR-38A-53: the count pop is the Entrance layer on the badge part; with no layer the count does not pop.
$count_pop_animation = sgs_cart_count_pop_mode( $attributes ) ?? 'off';

// FR-36-19 panel attrs.
$panel_heading      = (string) ( $attributes['panelHeading'] ?? __( 'Your cart', 'sgs-blocks' ) );
$empty_cart_message = (string) ( $attributes['emptyCartMessage'] ?? __( 'Your cart is empty', 'sgs-blocks' ) );
$empty_cart_cta     = (string) ( $attributes['emptyCartCtaLabel'] ?? __( 'Continue shopping', 'sgs-blocks' ) );
$view_cart_label    = (string) ( $attributes['viewCartLabel'] ?? __( 'View cart', 'sgs-blocks' ) );
$checkout_label     = (string) ( $attributes['checkoutLabel'] ?? __( 'Checkout', 'sgs-blocks' ) );
$auto_open_on_add   = ! isset( $attributes['autoOpenOnAdd'] ) || ! empty( $attributes['autoOpenOnAdd'] );
$hide_on_cart_pages = ! isset( $attributes['hideOnCartCheckoutPages'] ) || ! empty( $attributes['hideOnCartCheckoutPages'] );
$panel_bg_slug      = isset( $attributes['panelBg'] ) ? (string) $attributes['panelBg'] : 'base';
$panel_text_slug    = isset( $attributes['panelTextColour'] ) ? (string) $attributes['panelTextColour'] : 'contrast';

// ── WooCommerce availability check ────────────────────────────────────────────
if ( ! class_exists( 'WooCommerce' ) ) {
	return '';
}

$wc_active = function_exists( 'WC' ) && ! is_null( WC() );

// Cart URL — WC provides wc_get_cart_url() when active; fall back to /cart.
$cart_url     = $wc_active ? wc_get_cart_url() : home_url( '/cart' );
$checkout_url = ( $wc_active && function_exists( 'wc_get_checkout_url' ) ) ? wc_get_checkout_url() : home_url( '/checkout' );
$shop_url     = ( $wc_active && function_exists( 'wc_get_page_permalink' ) ) ? wc_get_page_permalink( 'shop' ) : home_url( '/shop' );

// ── Effective display mode — FR-36-19 "hide the mini-cart on cart/checkout
// pages" (SHOULD): a mini-cart popover is redundant friction while the
// visitor is already looking at the real cart/checkout. The badge still
// renders; only the panel is suppressed for this request.
$on_cart_or_checkout = $wc_active && function_exists( 'is_cart' ) && function_exists( 'is_checkout' )
	&& ( is_cart() || is_checkout() );
$effective_mode      = ( $hide_on_cart_pages && $on_cart_or_checkout ) ? 'link' : $display_mode;
$has_panel           = $wc_active && in_array( $effective_mode, array( 'flyout', 'drawer' ), true );

// ── Wave B, U-2 — free-delivery progress bar threshold ───────────────────────
// A manual override wins outright; otherwise the shared resolver reads the WooCommerce free-shipping method's
// `min_amount` for the store's base country (includes/helpers-free-delivery.php). The zone lookup runs only when the
// panel exists. Both empty → null → the bar is hidden entirely (panel-render.js).
$free_delivery_threshold_override = trim( (string) ( $attributes['freeDeliveryThresholdOverride'] ?? '' ) );
$free_delivery_threshold          = null;
if ( ( '' !== $free_delivery_threshold_override && is_numeric( $free_delivery_threshold_override ) ) || $has_panel ) {
	$free_delivery_threshold = sgs_free_delivery_threshold( $free_delivery_threshold_override );
}
$free_delivery_message = sanitize_text_field(
	$attributes['freeDeliveryMessage'] ?? sprintf(
		/* translators: %s is a literal "%s" placeholder the frontend JS replaces with a wc_price-formatted amount (Store API cart totals are only known client-side) — never expanded server-side. */
		__( "You're %s away from free delivery", 'sgs-blocks' ),
		'%s'
	)
);
$free_delivery_success_message = sanitize_text_field( $attributes['freeDeliverySuccessMessage'] ?? __( "You've unlocked free delivery!", 'sgs-blocks' ) );
$free_delivery_fill_colour     = (string) ( $attributes['freeDeliveryFillColour'] ?? '' );
$free_delivery_track_colour    = (string) ( $attributes['freeDeliveryTrackColour'] ?? '' );

// ── SSR count: always 0 to avoid cached stale counts ─────────────────────────
// The view.js module replaces this via the Store API within ~200 ms.
$ssr_count = 0;

// ── CSS custom-property VALUES (icon size/colour, badge colours, panel
// bg/text) — a scoped `.{uid}.wp-block-sgs-cart{…}` rule below. Inline
// `--var` custom properties are forbidden (Spec 32 FR-32-4); this mirrors
// sgs/info-box's hover-colour treatment. Nothing lands in the
// root's `style="…"` attribute. ────────────────────────────────────────────
$sgs_cart_vars = array(
	'--sgs-cart-icon-size:' . $icon_size . 'px',
);
// An icon size set at a breakpoint overrules the trigger's 44px tap floor in an icon tier of that breakpoint: the trigger
// wraps the glyph (ruling 11). A pill tier, and a tier with no size of its own or above, keep the floor.
if ( ! $trigger_mixed && 'icon' === $trigger_style && isset( $icon_size_own['desktop'] ) ) {
	$sgs_cart_vars[] = '--sgs-cart-tap-min:0px';
}
// Unset, the trigger takes the surrounding text colour (style.css's currentColor fallback).
if ( '' !== $icon_colour ) {
	$sgs_cart_vars[] = '--sgs-cart-icon-colour:' . sgs_colour_value( $icon_colour );
}

// ── Margin — `margin` is a single block-owned TIER-of-BOXES envelope attr
// {desktop,tablet,mobile}, read once via
// sgs_responsive_normalise_object(), NOT auto-inlined. Hand-built shorthand
// for the tablet/mobile tiers (mirrors sgs/star-rating's margin). ─────
$sgs_cart_margin_tiers = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$base_margin_obj       = array();
$margin_raw            = is_array( $sgs_cart_margin_tiers['desktop'] ?? null ) ? $sgs_cart_margin_tiers['desktop'] : array();
if ( ! empty( $margin_raw ) ) {
	foreach ( $margin_raw as $margin_side => $margin_value ) {
		if ( is_string( $margin_value ) && '' !== $margin_value ) {
			$base_margin_obj[ $margin_side ] = $margin_value;
		}
	}
}
$margin_tablet_obj = is_array( $sgs_cart_margin_tiers['tablet'] ?? null ) ? $sgs_cart_margin_tiers['tablet'] : array();
$margin_mobile_obj = is_array( $sgs_cart_margin_tiers['mobile'] ?? null ) ? $sgs_cart_margin_tiers['mobile'] : array();

// ── uid/selector — CLASS pattern mirrors sgs/label/sgs/heading/sgs/container.
$uid       = 'sgs-cart-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$sel       = '.' . $uid . '.wp-block-sgs-cart';
$panel_id  = $uid . '-panel';
$drawer_id = $uid . '-drawer';

$scoped_css = array();

if ( ! empty( $base_margin_obj ) ) {
	$base_margin_styles = wp_style_engine_get_styles(
		array( 'spacing' => array( 'margin' => $base_margin_obj ) ),
		array( 'selector' => $sel )
	);
	if ( ! empty( $base_margin_styles['css'] ) ) {
		$scoped_css[] = $base_margin_styles['css'];
	}
}

$margin_tab_val = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

if ( null !== $margin_tab_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'tablet' ) . '{' . "{$sel}{{$margin_tab_val};}}";
}
if ( null !== $margin_mob_val ) {
	$scoped_css[] = SGS_Breakpoints::media( 'mobile' ) . '{' . "{$sel}{{$margin_mob_val};}}";
}

// ── Cart custom-property VALUES (icon size/colour) — scoped rule on the
// SAME uid selector, NOT inline (Spec 32 FR-32-4). Badge/panel colours are
// emitted separately (below) — each pairs a fill (background) and text colour
// on the SAME element, which a text gradient's background-clip:text would
// otherwise clip, so the fill half routes through its own ::after layer. ───
if ( $sgs_cart_vars ) {
	$scoped_css[] = $sel . '{' . implode( ';', $sgs_cart_vars ) . '}';
}

// Icon size per breakpoint: tablet and mobile values override the base var printed above.
foreach ( array( 'tablet', 'mobile' ) as $sgs_cart_tier_key ) {
	if ( isset( $icon_size_own[ $sgs_cart_tier_key ] ) ) {
		$scoped_css[] = $sgs_cart_tier_media[ $sgs_cart_tier_key ] . '{' . $sel . '{--sgs-cart-icon-size:' . $icon_size_own[ $sgs_cart_tier_key ] . 'px}}';
	}
}
// Tap floor follows the same rule per breakpoint. One style: tablet and mobile sizes lift the floor from their own width down.
// Mixed styles: the icon tiers wrap the glyph at every breakpoint that has a size of its own or above; the pill tiers keep their own height floor.
$sgs_cart_size_seen = false;
foreach ( $sgs_cart_tier_keys as $sgs_cart_tier_key ) {
	$sgs_cart_size_seen = $sgs_cart_size_seen || isset( $icon_size_own[ $sgs_cart_tier_key ] );
	$sgs_cart_tier_lg   = array(
		'desktop' => 'lg',
		'tablet'  => 'md',
		'mobile'  => 'sm',
	)[ $sgs_cart_tier_key ];
	if ( ! $sgs_cart_size_seen || 'icon' !== $trigger_tiers[ $sgs_cart_tier_lg ] ) {
		continue;
	}
	if ( $trigger_mixed ) {
		$scoped_css[] = '@media ' . $sgs_cart_tier_ranges[ $sgs_cart_tier_key ] . '{' . $sel . '{--sgs-cart-tap-min:0px}}';
	} elseif ( 'desktop' !== $sgs_cart_tier_key && isset( $icon_size_own[ $sgs_cart_tier_key ] ) ) {
		$scoped_css[] = $sgs_cart_tier_media[ $sgs_cart_tier_key ] . '{' . $sel . '{--sgs-cart-tap-min:0px}}';
	}
}

// Show the badge on an empty cart per breakpoint: view.js adds the visible class when any breakpoint shows it, and each breakpoint
// that does not hides it again while the cart is empty. The rule out-ranks every .sgs-cart__badge--visible display rule.
if ( $show_zero ) {
	foreach ( $sgs_cart_tier_keys as $sgs_cart_tier_key ) {
		if ( ! $show_zero_tiers[ $sgs_cart_tier_key ] ) {
			$scoped_css[] = '@media ' . $sgs_cart_tier_ranges[ $sgs_cart_tier_key ] . '{' . $sel . ':not(.sgs-cart--has-items) .sgs-cart__badge{display:none}}';
		}
	}
}

require __DIR__ . '/render-scoped-css.php';

// ── Wrapper classes ───────────────────────────────────────────────────────────
$wrapper_classes = array( 'sgs-cart', $uid, 'sgs-cart--mode-' . $effective_mode );
if ( $trigger_mixed ) {
	$wrapper_classes[] = 'sgs-cart--trigger-mixed';
	foreach ( $trigger_tiers as $tier_key => $tier_style ) {
		if ( 'pill' === $tier_style ) {
			$wrapper_classes[] = 'sgs-cart--pill-' . $tier_key;
		}
	}
} else {
	$wrapper_classes[] = 'sgs-cart--trigger-' . $trigger_style;
}
if ( $trigger_has_pill && $pill_show_icon ) {
	$wrapper_classes[] = 'sgs-cart--pill-icon';
}
foreach ( $pill_icon_off as $pill_tier_key ) {
	$wrapper_classes[] = 'sgs-cart--pill-icon-off-' . $pill_tier_key;
}
foreach ( $pill_word_off as $pill_tier_key ) {
	$wrapper_classes[] = 'sgs-cart--pill-word-off-' . $pill_tier_key;
}
// A pill device whose pillBadgePosition resolves to 'absolute' puts the count on the pill's top-right corner, out of the pill's width
// (as on the icon button); unset, or 'static', keeps it beside the word. Only a device that shows the pill reads it.
foreach ( array(
	'lg' => 'desktop',
	'md' => 'tablet',
	'sm' => 'mobile',
) as $pill_tier_key => $pill_tier_name ) {
	if ( 'pill' === $trigger_tiers[ $pill_tier_key ] && 'absolute' === sgs_resolve_tier( is_array( $attributes['pillBadgePosition'] ?? null ) ? $attributes['pillBadgePosition'] : array(), $pill_tier_name, 'static' )['value'] ) {
		$wrapper_classes[] = 'sgs-cart--pill-badge-absolute-' . $pill_tier_key;
	}
}
if ( $trigger_has_pill && 'bubble' === ( $attributes['pillCountStyle'] ?? 'plain' ) ) {
	$wrapper_classes[] = 'sgs-cart--pill-count-bubble';
}
if ( ! $wc_active ) {
	$wrapper_classes[] = 'sgs-cart--wc-inactive';
}
// Hide the whole trigger on first paint (pre-hydration) when the SSR count
// is 0 and the operator has opted in — view.js reveals it once the real
// Store API count is known to be > 0.
if ( $hide_when_empty && 0 === $ssr_count ) {
	$wrapper_classes[] = 'sgs-cart--hidden-empty';
}

// A visible word must start the accessible name (WCAG 2.5.3): when any tier shows the pill the name is the word, the live
// count, then the action: "Basket 0 items, open basket". The words are translated here once (`_n`) as a singular and a plural
// template with a {count} placeholder; view.js reads them from the widget and only fills in the count, so the two cannot drift.
$sgs_cart_label_templates = null;
$pill_label_text          = trim( wp_strip_all_tags( $pill_label ) );
if ( $trigger_has_pill && '' !== $pill_label_text ) {
	$action_text              = mb_strtolower( mb_substr( $aria_label, 0, 1 ) ) . mb_substr( $aria_label, 1 );
	$sgs_cart_label_templates = array();
	foreach ( array(
		'one'   => 1,
		'other' => 2,
	) as $form => $sample ) {
		$sgs_cart_label_templates[ $form ] = sprintf(
			/* translators: 1: the visible pill word, 2: number of items, 3: the action, e.g. "open basket" */
			_n( '%1$s %2$s item, %3$s', '%1$s %2$s items, %3$s', $sample, 'sgs-blocks' ),
			$pill_label_text,
			'{count}',
			$action_text
		);
	}
}

// Wave B data attrs read by view.js (count-pop) / panel-render.js
// (free-delivery progress, only meaningful — and only ever emitted — when
// the block has a flyout/drawer panel to render it in).
$wrapper_data_attributes = array(
	'class'                 => implode( ' ', $wrapper_classes ),
	'data-show-zero-any'    => $show_zero ? 'true' : 'false',
	'data-hide-when-empty'  => $hide_when_empty ? '1' : '0',
	'data-display-mode'     => esc_attr( $effective_mode ),
	'data-auto-open-on-add' => $auto_open_on_add ? '1' : '0',
	'data-count-pop'        => $count_pop_animation,
);
// A drawer opens on add only when asked to (the drawer is a modal takeover); the flag prints nothing otherwise.
if ( 'drawer' === $effective_mode && $auto_open_on_add && ! empty( $attributes['autoOpenDrawerOnAdd'] ) ) {
	$wrapper_data_attributes['data-auto-open-drawer'] = '1';
}
if ( null !== $sgs_cart_label_templates ) {
	$wrapper_data_attributes['data-label-one']   = $sgs_cart_label_templates['one'];
	$wrapper_data_attributes['data-label-other'] = $sgs_cart_label_templates['other'];
}
if ( $has_panel ) {
	$wrapper_data_attributes['data-free-delivery-threshold']       = ( null !== $free_delivery_threshold ) ? (string) $free_delivery_threshold : '';
	$wrapper_data_attributes['data-free-delivery-message']         = $free_delivery_message;
	$wrapper_data_attributes['data-free-delivery-success-message'] = $free_delivery_success_message;
	$wrapper_data_attributes['data-free-delivery-placement']       = 'footer' === ( $attributes['freeDeliveryPlacement'] ?? 'above-items' ) ? 'footer' : 'above-items';
	$wrapper_data_attributes['data-free-delivery-hide-empty']      = ! empty( $attributes['freeDeliveryHideWhenEmpty'] ) ? '1' : '0';
}

$wrapper_attributes = get_block_wrapper_attributes(
	$wrapper_data_attributes
);

// ── Icon SVG ─────────────────────────────────────────────────────────────────
$icon_svg = '' !== $icon_custom_svg ? $icon_custom_svg : sgs_get_lucide_icon( $icon_name );
// Icon/SVG gradient — non-empty gradient wins over iconColour's
// flat currentColor paint (helpers-svg-gradient.php).
$sgs_cart_stroke_grad = sgs_icon_gradient_css( 'lucide', $icon_colour_gradient, $uid . '-ig', "{$sel} .sgs-cart__icon svg" );
if ( '' !== $sgs_cart_stroke_grad['defs'] ) {
	$icon_svg     = sgs_svg_inject_defs( $icon_svg, $sgs_cart_stroke_grad['defs'] );
	$scoped_css[] = "{$sel} .sgs-cart__icon svg{" . $sgs_cart_stroke_grad['css'] . ';}';
}

// Icon hover — flat-or-gradient, via the shared sgs_icon_gradient_css()
// composer. This block's icon is always Lucide (no source
// picker), so the composer always takes the SVG stroke-gradient branch;
// using it anyway keeps every icon-hosting block on one call site.
$sgs_cart_icon_hover_grad = sgs_icon_gradient_css( 'lucide', $icon_colour_hover_gradient, $uid . '-igh', "{$sel} .sgs-cart__icon svg" );
if ( '' !== $sgs_cart_icon_hover_grad['css'] ) {
	$icon_svg     = sgs_svg_inject_defs( $icon_svg, $sgs_cart_icon_hover_grad['defs'] );
	$scoped_css[] = sgs_hover_state_rules( "{$sel} .sgs-cart__trigger", $sgs_cart_icon_hover_grad['css'], ':focus-visible', ' .sgs-cart__icon svg' );
} elseif ( '' !== $icon_colour_hover ) {
	$scoped_css[] = sgs_hover_state_rules( "{$sel} .sgs-cart__trigger", 'color:' . sgs_colour_value( $icon_colour_hover ), ':focus-visible', ' .sgs-cart__icon svg' );
}

// ── Accessible label with count ───────────────────────────────────────────────
// Uses a sprintf-style template; view.js replaces the live count.
$count_label = sprintf(
	/* translators: %d: number of items in the cart */
	_n( '%d item in cart', '%d items in cart', $ssr_count, 'sgs-blocks' ),
	$ssr_count
);
$trigger_label = $aria_label . ' (' . $count_label . ')';

// ── The trigger itself: <a href> in `link` mode (unchanged — full no-JS
// fallback), a real <button> in flyout/drawer mode (mirrors the proven
// sgs/nav-bar-menu burger — a click handler on an <a> would race the anchor's
// default navigation since neither store('sgs/nav')'s toggleDrawer action
// nor the flyout's own JS calls preventDefault on it). ──────────────────────
$icon_and_badge_html = sprintf(
	'<span class="sgs-cart__icon" aria-hidden="true">%1$s</span><span class="sgs-cart__badge%2$s" role="status" aria-live="polite" aria-atomic="true" data-sgs-cart-count>%3$d</span>',
	$icon_svg, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted Lucide SVG.
	( $ssr_count > 0 || $show_zero ) ? ' sgs-cart__badge--visible' : '',
	absint( $ssr_count )
);

// Wave B, U-1 — 'pill' trigger style: the word (pillLabel) replaces the icon;
// a space text node sits between the word and the count (the trigger is a flex container, so it paints nothing, but the
// accessible text reads "Basket 0"); the count keeps the SAME `.sgs-cart__badge` element/attribute (style.css
// restyles it inline, not as an overlay), so badgeColour/badgeTextColour
// keep governing the count's colours in both trigger styles — one control,
// not two.
// pillShowIcon puts the icon before the word; a mixed block always carries the icon and the word
// together so the stylesheet can show the right parts at each width.
$pill_icon_html      = ( $pill_show_icon || $trigger_mixed )
	? '<span class="sgs-cart__icon" aria-hidden="true">' . $icon_svg . '</span>' // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted Lucide SVG.
	: '';
$pill_and_badge_html = $pill_icon_html . sprintf(
	'<span class="sgs-cart__pill-label">%1$s</span> <span class="sgs-cart__badge sgs-cart__badge--pill%2$s" role="status" aria-live="polite" aria-atomic="true" data-sgs-cart-count>%3$d</span>',
	sgs_rich_text_kses( $pill_label, false ),
	( $ssr_count > 0 || $show_zero ) ? ' sgs-cart__badge--visible' : '',
	absint( $ssr_count )
);

$trigger_inner_html = ( 'pill' === $trigger_style || $trigger_mixed ) ? $pill_and_badge_html : $icon_and_badge_html;

// The pill trigger's name was built above ($sgs_cart_label_templates); the count is filled in here, and by view.js on every change.
if ( null !== $sgs_cart_label_templates ) {
	$trigger_label = str_replace( '{count}', (string) $ssr_count, 1 === $ssr_count ? $sgs_cart_label_templates['one'] : $sgs_cart_label_templates['other'] );
}

// ── Trigger markup (FR-36-10) ──────────────────────────────────────────────
// The mode decides the ELEMENT: an <a> for link (full no-JS fallback), a real
// <button> for flyout/drawer. Built in includes/helpers-cart-panel.php — see
// the note on the panel builders below for why it cannot live in this folder.
$trigger_args = array(
	'cart_url'      => $cart_url,
	'trigger_label' => $trigger_label,
	'panel_id'      => $panel_id,
	'drawer_id'     => $drawer_id,
);

$trigger_mode = ( 'link' === $effective_mode || ! $has_panel ) ? 'link' : $effective_mode;
$trigger_html = sgs_cart_trigger_html( $trigger_mode, $trigger_inner_html, $trigger_args );

// ── Panel markup (FR-36-19) ────────────────────────────────────────────────
// flyout and drawer share ONE body skeleton and differ only in the wrapper
// element their ARIA pattern requires (FR-36-10) — which is what lets a single
// `displayMode` attribute swap DISCLOSURE for DIALOG without forking markup.
// Both builders live in includes/helpers-cart-panel.php: `--webpack-copy-php`
// only copies PHP paths named in block.json, so a sibling file in THIS
// directory would never reach build/ and would fatal in production, whereas
// includes/ ships as source and already hosts every shared render helper.
// ── Drawer additions: the gift box and the centred empty state. Each prints nothing until its setting is on. ──────────────
$gift_box_html    = '';
$empty_state_html = '';
$upsell_html      = '';
// The block's inner blocks (a gift note, an upsell, a line of text) become the panel's extras area.
$extras_html      = trim( (string) $content );
$extras_placement = in_array( $attributes['panelExtrasPlacement'] ?? '', array( 'above-totals', 'below-totals' ), true )
	? (string) $attributes['panelExtrasPlacement']
	: 'after-items';
if ( $has_panel ) {
	if ( ! empty( $attributes['panelGiftShow'] ) ) {
		// The route and the session value belong to sgs/gift-order; the box only reads and writes them (view script: panel-gift.js).
		$gift_limits   = class_exists( '\SGS\Blocks\Gift_Order\Gift_Order_Session' ) ? \SGS\Blocks\Gift_Order\Gift_Order_Session::limits() : array(
			'to'      => 100,
			'message' => 500,
		);
		$gift_box_html = sgs_cart_gift_box_html(
			array(
				'id'            => $panel_id,
				'label'         => (string) ( $attributes['panelGiftLabel'] ?? __( 'This is a gift', 'sgs-blocks' ) ),
				'help'          => (string) ( $attributes['panelGiftHelp'] ?? '' ),
				'to_label'      => (string) ( $attributes['panelGiftToLabel'] ?? __( 'Who is it for?', 'sgs-blocks' ) ),
				'message_label' => (string) ( $attributes['panelGiftMessageLabel'] ?? __( 'Gift note', 'sgs-blocks' ) ),
				'rest_url'      => esc_url_raw( rest_url( 'sgs/v1/cart/gift' ) ),
				'nonce'         => wp_create_nonce( 'wp_rest' ),
				'to_max'        => (int) $gift_limits['to'],
				'message_max'   => (int) $gift_limits['message'],
				'placement'     => 'after-items' === ( $attributes['panelGiftPlacement'] ?? 'footer' ) ? 'after-items' : 'footer',
			)
		);
		if ( class_exists( '\SGS\Blocks\Gift_Order\Gift_Order_Store_Api' ) ) {
			// Lets the cart response carry the gift value on this page, before WooCommerce preloads the cart.
			\SGS\Blocks\Gift_Order\Gift_Order_Store_Api::ensure_registered();
		}
	}

	$empty_product = null;
	$empty_pid     = absint( $attributes['emptyProductId'] ?? 0 );
	if ( $empty_pid > 0 && function_exists( 'wc_get_product' ) ) {
		$empty_wc_product = wc_get_product( $empty_pid );
		if ( $empty_wc_product && 'publish' === get_post_status( $empty_pid ) ) {
			$empty_product               = sgs_cart_empty_product( $empty_wc_product );
			$empty_product['rest_url']   = esc_url_raw( rest_url( 'sgs/v1/cart/add-item' ) );
			$empty_product['nonce']      = wp_create_nonce( 'wp_rest' );
			$empty_product['price_text'] = html_entity_decode( wp_strip_all_tags( wc_price( (float) $empty_product['price'] ) ), ENT_QUOTES, 'UTF-8' );
		}
	}
	$empty_image = SGS_Media_Element::render(
		sgs_media_item_slot_for( $block, 'emptyImage', array( 'image', 'svg' ), 'content' ),
		$attributes,
		array(
			// The picture's own scope class: its sizing rules (width, height, limits, ratio) must not print under `$uid`,
			// which is also the drawer dialog's class.
			'uid'       => $uid . '-empty',
			'block'     => 'sgs/cart',
			'in_editor' => defined( 'REST_REQUEST' ) && REST_REQUEST,
		)
	);
	if ( '' !== (string) $empty_image['css'] ) {
		$scoped_css[] = (string) $empty_image['css'];
	}
	// The upsell row: one product offered under the basket lines, added the way the empty state's button adds its product.
	$upsell_pid = absint( $attributes['upsellProductId'] ?? 0 );
	if ( $upsell_pid > 0 && function_exists( 'wc_get_product' ) ) {
		$upsell_wc_product = wc_get_product( $upsell_pid );
		if ( $upsell_wc_product && 'publish' === get_post_status( $upsell_pid ) ) {
			$upsell_product               = sgs_cart_empty_product( $upsell_wc_product );
			$upsell_product['name']       = wp_strip_all_tags( (string) $upsell_wc_product->get_name() );
			$upsell_product['rest_url']   = esc_url_raw( rest_url( 'sgs/v1/cart/add-item' ) );
			$upsell_product['nonce']      = wp_create_nonce( 'wp_rest' );
			$upsell_product['price_text'] = html_entity_decode( wp_strip_all_tags( wc_price( (float) $upsell_product['price'] ) ), ENT_QUOTES, 'UTF-8' );
			$upsell_html                  = sgs_cart_upsell_html(
				array(
					'product'      => $upsell_product,
					'title'        => (string) ( $attributes['upsellTitle'] ?? '' ),
					'text'         => (string) ( $attributes['upsellText'] ?? '' ),
					'button_label' => (string) ( $attributes['upsellButtonLabel'] ?? '' ),
					'image_html'   => false === ( $attributes['upsellShowImage'] ?? true ) ? '' : (string) $upsell_wc_product->get_image(
						'woocommerce_gallery_thumbnail',
						array(
							'class'   => 'sgs-cart__panel-upsell-image',
							'alt'     => '',
							'loading' => 'lazy',
						)
					),
				)
			);
		}
	}

	$empty_state_html = sgs_cart_empty_state_html(
		array(
			'heading'      => $empty_cart_message,
			'body'         => (string) ( $attributes['emptyBody'] ?? '' ),
			'image_html'   => (string) $empty_image['html'],
			'product'      => $empty_product,
			'button_label' => (string) ( $attributes['emptyButtonLabel'] ?? '' ),
			'link_label'   => $empty_cart_cta,
			'link_url'     => (string) ( $attributes['emptyCtaUrl'] ?? '' ),
			'shop_url'     => $shop_url,
		)
	);
}

$panel_args = array(
	'uid'                => $uid,
	'panel_id'           => $panel_id,
	'drawer_id'          => $drawer_id,
	'panel_heading'      => $panel_heading,
	'empty_cart_message' => $empty_cart_message,
	'empty_cart_cta'     => $empty_cart_cta,
	'shop_url'           => $shop_url,
	'cart_url'           => $cart_url,
	'checkout_url'       => $checkout_url,
	'view_cart_label'    => $view_cart_label,
	'checkout_label'     => $checkout_label,
	'show_count'         => ! empty( $attributes['panelShowCount'] ),
	'keep_pennies'       => ! empty( $attributes['panelKeepPennies'] ),
	'show_view_cart'     => ! isset( $attributes['panelShowViewCart'] ) || ! empty( $attributes['panelShowViewCart'] ),
	'view_style'         => 'text-link' === ( $attributes['panelViewStyle'] ?? 'outline' ) ? 'text-link' : 'outline',
	'actions_layout'     => 'stacked' === ( $attributes['panelActionsLayout'] ?? 'row' ) ? 'stacked' : 'row',
	'tax_note'           => (string) ( $attributes['panelTaxNote'] ?? __( 'Shipping and taxes calculated at checkout.', 'sgs-blocks' ) ),
	'instalments_note'   => (string) ( $attributes['panelInstalmentsNote'] ?? '' ),
	'instalments_count'  => absint( $attributes['panelInstalmentsCount'] ?? 3 ),
	'close_html'         => 'drawer' === $effective_mode ? sgs_cart_close_button_html() : '',
	'remove_style'       => 'text' === ( $attributes['itemRemoveStyle'] ?? 'icon' ) ? 'text' : 'icon',
	'remove_label'       => (string) ( $attributes['itemRemoveLabel'] ?? __( 'Remove', 'sgs-blocks' ) ),
	'show_qty'           => ! isset( $attributes['itemShowQty'] ) || ! empty( $attributes['itemShowQty'] ),
	'remove_place'       => 'inline-end' === ( $attributes['itemRemovePlacement'] ?? 'under' ) ? 'inline-end' : 'under',
	'qty_style'          => 'stepper' === ( $attributes['itemQtyStyle'] ?? 'input' ) ? 'stepper' : 'input',
	'show_save'          => ! isset( $attributes['itemShowSaveForLater'] ) || ! empty( $attributes['itemShowSaveForLater'] ),
	'show_add_options'   => ! empty( $attributes['itemShowAddOptions'] ),
	'add_options_label'  => sanitize_text_field( $attributes['itemAddOptionsLabel'] ?? '' ),
	'gift_html'          => $gift_box_html,
	'upsell_html'        => $upsell_html,
	'extras_html'        => $extras_html,
	'extras_placement'   => $extras_placement,
	'empty_state_html'   => $empty_state_html,
);

$panel_html = $has_panel
	? sgs_cart_panel_wrapper_html( $effective_mode, sgs_cart_panel_body_html( $panel_args ), $panel_args )
	: '';

// ── Scrim (Wave 3C U-2, family M-14) — the see-through layer dimming the
// page behind the open drawer. Only the drawer display mode has a backdrop;
// flyout is a plain popover with no page-dimming. Shared helper + design:
// includes/helpers-scrim.php
// (Addendum A). The open selector is the NON-MODAL `[open]` form (this
// dialog is opened via store('sgs/nav') `showModal()` in modal mode, but
// resolveDrawerMode() in store.js also supports a non-modal `.show()` path
// for a partial-width anchor — `[open]` matches both). `data-sgs-nav-scrim`
// carries the SAME drawer-ref value as the trigger's `drawerRef` context and
// the dialog's own id, so store.js's resolveScrim() can find this element.
if ( $has_panel && 'drawer' === $effective_mode ) {
	// The scrim fades with the drawer slide (panelSlideDuration / panelSlideEasing, resolved as
	// includes/helpers-cart-panel-css.php resolves them for the panel); scrimFadeDuration sets its own
	// time. With neither set the helper's own 200ms default applies.
	$scrim_args = array(
		'open' => '.' . $uid . '.sgs-cart__panel--drawer[open]',
		'data' => array( 'sgs-nav-scrim' => $drawer_id ),
	);
	$scrim_fade = sgs_flat_duration_ms( $attributes['scrimFadeDuration'] ?? 0, 0 );
	$slide_ms   = sgs_flat_duration_ms( $attributes['panelSlideDuration'] ?? 0, 0 );
	if ( $scrim_fade > 0 ) {
		$scrim_args['enter_ms'] = $scrim_fade;
		$scrim_args['exit_ms']  = $scrim_fade;
	} elseif ( $slide_ms > 0 ) {
		$scrim_args['enter_ms'] = $slide_ms;
		$scrim_args['exit_ms']  = $slide_ms;
	}
	if ( '' !== (string) ( $attributes['panelSlideEasing'] ?? '' ) ) {
		$scrim_args['easing'] = sgs_motion_easing_css( (string) $attributes['panelSlideEasing'], (string) ( $attributes['panelSlideEasingCustom'] ?? '' ), 'ease-out' );
	}
	$scrim_css = sgs_scrim_render( $attributes, $uid, $scrim_args );
	if ( '' !== $scrim_css ) {
		$scoped_css[] = $scrim_css;
	}
}

// Wrap settings of the panel's rows. The panel carries the uid class itself (the nav store re-parents the drawer).
if ( $has_panel ) {
	$scoped_css[] = sgs_flex_wrap_css(
		$attributes,
		'.' . $uid . '.sgs-cart__panel',
		array(
			'itemActionsFlexWrap'  => '.sgs-cart__item-actions',
			'panelActionsFlexWrap' => '.sgs-cart__panel-actions',
		)
	);
}

// The "added to basket" message is one page-wide toast (class-sgs-toast.php); this block is the shop's switch for showing
// it. Merged into the toast store's server state, so it reaches the toast whichever block asked for it.
if ( isset( $attributes['showAddedMessage'] ) && ! $attributes['showAddedMessage'] && function_exists( 'wp_interactivity_state' ) ) {
	wp_interactivity_state( 'sgs/toast', array( 'hideSuccess' => true ) );
}

// ── Emit the scoped <style> then the trigger + (optional) panel. ────────────
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $scoped_css entries are all pre-sanitised (sgs_colour_value/sgs_css_length/wp_style_engine_get_styles); $wrapper_attributes from get_block_wrapper_attributes(); $trigger_html/$panel_html built entirely from esc_url/esc_attr/esc_html above plus trusted Lucide SVG + wp_interactivity_data_wp_context() (self-escaping).
if ( $scoped_css ) :
	?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); ?></style>
	<?php
endif;
?>
<div <?php echo $wrapper_attributes; ?>>
	<?php echo $trigger_html; ?>
	<?php echo $panel_html; ?>
</div>
<?php
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
