<?php
/**
 * Server-side render for the SGS Icon List block.
 *
 * Outputs inline SVG icons via sgs_get_lucide_icon(), eliminating brittle
 * CSS content/Unicode rendering that breaks on some platforms.
 *
 * NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
 *
 * BLOCK-PRIVATE (this is a leaf composite — an arrayContentLift list of
 * icon+text items rendered from a single `items` attribute, not a genuine
 * section/layout composite) — no SGS_Container_Wrapper involved, mirrors
 * sgs/label.
 *
 * BOX-GROUP (contract §B): `padding`/`margin` are WP-native
 * `style.spacing.*` objects (skip-serialised → scoped via
 * wp_style_engine_get_styles); tiers = paddingTablet/paddingMobile/
 * marginTablet/marginMobile SGS object attrs. `borderRadius` is the
 * WP-native `style.border.radius` object (skip-serialised, scoped); tiers =
 * borderRadiusTablet/borderRadiusMobile SGS object attrs. `borderWidth` has
 * no WP-native per-side support in this block's `__experimentalBorder`
 * config (radius only), so it is an SGS custom object attr `{top,right,
 * bottom,left}` (base only, matches sgs/quote's pattern), paired with the
 * scalar `borderColour`/`borderStyle` attrs.
 *
 * Icon/text colour: the block-level `iconColour`/`textColour` emit ONCE into
 * the scoped `<style>` targeting `.{uid} .sgs-icon-list__icon` /
 * `.{uid} .sgs-icon-list__text` as the DEFAULT every item inherits. Each item
 * MAY override its own `iconColour`/`iconColourGradient` — those
 * overrides, and ALL gradient resolution, are emitted per-item inside the
 * render loop (step 7), `:nth-child(N)`-scoped, because the correct gradient
 * TECHNIQUE (SVG stroke vs text background-clip) depends on that item's own
 * icon source, which can differ item-to-item in the same list — a single
 * shared gradient rule cannot resolve that.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Inner block content (unused — no InnerBlocks).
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
$sgs_tor_padding_tiers   = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers    = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/wp-icons.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-nav-menu-source.php';
require_once dirname( __DIR__, 3 ) . '/includes/class-product-bindings.php';

// ---------------------------------------------------------------------------
// 0. FR-36-26c — resolve `source: menu` into flat { text, url }
// items via the ONE shared resolver (SGS_Nav_Menu_Source, FP-9 — never a
// second menu-walker). The flattening step mirrors the sgs/nav-bar-menu
// renderer (top-level items only; a submenu collapses to its own parent
// link); that class is not reusable across blocks, so the FLATTENING step
// (not the menu-walking step) is reproduced here at the same, small scope.
// The actual menu resolution (classic-menu lookup, term → items) is entirely
// delegated to SGS_Nav_Menu_Source; nothing here re-implements that.
// ---------------------------------------------------------------------------

// sgs_icon_list_flatten_menu_blocks() lives in includes/helpers-list-markers.php
// (aggregated by render-helpers.php), NOT here: render.php is re-included once
// per block instance, so a top-level function declared in it fatals with
// "Cannot redeclare" the moment a page holds two icon-lists.

// ---------------------------------------------------------------------------
// 1. Security sanitisers (contract §D) — a CSS-length sanitiser for box/side
// values and a CSS-keyword sanitiser for free-text properties (mirrors
// sgs/label + sgs/quote).
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 2. Editor slug → Lucide name, for items that store `{icon: slug}`.
// ---------------------------------------------------------------------------

$icon_map = array(
	'check'       => 'check',
	'star-filled' => 'star',
	'arrow-right' => 'arrow-right',
	'shipping'    => 'truck',
	'shield'      => 'shield',
	'payment'     => 'credit-card',
	'globe'       => 'globe',
	'people'      => 'users',
);

/**
 * Render the inner markup for an icon from any of the four sources.
 * Decorative — the caller wraps it in an aria-hidden span.
 *
 * @param string $source lucide | wp-icon | dashicon | emoji.
 * @param string $name   Icon identifier for that source.
 * @return string Inner icon markup.
 */
$render_icon = static function ( $source, $name ) {
	switch ( $source ) {
		case 'emoji':
			return esc_html( $name );
		case 'dashicon':
			$slug = preg_replace( '/[^a-z0-9-]/', '', strtolower( $name ) );
			return '<span class="dashicons dashicons-' . esc_attr( $slug ) . '"></span>';
		case 'wp-icon':
			return sgs_get_wp_icon( preg_replace( '/[^a-z0-9-]/', '', strtolower( $name ) ) );
		case 'lucide':
		default:
			return sgs_get_lucide_icon( preg_replace( '/[^a-z0-9-]/', '', strtolower( $name ) ) );
	}
};

// ---------------------------------------------------------------------------
// 3. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$items          = $attributes['items'] ?? array();
$default_icon   = $attributes['icon'] ?? 'check';
$default_source = $attributes['defaultIconSource'] ?? 'lucide';
$icon_colour    = $attributes['iconColour'] ?? '';
// Icon/SVG gradient sibling — non-empty wins over iconColour above.
$icon_colour_gradient       = $attributes['iconColourGradient'] ?? '';
$icon_colour_hover_gradient = $attributes['iconColourHoverGradient'] ?? '';
$icon_size                  = $attributes['iconSize'] ?? 'medium';
// Icon background circle — empty colour keeps today's output (no circle,
// no size override). Sanitised as a single CSS length (shared sanitiser).
$icon_bg_colour     = trim( (string) ( $attributes['iconBackgroundColour'] ?? '' ) );
$icon_bg_hover      = trim( (string) ( $attributes['iconBackgroundColourHover'] ?? '' ) );
$icon_box_size      = sgs_css_length_value( $attributes['iconBoxSize'] ?? '' );
$item_padding_block = sgs_css_length_value( $attributes['itemPaddingBlock'] ?? '' );
$item_padding_inline = sgs_css_length_value( $attributes['itemPaddingInline'] ?? '' );
$text_colour        = $attributes['textColour'] ?? '';

// FR-36-26c: heading + marker-type. `heading` blank = no heading element at
// all. `headingLevel`/`markerType` carry no JSON `enum` (an out-of-enum
// stored value is otherwise silently coerced to the block.json default —
// blockjson-enum-coerces-invalid-to-default), so both are validated here.
$heading_text           = isset( $attributes['heading'] ) ? trim( (string) $attributes['heading'] ) : '';
$allowed_heading_levels = array( 'h2', 'h3', 'h4', 'h5', 'h6', 'p' );
$heading_level          = in_array( $attributes['headingLevel'] ?? '', $allowed_heading_levels, true )
	? $attributes['headingLevel']
	: 'h3';
$marker_type            = sgs_list_marker_sanitise_type( $attributes['markerType'] ?? '', 'icon' );
$list_tag               = sgs_list_marker_element_tag( $marker_type );
// A space or a mark after the number draws the number inside the item as a counter: the browser's own number sits
// outside the item and takes neither.
$sgs_ilist_num_gap    = 'numbered' === $marker_type
	? array_filter( array_map( 'sgs_css_single_length_value', array_filter( sgs_responsive_normalise_object( $attributes['numberGap'] ?? null ), 'is_string' ) ) )
	: array();
$sgs_ilist_num_suffix = 'numbered' === $marker_type ? sgs_list_marker_number_suffix( $attributes['numberSuffix'] ?? '' ) : '';
$sgs_ilist_num_drawn  = array() !== $sgs_ilist_num_gap || '' !== $sgs_ilist_num_suffix;

// FR-36-26c: `source`/`menuRef`/`renderLandmark` carry no JSON
// `enum` either (same blockjson-enum-coerces-invalid-to-default reason), so
// `source` is validated here too.
$source    = in_array( $attributes['source'] ?? '', array( 'typed', 'menu' ), true ) ? $attributes['source'] : 'typed';
$menu_ref  = absint( $attributes['menuRef'] ?? 0 );
$want_nav  = ! empty( $attributes['renderLandmark'] );
$menu_name = '';

// --- Resolve items for the two sources into ONE shape ({text,url,...}) so
// the SAME per-item render loop (step 7) handles both. `source: menu` with
// no menuRef set (0/invalid) renders nothing extra — fail soft, no fatal. ---
if ( 'menu' === $source ) {
	$resolved_items = array();
	if ( $menu_ref > 0 ) {
		// Resolve ONLY the requested menu ref (fail soft to empty on a
		// stale/deleted ref). `get_menu_blocks()` is the "find ANY menu"
		// resolver — on an unresolvable ref it falls through to the site
		// header nav / theme-location / latest-menu chain, which would make a
		// footer link-list silently render the SITE NAVIGATION instead of
		// nothing. That is especially likely on a CLONED site, where a numeric
		// ref from the source install has no matching menu id on the target.
		// `blocks_from_ref()` resolves the ref alone and returns [] when it
		// does not resolve — the fail-soft contract this block documents.
		$menu_blocks    = SGS_Nav_Menu_Source::blocks_from_ref( $menu_ref );
		$resolved_items = sgs_icon_list_flatten_menu_blocks( $menu_blocks );

		$menu_obj = wp_get_nav_menu_object( $menu_ref );
		if ( $menu_obj && ! is_wp_error( $menu_obj ) && ! empty( $menu_obj->name ) ) {
			$menu_name = (string) $menu_obj->name;
		}
	}
} else {
	// An item may take its text and link from Site Info (`siteInfoSource`: phone | email | address | hours, with
	// `siteInfoLink`) instead of typed text. It is resolved here, through the same formatter sgs/business-info
	// uses, into the plain {text, url} shape the loop below renders; a blank Site Info value drops the item (as
	// a blank Site Info key hides an sgs/icon), so the loop's :nth-child numbering matches the printed list.
	$resolved_items = array();
	foreach ( is_array( $items ) ? $items : array() as $maybe_site_info_item ) {
		if ( ! is_array( $maybe_site_info_item ) ) {
			continue;
		}
		// The item's own link may follow a page, a Site Info link or back to top (`linkSource`,
		// includes/helpers-link-source.php); the typed url is the fallback.
		$item_link_source = is_string( $maybe_site_info_item['linkSource'] ?? null ) ? $maybe_site_info_item['linkSource'] : '';
		if ( '' !== $item_link_source ) {
			$maybe_site_info_item['url'] = sgs_link_source_href( $item_link_source, (string) ( $maybe_site_info_item['url'] ?? '' ) );
		}
		$site_info_source = (string) ( $maybe_site_info_item['siteInfoSource'] ?? '' );
		if ( ! in_array( $site_info_source, sgs_site_info_item_sources(), true ) ) {
			// Typed words may name product fields ({product:meta.my_field}); a product with no value for one drops the item,
			// as a blank Site Info value does.
			if ( is_string( $maybe_site_info_item['text'] ?? null ) ) {
				$maybe_site_info_item['text'] = \SGS\Blocks\Product_Bindings::fill_tokens( $maybe_site_info_item['text'], $block, 'text' );
				if ( null === $maybe_site_info_item['text'] ) {
					continue;
				}
			}
			$resolved_items[] = $maybe_site_info_item;
			continue;
		}
		$site_info_item = sgs_site_info_item( $site_info_source, ! empty( $maybe_site_info_item['siteInfoLink'] ) );
		if ( null === $site_info_item ) {
			continue;
		}
		$maybe_site_info_item['text'] = $site_info_item['html'];
		// Phone, email and a linked address take Site Info's link; hours take the item's own typed link first.
		$maybe_site_info_item['url'] = 'hours' === $site_info_source && ! empty( $maybe_site_info_item['siteInfoLink'] ) && ! empty( $maybe_site_info_item['url'] )
			? $maybe_site_info_item['url']
			: $site_info_item['url'];
		$resolved_items[]            = $maybe_site_info_item;
	}
}

// --- FR-36-26a heading contract. An operator-entered `heading` is STICKY —
// it always wins over the menu's own name, so a later menu rename never
// silently replaces an operator's chosen title. Only a BLANK heading falls
// back to the resolved menu's name. ---
if ( '' === $heading_text && 'menu' === $source && '' !== $menu_name ) {
	$heading_text = $menu_name;
}

// --- FR-36-26a `<nav>` contract (rule 3: OPT-IN, never automatic).
// menu-bound  → always a landmark (when it resolved any items).
// typed + urls → landmark only when the operator opted in via renderLandmark.
// typed, no urls → NEVER a landmark, regardless of the renderLandmark attr —
// a list nobody can navigate through is not a navigation landmark. ---
$items_have_urls = false;
foreach ( $resolved_items as $maybe_url_item ) {
	if ( ! empty( $maybe_url_item['url'] ) ) {
		$items_have_urls = true;
		break;
	}
}

// A <nav> landmark MUST carry an accessible name (FR-36-26a rule 1 —
// aria-labelledby points at the visible heading). A nameless <nav> is an
// a11y defect and, when two link-list columns are both landmarks (this
// block's own multi-column-footer use case), fails axe `landmark-unique`.
// So the landmark is emitted ONLY when a heading exists to name it: for the
// menu source the heading has already fallen back to the menu's own name
// above, so a resolved menu always has one; a typed list needs the operator
// to have set a heading. No heading → degrade to a plain list, never a
// nameless landmark.
if ( 'menu' === $source ) {
	$render_landmark = ! empty( $resolved_items ) && '' !== $heading_text;
} else {
	$render_landmark = $want_nav && $items_have_urls && '' !== $heading_text;
}

// Validate icon size — only allow known sizes.
$allowed_icon_sizes = array( 'small', 'medium', 'large', 'xlarge' );
if ( ! in_array( $icon_size, $allowed_icon_sizes, true ) ) {
	$icon_size = 'medium';
}

// Spacing is the shared gap setting (SgsGapControl): per device, one spacing preset slug ("20") or custom length ("11px") for
// rows and columns alike, or a "row column" pair. The shared validator wraps a real slug in its preset var(), passes a safe
// length or pair through and returns '' for anything unsafe. Unset keeps the stylesheet's spacing 20.
$sgs_ilist_gap_tiers = is_array( $attributes['gap'] ?? null ) ? sgs_responsive_normalise_object( $attributes['gap'] ) : array();

// ---------------------------------------------------------------------------
// 4. Box-object attrs — padding/margin (WP-native style.spacing.*, base) +
// SGS tier objects; border-radius (WP-native style.border.radius, base) +
// SGS tier objects; border-width (SGS custom object, base only).
// ---------------------------------------------------------------------------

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
// WP `typography` support values (skip-serialised → NOT auto-inlined).
//
// There are no `color` reads here. supports.color.background and .text are
// `false`, so core renders no colour panel competing with this block's
// SgsColourPanel; background and text colour are block-private
// backgroundColour* and textColour* attributes exposed through
// fillRow()/textRow(). With both sub-flags false nothing can write
// style.color.* or the textColor/backgroundColor preset slugs.
$style_font_size   = isset( $attributes['style']['typography']['fontSize'] ) ? (string) $attributes['style']['typography']['fontSize'] : '';
$style_line_height = isset( $attributes['style']['typography']['lineHeight'] ) ? (string) $attributes['style']['typography']['lineHeight'] : '';

// ---------------------------------------------------------------------------
// 5. Scoped CSS assembly. uid is a CLASS (this block has anchor support — the
// element's `id` attribute stays free for the anchor/ToC target, matching
// sgs/quote/sgs/container).
// ---------------------------------------------------------------------------

$uid      = 'sgs-ilist-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-icon-list';
$icon_sel = $root_sel . ' .sgs-icon-list__icon';
$text_sel = $root_sel . ' .sgs-icon-list__text';
// A linked item's <a> sits inside the text span; the theme's link colour would otherwise win over the
// text colour the span inherits, so the link takes the same text-colour rules.
$text_link_sel = $text_sel . ' .sgs-icon-list__item-link';
// Heading id for FR-36-26a `aria-labelledby`. NOT derived from $uid: the uid
// is md5($attributes), so two blocks with byte-identical attributes share it —
// harmless for the class-scoped CSS (identical blocks want identical styling)
// but an INVALID duplicate DOM id, and it makes aria-labelledby ambiguous. A
// per-request unique id keeps the heading element's id and the wrapper's
// aria-labelledby consistent within THIS render while guaranteeing uniqueness
// on the page; the CSS selector below is class-based, so it is unaffected.
$heading_id         = wp_unique_id( 'sgs-ilist-heading-' );
$heading_sel        = $root_sel . ' .sgs-icon-list__heading';
$item_row_sel       = $root_sel . ' .sgs-icon-list__item';
$item_plain_row_sel = $item_row_sel . ':not(.sgs-icon-list__item--linked)';
// The hover shift of the item text (itemTextShiftHover, px). Only a list that sets it moves its text out from under the pointer, so
// only then are the hover colour and the link underline keyed on the row (the larger area the pointer is still on); a list with no
// shift keeps them on the text and the link, as before.
$sgs_ilist_text_shift = is_numeric( $attributes['itemTextShiftHover'] ?? null ) ? max( 0, min( 60, (int) $attributes['itemTextShiftHover'] ) ) : 0;

$scoped_css = array();

$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour'    => array(
			'base'           => 'borderColour',
			'gradient'       => 'borderColourGradient',
			'hover'          => 'borderColourHover',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);

// --- Heading + item + item text typography families (shared emitter,
// never a bespoke font-size control). Only set properties are emitted. ---
if ( function_exists( 'sgs_typography_css_rule' ) ) {
	$heading_typography_css = sgs_typography_css_rule( $attributes, 'heading', $heading_sel, '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $heading_typography_css ) {
		$scoped_css[] = $heading_typography_css;
	}
	$item_typography_css = sgs_typography_css_rule( $attributes, 'item', $item_row_sel, '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $item_typography_css ) {
		$scoped_css[] = $item_typography_css;
	}
	// The item decoration lands on the <li>; a linked item's <a> carries the
	// theme's own link underline, which a parent's `none` cannot remove. When
	// itemTextDecoration is set, the link takes the row's value; unset leaves
	// links with the theme's link style.
	if ( ! empty( $attributes['itemTextDecoration'] ) && empty( $attributes['linkUnderline'] ) ) {
		$scoped_css[] = $item_row_sel . ' .sgs-icon-list__item-link{text-decoration:inherit}';
	}
	// How the list's links are underlined; an explicit choice here replaces the row's inherited decoration and the
	// theme's site-wide link sweep (utilities.css), so one link never carries two. The doubled class outranks both.
	$sgs_ilist_link_underline = sgs_link_underline_css( $attributes, '', $root_sel . $root_sel, '', false, $sgs_ilist_text_shift > 0 ? $root_sel . $root_sel . ' .sgs-icon-list__item' : '' );
	if ( '' !== $sgs_ilist_link_underline ) {
		$scoped_css[] = $sgs_ilist_link_underline;
		if ( in_array( $attributes['linkUnderline'] ?? '', array( 'none', 'always', 'hover' ), true ) ) {
			$scoped_css[] = $root_sel . $root_sel . ' .sgs-icon-list__item-link{--sgs-sweep-thickness:0px;}';
		}
	}
	// The text span draws its words with its own default line height (style.css, zero specificity), so the row's
	// itemLineHeight never reached them: the row's strut took the set value and the words kept 1.5, which made every
	// row taller than the value says. A row line height that is set is inherited by the text span; textElLineHeight,
	// when set, replaces it (its rule comes after this one).
	$sgs_ilist_set        = static function ( $v ): bool {
		return is_array( $v ) ? array() !== array_filter( $v, static fn( $t ) => '' !== (string) $t && null !== $t ) : '' !== trim( (string) $v );
	};
	$sgs_ilist_row_lh_set = $sgs_ilist_set( $attributes['itemLineHeight'] ?? '' );
	if ( $sgs_ilist_row_lh_set && ! $sgs_ilist_set( $attributes['textElLineHeight'] ?? '' ) ) {
		$scoped_css[] = $text_sel . '{line-height:inherit;}';
	}
	$text_typography_css = sgs_typography_css_rule( $attributes, 'textEl', $text_sel, '', false, false, sgs_object_attr_keys( $block ) );
	if ( '' !== $text_typography_css ) {
		$scoped_css[] = $text_typography_css;
	}
}

// The optional per-item description line: its own colour and typography
// (`descriptionColour`, the `description*` TypographyControls set). style.css
// supplies the muted, smaller default in :where(), so these always win.
$description_sel    = $root_sel . ' .sgs-icon-list__description';
$description_colour = trim( (string) ( $attributes['descriptionColour'] ?? '' ) );
if ( '' !== $description_colour ) {
	$scoped_css[] = $description_sel . '{color:' . sgs_colour_value( $description_colour ) . ';}';
}
$description_typography_css = sgs_typography_css_rule( $attributes, 'description', $description_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $description_typography_css ) {
	$scoped_css[] = $description_typography_css;
}
// The size of a typed mark (a tick written as text): unset, it takes the row's text size.
$icon_typography_css = sgs_typography_css_rule( $attributes, 'icon', $icon_sel, '', false, false, sgs_object_attr_keys( $block ) );
if ( '' !== $icon_typography_css ) {
	$scoped_css[] = $icon_typography_css;
}

// --- Block-level DEFAULT icon/text colour — emitted ONCE, scoped, never
// inline on the repeated <li> elements. Every item inherits this unless it
// declares its own iconColour/iconColourGradient (step 7 below). Flat colour
// only here — gradient is resolved per-item in step 7, because the correct
// technique depends on each item's own icon source. ---
if ( $icon_colour ) {
	$scoped_css[] = "{$icon_sel}{color:" . sgs_colour_value( $icon_colour ) . ';}';
	if ( '' !== ( $attributes['iconColourHover'] ?? '' ) ) {
		$scoped_css[] = sgs_hover_state_rules( $icon_sel, 'color:' . sgs_colour_value( $attributes['iconColourHover'] ), ':focus-visible' );
	}
}
// --- Icon background circle — a filled circle behind every item's icon
// glyph (block-level only, matches the block-level icon colour above; no
// per-item override exists for this setting). Empty colour = no circle.
// In a circle an empty iconBoxSize resolves to 26px; with no circle a set iconBoxSize sizes the icon's
// box alone, and the glyph shrinks to fit it. ---
// A ring (iconBoxBorder*: width, style, colour, hover colour) draws round the same circle and, set alone, draws the circle
// without a fill. The shared border assembler paints it. An older save holds the ring width as one length: the assembler takes it as every side.
// A ring with no width draws nothing, whatever colour is set; no colour takes the icon's own (currentColor).
$icon_box_ring = sgs_border_element_decls(
	$attributes,
	'iconBox',
	$icon_sel,
	array(
		'colour'         => array(
			'base'  => 'iconBoxBorderColour',
			'hover' => 'iconBoxBorderColourHover',
		),
		'colour_default' => 'currentColor',
		'radius'         => false,
		'facts'          => true,
	)
);
$icon_box_has_ring = ! empty( $icon_box_ring['facts']['has_width'] );
// A circle is drawn for a fill at rest, a hover fill or a ring.
$icon_box_drawn = '' !== $icon_bg_colour || '' !== $icon_bg_hover || $icon_box_has_ring;
if ( $icon_box_drawn ) {
	$icon_box_size_value = '' !== $icon_box_size ? $icon_box_size : '26px';
	$icon_box_fill       = '' !== $icon_bg_colour ? 'background-color:' . sgs_colour_value( $icon_bg_colour ) . ';' : '';
	$icon_box_ring_css   = $icon_box_has_ring ? 'box-sizing:border-box;' . implode( ';', $icon_box_ring['base'] ) . ';' : '';
	$scoped_css[]        = "{$icon_sel}{{$icon_box_fill}border-radius:50%;width:{$icon_box_size_value};height:{$icon_box_size_value};{$icon_box_ring_css}}";
	if ( '' !== $icon_bg_hover ) {
		$scoped_css[] = sgs_hover_state_rules( $icon_sel, 'background-color:' . sgs_colour_value( $icon_bg_hover ), ':focus-visible' );
	}
	if ( $icon_box_has_ring ) {
		foreach ( array( 'tablet', 'mobile' ) as $icon_box_tier ) {
			if ( array() !== $icon_box_ring[ $icon_box_tier ] ) {
				$scoped_css[] = sgs_emit_tier_decls( $icon_sel, array( $icon_box_tier => $icon_box_ring[ $icon_box_tier ] ) );
			}
		}
		$scoped_css = array_merge( $scoped_css, $icon_box_ring['rules'] );
		if ( $icon_box_ring['hover'] ) {
			$scoped_css[] = sgs_hover_state_rules( $icon_sel, implode( ';', $icon_box_ring['hover'] ), ':focus-visible' );
		}
	}
} elseif ( '' !== $icon_box_size ) {
	$scoped_css[] = "{$icon_sel}{width:{$icon_box_size};height:{$icon_box_size};}";
	$scoped_css[] = "{$icon_sel} svg{max-width:100%;max-height:100%;}";
}
// --- Item horizontal padding (left and right): a scoped rule (0,3,0), so it wins over the :where() preset padding a
// container (the mega panel's columns preset) prints on its list items. Unset prints nothing. ---
if ( '' !== $item_padding_inline ) {
	$scoped_css[] = "{$item_row_sel}{padding-inline:{$item_padding_inline};}";
}
// --- Item vertical padding (top and bottom) — scoped to the item row, e.g.
// so a divided list gets breathing room. This block's own <style> is emitted after the compiled
// stylesheet so equal-or-greater specificity wins by source order (matches
// option-picker's precedent for overriding a static default). ---
if ( '' !== $item_padding_block ) {
	$scoped_css[] = "{$item_row_sel}{padding-block:{$item_padding_block};}";
}
// Text colour (flat-or-gradient, resting + hover) — scoped to the item text
// element, never the root <ul>, matching the block's declared css:color slot.
// sgs_text_colour_decl() is the primary primitive: unlike a bare `color:`
// declaration it handles a resolved gradient string (which a bare `color:`
// would emit as invalid CSS, silently dropped).
$sgs_ilist_text_normal_resolved = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColour'] ?? '' ),
	(string) ( $attributes['textColourGradient'] ?? '' )
);
$sgs_ilist_text_hover_resolved  = sgs_resolve_text_colour_or_gradient(
	(string) ( $attributes['textColourHover'] ?? '' ),
	(string) ( $attributes['textColourHoverGradient'] ?? '' )
);
$sgs_ilist_text_has_gradient    = false !== strpos( $sgs_ilist_text_normal_resolved . $sgs_ilist_text_hover_resolved, 'gradient(' );
$sgs_ilist_text_normal_decl     = sgs_text_colour_decl( $sgs_ilist_text_normal_resolved );
$sgs_ilist_text_hover_decl      = sgs_text_colour_decl( $sgs_ilist_text_hover_resolved );
if ( '' !== $sgs_ilist_text_normal_decl || '' !== $sgs_ilist_text_hover_decl ) {
	if ( $sgs_ilist_text_shift > 0 ) {
		// The text moves out from under the pointer, so the hover colour is keyed on the row (the shift's own hover area, padding
		// and gap included) and follows the row's keyboard focus.
		foreach ( array( $text_sel => ' .sgs-icon-list__text', $text_link_sel => ' .sgs-icon-list__text .sgs-icon-list__item-link' ) as $sgs_ilist_text_colour_sel => $sgs_ilist_text_hover_suffix ) {
			$scoped_css[] = sgs_emit_state_colour_css(
				$sgs_ilist_text_colour_sel,
				'' !== $sgs_ilist_text_normal_decl ? array( $sgs_ilist_text_normal_decl ) : array(),
				array()
			);
			if ( '' !== $sgs_ilist_text_hover_decl ) {
				$scoped_css[] = sgs_hover_state_rules( $item_row_sel, $sgs_ilist_text_hover_decl, ':focus-within', $sgs_ilist_text_hover_suffix );
			}
		}
	} else {
		foreach ( array( $text_sel, $text_link_sel ) as $sgs_ilist_text_colour_sel ) {
			$scoped_css[] = sgs_emit_state_colour_css(
				$sgs_ilist_text_colour_sel,
				'' !== $sgs_ilist_text_normal_decl ? array( $sgs_ilist_text_normal_decl ) : array(),
				'' !== $sgs_ilist_text_hover_decl ? array( $sgs_ilist_text_hover_decl ) : array()
			);
		}
		// A plain row's words take the hover colour while the pointer is anywhere on the row, the area the stylesheet's own
		// default covers; a linked row follows its link.
		if ( '' !== $sgs_ilist_text_hover_decl ) {
			$scoped_css[] = sgs_hover_state_rules( $item_plain_row_sel, $sgs_ilist_text_hover_decl, ':focus-within', ' .sgs-icon-list__text' );
		}
	}
}
// Gradient companion rule — a no-op for a flat colour, MANDATORY beside
// sgs_text_colour_decl(): its gradient branch has no @supports fallback of
// its own.

$sgs_ilist_text_grad_css = sgs_text_colour_gradient_fallback_rule( $text_sel, $sgs_ilist_text_normal_resolved )
	. sgs_text_colour_gradient_fallback_rule( $text_link_sel, $sgs_ilist_text_normal_resolved );
if ( '' !== $sgs_ilist_text_grad_css ) {
	$scoped_css[] = $sgs_ilist_text_grad_css;
}
if ( '' !== $sgs_ilist_text_hover_resolved && $sgs_ilist_text_hover_resolved !== $sgs_ilist_text_normal_resolved ) {
	if ( $sgs_ilist_text_shift > 0 ) {
		$sgs_ilist_text_grad_hover_css = sgs_hover_media_wrap(
			sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $item_row_sel . ':hover .sgs-icon-list__text', $sgs_ilist_text_hover_resolved )
			. sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $item_row_sel . ':hover .sgs-icon-list__text .sgs-icon-list__item-link', $sgs_ilist_text_hover_resolved )
		) . sgs_text_colour_gradient_fallback_rule( $item_row_sel . ':has(:focus-visible) .sgs-icon-list__text', $sgs_ilist_text_hover_resolved )
			. sgs_text_colour_gradient_fallback_rule( $item_row_sel . ':has(:focus-visible) .sgs-icon-list__text .sgs-icon-list__item-link', $sgs_ilist_text_hover_resolved );
	} else {
		$sgs_ilist_text_grad_hover_css = sgs_hover_media_wrap(
			sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $text_sel . ':hover', $sgs_ilist_text_hover_resolved )
			. sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $text_link_sel . ':hover', $sgs_ilist_text_hover_resolved )
			. sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $item_plain_row_sel . ':hover .sgs-icon-list__text', $sgs_ilist_text_hover_resolved )
		) . sgs_text_colour_gradient_fallback_rule( $text_sel . ':focus-visible', $sgs_ilist_text_hover_resolved )
			. sgs_text_colour_gradient_fallback_rule( $text_link_sel . ':focus-visible', $sgs_ilist_text_hover_resolved );
	}
	if ( '' !== $sgs_ilist_text_grad_hover_css ) {
		$scoped_css[] = $sgs_ilist_text_grad_hover_css;
	}
}

// --- WP typography support (fontSize/lineHeight) — scoped onto the text
// selector (matches the block's declared `selectors.typography`). ---

$typography_args = array();
if ( '' !== $style_font_size ) {
	$typography_args['fontSize'] = $style_font_size;
}
if ( '' !== $style_line_height ) {
	$typography_args['lineHeight'] = $style_line_height;
}
if ( ! empty( $typography_args ) ) {
	$typography_scoped_styles = wp_style_engine_get_styles(
		array( 'typography' => $typography_args ),
		array( 'selector' => $text_sel )
	);
	if ( ! empty( $typography_scoped_styles['css'] ) ) {
		$scoped_css[] = $typography_scoped_styles['css'];
	}
}

// --- Background fill (flat-or-gradient, resting + hover) — scoped onto the
// root. Owned by the shared fill emitter, NOT by the style engine and NOT by
// supports.color: this block's background is block-private (see the note at
// the colour reads above). Safe on the root here because the text gradient
// above clips to $text_sel, a DIFFERENT element, so background-clip:text can
// never eat this paint. ---
$sgs_ilist_fill_css = sgs_fill_states_css(
	$root_sel,
	$attributes,
	array(
		'base'           => 'backgroundColour',
		'hover'          => 'backgroundColourHover',
		'gradient'       => 'backgroundColourGradient',
		'hover_gradient' => 'backgroundColourHoverGradient',
	)
);
if ( '' !== $sgs_ilist_fill_css ) {
	$scoped_css[] = $sgs_ilist_fill_css;
}

// --- Base spacing (padding/margin) + border-radius — WP-native style.*
// objects, skip-serialised, emitted scoped via the stable core style engine
// (exactly how WP core outputs `layout` support). ---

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

// --- Border (width, style, colour, gradient ring, radius at three tiers)
// through the shared assembler. ---
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
$scoped_css = array_merge( $scoped_css, $border['rules'] );
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}

// --- Responsive padding/margin/border-radius tiers — box objects, longhands for
// the set sides and corners only, scoped @media on the SAME root selector (contract §B2: tablet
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

// --- Icon-to-text gap on each item row, per device: a spacing preset slug or a
// custom length per tier. The root's own `gap` is the space BETWEEN items. ---
$item_gap_tiers = sgs_responsive_normalise_object( $attributes['itemGap'] ?? null );
foreach ( array(
	'desktop' => '',
	'tablet'  => SGS_Breakpoints::media( 'tablet' ),
	'mobile'  => SGS_Breakpoints::media( 'mobile' ),
) as $item_gap_tier => $item_gap_media ) {
	$item_gap_val = sgs_css_length_value( $item_gap_tiers[ $item_gap_tier ] ?? '' );
	if ( '' === $item_gap_val ) {
		continue;
	}
	$item_gap_rule = "{$item_row_sel}{gap:{$item_gap_val};}";
	$scoped_css[]  = '' === $item_gap_media ? $item_gap_rule : $item_gap_media . '{' . $item_gap_rule . '}';
}

// ---------------------------------------------------------------------------
// 6. Build the root element's classes + attributes.
//
// uid is a CLASS (contract §B3 anchor-bearing rule) — the element's `id`
// attribute stays free for the anchor. is-style-* / align* classes are
// merged in automatically by get_block_wrapper_attributes() via the block's
// className attribute. NO style is passed at all — the root carries neither
// CSS property declarations (contract §A) nor custom-property values: the
// gap var lives in the scoped <style> above.
// ---------------------------------------------------------------------------

// $list_visual_classes carries the LAYOUT classes (list-style/flex/gap in
// style.css) — always present on the `<ul>`/`<ol>` itself, whether or not it
// is also the wp-block root. $wrapper_only_classes carries the uid + WP
// preset colour classes and is added ONLY to whichever element ends up being
// the wp-block root (the list itself when there is no heading; the wrapping
// `<div>` when there is — see step 8).
$list_visual_classes  = 'sgs-icon-list sgs-icon-list--icon-' . esc_attr( $icon_size ) . ' sgs-icon-list--marker-' . esc_attr( $marker_type );
// Round dot marker: a bullet list with a marker size paints its own CSS dot instead of the browser's disc.
$marker_dot_size   = 'bullet' === $marker_type ? sgs_css_single_length_value( $attributes['markerSize'] ?? '' ) : '';
$marker_dot_offset = sgs_css_single_length_value( $attributes['markerOffset'] ?? '' );
if ( '' !== $marker_dot_size ) {
	$list_visual_classes .= ' sgs-icon-list--marker-dot';
	if ( 'center' === ( $attributes['markerAlign'] ?? '' ) ) {
		$list_visual_classes .= ' sgs-icon-list--dot-centred';
	}
}
if ( $sgs_ilist_num_drawn ) {
	$list_visual_classes .= ' sgs-icon-list--number-drawn';
}
// Markers level with the first line of text (style.css); a list whose icons are not drawn in a circle makes each icon box
// one text line tall, from the row's and the words' own size and line height.
if ( 'first-line' === ( $attributes['markerAlign'] ?? '' ) ) {
	$list_visual_classes .= ' sgs-icon-list--first-line';
	if ( ! $icon_box_drawn ) {
		$list_visual_classes .= ' sgs-icon-list--line-icons';
		foreach ( array( 'item', 'textEl' ) as $sgs_ilist_strut_prefix ) {
			$scoped_css[] = sgs_typography_css_rule( $attributes, $sgs_ilist_strut_prefix, $icon_sel . '::before', '', false, false, sgs_object_attr_keys( $block ), array(), array( 'FontSize', 'LineHeight' ) );
		}
	}
}
$wrapper_only_classes = $uid;

// Spec 32 FR-32-1/FR-32-4 (enforced by
// scripts/no-inline/check-no-inline.py): even a custom-property VALUE never
// rides the inline style attribute — the gap var is emitted into the block's
// own scoped <style> rule instead. Each device's value is validated here; a device that sets none takes the one above it
// through the cascade. The list's `gap` reads the var (style.css), so a "row column" pair sets both axes; the row axis also
// rides `--sgs-icon-list-row-gap` (a custom-property value, never a declaration of the list's own look), at every device
// once any device holds a pair, so the lines between rows centre in the row gap and a single-length device resets it.
$sgs_ilist_gap_values  = array();
$sgs_ilist_gap_is_pair = false;
foreach ( array( 'desktop', 'tablet', 'mobile' ) as $sgs_ilist_gap_tier ) {
	$sgs_ilist_gap_val = sgs_css_length_value( $sgs_ilist_gap_tiers[ $sgs_ilist_gap_tier ] ?? '' );
	if ( '' === $sgs_ilist_gap_val ) {
		continue;
	}
	$sgs_ilist_gap_values[ $sgs_ilist_gap_tier ] = $sgs_ilist_gap_val;
	$sgs_ilist_gap_is_pair                       = $sgs_ilist_gap_is_pair || sgs_separators_gap_axis( $sgs_ilist_gap_val, 'row' ) !== sgs_separators_gap_axis( $sgs_ilist_gap_val, 'column' );
}
$sgs_ilist_row_gap_set = $sgs_ilist_gap_is_pair;
foreach ( $sgs_ilist_gap_values as $sgs_ilist_gap_tier => $sgs_ilist_gap_val ) {
	$sgs_ilist_gap_decl = '--sgs-icon-list-gap:' . $sgs_ilist_gap_val . ';';
	if ( $sgs_ilist_gap_is_pair ) {
		$sgs_ilist_gap_decl .= '--sgs-icon-list-row-gap:' . sgs_separators_gap_axis( $sgs_ilist_gap_val, 'row' ) . ';';
	}
	$sgs_ilist_gap_rule = $root_sel . '{' . $sgs_ilist_gap_decl . '}';
	$scoped_css[]       = 'desktop' === $sgs_ilist_gap_tier ? $sgs_ilist_gap_rule : SGS_Breakpoints::media( $sgs_ilist_gap_tier ) . '{' . $sgs_ilist_gap_rule . '}';
}

// Enqueue Dashicons on the frontend only when a dashicon can actually render
// (marker types other than icon/emoji never render the icon span at all).
$uses_dashicon = false;
if ( in_array( $marker_type, array( 'icon', 'emoji' ), true ) ) {
	$uses_dashicon = 'dashicon' === $default_source;
	foreach ( $items as $maybe_dashicon ) {
		if ( ( $maybe_dashicon['iconSource'] ?? '' ) === 'dashicon' ) {
			$uses_dashicon = true;
			break;
		}
	}
}
if ( $uses_dashicon ) {
	wp_enqueue_style( 'dashicons' );
}

// ---------------------------------------------------------------------------
// 7. Build each item's markup. NO inline style on the icon/text spans — the
// shared colour rules live in the scoped <style> above (step 5). The marker
// itself (icon span, or nothing for bullet/numbered/none) is built by the
// ONE shared helper, sgs_list_marker_render() (includes/helpers-list-markers.php).
// ---------------------------------------------------------------------------

$render_marker_icon = in_array( $marker_type, array( 'icon', 'emoji' ), true );

// Wave 3C U-6 + U-7: sibling dim, the label roll and the numbered list's number style. The
// list is the root element or sits inside a wrapper, so it is matched both ways.
$sgs_ilist_roll     = sgs_label_roll_value( $attributes['labelRoll'] ?? '' );
// A link with motion of its own draws its words in a span, which takes the link's movement (style.css).
$sgs_ilist_link_words = empty( $attributes['sgsMotion']['elements']['item-link'] ) ? '%s' : '<span class="sgs-icon-list__link-words">%s</span>';
$sgs_ilist_list_sel = ':is(' . $root_sel . '.sgs-icon-list, ' . $root_sel . ' .sgs-icon-list)';
// Lines between the items: the shared Separators setting, drawn by the items
// (includes/helpers-separators-line-css.php). Rows only; `edges` boxes the list.
// A dot list paints its round dot on the item's ::before, so the row divider moves to the item's ::after: on ::before the
// divider would be the top border of the circle, where it is invisible.
$sgs_ilist_separators_list = array(
	'list'      => $sgs_ilist_list_sel,
	'layout'    => 'line',
	'item'      => $sgs_ilist_list_sel . ' > .sgs-icon-list__item',
	'direction' => 'column',
	'gap_expr'  => array( 'row' => $sgs_ilist_row_gap_set ? 'var(--sgs-icon-list-row-gap, var(--sgs-icon-list-gap, var(--wp--preset--spacing--20)))' : 'var(--sgs-icon-list-gap, var(--wp--preset--spacing--20))' ),
);
if ( '' !== $marker_dot_size || $sgs_ilist_num_drawn ) {
	$sgs_ilist_separators_list['pseudo'] = '::after';
}
$scoped_css[] = sgs_separators_css(
	$attributes['separators'] ?? array(),
	$sgs_ilist_separators_list,
	sgs_separators_caps( 'sgs/icon-list' )
);
if ( '' !== $marker_dot_size ) {
	// A dot list's text is a block, so a row is the item padding plus the text's own lines, as the draft's block-level item text
	// is (an inline span leaves the item's own line height as a strut, taller than the text). Printed before the hover shift's
	// inline-block, which the shift needs and so keeps.
	$scoped_css[] = $text_sel . '{display:block;}';
}
$scoped_css[] = sgs_sibling_dim_css( $sgs_ilist_list_sel, '.sgs-icon-list__item', ' :is(.sgs-icon-list__text, .sgs-icon-list__item-link)', $attributes );
$scoped_css[] = sgs_label_roll_css( $root_sel, ' .sgs-icon-list__item', '', $attributes );
if ( $sgs_ilist_text_shift > 0 ) {
	// The text slides toward the inline end while the marker stays put (the other way in a right-to-left list); the
	// shared item-motion pair times it. The span is inline-block so a transform applies in every marker variant.
	$sgs_ilist_shift_to  = $item_row_sel . ':hover .sgs-icon-list__text';
	$sgs_ilist_shift_foc = $item_row_sel . ':has(:focus-visible) .sgs-icon-list__text';
	$scoped_css[]        = "{$text_sel}{display:inline-block;transition:transform " . sgs_item_motion_transition( $attributes ) . ';}';
	$scoped_css[]        = sgs_hover_media_wrap( SGS_HOVER_NOT_TOUCH . ' ' . $sgs_ilist_shift_to . '{transform:translateX(' . $sgs_ilist_text_shift . 'px);}' . SGS_HOVER_NOT_TOUCH . ' ' . $item_row_sel . ':hover:dir(rtl) .sgs-icon-list__text{transform:translateX(-' . $sgs_ilist_text_shift . 'px);}' );
	if ( ! sgs_focus_rests_active() ) {
		$scoped_css[] = $sgs_ilist_shift_foc . '{transform:translateX(' . $sgs_ilist_text_shift . 'px);}';
		$scoped_css[] = $item_row_sel . ':has(:focus-visible):dir(rtl) .sgs-icon-list__text{transform:translateX(-' . $sgs_ilist_text_shift . 'px);}';
	}
	// A linked row moves its words by margin: a transform would make the text the containing block of the link's covering
	// ::after, and the marker would drop out of the link while the row is hovered. Equal and opposite margins keep the width.
	$sgs_ilist_linked_sel = $item_row_sel . '.sgs-icon-list__item--linked';
	$sgs_ilist_slide      = static function ( string $selector, int $px ): string {
		return "{$selector}{transform:none;margin-left:{$px}px;margin-right:" . ( -$px ) . 'px;}';
	};
	$scoped_css[]         = "{$sgs_ilist_linked_sel} .sgs-icon-list__text{transition:margin " . sgs_item_motion_transition( $attributes ) . ';}';
	$scoped_css[]         = sgs_hover_media_wrap( $sgs_ilist_slide( SGS_HOVER_NOT_TOUCH . ' ' . $sgs_ilist_linked_sel . ':hover .sgs-icon-list__text', $sgs_ilist_text_shift ) . $sgs_ilist_slide( SGS_HOVER_NOT_TOUCH . ' ' . $sgs_ilist_linked_sel . ':hover:dir(rtl) .sgs-icon-list__text', -$sgs_ilist_text_shift ) );
	if ( ! sgs_focus_rests_active() ) {
		$scoped_css[] = $sgs_ilist_slide( $sgs_ilist_linked_sel . ':has(:focus-visible) .sgs-icon-list__text', $sgs_ilist_text_shift ) . $sgs_ilist_slide( $sgs_ilist_linked_sel . ':has(:focus-visible):dir(rtl) .sgs-icon-list__text', -$sgs_ilist_text_shift );
	}
	$scoped_css[] = "@media (prefers-reduced-motion: reduce){{$sgs_ilist_linked_sel} .sgs-icon-list__text{transition:none;margin-left:0 !important;margin-right:0 !important;}}";
	$scoped_css[] = '@media (prefers-reduced-motion: reduce){' . $text_sel . '{transition:none;}' . $sgs_ilist_shift_to . ',' . $sgs_ilist_shift_foc . ',' . $item_row_sel . ':hover:dir(rtl) .sgs-icon-list__text,' . $item_row_sel . ':has(:focus-visible):dir(rtl) .sgs-icon-list__text{transform:none;}}';
}
if ( 'numbered' === $marker_type ) {
	$sgs_ilist_num_decls = array( 'color:var(--sgs-list-marker-colour, ' . ( '' !== trim( (string) ( $attributes['numberColour'] ?? '' ) ) ? sgs_colour_value( $attributes['numberColour'] ) : 'currentColor' ) . ')' );
	$sgs_ilist_num_size  = sgs_css_single_length_value( $attributes['numberFontSize'] ?? '' );
	if ( '' !== $sgs_ilist_num_size ) {
		$sgs_ilist_num_decls[] = 'font-size:' . $sgs_ilist_num_size;
	}
	$sgs_ilist_num_weight = (string) ( $attributes['numberFontWeight'] ?? '' );
	if ( preg_match( '/^[1-9]00$|^(normal|bold)$/', $sgs_ilist_num_weight ) ) {
		$sgs_ilist_num_decls[] = 'font-weight:' . $sgs_ilist_num_weight;
	}
	// The list type belongs to the browser's own number: a drawn number keeps the list unstyled, so it shows once.
	if ( ! $sgs_ilist_num_drawn && 'decimal-leading-zero' === ( $attributes['numberFormat'] ?? '' ) ) {
		$scoped_css[] = $sgs_ilist_list_sel . '{list-style-type:decimal-leading-zero;}';
	}
	$sgs_ilist_num_sel = $sgs_ilist_list_sel . ' > .sgs-icon-list__item' . ( $sgs_ilist_num_drawn ? '::before' : '::marker' );
	if ( $sgs_ilist_num_drawn ) {
		$sgs_ilist_num_decls[] = 'content:counter(list-item' . ( 'decimal-leading-zero' === ( $attributes['numberFormat'] ?? '' ) ? ',decimal-leading-zero' : '' ) . ')' . ( '' !== $sgs_ilist_num_suffix ? ' "' . addcslashes( $sgs_ilist_num_suffix, '"\\' ) . '"' : '' );
	}
	$scoped_css[] = $sgs_ilist_num_sel . '{' . implode( ';', $sgs_ilist_num_decls ) . ';}';
	if ( array() !== $sgs_ilist_num_gap ) {
		// Each device's length is already checked above.
		$scoped_css[] = sgs_emit_responsive_css(
			$sgs_ilist_num_sel,
			array(
				array(
					'value'     => $sgs_ilist_num_gap,
					'css'       => 'margin-inline-end',
					'transform' => 'strval',
				),
			)
		);
	}
	$scoped_css[] = sgs_typography_css_rule( $attributes, 'number', $sgs_ilist_num_sel, '', false, false, array(), array(), array( 'FontFamily' ) );
}
if ( '' !== $marker_dot_size ) {
	$marker_dot_offset = '' !== $marker_dot_offset ? $marker_dot_offset : '1.25em';
	$marker_dot_offset = '0' === $marker_dot_offset ? '0px' : $marker_dot_offset; // A bare 0 makes a calc() invalid.
	$marker_dot_colour = '' !== trim( (string) $icon_colour ) ? sgs_colour_value( $icon_colour ) : 'currentColor';
	// Each item is a row of two columns, the dot then the text, laid out by style.css (no gap setting reaches it: the offset is the
	// whole distance to the text). The dot's block margins make it one line tall, so it centres on the text's first line whatever
	// the row's own height; its end margin puts the text at the offset.
	$scoped_css[] = $sgs_ilist_list_sel . ' > .sgs-icon-list__item{gap:0;}';
	$scoped_css[] = $sgs_ilist_list_sel . ' > .sgs-icon-list__item::before{width:' . $marker_dot_size . ';height:' . $marker_dot_size . ';background-color:' . $marker_dot_colour . ';margin-block:calc((1lh - ' . $marker_dot_size . ') / 2);margin-inline-end:max(0px, calc(' . $marker_dot_offset . ' - ' . $marker_dot_size . '));}';
}
// List columns, per device: the shared responsive emitter prints grid-template-columns (and display:grid) on the list.
if ( ! empty( $attributes['listColumns'] ) && is_array( $attributes['listColumns'] ) ) {
	$sgs_ilist_columns_tiers = sgs_responsive_normalise_object( $attributes['listColumns'] );
	$scoped_css[]            = sgs_emit_responsive_css(
		$sgs_ilist_list_sel,
		array(
			array(
				'value'     => $sgs_ilist_columns_tiers,
				'css'       => 'display',
				'cast'      => 'int',
				'transform' => static function ( $count ): string {
					return (int) $count > 0 ? 'grid' : '';
				},
			),
			array(
				'value'     => $sgs_ilist_columns_tiers,
				'css'       => 'grid-template-columns',
				'cast'      => 'int',
				'transform' => static function ( $count ): string {
					$count = (int) $count;
					return $count > 0 ? 'repeat(' . min( $count, 12 ) . ',minmax(0,1fr))' : '';
				},
			),
		)
	);
}
// Per-item colour/gradient — each item resolves its OWN colour
// and gradient (falling back to the block-level default when unset), and its
// OWN icon source decides the gradient TECHNIQUE via sgs_icon_gradient_css().
// Unlike flat colour (currentColor inheritance works identically regardless
// of source), a gradient def gets a per-item unique id, so no dedupe/inject-
// once logic is needed — every item that resolves a non-empty gradient gets
// its own <defs> and its own :nth-child(N)-scoped rule.
$sgs_icon_list_item_idx = 0;

// $resolved_items (step 0/3 above) is the SAME shape for both sources —
// typed items keep their optional iconSource/iconName/newTab keys, menu
// items carry only text/url. Iterating one array means BOTH sources render
// through this one loop (real <li><a> for menu-bound lists, per FR-36-26a).
$items_html = '';
foreach ( $resolved_items as $item ) {
	++$sgs_icon_list_item_idx;
	$marker_html = '';
	if ( $render_marker_icon ) {
		// Resolve the item's icon source + name (items may store `{icon: slug}`).
		if ( ! empty( $item['iconSource'] ) ) {
			$item_source = $item['iconSource'];
			$item_name   = $item['iconName'] ?? $default_icon;
		} elseif ( ! empty( $item['icon'] ) ) {
			$item_source = 'lucide';
			$item_name   = $icon_map[ $item['icon'] ] ?? $item['icon'];
		} else {
			$item_source = $default_source;
			$item_name   = $default_icon;
		}
		$svg = $render_icon( $item_source, $item_name );

		// Per-item colour override + per-item gradient resolution — BOTH
		// states, via the shared sgs_icon_gradient_states_css() composer.
		// Block-level hover-flat already cascades onto every item via the
		// shared $icon_sel rule below (step 5), so a per-item hover-flat
		// rule is only needed when the ITEM sets its own hover colour.
		$item_has_own_colour       = isset( $item['iconColour'] ) && '' !== $item['iconColour'];
		$item_icon_colour          = $item_has_own_colour ? $item['iconColour'] : $icon_colour;
		$item_has_own_colour_hover = isset( $item['iconColourHover'] ) && '' !== $item['iconColourHover'];
		$item_icon_colour_hover    = $item_has_own_colour_hover ? $item['iconColourHover'] : ( $attributes['iconColourHover'] ?? '' );
		$item_icon_gradient        = ( isset( $item['iconColourGradient'] ) && '' !== $item['iconColourGradient'] )
			? $item['iconColourGradient']
			: $icon_colour_gradient;
		$item_icon_gradient_hover  = ( isset( $item['iconColourGradientHover'] ) && '' !== $item['iconColourGradientHover'] )
			? $item['iconColourGradientHover']
			: $icon_colour_hover_gradient;
		$item_sel                  = "{$root_sel} .sgs-icon-list__item:nth-child({$sgs_icon_list_item_idx}) .sgs-icon-list__icon";
		$item_grad_selector        = in_array( $item_source, array( 'dashicon', 'emoji' ), true ) ? $item_sel : "{$item_sel} svg";
		$item_grad                 = sgs_icon_gradient_states_css( $item_source, $item_icon_gradient, $item_icon_gradient_hover, $uid . '-ig-' . $sgs_icon_list_item_idx, $item_grad_selector, $item_sel, $item_grad_selector === $item_sel ? '' : ' svg' );
		$svg                       = sgs_svg_inject_defs( $svg, $item_grad['defs_base'] );
		$svg                       = sgs_svg_inject_defs( $svg, $item_grad['defs_hover'] );
		if ( $item_grad['css'] ) {
			$scoped_css = array_merge( $scoped_css, $item_grad['css'] );
		} else {
			if ( $item_has_own_colour ) {
				$scoped_css[] = "{$item_sel}{color:" . sgs_colour_value( $item_icon_colour ) . ';}';
			}
			if ( $item_has_own_colour_hover ) {
				$scoped_css[] = sgs_hover_state_rules( $item_sel, 'color:' . sgs_colour_value( $item_icon_colour_hover ), ':focus-visible' );
			}
		}
		// This item's own background circle, over the block-level one. With no block circle it draws the circle too.
		$item_icon_bg = isset( $item['iconBackgroundColour'] ) && is_string( $item['iconBackgroundColour'] ) ? trim( $item['iconBackgroundColour'] ) : '';
		if ( '' !== $item_icon_bg ) {
			$item_icon_bg_decl = 'background-color:' . sgs_colour_value( $item_icon_bg ) . ';';
			if ( ! $icon_box_drawn ) {
				$item_icon_box      = '' !== $icon_box_size ? $icon_box_size : '26px';
				$item_icon_bg_decl .= "border-radius:50%;width:{$item_icon_box};height:{$item_icon_box};";
			}
			$scoped_css[] = "{$item_sel}{{$item_icon_bg_decl}}";
			// The item's own fill outranks the block's hover rule, so the hover fill is repeated at the item's selector.
			if ( '' !== $icon_bg_hover ) {
				$scoped_css[] = sgs_hover_state_rules( $item_sel, 'background-color:' . sgs_colour_value( $icon_bg_hover ), ':focus-visible' );
			}
		}
		$marker_html = sgs_list_marker_render( $marker_type, $svg );
	}

	// Per-item text colour: this item's words (the text span and its link) take it at rest, over the block-level textColour.
	// :where() keeps the item step at no specificity, so the rule ties the block-level text rule (later in source, so it wins)
	// and stays below the hover and focus rules, which name the state too.
	$item_text_colour = isset( $item['textColour'] ) && is_string( $item['textColour'] ) ? trim( $item['textColour'] ) : '';
	if ( '' !== $item_text_colour ) {
		$item_text_sel = "{$root_sel} :where(.sgs-icon-list__item:nth-child({$sgs_icon_list_item_idx}))";
		$item_text_val = sgs_colour_value( $item_text_colour );
		if ( '' !== $item_text_val ) {
			$scoped_css[] = "{$item_text_sel} .sgs-icon-list__text,{$item_text_sel} .sgs-icon-list__text .sgs-icon-list__item-link{color:{$item_text_val};}";
		}
	}

	// Per-item text hover colour, over the block-level textColourHover, on the same states and the same hover area as that
	// one: the row where the hover shift moves the text or the row has no link, else the text and its link. The item is named
	// without :where(), so these rules outrank the block-level hover rules. A block-level gradient is cleared so it cannot show through.
	$item_text_hover = isset( $item['textColourHover'] ) && is_string( $item['textColourHover'] ) ? sgs_colour_value( trim( $item['textColourHover'] ) ) : '';
	if ( '' !== $item_text_hover ) {
		$item_hover_row  = "{$item_row_sel}:nth-child({$sgs_icon_list_item_idx})";
		$item_hover_decl = 'color:' . $item_text_hover . ( $sgs_ilist_text_has_gradient ? ';background-image:none' : '' );
		if ( $sgs_ilist_text_shift > 0 ) {
			foreach ( array( ' .sgs-icon-list__text', ' .sgs-icon-list__text .sgs-icon-list__item-link' ) as $item_hover_suffix ) {
				$scoped_css[] = sgs_hover_state_rules( $item_hover_row, $item_hover_decl, ':focus-within', $item_hover_suffix );
			}
		} else {
			$scoped_css[] = sgs_hover_state_rules( "{$item_hover_row} .sgs-icon-list__text,{$item_hover_row} .sgs-icon-list__text .sgs-icon-list__item-link", $item_hover_decl, ':focus-visible' );
			if ( '' === esc_url( $item['url'] ?? '' ) ) {
				$scoped_css[] = sgs_hover_state_rules( $item_hover_row, $item_hover_decl, ':focus-within', ' .sgs-icon-list__text' );
			}
		}
	}

	$item_text = $item['text'] ?? '';
	$item_url  = isset( $item['url'] ) ? esc_url( $item['url'] ) : '';
	// Optional second line. Inside the link when the item links, so the whole
	// row stays one click target. The leading space keeps the words apart in the
	// accessible name ("Our story Where we started"); the span is a block, so
	// the space paints nothing.
	$item_description      = trim( (string) ( $item['description'] ?? '' ) );
	$item_description_html = '' !== $item_description
		? ' <span class="sgs-icon-list__description">' . esc_html( $item_description ) . '</span>'
		: '';

	// Wrap text in <a> when a per-item URL is provided. `data-sgs-nav-path`
	// mirrors nav-bar-menu/view.js's contract exactly (FR-36-26a rule 2):
	// aria-current is computed CLIENT-SIDE only — a server-baked value would
	// be cached by LiteSpeed and served to every visitor on every page
	// (FR-36-11). Emitted for ANY item with a url, not just landmark items —
	// the FR-36-26a table's aria-current column applies whenever items carry
	// urls, independent of whether a <nav> wrapper is also rendered.
	if ( $item_url ) {
		// The text goes INSIDE this item's own <a>, so a stray <a> pasted into
		// the text field would nest anchors — invalid HTML and a broken focus
		// target. Allow inline formatting but strip anchors for the linked case.
		$linked_allowed = wp_kses_allowed_html( 'post' );
		unset( $linked_allowed['a'] );
		// A tel: or mailto: link hands off to the phone or mail app, so a new tab (a stale `newTab` left from an item's typed
		// past) is never opened for it.
		$item_new_tab = ! empty( $item['newTab'] ) && ! preg_match( '/^(?:tel|mailto):/i', $item_url );
		$text_content = sprintf(
			'<a href="%s" class="sgs-icon-list__item-link" data-sgs-nav-path="%s"%s>%s</a>',
			$item_url,
			esc_attr( wp_parse_url( $item_url, PHP_URL_PATH ) ?? '' ),
			( $item_new_tab ? ' target="_blank" rel="noopener noreferrer"' : '' ) . sgs_link_source_attrs_html( is_string( $item['linkSource'] ?? null ) ? $item['linkSource'] : '' ),
			// The label roll (M-25) wraps the text INSIDE the link, so the link
			// stays the one focus target; unchanged when the roll is off.
			sprintf( $sgs_ilist_link_words, sgs_label_roll_wrap_html( wp_kses( $item_text, $linked_allowed ), $sgs_ilist_roll ) . $item_description_html )
		);
	} else {
		$text_content = sgs_label_roll_wrap_html( wp_kses_post( $item_text ), $sgs_ilist_roll ) . $item_description_html;
	}

	$items_html .= sprintf(
		'<li class="sgs-icon-list__item%s">%s<span class="sgs-icon-list__text">%s</span></li>',
		$item_url ? ' sgs-icon-list__item--linked' : '',
		$marker_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by sgs_list_marker_render() from $render_icon()/esc_html output.
		$text_content // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	);
}

// ---------------------------------------------------------------------------
// 8. Render. Root element depends on the heading + FR-36-26a landmark
// contract:
// - no heading, no landmark → root = the <ul>/<ol> itself (no wrapper
// markup).
// - heading and/or landmark → a wrapping element becomes the wp-block
// root: `<nav>` when $render_landmark is true (menu-bound, always; typed
// only when the operator opted in AND items carry urls — rule 3, never
// automatic), else a plain `<div>`. The `<nav>` carries
// `aria-labelledby` pointing at the rendered heading's id — the visible
// heading becomes the landmark's accessible name (rule 1), so unique
// landmark names hold by construction. No aria-labelledby is added when
// no heading is rendered (nothing for it to point at).
// ---------------------------------------------------------------------------

$needs_wrapper = ( '' !== $heading_text ) || $render_landmark;
$wrapper_tag   = $render_landmark ? 'nav' : 'div';

// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $wrapper_attributes from WP core; $items_html/$heading_html built with esc_url/wp_kses_post/esc_attr above; $scoped_css pre-sanitised (sgs_css_length_value()/sgs_css_keyword_sanitise()/allowlists/wp_style_engine_get_styles/sgs_colour_value/sgs_typography_css_rule) + wrapped in wp_strip_all_tags.
if ( $scoped_css ) {
	// A linked row's link covers its marker, so the icon never takes the pointer itself: a linked row's hover, touch press
	// and keyboard focus count as the icon's own, at the same specificity.
	$sgs_ilist_css = preg_replace_callback(
		'/(\.sgs-icon-list__icon(?::not\(\.sgs-b-t\))*)(:hover|:focus-visible|\.sgs-pressed)(?![\w-])/',
		static function ( array $m ): string {
			$row = ':focus-visible' === $m[2] ? ':has(:focus-visible)' : $m[2];
			return $m[1] . ':is(' . $m[2] . ',:where(.sgs-icon-list__item--linked' . $row . ') *)';
		},
		implode( '', $scoped_css )
	);
	echo '<style>' . wp_strip_all_tags( $sgs_ilist_css ) . '</style>';
}

if ( $needs_wrapper ) {
	$wrapper_extra_attrs = array();
	// aria-labelledby belongs on the landmark ONLY (FR-36-26a: "when <nav>").
	// A plain <div> wrapper has no ARIA role, so labelling it names nothing and
	// is a spec deviation. $render_landmark already implies a non-empty heading
	// (see the landmark gate above), so a named landmark always resolves.
	if ( $render_landmark && '' !== $heading_text ) {
		$wrapper_extra_attrs['aria-labelledby'] = $heading_id;
	}
	$wrapper_attributes = get_block_wrapper_attributes(
		array_merge(
			array(
				'class' => $wrapper_only_classes,
			),
			$wrapper_extra_attrs
		)
	);
	$heading_html       = '' !== $heading_text ? sprintf(
		'<%1$s id="%2$s" class="sgs-icon-list__heading">%3$s</%1$s>',
		esc_attr( $heading_level ),
		esc_attr( $heading_id ),
		sgs_rich_text_kses( $heading_text )
	) : '';
	printf(
		'<%1$s %2$s>%3$s<%4$s class="%5$s">%6$s</%4$s></%1$s>',
		esc_attr( $wrapper_tag ),
		$wrapper_attributes,
		$heading_html,
		esc_attr( $list_tag ),
		esc_attr( $list_visual_classes ),
		$items_html
	);
} else {
	$wrapper_attributes = get_block_wrapper_attributes(
		array(
			'class' => $list_visual_classes . ' ' . $wrapper_only_classes,
		)
	);
	printf(
		'<%1$s %2$s>%3$s</%1$s>',
		esc_attr( $list_tag ),
		$wrapper_attributes,
		$items_html
	);
}
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
