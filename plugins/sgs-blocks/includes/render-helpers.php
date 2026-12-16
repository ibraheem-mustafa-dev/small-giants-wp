<?php
/**
 * Shared render helper functions for SGS block server-side rendering.
 *
 * This file is a thin loader. All function definitions have been split into
 * focused helper files for maintainability:
 *
 *   helpers-tokens.php              — sgs_attr_has_value, sgs_is_css_colour,
 *                                     sgs_colour_value, sgs_shadow_value,
 *                                     sgs_css_gradient_value, sgs_font_size_value,
 *                                     sgs_transition_vars
 *
 *   helpers-colour-wcag.php         — sgs_wcag_relative_luminance,
 *                                     sgs_wcag_white_wins_for_luminance,
 *                                     sgs_wcag_text_colour_for_bg,
 *                                     sgs_resolve_palette_hex,
 *                                     sgs_colour_background_tone
 *
 *   helpers-colour-parse.php        — sgs_colour_resolve_hex_alpha,
 *                                     sgs_split_top_level_commas
 *
 *   helpers-gradient-tone.php       — sgs_resolve_palette_gradient,
 *                                     sgs_gradient_resolve_value, sgs_gradient_tone
 *
 *   helpers-separators*.php         — the shared Separators setting (lines between
 *                                     a list's items): sgs_separators_normalise,
 *                                     sgs_separators_css and its line / hover /
 *                                     flow emitters
 *
 *   helpers-container-separators.php — sgs/container's Separators wiring:
 *                                     sgs_container_separators_root / _css
 *
 *   helpers-surface-tone.php        — sgs_surface_tone, sgs_surface_tone_class
 *                                     (a painted surface's dark/light tone from
 *                                     its top-down layers)
 *
 *   media/hidden-render.php         — sgs_in_hidden_render_context
 *
 *   media/cover-crop.php            — sgs_media_cover_crop_plan, sgs_media_drop_auto_sizes
 *
 *   helpers-stars.php               — sgs_render_stars
 *
 *   helpers-configurator-pricing.php — sgs_configurator_format_minor,
 *                                      sgs_configurator_mode_price,
 *                                      sgs_configurator_mode_regular,
 *                                      sgs_configurator_per_unit_display
 *
 *   helpers-value-ladder.php        — sgs_saving_display, sgs_value_ladder
 *                                     (also requires helpers-configurator-pricing.php)
 *
 *   helpers-end-shape.php           — sgs_end_shape_allowed, sgs_end_shape_cut_svg,
 *                                     sgs_end_shape_mask_decls, sgs_end_shape_layer_decls,
 *                                     sgs_end_shape_border_box_decls (label end shapes
 *                                     cut from the shape-divider library)
 *
 *   helpers-free-delivery.php       — sgs_free_delivery_threshold (sgs/cart and
 *                                     sgs/free-delivery-bar)
 *
 *   helpers-inline-formats.php      — sgs_rich_text_kses, sgs_inline_format_palette_css,
 *                                     sgs_inline_formats_enqueue,
 *                                     sgs_inline_formats_maybe_enqueue (the highlight
 *                                     and inline-photo rich-text formats)
 *
 *   helpers-css-safety.php          — sgs_css_length_value (shared CSS-length
 *                                     safety primitive; required by
 *                                     helpers-container.php's
 *                                     sgs_container_gap_value())
 *
 *   helpers-container.php           — sgs_sanitize_grid_template,
 *                                     sgs_container_gap_value
 *
 *   helpers-box.php                 — sgs_css_length_sanitise,
 *                                     sgs_css_keyword_sanitise,
 *                                     sgs_box_object_shorthand,
 *                                     sgs_label_box_css_rule (shared label-style
 *                                     box renderer for sgs/label + product-card
 *                                     trial tag — one implementation, no
 *                                     per-block divergence)
 *
 *   helpers-svg-kses.php            — sgs_svg_kses_allowed_tags
 *
 *   helpers-button-style.php        — sgs_button_element_style_css (reusable
 *                                     colour/border/width styling for a
 *                                     built-in, non-sgs/button CTA element,
 *                                     reading a PREFIXED attribute set)
 *
 *   helpers-carousel-dots.php       — sgs_carousel_dots_css (the look settings
 *                                     of a slider's navigation dots, from the
 *                                     carousel dots kit's prefixed attribute set)
 *
 *   helpers-link.php                — sgs_link_attributes (turns the shared
 *                                     SgsLinkControl component's
 *                                     {url,opensInNewTab,rel} object attr
 *                                     into a safe href/target/rel string)
 *
 *   helpers-stretched-link.php      — sgs_stretched_link_active,
 *                                     sgs_stretched_link_apply,
 *                                     sgs_stretched_link_handover (hands a
 *                                     render-time URL to the `blockLink`
 *                                     extension, for a block that resolves
 *                                     its own destination)
 *
 *   helpers-list-markers.php        — sgs_list_marker_types,
 *                                     sgs_list_marker_sanitise_type,
 *                                     sgs_list_marker_element_tag,
 *                                     sgs_list_marker_render (Spec 36
 *                                     FR-36-26c — the ONE shared list-marker
 *                                     renderer: icon/emoji/bullet/numbered/none)
 *
 *   helpers-responsive.php          — sgs_responsive_css_rule,
 *                                     sgs_responsive_box_shorthand_rule
 *                                     (Pattern A general responsive emitter —
 *                                     base+tablet+mobile on ONE selector,
 *                                     never inline. sgs_typography_css_rule
 *                                     is implemented on top of it.)
 *
 *   helpers-svg-gradient.php        — sgs_svg_stroke_gradient,
 *                                     sgs_svg_inject_defs (D636/D644 icon/SVG
 *                                     gradient mechanism — converts a
 *                                     validated CSS gradient string into an
 *                                     SVG <linearGradient>/<radialGradient>
 *                                     def + the `stroke:url(#id)` CSS
 *                                     declaration that overrides a Lucide/
 *                                     wp-icon glyph's `stroke="currentColor"`
 *                                     presentation attribute)
 *
 *   helpers-brand-logo.php          — sgs_brand_logo_taxonomy,
 *                                     sgs_brand_logo_taxonomy_available,
 *                                     sgs_brand_logo_media,
 *                                     sgs_brand_logo_term_for_product,
 *                                     sgs_brand_logo_for_product,
 *                                     sgs_brand_logo_img_markup (the ONE brand
 *                                     lookup: a brand term's `thumbnail_id`
 *                                     logo, printed with the BRAND NAME as its
 *                                     text alternative, falling back to the
 *                                     name when a brand has no logo. Shared by
 *                                     brand-strip, the product card's overlay,
 *                                     the product-page `brand_logo` binding and
 *                                     the bag drawer's cart lines.)
 *
 *   helpers-site-info-binding.php   — sgs_bound_site_info_key,
 *                                     sgs_bound_site_info_is_empty (which Site
 *                                     Info key an attribute is bound to)
 *   helpers-site-info-items.php     — sgs_site_info_item, sgs_site_info_hours_groups,
 *                                     sgs_site_info_hours_text (a phone, email,
 *                                     address or condensed opening-hours line as
 *                                     business-info and icon-list show it)
 *   helpers-icon.php                — sgs_icon_length_value,
 *                                     sgs_icon_accessible_name,
 *                                     sgs_icon_is_editor_render (sgs/icon's
 *                                     length allowlist, link name, editor test)
 *   helpers-icon-shadow.php         — sgs_icon_shadow_vars (sgs/icon and
 *                                     sgs/social-icons shadow custom
 *                                     properties)
 *   helpers-reviews-inline.php      — sgs_reviews_inline_normalise,
 *                                     sgs_reviews_inline_data (written reviews
 *                                     shaped like the Places API's, so
 *                                     sgs/google-reviews renders them through
 *                                     every variant unchanged)
 *
 *   helpers-flex-wrap.php           — sgs_flex_wrap_css (the per-instance `flex-wrap`
 *                                     rule of a block's row of items, for the
 *                                     `css:flex-wrap` wrap settings)
 *
 * A single `require_once render-helpers.php` continues to resolve every
 * function that this file has always provided. All callers are unchanged.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-hover-state.php';
require_once __DIR__ . '/helpers-hover-links.php';
require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/helpers-separators-css.php';
require_once __DIR__ . '/helpers-container-separators.php';
require_once __DIR__ . '/helpers-typography.php';
require_once __DIR__ . '/helpers-colour-wcag.php';
require_once __DIR__ . '/helpers-surface-tone.php';
require_once __DIR__ . '/helpers-scrim.php';
require_once __DIR__ . '/helpers-close-offset.php';
require_once __DIR__ . '/helpers-painted-stroke.php';
require_once __DIR__ . '/helpers-close-icon.php';
require_once __DIR__ . '/helpers-motion-easing.php';
require_once __DIR__ . '/helpers-state-motion-model.php';
require_once __DIR__ . '/helpers-nav-drawer-motion-model.php';
require_once __DIR__ . '/helpers-item-effects.php';
require_once __DIR__ . '/media/hidden-render.php';
require_once __DIR__ . '/media/cover-crop.php';
require_once __DIR__ . '/helpers-stars.php';
require_once __DIR__ . '/helpers-media-element.php';
require_once __DIR__ . '/helpers-configurator-pricing.php';
require_once __DIR__ . '/helpers-value-ladder.php';
require_once __DIR__ . '/helpers-css-safety.php';
require_once __DIR__ . '/helpers-border-style.php';
require_once __DIR__ . '/helpers-container.php';
require_once __DIR__ . '/helpers-svg-kses.php';
require_once __DIR__ . '/helpers-button-style.php';
require_once __DIR__ . '/helpers-carousel-dots.php';
require_once __DIR__ . '/helpers-box.php';
require_once __DIR__ . '/helpers-link.php';
require_once __DIR__ . '/helpers-stretched-link.php';
require_once __DIR__ . '/helpers-preselect-url.php';
require_once __DIR__ . '/helpers-cart-panel.php';
require_once __DIR__ . '/helpers-free-delivery.php';
require_once __DIR__ . '/helpers-list-markers.php';
require_once __DIR__ . '/helpers-mega-render.php';
require_once __DIR__ . '/helpers-row-behaviour.php';
require_once __DIR__ . '/helpers-svg-gradient.php';
require_once __DIR__ . '/helpers-colour-variants.php';
require_once __DIR__ . '/helpers-info-toggle.php';
// sgs/measured-diagram + sgs/diagram-dimension (and their geometry twin).
require_once __DIR__ . '/helpers-measured-diagram.php';
require_once __DIR__ . '/helpers-brand-glyphs.php';
require_once __DIR__ . '/helpers-brand-logo.php';
require_once __DIR__ . '/helpers-button-note.php';
require_once __DIR__ . '/helpers-empty-tab.php';
// sgs/table-of-contents: the words a heading is listed under (an sgs/heading's tocLabel).
require_once __DIR__ . '/helpers-toc.php';
require_once __DIR__ . '/helpers-reviews-inline.php';
require_once __DIR__ . '/helpers-site-info-binding.php';
require_once __DIR__ . '/helpers-site-info-items.php';
require_once __DIR__ . '/helpers-icon.php';
require_once __DIR__ . '/helpers-icon-shadow.php';
require_once __DIR__ . '/helpers-end-shape.php';
require_once __DIR__ . '/helpers-flex-wrap.php';
require_once __DIR__ . '/helpers-inline-formats.php';
require_once __DIR__ . '/media/atoms/video-behaviour.php';
require_once __DIR__ . '/class-sgs-media-element.php';
require_once __DIR__ . '/media/atoms/source.php';
require_once __DIR__ . '/media/atoms/meaning.php';
// ⛔ EVERY atom twin is required here, not just the ones a block happened to
// need. `sgs_media_element_style()` dispatches by naming convention and SKIPS a
// missing function silently by design, so an unloaded twin is not an error —
// it is an atom that quietly emits nothing. Five of the ten were unloaded when
// sgs/media was first wired, which is why its object-fit control stored the
// right value and painted nothing. `check-media-atom-purity.js` now fails the
// build if a twin exists on disk without a require here.
require_once __DIR__ . '/media/atoms/object-fit.php';
require_once __DIR__ . '/media/atoms/focal-point.php';
require_once __DIR__ . '/media/atoms/box-shape.php';
require_once __DIR__ . '/media/atoms/overlay.php';
require_once __DIR__ . '/media/atoms/svg-presentation.php';
require_once __DIR__ . '/media/atoms/opacity.php';
require_once __DIR__ . '/media/atoms/shadow.php';
require_once __DIR__ . '/media/atoms/media-padding.php';
require_once __DIR__ . '/media/atoms/caption.php';
require_once __DIR__ . '/media/atoms/link.php';
// Spec 49 C3 emitters (`sgs_media_atom_<id>_emit`), called by the media renderer for a slot that declares `kinds`.
require_once __DIR__ . '/media/media-values.php';
require_once __DIR__ . '/media/emit-none.php';
require_once __DIR__ . '/media/atoms/sizing.php';
require_once __DIR__ . '/media/atoms/shape.php';
require_once __DIR__ . '/media/atoms/filter.php';
require_once __DIR__ . '/media/atoms/empty-state.php';
require_once __DIR__ . '/media/atoms/layout.php';

// Spec 43 FR-43-25 — a term's badge/description fallback for choice-flow
// product-option steps that don't override them.
require_once __DIR__ . '/choice-flow-term-details.php';

// The per-instance scope hash (defaults left out, so a new setting never renames an existing instance).
require_once __DIR__ . '/helpers-instance-scope-hash.php';
