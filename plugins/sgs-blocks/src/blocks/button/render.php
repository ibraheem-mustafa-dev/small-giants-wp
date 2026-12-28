<?php
/**
 * Server-side render for the SGS Button block.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — no InnerBlocks).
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
$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-link-source.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-add-to-basket.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-site-info-label.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-icon-circle.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-focus.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-preset-names.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-press.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-shared-rules.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-icon-gap-hover.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-link-underline.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-button-inner-kses.php';

// ---------------------------------------------------------------------------
// 1. Extract and sanitise attributes.
// ---------------------------------------------------------------------------

// inheritStyle no longer gates any styling (preset-as-seed model — every
// button paints entirely from its own attributes). It still records which
// preset the editor's "Style preset" dropdown last applied, surfaced as a
// data attribute for support/debugging (e.g. "which buttons are still on
// their original preset vs hand-tweaked").
$inherit_style = isset( $attributes['inheritStyle'] ) ? sanitize_text_field( $attributes['inheritStyle'] ) : 'primary';
// The style is `link`, `custom` or a preset name (helpers-button-preset-names.php: the starters, and the snapshot's own
// names on a site that opted in); any other value falls back to the default, primary.
if ( ! in_array( $inherit_style, array( 'link', 'custom' ), true ) ) {
	$inherit_style = '' !== sgs_button_preset_resolve( $inherit_style ) ? sgs_button_preset_resolve( $inherit_style ) : 'primary';
}
$label         = isset( $attributes['label'] ) ? $attributes['label'] : 'Click Here';

// LINK contract (Spec 35 §2 row-opens-popover shape) — internal-link
// resolution. `linkId`/`linkKind` are written by the LinkControl popover
// (`link-popover.js`) when an operator picks an internal page/post/term from
// search results; `url` is the plain string a raw pasted URL uses, and is
// ALSO what LinkControl auto-fills as a preview when an internal result is
// picked — so `url` alone can't prove which path fired. Resolving the
// CURRENT permalink from the ID at render time (rather than trusting the
// stored url string) is what keeps the link correct after the target page's
// slug changes. `url` stays authoritative whenever there is no id, OR the id
// no longer resolves (e.g. the target was deleted) — never break an existing
// stored link.
// Named $sgs_link_id (not $link_id) — WPCS flags $link_id as a WordPress
// global override (the legacy Links Manager bookmark API used a global of
// that exact name).
$sgs_link_id  = isset( $attributes['linkId'] ) ? absint( $attributes['linkId'] ) : 0;
$link_kind    = isset( $attributes['linkKind'] ) ? sanitize_text_field( $attributes['linkKind'] ) : '';
$resolved_url = '';
if ( $sgs_link_id ) {
	if ( 'taxonomy' === $link_kind ) {
		$term_link    = get_term_link( $sgs_link_id );
		$resolved_url = is_wp_error( $term_link ) ? '' : $term_link;
	} else {
		$permalink    = get_permalink( $sgs_link_id );
		$resolved_url = $permalink ? $permalink : '';
	}
}
$stored_url    = isset( $attributes['url'] ) ? (string) $attributes['url'] : '';
$effective_url = $resolved_url ? $resolved_url : $stored_url;

// Link source (Site Info + fixed destinations) — an operator can point the
// button's href at a live Site Info value, or a fixed destination the block
// itself resolves, instead of a typed URL. 'url' (the default) leaves
// $effective_url from the resolution above untouched. Resolution itself
// lives in sgs_resolve_link_source() (includes/helpers-link-source.php,
// U-12 §F) so this render.php stays a thin caller: every Site Info source
// (phone, email, WhatsApp, directions, Google Business Profile, socials)
// falls back to $effective_url (typed URL or resolved internal link) when
// its Site Info field is empty; 'top'/'account' always resolve to a real
// destination and ignore the typed URL. 'current-post' and 'share-whatsapp'/'share-email' read the post the button
// sits in (a single post, or each post of a Query Loop) and fall back to the typed URL outside one; 'current-term' reads
// the term the button sits in (core's Terms Query gives each copy its `termId` context) and marks the link
// aria-current="page" on that term's own archive.
$link_source                 = isset( $attributes['linkSource'] ) ? sanitize_text_field( $attributes['linkSource'] ) : 'url';
$sgs_link_source_wrapper_extra = array();
if ( in_array( $link_source, array_merge( array( 'phone', 'email', 'whatsapp', 'top', 'account', 'current-post', 'current-term', 'share-whatsapp', 'share-email' ), array_keys( sgs_link_source_site_info_keys() ) ), true ) ) {
	$sgs_resolved_link = sgs_resolve_link_source( $link_source, $effective_url, isset( $block->context ) && is_array( $block->context ) ? $block->context : array() );
	$effective_url     = $sgs_resolved_link['url'];
	foreach ( $sgs_resolved_link['attrs'] as $sgs_link_attr_key => $sgs_link_attr_val ) {
		$sgs_link_source_wrapper_extra[ sanitize_key( $sgs_link_attr_key ) ] = sanitize_text_field( (string) $sgs_link_attr_val );
	}
}

// 'add-to-basket': the button links to the chosen product's page (so it works with no JavaScript) and carries the data the
// view module needs to add that product in one tap (includes/helpers-button-add-to-basket.php). A product that is missing,
// unpublished or not purchasable leaves the typed URL and the plain label: never a broken control.
$sgs_add_attrs      = array();
$sgs_add_price_text = '';
if ( 'add-to-basket' === $link_source ) {
	$sgs_add = sgs_button_add_to_basket(
		absint( $attributes['addProductId'] ?? 0 ),
		'basket' === ( $attributes['addAfter'] ?? 'stay' ) ? 'basket' : 'stay'
	);
	if ( null !== $sgs_add && sgs_link_source_is_safe_url( $sgs_add['url'] ) ) {
		$effective_url      = $sgs_add['url'];
		$sgs_add_price_text = $sgs_add['price_text'];
		$sgs_add_attrs      = $sgs_add['attrs'];
		if ( $sgs_add_attrs ) {
			$sgs_add_attrs['data-sgs-link-source'] = 'add-to-basket';
			wp_enqueue_script_module( generate_block_asset_handle( 'sgs/button', 'viewScriptModule' ) );
		}
	}
	$label = sgs_button_add_label( (string) $label, $sgs_add_price_text );
}

// Optional: print the Site Info value (the phone number, email address or WhatsApp number the
// link above points at) as the label. The typed label stands while the Site Info field is empty.
// The value is plain text: it is HTML-escaped where the label prints (and escaped for the
// aria-label attribute by esc_attr() above).
$sgs_label_is_site_info = false;
if ( ! empty( $attributes['labelFromSiteInfo'] ) ) {
	$sgs_site_info_label = sgs_button_site_info_label( $link_source );
	if ( '' !== $sgs_site_info_label ) {
		$label                  = $sgs_site_info_label;
		$sgs_label_is_site_info = true;
	}
}

// {count} in the label is the number of results on a listing (includes/woocommerce/shop-settings/heading.php).
$sgs_counted_label = null;
if ( false !== strpos( (string) $label, '{count}' ) ) {
	require_once dirname( __DIR__, 3 ) . '/includes/woocommerce/shop-settings/heading.php';
	$sgs_counted_label = \SGS\Blocks\sgs_shop_heading_counted( (string) $label );
	$label             = $sgs_counted_label ?? $label;
}

$has_url = '' !== trim( $effective_url );
$url           = $has_url ? esc_url( $effective_url ) : '#';
$link_target   = isset( $attributes['linkTarget'] ) ? esc_attr( $attributes['linkTarget'] ) : '_self';
$rel           = isset( $attributes['rel'] ) ? esc_attr( $attributes['rel'] ) : '';
$download      = ! empty( $attributes['download'] );
// The tag is auto-derived: a non-empty URL renders <a>, otherwise <button>,
// preserving link-vs-button semantics without a setting.
// `visualOnly` (a call-to-action inside a card that is itself the link, sgsBlockLink): the button is a plain <span>,
// no link and no control, so the card's overlay link is the only interactive element.
$visual_only = ! empty( $attributes['visualOnly'] );
$tag_name    = $visual_only ? 'span' : ( $has_url ? 'a' : 'button' );
if ( $visual_only ) {
	$sgs_link_source_wrapper_extra = array();
	$sgs_add_attrs                 = array();
}
$is_submit  = ! empty( $attributes['isSubmit'] );
$aria_label = isset( $attributes['ariaLabel'] ) && $attributes['ariaLabel'] ? esc_attr( $attributes['ariaLabel'] ) : esc_attr( $label );
// Spec 35 T3.4 / Part C — WCAG 2.1 AA 4.1.2 (Name, Role, Value). The inspector
// control's help text promises "Overrides the visible label for screen
// readers" with no icon-only qualifier, so an explicit operator override must
// render on every tag variant, not only when icon_position === 'only'. This
// fixes a chain break where the aria-label attribute was silently dropped
// whenever the button had visible text.
$has_explicit_aria = isset( $attributes['ariaLabel'] ) && '' !== trim( (string) $attributes['ariaLabel'] );

// Icon.
$icon          = isset( $attributes['icon'] ) ? sanitize_text_field( $attributes['icon'] ) : '';
// A custom SVG icon (iconSvg, the IconPicker's Custom SVG source) — client
// markup, re-sanitised here with the same allowlist every inline-SVG surface
// uses (sgs/icon's iconSvg). It takes the icon's place: $icon becomes the
// 'custom' sentinel so every icon-gated rule below (size, colour, position)
// applies to it exactly as to a Lucide icon.
$icon_svg_custom_raw = (string) ( $attributes['iconSvg'] ?? '' );
$icon_svg_custom     = '' !== trim( $icon_svg_custom_raw ) ? wp_kses( $icon_svg_custom_raw, sgs_svg_kses_allowed_tags() ) : '';
if ( '' !== $icon_svg_custom ) {
	$icon = 'custom';
}
// A typed character (iconCharacter) is printed as text in the icon's place, in the button's own font: an arrow or a row of stars
// keeps the letter shapes it was typed with. It takes the same position, colour, circle and size rules as a drawn icon, its size
// being a letter size.
$icon_character = '' === $icon_svg_custom ? trim( wp_strip_all_tags( (string) ( $attributes['iconCharacter'] ?? '' ) ) ) : '';
if ( '' !== $icon_character ) {
	$icon = 'character';
}
$icon_position = isset( $attributes['iconPosition'] ) ? sanitize_text_field( $attributes['iconPosition'] ) : 'after';
// iconSize is a TIER OBJECT (Spec 35) — one attr holding {desktop,tablet,mobile}.
// ⛔ There are no iconSizeTablet/iconSizeMobile attrs; reading them reads nothing.
$icon_size_obj = sgs_responsive_normalise_object( $attributes['iconSize'] ?? null );
$icon_size     = null !== $icon_size_obj['desktop'] ? absint( $icon_size_obj['desktop'] ) : null;
$icon_size_tab = null !== $icon_size_obj['tablet'] ? absint( $icon_size_obj['tablet'] ) : null;
$icon_size_mob = null !== $icon_size_obj['mobile'] ? absint( $icon_size_obj['mobile'] ) : null;
$icon_colour   = isset( $attributes['iconColour'] ) ? $attributes['iconColour'] : '';
$icon_col_hov  = isset( $attributes['iconColourHover'] ) ? $attributes['iconColourHover'] : '';
$icon_title    = isset( $attributes['iconTitle'] ) ? esc_html( $attributes['iconTitle'] ) : '';

// Label collapse (responsive icon-only collapse).
$label_collapse = isset( $attributes['labelCollapse'] ) ? (string) $attributes['labelCollapse'] : 'none';

// Width.
// widthType and customWidth are TIER OBJECTS (Spec 35), each ONE attr holding
// {desktop,tablet,mobile}; customWidth holds one length string per device. '' on
// tablet/mobile = inherit desktop.
// ⛔ There are no …Tablet/…Mobile sibling attrs; reading them reads nothing.
$width_type_obj = sgs_responsive_normalise_object( $attributes['widthType'] ?? null );
$width_type     = null !== $width_type_obj['desktop'] ? sanitize_text_field( $width_type_obj['desktop'] ) : 'fit';
$custom_width_obj = sgs_responsive_normalise_object( $attributes['customWidth'] ?? null );

// Per-device width tiers ('' = inherit desktop). Each tier carries its own
// widthType enum + custom length so a button can be e.g. fit on desktop, full on
// mobile (the draft's full-width-on-mobile pattern).
$width_type_tab = null !== $width_type_obj['tablet'] ? sanitize_text_field( $width_type_obj['tablet'] ) : '';
$width_type_mob = null !== $width_type_obj['mobile'] ? sanitize_text_field( $width_type_obj['mobile'] ) : '';
// minHeight is a TIER OBJECT (Spec 35) holding one length string per device.
$min_height_obj = sgs_responsive_normalise_object( $attributes['minHeight'] ?? null );

// Box-object interface contract: a CSS-length sanitiser for object-attr side/corner values — strips
// everything except digits, dot, %, and unit letters so a value can never
// break out of its declaration. Mirrors sgs/container's wrapper sanitiser.
// CSS keyword sanitiser — for free-text attrs concatenated into raw CSS
// declarations (border-style / font-style / text-transform / text-decoration).
// Strips everything except letters + hyphen, so ;{}():digits can never break out
// of the declaration into a new CSS rule. A Contributor-authored malicious value
// (e.g. "solid;}body{display:none") is reduced to safe keyword chars.
// Box-object interface contract §1/§2: padding/margin BASE reads WP-native
// style.spacing.* (skipSerialization keeps it out of the auto-inline output —
// see the scoped-rule emission in step 4); tablet/mobile tiers are the
// paddingTablet/paddingMobile + marginTablet/marginMobile OBJECT attrs
// { top, right, bottom, left } (a missing key = that side unset).
$base_spacing_padding = array();
if ( ! empty( $sgs_tor_padding_desktop ) ) {
	foreach ( $sgs_tor_padding_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_spacing_padding[ $spacing_side ] = $spacing_value;
		}
	}
}
$base_spacing_margin = array();
if ( ! empty( $sgs_tor_margin_desktop ) ) {
	foreach ( $sgs_tor_margin_desktop as $spacing_side => $spacing_value ) {
		if ( is_string( $spacing_value ) && '' !== $spacing_value ) {
			$base_spacing_margin[ $spacing_side ] = $spacing_value;
		}
	}
}

$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// Base border-radius — WP-native style.border.radius (string = uniform, or an
// object with topLeft/topRight/bottomLeft/bottomRight keys). Tiers are the
// borderRadiusTablet/borderRadiusMobile OBJECT attrs (contract §2).
$radius_tiers            = sgs_border_radius_tiers( $attributes );
$base_border_radius       = $radius_tiers['base'];
$border_radius_tablet_obj = $radius_tiers['tablet'];
$border_radius_mobile_obj = $radius_tiers['mobile'];

// Typography (custom mode only) — full-replacement track: emitted
// via the shared sgs_typography_css_rule() helper (root prefix '') rather
// than hand-rolled here. See step 4 below for the actual call.

// sgs_responsive_css_rule() (used below for the icon-size rule only —
// typography no longer uses it) reads its prop_map attrs as FLAT sibling
// keys straight off an $attributes-shaped array — it has no knowledge of the
// new tier-object shape. Feed it a synthetic array that carries the
// already-normalised icon-size tier values under the OLD flat key names it
// expects, so its call site below needs no change of its own.
$tier_object_synthetic_attrs = array_merge(
	$attributes,
	array(
		'iconSize'       => $icon_size,
		'iconSizeTablet' => $icon_size_tab,
		'iconSizeMobile' => $icon_size_mob,
	)
);

// Colours (custom mode only).
$colour_text              = isset( $attributes['colourText'] ) ? $attributes['colourText'] : '';
$colour_text_hover        = isset( $attributes['colourTextHover'] ) ? $attributes['colourTextHover'] : '';
// D636-family sibling attrs — resolved further down (step 8) alongside the
// border-colour gradient, once $uid exists for the scoped selector. Read
// here purely to keep every attribute extraction in one place (step 1).
$colour_text_gradient       = isset( $attributes['colourTextGradient'] ) ? (string) $attributes['colourTextGradient'] : '';
$colour_text_hover_gradient = isset( $attributes['colourTextHoverGradient'] ) ? (string) $attributes['colourTextHoverGradient'] : '';
$colour_bg                = isset( $attributes['colourBackground'] ) ? $attributes['colourBackground'] : '';
$colour_bg_gradient       = isset( $attributes['colourBackgroundGradient'] ) ? $attributes['colourBackgroundGradient'] : '';
$colour_bg_hover          = isset( $attributes['colourBackgroundHover'] ) ? $attributes['colourBackgroundHover'] : '';
$colour_bg_hover_gradient = isset( $attributes['colourBackgroundHoverGradient'] ) ? $attributes['colourBackgroundHoverGradient'] : '';
// The border colour, hover colour and style are the shared border panel's shape: a string (every side, every device), a
// box (per side) or a {desktop,tablet,mobile} object. The colours travel as the `--sgs-btn-border*` custom properties, which
// hold one value per side (a four-value list, a side left out takes `transparent`); a device other than the desktop prints
// the same properties inside its media query. The preset rules in style.css read them, so a preset's own border still
// wins where the button sets none.
$sgs_btn_border_list = static function ( $value, callable $clean, string $fill ): string {
	if ( is_array( $value ) ) {
		$parts = array();
		foreach ( sgs_border_sides() as $side ) {
			$one     = isset( $value[ $side ] ) ? $clean( $value[ $side ] ) : '';
			$parts[] = '' !== $one ? $one : $fill;
		}
		return implode( ' ', $parts );
	}
	return null === $value ? '' : $clean( $value );
};
$sgs_btn_border_colour_by = static function ( $raw ) use ( $sgs_btn_border_list ): array {
	$out = array();
	foreach ( sgs_border_value_tiers( $raw ) as $tier => $value ) {
		$out[ $tier ] = $sgs_btn_border_list(
			$value,
			static function ( $slug ): string {
				return sgs_colour_value( (string) $slug );
			},
			'transparent'
		);
	}
	return $out;
};
$colour_border_by         = $sgs_btn_border_colour_by( $attributes['borderColour'] ?? null );
$colour_border_hover_by   = $sgs_btn_border_colour_by( $attributes['borderColourHover'] ?? null );
$colour_border            = $colour_border_by['desktop'];
$colour_border_hover      = $colour_border_hover_by['desktop'];
// The hover paint a gradient ring falls back to: the one colour, or the first side's.
$colour_border_hover_desktop = sgs_border_value_tiers( $attributes['borderColourHover'] ?? null )['desktop'];
$colour_border_hover_first   = is_array( $colour_border_hover_desktop ) ? sgs_colour_value( (string) reset( $colour_border_hover_desktop ) ) : $colour_border_hover;
// border-colour gradient siblings — resolved here, emitted as a masked
// ::before border (sgs_border_gradient_css) further down; border-color cannot
// legally hold a gradient itself, so these do NOT feed the --sgs-btn-border*
// custom properties above.
// A gradient is one paint per device: a string, or a tier object of strings (sgs_border_gradient_tiers() resolves both).
$colour_border_gradient_tiers       = sgs_border_gradient_tiers( $attributes['borderColourGradient'] ?? null );
$colour_border_hover_gradient_tiers = sgs_border_gradient_tiers( $attributes['borderColourHoverGradient'] ?? null );
$colour_border_gradient_by_device   = is_array( $attributes['borderColourGradient'] ?? null );
$colour_border_gradient             = $colour_border_gradient_tiers['desktop'];
$colour_border_hover_gradient       = $colour_border_hover_gradient_tiers['desktop'];

// NO-INLINE: this block emits zero inline style property declarations.
// Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// $attributes['style']['color'] / textColor / backgroundColor are still
// populated by core when an operator (or a clone) sets a colour via the
// native Styles panel. Custom hex/rgb values are emitted into the block's
// own scoped <style> below (step 4); preset SLUGS get the standard
// has-text-color / has-{slug}-color / has-background /
// has-{slug}-background-color classes re-added manually in step 5 (mirrors
// sgs/label's pattern — WP suppresses its own class output once
// skipSerialization is set).
$style_colour_text = isset( $attributes['style']['color']['text'] ) ? (string) $attributes['style']['color']['text'] : '';
$style_colour_bg   = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$preset_text_slug  = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug    = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

// Hover text-decoration ('none' | 'underline') — reproduces a draft link that
// underlines on hover. Only 'underline' emits; 'none' leaves the base decoration
// untouched on hover.
$text_decoration_hover = isset( $attributes['textDecorationHover'] ) ? sanitize_text_field( $attributes['textDecorationHover'] ) : 'none';

// The shared Button underline (`linkUnderline`, FW-B) owns the whole decoration when it is set ('none' counts as set):
// the rest `textDecoration` and the hover decoration above are not printed, so the two mechanisms never fight.
$sgs_btn_underline_owned = '' !== (string) ( $attributes['linkUnderline'] ?? '' );
if ( $sgs_btn_underline_owned ) {
	$text_decoration_hover = 'none';
}

// Border (custom mode only). Box-object interface contract §1/§2: borderWidth
// is an SGS custom OBJECT attr — a flat { top, right, bottom, left } box (the
// desktop width) or a { desktop, tablet, mobile } tier object holding one such
// box per device (what SgsBorderControl writes once a tablet/mobile width is set).
$border_style_tiers = sgs_border_value_tiers( $attributes['borderStyle'] ?? null );
$sgs_btn_style_word = static function ( $keyword ): string {
	return sgs_border_style_keyword( sgs_css_keyword_sanitise( (string) $keyword ) );
};
// The desktop style: one keyword, or one per side as the `border-style` list ('solid' when none is chosen).
$border_style       = null === $border_style_tiers['desktop'] ? 'solid' : $sgs_btn_border_list( $border_style_tiers['desktop'], $sgs_btn_style_word, 'solid' );
$border_width_raw = is_array( $attributes['borderWidth'] ?? null ) ? $attributes['borderWidth'] : array();
$border_width_tiered = isset( $border_width_raw['desktop'] ) || isset( $border_width_raw['tablet'] ) || isset( $border_width_raw['mobile'] );
$border_width_obj = $border_width_tiered ? ( is_array( $border_width_raw['desktop'] ?? null ) ? $border_width_raw['desktop'] : array() ) : $border_width_raw;
$border_width_tablet_obj = $border_width_tiered && is_array( $border_width_raw['tablet'] ?? null ) ? $border_width_raw['tablet'] : array();
$border_width_mobile_obj = $border_width_tiered && is_array( $border_width_raw['mobile'] ?? null ) ? $border_width_raw['mobile'] : array();
$border_width_top = sgs_css_length_value( $border_width_obj['top'] ?? '' );
$border_width_rgt = sgs_css_length_value( $border_width_obj['right'] ?? '' );
$border_width_bot = sgs_css_length_value( $border_width_obj['bottom'] ?? '' );
$border_width_lft = sgs_css_length_value( $border_width_obj['left'] ?? '' );
$has_border_width = ( '' !== $border_width_top || '' !== $border_width_rgt || '' !== $border_width_bot || '' !== $border_width_lft );
// A width set only at tablet or mobile still needs the border-style declaration to paint.
$border_width_tab_val = sgs_box_object_shorthand( $border_width_tablet_obj );
$border_width_mob_val = sgs_box_object_shorthand( $border_width_mobile_obj );
$has_border_width_any = $has_border_width || null !== $border_width_tab_val || null !== $border_width_mob_val;

// Box shadow — SHAPE-only string attrs (colour-architecture
// redesign); colour lives in the sibling boxShadowColour/boxShadowColourHover
// attrs. sgs_shadow_decls() (Wave A1 ShadowControl redesign, 2026-09-07)
// composes shape+colour for BOTH states into declaration arrays this file
// merges into its own base/hover rule assembly below.
$box_shadow_decls = sgs_shadow_decls(
	$attributes,
	array(
		'base'         => 'boxShadow',
		'colour'       => 'boxShadowColour',
		'hover'        => 'boxShadowHover',
		'hover_colour' => 'boxShadowColourHover',
	),
	$block->name ?? ''
);


// ---------------------------------------------------------------------------
// 2. Unique ID for scoped CSS.
// ---------------------------------------------------------------------------

// Content-hash uid (Pattern A pre-req, D-migration): matches heading/render.php
// — stable across fragment-cached renders (same attrs → same id on every
// request), and required for the base+tablet+mobile Pattern A rules below to
// target a fixed selector rather than wp_unique_id()'s per-request counter.
$uid = 'sgs-btn-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );

// ---------------------------------------------------------------------------
// 3. Build inline styles for the button element (custom mode only).
// ---------------------------------------------------------------------------

$inline_styles = array();

// Colour is CLASS-driven (Spec 32 FR-32-2/4): the `.sgs-button--{preset}` class
// sets the six `--sgs-btn-*` vars from the per-client tokens (WP-generated from
// the snapshot buttonPresets). A NON-EMPTY colour attr is a per-instance
// OVERRIDE, emitted as a CSS custom-property VALUE — never an inline property
// declaration — so it beats the preset var yet, being a var (not `color:`),
// still cannot break the stylesheet `:hover` rule. Empty attrs (the default) =
// no override → the class governs.
if ( $colour_text ) {
	$inline_styles[] = '--sgs-btn-color:' . sgs_colour_value( $colour_text );
}
if ( $colour_bg ) {
	$inline_styles[] = '--sgs-btn-bg:' . sgs_colour_value( $colour_bg );
}
$colour_bg_gradient_value = sgs_css_gradient_value( $colour_bg_gradient );
if ( '' !== $colour_bg_gradient_value ) {
	$inline_styles[] = '--sgs-btn-bg-image:' . $colour_bg_gradient_value;
}
if ( $colour_border ) {
	$inline_styles[] = '--sgs-btn-border:' . $colour_border;
}
if ( $colour_text_hover ) {
	$inline_styles[] = '--sgs-btn-color-hover:' . sgs_colour_value( $colour_text_hover );
}
if ( $colour_bg_hover ) {
	$inline_styles[] = '--sgs-btn-bg-hover:' . sgs_colour_value( $colour_bg_hover );
}
$colour_bg_hover_gradient_value = sgs_css_gradient_value( $colour_bg_hover_gradient );
if ( '' !== $colour_bg_hover_gradient_value ) {
	$inline_styles[] = '--sgs-btn-bg-hover-image:' . $colour_bg_hover_gradient_value;
}
if ( $colour_border_hover ) {
	$inline_styles[] = '--sgs-btn-border-hover:' . $colour_border_hover;
}

// Non-responsive base declarations (border-width/style, font weight/style,
// text-transform/decoration, box-shadow) go into the id-scoped <style> base rule
// in step 4 — NOT inline (Spec 32: the element's `style` attr carries only
// custom-property VALUES, never property declarations). Border-radius / font-size
// / line-height / letter-spacing / padding / min-height / width have tablet+mobile
// tiers and are emitted on the same id-scoped selector in step 4 (Pattern A).
$base_decls = array();
if ( $has_border_width ) {
	$bwt          = '' !== $border_width_top ? $border_width_top : '0';
	$bwr          = '' !== $border_width_rgt ? $border_width_rgt : '0';
	$bwb          = '' !== $border_width_bot ? $border_width_bot : '0';
	$bwl          = '' !== $border_width_lft ? $border_width_lft : '0';
	$base_decls[] = "border-width:{$bwt} {$bwr} {$bwb} {$bwl}";
}
// G5 (border-style-without-width): a style override only paints safely when
// a real border-width exists SOMEWHERE for it to pair with — either the
// operator's own borderWidth attr ($has_border_width), or the preset class's
// own border-width:2px (now declared per-preset in style.css, not on the
// base rule — see the 2026-08-27 defect-2 fix above). Without this gate a
// custom/preset-less button with a style override but no width would fall
// through to the browser's initial ~3px `medium`.
// A preset class supplies border-style:solid, so a preset button only needs a
// non-solid override; a preset-less (custom) button has no style of its own, so
// its width paints with the resolved style ('' = solid, helpers-border-style.php).
$border_style_is_preset = ! in_array( $inherit_style, array( 'link', 'custom' ), true );
$border_style_has_width = $has_border_width_any || $border_style_is_preset;
$border_style_resolved  = is_array( $border_style_tiers['desktop'] ) ? $border_style : sgs_border_style_keyword( $border_style );
$border_style_first     = explode( ' ', $border_style_resolved )[0];
if ( ( $has_border_width_any && ! $border_style_is_preset ) || ( $border_style_has_width && 'solid' !== $border_style_resolved ) ) {
	$base_decls[] = 'border-style:' . $border_style_resolved;
}
if ( $box_shadow_decls['normal'] ) {
	$base_decls = array_merge( $base_decls, $box_shadow_decls['normal'] );
}

// ---------------------------------------------------------------------------
// 4. Build scoped CSS for hover states and responsive rules.
// ---------------------------------------------------------------------------

$scoped_css_parts = array();

// Base non-responsive declarations (border-width/style, font, box-shadow) —
// id-scoped external CSS, NOT inline on the element (Spec 32 FR-32-1).
if ( $base_decls ) {
	$scoped_css_parts[] = ".{$uid}.sgs-button{" . implode( ';', $base_decls ) . ';}';
}

// Content alignment, label-to-icon gap and the button's own align-self, per
// device. The first two are flex properties of the button root; align-self
// positions the root as a flex item in its parent. Unset attrs emit nothing (the centred, gapless default
// stands).
$content_align_allowed = array( 'flex-start', 'center', 'flex-end', 'space-between' );
$align_self_allowed    = array( 'auto', 'flex-start', 'center', 'flex-end', 'stretch', 'baseline' );
$content_align_props   = array(
	array(
		'value'     => $attributes['contentAlign'] ?? array(),
		'css'       => 'justify-content',
		'transform' => static function ( $raw ) use ( $content_align_allowed ) {
			return in_array( $raw, $content_align_allowed, true ) ? $raw : '';
		},
	),
	array(
		'value'        => $attributes['iconGap'] ?? array(),
		'css'          => 'gap',
		'unit_default' => 'px',
	),
	array(
		'value'     => $attributes['alignSelf'] ?? array(),
		'css'       => 'align-self',
		'transform' => static function ( $raw ) use ( $align_self_allowed ) {
			return in_array( $raw, $align_self_allowed, true ) ? $raw : '';
		},
	),
);
$scoped_css_parts[]    = sgs_emit_responsive_css( ".{$uid}.sgs-button", $content_align_props );

// Hover: colour hovers are CLASS-driven (Spec 32) via the --sgs-btn-*-hover vars
// — set as overrides in step 3 when customised, else from the preset class's
// `:hover` rule in style.css. Only the NON-colour hover effects are emitted here.
$hover_rules = array();

if ( 'underline' === $text_decoration_hover ) {
	$hover_rules[] = 'text-decoration:underline';
}

// Hover weight: a weight sgs_font_weight_value() allows; anything else prints nothing.
// Empty keeps the resting weight on hover and focus.
$font_weight_hover = sgs_font_weight_value( $attributes['fontWeightHover'] ?? '' );
if ( '' !== $font_weight_hover ) {
	$hover_rules[] = 'font-weight:' . $font_weight_hover;
}

// Hover box shadow.
if ( $box_shadow_decls['hover'] ) {
	$hover_rules = array_merge( $hover_rules, $box_shadow_decls['hover'] );
}

if ( $hover_rules ) {
	$scoped_css_parts[] = sgs_hover_state_rules( ".{$uid}.sgs-button", implode( ';', $hover_rules ) );
}

// Hover gap (helpers-button-icon-gap-hover.php): the label-to-icon gap changes on hover, per device. The root
// transitions `gap` only while it is set (style.css, --sgs-btn-gap-transition and --sgs-btn-gap-easing), over the instance's hover movement
// duration and easing when its motion states them, else the preset's hover duration.
$icon_gap_hover_css = sgs_button_icon_gap_hover_css( ".{$uid}.sgs-button", $attributes['iconGapHover'] ?? array() );
if ( '' !== $icon_gap_hover_css ) {
	$scoped_css_parts[] = sgs_button_icon_gap_hover_transition_css( ".{$uid}.sgs-button", $attributes['sgsMotion'] ?? null );
	$scoped_css_parts[] = $icon_gap_hover_css;
}

// Icon hover colour.
if ( $icon_col_hov ) {
	$scoped_css_parts[] = sgs_hover_state_rules( ".{$uid}.sgs-button", 'color:' . sgs_colour_value( $icon_col_hov ), ':focus-visible', ' .sgs-button__icon' );
}

// Pressed look (helpers-button-press.php): the style's `active-transform` / `active-shadow` preset tokens, printed
// only when a preset sets them, out-ranking the hover rules. It names nothing about this button, so it is a shared rule
// read through a marker class (helpers-button-shared-rules.php), not a rule under this button's uid.
// `builtInPress` off prints none, so the button keeps its resting or hover look while pressed.
$press_shared = false === ( $attributes['builtInPress'] ?? true ) ? array(
	'class' => '',
	'css'   => '',
) : sgs_button_press_shared( $inherit_style );

// Typography — base + tablet + mobile on the SAME selector (Pattern A),
// via the shared sgs_typography_css_rule() helper (full-replacement
// track; root prefix '' since this is a single-target block). Always
// emitted — every button is attribute-driven, there is no separate
// preset-locked mode any more.
$sgs_btn_typography_attrs = $attributes;
if ( $sgs_btn_underline_owned ) {
	unset( $sgs_btn_typography_attrs['textDecoration'] );
}
$scoped_css_parts[] = sgs_typography_css_rule( $sgs_btn_typography_attrs, '', ".{$uid}.sgs-button", '', false, false, sgs_object_attr_keys( $block ) );
// The shared underline settings, the button being itself the link (doubled uid: beats style.css's hover and focus resets).
$scoped_css_parts[] = sgs_link_underline_css( $attributes, '', ".{$uid}.{$uid}.sgs-button", ' .sgs-button__label', true );

// Base padding/margin/border-radius — Box-object interface contract (b): the
// block declares __experimentalSkipSerialization on spacing + border.radius
// supports, so WP does NOT auto-inline these; $attributes['style'] is still
// populated, so emit as ONE scoped #uid rule via wp_style_engine_get_styles()
// (the stable core API WP core itself uses for `layout` support) instead of
// inline — mirrors sgs/container's wrapper pattern exactly.

$base_style_engine_args = array();
if ( ! empty( $base_spacing_padding ) || ! empty( $base_spacing_margin ) ) {
	$base_style_engine_args['spacing'] = array();
	if ( ! empty( $base_spacing_padding ) ) {
		$base_style_engine_args['spacing']['padding'] = $base_spacing_padding;
	}
	if ( ! empty( $base_spacing_margin ) ) {
		$base_style_engine_args['spacing']['margin'] = $base_spacing_margin;
	}
}
if ( null !== $base_border_radius ) {
	$base_style_engine_args['border'] = array( 'radius' => $base_border_radius );
}
if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => ".{$uid}.sgs-button" )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$scoped_css_parts[] = $base_scoped_styles['css'];
	}
}

// WP-native `color` support (skip-serialised) — a custom hex/rgb value set
// via the Styles panel is emitted scoped instead of auto-inlined. Preset
// slug values (textColor/backgroundColor) never reach $attributes['style'];
// those get the has-* classes in step 5 instead.
if ( '' !== $style_colour_text || '' !== $style_colour_bg ) {
	$colour_style_engine_args = array( 'color' => array() );
	if ( '' !== $style_colour_text ) {
		$colour_style_engine_args['color']['text'] = $style_colour_text;
	}
	if ( '' !== $style_colour_bg ) {
		$colour_style_engine_args['color']['background'] = $style_colour_bg;
	}
	$colour_scoped_styles = wp_style_engine_get_styles(
		$colour_style_engine_args,
		array( 'selector' => ".{$uid}.sgs-button" )
	);
	if ( ! empty( $colour_scoped_styles['css'] ) ) {
		$scoped_css_parts[] = $colour_scoped_styles['css'];
	}
}

// Responsive padding/margin/border-radius tiers — box-object attrs, longhands for
// the set sides and corners only (contract §2/§4). Tablet (≤1023px) then mobile (≤767px) on the
// SAME id-scoped selector as the base rule above, so plain source-order
// cascade (no !important needed) lets the narrower tier win.
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );
$radius_tab_val  = sgs_corner_object_longhands( $border_radius_tablet_obj );
$radius_mob_val  = sgs_corner_object_longhands( $border_radius_mobile_obj );

$tablet_box_decls = array();
if ( null !== $padding_tab_val ) {
	$tablet_box_decls[] = "{$padding_tab_val}";
}
if ( null !== $margin_tab_val ) {
	$tablet_box_decls[] = "{$margin_tab_val}";
}
if ( null !== $radius_tab_val ) {
	$tablet_box_decls[] = "{$radius_tab_val}";
}
if ( null !== $border_width_tab_val ) {
	$tablet_box_decls[] = "border-width:{$border_width_tab_val}";
}
if ( null !== $border_style_tiers['tablet'] && $has_border_width_any ) {
	$tablet_box_decls[] = 'border-style:' . $sgs_btn_border_list( $border_style_tiers['tablet'], $sgs_btn_style_word, 'solid' );
}
if ( $tablet_box_decls ) {
	$scoped_css_parts[] = SGS_Breakpoints::media( 'tablet' ) . '{' . ".{$uid}.sgs-button{" . implode( ';', $tablet_box_decls ) . ';}}';
}

$mobile_box_decls = array();
if ( null !== $padding_mob_val ) {
	$mobile_box_decls[] = "{$padding_mob_val}";
}
if ( null !== $margin_mob_val ) {
	$mobile_box_decls[] = "{$margin_mob_val}";
}
if ( null !== $radius_mob_val ) {
	$mobile_box_decls[] = "{$radius_mob_val}";
}
if ( null !== $border_width_mob_val ) {
	$mobile_box_decls[] = "border-width:{$border_width_mob_val}";
}
if ( null !== $border_style_tiers['mobile'] && $has_border_width_any ) {
	$mobile_box_decls[] = 'border-style:' . $sgs_btn_border_list( $border_style_tiers['mobile'], $sgs_btn_style_word, 'solid' );
}
if ( $mobile_box_decls ) {
	$scoped_css_parts[] = SGS_Breakpoints::media( 'mobile' ) . '{' . ".{$uid}.sgs-button{" . implode( ';', $mobile_box_decls ) . ';}}';
}

// Icon size CSS var — base + tablet + mobile on the SAME selector (Pattern A).
// Only emitted when an icon is present (matches the pre-existing contract —
// the base value is gated on $icon in the general helper via is_numeric()
// on 'icon-size'; explicitly gate the whole rule on $icon to avoid emitting
// tier-only vars with no icon to consume them).
if ( $icon ) {
	$scoped_css_parts[] = sgs_responsive_css_rule(
		$tier_object_synthetic_attrs,
		array(
			array(
				'attr'         => 'iconSize',
				'css'          => '--sgs-btn-icon-size',
				'unit_default' => 'px',
				'tablet_attr'  => 'iconSizeTablet',
				'mobile_attr'  => 'iconSizeMobile',
				'cast'         => 'int',
			),
		),
		".{$uid}.sgs-button"
	);
}

// Min-height — base + tablet + mobile on the SAME selector (Pattern A), printed by
// the shared responsive emitter. Because the base value lives in this same-selector
// <style> rule (not inline on the element), the tier overrides do not need
// !important to win.
//
// The base tier is ALWAYS emitted (falling back to style.css's own 48px
// default when no explicit minHeight is set, or the stored one is refused).
// sgs/container's shrink-to-fit backstop (`:where(… >*){min-width:0;min-height:0}`
// on its flex/grid direct children) has zero specificity, so this rule wins; the
// repeated uid class (`.{$uid}.{$uid}`, (0,3,0)) also keeps it ahead of any other
// ancestor rule regardless of source order.
if ( null === $min_height_obj['desktop'] || '' === sgs_css_length_value( (string) $min_height_obj['desktop'] ) ) {
	$min_height_obj['desktop'] = '48px';
}
$scoped_css_parts[] = sgs_emit_responsive_css(
	".{$uid}.{$uid}.sgs-button",
	array(
		array(
			'value'        => $min_height_obj,
			'css'          => 'min-height',
			'unit_default' => 'px',
		),
	)
);

// Min-width — per device on the same selector as min-height, printed only when set (style.css sets none). The
// repeated uid class keeps it ahead of sgs/container's zero-specificity `min-width:0` backstop on its children.
if ( isset( $attributes['minWidth'] ) && is_array( $attributes['minWidth'] ) ) {
	$scoped_css_parts[] = sgs_emit_responsive_css(
		".{$uid}.{$uid}.sgs-button",
		array(
			array(
				'value'        => $attributes['minWidth'],
				'css'          => 'min-width',
				'unit_default' => 'px',
			),
		)
	);
}

// Width — base + tablet + mobile on the SAME selector (Pattern A). Each tier's
// width derives from its own widthType enum: full → 100%, custom → its length,
// fit → fit-content (the button is a flex item that a flex-column parent would
// otherwise stretch to its full width), '' (tier only) → no override. Emitted via the scoped <style>
// (not inline) so a tier override reliably beats the base regardless of
// viewport; the base rule is declared before the @media tiers so normal
// source-order cascade lets a matched tier win. Full-width also relies on the
// wrapper's sgs-button-wrapper--full class (see step 8) to hold the line
// inside a flex-row parent (flex:0 0 auto, so its width:100% is not shrunk), which this id-scoped element
// width rule alone cannot guarantee.
$width_css_value = static function ( $type, $val ) {
	switch ( $type ) {
		case 'full':
			return '100%';
		case 'custom':
			return null !== $val && '' !== $val ? (string) $val : null;
		case 'fit':
			return 'fit-content';
		default:
			return null; // '' = inherit desktop / unknown = no override.
	}
};

$has_width_tier = ( '' !== $width_type_tab ) || ( '' !== $width_type_mob );
if ( $has_width_tier || in_array( $width_type, array( 'custom', 'full', 'fit' ), true ) ) {
	$scoped_css_parts[] = sgs_emit_responsive_css(
		".{$uid}.sgs-button",
		array(
			array(
				'value' => array(
					'desktop' => $width_css_value( $width_type, $custom_width_obj['desktop'] ),
					'tablet'  => $width_css_value( $width_type_tab, $custom_width_obj['tablet'] ),
					'mobile'  => $width_css_value( $width_type_mob, $custom_width_obj['mobile'] ),
				),
				'css'          => 'width',
				'unit_default' => 'px',
			),
		)
	);
}

// ---------------------------------------------------------------------------
// 5. Build CSS classes for the button element.
// ---------------------------------------------------------------------------

// Spec 32: the preset renders via a semantic BEM modifier class that consumes
// the per-client `--wp--custom--button-presets--{preset}--*` tokens (base +
// hover) in style.css. `inheritStyle` selects the preset; a 'custom'/unknown
// value emits NO modifier — the neutral base `.sgs-button` + any per-instance
// override vars govern (so a naked cloned link is NOT forced to a primary look).
$btn_classes = array( 'sgs-button' );
if ( 'custom' !== $inherit_style ) {
	$btn_classes[] = 'sgs-button--' . $inherit_style;
}
// builtInHoverLift off: the style's own hover movement is dropped (style.css, .sgs-button--hover-still).
if ( false === ( $attributes['builtInHoverLift'] ?? true ) || $visual_only ) {
	$btn_classes[] = 'sgs-button--hover-still';
}
// Visual-only: the card's hover drives the look (style.css, .sgs-button--visual-only).
if ( $visual_only ) {
	$btn_classes[] = 'sgs-button--visual-only';
}

// WP-native colour support (skip-serialised): re-add the standard preset
// has-* classes WP would otherwise emit itself, so a preset (as opposed to
// custom-hex) colour choice still paints via the theme's palette CSS.
if ( '' !== $preset_text_slug ) {
	$btn_classes[] = 'has-text-color';
	$btn_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$btn_classes[] = 'has-background';
	$btn_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

// Keyboard focus style (helpers-button-focus.php): the focus-system variant class, and for Signature the host's
// border width, which focus.css uses to place the turning band outside the ring.
$sgs_focus_class = sgs_button_focus_class( $attributes );
if ( '' !== $sgs_focus_class ) {
	$btn_classes[] = $sgs_focus_class;
}
$sgs_focus_host_border = 'sgs-focus--signature' === $sgs_focus_class
	? sgs_button_focus_host_border( array( $border_width_top, $border_width_rgt, $border_width_bot, $border_width_lft ), $border_style_first, $inherit_style )
	: '';
// No border of its own and no border preset: the multi-button group default border is what paints.
if ( '' === $sgs_focus_host_border && 'sgs-focus--signature' === $sgs_focus_class && ! $has_border_width && 'custom' === $inherit_style ) {
	$sgs_focus_host_border = sgs_button_focus_group_host_border( $block->context );
}
if ( '' !== $sgs_focus_host_border ) {
	$scoped_css_parts[] = ".{$uid}.sgs-button{--sgs-focus-host-border:{$sgs_focus_host_border};}";
}

// Base margin is no longer built as an inline wrapper style — Box-object
// interface contract (b): it is WP-native style.spacing.margin, emitted
// scoped via wp_style_engine_get_styles() in step 4 above, never inline.

// ---------------------------------------------------------------------------
// 6. Build icon output.
// ---------------------------------------------------------------------------

// icon/SVG gradient siblings — non-empty wins over the flat
// iconColour/iconColourHover above at paint time (helpers-svg-gradient.php).
// Both states resolved together via sgs_icon_gradient_states_css()
// (2026-09-06 close-out) — lucide-only icon, so source is hardcoded. Hover
// trigger is the ANCESTOR (the whole button), matching $icon_col_hov's own
// flat-colour hover shape below — this replaces a hand-written
// ":hover,:focus-visible" compound selector that duplicated the ancestor
// shape without going through the touch-safe sgs_hover_state_rules() path.
$icon_colour_gradient       = isset( $attributes['iconColourGradient'] ) ? $attributes['iconColourGradient'] : '';
$icon_colour_hover_gradient = isset( $attributes['iconColourHoverGradient'] ) ? $attributes['iconColourHoverGradient'] : '';
$sgs_button_icon_grad_sel   = ".{$uid}.sgs-button .sgs-button__icon svg";
$sgs_button_stroke_grad     = sgs_icon_gradient_states_css( 'lucide', $icon_colour_gradient, $icon_colour_hover_gradient, $uid, $sgs_button_icon_grad_sel, ".{$uid}.sgs-button", ' .sgs-button__icon svg' );

$icon_html = '';
if ( $icon ) {
	$icon_svg = '';
	if ( '' === $icon_character ) {
		$icon_svg = '' !== $icon_svg_custom ? $icon_svg_custom : sgs_get_lucide_icon( $icon );
		$icon_svg = sgs_svg_inject_defs( $icon_svg, $sgs_button_stroke_grad['defs_base'] );
		$icon_svg = sgs_svg_inject_defs( $icon_svg, $sgs_button_stroke_grad['defs_hover'] );
	}

	if ( $icon_svg || '' !== $icon_character ) {
		// For icon-only: inject a <title> into the SVG for screen readers.
		if ( 'only' === $icon_position && $icon_title ) {
			// Insert <title> as the first child of the SVG element.
			$icon_svg = preg_replace(
				'/(<svg[^>]*>)/i',
				'$1<title>' . $icon_title . '</title>',
				$icon_svg,
				1
			);
		}

		// Icon size + resting colour are CLIENT controls. NO-INLINE: this
		// block emits zero inline style property declarations. Contract +
		// mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
		// --check. Route them to the block's own scoped <style> (emitted at
		// step-4 below), mirroring the hover-icon-colour rule above. When no
		// explicit size is set, style.css's `.sgs-button__icon svg{width:1em}`
		// default already applies — so the size path emits nothing. The svg reads
		// --sgs-btn-icon-size, which the per-device rule above sets on the root,
		// so a tablet or mobile size repaints the icon at that width.
		if ( $icon_size || $icon_size_tab || $icon_size_mob ) {
			$scoped_css_parts[] = '' !== $icon_character
				? ".{$uid}.sgs-button .sgs-button__icon-glyph{font-size:var(--sgs-btn-icon-size,1em);}"
				: ".{$uid}.sgs-button .sgs-button__icon svg{width:var(--sgs-btn-icon-size,1em);height:var(--sgs-btn-icon-size,1em);}";
		}
		if ( $icon_colour ) {
			$scoped_css_parts[] = ".{$uid}.sgs-button .sgs-button__icon{color:" . sgs_colour_value( $icon_colour ) . ';}';
		}
		if ( '' !== $icon_character ) {
			$scoped_css_parts[] = sgs_emit_responsive_css(
				".{$uid}.sgs-button .sgs-button__icon-glyph",
				array(
					array(
						'value'        => $attributes['iconLetterSpacing'] ?? array(),
						'css'          => 'letter-spacing',
						'unit_default' => 'px',
					),
				)
			);
		}
		// The optional filled circle behind the icon (iconBackground, iconBackgroundHover, iconShapeSize).
		$scoped_css_parts = array_merge( $scoped_css_parts, sgs_button_icon_circle_css( $uid, $attributes ) );
		if ( $sgs_button_stroke_grad['css'] ) {
			$scoped_css_parts = array_merge( $scoped_css_parts, $sgs_button_stroke_grad['css'] );
		}

		// The icon's tags stay narrow (shapes and a title), each with the shared helper's attributes
		// (includes/helpers-button-inner-kses.php::sgs_button_icon_svg_allowed).
		$allowed_svg = sgs_button_icon_svg_allowed();

		$icon_html = sprintf(
			'<span class="sgs-button__icon" aria-hidden="true">%s</span>',
			'' !== $icon_character
				? '<span class="sgs-button__icon-glyph">' . esc_html( $icon_character ) . '</span>'
				: wp_kses( $icon_svg, $allowed_svg )
		);
	}
}

// labelCollapse clips the visible label from the chosen breakpoint down,
// keeping it in the accessibility tree. Only emit the clip rule when the
// button actually has an icon — with no icon, collapsing the label would
// leave an empty button.
if ( $icon_html && 'none' !== $label_collapse ) {
	$label_clip      = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
	$label_clip_rule = ".{$uid}.sgs-button .sgs-button__label{" . $label_clip . '}';
	if ( 'all' === $label_collapse ) {
		$scoped_css_parts[] = $label_clip_rule;
	} elseif ( 'tablet' === $label_collapse ) {
		$scoped_css_parts[] = SGS_Breakpoints::media( 'tablet' ) . '{' . $label_clip_rule . '}';
	} elseif ( 'mobile' === $label_collapse ) {
		$scoped_css_parts[] = SGS_Breakpoints::media( 'mobile' ) . '{' . $label_clip_rule . '}';
	}
}

// ---------------------------------------------------------------------------
// 7. Build the button inner content.
// ---------------------------------------------------------------------------

// XS-9.2 (2026-05-30): label is rich-text. Tightened wp_kses allowlist deliberately
// EXCLUDES <a> — nested anchors inside <a>/<button> wrappers are invalid HTML
// and a phishing vector. <span class=...> is allowed for icon/styling spans.
// The label is wrapped in a `.sgs-button__label` span (rather than emitted
// bare) so the labelCollapse feature can visually clip it while keeping the
// text in the accessibility tree.
$label_html = '<span class="sgs-button__label">' . wp_kses(
	$sgs_label_is_site_info ? sgs_button_site_info_label_html( $label, $link_source ) : $label,
	array(
		'br'     => array(),
		'strong' => array(),
		'b'      => array(),
		'em'     => array(),
		'i'      => array(),
		// The data-sgs-bound-* markers let a bound product value follow the
		// size picker (includes/class-product-field-variations.php).
		'span'   => array(
			'class'                 => true,
			'data-sgs-bound-source' => true,
			'data-sgs-bound-scope'  => true,
			'data-sgs-bound-key'    => true,
		),
		'code'   => array(),
	)
) . '</span>' . sgs_button_note_html( $attributes ); // The optional note ("from +£59") follows the label.

// A submit button's optional "sending" words (sendingLabel): a second label span the shared rule on
// `.sgs-button[aria-busy="true"]` (style.css) shows in place of the resting one while the form is sending. Empty = no
// second span and no modifier class, so a button without the setting prints exactly what it printed before.
$sgs_sending_label = ( $is_submit && 'only' !== $icon_position && is_string( $attributes['sendingLabel'] ?? null ) ) ? trim( $attributes['sendingLabel'] ) : '';
if ( '' !== $sgs_sending_label ) {
	$label_html = str_replace( '<span class="sgs-button__label">', '<span class="sgs-button__label sgs-button__label--resting">', $label_html ) .
		'<span class="sgs-button__label sgs-button__label--sending">' . wp_kses( $sgs_sending_label, array( 'br' => array(), 'strong' => array(), 'b' => array(), 'em' => array(), 'i' => array() ) ) . '</span>';
}

if ( $icon_html ) {
	if ( 'before' === $icon_position ) {
		$inner_html = $icon_html . $label_html;
	} elseif ( 'only' === $icon_position ) {
		$inner_html = $icon_html;
	} else {
		// 'after' (default).
		$inner_html = $label_html . $icon_html;
	}
} else {
	$inner_html = $label_html;
}

// ---------------------------------------------------------------------------
// 8. Build element attributes.
// ---------------------------------------------------------------------------

$btn_style_str = $inline_styles ? implode( ';', $inline_styles ) . ';' : '';
$btn_class_str = implode( ' ', $btn_classes );

// Whitelist to prevent arbitrary attribute-value injection.
$safe_inherit_style = 'custom' === $inherit_style ? 'primary' : $inherit_style;

// The <a>/<button> IS the block root (no intermediate wrapper div): the
// button's own identity class + inline styles merge into the block-wrapper attrs
// so the element is the DIRECT flex child of sgs/multi-button. This lets a column
// flex `align-items:stretch` stretch the button itself (full-width mobile stack)
// instead of a dead wrapper div. Full-width is the `sgs-button--full` modifier.
$full_modifier = ( 'full' === $width_type ) ? ' sgs-button--full' : '';
$merged_class  = trim( $btn_class_str . $full_modifier );
// $merged_style carries ONLY custom-property VALUES ($inline_styles from step
// 3) — base padding/margin/border-radius/border-width are scoped <style>
// rules (step 4), never inline (Box-object interface contract (b)).
$merged_style = trim( $btn_style_str );

// (Spec 32 FR-32-4 as amended 2026-07-18): the per-instance custom-property
// VALUES ($inline_styles — --sgs-btn-color/bg/border + hover variants + icon-gap)
// emit as a scoped `.{uid}.sgs-button{…}` rule in the block's <style> (consolidated
// by the CSS registry), NOT inline on the element. Inline `--var` is forbidden — it
// leaves a `style` attribute on the root AND breaks any `[style*="--var"]` gate.
// style.css's `:hover` rules consume these vars via var() on the SAME element
// regardless of where the custom properties are declared, so behaviour is identical.
if ( '' !== $merged_style ) {
	$scoped_css_parts[] = ".{$uid}.sgs-button{" . $merged_style . '}';
}
// The border colour and hover colour at tablet and mobile: the same custom properties, after the desktop rule above so the
// narrower device wins.
foreach ( array( 'tablet', 'mobile' ) as $sgs_btn_border_tier ) {
	$sgs_btn_border_tier_decls = array();
	if ( '' !== $colour_border_by[ $sgs_btn_border_tier ] ) {
		$sgs_btn_border_tier_decls[] = '--sgs-btn-border:' . $colour_border_by[ $sgs_btn_border_tier ];
	}
	if ( '' !== $colour_border_hover_by[ $sgs_btn_border_tier ] ) {
		$sgs_btn_border_tier_decls[] = '--sgs-btn-border-hover:' . $colour_border_hover_by[ $sgs_btn_border_tier ];
	}
	if ( $sgs_btn_border_tier_decls ) {
		$scoped_css_parts[] = SGS_Breakpoints::media( $sgs_btn_border_tier ) . '{' . ".{$uid}.sgs-button{" . implode( ';', $sgs_btn_border_tier_decls ) . ';}}';
	}
}

// --- Border gradient (border builder) — masked ::before, replaces the
// flat --sgs-btn-border* custom-property scheme above when set (border-color
// can never legally hold a gradient value). ---
if ( $colour_border_gradient_by_device && ( '' !== $colour_border_gradient_tiers['tablet'] || '' !== $colour_border_gradient_tiers['mobile'] ) ) {
	// A gradient stored per device: the shared ring prints each device's own paint and width.
	$sgs_btn_ring_hovers = array();
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $sgs_btn_ring_tier ) {
		$sgs_btn_ring_hovers[ $sgs_btn_ring_tier ] = '' !== $colour_border_hover_gradient_tiers[ $sgs_btn_ring_tier ]
			? $colour_border_hover_gradient_tiers[ $sgs_btn_ring_tier ]
			: ( 'desktop' === $sgs_btn_ring_tier ? $colour_border_hover_first : '' );
	}
	$scoped_css_parts[] = sgs_border_ring_tiers_css(
		".{$uid}.sgs-button",
		$colour_border_gradient_tiers,
		$sgs_btn_ring_hovers,
		array(
			'desktop' => sgs_border_ring_width( $border_width_obj, '1px' ),
			'tablet'  => sgs_border_ring_width( $border_width_tablet_obj, null ),
			'mobile'  => sgs_border_ring_width( $border_width_mobile_obj, null ),
		),
		array(
			'desktop' => false,
			'tablet'  => false,
			'mobile'  => false,
		)
	);
} elseif ( '' !== $colour_border_gradient ) {
	$scoped_css_parts[] = sgs_border_gradient_css(
		".{$uid}.sgs-button",
		$colour_border_gradient,
		'' !== $colour_border_hover_gradient ? $colour_border_hover_gradient : $colour_border_hover_first,
		$has_border_width ? ( '' !== $border_width_top ? $border_width_top : '1px' ) : '1px'
	);
}

// --- Text-colour gradient (colourTextGradient/colourTextHoverGradient) —
// sibling recipe: the gradient wins over the flat colourText/
// colourTextHover when set+valid. UNLIKE every other gradient on this
// block, text needs a precondition check first (CLAUDE.md "Real text
// gradient" — plugins/sgs-blocks/CLAUDE.md): `.sgs-button`'s base rule +
// all three presets (style.css) paint the button's OWN background on the
// EXACT SAME selector a text colour targets, and `background-clip:text`
// (which sgs_text_colour_decl() emits for a gradient) clips whatever
// background that selector paints to the glyph shapes — it would erase the
// button's own fill.
//
// So the background is moved onto a `.{uid}.sgs-button::after` layer, but
// ONLY for THIS INSTANCE and ONLY when a text gradient is actually valid —
// gated on sgs_css_gradient_value() returning non-empty, not merely on the
// attribute being set. Every other button on every site keeps rendering
// through the shared class-driven rules in style.css completely untouched
// (this whole block is byte-identical no-op for a flat-colour button).
//
// Hand-built rather than a call to sgs_block_background_layer_css(): that
// helper takes an already-resolved paint declaration, but sgs/button's
// background is CLASS-driven through a --sgs-btn-bg*/--sgs-btn-bg-image*
// var() chain (Spec 32 FR-32-2 — three presets + a per-instance override +
// an sgs/multi-button group default; see style.css's own file-header
// comment) that this file never resolves to a literal value. Moving that
// SAME var() chain from `.sgs-button`'s own background-* onto
// `.{uid}.sgs-button::after`'s background-* — and neutralising it on the
// element itself — reproduces the identical resolved paint through the
// exact same vars, so whichever preset/override would have won still wins.
//
// Specificity: the doubled `.{uid}.{uid}.sgs-button` selector (0,3,0) is used
// for the RESTING override rather than the usual single `.{uid}.sgs-button`
// (0,2,0) — style.css's shared `.sgs-button:hover,.sgs-button:focus-visible`
// rule is ALSO (0,2,0), so a single-uid resting rule would only beat it by
// document order, which this file's own min-height comment (step 4) records
// as measured FALSE in some bundling scenarios. The doubled selector beats
// (0,2,0) unconditionally, matching that precedent (Pattern A elsewhere in
// this file already uses the same trick for the same reason).
$text_gradient_value       = sgs_css_gradient_value( $colour_text_gradient );
$text_gradient_hover_value = sgs_css_gradient_value( $colour_text_hover_gradient );

if ( '' !== $text_gradient_value || '' !== $text_gradient_hover_value ) {
	$btn_sel        = ".{$uid}.sgs-button";
	$btn_sel_strong = ".{$uid}.{$uid}.sgs-button";

	// Neutralise the element's own background (it now paints on ::after) and
	// establish the stacking context the negative z-index layer needs.
	$scoped_css_parts[] = "{$btn_sel_strong}{position:relative;isolation:isolate;background-color:transparent;background-image:none;}";
	$scoped_css_parts[] = "{$btn_sel}::after{content:\"\";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background-color:var(--sgs-btn-bg, var(--sgs-mb-btn-bg-default, transparent));background-image:var(--sgs-btn-bg-image, none);}";
	// Hover/focus repaint the ::after layer with the SAME hover var chain the
	// shared stylesheet would otherwise have applied to the element itself.
	$scoped_css_parts[] = sgs_hover_state_rules(
		$btn_sel,
		'background-color:var(--sgs-btn-bg-hover, var(--sgs-btn-bg, var(--sgs-mb-btn-bg-default, transparent)));background-image:var(--sgs-btn-bg-hover-image, var(--sgs-btn-bg-image, none))',
		':focus-visible',
		'::after'
	);

	if ( '' !== $text_gradient_value ) {
		$text_gradient_decl = sgs_text_colour_decl( $text_gradient_value );
		if ( '' !== $text_gradient_decl ) {
			$scoped_css_parts[] = "{$btn_sel_strong}{{$text_gradient_decl};}";
		}
		// MANDATORY companion (helpers-tokens.php docblock) — old-browser
		// fallback for a gradient text colour; targets the exact same
		// selector the decl above was emitted onto.
		$scoped_css_parts[] = sgs_text_colour_gradient_fallback_rule( $btn_sel_strong, $text_gradient_value );
	}

	if ( '' !== $text_gradient_hover_value ) {
		$text_gradient_hover_decl = sgs_text_colour_decl( $text_gradient_hover_value );
		if ( '' !== $text_gradient_hover_decl ) {
			$scoped_css_parts[] = sgs_hover_state_rules( $btn_sel, $text_gradient_hover_decl . ';', ':focus-visible' );
		}
		// Hover-state fallback — same touch-safe wrapping as sgs/heading's own
		// hover-gradient fallback (precedent): the guarded :hover branch
		// goes through sgs_hover_media_wrap() + SGS_HOVER_NOT_TOUCH (the
		// @supports rule can't be injected into by sgs_hover_guarded_rule()
		// itself, since it isn't a plain selector/decl pair), and the
		// keyboard-reachable :focus-visible branch is unguarded.
		$text_gradient_hover_fallback = sgs_hover_media_wrap(
			sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $btn_sel . ':hover', $text_gradient_hover_value )
		) . sgs_text_colour_gradient_fallback_rule( $btn_sel . ':focus-visible', $text_gradient_hover_value );
		if ( '' !== $text_gradient_hover_fallback ) {
			$scoped_css_parts[] = $text_gradient_hover_fallback;
		}
	}
}

// A button with any per-instance rule holds still under reduced motion, and wears its pressed look's marker: both are
// shared rules (helpers-button-shared-rules.php), the same text in every button's `<style>`, kept once by the collector.
$sgs_btn_shared_css   = array();
$sgs_btn_shared_class = '';
if ( $scoped_css_parts || '' !== $press_shared['css'] ) {
	$sgs_btn_shared_class = sgs_button_still_class();
	$sgs_btn_shared_css[] = sgs_button_still_rule();
	if ( '' !== $press_shared['css'] ) {
		$sgs_btn_shared_class .= ' ' . $press_shared['class'];
		array_unshift( $sgs_btn_shared_css, $press_shared['css'] );
	}
}

// Shrink to fit: the smallest size the words may take on their one line. style.css keeps the line, and the view module
// sizes the words to their space (shared/text-fit). Empty is off.
$sgs_text_fit_min = isset( $attributes['textShrinkMin'] ) ? sgs_css_length_value( (string) $attributes['textShrinkMin'] ) : '';
if ( '' !== $sgs_text_fit_min ) {
	wp_enqueue_script_module( generate_block_asset_handle( 'sgs/button', 'viewScriptModule' ) );
}

$wrapper_attr = get_block_wrapper_attributes(
	array_merge(
		array(
			'id'          => $uid,
			// $uid is ALSO a class so the class-scoped per-instance rules
			// (`.{$uid}.sgs-button` = 0,2,0, never `#uid`) match this element and can be
			// overridden by the appended sgsCustomCss residual by source order.
			'class'       => trim( $merged_class . ' ' . $uid . ' ' . $sgs_btn_shared_class ),
			'data-preset' => $safe_inherit_style,
		),
		// U-12 §F: 'top' adds data-sgs-link-source="top" here so view.js can
		// find the button without matching on every button on the page.
		$sgs_link_source_wrapper_extra,
		$sgs_add_attrs,
		// A counted label is a router region, so a filter that navigates without a reload replaces it.
		( null !== $sgs_counted_label && ! isset( $sgs_add_attrs['data-wp-interactive'] ) ) ? array(
			'data-wp-interactive'   => 'sgs/shop-heading',
			'data-wp-router-region' => 'sgs-shop-count-' . $uid,
		) : array(),
		'' !== $sgs_text_fit_min ? array( 'data-sgs-text-fit' => $sgs_text_fit_min ) : array(),
		// A submit button follows its form's sending state (the form's view.js sets context.submitting while the request
		// runs): disabled, so a second tap cannot send twice, and aria-busy, which the label swap and the busy look read. The
		// directives are inert on a button outside a form's interactive region.
		( $is_submit && 'button' === $tag_name ) ? array(
			'data-wp-bind--disabled'  => 'context.submitting',
			'data-wp-bind--aria-busy' => 'context.submitting',
		) : array()
	)
);

// ---------------------------------------------------------------------------
// 9. Render.
// ---------------------------------------------------------------------------

// Scoped CSS block.
$allowed_css_tags = array(
	'style' => array(),
);
foreach ( $sgs_btn_shared_css as $sgs_btn_shared_rule ) {
	echo sgs_style_tags( wp_strip_all_tags( $sgs_btn_shared_rule ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS built from sanitised tokens; wp_strip_all_tags guards </style>
}
if ( $scoped_css_parts ) {
	// Class-level compound selector (`.{$uid}.sgs-button`), matching the seven other
	// scoped rules in this file. The uid and the class sit on the SAME element, so an
	// ID selector (`#{$uid} .sgs-button`) would be a descendant combinator and match
	// zero elements. Class level is also required by Spec 32 §6.1(b)/D303, so the
	// client's sgsCustomCss residual can win.
	$raw_css = implode( '', $scoped_css_parts );
	// wp_strip_all_tags (not esc_html) matches the proven SGS_Container_Wrapper
	// pattern: it blocks a </style> breakout while leaving CSS combinators like
	// `>` intact (esc_html would turn `>` into &gt; and break any descendant rule).
	// Every value reaching $raw_css is pre-sanitised (sgs_css_length_value() / sgs_css_keyword_sanitise()
	// / wp_style_engine_get_styles), so no un-sanitised value survives to here.
	echo '<style>' . wp_strip_all_tags( $raw_css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style>
}

// Allowed tags for the icon SVG, label and note (helpers-button-inner-kses.php).
$allowed_inner = sgs_button_inner_allowed_html();

// Build the element.
if ( 'span' === $tag_name ) {
	// Plain text, no role, no tab stop: the words stay readable, so a CTA set outside a linked card is never lost.
	echo '<span ' . $wrapper_attr . '>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is trusted WP output
	echo wp_kses( $inner_html, $allowed_inner );
	echo '</span>';
} elseif ( 'button' === $tag_name ) {
	$type_attr = $is_submit ? 'submit' : 'button';
	$aria_str  = ( ( $has_explicit_aria || 'only' === $icon_position ) && '' !== trim( $aria_label ) ) ? ' aria-label="' . esc_attr( $aria_label ) . '"' : '';

	echo '<button type="' . esc_attr( $type_attr ) . '"' . $aria_str . ' ' . $wrapper_attr . '>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $aria_str built with esc_attr(); get_block_wrapper_attributes() is trusted WP output
	echo wp_kses( $inner_html, $allowed_inner );
	echo '</button>';
} else {
	// <a> element.
	if ( $rel ) {
		$rel_attr = ' rel="' . esc_attr( $rel ) . '"';
	} elseif ( '_blank' === $link_target ) {
		$rel_attr = ' rel="noopener noreferrer"';
	} else {
		$rel_attr = '';
	}

	$target_attr   = ( $link_target && '_self' !== $link_target ) ? ' target="' . esc_attr( $link_target ) . '"' : '';
	$download_attr = $download ? ' download' : '';
	$aria_str      = ( ( $has_explicit_aria || 'only' === $icon_position ) && '' !== trim( $aria_label ) ) ? ' aria-label="' . esc_attr( $aria_label ) . '"' : '';

	echo '<a href="' . esc_url( $url ) . '"' . $target_attr . $rel_attr . $download_attr . $aria_str . ' ' . $wrapper_attr . '>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $target_attr/$rel_attr/$download_attr/$aria_str all built with esc_attr(); get_block_wrapper_attributes() is trusted WP output
	echo wp_kses( $inner_html, $allowed_inner );
	echo '</a>';
}
