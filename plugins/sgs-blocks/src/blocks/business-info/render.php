<?php
/**
 * Server-side render for the SGS Business Info block.
 *
 * Reads business details from the central Sgs_Site_Info store (populated via
 * Appearance > SGS Site Info) and renders the requested type. All output is
 * escaped at the point of output via Sgs_Site_Info::get_esc_html() /
 * get_esc_url() where the escaping context is unambiguous.
 *
 * Types:
 *  - phone       : clickable telephone link with optional icon
 *  - email       : clickable mailto link with optional icon
 *  - address     : multi-line postal address
 *  - hours       : definition list of opening hours
 *  - socials     : row of social media icon links
 *  - copyright   : "Copyright © [year] [name]" line
 *  - description : business tagline
 *  - map         : Google Maps iframe embed, searched by the address or by the business listing (mapSource)
 *  - open-status : Open now / Closed pill and next-change line, worked out by view.js in the browser
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — dynamic block).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

// padding/margin are owned tier-object attrs {desktop,tablet,mobile}.
// Normalise once, into fresh locals only -- never write back into
// $attributes.
// sgs_responsive_normalise_object() lives in helpers-responsive.php,
// which this file's own render-helpers.php require below WOULD load --
// but too late, since these two calls run before that require executes.
// A block whose render.php is the first SGS block PHP to run in a request
// (e.g. the site-header navigation bar, present on every page) would
// otherwise fatal with "Call to undefined function". Requiring the
// defining file directly, here, removes the load-order dependency.
require_once dirname( __DIR__, 3 ) . '/includes/helpers-responsive.php';
$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-business-info-map.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-business-info-open-status.php';
require_once __DIR__ . '/options.php';

use SGS\Blocks\Sgs_Site_Info;
use SGS\Blocks\Sgs_Site_Info_Binding;

$display_type = $attributes['displayType'] ?? 'phone';
$show_icon    = ! empty( $attributes['showIcon'] );
// Responsive label collapse (Spec 37 §3.8 — an operator-toggled setting):
// one setting that hides the text label —
// and collapses the item to just its icon — from a chosen breakpoint down.
// none = always show; mobile = icon-only <=767; tablet = icon-only <=1023;
// all = always icon-only. The label markup is identical; only the scoped CSS
// clip differs, and a clipped label stays in the a11y tree so an icon-only
// phone/email link keeps its accessible name (WCAG name-required).
$label_collapse = isset( $attributes['labelCollapse'] ) ? (string) $attributes['labelCollapse'] : 'none';
// Colour overrides (WCAG 1.4.3): empty by default — an unset
// colour means "no override", so style.css's var(--sgs-bi-*, currentColor)
// fallback inherits the surrounding container's text colour (e.g. the light
// header vs. the dark mobile drawer) instead of always forcing the theme's
// fixed 'primary'/'text'/'text-muted' preset regardless of context. An
// explicit non-empty value here (set programmatically or via a future
// colour control) still wins — see the colour-bridge block below, which only
// emits the custom property when the resolved value is non-empty.
$icon_colour = (string) ( $attributes['iconColour'] ?? '' );
// Icon/SVG gradient sibling — non-empty wins over iconColour above.
$icon_colour_gradient = (string) ( $attributes['iconColourGradient'] ?? '' );
// Icon hover siblings — mirror sgs/button's icon element exactly.
$icon_colour_hover          = (string) ( $attributes['iconColourHover'] ?? '' );
$icon_colour_hover_gradient = (string) ( $attributes['iconColourHoverGradient'] ?? '' );
$text_colour                = (string) ( $attributes['textColour'] ?? '' );
// Text-colour gradient sibling — non-empty wins over textColour/labelColour at render time.
$text_colour_gradient = (string) ( $attributes['textColourGradient'] ?? '' );
// Text hover siblings — real normal/hover pair via sgs_text_states_css().
$text_colour_hover          = (string) ( $attributes['textColourHover'] ?? '' );
$text_colour_hover_gradient = (string) ( $attributes['textColourHoverGradient'] ?? '' );
$label_colour               = (string) ( $attributes['labelColour'] ?? '' );
$label_colour_gradient      = (string) ( $attributes['labelColourGradient'] ?? '' );
// Attribution hover-sweep colours — unset means "no override", so style.css's
// #d4a73c default applies. Both only paint the website-credit
// sweep on `.sgs-business-attribution .sgs-business-info__link` (style.css),
// never a phone/email link — see block.json's `link` element note. Split
// because a `color:` value can never legally hold a gradient, so each CSS
// technique keeps its own attribute.
$attribution_hover_colour          = (string) ( $attributes['attributionHoverColour'] ?? '' );
$attribution_hover_colour_fallback = (string) ( $attributes['attributionHoverColourFallback'] ?? '' );

// Placeholder shown when data is missing.
$placeholder = sprintf(
	'<span class="sgs-business-info__placeholder">%s</span>',
	esc_html__( 'Set in Appearance > SGS Site Info', 'sgs-blocks' )
);

// The operator-facing "Set in Appearance > SGS Site Info" hint is editor
// guidance, not frontend content. sgs_is_frontend_render() (registered by
// class-sgs-css-registry.php, always loaded — see sgs-blocks.php bootstrap)
// already distinguishes a genuine front-end page render from the block
// editor's ServerSideRender / block-renderer REST preview (which has no
// wp_footer and would otherwise wrongly be treated as frontend). Reuse it
// rather than re-deriving REST_REQUEST/is_admin() locally.
$sgs_is_editor_render = ! \SGS\Blocks\sgs_is_frontend_render();

// Icon/SVG gradient — computed here (before $icon_html's closure
// definition below, which needs it) using the SAME uid this render also uses
// for its scoped <style> further down (one definition, referenced both here
// and where $root_sel is built).
$uid                = 'sgs-biz-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$sgs_bi_stroke_grad = sgs_svg_stroke_gradient( $icon_colour_gradient, $uid . '-ig' );
// Icon hover gradient sibling — same mechanism, own <defs> id/'-igh'
// suffix, mirroring sgs/button's iconColourHoverGradient handling exactly.
$sgs_bi_stroke_grad_hover = sgs_svg_stroke_gradient( $icon_colour_hover_gradient, $uid . '-igh' );
$sgs_bi_defs_injected     = false;

/**
 * Helper: wrap an inline SVG icon in a presentational span.
 *
 * @param string $icon_name Lucide icon slug.
 * @return string HTML.
 */
$icon_html = function ( string $icon_name ) use ( $show_icon, $sgs_bi_stroke_grad, $sgs_bi_stroke_grad_hover, &$sgs_bi_defs_injected ): string {
	if ( ! $show_icon ) {
		return '';
	}
	$svg = sgs_get_lucide_icon( $icon_name );
	// Gradient <defs> only needs to exist ONCE in the DOM — this closure can
	// render more than once per instance (e.g. a combined display type).
	if ( ! $sgs_bi_defs_injected ) {
		if ( '' !== $sgs_bi_stroke_grad['defs'] ) {
			$svg = sgs_svg_inject_defs( $svg, $sgs_bi_stroke_grad['defs'] );
		}
		if ( '' !== $sgs_bi_stroke_grad_hover['defs'] ) {
			$svg = sgs_svg_inject_defs( $svg, $sgs_bi_stroke_grad_hover['defs'] );
		}
		$sgs_bi_defs_injected = true;
	}
	return sprintf( '<span class="sgs-business-info__icon" aria-hidden="true">%s</span>', $svg );
};

/**
 * Helper: the text label span (Spec 37 §3.8 — labelCollapse).
 *
 * The label is always emitted in `.sgs-business-info__label`; per-tier
 * visibility is driven by scoped CSS below (a clip at any tier where showLabel
 * is off). Because a clipped label stays in the accessibility tree, an
 * icon-only phone/email link keeps its accessible name (WCAG name-required)
 * whether or not it is wrapped in a link — no aria-label needed.
 *
 * @param string $escaped_text Already-escaped label text/HTML.
 * @return string HTML span.
 */
$label_html = static function ( string $escaped_text ): string {
	return '<span class="sgs-business-info__label">' . $escaped_text . '</span>';
};

$html = '';

switch ( $display_type ) {

	// ── Phone ─────────────────────────────────────────────────────────────────
	case 'phone':
		$phone_raw = (string) Sgs_Site_Info::get( 'phone', '' );
		if ( '' !== $phone_raw ) {
			$tel_href = 'tel:' . preg_replace( '/[^0-9+]/', '', $phone_raw );
			$inner    = $icon_html( 'phone' ) . $label_html( '<span class="sgs-business-info__text">' . Sgs_Site_Info::get_esc_html( 'phone' ) . '</span>' );
			// Always a link — there is no use case for an unclickable phone
			// number.
			$html = sprintf(
				'<a href="%s" class="sgs-business-info__link">%s</a>',
				esc_url( $tel_href ),
				$inner
			);
			$html = '<p class="sgs-business-info sgs-business-phone">' . $html . '</p>';
		} else {
			$html = $sgs_is_editor_render ? '<p class="sgs-business-info sgs-business-phone">' . $placeholder . '</p>' : '';
		}
		break;

	// ── Email ─────────────────────────────────────────────────────────────────
	case 'email':
		$email_raw = (string) Sgs_Site_Info::get( 'email', '' );
		if ( '' !== $email_raw && is_email( $email_raw ) ) {
			$inner = $icon_html( 'mail' ) . $label_html( '<span class="sgs-business-info__text">' . Sgs_Site_Info::get_esc_html( 'email' ) . '</span>' );
			// Always a link — there is no use case for an unclickable email
			// address.
			$html = sprintf(
				'<a href="%s" class="sgs-business-info__link">%s</a>',
				esc_url( 'mailto:' . antispambot( $email_raw ) ),
				$inner
			);
			$html = '<p class="sgs-business-info sgs-business-email">' . $html . '</p>';
		} else {
			$html = $sgs_is_editor_render ? '<p class="sgs-business-info sgs-business-email">' . $placeholder . '</p>' : '';
		}
		break;

	// ── Address ───────────────────────────────────────────────────────────────
	case 'address':
		$address_raw = (string) Sgs_Site_Info::get( 'address', '' );
		if ( '' !== $address_raw ) {
			// Address is stored sanitised by Sgs_Site_Info::sanitise_address()
			// which allows only plain text + <br>. Safe to echo as-is.
			$address_text = wp_kses( $address_raw, array( 'br' => array() ) );
			// A linked address wraps its text in an inline span: the link is a flex box, so the
			// underline sweep is drawn on that span and follows every line of a wrapped address.
			$inner = $icon_html( 'map-pin' ) . $label_html( ! empty( $attributes['addressLink'] ) ? '<span class="sgs-business-info__text">' . $address_text . '</span>' : $address_text );
			// addressLink: the same Google Maps link every address binding uses (Site Info
			// Maps link, else the Maps CID, else a Maps search for the address).
			$maps_href = ! empty( $attributes['addressLink'] ) ? Sgs_Site_Info_Binding::link_for_key( 'address' ) : '';
			if ( '' !== $maps_href ) {
				$inner = sprintf( '<a href="%s" class="sgs-business-info__link" rel="noopener">%s</a>', esc_url( $maps_href ), $inner );
			}
			$html = '<address class="sgs-business-info sgs-business-address">' . $inner . '</address>';
		} else {
			$html = $sgs_is_editor_render ? '<address class="sgs-business-info sgs-business-address">' . $placeholder . '</address>' : '';
		}
		break;

	// ── Opening Hours ─────────────────────────────────────────────────────────
	case 'hours':
		$days = array(
			'mon' => __( 'Monday', 'sgs-blocks' ),
			'tue' => __( 'Tuesday', 'sgs-blocks' ),
			'wed' => __( 'Wednesday', 'sgs-blocks' ),
			'thu' => __( 'Thursday', 'sgs-blocks' ),
			'fri' => __( 'Friday', 'sgs-blocks' ),
			'sat' => __( 'Saturday', 'sgs-blocks' ),
			'sun' => __( 'Sunday', 'sgs-blocks' ),
		);

		$hours_layout           = isset( $attributes['hoursLayout'] ) ? (string) $attributes['hoursLayout'] : 'rows';
		$hours_show_closed      = ! empty( $attributes['hoursShowClosed'] );
		$hours_closed_label_raw = isset( $attributes['hoursClosedLabel'] ) ? trim( (string) $attributes['hoursClosedLabel'] ) : '';
		$hours_closed_label     = '' !== $hours_closed_label_raw ? $hours_closed_label_raw : __( 'Closed', 'sgs-blocks' );
		$hours_condensed_inline = ! empty( $attributes['hoursCondensedInline'] );
		$hours_long_names       = 'long' === ( $attributes['hoursDayNames'] ?? 'short' );

		$rows     = '';
		$has_rows = false;

		if ( 'condensed' === $hours_layout ) {
			// Consecutive days sharing the same hours fold into one row (Mon-Sat, Sun); the grouping is shared
			// with sgs/icon-list's Site Info items (includes/helpers-site-info-items.php).
			$hours_condensed_groups = sgs_site_info_hours_groups( $hours_show_closed, $hours_closed_label, $hours_long_names );

			$hours_slugs  = array( 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun' );
			$hours_shorts = $hours_long_names
				? array_values( $days )
				: array( __( 'Mon', 'sgs-blocks' ), __( 'Tue', 'sgs-blocks' ), __( 'Wed', 'sgs-blocks' ), __( 'Thu', 'sgs-blocks' ), __( 'Fri', 'sgs-blocks' ), __( 'Sat', 'sgs-blocks' ), __( 'Sun', 'sgs-blocks' ) );
			foreach ( $hours_condensed_groups as $hours_group ) {
				$hours_first = (int) array_search( $hours_group['start'], $hours_shorts, true );
				$hours_last  = (int) array_search( $hours_group['end'], $hours_shorts, true );
				$hours_day_text = sgs_site_info_hours_day_text( $hours_group, $hours_long_names );
				$has_rows       = true;
				// The one-line layout prints a word space between the day and the time.
				$rows          .= sprintf(
					'<div class="sgs-business-hours__row" data-days="%s"><dt class="sgs-business-hours__day">%s</dt>%s<dd class="sgs-business-hours__time">%s</dd></div>',
					esc_attr( implode( ' ', array_slice( $hours_slugs, $hours_first, $hours_last - $hours_first + 1 ) ) ),
					esc_html( $hours_day_text ),
					$hours_condensed_inline ? ' ' : '',
					esc_html( $hours_group['value'] )
				);
			}
		} else {
			foreach ( $days as $slug => $label ) {
				$value = (string) Sgs_Site_Info::get( "opening_hours.{$slug}", '' );
				if ( '' === $value ) {
					continue;
				}
				$has_rows = true;
				$rows    .= sprintf(
					'<div class="sgs-business-hours__row" data-days="%s"><dt class="sgs-business-hours__day">%s</dt><dd class="sgs-business-hours__time">%s</dd></div>',
					esc_attr( $slug ),
					esc_html( $label ),
					Sgs_Site_Info::get_esc_html( "opening_hours.{$slug}" )
				);
			}
		}

		$hours_wrap_classes = 'sgs-business-info sgs-business-hours';
		if ( 'condensed' === $hours_layout ) {
			$hours_wrap_classes .= ' sgs-business-hours--condensed';
			if ( $hours_condensed_inline ) {
				$hours_wrap_classes .= ' sgs-business-hours--condensed-inline';
			}
		}

		if ( $has_rows ) {
			$html = sprintf(
				'<dl class="%s" data-sgs-hours-today data-timezone="%s">%s</dl>',
				esc_attr( $hours_wrap_classes ),
				esc_attr( function_exists( 'wp_timezone_string' ) ? (string) wp_timezone_string() : 'UTC' ),
				$rows
			);
		} else {
			$html = $sgs_is_editor_render ? '<dl class="' . esc_attr( $hours_wrap_classes ) . '"><div class="sgs-business-hours__row">' . $placeholder . '</div></dl>' : '';
		}
		break;

	// ── Social Links ──────────────────────────────────────────────────────────
	case 'socials':
		$social_map = array(
			'linkedin'  => array(
				'icon'  => 'linkedin',
				'label' => 'LinkedIn',
			),
			'facebook'  => array(
				'icon'  => 'facebook',
				'label' => 'Facebook',
			),
			'instagram' => array(
				'icon'  => 'instagram',
				'label' => 'Instagram',
			),
			'youtube'   => array(
				'icon'  => 'youtube',
				'label' => 'YouTube',
			),
			'tiktok'    => array(
				'icon'  => 'music',
				'label' => 'TikTok',
			),
			'twitter'   => array(
				'icon'  => 'twitter',
				'label' => 'X/Twitter',
			),
			'whatsapp'  => array(
				'icon'  => 'message-circle',
				'label' => 'WhatsApp',
			),
			'google'    => array(
				'icon'  => 'star',
				'label' => 'Google',
			),
		);

		$items = '';
		foreach ( $social_map as $slug => $meta ) {
			$url_raw = (string) Sgs_Site_Info::get( "socials.{$slug}", '' );
			if ( '' === $url_raw ) {
				continue;
			}
			$items .= sprintf(
				'<li class="sgs-business-socials__item"><a href="%s" target="_blank" rel="noopener noreferrer" aria-label="%s" class="sgs-business-socials__link">%s</a></li>',
				Sgs_Site_Info::get_esc_url( "socials.{$slug}" ),
				esc_attr( $meta['label'] ),
				sgs_get_lucide_icon( $meta['icon'] )
			);
		}

		if ( '' !== $items ) {
			$html = sprintf( '<ul class="sgs-business-info sgs-business-socials">%s</ul>', $items );
		} else {
			$html = $sgs_is_editor_render ? '<ul class="sgs-business-info sgs-business-socials"><li>' . $placeholder . '</li></ul>' : '';
		}
		break;

	// ── Copyright ─────────────────────────────────────────────────────────────
	case 'copyright':
		$name_raw = (string) Sgs_Site_Info::get( 'copyright', '' );
		if ( '' !== $name_raw ) {
			// Dedupe defensive fix: the "Copyright line" admin field's own
			// placeholder text ("e.g. © 2026 Acme Ltd" —
			// class-sgs-site-info-admin.php) invites the operator to type the
			// FULL line, symbol + year included, while this render ALSO
			// prepends its own "Copyright © {current year}" prefix below —
			// producing "Copyright © 2026 © 2026 Acme Ltd" when both are
			// present. Root cause is the stored value, not this render's
			// logic, so strip a leading "Copyright"/"(c)"/"©" marker (and any
			// year immediately following it) from the stored value before
			// prepending our own prefix. This self-heals regardless of what
			// is stored, without ever eating a legitimate business name that
			// happens to start with a number (the year-strip only fires when
			// a copyright word/symbol marker was actually found first).
			$copyright_clean = $name_raw;
			if ( preg_match( '/^\s*(?:copyright\b|\(c\)|©|&copy;)/i', $name_raw ) ) {
				$copyright_clean = (string) preg_replace(
					'/^\s*(?:copyright\b\s*)?(?:\(c\)|©|&copy;)?\s*(?:\d{4}\s*)?/i',
					'',
					$name_raw,
					1
				);
				$copyright_clean = trim( $copyright_clean );
				if ( '' === $copyright_clean ) {
					// Stripping consumed the entire stored value (e.g. it was
					// only "© 2026" with no business name) — fall back to the
					// untouched raw value so the line never renders blank.
					$copyright_clean = trim( $name_raw );
				}
			}
			// copyrightPrefix is editable per block (default "Copyright"); an
			// empty string omits the word entirely with no leading space
			// left behind. The literal default is run through esc_html__()
			// so it stays translatable; a custom value the operator typed
			// is their own text and is only escaped, never translated.
			$copyright_prefix_raw = isset( $attributes['copyrightPrefix'] ) ? (string) $attributes['copyrightPrefix'] : 'Copyright';
			$copyright_prefix_raw = trim( $copyright_prefix_raw );
			if ( '' === $copyright_prefix_raw ) {
				$copyright_prefix = '';
			} elseif ( 'Copyright' === $copyright_prefix_raw ) {
				$copyright_prefix = esc_html__( 'Copyright', 'sgs-blocks' );
			} else {
				$copyright_prefix = esc_html( $copyright_prefix_raw );
			}
			$html = sprintf(
				'<p class="sgs-business-info sgs-business-copyright">%s&copy; %s %s</p>',
				'' !== $copyright_prefix ? $copyright_prefix . ' ' : '',
				esc_html( gmdate( 'Y' ) ),
				esc_html( $copyright_clean )
			);
		} else {
			$html = $sgs_is_editor_render ? '<p class="sgs-business-info sgs-business-copyright">' . $placeholder . '</p>' : '';
		}
		break;

	// ── Attribution / Website credit ──────────────────────────────────────────
	// The ONLY displayType that does NOT read Sgs_Site_Info, and deliberately so.
	// Every other type renders CLIENT data; this renders the FRAMEWORK's own
	// constant. That distinction is the rule: a hardcoded CLIENT value in a
	// framework file is a bug, the component's OWN constant stays. Routing this
	// through Site Info would make the agency's backlink client-editable (and
	// blankable), and would put agency data in a client store.
	//
	// It is a first-class placeable element (see the block.json variation) rather
	// than a raw paragraph baked into a pattern, so an operator can move it
	// anywhere in the footer's bottom row — the Astra `ast-footer-html` model —
	// without being able to retarget or delete the credit itself.
	//
	// Never renders a placeholder: it has no empty state, it is always present.
	case 'attribution':
		$html = sprintf(
			'<p class="sgs-business-info sgs-business-attribution"><a href="%s" class="sgs-business-info__link" rel="noopener">%s</a></p>',
			esc_url( SGS_ATTRIBUTION_URL ),
			esc_html( SGS_ATTRIBUTION_TEXT )
		);
		break;

	// ── Description / Tagline ─────────────────────────────────────────────────
	case 'description':
		$tagline_raw = (string) Sgs_Site_Info::get( 'tagline', '' );
		if ( '' !== $tagline_raw ) {
			$html = sprintf(
				'<p class="sgs-business-info sgs-business-description">%s</p>',
				nl2br( Sgs_Site_Info::get_esc_html( 'tagline' ) )
			);
		} else {
			$html = $sgs_is_editor_render ? '<p class="sgs-business-info sgs-business-description">' . $placeholder . '</p>' : '';
		}
		break;

	// ── Map Embed ─────────────────────────────────────────────────────────────
	case 'map':
		$address_raw = (string) Sgs_Site_Info::get( 'address', '' );
		$map_source  = 'business' === ( $attributes['mapSource'] ?? 'address' ) ? 'business' : 'address';
		// The business source searches for the business name plus its address, so the map shows the
		// business's own listing card: the Site Info business name, else the WordPress site title.
		$map_name = '';
		if ( 'business' === $map_source ) {
			$map_name = trim( (string) Sgs_Site_Info::get( 'business_name', '' ) );
			if ( '' === $map_name ) {
				$map_name = trim( (string) get_bloginfo( 'name' ) );
			}
		}
		$map_url = ( '' !== $address_raw || '' !== $map_name ) ? sgs_business_info_map_url_with_zoom( sgs_business_info_map_url( $map_source, $address_raw, $map_name ), sgs_business_info_map_zoom( $attributes ) ) : '';
		if ( '' !== $map_url ) {
			// NO-INLINE: `border:0`, the full width and the default 400px height (the per-device `mapHeight` rule
			// overrides it) live in the .sgs-business-map iframe rules in style.css (Spec 49 FR-49-17) — the
			// iframe carries no `style`, `width` or `height` attribute.
			$html = sprintf(
				'<div class="sgs-business-info sgs-business-map"><iframe src="%s" allowfullscreen="" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="%s"></iframe>%s</div>',
				esc_url( $map_url ),
				esc_attr__( 'Business location map', 'sgs-blocks' ),
				sgs_business_info_map_bar_html( $attributes )
			);
		} else {
			$html = $sgs_is_editor_render ? '<div class="sgs-business-info sgs-business-map">' . $placeholder . '</div>' : '';
		}
		break;

	// ── Open status (Open now / Closed, worked out in the visitor's browser) ──
	case 'open-status':
		$html = sgs_business_info_open_status_html( $attributes, $sgs_is_editor_render );
		if ( '' === $html && $sgs_is_editor_render ) {
			$html = '<div class="sgs-business-info sgs-open-status">' . $placeholder . '</div>';
		}
		break;
}

// Frontend + no data configured for this field: render ZERO DOM. The
// operator-facing placeholder hint (gated above) only ever reaches
// $html on an editor/REST render, so an empty $html here on the real
// frontend means every field for this displayType is unset — bail out
// before the wrapper/scoped-<style> output below so an unconfigured
// block leaves no visible trace on the live site.
if ( '' === $html && ! $sgs_is_editor_render ) {
	return '';
}

// Text around a single-line value ("Call the clinic on {phone}, or …"):
// inserted inside the value's <p>, outside its link, so the Site Info value
// reads as part of one sentence. The --inline-text modifier switches the <p>
// from flex to inline flow, so the words wrap as prose and punctuation sits
// directly against the value.
$text_before = isset( $attributes['textBefore'] ) ? (string) $attributes['textBefore'] : '';
$text_after  = isset( $attributes['textAfter'] ) ? (string) $attributes['textAfter'] : '';
if ( ( '' !== $text_before || '' !== $text_after ) && 0 === strpos( $html, '<p class="sgs-business-info ' ) && '</p>' === substr( $html, -4 ) ) {
	$html = '<p class="sgs-business-info sgs-business-info--inline-text ' . substr( $html, strlen( '<p class="sgs-business-info ' ) );
	$open = strpos( $html, '>' ) + 1;
	$html = substr( $html, 0, $open )
		. ( '' !== $text_before ? '<span class="sgs-business-info__before">' . sgs_rich_text_kses( $text_before ) . '</span>' : '' )
		. substr( $html, $open, -4 )
		. ( '' !== $text_after ? '<span class="sgs-business-info__after">' . sgs_rich_text_kses( $text_after ) . '</span>' : '' )
		. '</p>';
}

// ---------------------------------------------------------------------------
// NO-INLINE: this block emits zero inline style property declarations.
// Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
// --check. This is a content-KIND single-container block (box+width only,
// no grid/section machinery) — block-private, mirroring sgs/heading's
// mechanism.
//
// BOX-GROUP (contract §B): base padding/margin come from WP-native
// style.spacing.* (skip-serialised, emitted scoped via the core style
// engine); paddingTablet/paddingMobile/marginTablet/marginMobile are SGS
// object attrs, hand-built shorthand, scoped @media 1023/767.
// ---------------------------------------------------------------------------

// CSS-length sanitiser — strips everything except digits, dot, %, and unit
// letters so an object-attr side value can never break out of its
// declaration (contract §D; mirrors sgs/heading + sgs/container).
// $uid is computed earlier (above $icon_html's closure definition,
// which needs the gradient derived from it) — reused here, not recomputed.
$root_sel = '.' . $uid;

$scoped_css = array();

// Social links row: flex-wrap on the list (empty keeps style.css's wrapping).
$sgs_flex_wrap = (string) ( $attributes['flexWrap'] ?? '' );
if ( 'socials' === $display_type && in_array( $sgs_flex_wrap, array( 'nowrap', 'wrap' ), true ) ) {
	$scoped_css[] = $root_sel . ' .sgs-business-socials,' . $root_sel . '.sgs-business-socials{flex-wrap:' . $sgs_flex_wrap . ';}';
}

// Open-status pill and dot colours: custom properties on the block root; an unset colour emits nothing.
if ( 'open-status' === $display_type ) {
	$sgs_bi_os_css = sgs_business_info_open_status_css( $attributes, $root_sel );
	if ( '' !== $sgs_bi_os_css ) {
		$scoped_css[] = $sgs_bi_os_css;
	}
}

if ( 'map' === $display_type ) {
	$sgs_bi_map_css = sgs_business_info_map_css( $attributes, $root_sel );
	if ( '' !== $sgs_bi_map_css ) {
		$scoped_css[] = $sgs_bi_map_css;
	}
	$sgs_bi_bar_css = sgs_business_info_map_bar_css( $attributes, $root_sel );
	if ( '' !== $sgs_bi_bar_css ) {
		$scoped_css[] = $sgs_bi_bar_css;
	}
}
if ( 'open-status' === $display_type ) {
	$sgs_bi_pulse_css = sgs_business_info_pulse_css( $attributes, $root_sel );
	if ( '' !== $sgs_bi_pulse_css ) {
		$scoped_css[] = $sgs_bi_pulse_css;
	}
}
if ( 'hours' === $display_type ) {
	$sgs_bi_today_css = sgs_business_info_today_css( $attributes, $root_sel );
	if ( '' !== $sgs_bi_today_css ) {
		$scoped_css[] = $sgs_bi_today_css;
	}
}

// Lines between the opening-hours rows: the shared Separators setting, drawn by the
// rows themselves (includes/helpers-separators-line-css.php). The one-line condensed
// layout separates its rows with a " · " glyph on ::before instead, so it draws none.
if ( 'hours' === $display_type && ! ( 'condensed' === ( $attributes['hoursLayout'] ?? 'rows' ) && ! empty( $attributes['hoursCondensedInline'] ) ) ) {
	$scoped_css[] = sgs_separators_css(
		$attributes['separators'] ?? array(),
		array(
			'list'      => $root_sel . ' .sgs-business-hours',
			'layout'    => 'line',
			'item'      => $root_sel . ' .sgs-business-hours > .sgs-business-hours__row',
			'direction' => 'column',
			'gap_expr'  => array( 'row' => '0px' ),
		),
		sgs_separators_caps( 'sgs/business-info' )
	);
}

// Opening-hours row padding: per-device custom properties on the block root, one per
// side and printed only for a side the tier sets, so a narrower tier overrides just its
// own sides. style.css reads each with the original 0.35em / 0 fallback, so an empty
// setting renders as before. The one-line condensed layout keeps its own padding:0.
if ( 'hours' === $display_type ) {
	$sgs_bi_hrp_tiers = sgs_responsive_normalise_object( $attributes['hoursRowPadding'] ?? null, true );
	$sgs_bi_hrp_media = array(
		'desktop' => '',
		'tablet'  => SGS_Breakpoints::media( 'tablet' ),
		'mobile'  => SGS_Breakpoints::media( 'mobile' ),
	);
	foreach ( $sgs_bi_hrp_media as $sgs_bi_hrp_tier => $sgs_bi_hrp_query ) {
		if ( ! is_array( $sgs_bi_hrp_tiers[ $sgs_bi_hrp_tier ] ?? null ) ) {
			continue;
		}
		$sgs_bi_hrp_decls = sgs_box_object_property_list( $sgs_bi_hrp_tiers[ $sgs_bi_hrp_tier ], '--sgs-bi-hours-row-pad-' );
		if ( ! $sgs_bi_hrp_decls ) {
			continue;
		}
		$sgs_bi_hrp_rule = "{$root_sel}{" . implode( ';', $sgs_bi_hrp_decls ) . ';}';
		$scoped_css[]    = '' === $sgs_bi_hrp_query ? $sgs_bi_hrp_rule : $sgs_bi_hrp_query . '{' . $sgs_bi_hrp_rule . '}';
	}
}

// Open-status pill padding: per-device custom properties on the block root, one per side and printed only
// for a side the tier sets (the hours-row padding's shape). style.css reads each with the original
// 0.25em / 0.75em fallback, so an empty setting renders as before.
if ( 'open-status' === $display_type ) {
	$sgs_bi_opp_tiers = sgs_responsive_normalise_object( $attributes['openStatusPillPadding'] ?? null, true );
	$sgs_bi_opp_media = array(
		'desktop' => '',
		'tablet'  => SGS_Breakpoints::media( 'tablet' ),
		'mobile'  => SGS_Breakpoints::media( 'mobile' ),
	);
	foreach ( $sgs_bi_opp_media as $sgs_bi_opp_tier => $sgs_bi_opp_query ) {
		if ( ! is_array( $sgs_bi_opp_tiers[ $sgs_bi_opp_tier ] ?? null ) ) {
			continue;
		}
		$sgs_bi_opp_decls = sgs_box_object_property_list( $sgs_bi_opp_tiers[ $sgs_bi_opp_tier ], '--sgs-os-pill-pad-' );
		if ( ! $sgs_bi_opp_decls ) {
			continue;
		}
		$sgs_bi_opp_rule = "{$root_sel}{" . implode( ';', $sgs_bi_opp_decls ) . ';}';
		$scoped_css[]    = '' === $sgs_bi_opp_query ? $sgs_bi_opp_rule : $sgs_bi_opp_query . '{' . $sgs_bi_opp_rule . '}';
	}
}

// Icon size, icon-to-text gap and the link's height floor, per device (the
// same tier-object shape as sgs/button's iconSize/iconGap). Each unset value
// keeps style.css's default: 1em icon, 0.5em gap, 44px touch-target link.
$sgs_bi_tier_specs = array(
	array( "{$root_sel} .sgs-business-info__icon svg", $attributes['iconSize'] ?? null, array( 'width', 'height' ) ),
	array( "{$root_sel} .sgs-business-info__link,{$root_sel} .sgs-business-phone,{$root_sel} .sgs-business-email", $attributes['iconGap'] ?? null, array( 'gap' ) ),
	array( "{$root_sel} .sgs-business-info__link", $attributes['linkMinHeight'] ?? null, array( 'min-height', '--sgs-bi-link-min-h' ) ),
	array( "{$root_sel} .sgs-open-status__pill", $attributes['openStatusPillGap'] ?? null, array( 'gap' ) ),
);
foreach ( $sgs_bi_tier_specs as $sgs_bi_spec ) {
	if ( ! is_array( $sgs_bi_spec[1] ) || array() === $sgs_bi_spec[1] ) {
		continue;
	}
	$sgs_bi_props = array();
	foreach ( $sgs_bi_spec[2] as $sgs_bi_prop ) {
		$sgs_bi_props[] = array(
			'value'        => $sgs_bi_spec[1],
			'css'          => $sgs_bi_prop,
			'unit_default' => 'px',
		);
	}
	$sgs_bi_tier_css = sgs_emit_responsive_css( $sgs_bi_spec[0], $sgs_bi_props );
	if ( '' !== $sgs_bi_tier_css ) {
		$scoped_css[] = $sgs_bi_tier_css;
	}
}

// --- Border (width, style, colour, hover, gradient ring, radius at three
// tiers) through the shared assembler. Base rule first so the tier radius wins. ---
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
// How the block's links are underlined (phone, email, a linked address).
// The doubled class (0,2,1) outranks style.css's `.sgs-business-info__link:hover`
// and the theme's link focus underline (0,2,0). The link is a 44px-tall flex box, so
// the phone, email and address line is drawn on the inline text span inside it: it sits
// under the text (like any other footer link) and follows every wrapped line.
// The attribution credit draws its own sweeping line; `none`, `always` or `hover` puts
// the chosen text underline on its link in that line's place (its words stay the link's
// own text, so there is no span). Unset or `sweep` keeps the credit's own line.
$sgs_bi_link_underline = in_array( $display_type, array( 'phone', 'email', 'address' ), true )
	? sgs_link_underline_css( $attributes, '', $root_sel . $root_sel, ' .sgs-business-info__text' )
	: '';
if ( 'attribution' === $display_type && in_array( $attributes['linkUnderline'] ?? '', array( 'none', 'always', 'hover' ), true ) ) {
	$sgs_bi_link_underline = sgs_link_underline_css( $attributes, '', $root_sel . $root_sel ) . "{$root_sel}{$root_sel} .sgs-business-info__link::after{content:none;}";
}
if ( '' !== $sgs_bi_link_underline ) {
	$scoped_css[] = $sgs_bi_link_underline;
}
// hoursRowJustify: flex-start keeps each row's hours beside its day.
if ( 'flex-start' === ( $attributes['hoursRowJustify'] ?? '' ) ) {
	$scoped_css[] = "{$root_sel} .sgs-business-hours__row{justify-content:flex-start;}";
}
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );
if ( $border['tablet'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

if ( '' !== $sgs_bi_stroke_grad['css'] ) {
	$scoped_css[] = "{$root_sel} .sgs-business-info__icon svg{" . $sgs_bi_stroke_grad['css'] . ';}';
}
// Icon hover — flat colour + gradient siblings, touch-safe via
// sgs_hover_state_rules() (helpers-hover-state.php), mirroring sgs/button's
// icon element exactly. The hover TRIGGER is the whole block wrapper
// ($root_sel) rather than .sgs-business-info__link alone, because the icon
// also renders on non-linked display types (address/hours) where there is no
// link element to hover.
if ( '' !== $icon_colour_hover ) {
	$scoped_css[] = sgs_hover_state_rules(
		$root_sel,
		'color:' . sgs_colour_value( $icon_colour_hover ),
		':focus-visible',
		' .sgs-business-info__icon'
	);
}
if ( '' !== $sgs_bi_stroke_grad_hover['css'] ) {
	$scoped_css[] = sgs_hover_state_rules(
		$root_sel,
		$sgs_bi_stroke_grad_hover['css'],
		':focus-visible',
		' .sgs-business-info__icon svg'
	);
}

// --- Colour bridge (icon/text/label) — a scoped custom-property declaration;
// style.css consumes it via var(--sgs-bi-*, currentColor). Each custom
// property is emitted ONLY when the
// attribute resolves to a non-empty value (an explicit override) — an unset
// attribute means "no override", so no declaration is written at all and
// style.css's currentColor fallback takes over, inheriting the surrounding
// container's own text colour (fixes icons/text going invisible on a dark
// mobile-drawer background while a light header stays dark, WCAG 1.4.3).
// Declaring `--x:;` (empty) would NOT achieve this — an explicitly-empty
// custom property counts as "set" for var() fallback purposes, so it must be
// omitted entirely rather than declared empty. ---
$sgs_bi_colour_decls    = array();
$sgs_bi_icon_colour_css = sgs_colour_value( $icon_colour );
if ( '' !== $sgs_bi_icon_colour_css ) {
	$sgs_bi_colour_decls[] = '--sgs-bi-icon-colour:' . $sgs_bi_icon_colour_css;
}
// textColour is NOT on the custom-property bridge — a custom property can
// never legally hold a CSS gradient string the way --sgs-bi-icon-colour above
// can for a flat value, so it emits direct scoped declarations, exactly
// mirroring sgs/counter's numberColour. The "unset means no override,
// inherit currentColor" contract holds: when none of the four text attrs are
// set, sgs_text_states_css() emits nothing and style.css's
// `var(--sgs-bi-text-colour, currentColor)` rule simply resolves its fallback
// (that custom property is never declared by any mechanism).
//
// sgs_text_states_css() is the shared 2-state (normal+hover) helper
// (helpers-colour-variants.php). It resolves both states, emits the
// touch-safe hover pair via sgs_hover_state_rules(), AND both mandatory
// gradient `@supports` fallback rules, at $root_sel.
$scoped_css[] = sgs_text_states_css(
	$root_sel,
	$attributes,
	array(
		'base'           => 'textColour',
		'hover'          => 'textColourHover',
		'gradient'       => 'textColourGradient',
		'hover_gradient' => 'textColourHoverGradient',
	)
);
// labelColour's only real paint target today is .sgs-business-hours__day
// (style.css `color: var(--sgs-bi-label-colour, currentColor)`) — the
// generic .sgs-business-info__label span carries no colour rule of its own,
// it inherits. The gradient sibling follows the SAME real selector.
$label_sel              = "{$root_sel} .sgs-business-hours__day";
$label_colour_effective = sgs_resolve_text_colour_or_gradient( $label_colour, $label_colour_gradient );
if ( '' !== $label_colour_effective ) {
	$label_colour_decl = sgs_text_colour_decl( $label_colour_effective );
	if ( '' !== $label_colour_decl ) {
		$scoped_css[] = "{$label_sel}{{$label_colour_decl};}";
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $label_sel, $label_colour_effective );
}

$label_colour_hover = $attributes['labelColourHover'] ?? '';
$label_colour_gradient_hover = $attributes['labelColourHoverGradient'] ?? '';
$label_colour_effective_hover = sgs_resolve_text_colour_or_gradient( $label_colour_hover, $label_colour_gradient_hover );
if ( '' !== $label_colour_effective_hover ) {
	$label_colour_effective_hover_decl = sgs_text_colour_decl( $label_colour_effective_hover );
	if ( '' !== $label_colour_effective_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( $label_sel, $label_colour_effective_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $label_sel . ':hover', $label_colour_effective_hover );
}

// Label typography — labelFontWeight only (the one label* typography key this
// block declares; the shared helper reads just the keys that exist). Same
// target as the label colour above; empty emits nothing, so the day label
// follows the block's own weight (style.css has `font-weight: inherit`).
$label_typography_css = sgs_typography_css_rule( $attributes, 'label', $label_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $label_typography_css ) {
	$scoped_css[] = $label_typography_css;
}

// Attribution hover-sweep — same omit-when-unset contract as the icon colour
// above. Unset falls back to style.css's `var(--sgs-bi-link-hover-bg, #d4a73c)` /
// `var(--sgs-bi-link-hover-text, #d4a73c)`, the SGS credit sweep colour. Two
// separate custom properties (see block.json's `link` element note) — one
// feeds the gradient colour-stop, one feeds the @supports fallback `color:`
// — so each can be resolved independently and only the gradient one can ever
// be offered a gradient value.
$sgs_bi_attribution_hover_bg_css = sgs_colour_value( $attribution_hover_colour );
if ( '' !== $sgs_bi_attribution_hover_bg_css ) {
	$sgs_bi_colour_decls[] = '--sgs-bi-link-hover-bg:' . $sgs_bi_attribution_hover_bg_css;
}
$sgs_bi_attribution_hover_text_css = sgs_colour_value( $attribution_hover_colour_fallback );
if ( '' !== $sgs_bi_attribution_hover_text_css ) {
	$sgs_bi_colour_decls[] = '--sgs-bi-link-hover-text:' . $sgs_bi_attribution_hover_text_css;
}
if ( $sgs_bi_colour_decls ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $sgs_bi_colour_decls ) . ';}';
}

// --- Per-tier label collapse (Spec 37 §3.8 responsive icon-only). Clip the label at
// any tier whose showLabel* is off; the icon remains, and the clipped label
// stays in the a11y tree so the link keeps its accessible name. Bounds mirror
// the device-visibility feature (mobile <=767, tablet 768–1023, desktop >=1024
// — the canonical SGS_Breakpoints values). ---
// Only collapse when an icon is actually shown — collapsing the label with no
// icon would leave the item empty.
if ( $show_icon && 'none' !== $label_collapse ) {
	$label_clip      = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
	$label_clip_rule = "{$root_sel} .sgs-business-info__label{" . $label_clip . '}';
	if ( 'all' === $label_collapse ) {
		$scoped_css[] = $label_clip_rule;
	} elseif ( 'tablet' === $label_collapse ) {
		$scoped_css[] = SGS_Breakpoints::media( 'tablet' ) . '{' . $label_clip_rule . '}';
	} elseif ( 'mobile' === $label_collapse ) {
		$scoped_css[] = SGS_Breakpoints::media( 'mobile' ) . '{' . $label_clip_rule . '}';
	}
}

// --- WP-native color/spacing supports (skip-serialised) — read the base
// style.spacing.* / style.color.* objects and emit scoped via the stable
// core style engine (exactly how sgs/heading + WP core `layout` support do
// it). ---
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

$style_color_text = isset( $attributes['style']['color']['text'] ) ? (string) $attributes['style']['color']['text'] : '';
$style_color_bg   = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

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

$color_args = array();
if ( '' !== $style_color_text ) {
	$color_args['text'] = $style_color_text;
}
if ( '' !== $style_color_bg ) {
	$color_args['background'] = $style_color_bg;
}
if ( ! empty( $color_args ) ) {
	$base_style_engine_args['color'] = $color_args;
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

// Typography — root prefix '', shared TypographyControls/sgs_typography_css_rule()
// mechanism, which offers fontSize/fontFamily/fontWeight/fontStyle/lineHeight.
// $root_sel is the whole-wrapper selector.
$typography_css = sgs_typography_css_rule( $attributes, '', $root_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $typography_css ) {
	$scoped_css[] = $typography_css;
}

// Open-status pill text and the line under it: each its own typography group (the draft sets the pill's size and weight apart from
// the card's). Unset emits nothing, so both inherit the block's own typography above. The selectors sit inside the call so the
// hardcoded-defaults gate reads them.
if ( 'open-status' === $display_type ) {
	$typography_css = sgs_typography_css_rule( $attributes, 'openStatusPill', $root_sel . ' .sgs-open-status__pill', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $typography_css ) {
		$scoped_css[] = $typography_css;
	}
	$typography_css = sgs_typography_css_rule( $attributes, 'openStatusNext', $root_sel . ' .sgs-open-status__line', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $typography_css ) {
		$scoped_css[] = $typography_css;
	}
}

// The map's address bar: the address and the Directions link are each their own typography group.
if ( 'map' === $display_type ) {
	$typography_css = sgs_typography_css_rule( $attributes, 'mapAddress', $root_sel . ' .sgs-business-map__address', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $typography_css ) {
		$scoped_css[] = $typography_css;
	}
	// The address's own colour; while empty it takes the block's text colour.
	$scoped_css[] = sgs_text_states_css(
		$root_sel . ' .sgs-business-map__address',
		$attributes,
		array(
			'base'  => 'mapAddressColour',
			'hover' => 'mapAddressColourHover',
		)
	);

	$typography_css = sgs_typography_css_rule( $attributes, 'mapDirections', $root_sel . ' .sgs-business-map__directions', '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $typography_css ) {
		$scoped_css[] = $typography_css;
	}
}

// --- Responsive padding/margin tiers — box objects, hand-built shorthand,
// scoped @media on the same wrapper selector (contract §B2: tablet
// max-width:1023.98px, mobile max-width:767.98px). ---
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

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
if ( $mobile_box_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mobile_box_decls ) );
}

// --- Root classes: existing wrap + variant modifier + the scoped uid class,
// plus the WP `has-*-color` preset classes (skip-serialised, so re-added
// manually — mirrors sgs/heading step 6). ---
$root_classes = array(
	'sgs-business-info-wrap',
	'sgs-business-info-wrap--' . esc_attr( $display_type ),
	$uid,
);

if ( 'open-status' === $display_type && ! empty( $attributes['openStatusDotPulse'] ) ) {
	$root_classes[] = 'always' === ( $attributes['openStatusDotPulseWhen'] ?? 'open' ) ? 'sgs-business-info-wrap--pulse-always' : 'sgs-business-info-wrap--pulse';
}

if ( '' !== $preset_text_slug ) {
	$root_classes[] = 'has-text-color';
	$root_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$root_classes[] = 'has-background';
	$root_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

// No 'style' key is passed — the wrapper carries ZERO inline property
// declarations (contract §A); everything is in the scoped <style> above.
$wrapper_attributes = get_block_wrapper_attributes(
	array(
		'class' => implode( ' ', $root_classes ),
	)
);

$scoped_style_html = '';
if ( $scoped_css ) {
	// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while
	// leaving CSS combinators intact (contract §D — matches sgs/heading +
	// SGS_Container_Wrapper). Every value reaching $scoped_css is
	// pre-sanitised (sgs_css_length_value() / sgs_colour_value / wp_style_engine_get_styles),
	// so no un-sanitised value survives here.
	$scoped_style_html = '<style>' . wp_strip_all_tags( implode( '', $scoped_css ) ) . '</style>';
}

// $wrapper_attributes is pre-escaped by get_block_wrapper_attributes() (core).
// $html is composed entirely from internally-escaped pieces (esc_html/esc_url/esc_attr).
// $scoped_style_html is pre-sanitised + wp_strip_all_tags-guarded above.
printf( '%s<div %s>%s</div>', $scoped_style_html, $wrapper_attributes, $html ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
