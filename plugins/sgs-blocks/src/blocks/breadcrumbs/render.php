<?php
/**
 * Server-side render for the SGS Breadcrumbs block.
 *
 * Auto-generates breadcrumbs from the current page hierarchy.
 *
 * BLOCK-PRIVATE, NO-INLINE (LOCKED per-block no-inline migration contract
 * §A/§B/§B3, 2026-07-09): sgs/breadcrumbs is CONTENT-kind (box + width only,
 * single-root <nav>) — it never used any shared wrapper/grid/section machinery,
 * so it renders fully block-private, the same proven pattern as sgs/quote +
 * sgs/heading + sgs/button + sgs/text.
 *
 * The <nav> IS the block root (single semantic element, no wrapper div, §B3),
 * built via get_block_wrapper_attributes().
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check.
 *
 * The scoped uid is a CLASS (`sgs-bcr-{md5}`, container/heading/quote-style),
 * never an `id`, so the element's single `id` attribute stays free for the
 * anchor (ToC target).
 *
 * BOX-GROUP (contract §B): padding/margin are box objects. Base padding/margin
 * = WP-native style.spacing.* objects (emitted scoped via
 * wp_style_engine_get_styles); tiers = paddingTablet/paddingMobile/
 * marginTablet/marginMobile object attrs (scoped @media 1023/767). No border
 * support on this block.
 *
 * @since 2026-07-10  100% no-inline + 100% box-group migration: dropped the
 *                    inline `style` attribute (custom-property values now
 *                    scoped, not inline); spacing/color/typography supports
 *                    skip-serialised; padding/margin tier attrs added.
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

// The site's and the page's breadcrumb choices (SGS > Breadcrumbs, the page's Breadcrumbs panel): hidden, or layers and words changed.
require_once dirname( __DIR__, 3 ) . '/includes/class-page-breadcrumbs.php';
$attributes = \SGS\Blocks\Page_Breadcrumbs::settle( $attributes );
if ( null === $attributes ) {
	return;
}

$sgs_tor_padding_tiers  = sgs_responsive_normalise_object( $attributes['padding'] ?? null, true );
$sgs_tor_margin_tiers   = sgs_responsive_normalise_object( $attributes['margin'] ?? null, true );
$sgs_tor_padding_desktop = is_array( $sgs_tor_padding_tiers['desktop'] ) ? $sgs_tor_padding_tiers['desktop'] : array();
$sgs_tor_margin_desktop  = is_array( $sgs_tor_margin_tiers['desktop'] ) ? $sgs_tor_margin_tiers['desktop'] : array();


require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';

// ---------------------------------------------------------------------------
// 1. Box-object interface contract §1 + security §D sanitisers.
// ---------------------------------------------------------------------------

// CSS-length sanitiser — strips everything except digits, dot, %, and unit
// letters so an object-attr side value can never break out of its
// declaration. Mirrors sgs/button + sgs/container + sgs/heading + sgs/quote.
// ---------------------------------------------------------------------------
// 2. Extract attributes with defaults.
// ---------------------------------------------------------------------------

$separator                   = $attributes['separator'] ?? '/';
$show_home                   = $attributes['showHome'] ?? true;
$home_label                  = $attributes['homeLabel'] ?? 'Home';
$middle_crumb_label          = sanitize_text_field( (string) ( $attributes['middleCrumbLabel'] ?? '' ) );
$middle_crumb_url            = esc_url( (string) ( $attributes['middleCrumbUrl'] ?? '' ) );
$product_page_crumbs_raw     = $attributes['productPageCrumbs'] ?? 'none';
$product_page_crumbs         = in_array( $product_page_crumbs_raw, array( 'none', 'category', 'brand', 'both' ), true ) ? $product_page_crumbs_raw : 'none';
$show_archive_crumb          = ! isset( $attributes['showArchiveCrumb'] ) || (bool) $attributes['showArchiveCrumb'];
$show_current_crumb          = ! isset( $attributes['showCurrentCrumb'] ) || (bool) $attributes['showCurrentCrumb'];
$show_term_crumb             = ! isset( $attributes['showTermCrumb'] ) || (bool) $attributes['showTermCrumb'];
$current_crumb_label         = sanitize_text_field( (string) ( $attributes['currentCrumbLabel'] ?? '' ) );
$link_colour                 = $attributes['linkColour'] ?? 'text-muted';
$link_colour_gradient        = $attributes['linkColourGradient'] ?? '';
$link_colour_hover           = $attributes['linkColourHover'] ?? '';
$link_colour_hover_grad      = $attributes['linkColourHoverGradient'] ?? '';
$separator_colour            = $attributes['separatorColour'] ?? 'text-muted';
$separator_colour_grad       = $attributes['separatorColourGradient'] ?? '';
$separator_colour_hover      = $attributes['separatorColourHover'] ?? '';
$separator_colour_hover_grad = $attributes['separatorColourHoverGradient'] ?? '';
$current_colour              = $attributes['currentColour'] ?? 'text';
$current_colour_grad         = $attributes['currentColourGradient'] ?? '';
$current_colour_hover        = $attributes['currentColourHover'] ?? '';
$current_colour_hover_grad   = $attributes['currentColourHoverGradient'] ?? '';
$anchor                      = $attributes['anchor'] ?? '';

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

// Responsive spacing tiers — SGS object attrs { top, right, bottom, left }.
$padding_tablet_obj = is_array( $sgs_tor_padding_tiers['tablet'] ?? null ) ? $sgs_tor_padding_tiers['tablet'] : array();
$padding_mobile_obj = is_array( $sgs_tor_padding_tiers['mobile'] ?? null ) ? $sgs_tor_padding_tiers['mobile'] : array();
$margin_tablet_obj  = is_array( $sgs_tor_margin_tiers['tablet'] ?? null ) ? $sgs_tor_margin_tiers['tablet'] : array();
$margin_mobile_obj  = is_array( $sgs_tor_margin_tiers['mobile'] ?? null ) ? $sgs_tor_margin_tiers['mobile'] : array();

// WP `color`/`typography` support values (skip-serialised → NOT auto-inlined).
// Custom hex/rgb → emitted scoped via the style engine; preset SLUGS → the
// standard has-* classes re-added manually in step 6.
$style_color_text     = isset( $attributes['style']['color']['text'] ) ? (string) $attributes['style']['color']['text'] : '';
$style_color_bg       = isset( $attributes['style']['color']['background'] ) ? (string) $attributes['style']['color']['background'] : '';
$style_color_gradient = isset( $attributes['style']['color']['gradient'] ) ? (string) $attributes['style']['color']['gradient'] : '';
$preset_text_slug     = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug       = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

// ---------------------------------------------------------------------------
// 3. Resolve scope id. Uid is a CLASS (contract §B3) — the element's single
// `id` attribute stays free for the anchor (ToC target).
// ---------------------------------------------------------------------------

$uid      = 'sgs-bcr-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid;

// ---------------------------------------------------------------------------
// 4. Scoped CSS assembly. Nothing below is ever written to an inline `style`
// attribute — every declaration lands in the block's own scoped <style> tag.
// ---------------------------------------------------------------------------

$scoped_css = array();

// --- SGS link/separator/current colour custom properties — a scoped
// declaration on the root selector. style.css consumes these same
// custom-property names via var(…, fallback). ---
$colour_var_decls   = array();
$colour_var_decls[] = '--sgs-breadcrumbs-link-colour:' . sgs_colour_value( $link_colour );
$colour_var_decls[] = '--sgs-breadcrumbs-separator-colour:' . sgs_colour_value( $separator_colour );
$colour_var_decls[] = '--sgs-breadcrumbs-current-colour:' . sgs_colour_value( $current_colour );
$scoped_css[]       = "{$root_sel}{" . implode( ';', $colour_var_decls ) . ';}';

// --- itemGap: the space either side of each separator (the list's and each
// item's gap); empty keeps style.css's spacing-10 gap. ---
$breadcrumbs_item_gap = sgs_css_length_value( $attributes['itemGap'] ?? '' );
if ( '' !== $breadcrumbs_item_gap ) {
	$scoped_css[] = "{$root_sel} .sgs-breadcrumbs__list,{$root_sel} .sgs-breadcrumbs__item{gap:{$breadcrumbs_item_gap};}";
}

$sgs_flex_wrap = (string) ( $attributes['flexWrap'] ?? '' );
if ( in_array( $sgs_flex_wrap, array( 'nowrap', 'wrap' ), true ) ) {
	$scoped_css[] = $root_sel . ' .sgs-breadcrumbs__list' . '{flex-wrap:' . $sgs_flex_wrap . ';}';
}

// --- Link colour gradient support (FR-?-?). Resolve flat/gradient siblings,
// emit direct scoped rules alongside the custom properties above. ---
$link_colour_effective = sgs_resolve_text_colour_or_gradient( $link_colour, $link_colour_gradient );
if ( '' !== $link_colour_effective ) {
	$link_colour_decl = sgs_text_colour_decl( $link_colour_effective );
	if ( '' !== $link_colour_decl ) {
		$scoped_css[] = "{$root_sel} .sgs-breadcrumbs__item a{" . $link_colour_decl . ';}';
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__item a", $link_colour_effective );
}

// --- Link colour hover state — same trio, :hover/:focus-visible variant of
// the same selector, via the shared touch-safe hover wrapper. ---
$link_colour_hover_effective = sgs_resolve_text_colour_or_gradient( $link_colour_hover, $link_colour_hover_grad );
if ( '' !== $link_colour_hover_effective ) {
	$link_colour_hover_decl = sgs_text_colour_decl( $link_colour_hover_effective );
	if ( '' !== $link_colour_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-breadcrumbs__item a", $link_colour_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__item a:hover", $link_colour_hover_effective );
}

// --- Separator colour gradient support (FR-?-?). Resolve flat/gradient
// siblings, emit direct scoped rules alongside the custom properties above. ---
$separator_colour_effective = sgs_resolve_text_colour_or_gradient( $separator_colour, $separator_colour_grad );
if ( '' !== $separator_colour_effective ) {
	$separator_colour_decl = sgs_text_colour_decl( $separator_colour_effective );
	if ( '' !== $separator_colour_decl ) {
		$scoped_css[] = "{$root_sel} .sgs-breadcrumbs__separator{" . $separator_colour_decl . ';}';
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__separator", $separator_colour_effective );
}

// --- Separator colour hover state — same trio, :hover/:focus-visible
// variant of the same selector. ---
$separator_colour_hover_effective = sgs_resolve_text_colour_or_gradient( $separator_colour_hover, $separator_colour_hover_grad );
if ( '' !== $separator_colour_hover_effective ) {
	$separator_colour_hover_decl = sgs_text_colour_decl( $separator_colour_hover_effective );
	if ( '' !== $separator_colour_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-breadcrumbs__separator", $separator_colour_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__separator:hover", $separator_colour_hover_effective );
}

// --- Current-page colour gradient support. Resolve flat/gradient siblings,
// emit direct scoped rules alongside the custom property above (same
// trio pattern as linkColour/separatorColour above). ---
$current_colour_effective = sgs_resolve_text_colour_or_gradient( $current_colour, $current_colour_grad );
if ( '' !== $current_colour_effective ) {
	$current_colour_decl = sgs_text_colour_decl( $current_colour_effective );
	if ( '' !== $current_colour_decl ) {
		$scoped_css[] = "{$root_sel} .sgs-breadcrumbs__item--current{" . $current_colour_decl . ';}';
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__item--current", $current_colour_effective );
}

// --- Current-page colour hover state — same trio, :hover/:focus-visible
// variant of the same selector. ---
$current_colour_hover_effective = sgs_resolve_text_colour_or_gradient( $current_colour_hover, $current_colour_hover_grad );
if ( '' !== $current_colour_hover_effective ) {
	$current_colour_hover_decl = sgs_text_colour_decl( $current_colour_hover_effective );
	if ( '' !== $current_colour_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( "{$root_sel} .sgs-breadcrumbs__item--current", $current_colour_hover_decl );
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( "{$root_sel} .sgs-breadcrumbs__item--current:hover", $current_colour_hover_effective );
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

// --- Base spacing (padding/margin) + WP colour/typography supports — skip-
// serialised, emitted scoped via the stable core style engine (exactly how
// WP core outputs `layout` support). ---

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
if ( '' !== $style_color_gradient ) {
	$color_args['gradient'] = $style_color_gradient;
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

// --- Typography — root prefix '', shared TypographyControls/
// sgs_typography_css_rule() mechanism (full-replacement track).
// Replaces the old WP-native supports.typography (fontSize only) with the
// framework's own helper, which also now offers fontWeight/fontStyle/
// lineHeight. Inherited across link/separator/current, same as before. ---
$scoped_css[] = sgs_typography_css_rule( $attributes, '', $root_sel, '', false, false, sgs_object_attr_keys( $block ) );

// How the trail's links are underlined (linkUnderline family, Spec 32 FR-32-24). The doubled root class outweighs style.css's
// `.sgs-breadcrumbs__item a` rules, which draw the links plain.
$scoped_css[] = sgs_link_underline_css( $attributes, '', $root_sel . $root_sel );

// The current-page crumb's own typography (prefix 'current'): a value set here wins over the inherited root value.
$scoped_css[] = sgs_typography_css_rule( $attributes, 'current', "{$root_sel} .sgs-breadcrumbs__item--current", '', false, false, sgs_object_attr_keys( $block ) );

// --- Responsive padding/margin tiers — box objects, hand-built shorthand,
// scoped @media on the SAME root selector (contract §B/§B2: tablet
// max-width:1023.98px, mobile max-width:767.98px). ---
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

// ---------------------------------------------------------------------------
// 5. Build the root element's classes + attributes.
//
// Contract §B3: NO wrapper <div>. The <nav> IS the block root. It carries
// get_block_wrapper_attributes() (which auto-adds `wp-block-sgs-breadcrumbs`),
// the pre-existing BEM root class `sgs-breadcrumbs` (consumed by style.css'
// descendant selectors — unchanged), the scoped uid CLASS, and the anchor `id`
// (ToC). NO 'style' key is passed — the root carries ZERO inline property
// declarations (contract §A); everything is in the scoped <style> above.
// ---------------------------------------------------------------------------

$root_classes = array( 'sgs-breadcrumbs', $uid );
if ( ! empty( $attributes['pageClassName'] ) ) {
	$root_classes[] = $attributes['pageClassName'];
}

// Preset colour slugs — the `color` support is skip-serialised, so re-add the
// standard has-* classes manually (they set the colour from the theme palette).
if ( '' !== $preset_text_slug ) {
	$root_classes[] = 'has-text-color';
	$root_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$root_classes[] = 'has-background';
	$root_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

$root_attr_args = array(
	'class' => implode( ' ', $root_classes ),
);
if ( $anchor ) {
	$root_attr_args['id'] = esc_attr( $anchor );
}
$wrapper_attributes = get_block_wrapper_attributes( $root_attr_args );

// ---------------------------------------------------------------------------
// 6. Build the breadcrumb trail.
// ---------------------------------------------------------------------------

$crumbs = array();

// Home.
if ( $show_home ) {
	$crumbs[] = array(
		'label' => sgs_rich_text_kses( $home_label, false ),
		'url'   => esc_url( home_url( '/' ) ),
	);
}

// Middle crumb: one author-named crumb straight after Home. An empty URL renders it
// unlinked. It stands in for the page-ancestor crumbs. Both the visible list and the
// BreadcrumbList JSON-LD below read this same $crumbs array.
if ( '' !== $middle_crumb_label ) {
	$crumbs[] = array(
		'label' => esc_html( $middle_crumb_label ),
		'url'   => $middle_crumb_url,
	);
}

// Whether the trail's last crumb is the page being shown. With showCurrentCrumb off on a post, page or the posts
// page, the last crumb is the one before it (a post's category, the middle crumb): it keeps its link and is not
// marked as the current page.
$last_is_current = true;

// Build hierarchy based on context.
if ( is_singular() ) {
	$last_is_current = $show_current_crumb;
	$post = get_queried_object();

	if ( $post ) {
		// The listing this type of content has: the shop page for a product, else its archive. A post's is the posts page, below.
		$post_type = get_post_type_object( $post->post_type );
		if ( $show_archive_crumb && 'post' !== $post->post_type && $post_type && $post_type->has_archive ) {
			$listing = \SGS\Blocks\Page_Breadcrumbs::listing_crumb( $post->post_type );
			if ( $listing ) {
				$crumbs[] = $listing;
			}
		}

		// The site's posts page leads a single post's trail when no middle crumb stands in for it.
		if ( 'post' === $post->post_type && '' === $middle_crumb_label && empty( $attributes['hidePostsPageCrumb'] ) ) {
			$posts_page_for_post = (int) get_option( 'page_for_posts' );
			if ( $posts_page_for_post > 0 && 'publish' === get_post_status( $posts_page_for_post ) ) {
				$crumbs[] = array(
					'label' => esc_html( get_the_title( $posts_page_for_post ) ),
					'url'   => esc_url( get_permalink( $posts_page_for_post ) ),
				);
			}
		}

		// A post's category and the categories above it, unless showTermCrumb is off.
		if ( 'post' === $post->post_type && $show_term_crumb ) {
			$crumbs = array_merge( $crumbs, \SGS\Blocks\Page_Breadcrumbs::post_term_crumbs( (array) get_the_category( $post->ID ) ) );
		}

		// Page ancestors.
		if ( $post->post_parent && '' === $middle_crumb_label && empty( $attributes['hideParentCrumbs'] ) ) {
			$ancestors = array_reverse( get_post_ancestors( $post->ID ) );
			foreach ( $ancestors as $ancestor_id ) {
				$crumbs[] = array(
					'label' => esc_html( get_the_title( $ancestor_id ) ),
					'url'   => esc_url( get_permalink( $ancestor_id ) ),
				);
			}
		}

		// Product category + brand (product pages only, opt-in via $product_page_crumbs; 'none' adds neither). Each is
		// the product's term furthest down its tree, after the terms above it. A product with no term adds nothing.
		if ( 'product' === $post->post_type && 'none' !== $product_page_crumbs ) {
			$crumb_taxonomies = array(
				'product_cat'   => 'category',
				'product_brand' => 'brand',
			);
			foreach ( $crumb_taxonomies as $crumb_taxonomy => $wanted ) {
				if ( ! in_array( $product_page_crumbs, array( $wanted, 'both' ), true ) || ! taxonomy_exists( $crumb_taxonomy ) ) {
					continue;
				}
				$product_terms = get_the_terms( $post->ID, $crumb_taxonomy );
				if ( $product_terms && ! is_wp_error( $product_terms ) ) {
					$crumbs = array_merge( $crumbs, \SGS\Blocks\Page_Breadcrumbs::post_term_crumbs( $product_terms ) );
				}
			}
		}

		// Current page (no link), unless showCurrentCrumb is off.
		if ( $show_current_crumb ) {
			$crumbs[] = array(
				'label' => esc_html( '' !== $current_crumb_label ? $current_crumb_label : get_the_title( $post->ID ) ),
				'url'   => '',
			);
		}
	}
} elseif ( is_home() && ! is_front_page() ) {
	// The posts page: a current crumb titled currentCrumbLabel, else like the page set as the posts page.
	$last_is_current = $show_current_crumb;
	if ( $show_current_crumb ) {
		$posts_page_id    = (int) get_option( 'page_for_posts' );
		$posts_page_title = $posts_page_id > 0 ? get_the_title( $posts_page_id ) : '';
		$crumbs[]         = array(
			'label' => esc_html( '' !== $current_crumb_label ? $current_crumb_label : ( '' !== $posts_page_title ? $posts_page_title : __( 'Blog', 'sgs-blocks' ) ) ),
			'url'   => '',
		);
	}
} elseif ( ( is_category() || is_tag() || is_tax() ) && ! empty( get_queried_object()->taxonomy ) ) {
	// A category, tag, brand or attribute page: the listing its content belongs to (the shop or the posts page), the
	// terms above this one, then this term.
	$page_term     = get_queried_object();
	$term_taxonomy = get_taxonomy( $page_term->taxonomy );
	$term_types    = $term_taxonomy ? (array) $term_taxonomy->object_type : array();
	$term_type     = (string) reset( $term_types );
	foreach ( array( 'product', 'post' ) as $known_type ) {
		if ( in_array( $known_type, $term_types, true ) ) {
			$term_type = $known_type;
			break;
		}
	}
	if ( $show_archive_crumb && '' === $middle_crumb_label && ( 'post' !== $term_type || empty( $attributes['hidePostsPageCrumb'] ) ) ) {
		$listing = \SGS\Blocks\Page_Breadcrumbs::listing_crumb( $term_type );
		if ( $listing ) {
			$crumbs[] = $listing;
		}
	}
	if ( $show_term_crumb ) {
		$crumbs = array_merge( $crumbs, \SGS\Blocks\Page_Breadcrumbs::parent_term_crumbs( $page_term ) );
	}
	if ( ! empty( $attributes['hideListPageCrumb'] ) ) {
		$last_is_current = false;
	} else {
		add_filter( 'get_the_archive_title_prefix', '__return_empty_string' );
		$archive_label = get_the_archive_title();
		remove_filter( 'get_the_archive_title_prefix', '__return_empty_string' );
		$crumbs[] = array(
			'label' => esc_html( '' !== $current_crumb_label ? $current_crumb_label : wp_strip_all_tags( $archive_label ) ),
			'url'   => '',
		);
	}
} elseif ( ! empty( $attributes['hideListPageCrumb'] ) && ( is_archive() || is_search() ) ) {
	// The site leaves out the page being viewed: a list page's trail ends at the crumb before it.
	$last_is_current = false;
} elseif ( is_archive() ) {
	add_filter( 'get_the_archive_title_prefix', '__return_empty_string' );
	$archive_label = get_the_archive_title();
	remove_filter( 'get_the_archive_title_prefix', '__return_empty_string' );
	$crumbs[] = array(
		'label' => esc_html( '' !== $current_crumb_label ? $current_crumb_label : wp_strip_all_tags( $archive_label ) ),
		'url'   => '',
	);
} elseif ( is_search() ) {
	$crumbs[] = array(
		'label' => '' !== $current_crumb_label ? esc_html( $current_crumb_label ) : sprintf(
			/* translators: %s: search query */
			__( 'Search: "%s"', 'sgs-blocks' ),
			get_search_query()
		),
		'url'   => '',
	);
} elseif ( is_404() ) {
	$crumbs[] = array(
		'label' => __( 'Page not found', 'sgs-blocks' ),
		'url'   => '',
	);
}

if ( empty( $crumbs ) ) {
	return;
}

$sep_html = sprintf( '<span class="sgs-breadcrumbs__separator" aria-hidden="true">%s</span>', esc_html( $separator ) );

$items_html = '';
$last_index = count( $crumbs ) - 1;

foreach ( $crumbs as $i => $crumb ) {
	$is_last = ( $i === $last_index );

	if ( $is_last && $last_is_current ) {
		$items_html .= sprintf(
			'<li class="sgs-breadcrumbs__item sgs-breadcrumbs__item--current" aria-current="page">%s</li>',
			$crumb['label']
		);
	} elseif ( '' === $crumb['url'] ) {
		$items_html .= sprintf(
			'<li class="sgs-breadcrumbs__item">%s%s</li>',
			$crumb['label'],
			$is_last ? '' : $sep_html
		);
	} else {
		$items_html .= sprintf(
			'<li class="sgs-breadcrumbs__item"><a href="%s">%s</a>%s</li>',
			$crumb['url'],
			$crumb['label'],
			$is_last ? '' : $sep_html
		);
	}
}

// Schema.org BreadcrumbList.
$schema_items = array();
foreach ( $crumbs as $i => $crumb ) {
	$schema_item = array(
		'@type'    => 'ListItem',
		'position' => $i + 1,
		'name'     => wp_strip_all_tags( $crumb['label'] ),
	);
	if ( '' !== $crumb['url'] ) {
		// A ListItem's item must be an absolute URL; an author-entered middle crumb such as /about/ is site-relative.
		$schema_item['item'] = 0 === strpos( $crumb['url'], '/' ) && 0 !== strpos( $crumb['url'], '//' ) ? home_url( $crumb['url'] ) : $crumb['url'];
	}
	$schema_items[] = $schema_item;
}

$schema = array(
	'@context'        => 'https://schema.org',
	'@type'           => 'BreadcrumbList',
	'itemListElement' => $schema_items,
);

// ---------------------------------------------------------------------------
// 7. Render. wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while
// leaving CSS combinators intact (contract §D — matches SGS_Container_Wrapper
// + sgs/heading + sgs/quote). Every value reaching $scoped_css is
// pre-sanitised (sgs_css_length_value() / wp_style_engine_get_styles /
// sgs_colour_value), so no un-sanitised value survives here.
// ---------------------------------------------------------------------------

if ( $scoped_css ) {
	printf( '<style>%s</style>', wp_strip_all_tags( implode( '', $scoped_css ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
}

// An SEO plugin whose schema feature is on prints the page's BreadcrumbList itself (Slim SEO does, on every page
// but Home): the block then prints no second list, and the trail stays visible HTML.
require_once dirname( __DIR__, 3 ) . '/includes/class-org-website-schema.php';
$schema_script = \SGS\Blocks\Org_Website_Schema::seo_plugin_owns_schema()
	? ''
	: '<script type="application/ld+json">' . \SGS\Blocks\Sgs_Schema::encode_jsonld( $schema ) . '</script>';

printf(
	'<nav %s aria-label="%s"><ol class="sgs-breadcrumbs__list">%s</ol>%s</nav>',
	$wrapper_attributes, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	esc_attr__( 'Breadcrumbs', 'sgs-blocks' ),
	$items_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
	// One shared encoder (FR-30-9): JSON_UNESCAPED_SLASHES alone disables PHP's
	// default `\/` escaping, which was the only thing stopping a `</script>` in a
	// crumb title from closing this tag. Sgs_Schema adds JSON_HEX_TAG.
	$schema_script // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- pre-encoded ld+json via Sgs_Schema HEX flags, not HTML.
);
