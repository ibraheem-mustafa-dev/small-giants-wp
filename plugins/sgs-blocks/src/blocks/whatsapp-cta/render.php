<?php
/**
 * Server-side render for the SGS WhatsApp CTA block.
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 * (`color` support is declared false/false — inert; skip-serialised too for
 * forward-compat, but no native colour is ever emitted by it.)
 *
 * BOX-GROUP (contract §B): padding / margin / border-radius are box objects.
 * Base padding/margin/border-radius are all block-private tier-object attrs
 * (padding/margin/borderRadius, desktop key), emitted scoped via
 * wp_style_engine_get_styles(); tiers = paddingTablet/paddingMobile/
 * marginTablet/marginMobile/borderRadiusTablet/borderRadiusMobile object
 * attrs (scoped @media 1023/767). No WP-native style.spacing or
 * style.border.radius support remains on this block (retired 2026-09-11 —
 * border-radius was the last of the three to go private).
 *
 * Contract §B3 (single-semantic-element blocks): the <a> IS the block root —
 * NO wrapper <div> (mirrors sgs/button, D288). It carries the BEM block class,
 * the BEM element class (__btn), the variant/visibility classes, the scoped
 * uid CLASS, and the anchor `id`.
 *
 * @since 2026-07-10  no-inline + single-root migration.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused - no InnerBlocks).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// [D-tier-object-render-fix 2026-09-06]
// Group 1 folded padding/margin into owned tier-object attrs
// {desktop,tablet,mobile}, but this block's own scoped CSS below still
// reads the pre-migration flat shape (a plain box for the base value,
// plus four separate flat attrs for the tablet/mobile overrides --
// block.json no longer declares any of those four). Normalise once,
// into fresh locals only -- every literal reference below has been
// redirected to these instead of writing back into $attributes.
// Fixed 2026-09-06: sgs_responsive_normalise_object() lives in
// helpers-responsive.php, which this file's own render-helpers.php
// require below WOULD load -- but too late, since these two calls run
// before that require executes. A block whose render.php is the first
// SGS block PHP to run in a request (nav-menu in the site header, on
// every page) fatals with "Call to undefined function" before any
// other block's render.php has had a chance to load it. Requiring the
// defining file directly, here, removes the load-order dependency.
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
$sgs_tor_padding_tiers   = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers    = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-press.php';
require_once __DIR__ . '/variant-render.php';

$phone_number    = $attributes['phoneNumber'] ?? '';
$message         = $attributes['message'] ?? '';
$variant         = $attributes['variant'] ?? 'floating';
$label           = $attributes['label'] ?? '';
$show_on_obj     = sgs_responsive_normalise_object( $attributes['showOn'] ?? null );
$show_on_mobile  = $show_on_obj['mobile'] ?? true;
$show_on_desktop = $show_on_obj['desktop'] ?? true;
// The ground is WhatsApp's brand colour from the brand registry (not a theme palette slug); a colour set on the block wins.
$wa_brand        = sgs_brand_by_slug( 'whatsapp' );
$wa_brand_colour = sgs_colour_value( (string) ( $wa_brand['colour'] ?? '' ) );
$bg_colour       = '' !== (string) ( $attributes['backgroundColour'] ?? '' ) ? sgs_colour_value( $attributes['backgroundColour'] ) : $wa_brand_colour;
$bg_gradient     = sgs_css_gradient_value( $attributes['backgroundColourGradient'] ?? '' );
// backgroundColourHover (2026-09-06, FILL closeout) — the button's :hover rule
// previously only animated opacity/transform (style.css), no colour change
// existed. Empty means "no override" — the hover rule below falls back to the
// resting background-colour/gradient, matching the frontend's own precedent.
$bg_colour_hover   = '' !== (string) ( $attributes['backgroundColourHover'] ?? '' ) ? sgs_colour_value( $attributes['backgroundColourHover'] ) : '';
$bg_gradient_hover = sgs_css_gradient_value( $attributes['backgroundColourHoverGradient'] ?? '' );
$anchor            = isset( $attributes['anchor'] ) ? sanitize_html_class( $attributes['anchor'] ) : '';

// Floating variant settings — both OFF by default (0), so an existing
// floating button with neither attribute stored renders exactly as before.
$floating_scroll_threshold = max( 0, (int) ( $attributes['floatingScrollThreshold'] ?? 0 ) );
$floating_hide_label_below = max( 0, (int) ( $attributes['floatingHideLabelBelow'] ?? 0 ) );
// A floating button only gets a VISIBLE label when the client has typed one —
// otherwise it renders icon-only exactly as before this feature existed.
$floating_has_visible_label = ( 'floating' === $variant && $label );
// Step-aside-near-inline (default true) — the floating button hides itself
// while any non-floating sgs/whatsapp-cta (inline/banner/card) is on screen,
// so the same CTA never shows twice at once. view.js reads this data
// attribute (frontend JS has no access to block attributes, only rendered
// markup) and runs an IntersectionObserver only when it is present.
$floating_hide_near_inline = ! isset( $attributes['floatingHideNearInline'] ) || (bool) $attributes['floatingHideNearInline'];

// An empty number falls back to the site's WhatsApp link in Site Info
// (socials.whatsapp, e.g. https://wa.me/447...), so one business setting feeds
// every WhatsApp button; a number typed on the block still wins.
if ( '' === trim( (string) $phone_number ) ) {
	$phone_number = preg_match( '#wa\.me/\+?(\d+)#i', (string) \SGS\Blocks\Sgs_Site_Info::get( 'socials.whatsapp', '' ), $wa_match ) ? $wa_match[1] : '';
}

// "Share this post" (off by default): a WhatsApp message holding the title and link of the post this button sits in,
// sent to whichever contact the reader picks. With no post here it is the ordinary chat link below.
$share_url = '';
if ( ! empty( $attributes['shareCurrentPost'] ) ) {
	require_once dirname( __DIR__, 3 ) . '/includes/helpers-link-source.php';
	$share_url = sgs_link_source_href( 'share-whatsapp', '' );
}

// Do not render if no phone number is set and there is no post to share.
if ( ! $phone_number && '' === $share_url ) {
	return;
}

// Build WhatsApp URL — phone number contains only digits, rawurlencode the message.
$clean_phone     = preg_replace( '/[^0-9]/', '', (string) $phone_number );
$encoded_message = $message ? rawurlencode( $message ) : '';
$wa_url          = 'https://wa.me/' . $clean_phone;
if ( $encoded_message ) {
	$wa_url .= '?text=' . $encoded_message;
}
if ( '' !== $share_url ) {
	$wa_url = $share_url;
}

// ---------------------------------------------------------------------------
// Box-object interface contract §1 + security §D sanitisers (mirrors
// sgs/heading + sgs/button).
// ---------------------------------------------------------------------------

// CSS-length sanitiser — strips everything except digits, dot, %, and unit
// letters so an object-attr side/corner value can never break out of its
// declaration.
// Base padding/margin — block-private tier-object attrs (padding/margin,
// desktop key), passed straight to the style engine which formats + sanitises.
$base_padding_obj = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_padding_obj[ $spacing_side ] = $spacing_value;
		}
	}
}
$base_margin_obj = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_margin_obj[ $spacing_side ] = $spacing_value;
		}
	}
}

// Responsive tiers — SGS custom object attrs.
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// Visibility classes.
$visibility_classes = array();
if ( ! $show_on_mobile ) {
	$visibility_classes[] = 'sgs-whatsapp-cta--hide-mobile';
}
if ( ! $show_on_desktop ) {
	$visibility_classes[] = 'sgs-whatsapp-cta--hide-desktop';
}

// ---------------------------------------------------------------------------
// Scoped CSS assembly. uid is content-addressed (mirrors sgs/heading) and
// used as a CLASS (never an id) — the anchor id, when set, is free to occupy
// the element's single `id`.
// ---------------------------------------------------------------------------

$uid      = 'sgs-wac-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-whatsapp-cta';

$scoped_css = array();

// --- Button colour/background (scoped). ---
$btn_decls = array();
if ( $bg_colour ) {
	$btn_decls[] = 'background-color:' . $bg_colour;
}
if ( '' !== $bg_gradient ) {
	$btn_decls[] = 'background-image:' . $bg_gradient;
}
// backgroundColourHover/backgroundColourHoverGradient (2026-09-06, FILL
// closeout) — a real gap: the button's :hover rule (style.css) previously only
// animated opacity/transform. Falls back to the resting colour/gradient when
// unset, touch-guarded via sgs_hover_state_rules() (same mechanism as the
// icon-gradient rollout earlier this week — a tap must not stick a hover
// colour on a touchscreen).
$btn_hover_decls = array();
if ( '' !== $bg_colour_hover ) {
	$btn_hover_decls[] = 'background-color:' . $bg_colour_hover;
}
if ( '' !== $bg_gradient_hover ) {
	$btn_hover_decls[] = 'background-image:' . $bg_gradient_hover;
} elseif ( '' !== $bg_colour_hover && '' !== $bg_gradient ) {
	// Hover colour set, no hover gradient — keep the RESTING gradient painting
	// on top rather than letting a plain hover colour silently blank it out.
	$btn_hover_decls[] = 'background-image:' . $bg_gradient;
}
if ( $btn_hover_decls ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $btn_hover_decls ) );
}
// Pressed look (helpers-button-press.php): the `default` preset's `active-transform` / `active-shadow`, printed only
// when the site sets one. The <a> is the button, so the doubled uid class (0,4,0 with :active) outranks the hover rules.
$press_rule = sgs_button_press_rule_for( '.' . $uid . '.' . $uid . '.sgs-whatsapp-cta__btn', 'default', '', true );
if ( '' !== $press_rule ) {
	$scoped_css[] = $press_rule;
}
// Space between the icon and the label (iconGap); unset keeps style.css's gap.
if ( '' !== (string) ( $attributes['iconGap'] ?? '' ) ) {
	$btn_decls[] = 'gap:' . sgs_css_length_value( (string) $attributes['iconGap'] );
}
// Minimum height (minHeight); unset keeps the variant's style.css minimum.
$sgs_wa_min_height = sgs_css_length_value( (string) ( $attributes['minHeight'] ?? '' ) );
if ( '' !== $sgs_wa_min_height ) {
	$btn_decls[] = 'min-height:' . $sgs_wa_min_height;
	$btn_decls[] = '--sgs-wa-min-height:' . $sgs_wa_min_height;
}
// Icon size (iconSize): the glyph is square, so one length sets both sides.
if ( '' !== (string) ( $attributes['iconSize'] ?? '' ) ) {
	$icon_size    = sgs_css_length_value( (string) $attributes['iconSize'] );
	$scoped_css[] = '.' . $uid . ' .sgs-whatsapp-cta__icon{width:' . $icon_size . ';height:' . $icon_size . ';}';
}
// Box shadow (shape + colour, resting and hover) through the shared composer; the focus system draws on
// box-shadow, so each drawn shadow is paired with --sgs-focus-under. Unset keeps style.css's own shadow.
$box_shadow_decls = sgs_shadow_decls(
	$attributes,
	array(
		'base'         => 'boxShadow',
		'colour'       => 'boxShadowColour',
		'hover'        => 'boxShadowHover',
		'hover_colour' => 'boxShadowColourHover',
	),
	'sgs/whatsapp-cta'
);
$btn_decls        = array_merge( $btn_decls, sgs_focus_under_decls( $box_shadow_decls['normal'] ) );
if ( $box_shadow_decls['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', sgs_focus_under_decls( $box_shadow_decls['hover'] ) ) );
}
// Floating offset from the viewport edges (floatingOffset); unset keeps style.css's 24px.
if ( 'floating' === $variant ) {
	$btn_decls = array_merge( $btn_decls, sgs_whatsapp_cta_floating_offset_decls( $attributes ) );
}
if ( $btn_decls ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $btn_decls ) . ';}';
}
// The card variant's round icon badge is always WhatsApp's brand colour, whatever ground the card itself takes.
if ( 'card' === $variant && '' !== $wa_brand_colour ) {
	$scoped_css[] = $root_sel . ' .sgs-whatsapp-cta__icon-badge{background-color:' . $wa_brand_colour . ';}';
}

// --- Label (text) colour — separate rule, D636 gradient-capable. Scoped to
// the label SPAN itself, not the root <a> (D948 fix, 2026-09-04): `color`
// inherits from the root to the child span, but `background-image`/
// `background-clip` do not, so a gradient set on $root_sel left the visible
// label text with inherited color:transparent and no gradient behind it —
// invisible, live-verified on the sandybrown canary.
//
// Hover state (colour-conformance bg-layer pass, 2026-09-07): the label span
// (.sgs-whatsapp-cta__label) is a SEPARATE selector from $root_sel, where
// backgroundColour/backgroundColourHover actually paint (render.php ~196-199)
// — confirmed via block.json's own attrMap note (labelColourGradient re-keyed
// 2026-09-06 to css:color-gradient precisely so this element's manifest entry
// no longer collides with the root's real background-fill gradient). No
// sgs_block_background_layer_css() precondition is needed: this selector
// never paints a background at all. sgs_text_states_css() handles both
// states + both gradient fallback rules in one call. ---
$scoped_css[] = sgs_text_states_css(
	'.' . $uid . ' .sgs-whatsapp-cta__label',
	$attributes,
	array(
		'base'           => 'labelColour',
		'hover'          => 'labelColourHover',
		'gradient'       => 'labelColourGradient',
		'hover_gradient' => 'labelColourHoverGradient',
	)
);

// --- Icon colour follows the label colour. The glyph fills with currentColor, so it
// takes its own `color`; the label rule above only reaches the label span. Flat
// label colours only: a label gradient (background-clip:text) cannot paint an SVG
// fill, so the icon then keeps the button's own colour. Hover is keyed to the whole
// button (touch-guarded through sgs_hover_state_rules()), matching the label.
//
// EXCEPT in the card variant. There the glyph sits alone inside
// .sgs-whatsapp-cta__icon-badge, a filled circle whose own style.css rule sets the
// glyph colour to text-inverse; the label text sits in a separate column. Following
// labelColour there paints `color` straight onto the <svg>, and a declaration on the
// child always beats the badge's inherited one, so the glyph took labelColour's
// default ('text') and rendered dark on the green badge. The other three variants
// put glyph and label side by side on one surface, where following the label is
// right. ---
$icon_follows_label = 'card' !== $variant;
$icon_colour_sel    = $root_sel . ' .sgs-whatsapp-cta__icon';
$icon_label_flat    = ! $icon_follows_label || '' !== (string) ( $attributes['labelColourGradient'] ?? '' ) ? '' : (string) ( $attributes['labelColour'] ?? '' );
$icon_label_hover   = ! $icon_follows_label || '' !== (string) ( $attributes['labelColourHoverGradient'] ?? '' ) ? '' : (string) ( $attributes['labelColourHover'] ?? '' );
if ( '' !== $icon_label_flat ) {
	$scoped_css[] = $icon_colour_sel . '{color:' . sgs_colour_value( $icon_label_flat ) . ';}';
}
if ( '' !== $icon_label_hover ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, 'color:' . sgs_colour_value( $icon_label_hover ), ':focus-visible', ' .sgs-whatsapp-cta__icon' );
}

// --- Base spacing + border-radius via the stable core style engine (skip-
// serialised in block.json — exactly how WP core outputs `layout` support). ---

$base_style_engine_args = array();

$base_spacing = array();
if ( ! empty( $base_padding_obj ) ) {
	$base_spacing['padding'] = $base_padding_obj;
}
if ( ! empty( $base_margin_obj ) ) {
	$base_spacing['margin'] = $base_margin_obj;
}
if ( ! empty( $base_spacing ) ) {
	$base_style_engine_args['spacing'] = $base_spacing;
}

if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css[] = $base_scoped_styles['css'];
	}
}

// --- Block-root border (corner radius at three tiers) through the shared
// assembler. The base rule prints before the tier rules so a tablet or mobile
// radius (same specificity) wins inside its media query. ---
$border = sgs_border_element_decls( $attributes, '', $root_sel );
if ( $border['base'] ) {
	$scoped_css[] = $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );

// --- Responsive padding/margin/border-radius tiers — hand-built shorthand,
// scoped @media on the SAME root selector (tablet ≤1023px, mobile ≤767px). ---
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

$tablet_box_decls = array();
if ( null !== $padding_tab_val ) {
	$tablet_box_decls[] = "{$padding_tab_val}";
}
if ( null !== $margin_tab_val ) {
	$tablet_box_decls[] = "{$margin_tab_val}";
}
$tablet_box_decls = array_merge( $tablet_box_decls, $border['tablet'] );
if ( $tablet_box_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $tablet_box_decls ) );
}

$mobile_box_decls = array();
if ( null !== $padding_mob_val ) {
	$mobile_box_decls[] = "{$padding_mob_val}";
}
if ( null !== $margin_mob_val ) {
	$mobile_box_decls[] = "{$margin_mob_val}";
}
$mobile_box_decls = array_merge( $mobile_box_decls, $border['mobile'] );
if ( $mobile_box_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mobile_box_decls ) );
}

// --- Scoped typography for the label element (unchanged mechanism — the
// label span is still a nested child of the root). ---
$label_selector = '.' . $uid . ' .sgs-whatsapp-cta__label';
$typo_css       = sgs_typography_css_rule( $attributes, 'label', $label_selector, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $typo_css ) {
	$scoped_css[] = $typo_css;
}

// --- Card variant: title/sub-line colour + typography + border colour. ---
if ( 'card' === $variant ) {
	$scoped_css = array_merge( $scoped_css, sgs_whatsapp_cta_card_css( $attributes, $uid, $root_sel ) );

	// `.sgs-whatsapp-cta__card-text` is the card variant's counterpart to the
	// plain `.sgs-whatsapp-cta__label` span (title+subline wrapper rather than
	// a single text node) — there is no dedicated cardText*TextWrap attribute,
	// so `labelTextWrap` (the block's one text-wrap control) owns the wrapper's
	// value here too when set, overriding style.css's `text-wrap: pretty`
	// default via the sanctioned var(--sgs-x, <default>) pattern
	// (check-hardcoded-render-defaults.js F3). Allowlist matches
	// helpers-typography.php::sgs_typography_css_rule()'s own $allowed_wraps.
	$label_text_wrap = (string) ( $attributes['labelTextWrap'] ?? '' );
	$allowed_wraps   = array( 'wrap', 'nowrap', 'balance', 'pretty', 'stable' );
	if ( '' !== $label_text_wrap && in_array( $label_text_wrap, $allowed_wraps, true ) ) {
		$scoped_css[] = '.' . $uid . ' .sgs-whatsapp-cta__card-text{--sgs-whatsapp-cta-card-text-wrap:' . $label_text_wrap . ';}';
	}
}

// --- Floating variant: collapse the visible-label pill to icon-only below
// the configured viewport width (0 = never, the default). ---
$floating_hide_css = sgs_whatsapp_cta_floating_hide_label_css( $root_sel, $floating_hide_label_below, $floating_has_visible_label );
if ( '' !== $floating_hide_css ) {
	$scoped_css[] = $floating_hide_css;
}

// ---------------------------------------------------------------------------
// Root element classes + attributes. Contract §B3: the <a> IS the block root
// (no wrapper <div>) — it carries the block class, the BEM element class
// (__btn — this element also plays the role of the "button"), the variant +
// visibility classes, and the scoped uid class.
// ---------------------------------------------------------------------------

$root_classes = array_merge(
	array(
		'wp-block-sgs-whatsapp-cta',
		'sgs-whatsapp-cta',
		'sgs-whatsapp-cta--' . sanitize_html_class( $variant ),
		'sgs-whatsapp-cta__btn',
		$uid,
	),
	$visibility_classes
);

$root_attr_args = array( 'class' => implode( ' ', $root_classes ) );
if ( $anchor ) {
	$root_attr_args['id'] = $anchor;
}
// Per-instance scroll threshold, read by view.js (frontend JS has no access
// to block attributes — only the rendered markup). 0 = always visible.
if ( 'floating' === $variant ) {
	$root_attr_args['data-scroll-threshold'] = (string) $floating_scroll_threshold;
	if ( $floating_hide_near_inline ) {
		$root_attr_args['data-sgs-wa-hide-near-inline'] = 'true';
	}
}
$wrapper_attributes = get_block_wrapper_attributes( $root_attr_args );

// Accessible label: use custom label, fall back to generic.
$accessible_label = $label ? $label : __( 'Chat on WhatsApp', 'sgs-blocks' );

// aria-label only needed when there is no visible text label (floating variant).
$aria_label_attr = ( 'floating' === $variant )
	? ' aria-label="' . esc_attr( $accessible_label ) . '"'
	: '';

// WhatsApp logo, coloured by CSS through currentColor (includes/helpers-brand-glyphs.php).
$whatsapp_svg = sgs_whatsapp_glyph_svg( 'sgs-whatsapp-cta__icon' );

if ( $scoped_css ) {
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving
	// CSS combinators like `>` intact (matches sgs/heading + SGS_Container_Wrapper).
	// Every value reaching $scoped_css is pre-sanitised (sgs_css_length_value(),
	// allowlists/enums, sgs_colour_value(), wp_style_engine_get_styles(),
	// sgs_typography_css_rule()), so no un-sanitised value survives here.
	echo '<style>' . wp_strip_all_tags( implode( '', $scoped_css ) ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style>
}

?>
<a
	href="<?php echo esc_url( $wa_url ); ?>"
	<?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() returns pre-escaped markup. ?>
	target="_blank"
	rel="noopener noreferrer"
	<?php echo $aria_label_attr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- value is built from esc_attr()-wrapped output. ?>
>
	<?php if ( 'card' === $variant ) : ?>
		<?php echo sgs_whatsapp_cta_card_markup( $attributes, $whatsapp_svg ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from wp_kses_post()/the hardcoded SVG constant inside the helper. ?>
	<?php else : ?>
		<?php echo $whatsapp_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- SVG is a hardcoded constant with no user input. ?>
		<?php if ( $floating_has_visible_label ) : ?>
			<span class="sgs-whatsapp-cta__label sgs-whatsapp-cta__label--floating"><?php echo esc_html( $label ); ?></span>
		<?php elseif ( 'floating' === $variant ) : ?>
			<span class="sgs-sr-only"><?php echo esc_html( $accessible_label ); ?></span>
		<?php elseif ( $label ) : ?>
			<span class="sgs-whatsapp-cta__label"><?php echo esc_html( $label ); ?></span>
		<?php endif; ?>
	<?php endif; ?>
</a>
