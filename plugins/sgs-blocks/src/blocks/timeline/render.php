<?php
/**
 * Server-side render for sgs/timeline.
 *
 * Renders a date-based timeline as a semantic <ol>/<li>/<time> structure.
 * Vertical and horizontal orientations supported. The entry reveal is the
 * sgsMotion entrance on the timeline (Spec 38A), not a block attribute.
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check. Block-private LEAF pattern (mirrors sgs/label/sgs/quote).
 * The `--sgs-connector-colour` / `--sgs-date-colour`
 * custom-property VALUES route to the scoped `.{uid}` rule like everything
 * else — inline `--var` is FORBIDDEN by the FR-32-4 amendment (2026-07-18).
 *
 * BOX-GROUP (contract §B): `padding`/`margin` are WP-native
 * style.spacing.* objects (base) + SGS object tiers (paddingTablet/Mobile,
 * marginTablet/Mobile). `borderRadius` is WP-native style.border.radius
 * (base, string or 4-corner object) + SGS object tiers (borderRadiusTablet/
 * Mobile). `borderWidth` (custom, no WP per-side width support) is an SGS
 * object attr, base only (matches sgs/quote — no pre-existing tiers).
 * `borderColour`/`borderStyle` are kept-scalar custom attrs (Spec 32 §6.1(c)).
 *
 * Typography is routed to `.sgs-timeline__title` (per the declared
 * `selectors.typography` in block.json) rather than the root — the title is
 * the element the typography controls are meant to style.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — dynamic block).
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
require_once dirname( __DIR__, 3 ) . '/includes/helpers-connector-line.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-gallery-grid-css.php';
require_once __DIR__ . '/entry-media.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-timeline-switch.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';

// ---------------------------------------------------------------------------
// 1. Security sanitiser (contract §D) — a CSS-length sanitiser for box/side
// values. (No free-text keyword attr on this block — border-style is
// validated via an `in_array()` allowlist below, so no keyword sanitiser is
// needed.)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 2. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$entries = isset( $attributes['entries'] ) && is_array( $attributes['entries'] ) ? $attributes['entries'] : array();
// Entry-title heading level — an out-of-enum stored value is otherwise
// silently coerced to the block.json default (blockjson-enum-coerces-
// invalid-to-default), so it is validated here too (mirrors sgs/icon-list).
$allowed_heading_levels = array( 'h2', 'h3', 'h4', 'h5', 'h6', 'p' );
$heading_level          = in_array( $attributes['headingLevel'] ?? '', $allowed_heading_levels, true )
	? $attributes['headingLevel']
	: 'h3';
$orientation            = $attributes['orientation'] ?? 'vertical';
// contentLayout / datePosition replace the old alignment / showDateColumn split
// (Task 3a). 'same-side' (Task 3b) is a distinct two-sided layout — every row
// uses the SAME date/content assignment instead of flipping per row, unlike
// 'alternating'. 'single-column' keeps the old 'left' shape (the mapping's 8px
// rail-offset difference against the old 'centre' is a known, accepted loss —
// Task 3a brief, "near-identical").
$content_layout = $attributes['contentLayout'] ?? 'alternating';
$content_layout = in_array( $content_layout, array( 'alternating', 'same-side', 'single-column' ), true )
	? $content_layout
	: 'alternating';
// contentSide — Task 3b. Meaningless outside 'same-side' (alternating flips by
// definition; single-column is one-sided), so it is read here but only turned
// into a class when contentLayout is 'same-side'. 'end' (content right, date
// left) is the default AND the layout's base rule in style.scss — it mirrors
// 'alternating's odd-row placement, so it needs no modifier class of its own;
// only 'start' (the mirrored, even-row placement) gets one.
$content_side = $attributes['contentSide'] ?? 'end';
$content_side = in_array( $content_side, array( 'start', 'end' ), true ) ? $content_side : 'end';
// Mobile layout — an axis of its own, independent of orientation/alignment
// (Task 2). 'stacked' is today's collapse, unchanged. 'carousel' is a native
// horizontal scroll-snap row, ≤767px ONLY — see style.scss's mobile-carousel
// section, gated on both the breakpoint and this class, so a 'stacked'
// timeline never carries a rule from it.
$mobile_layout    = $attributes['mobileLayout'] ?? 'stacked';
$mobile_layout    = in_array( $mobile_layout, array( 'stacked', 'carousel' ), true ) ? $mobile_layout : 'stacked';
$connector_line_style = sgs_connector_line_style( $attributes['connectorLineStyle'] ?? '' );
$connector_colour = $attributes['connectorColour'] ?? 'border';
// connectorColourGradient (2026-09-06, colour-conformance closeout) — the
// `--sgs-connector-colour-gradient` sibling, same sgs_custom_property_gradient_decls()
// shape already proven on brand-strip/post-grid/social-icons/form/gallery/
// before-after/option-picker/tabs.
$connector_colour_gradient = $attributes['connectorColourGradient'] ?? '';
// connectorColourHover/HoverGradient (2026-09-06, colour-conformance FILL
// closeout) — the `--sgs-connector-colour-hover`/`-hover-gradient` siblings,
// same sgs_custom_property_gradient_decls() 5-arg form proven on
// before-after's handleColour.
$connector_colour_hover          = $attributes['connectorColourHover'] ?? '';
$connector_colour_hover_gradient = $attributes['connectorColourHoverGradient'] ?? '';
$date_colour                     = $attributes['dateColour'] ?? '';
// dateColourGradient/Hover(Gradient) (2026-09-07, colour-conformance TEXT closeout)
// — same sgs_custom_property_gradient_decls() 5-arg form proven on textColour below.
$date_colour_gradient       = $attributes['dateColourGradient'] ?? '';
$date_colour_hover          = $attributes['dateColourHover'] ?? '';
$date_colour_hover_gradient = $attributes['dateColourHoverGradient'] ?? '';
$progress_fill              = ! empty( $attributes['connectorProgressFill'] );
$fill_colour                = $attributes['connectorFillColour'] ?? 'accent';

// Step 4b — curated scroll-effect mode. Reuses the EXISTING GSAP fx slugs
// (`scrub` / `pin-scrub` / `horizontal-panel`) rather than registering a new
// one — this is a single-surface picker for those same modules, not a new
// effect. Sanitised to the declared enum, same idiom as $content_layout.
$scroll_effect = $attributes['scrollEffect'] ?? 'basic';
$scroll_effect = in_array( $scroll_effect, array( 'basic', 'scrub', 'pinned-journey', 'pinned-horizontal' ), true )
	? $scroll_effect
	: 'basic';
// 'pinned-journey' only makes sense on the vertical connector journey;
// 'pinned-horizontal' only makes sense when there is a horizontal track to
// slide. Fall back to 'basic' rather than emit an fx attribute the current
// orientation can't support — degrade to more content, not a broken pin.
if ( 'pinned-journey' === $scroll_effect && 'vertical' !== $orientation ) {
	$scroll_effect = 'basic';
}
if ( 'pinned-horizontal' === $scroll_effect && 'horizontal' !== $orientation ) {
	$scroll_effect = 'basic';
}

// Milestone media width (the Width setting of the entry media, block-wide, not per entry): the desktop width sets the
// media column's size; a narrower device's own width follows below. An unset width is the 180px thumbnail.
$media_width_tiers = sgs_timeline_device_tiers( $attributes['entryWidth'] ?? null );
$media_width       = sgs_timeline_media_width( $media_width_tiers['desktop'] ?? null );
$media_width       = '' !== $media_width ? $media_width : '180px';

// Task 3 (2026-08-30) — milestoneSize. Sanitised against the declared enum,
// same idiom as $content_layout above: an out-of-enum stored value is
// otherwise silently coerced to the default anyway, but stating it here keeps
// the class name it emits safe.
$milestone_size = $attributes['milestoneSize'] ?? 'compact';
$milestone_size = in_array( $milestone_size, array( 'compact', 'full-height' ), true )
	? $milestone_size
	: 'compact';

// milestoneMinHeight / entryGap — CSS-length attrs, routed as custom-property
// VALUES only (no property declaration), matching $media_width above.
$milestone_min_height = sgs_css_length_value( $attributes['milestoneMinHeight'] ?? '80vh' );
$entry_gap            = sgs_css_length_value( $attributes['entryGap'] ?? '' );

// Alternating A/B row bands.
$row_stripes = ! empty( $attributes['rowStripes'] );
$stripe_a    = $attributes['rowStripeColourA'] ?? '';
$stripe_b    = $attributes['rowStripeColourB'] ?? 'surface-alt';
// rowStripeColourA/BGradient (2026-09-06, colour-conformance closeout) — no
// attrMap entry (see block.json's rowStripeColourAGradient description: A/B
// both target the entry element's background-color via mutually exclusive
// :nth-child(odd)/:nth-child(even) selectors, not the declared states
// vocabulary), but the gradient siblings are still real custom-property values
// resolved the same way as every other sgs_custom_property_gradient_decls()
// adopter.
$stripe_a_gradient = $attributes['rowStripeColourAGradient'] ?? '';
$stripe_b_gradient = $attributes['rowStripeColourBGradient'] ?? '';
// rowStripeColourA/BHover(Gradient) (2026-09-06, colour-conformance FILL
// closeout) — same no-attrMap reasoning as the gradient siblings above; each
// row's own :hover/:focus-within rule falls back to its resting stripe
// colour, then transparent, when unset.
$stripe_a_hover          = $attributes['rowStripeColourAHover'] ?? '';
$stripe_a_hover_gradient = $attributes['rowStripeColourAHoverGradient'] ?? '';
$stripe_b_hover          = $attributes['rowStripeColourBHover'] ?? '';
$stripe_b_hover_gradient = $attributes['rowStripeColourBHoverGradient'] ?? '';

// Sanitise orientation to avoid arbitrary CSS class injection. $content_layout
// and $content_side were already validated above, so they need no separate
// sanitisation pass here.
$orientation     = in_array( $orientation, array( 'vertical', 'horizontal' ), true ) ? $orientation : 'vertical';

// Date gutter — the date in its OWN column, opposite the content, on every row.
//
// ⛔ THIS IS AN AXIS OF ITS OWN, not a layout value, and that distinction is
// the whole point. Researched 2026-08-29 against MUI (`TimelineOppositeContent`),
// Ant Design (`label`), PrimeReact (`opposite`) and Vuetify (`opposite` slot):
// 4 of 4 model "which side the content sits on" and "does the date get a gutter"
// as SEPARATE controls, and none of them forces a gutter when you pick `left`.
// This block used to weld the two together, which is why `left` read as
// "alternating without the flip" instead of as a layout of its own.
//
// `alternating`/`same-side` are inherently two-sided — there is nothing to
// alternate without a second column — so the toggle is ignored there rather
// than fighting it.
// ⛔ NAMED `showDateColumn`/`datePosition`, NOT `dateGutter`, and the name is
// load-bearing. The manifest's `date` element declares `prefix: "date"`, so
// ANY attribute spelled `date{Something}` is auto-resolved as a CSS property
// OF that element. `dateGutter` therefore got scanned as if it were a style
// value for the date text and came back ORPHAN:UNCLASSIFIED, failing
// check-element-manifest-conformance (gated at zero, no baseline permitted).
// It is a LAYOUT switch, not a CSS value — exactly the "prefix-string
// accident" that file's own baseline notes describe for sgs/before-after's
// dividerColour. Renaming is the principled fix; do not rename it back.
//
// ⛔ Task 3a mapping — `showDateColumn` was only ever effective when
// `alignment === 'left'` (render.php pre-Task-3a). `datePosition:own-column`
// carries the SAME condition forward against its replacement,
// `contentLayout === 'single-column'`, so a stored `own-column` on an
// `alternating`/`same-side` timeline stays inert exactly as the old boolean
// did on `alternating`/`centre` — never a blind 1:1 map (Task 3a brief).
$date_position = $attributes['datePosition'] ?? 'inline';
$date_position = in_array( $date_position, array( 'own-column', 'inline' ), true ) ? $date_position : 'inline';
$date_gutter   = 'own-column' === $date_position && 'single-column' === $content_layout;


// Wrapper text/background colour — block-private attrs (WP-native
// `supports.color` is disabled; the native `style.color.*` path is never
// populated, matching connectorColour/dateColour on this same block).
// textColour/Gradient/Hover(Gradient) (2026-09-07, colour-conformance TEXT closeout)
// — background moves to ::after layer via sgs_block_background_layer_css() below
// to free the root for background-clip:text on text colour gradients.
$style_color_text           = isset( $attributes['textColour'] ) && '' !== $attributes['textColour'] ? sgs_colour_value( $attributes['textColour'] ) : '';
$text_colour_gradient       = $attributes['textColourGradient'] ?? '';
$text_colour_hover          = $attributes['textColourHover'] ?? '';
$text_colour_hover_gradient = $attributes['textColourHoverGradient'] ?? '';
$style_color_bg             = isset( $attributes['backgroundColour'] ) && '' !== $attributes['backgroundColour'] ? sgs_colour_value( $attributes['backgroundColour'] ) : '';
$preset_text_slug           = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug             = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

// WP `shadow` support value (skip-serialised).
$style_shadow = isset( $attributes['style']['shadow'] ) ? (string) $attributes['style']['shadow'] : '';

// Entry-title typography (fontSize/lineHeight/fontWeight/fontStyle) is no
// longer a WP-native `style.typography` skip-serialised object — migrated to
// the shared `sgs_typography_css_rule()` helper (full-replacement
// track), called against $title_sel below alongside the other scoped-CSS
// assembly. letterSpacing/textTransform/textAlign had no shared-component
// equivalent and are dropped as honest gaps (mirrors sgs/accordion).

// Base padding/margin — WP-native style.spacing.* objects (skip-serialised).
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
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// ---------------------------------------------------------------------------
// 3. Scoped CSS assembly. uid is a CLASS (this block has anchor support for
// the ToC, so the `id` attribute stays free for the anchor).
// ---------------------------------------------------------------------------

// The equal-columns, year ring, date hover trigger, card row gap and card alignment settings stay out of the scope hash while unset (empty, false, or the default solid
// style or 'block' trigger), so a timeline that sets none keeps the class suffix it had before they existed.
$hash_attrs = $attributes;
foreach ( array_keys( $hash_attrs ) as $hash_key ) {
	if ( ( in_array( $hash_key, array( 'cardsShareRow', 'cardRowGap', 'cardAlign' ), true ) || 0 === strpos( (string) $hash_key, 'dateRing' ) ) && ( empty( $hash_attrs[ $hash_key ] ) || 'solid' === $hash_attrs[ $hash_key ] ) ) {
		unset( $hash_attrs[ $hash_key ] );
	} elseif ( 'dateHoverTrigger' === $hash_key && 'block' === $hash_attrs[ $hash_key ] ) {
		unset( $hash_attrs[ $hash_key ] );
	}
}
$uid             = 'sgs-tl-' . substr( md5( wp_json_encode( $hash_attrs ) ), 0, 8 );
$root_sel        = '.' . $uid . '.sgs-timeline';
$title_sel       = $root_sel . ' .sgs-timeline__title';

// The switch width (`collapsePoint`): unset keeps the stylesheet's 768 and its own rules. Another width takes the root out of
// those rules (`.sgs-timeline--switch`) and prints the same rules at that width first in this instance's scoped CSS
// (includes/helpers-timeline-switch.php), so the later scoped rules still win ties as they do against the stylesheet. With no
// built template the timeline keeps the stylesheet's rules, and every reader of the width below sees 0.
$sgs_tl_switch     = sgs_timeline_switch_width( $attributes );
$sgs_tl_switch_css = $sgs_tl_switch ? sgs_timeline_switch_css( $uid, $sgs_tl_switch ) : '';
$sgs_tl_switch     = '' === $sgs_tl_switch_css ? 0 : $sgs_tl_switch;
$description_sel = $root_sel . ' .sgs-timeline__description';

// Border (width, style, colour, gradient ring, radius at three tiers) through
// the shared assembler.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour'     => array(
			'base'           => 'borderColour',
			'gradient'       => 'borderColourGradient',
			'hover'          => 'borderColourHover',
			'hover_gradient' => 'borderColourHoverGradient',
		),
		'ring_width' => '2px',
	)
);

$scoped_css = '' === $sgs_tl_switch_css ? array() : array( $sgs_tl_switch_css );

// A horizontal row clips what its entries grow into: its `overflow-x:auto` makes the vertical overflow clip too, so a date ring that
// scales up on hover (sgsMotion `date` hover scale above 1, at any device tier) is cut at the row's edge. The row then carries the
// shadow-bleed band the swipe rows use (padding cancelled by an equal negative margin, sized per instance by
// includes/helpers-shadow-bleed.php, the click hand-off of assets/js/bleed-band-taps.js): the grown ring has room and layout does not move.
// The first and last ring grow sideways into the row's own edge too, so the row also pads its inline sides by the ring's growth
// (half the ring's size times the scale above 1, plus 2px), cancelled by an equal negative margin; the snap points keep their
// place through scroll-padding-inline.
if ( ! class_exists( '\\SGS\\Blocks\\Motion\\Sgs_Motion_Field_Types', false ) ) {
	require_once dirname( __DIR__, 3 ) . '/includes/motion/class-sgs-motion-field-types.php';
}
$sgs_tl_ring_hover = \SGS\Blocks\Motion\Sgs_Motion_Field_Types::largest_hover_scale( $attributes, 'date' );
if ( 'horizontal' === $orientation && $sgs_tl_ring_hover > 1.0 ) {
	$sgs_tl_ring_room = 'calc(var(--sgs-date-ring-size,3rem) * ' . rtrim( rtrim( number_format( ( $sgs_tl_ring_hover - 1.0 ) / 2, 4, '.', '' ), '0' ), '.' ) . ' + 2px)';
	$scoped_css[]     = $root_sel . ' .sgs-timeline__list{' . sgs_gallery_scroll_bleed_declarations( true )
		. 'padding-inline:' . $sgs_tl_ring_room . ';margin-inline:calc(-1 * ' . $sgs_tl_ring_room . ');scroll-padding-inline:' . $sgs_tl_ring_room . ';}';
	// The block holds its own edges, so the list's negative margin cannot pass through them and move it.
	$scoped_css[] = ':where(' . $root_sel . '){display:flow-root;}';
}

// Connector line style (connectorLineStyle) through the shared emitter: a dashed or dotted rail is a zero-width (vertical)
// or zero-height (horizontal) line whose border carries the style, in the connector colour and width custom properties.
// Solid keeps style.scss's background paint. The selector carries the style class so it out-ranks the hover paint.
if ( 'solid' !== $connector_line_style ) {
	$rail_axis = 'vertical' === $orientation ? 'vertical' : 'horizontal';
	$rail_sel  = $root_sel . '.sgs-timeline--line-' . $connector_line_style . '::before';
	$scoped_css[] = $rail_sel . '{' . implode( ';', sgs_connector_line_decls( $connector_line_style, $rail_axis, 'var(--sgs-connector-colour)', '', 'var(--sgs-connector-width)' ) ) . ';}';
	$scoped_css[] = sgs_hover_state_rules( $root_sel . '.sgs-timeline--line-' . $connector_line_style, 'border-color:var(--sgs-connector-colour-hover,var(--sgs-connector-colour));', ':focus-visible', '::before' );
}

// --- Background layer (Task 1, 2026-09-07) — ::after layer frees the root for
// background-clip:text on text colour gradients. sgs_block_background_layer_css()
// emits the full CSS rule if backgroundColour is set; Spec 32 contract. ---
$bg_paint_decl = '';
if ( '' !== $style_color_bg ) {
	$bg_paint_decl = 'background-color:' . $style_color_bg;
}
if ( '' !== $bg_paint_decl ) {
	$scoped_css[] = sgs_block_background_layer_css( $root_sel, $bg_paint_decl );
}

// --- Text colour trio (Task 1, 2026-09-07) — base + gradient + hover, routed
// via custom properties. Gradient sibling wins over flat; hover chain falls back
// to resting → CSS default, matching before-after/post-grid precedent. ---
// The generic text colour is the default for the entry title, date and description;
// each one's own colour (flat or gradient, resting or hover) replaces it. The three
// paint their own `color` in style.scss, so each gets its own scoped rule, and a
// gradient is localised to the element so every one paints its full gradient. Hover
// is independent of the resting colour, keyed on the root being hovered or focused.
// `dateHoverTrigger` 'date' keys the date's hover (its colour here, the year ring's ground in date-ring.php) on the date being hovered;
// 'block' (default, and any other value) keeps the whole timeline as the trigger. The title and description always follow the block.
$date_hover_own         = 'date' === ( $attributes['dateHoverTrigger'] ?? 'block' );
$text_colour_flat       = sgs_resolve_text_colour_or_gradient( $style_color_text, sgs_css_gradient_value( $text_colour_gradient ) );
$text_colour_hover_flat = sgs_resolve_text_colour_or_gradient( $text_colour_hover, sgs_css_gradient_value( $text_colour_hover_gradient ) );
$scoped_css             = array_merge( $scoped_css, sgs_text_colour_child_rules( $root_sel, array( '' ), $text_colour_flat, $text_colour_hover_flat ) );
$text_targets           = array(
	array(
		' .sgs-timeline__title',
		(string) sgs_resolve_tier( $attributes['titleTextAlign'] ?? null, 'desktop', '' )['value'],
		sgs_resolve_text_colour_or_gradient( (string) ( $attributes['titleColour'] ?? '' ), sgs_css_gradient_value( (string) ( $attributes['titleColourGradient'] ?? '' ) ) ),
		sgs_resolve_text_colour_or_gradient( (string) ( $attributes['titleColourHover'] ?? '' ), sgs_css_gradient_value( (string) ( $attributes['titleColourHoverGradient'] ?? '' ) ) ),
	),
	array(
		' .sgs-timeline__date',
		'',
		sgs_resolve_text_colour_or_gradient( $date_colour, sgs_css_gradient_value( $date_colour_gradient ) ),
		sgs_resolve_text_colour_or_gradient( $date_colour_hover, sgs_css_gradient_value( $date_colour_hover_gradient ) ),
	),
	array(
		' .sgs-timeline__description',
		'',
		sgs_resolve_text_colour_or_gradient( (string) ( $attributes['descriptionTextColour'] ?? '' ), sgs_css_gradient_value( (string) ( $attributes['descriptionTextColourGradient'] ?? '' ) ) ),
		sgs_resolve_text_colour_or_gradient( (string) ( $attributes['descriptionTextColourHover'] ?? '' ), sgs_css_gradient_value( (string) ( $attributes['descriptionTextColourHoverGradient'] ?? '' ) ) ),
	),
);
foreach ( $text_targets as list( $text_suffix, $text_align, $own_normal, $own_hover ) ) {
	$scoped_css = array_merge(
		$scoped_css,
		sgs_text_colour_child_rules(
			$root_sel,
			array( $text_suffix ),
			'' !== $own_normal ? $own_normal : $text_colour_flat,
			'' !== $own_hover ? $own_hover : $text_colour_hover_flat,
			true,
			$text_align,
			$date_hover_own && ' .sgs-timeline__date' === $text_suffix
		)
	);
}

// Date and description typography (size, line height, spacing, family, weight, style, letter case, text stroke) through
// the shared typography emitter; style.scss draws the date in uppercase and a set letter case replaces it.
$scoped_css[] = sgs_typography_css_rule( $attributes, 'date', $root_sel . ' .sgs-timeline__date', '', false, false, sgs_object_attr_keys( $block ) );
$scoped_css[] = sgs_typography_css_rule( $attributes, 'descriptionText', $description_sel, '', false, false, sgs_object_attr_keys( $block ) );

// Two-state link colour (Task 3, 2026-09-07) — the per-entry description
// field permits `core/link`, so a linked selection needs its own colour.
// Applies block-wide to every entry's description, matching how the
// block-wide title/date colours above already work.
$description_link_css = sgs_link_colour_css( $attributes, 'description', $description_sel );
if ( '' !== $description_link_css ) {
	$scoped_css[] = $description_link_css;
}
// How a link in an entry's description is underlined.
$description_link_underline_css = sgs_link_underline_css( $attributes, 'description', $description_sel );
if ( '' !== $description_link_underline_css ) {
	$scoped_css[] = $description_link_underline_css;
}

// --- Root border declarations + gradient ring. ---
$root_decls = $border['base'];
if ( $root_decls ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $root_decls ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// --- Base spacing (padding/margin), border-radius, WP colour + shadow
// supports — skip-serialised, emitted scoped via the stable core style
// engine (exactly how WP core outputs `layout` support). ---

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
// textColourGradient/Hover(Gradient) (2026-09-07): background moved to ::after
// layer via sgs_block_background_layer_css() below, so it does not compete with
// background-clip:text on text colour gradients. Remove from style engine.
if ( ! empty( $color_args ) ) {
	$base_style_engine_args['color'] = $color_args;
}

if ( '' !== $style_shadow ) {
	$base_style_engine_args['shadow'] = $style_shadow;
}

if ( ! empty( $base_style_engine_args ) ) {
	$base_scoped_styles = wp_style_engine_get_styles(
		$base_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $base_scoped_styles['css'] ) ) {
		$base_native_css_out = $base_scoped_styles['css'];
		// D5: the native supports.shadow value renders as box-shadow, which forced
		// colours (Windows High Contrast) removes entirely. Append the shared
		// CanvasText outline fallback to this SAME scoped rule, mirroring how
		// sgs_shadow_box_decls() joins it for the framework's own composed shadows.
		if ( '' !== $style_shadow && 'none' !== $style_shadow && str_ends_with( $base_native_css_out, '}' ) ) {
			$base_native_css_out = substr( $base_native_css_out, 0, -1 ) . sgs_shadow_forced_colours_decl() . '}';
		}
		$scoped_css[] = $base_native_css_out;
	}
	// AUTOMATIC LIFT (design H4) — supports.shadow has no hover attribute of its own, so this
	// is the automatic lift ONLY (no explicit-hover branch to prefer, unlike sgs_shadow_decls()).
	if ( '' !== $style_shadow && 'none' !== $style_shadow ) {
		$scoped_css[] = sgs_shadow_hover_rules(
			$root_sel,
			sgs_shadow_style_engine_shape( $style_shadow ),
			'',
			$attributes,
			( $block instanceof \WP_Block ) ? (string) $block->name : ''
		);
	}
}

// --- Typography — shared helper, routed to `.sgs-timeline__title` (matches
// the pre-migration `selectors.typography` in block.json), not the root.
// full-replacement track: fontSize/lineHeight/fontWeight/fontStyle
// only — letterSpacing/textTransform/textAlign have no shared-component
// equivalent and are dropped as honest gaps (mirrors sgs/accordion). ---
$scoped_css[] = sgs_typography_css_rule( $attributes, 'title', $title_sel, '', false, false, sgs_object_attr_keys( $block ) );

// --- Responsive padding/margin/border-radius tiers — box objects, longhands for
// the set sides and corners only, scoped @media on the root selector (contract §B2: tablet
// max-width:1023.98px, mobile max-width:767.98px). ---
$padding_tab_val = sgs_box_object_longhands( $padding_tablet_obj, 'padding' );
$padding_mob_val = sgs_box_object_longhands( $padding_mobile_obj, 'padding' );
$margin_tab_val  = sgs_box_object_longhands( $margin_tablet_obj, 'margin' );
$margin_mob_val  = sgs_box_object_longhands( $margin_mobile_obj, 'margin' );

$tablet_decls = array();
if ( null !== $padding_tab_val ) {
	$tablet_decls[] = "{$padding_tab_val}";
}
if ( null !== $margin_tab_val ) {
	$tablet_decls[] = "{$margin_tab_val}";
}
$tablet_decls = array_merge( $tablet_decls, $border['tablet'] );
if ( $tablet_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $tablet_decls ) );
}

$mobile_decls = array();
if ( null !== $padding_mob_val ) {
	$mobile_decls[] = "{$padding_mob_val}";
}
if ( null !== $margin_mob_val ) {
	$mobile_decls[] = "{$margin_mob_val}";
}
$mobile_decls = array_merge( $mobile_decls, $border['mobile'] );
if ( $mobile_decls ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $mobile_decls ) );
}

// ---------------------------------------------------------------------------
// 4. Build the root element's classes + attributes.
//
// uid is a CLASS (contract §B3 note — anchor support keeps the `id` free for
// the ToC target). is-style-*/align* classes are merged in automatically by
// get_block_wrapper_attributes() via the block's className attribute. The
// `style` attr carries ONLY the pre-existing custom-property VALUES
// (--sgs-connector-colour / --sgs-date-colour) — no
// property declaration (contract §A); every declaration lives in the scoped
// <style> above.
// ---------------------------------------------------------------------------

// Build wrapper class list.
$wrapper_classes   = array( 'sgs-timeline', $uid );
$wrapper_classes[] = 'sgs-timeline--' . $orientation;
if ( 'vertical' === $orientation ) {
	// Emits 'content-alternating', 'content-same-side' or 'content-single-column'
	// straight from the validated $content_layout — the class name IS the
	// attribute value. 'same-side' (Task 3b) has its own CSS shape; it no
	// longer folds into 'content-alternating'.
	$wrapper_classes[] = 'sgs-timeline--content-' . $content_layout;
	// contentSide only means anything on the two-sided-but-not-flipping
	// layout. 'end' (content right, date left) is the base same-side rule in
	// style.scss and needs no class; only 'start' gets one.
	if ( 'same-side' === $content_layout && 'start' === $content_side ) {
		$wrapper_classes[] = 'sgs-timeline--side-start';
	}
} elseif ( 'same-side' === $content_layout ) {
	// A horizontal timeline reads the same two settings: 'same-side' turns each entry into a two-column card (text on
	// one side, the image on the other) from 768px up; contentSide 'start' puts the text on the start side. The other
	// two layouts mean nothing for a row of cards and print no class.
	$wrapper_classes[] = 'sgs-timeline--content-same-side';
	if ( 'start' === $content_side ) {
		$wrapper_classes[] = 'sgs-timeline--side-start';
	}
}
$wrapper_classes[] = 'sgs-timeline--line-' . $connector_line_style;
if ( $progress_fill ) {
	// FR-38-35 — suppression of the always-drawn ::before is keyed on THIS
	// class, never on @supports: an @supports-keyed hide would leave a doubled
	// line for every visitor on the JS driver, which today is all of Firefox.
	$wrapper_classes[] = 'sgs-timeline--connector-progress';
}

// Milestone media always sits under the date. A/B row bands are keyed on a
// wrapper class so that a timeline without them is byte-identical to before:
// every new rule in style.scss sits behind one of these classes or behind
// `.sgs-timeline__entry--has-media`.
$wrapper_classes[] = 'sgs-timeline--media-under';
if ( $row_stripes ) {
	$wrapper_classes[] = 'sgs-timeline--row-stripes';
}
if ( $date_gutter ) {
	$wrapper_classes[] = 'sgs-timeline--date-gutter';
}
// Task 2 — 'carousel' is a native scroll-snap card row at ≤767px ONLY; every
// rule it needs in style.scss is scoped behind BOTH this class AND
// `@media (max-width:767.98px)`, so it is inert above that width and a 'stacked'
// timeline (the default) never carries a rule from it at all.
if ( 'carousel' === $mobile_layout ) {
	$wrapper_classes[] = 'sgs-timeline--mobile-carousel';
}
if ( $sgs_tl_switch ) {
	$wrapper_classes[] = 'sgs-timeline--switch';
}
// Task 3 (2026-08-30) — 'full-height' milestones. Every rule this class
// unlocks in style.scss is scoped behind `@media (min-width: 768px)` as well,
// so phones always render the compact size regardless of this class.
if ( 'full-height' === $milestone_size ) {
	$wrapper_classes[] = 'sgs-timeline--milestone-full-height';
}

if ( '' !== $preset_text_slug ) {
	$wrapper_classes[] = 'has-text-color';
	$wrapper_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$wrapper_classes[] = 'has-background';
	$wrapper_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

// Wrapper CSS custom properties (VALUES only — contract §A allows `--var:value`).
$wrapper_style_parts = array();
// connectorColour/connectorColourGradient (2026-09-06, colour-conformance
// closeout) — same sgs_custom_property_gradient_decls() shape already proven
// on brand-strip/post-grid/social-icons/form/gallery/before-after/
// option-picker/tabs; style.scss carries the matching
// background-image:var(--sgs-connector-colour-gradient,none) line next to
// each existing background-color:var(--sgs-connector-colour) rule.
// connectorColourHover/HoverGradient (colour-conformance FILL closeout) are
// the 4th/5th args — style.scss's matching :hover/:focus-visible pair reads
// the resulting --sgs-connector-colour-hover(-gradient) vars.
$wrapper_style_parts = array_merge(
	$wrapper_style_parts,
	sgs_custom_property_gradient_decls( 'sgs-connector-colour', $connector_colour, $connector_colour_gradient, $connector_colour_hover, $connector_colour_hover_gradient )
);
// Flat base colour only — dateColour paints TEXT (color:), not a background/
// border custom property, so its gradient CANNOT go through
// sgs_custom_property_gradient_decls() the way connectorColour above does:
// that helper emits a raw --var-gradient custom property fed straight into
// `background-image:var(...)`, with no background-clip:text/color:transparent
// switch — a gradient painted that way is a plain rectangle behind flat text,
// not gradient text. Corrected 2026-09-07 same session — the first pass
// copied connectorColour's shape by surface proximity rather than by
// contract; see the text-colour trio block below for the real fix.
$wrapper_style_parts = array_merge(
	$wrapper_style_parts,
	sgs_custom_property_gradient_decls( 'sgs-date-colour', $date_colour, '', '', '' )
);

// dateColour gradient + hover trio (correction, 2026-09-07) — routed through
// the standard text-colour trio, same shape as the textColour block above,
// scoped to the date element itself so it always out-specifies the compiled
// stylesheet's flat `.sgs-timeline__date{color:var(--sgs-date-colour)}` rule.
// Also gives dateColourHover a touch-safe hover pair via sgs_hover_state_rules()
// instead of style.scss's raw (non-touch-guarded) `:hover` selector.
if ( $progress_fill && $fill_colour ) {
	$fill_colour_gradient = $attributes['connectorFillColourGradient'] ?? '';
	// connectorFillColourHover/HoverGradient (colour-conformance FILL closeout,
	// 2026-09-06) — 4th/5th args; style.scss's `.sgs-timeline:hover`/
	// `:focus-within` + `.is-reached:hover`/`:focus-visible` rules read the
	// resulting --sgs-timeline-fill-colour-hover(-gradient) vars.
	$fill_colour_hover          = $attributes['connectorFillColourHover'] ?? '';
	$fill_colour_hover_gradient = $attributes['connectorFillColourHoverGradient'] ?? '';
	$wrapper_style_parts        = array_merge( $wrapper_style_parts, sgs_custom_property_gradient_decls( 'sgs-timeline-fill-colour', $fill_colour, $fill_colour_gradient, $fill_colour_hover, $fill_colour_hover_gradient ) );
}
if ( '' !== $media_width ) {
	$wrapper_style_parts[] = '--sgs-timeline-media-width:' . $media_width;
}
// Task 3 — custom-property VALUES only (Spec 32 §A), same idiom as the block
// above. Both fall back inside style.scss's `var(…, default)` when unset, so
// emitting them unconditionally is safe and keeps the scoped-CSS block simple.
if ( '' !== $milestone_min_height ) {
	$wrapper_style_parts[] = '--sgs-timeline-milestone-min-height:' . $milestone_min_height;
}
if ( '' !== $entry_gap ) {
	$wrapper_style_parts[] = '--sgs-timeline-entry-gap:' . $entry_gap;
}
if ( $row_stripes ) {
	// An EMPTY stripe A is the useful default: the odd rows keep whatever the
	// page/section background already is, and only the even rows are banded. A
	// literal colour on both would fight a sectioned page for no gain.
	$wrapper_style_parts[] = '--sgs-timeline-stripe-a:' . ( $stripe_a ? sgs_colour_value( $stripe_a ) : 'transparent' );
	$wrapper_style_parts[] = '--sgs-timeline-stripe-b:' . ( $stripe_b ? sgs_colour_value( $stripe_b ) : 'transparent' );
	// Gradient siblings — no flat/'transparent' fallback semantics to preserve
	// here (unlike the two lines above), so a plain sgs_css_gradient_value()
	// resolve + conditional emit is correct: an unset/invalid gradient emits
	// nothing and style.scss's own var(…, none) fallback covers it.
	$resolved_stripe_a_gradient = sgs_css_gradient_value( $stripe_a_gradient );
	if ( '' !== $resolved_stripe_a_gradient ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-a-gradient:' . $resolved_stripe_a_gradient;
	}
	$resolved_stripe_b_gradient = sgs_css_gradient_value( $stripe_b_gradient );
	if ( '' !== $resolved_stripe_b_gradient ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-b-gradient:' . $resolved_stripe_b_gradient;
	}
	// rowStripeColourA/BHover(Gradient) (colour-conformance FILL closeout,
	// 2026-09-06) — unlike the resting values above, an unset hover emits
	// NOTHING here (no 'transparent' fallback): style.scss's own
	// var(…-hover, var(…, transparent)) fallback chain covers it, matching the
	// sgs_custom_property_gradient_decls() convention used elsewhere in this file.
	if ( '' !== $stripe_a_hover ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-a-hover:' . sgs_colour_value( $stripe_a_hover );
	}
	$resolved_stripe_a_hover_gradient = sgs_css_gradient_value( $stripe_a_hover_gradient );
	if ( '' !== $resolved_stripe_a_hover_gradient ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-a-hover-gradient:' . $resolved_stripe_a_hover_gradient;
	}
	if ( '' !== $stripe_b_hover ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-b-hover:' . sgs_colour_value( $stripe_b_hover );
	}
	$resolved_stripe_b_hover_gradient = sgs_css_gradient_value( $stripe_b_hover_gradient );
	if ( '' !== $resolved_stripe_b_hover_gradient ) {
		$wrapper_style_parts[] = '--sgs-timeline-stripe-b-hover-gradient:' . $resolved_stripe_b_hover_gradient;
	}
}
// NO-INLINE (Spec 32 FR-32-4 as amended 2026-07-18): these are
// custom-property VALUES, and an inline `style="--sgs-…"` is FORBIDDEN on the
// frontend just as much as an inline property declaration — FR-32-1's done-when
// is "no `style` attribute at all", explicitly including a custom-property
// value. They route to the block's own scoped `.{uid}.sgs-timeline` rule
// instead.
if ( $wrapper_style_parts ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $wrapper_style_parts ) . ';}';
}

$wrapper_args = array(
	'class' => implode( ' ', $wrapper_classes ),
);

// Step 4b — curated scroll effect. `sniff_block()` regex-scans the rendered
// markup for `data-sgs-fx` on `render_block` priority 99 and enqueues the
// matching module, so this is the ONLY place that needs to know the slug.
if ( 'basic' !== $scroll_effect ) {
	$fx_slug_by_effect           = array(
		'scrub'             => 'scrub',
		'pinned-journey'    => 'pin-scrub',
		'pinned-horizontal' => 'horizontal-panel',
	);
	$wrapper_args['data-sgs-fx'] = $fx_slug_by_effect[ $scroll_effect ];

	// fx-horizontal-panel.js pins from (min-width:768px), or from `collapsePoint` (horizontal-panel.php prints it). The
	// 'scrub' and 'pinned-journey' effects below keep the shared device tiers.
	// fx-scrub.js and fx-pin-scrub.js do NOT self-gate, so 'scrub' and
	// 'pinned-journey' need the central mobile-suppression flag honoured by
	// isDisabledAtThisTier() in shared/effects/gsap/provider.js. SC 2.5.7
	// exempts native `overflow` scrolling, not a rolled GSAP substitute for it.
	if ( 'scrub' === $scroll_effect || 'pinned-journey' === $scroll_effect ) {
		$wrapper_args['data-sgs-fx-disable-mobile'] = 'true';
	}
}

// The switch width, for the view script (src/blocks/timeline/switch-query.js).
if ( $sgs_tl_switch ) {
	$wrapper_args['data-sgs-tl-switch'] = (string) $sgs_tl_switch;
}

// Task 2 — the carousel's accessible name (SC 2.1.1). The block has no
// heading attribute of its own (entry titles are per-milestone, not a
// block-wide label), so this is a sensible i18n'd default rather than a
// content-derived name. Emitted as a data attribute — never baked into
// view.js as a literal — so a translated site gets a translated name; the
// tabindex/role themselves stay JS-only (see view.js) because they can only
// be true while the element actually scrolls.
if ( 'carousel' === $mobile_layout ) {
	$wrapper_args['data-carousel-label'] = __( 'Timeline milestones', 'sgs-blocks' );
}

// Per-device spacing boxes of the entry parts: the date, the text area and the description. An unset side keeps the
// stylesheet's own value. The text area's padding is also printed as `--sgs-tl-content-pad-<side>` custom properties
// beside the real `padding-<side>` declarations: the carousel layout's zero-padding reset reads them, so a set padding
// wins there without a specificity contest.
foreach (
	array(
		'dateMargin'        => array( '.sgs-timeline__date', 'margin', '' ),
		'contentMargin'     => array( '.sgs-timeline__content', 'margin', '' ),
		'contentPadding'    => array( '.sgs-timeline__content', 'padding', '--sgs-tl-content-pad' ),
		'descriptionMargin' => array( '.sgs-timeline__description', 'margin', '' ),
	) as $part_attr => $part_target
) {
	if ( empty( $attributes[ $part_attr ] ) || ! is_array( $attributes[ $part_attr ] ) ) {
		continue;
	}
	$part_specs = array(
		array(
			'value' => $attributes[ $part_attr ],
			'css'   => $part_target[1],
			'box'   => true,
		),
	);
	if ( '' !== $part_target[2] ) {
		$part_specs[] = array(
			'value' => $attributes[ $part_attr ],
			'css'   => $part_target[2],
			'box'   => true,
		);
	}
	$scoped_css[] = sgs_emit_responsive_css( $root_sel . ' ' . $part_target[0], $part_specs );
}

// Card width: a per-device number. The swipeable layout (767px and below) reads it as a percentage of the row
// (`--sgs-timeline-card-width`); the horizontal timeline at 768px and up reads it as a percentage of the viewport
// width (`--sgs-timeline-card-width-vw`), because its row is as wide as its cards.
$card_width_specs = array();
if ( 'carousel' === $mobile_layout ) {
	$card_width_specs[] = array(
		'value'        => $attributes['cardWidth'] ?? array(),
		'css'          => '--sgs-timeline-card-width',
		'unit_default' => '%',
	);
}
if ( 'horizontal' === $orientation ) {
	$card_width_specs[] = array(
		'value'        => $attributes['cardWidth'] ?? array(),
		'css'          => '--sgs-timeline-card-width-vw',
		'unit_default' => 'vw',
	);
	$card_width_specs[] = array(
		'value' => $attributes['cardMaxWidth'] ?? array(),
		'css'   => 'max-width',
	);
}
foreach ( $card_width_specs as $card_width_spec ) {
	if ( ! empty( $card_width_spec['value'] ) && is_array( $card_width_spec['value'] ) ) {
		$scoped_css[] = sgs_emit_responsive_css( 'max-width' === $card_width_spec['css'] ? $root_sel . ' .sgs-timeline__entry' : $root_sel, array( $card_width_spec ) );
	}
}

// Entry card box (horizontal orientation only): background, border, radius, shadow and padding of each entry.
$entry_sel = $root_sel . ' .sgs-timeline__entry';
if ( 'horizontal' === $orientation ) {
	$card_border = sgs_border_element_decls(
		$attributes,
		'card',
		$entry_sel,
		array(
			'colour'     => array(
				'base'           => 'cardBorderColour',
				'gradient'       => 'cardBorderColourGradient',
				'hover'          => 'cardBorderColourHover',
				'hover_gradient' => 'cardBorderColourHoverGradient',
			),
			'ring_width' => '1px',
		)
	);
	$card_decls  = $card_border['base'];
	$card_paint  = sgs_background_paint_decl( (string) ( $attributes['cardBackgroundColour'] ?? '' ), (string) ( $attributes['cardBackgroundColourGradient'] ?? '' ) );
	if ( '' !== $card_paint ) {
		$card_decls[] = $card_paint;
	}
	$card_shadow = sgs_shadow_decls(
		$attributes,
		array(
			'base'   => 'cardShadow',
			'colour' => 'cardShadowColour',
		),
		( $block instanceof \WP_Block ) ? (string) $block->name : ''
	);
	$card_decls  = array_merge( $card_decls, $card_shadow['normal'] );
	if ( $card_decls ) {
		$scoped_css[] = "{$entry_sel}{" . implode( ';', $card_decls ) . ';}';
	}
	$scoped_css = array_merge( $scoped_css, $card_border['rules'] );
	if ( $card_border['hover'] ) {
		$scoped_css[] = sgs_hover_state_rules( $entry_sel, implode( ';', $card_border['hover'] ), ':focus-within' );
	}
	if ( $card_border['tablet'] ) {
		$scoped_css[] = sgs_emit_tier_decls( $entry_sel, array( 'tablet' => $card_border['tablet'] ) );
	}
	if ( $card_border['mobile'] ) {
		$scoped_css[] = sgs_emit_tier_decls( $entry_sel, array( 'mobile' => $card_border['mobile'] ) );
	}
	if ( ! empty( $attributes['cardColumnGap'] ) && is_array( $attributes['cardColumnGap'] ) ) {
		$scoped_css[] = sgs_emit_responsive_css( $entry_sel, array( array( 'value' => $attributes['cardColumnGap'], 'css' => 'column-gap', 'unit_default' => 'px' ) ) );
	}
	// The card padding prints as the real padding and as `--sgs-tl-card-pad-<side>`: the stylesheet's first/last-entry and
	// swipeable-card padding rules read the custom properties, so a set padding wins there without a specificity contest.
	if ( ! empty( $attributes['cardPadding'] ) && is_array( $attributes['cardPadding'] ) ) {
		$scoped_css[] = sgs_emit_responsive_css(
			$entry_sel,
			array(
				array(
					'value'        => $attributes['cardPadding'],
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
				array(
					'value'        => $attributes['cardPadding'],
					'css'          => '--sgs-tl-card-pad',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
	}
}

// The swipeable card row's own padding: custom properties only, which the layout's padding rule reads side by side.
if ( ! empty( $attributes['stripPadding'] ) && is_array( $attributes['stripPadding'] ) ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$root_sel . ' .sgs-timeline__list',
		array(
			array(
				'value'        => $attributes['stripPadding'],
				'css'          => '--sgs-tl-strip-space',
				'box'          => true,
				'unit_default' => 'px',
			),
		)
	);
}

// Entry image slot: a per-device aspect ratio (the picture fills and crops to it). Its corner radius, border and mask
// belong to the media itself, which the shared renderer prints.
$media_sel   = $root_sel . ' .sgs-timeline__media-slot';
$media_ratio = ! empty( $attributes['entryRatio'] ) && is_array( $attributes['entryRatio'] );
if ( $media_ratio ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$media_sel,
		array(
			array(
				'value'     => $attributes['entryRatio'],
				'css'       => 'aspect-ratio',
				'transform' => static function ( $raw ) {
					return preg_match( '/^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*)?$/', (string) $raw, $ratio_parts ) && (float) $ratio_parts[1] > 0 && (float) ( $ratio_parts[2] ?? 1 ) > 0
						? $ratio_parts[1] . ( isset( $ratio_parts[2] ) && '' !== $ratio_parts[2] ? ' / ' . $ratio_parts[2] : '' )
						: '';
				},
			),
		)
	);
	$scoped_css[] = $media_sel . ' :is(.sgs-timeline__media,.sgs-media-group,.sgs-media-stack,img,video){height:100%;}';
	$scoped_css[] = $media_sel . '{overflow:hidden;}';
}
// The image slot's fill, hovering with its entry card.
$media_fill = sgs_fill_decls(
	$attributes,
	array(
		'base'  => 'mediaBackgroundColour',
		'hover' => 'mediaBackgroundColourHover',
	)
);
if ( $media_fill['normal'] ) {
	$scoped_css[] = $media_sel . '{' . implode( ';', $media_fill['normal'] ) . ';}';
}
if ( $media_fill['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $entry_sel, implode( ';', $media_fill['hover'] ), ':focus-within', ' .sgs-timeline__media-slot' );
}
// A narrower device's own media width moves the media column on that device.
foreach ( array( 'tablet', 'mobile' ) as $sgs_tl_device ) {
	$sgs_tl_media_width = sgs_timeline_media_width( $media_width_tiers[ $sgs_tl_device ] ?? null );
	if ( '' !== $sgs_tl_media_width ) {
		$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( $sgs_tl_device => array( '--sgs-timeline-media-width:' . $sgs_tl_media_width ) ) );
	}
}

// Each entry's media prints through the shared renderer before the stylesheet is printed, so the renderer's rules reach it.
$sgs_tl_media_slot  = sgs_timeline_media_slot( $block );
$sgs_tl_block_rules = true;
$sgs_tl_entry_media = array();
foreach ( $entries as $sgs_tl_index => $sgs_tl_entry ) {
	$sgs_tl_one = sgs_timeline_render_entry_media( is_array( $sgs_tl_entry ) ? $sgs_tl_entry : array(), (int) $sgs_tl_index, $attributes, $sgs_tl_media_slot, $uid . '-media', $sgs_tl_block_rules );
	if ( '' !== $sgs_tl_one['html'] ) {
		$sgs_tl_block_rules = false;
		if ( '' !== $sgs_tl_one['css'] ) {
			$scoped_css[] = $sgs_tl_one['css'];
		}
	}
	$sgs_tl_entry_media[ $sgs_tl_index ] = $sgs_tl_one;
}

require __DIR__ . '/card-device.php';
require __DIR__ . '/date-ring.php';
require __DIR__ . '/connector-line.php';
require __DIR__ . '/horizontal-panel.php';
$wrapper_args = array_merge( $wrapper_args, $hp_wrapper_args );

$wrapper_attrs = get_block_wrapper_attributes( $wrapper_args );

// Item-array stagger (Spec 38A FR-38A-26): the entries come from the `entries` attribute, so the container's stored
// `sgsMotion.stagger` settings become one scoped delay rule per entry, found by its `data-sgs-loop-i` index. Null (no
// stagger) leaves the entries untagged; the string is only non-empty where the collector never flushes (the editor preview).
$sgs_tl_loop_style = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/timeline', $uid, $attributes, count( $entries ), '.sgs-timeline__entry' );
$sgs_tl_loop_i     = 0;

?>
<?php echo (string) $sgs_tl_loop_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from integers and a sanitised class by Sgs_Motion_Loop_Delays. ?>
<?php if ( $scoped_css ) : ?>
<style><?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS pre-sanitised; wp_strip_all_tags guards </style> ?></style>
<?php endif; ?>
<div <?php echo $wrapper_attrs; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>>
	<?php
	/*
	 * The `<ol>` is a DIRECT child of the block root, and carries the horizontal
	 * effect's track marker itself.
	 *
	 * ⛔ AN INTERMEDIATE `<div class="sgs-timeline__track">` WAS TRIED HERE AND
	 * REMOVED — do not reintroduce it. `fx-horizontal-panel.js` imposes TWO
	 * constraints at once, and that div satisfied only the first:
	 *   1. `resolveTrack()` matches `:scope > [data-sgs-fx-track]`, so the marked
	 *      element must be a DIRECT child of the element carrying `data-sgs-fx`.
	 *   2. `getTravelDistance()` measures the marked element's own `children` as
	 *      the panels and returns 0 — no motion, CSS fallback only — when there
	 *      are fewer than two.
	 * With the div in place the marked element had exactly ONE child (this
	 * `<ol>`), so the effect attached, created its pin, and slid nothing.
	 * Measured live at 1440px with 12 entries: the list overflowed
	 * (scrollWidth 2640 vs clientWidth 1410) and the track still translated 0px
	 * across 30 scroll samples.
	 *
	 * Marking the `<ol>` satisfies both: it is a direct child of the root, and
	 * its children ARE the `<li>` panels. This is legal precisely because Step
	 * 4a made the root a `<div>` — the original blocker was an `<ol>` ROOT,
	 * which may only contain `<li>`/`<script>`/`<template>`.
	 */
	?>
	<?php echo $hp_counter_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped where built in horizontal-panel.php ?>
		<ol class="sgs-timeline__list"<?php echo 'pinned-horizontal' === $scroll_effect ? ' data-sgs-fx-track' : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static string literal, no user input ?>>
			<?php foreach ( $entries as $index => $entry ) : ?>
				<?php
				$entry       = is_array( $entry ) ? $entry : array();
				$date_raw    = isset( $entry['date'] ) ? (string) $entry['date'] : '';
				$entry_title = isset( $entry['title'] ) ? (string) $entry['title'] : '';
				$description = isset( $entry['description'] ) ? (string) $entry['description'] : '';
				// The entry icon is a Lucide slug (role icon-slug); an unknown slug draws no icon element.
				$icon_svg    = isset( $entry['icon'] ) ? sgs_get_lucide_icon( preg_replace( '/[^a-z0-9-]/', '', strtolower( (string) $entry['icon'] ) ) ) : '';

				// Build a safe ISO 8601 datetime attribute from the raw date string.
				// Accept both full dates (YYYY-MM-DD) and year-only values.
				$datetime_attr = '';
				if ( $date_raw ) {
					if ( preg_match( '/^\d{4}-\d{2}-\d{2}$/', $date_raw ) ) {
						// Looks like YYYY-MM-DD — use as-is.
						$datetime_attr = $date_raw;
					} elseif ( preg_match( '/^\d{4}$/', $date_raw ) ) {
						// Year-only format.
						$datetime_attr = $date_raw;
					} else {
						// Attempt conversion via strtotime for human-readable strings.
						$ts = strtotime( $date_raw );
						if ( false !== $ts ) {
							$datetime_attr = gmdate( 'Y-m-d', $ts );
						}
					}
				}

				$entry_classes    = array( 'sgs-timeline__entry' );
				$entry_class_attr = implode( ' ', $entry_classes );

				// ── Milestone media ────────────────────────────────────────────────
				//
				// The entry's `source` (an image or a video per device) prints through the shared media renderer
				// (entry-media.php). The entry's date, title, description and icon are the rest of the item.
				$entry_media      = $sgs_tl_entry_media[ $index ] ?? array(
					'html'       => '',
					'css'        => '',
					'decorative' => false,
				);
				$entry_media_html = $entry_media['html'];
				if ( '' !== $entry_media_html ) {
					$entry_classes[]  = 'sgs-timeline__entry--has-media';
					$entry_class_attr = implode( ' ', $entry_classes );
				}
				?>
				<li class="<?php echo esc_attr( $entry_class_attr ); ?>"<?php echo null !== $sgs_tl_loop_style ? \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_attr( $sgs_tl_loop_i++ ) : ''; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- ` data-sgs-loop-i="<int>"`. ?>>
					<time class="sgs-timeline__date"<?php echo $datetime_attr ? ' datetime="' . esc_attr( $datetime_attr ) . '"' : ''; ?>>
						<?php echo esc_html( $date_raw ); ?>
					</time>
					<?php
					// ⛔ A SIBLING of <time>, never a wrapper around it. Every alternation
					// rule targets `.sgs-timeline__date` directly to swap its grid-column
					// (style.scss :488-526); nesting the date inside a media div would
					// break all of them, and would also cost the <time> element its own
					// dateColour attrMap routing. For the overlay placement the two are
					// grid-STACKED into the same cell instead, which keeps the element
					// tree flat and every existing rule intact.
					//
					// The helper's markup is already escaped: images via
					// the media renderer, SVG through wp_kses( …, sgs_allowed_svg_tags() ).
					if ( '' !== $entry_media_html ) :
						?>
						<div class="sgs-timeline__media-slot"<?php echo $entry_media['decorative'] ? ' aria-hidden="true"' : ''; ?>>
							<?php echo $entry_media_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
						</div>
						<?php
					endif;
					?>
					<div class="sgs-timeline__node" aria-hidden="true">
						<?php if ( '' !== $icon_svg ) : ?>
							<span class="sgs-timeline__node-icon" aria-hidden="true"><?php echo $icon_svg; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns a bundled SVG. ?></span>
						<?php endif; ?>
					</div>
					<div class="sgs-timeline__content">
						<<?php echo esc_attr( $heading_level ); ?> class="sgs-timeline__title"><?php echo esc_html( $entry_title ); ?></<?php echo esc_attr( $heading_level ); ?>>
						<?php if ( $description ) : ?>
							<div class="sgs-timeline__description"><?php echo sgs_rich_text_kses( $description, true, 'body' ); ?></div>
						<?php endif; ?>
						<?php
						// The per-entry image used to render HERE, inside the content
						// column, which put every picture on the same side as the text. It
						// now renders in `.sgs-timeline__media-slot` above — opposite the
						// content, on the date's side. Same `image` attribute, same stored
						// data; only the position and the surrounding markup changed, so
						// no migration and no deprecation.
						?>
					</div>
				</li>
		<?php endforeach; ?>
			<?php if ( $progress_fill ) : ?>
				<?php
				/*
				 * FR-38-35 scroll-driven progress connector. Decorative only.
				 *
				 * Emitted LAST and as an <li>, both deliberately:
				 *   - <ol> may only contain <li>/<script>/<template>, so a bare <svg>
				 *     or <div> here is invalid markup.
				 *   - `:nth-child(odd|even)` drives the alternating layout and counts
				 *     ALL children, so an element emitted FIRST shifts every entry's
				 *     index by one and inverts the alternation. Last is index-neutral.
				 *
				 * Three layers, one number: a blurred glow and a crisp fill, both
				 * masked to `--sgs-timeline-fill-progress`, plus a head dot at that
				 * same position. Sparks are appended here by view.js while scrolling.
				 */
				?>
				<li class="sgs-timeline__progress" aria-hidden="true">
					<span class="sgs-timeline__progress-glow"></span>
					<span class="sgs-timeline__progress-fill"></span>
				</li>
			<?php endif; ?>
			</ol>
</div>
