<?php
/**
 * Server-side render for sgs/gallery.
 *
 * Outputs a responsive image gallery supporting grid, masonry, and carousel
 * layouts. When the lightbox is enabled, image items are rendered as buttons
 * with Interactivity API data attributes. The full lightbox modal is always
 * included in the markup (display:none) so the Interactivity API can manage
 * its open/closed state without DOM insertion.
 *
 * @package SGS\Blocks
 *
 * @var array    $attributes Block attributes (sanitised by block.json defaults).
 * @var string   $content    Inner block content (unused — dynamic block).
 * @var \WP_Block $block      The WP_Block instance.
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __FILE__, 4 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __FILE__, 4 ) . '/includes/class-sgs-container-wrapper.php';
require_once __DIR__ . '/render-tile.php';
require_once __DIR__ . '/render-item.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-gallery-grid-css.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-motion-pause.php';

// CSS aspect-ratio sanitiser — `itemRatio` stores values like "1 / 1", "4 / 3", "16 / 9".
// Allows digits, dot, and "/" only (a space is dropped, which the aspect-ratio grammar accepts).
$sgs_css_ratio = static function ( $value ) {
	return preg_replace( '/[^0-9.\/]/', '', (string) $value );
};

// -------------------------------------------------------------------------
// Normalise attributes with safe defaults.
// -------------------------------------------------------------------------
$images          = (array) ( $attributes['mediaItems'] ?? [] );
// `layout` is a per-device object (grid, masonry, scroll, carousel); `sgs_gallery_layout_tiers` resolves each tier and
// rewrites a carousel that is not a carousel at every tier to a swipe row (`scroll`). `$layout` is the desktop tier after
// that rewrite, so it is `carousel` exactly when the whole block is one, and everything below reads that set.
$sgs_gal_tiers   = sgs_gallery_layout_tiers( $attributes );
$layout          = $sgs_gal_tiers['desktop'];
// `columns` is a TIER OBJECT (Spec 35 pass 4, 2026-08-11) — read each tier via
// the normaliser, never the raw attribute (absint() on an unresolved array
// throws "Array to int conversion" and would emit e.g. `columns:0`, the
// bug class this normaliser exists to prevent). A tier that is not a
// positive whole number (0, or a track list such as repeat(3, 1fr)) is one
// column: style.css divides by --sgs-columns.
$columns_obj     = sgs_responsive_normalise_object( $attributes['columns'] ?? null );
$columns         = max( 1, absint( $columns_obj['desktop'] ?? 3 ) );
$columns_tablet  = max( 1, absint( $columns_obj['tablet'] ?? 2 ) );
$columns_mobile  = max( 1, absint( $columns_obj['mobile'] ?? 1 ) );
// gap is stored as a string (e.g. "16", "24px", or a WP spacing slug like "40").
// The shared ContainerWrapperControls Gap control writes slug/raw-CSS strings;
// the old own RangeControl wrote bare numeric strings like "16".
// sgs_container_gap_value() handles slug ("40") and raw-CSS ("16px") natively.
// Back-compat: a bare numeric string (old format) → append "px" before resolving.
// `gap` is a TIER OBJECT (Spec 35 pass 1, 2026-08-10). Casting the array to string
// would emit "Array to string conversion" every render plus literal `gap:Array`.
$gap_obj = sgs_responsive_normalise_object( $attributes['gap'] ?? null );
$gap_raw = (string) ( $gap_obj['desktop'] ?? '' );
if ( '' === $gap_raw ) {
	$gap_raw = '16';
}
if ( preg_match( '/^\d+$/', $gap_raw ) ) {
	$gap_raw = $gap_raw . 'px';
}
$gap = sgs_container_gap_value( $gap_raw );
if ( '' === $gap ) {
	$gap = '16px';
}
// `itemRatio` is a per-device object; a tier is a real ratio when it holds a digit (not empty or auto).
$sgs_gal_ratio_tiers = array();
foreach ( sgs_gallery_device_tiers( $attributes['itemRatio'] ?? null ) as $sgs_gal_ratio_device => $sgs_gal_ratio_raw ) {
	$sgs_gal_ratio_clean = is_scalar( $sgs_gal_ratio_raw ) ? $sgs_css_ratio( $sgs_gal_ratio_raw ) : '';
	if ( preg_match( '/\d/', $sgs_gal_ratio_clean ) ) {
		$sgs_gal_ratio_tiers[ $sgs_gal_ratio_device ] = $sgs_gal_ratio_clean;
	}
}
$enable_lightbox = (bool) ( $attributes['enableLightbox'] ?? true );
$show_captions   = (bool) ( $attributes['showCaptions'] ?? false );
$caption_reveal  = (bool) ( $attributes['captionReveal'] ?? false );

$hover_scale     = sanitize_text_field( $attributes['scaleHover'] ?? '' );
// The hover shadow of an item: a theme shadow name or custom layers (`6px 6px 0 0`) in `shadowHover`, its colour in
// `shadowHoverColour` (ignored for a theme name, which carries its own colour); the shared composer builds the value, so a
// custom value beats the preset the way every other block's shadow does.
$hover_shadow    = sgs_shadow_value_composed( (string) ( $attributes['shadowHover'] ?? '' ), (string) ( $attributes['shadowHoverColour'] ?? '' ) );
// transitionDuration/transitionEasing are read directly by sgs_transition_vars()
// below — no local variable needed here (dead-assignment cleanup).

$carousel_autoplay    = (bool) ( $attributes['carouselAutoplay'] ?? false );
$carousel_speed       = absint( $attributes['carouselSpeed'] ?? 5000 );
$carousel_show_dots   = (bool) ( $attributes['carouselShowDots'] ?? true );
$carousel_show_arrows = (bool) ( $attributes['carouselShowArrows'] ?? true );

// Draggable + Inertia roster opt-in (Spec 38 FR-38-13). Carousel-only — the
// grid/masonry layouts have nothing to drag-scroll. `data-sgs-fx="draggable"`
// is the same grammar every Tier G effect uses (§11.2); the shared runtime
// (shared/effects/gsap/fx-draggable.js) structurally verifies the element is
// a real native horizontal scroller before doing anything with it, so this
// is safe to emit even if a future layout change made carousel non-scrolling.
$drag_to_scroll = (bool) ( $attributes['dragToScroll'] ?? false );
$drag_momentum  = (bool) ( $attributes['dragMomentum'] ?? true );

// Infinite loop (Spec 38 §11 loop FR). A SEPARATE marker from
// `data-sgs-fx="draggable"` above — Bean's ruling that looping is an
// independent control, not a value of the shared `fx` grammar, and both can
// be present on the SAME element at once (a single `data-sgs-fx` attribute
// could never express that). `shared/effects/fx-carousel-loop.js` reads
// this; it never touches `gsap/fx-draggable.js`.
$loop_carousel = (bool) ( $attributes['loopCarousel'] ?? false );

$grid_fx_attr = '';
// A swipe row at any device tier is a scrollable region while it scrolls: the markup is the same at every width, so the grid
// only carries the region's name and view.js makes it focusable (tabindex, role, label) exactly while its content overflows.
$sgs_gal_scroll_attr = $sgs_gal_tiers['scroll'] ? ' data-sgs-scroll-region="' . esc_attr__( 'Gallery, swipe row', 'sgs-blocks' ) . '"' : '';
if ( 'carousel' === $layout && $drag_to_scroll ) {
	$grid_fx_attr = ' data-sgs-fx="draggable"';
	if ( ! $drag_momentum ) {
		$grid_fx_attr .= ' data-sgs-fx-momentum="false"';
	}
}
if ( 'carousel' === $layout && $loop_carousel ) {
	$grid_fx_attr .= ' data-sgs-loop="1"';
}

// Colour attributes — fallbacks match block.json defaults so inline CSS vars
// are always emitted even when the attribute is absent from stored post content.
$caption_colour       = $attributes['captionColour']      ?? 'text-inverse';
$caption_bg_colour    = $attributes['captionBgColour']    ?? 'primary-dark';
$hover_overlay_colour = $attributes['overlayColourHover'] ?? 'primary-dark';

// -------------------------------------------------------------------------
// Build inline CSS custom properties.
// -------------------------------------------------------------------------
$inline_styles_parts = array_merge(
	array(
		'--sgs-columns-desktop:' . $columns,
		'--sgs-columns-tablet:'  . $columns_tablet,
		'--sgs-columns-mobile:'  . $columns_mobile,
		'--sgs-gap:'             . $gap,
	),
	sgs_transition_vars( $attributes )
);

if ( $hover_scale ) {
	$inline_styles_parts[] = '--sgs-hover-scale:' . esc_attr( $hover_scale );
}
if ( $hover_shadow ) {
	$inline_styles_parts[] = '--sgs-hover-shadow:' . $hover_shadow;
}
// Always emit colour CSS vars — fallbacks are set above so these are never empty.
// overlayColourHover paints an EXISTING .sgs-gallery__img-wrap::after (the
// hover fade layer) with no text sharing that selector, so its gradient
// sibling is a simple sibling custom property (2026-09-04) — style.css gains
// one new background-image:var(...,none) line next to the existing
// background:var(--sgs-hover-overlay,...) declaration.
$inline_styles_parts = array_merge(
	$inline_styles_parts,
	sgs_custom_property_gradient_decls(
		'sgs-hover-overlay',
		(string) $hover_overlay_colour,
		(string) ( $attributes['overlayColourHoverGradient'] ?? '' )
	)
);
// captionColour/captionBgColour moved OFF this custom-property mechanism
// 2026-09-04 — see the scoped rule near $root_sel below (they share
// .sgs-gallery__caption, which a text gradient's background-clip:text would
// otherwise clip).

$inline_styles = implode( ';', $inline_styles_parts ) . ';';

// -------------------------------------------------------------------------
// Build image context data for Interactivity API store.
// Each entry stores only the data the lightbox needs — no full markup.
// -------------------------------------------------------------------------
$context_images = [];
// Position of each item in the lightbox's image list. A linked item opens its
// link, not the lightbox, so it has no position and is left out of the list; a
// gallery with no links numbers its items by index, as before.
$sgs_gallery_lightbox_pos = array();
foreach ( $images as $context_index => $img ) {
	if ( array() !== sgs_gallery_item_link( $img ) ) {
		continue;
	}
	$sgs_gallery_lightbox_pos[ $context_index ] = count( $context_images );
	$img_file = sgs_gallery_item_file( (array) $img );
	$img_type = 'video' === $img_file['kind'] ? 'video' : 'image';
	$full_url = '';

	if ( $img_file['id'] && 'image' === $img_type ) {
		// Prefer the attachment's full-size URL from WordPress metadata.
		$full_src = wp_get_attachment_image_src( $img_file['id'], 'full' );
		$full_url = $full_src ? esc_url( $full_src[0] ) : '';
	}

	// Fall back to the file's own address if the attachment no longer exists, or if this item is a video
	// (always use the direct file URL).
	if ( ! $full_url && '' !== $img_file['url'] ) {
		$full_url = esc_url( $img_file['url'] );
	}

	// Decorative items get an empty alt here too — otherwise the lightbox's
	// Interactivity-API context (data-wp-bind--alt) leaks the real alt text
	// even though the thumbnail's own alt/aria-hidden is already correct.
	$context_img_decorative = ! empty( $img['decorative'] );

	$context_images[] = [
		'fullUrl' => $full_url,
		'alt'     => $context_img_decorative ? '' : esc_attr( wp_strip_all_tags( $img['alt'] ?? '' ) ),
		'caption' => esc_html( wp_strip_all_tags( $img['caption'] ?? '' ) ),
		'type'    => $img_type,
	];
}

$context_data = wp_json_encode( [
	'lightboxOpen'  => false,
	'currentIndex'  => 0,
	'images'        => $context_images,
] );

// -------------------------------------------------------------------------
// NO-INLINE: this block emits zero inline style property declarations. Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js --check.
// Spacing (padding/margin) is already handled scoped by the wrapper
// itself; color + border are re-emitted here into the gallery's OWN scoped
// <style> (composite caveat — never via wrapper `extra_styles`, which
// inlines). Mirrors sgs/hero.
// -------------------------------------------------------------------------
$uid      = 'sgs-gallery-' . substr( md5( wp_json_encode( $attributes ) . ( $block->parsed_block['attrs']['anchor'] ?? '' ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-gallery';

$gallery_responsive_css = '';

// Caption: captionColour (text) / captionBgColour (fill) share
// .sgs-gallery__caption, which is already `position:absolute` (style.css) —
// HAND-BUILT ::after, not sgs_block_background_layer_css() (that helper's
// own position:relative would override the caption's absolute positioning,
// the same trap sgs/cart's badge/panel already document).
$sgs_gallery_caption_sel      = $root_sel . ' .sgs-gallery__caption';
$sgs_gallery_caption_bg_grad  = (string) ( $attributes['captionBgColourGradient'] ?? '' );
$sgs_gallery_caption_bg_paint = sgs_background_paint_decl( (string) $caption_bg_colour, $sgs_gallery_caption_bg_grad );
if ( '' !== $sgs_gallery_caption_bg_paint ) {
	$gallery_responsive_css .= $sgs_gallery_caption_sel . '::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;' . $sgs_gallery_caption_bg_paint . ';}';
}
$sgs_gallery_caption_grad      = (string) ( $attributes['captionColourGradient'] ?? '' );
$sgs_gallery_caption_effective = sgs_resolve_text_colour_or_gradient( (string) $caption_colour, $sgs_gallery_caption_grad );
if ( '' !== $sgs_gallery_caption_effective ) {
	$sgs_gallery_caption_decl = sgs_text_colour_decl( $sgs_gallery_caption_effective );
	if ( '' !== $sgs_gallery_caption_decl ) {
		$gallery_responsive_css .= $sgs_gallery_caption_sel . '{' . $sgs_gallery_caption_decl . ';}';
	}
	$gallery_responsive_css .= sgs_text_colour_gradient_fallback_rule( $sgs_gallery_caption_sel, $sgs_gallery_caption_effective );
}

// captionColour hover state (2026-09-07, colour-conformance bg-layer batch).
// Already safe from the background-clip precondition: captionBgColour lives
// permanently on its own ::after layer (above), never on $sgs_gallery_caption_sel
// itself, so no extra swap is needed here (mirrors sgs/before-after's labelColour).
$sgs_gallery_caption_hover_grad      = (string) ( $attributes['captionColourHoverGradient'] ?? '' );
$sgs_gallery_caption_hover_effective = sgs_resolve_text_colour_or_gradient( (string) ( $attributes['captionColourHover'] ?? '' ), $sgs_gallery_caption_hover_grad );
if ( '' !== $sgs_gallery_caption_hover_effective ) {
	$sgs_gallery_caption_hover_decl = sgs_text_colour_decl( $sgs_gallery_caption_hover_effective );
	if ( '' !== $sgs_gallery_caption_hover_decl ) {
		$gallery_responsive_css .= sgs_hover_state_rules( $sgs_gallery_caption_sel, $sgs_gallery_caption_hover_decl );
	}
	$gallery_responsive_css .= sgs_text_colour_gradient_fallback_rule( $sgs_gallery_caption_sel . ':hover', $sgs_gallery_caption_hover_effective );
}

// -------------------------------------------------------------------------
// Responsive gap tiers (gapTablet / gapMobile).
//
// WHY this lives here and not in SGS_Container_Wrapper: the wrapper DOES read
// gapTablet/gapMobile and emit `@media (max-width:1023.98px|767.98px){…{gap:…}}`,
// but it scopes those rules to the wrapper's own element — `.sgs-container-<uid>`
// (or its `>.sgs-container__inner` band). Neither is a grid in this block: the
// gallery's grid is the CHILD `.sgs-gallery__grid`, and style.css drives its
// gap off `var(--sgs-gap)` (style.css:40-42 grid/masonry, :94-98 carousel
// track sizing, :60/:66 masonry column-gap + item margin). So the wrapper's
// `gap:` declaration lands on a non-grid ancestor and is inert — which is why
// a client setting tablet/mobile spacing saw no change.
//
// The fix overrides the SAME custom property the block already consumes,
// rather than fighting for the `gap` declaration on the wrong element. One
// property re-point covers all three layouts (grid, masonry, carousel) at
// once, because every one of them reads `--sgs-gap`.
//
// Cascade: the wrapper emits the BASE `--sgs-gap` as a scoped
// `.sgs-container-<uid>{--sgs-gap:…}` rule (specificity 0,1,0 — extra_styles
// are scoped, never inlined, per Spec 32 FR-32-4 Facet B). $root_sel is
// `.sgs-gallery-<uid>.wp-block-sgs-gallery` (specificity 0,2,0), so these tier
// rules win on SPECIFICITY and are independent of stylesheet source order.
// Breakpoints are the project device-tier standard 1024/768 — identical to
// class-sgs-container-wrapper.php:1296-1301. These are stylesheet rules in the
// block's own scoped <style>, never inline (Spec 32).
$sgs_gallery_gap_tier = static function ( $value ) {
	$value = (string) $value;
	if ( '' === $value ) {
		return '';
	}
	// Back-compat, mirroring the base gap above: a bare numeric string is the
	// old own-RangeControl format and means pixels; a slug or raw CSS length
	// passes straight through to sgs_container_gap_value().
	if ( preg_match( '/^\d+$/', $value ) ) {
		$value .= 'px';
	}
	return sgs_container_gap_value( $value );
};

$gap_tablet = $sgs_gallery_gap_tier( $gap_obj['tablet'] ?? '' );
$gap_mobile = $sgs_gallery_gap_tier( $gap_obj['mobile'] ?? '' );

if ( '' !== $gap_tablet ) {
	$gallery_responsive_css .= SGS_Breakpoints::media( 'tablet' ) . '{' . $root_sel . '{--sgs-gap:' . $gap_tablet . '}}';
}
if ( '' !== $gap_mobile ) {
	$gallery_responsive_css .= SGS_Breakpoints::media( 'mobile' ) . '{' . $root_sel . '{--sgs-gap:' . $gap_mobile . '}}';
}

// Visible items per device (`visibleItems`): the items after the first N are hidden inside that device's own range. A tier
// with no value inherits the wider one; 0 shows every item. The ranges are disjoint (SGS_Breakpoints::query), so each
// device's rule stands alone and no rule has to undo another.
$sgs_gallery_visible_obj = sgs_responsive_normalise_object( $attributes['visibleItems'] ?? null );
$sgs_gallery_visible_eff = null;
foreach ( array(
	'desktop' => 'desktop',
	'tablet'  => 'tablet-only',
	'mobile'  => 'mobile',
) as $sgs_gallery_tier => $sgs_gallery_range ) {
	$sgs_gallery_raw = $sgs_gallery_visible_obj[ $sgs_gallery_tier ] ?? '';
	if ( '' !== $sgs_gallery_raw && null !== $sgs_gallery_raw && is_numeric( $sgs_gallery_raw ) ) {
		$sgs_gallery_visible_eff = absint( $sgs_gallery_raw );
	}
	if ( null !== $sgs_gallery_visible_eff && $sgs_gallery_visible_eff > 0 ) {
		$gallery_responsive_css .= SGS_Breakpoints::media( $sgs_gallery_range ) . '{' . $root_sel . ' .sgs-gallery__item:nth-child(n+' . ( $sgs_gallery_visible_eff + 1 ) . '){display:none;}}';
	}
}

// The item picture's size, crop, focal point, radius and shape come from the shared media renderer, item by item
// (sgs_gallery_render_item_media()); the tile's own ratio is this block-wide custom property per device.
if ( array() !== $sgs_gal_ratio_tiers ) {
	$gallery_responsive_css .= sgs_emit_responsive_css(
		$root_sel . ' .sgs-gallery__item',
		array(
			array(
				'value'     => $sgs_gal_ratio_tiers,
				'css'       => '--sgs-item-aspect',
				'transform' => static fn( $raw ): string => (string) $raw,
			),
		)
	);
}

$gallery_style_engine_args = array();

$gallery_color_args = array();
if ( isset( $attributes['style']['color']['text'] ) && '' !== $attributes['style']['color']['text'] ) {
	$gallery_color_args['text'] = (string) $attributes['style']['color']['text'];
}
if ( isset( $attributes['style']['color']['background'] ) && '' !== $attributes['style']['color']['background'] ) {
	$gallery_color_args['background'] = (string) $attributes['style']['color']['background'];
}
if ( isset( $attributes['style']['color']['gradient'] ) && '' !== $attributes['style']['color']['gradient'] ) {
	$gallery_color_args['gradient'] = (string) $attributes['style']['color']['gradient'];
}
if ( ! empty( $gallery_color_args ) ) {
	$gallery_style_engine_args['color'] = $gallery_color_args;
}

if ( ! empty( $gallery_style_engine_args ) ) {
	$gallery_scoped_styles = wp_style_engine_get_styles(
		$gallery_style_engine_args,
		array( 'selector' => $root_sel )
	);
	if ( ! empty( $gallery_scoped_styles['css'] ) ) {
		$gallery_responsive_css .= $gallery_scoped_styles['css'];
	}
}

// -------------------------------------------------------------------------
// Wrapper class and data attributes.
// -------------------------------------------------------------------------
$gallery_preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$gallery_preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

$wrapper_classes = implode( ' ', array_filter( [
	'sgs-gallery',
	'sgs-gallery--' . $layout,
	$enable_lightbox ? 'sgs-gallery--lightbox-enabled' : '',
	sgs_gallery_tile_class( $attributes ),
	// A real aspect ratio (not empty or auto): style.css fills each tile with its picture.
	array() !== $sgs_gal_ratio_tiers ? 'sgs-gallery--fixed-aspect' : '',
	$hover_shadow   ? 'sgs-has-hover'                 : '',
	( $show_captions && $caption_reveal ) ? 'sgs-gallery--caption-reveal' : '',
	$uid,
	// Skip-serialised `color` support also stops WP auto-adding the standard
	// has-*-color / has-*-background-color classes onto the wrapper — re-add
	// them manually (mirrors sgs/hero) so preset palette colours still resolve.
	'' !== $gallery_preset_text_slug ? 'has-text-color' : '',
	'' !== $gallery_preset_text_slug ? 'has-' . $gallery_preset_text_slug . '-color' : '',
	'' !== $gallery_preset_bg_slug   ? 'has-background' : '',
	'' !== $gallery_preset_bg_slug   ? 'has-' . $gallery_preset_bg_slug . '-background-color' : '',
] ) );

// Build extra_attrs — Interactivity API data-* attrs (view.js reads these).
$extra_attrs = array();
if ( $enable_lightbox ) {
	$extra_attrs['data-wp-interactive'] = 'sgs/gallery';
	$extra_attrs['data-wp-context']     = $context_data;
}
// Carousel autoplay/speed — only the carousel layout has anything to
// autoplay; other layouts never read these. view.js (initCarousel) reads
// galleryEl.dataset.autoplay as the literal string 'true'/'false' and
// dataset.speed as an integer-ms string, so match those shapes exactly.
if ( 'carousel' === $layout ) {
	$extra_attrs['data-autoplay'] = $carousel_autoplay ? 'true' : 'false';
	$extra_attrs['data-speed']    = (string) $carousel_speed;
}

// Build interior HTML via output buffer.
ob_start();
?>

	<?php /* ----------------------------------------------------------------
	       Gallery grid / masonry / carousel inner track
	       ---------------------------------------------------------------- */ ?>
	<div class="sgs-gallery__grid"<?php echo $sgs_gal_scroll_attr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- literal string built above. ?><?php echo $grid_fx_attr; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- $grid_fx_attr is built entirely from literal strings above, no dynamic value. ?>>

		<?php
		if ( empty( $images ) ) :
			// No items: the client's own message, or nothing (the editor canvas shows its own notice).
			$sgs_gallery_empty_message = trim( (string) ( $attributes['emptyMessage'] ?? '' ) );
			if ( '' !== $sgs_gallery_empty_message ) :
				?>
				<div class="sgs-gallery__empty" role="status"><p class="sgs-gallery__empty-text"><?php echo sgs_rich_text_kses( $sgs_gallery_empty_message ); ?></p></div>
				<?php
			endif;
		else :
			$sgs_gal_media_slot  = sgs_gallery_media_slot( $block );
			$sgs_gal_media_scope = $uid . '-media';
			$sgs_gal_media_cols  = array(
				'desktop' => $columns,
				'tablet'  => $columns_tablet,
				'mobile'  => $columns_mobile,
			);
			// A swipe row's cards are `scrollItemWidth` wide (not 1 / columns): the renderer holds each card to it.
			$sgs_gal_card_widths = sgs_media_device_values( $attributes['scrollItemWidth'] ?? null );
			foreach ( $sgs_gal_card_widths as $sgs_gal_card_device => $sgs_gal_card_width ) {
				if ( 'scroll' !== ( $sgs_gal_tiers[ $sgs_gal_card_device ] ?? '' ) ) {
					$sgs_gal_card_widths[ $sgs_gal_card_device ] = null;
				}
			}
			// The block-level media rules print once, with the first item that has a picture.
			$sgs_gal_block_rules = true;
			foreach ( $images as $index => $img ) :
				$img            = (array) $img;
				// Per-item decorative flag (WCAG 2.1 AA 1.1.1): alt is blanked and the renderer prints an empty alt.
				$img_decorative = ! empty( $img['decorative'] );
				$img_alt        = $img_decorative ? '' : esc_attr( wp_strip_all_tags( $img['alt'] ?? '' ) );
				$img_caption    = $show_captions ? esc_html( wp_strip_all_tags( $img['caption'] ?? '' ) ) : '';

				$item_media = sgs_gallery_render_item_media( $img, (int) $index, $attributes, $sgs_gal_media_slot, $sgs_gal_media_scope, $sgs_gal_media_cols, $sgs_gal_block_rules, $sgs_gal_card_widths );
				if ( '' !== $item_media['html'] ) {
					$sgs_gal_block_rules     = false;
					$gallery_responsive_css .= $item_media['css'];
				}
				$item_html = $item_media['html'];

				// The tile's stable key names it in the markup (data-gallery-item-key); reorder keeps each item's identity.
				$gallery_item_key = ! empty( $img['_key'] ) ? (string) $img['_key'] : 'idx-' . absint( $index );

				$sgs_gallery_link = sgs_gallery_item_link( $img );

				if ( array() !== $sgs_gallery_link ) :
					// A linked item is an <a> to its own destination; it never opens the lightbox.
					echo sgs_gallery_linked_item_html( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every part is escaped inside or before the call.
						$sgs_gallery_link,
						$gallery_item_key,
						$item_html,
						$img_alt,
						( $show_captions && $img_caption ) ? $img_caption : ''
					);

				elseif ( $enable_lightbox ) :
					// Each item is a button — clicking opens the lightbox at this index.
					?>
					<figure
						class="sgs-gallery__item"
						data-gallery-item-key="<?php echo esc_attr( $gallery_item_key ); ?>"
					>
						<button
							type="button"
							class="sgs-gallery__item-btn sgs-focus--inset"
							aria-label="<?php
								/* translators: %s: image alt text */
								printf( esc_attr__( 'View %s in lightbox', 'sgs-blocks' ), $img_alt ?: esc_attr__( 'image', 'sgs-blocks' ) );
							?>"
							data-wp-on--click="actions.openLightbox"
							data-wp-context="<?php echo esc_attr( wp_json_encode( array( 'currentIndex' => $sgs_gallery_lightbox_pos[ $index ] ?? $index ) ) ); ?>"
						>
							<div class="sgs-gallery__img-wrap">
								<?php echo $item_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by SGS_Media_Element::render() with per-attribute escaping. ?>
							</div>
						</button>
						<?php if ( $show_captions && $img_caption ) : ?>
							<figcaption class="sgs-gallery__caption">
								<?php echo $img_caption; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — already esc_html() above. ?>
							</figcaption>
						<?php endif; ?>
					</figure>
					<?php

				else :
					// No lightbox — plain figure.
					?>
					<figure
						class="sgs-gallery__item"
						data-gallery-item-key="<?php echo esc_attr( $gallery_item_key ); ?>"
					>
						<div class="sgs-gallery__img-wrap">
							<?php echo $item_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by SGS_Media_Element::render() with per-attribute escaping. ?>
						</div>
						<?php if ( $show_captions && $img_caption ) : ?>
							<figcaption class="sgs-gallery__caption">
								<?php echo $img_caption; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped — already esc_html() above. ?>
							</figcaption>
						<?php endif; ?>
					</figure>
					<?php

				endif;

			endforeach;
		endif;
		?>

	</div>
	<?php /* end .sgs-gallery__grid */ ?>

	<?php /* ----------------------------------------------------------------
	       Carousel controls (prev/next arrows + dots)
	       Only rendered when layout = carousel.
	       ---------------------------------------------------------------- */ ?>
	<?php if ( 'carousel' === $layout ) : ?>

		<?php if ( $carousel_show_arrows ) : ?>
			<button
				type="button"
				class="sgs-gallery__carousel-prev"
				aria-label="<?php esc_attr_e( 'Previous image', 'sgs-blocks' ); ?>"
			>
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
					<polyline points="15 18 9 12 15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
			</button>
			<button
				type="button"
				class="sgs-gallery__carousel-next"
				aria-label="<?php esc_attr_e( 'Next image', 'sgs-blocks' ); ?>"
			>
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
					<polyline points="9 18 15 12 9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
			</button>
		<?php endif; ?>

		<?php if ( $carousel_show_dots ) : ?>
			<div
				class="sgs-gallery__carousel-dots"
				role="tablist"
				aria-label="<?php esc_attr_e( 'Gallery navigation', 'sgs-blocks' ); ?>"
			></div>
		<?php endif; ?>

		<?php
		// Pause / play button (WCAG 2.2.2), the shared control, an option (carouselPauseButton, off
		// by default): rendered hidden, view.js shows it once autoplay runs (never under reduced motion).
		if ( $carousel_autoplay && ! empty( $attributes['carouselPauseButton'] ) ) {
			echo sgs_motion_pause_button( // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the helper escapes its own output.
				array(
					'block'     => 'sgs-gallery',
					'label'     => __( 'Pause slideshow', 'sgs-blocks' ),
					'placement' => 'inline',
				)
			);
		}
		?>

	<?php endif; ?>

	<?php /* ----------------------------------------------------------------
	       Lightbox modal — always in DOM, opened via dialog.showModal().
	       Only rendered when enableLightbox is true.
	       ---------------------------------------------------------------- */ ?>
	<?php if ( $enable_lightbox ) : ?>

		<?php
		/* A NATIVE <dialog>, opened with showModal() — NOT a <div> with a big
		   z-index. Measured live on canary 2242: the lightbox is sealed
		   inside `div.entry-content.wp-block-post-content`, which carries
		   `position:relative; z-index:1` on EVERY page, so `z-index:100000`
		   here lost to the sticky site header's `z-index:100` in the ROOT
		   stacking context. elementFromPoint over the open lightbox returned
		   `a.sgs-nav-bar-menu__link` (the header nav's own link class post-D1059
		   split). No number could have won that fight and no
		   container-scoped fix could either — only the top layer escapes an
		   ancestor stacking context. Mirrors sgs/modal, which already does
		   this, and inherits the UA focus trap + Escape for free.
		   `role`/`aria-modal` are deliberately ABSENT: showModal() supplies
		   both, and authoring them on a native dialog is redundant. */
		?>
		<dialog
			class="sgs-gallery__lightbox sgs-on-dark <?php echo esc_attr( $uid ); ?>"
			aria-label="<?php esc_attr_e( 'Image lightbox', 'sgs-blocks' ); ?>"
			data-wp-class--sgs-gallery__lightbox--open="state.isLightboxOpen"
			data-wp-on--close="actions.closeLightbox"
			data-wp-on--click="actions.closeOnBackdrop"
			data-wp-on-window--keydown="callbacks.onKeydown"
		>
			<button
				type="button"
				class="sgs-gallery__lightbox-close"
				aria-label="<?php esc_attr_e( 'Close lightbox', 'sgs-blocks' ); ?>"
				data-wp-on--click="actions.closeLightbox"
			>
				<svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
					<line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
					<line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
				</svg>
			</button>

			<button
				type="button"
				class="sgs-gallery__lightbox-prev"
				aria-label="<?php esc_attr_e( 'Previous image', 'sgs-blocks' ); ?>"
				data-wp-on--click="actions.prevImage"
			>
				<svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
					<polyline points="15 18 9 12 15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
			</button>

			<div class="sgs-gallery__lightbox-body">
				<img
					class="sgs-gallery__lightbox-img"
					data-wp-bind--src="state.currentFullUrl"
					data-wp-bind--alt="state.currentAlt"
					src=""
					alt=""
				/>
				<p
					class="sgs-gallery__lightbox-caption"
					data-wp-text="state.currentCaption"
				></p>
			</div>

			<button
				type="button"
				class="sgs-gallery__lightbox-next"
				aria-label="<?php esc_attr_e( 'Next image', 'sgs-blocks' ); ?>"
				data-wp-on--click="actions.nextImage"
			>
				<svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
					<polyline points="9 18 15 12 9 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
			</button>

			<p class="sgs-gallery__lightbox-counter" data-wp-text="state.counterText"></p>

		</dialog>

	<?php endif; ?>

<?php
$inner_html = ob_get_clean();

// Item-array stagger (Spec 38A FR-38A-26): the tiles come from the `mediaItems` attribute, so the container's stored
// `sgsMotion.stagger` settings become one scoped delay rule per tile, found by its `data-sgs-loop-i` index. Null (no
// stagger) leaves the tiles untagged; the string is only non-empty where the collector never flushes (the editor preview).
// The tiles are walked only when stagger settings are stored, so a gallery without one skips the HTML pass.
if ( ! empty( $attributes['sgsMotion']['stagger'] ) ) {
	$gallery_loop_tagged = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::tag_by_class( $inner_html, 'sgs-gallery__item' );
	$gallery_loop_style  = \SGS\Blocks\Motion\Sgs_Motion_Loop_Delays::item_array( 'sgs/gallery', $uid, $attributes, $gallery_loop_tagged['count'], '.sgs-gallery__item' );
	if ( null !== $gallery_loop_style ) {
		$inner_html = $gallery_loop_tagged['html'];
		echo $gallery_loop_style; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from integers and a sanitised class by Sgs_Motion_Loop_Delays.
	}
}

// Item tile (fill, border, radius, height, padding, contain fit) — after the per-item crop rules above.
$gallery_responsive_css .= sgs_gallery_tile_css( $attributes, $root_sel );

// Output the gallery's own scoped <style> (color/border no-inline re-emit).
// wp_strip_all_tags (NOT esc_html) blocks a </style> breakout while leaving

// ── Root border (width, style, colour, gradient ring, radius at three tiers)
// through the shared assembler. ──
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour'    => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
if ( $border['base'] ) {
	$gallery_responsive_css .= $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
}
if ( $border['hover'] ) {
	$gallery_responsive_css .= sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
$gallery_responsive_css .= implode( '', $border['rules'] );
if ( $border['tablet'] ) {
	$gallery_responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$gallery_responsive_css .= sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}

// Lightbox scrim (U-2 Addendum A, 2026-09-24) — the shared viewport scrim
// behind the lightbox, replacing its own hardcoded full-viewport background
// (style.css, now transparent). Only when the lightbox exists at all: the
// `open` selector matches the uid'd dialog only while it is a real top-layer
// modal (`:modal`), which never happens when $enable_lightbox is false (no
// <dialog> is even rendered in that case).
if ( $enable_lightbox ) {
	$gallery_responsive_css .= sgs_scrim_render( $attributes, $uid, array( 'open' => '.' . $uid . '.sgs-gallery__lightbox:modal' ) );

	// Lightbox buttons, caption and counter. The dialog sits outside the block root, so these scope to the dialog's own
	// classes. Each is opt-in: unset prints nothing.
	$sgs_gallery_button_text = sgs_text_decls(
		$attributes,
		array(
			'base'  => 'lightboxButtonColour',
			'hover' => 'lightboxButtonColourHover',
		)
	);
	$sgs_gallery_button_fill = sgs_fill_decls(
		$attributes,
		array(
			'base'  => 'lightboxButtonBackgroundColour',
			'hover' => 'lightboxButtonBackgroundColourHover',
		)
	);
	$sgs_gallery_button      = array(
		'normal' => array_merge( $sgs_gallery_button_text['normal'], $sgs_gallery_button_fill['normal'] ),
		'hover'  => array_merge( $sgs_gallery_button_text['hover'], $sgs_gallery_button_fill['hover'] ),
	);
	foreach ( array(
		' .sgs-gallery__lightbox-close'   => $sgs_gallery_button,
		' .sgs-gallery__lightbox-prev'    => $sgs_gallery_button,
		' .sgs-gallery__lightbox-next'    => $sgs_gallery_button,
		' .sgs-gallery__lightbox-caption' => sgs_text_decls(
			$attributes,
			array(
				'base'  => 'lightboxCaptionColour',
				'hover' => 'lightboxCaptionColourHover',
			)
		),
		' .sgs-gallery__lightbox-counter' => sgs_text_decls(
			$attributes,
			array(
				'base'  => 'lightboxCounterColour',
				'hover' => 'lightboxCounterColourHover',
			)
		),
	) as $sgs_gallery_part => $sgs_gallery_part_decls ) {
		$gallery_responsive_css .= sgs_emit_state_colour_css( '.' . $uid . '.sgs-gallery__lightbox' . $sgs_gallery_part, $sgs_gallery_part_decls['normal'], $sgs_gallery_part_decls['hover'] );
	}
}

// The gallery's grid is the child `.sgs-gallery__grid`, not the wrapper's own element. The
// wrapper is handed no `layout`, `columns` or `separators` (it would make its own element a
// grid with the image grid as one cell, and mark and style an element that is not the grid);
// the grid layout's grid settings are printed on the image grid instead.
$sgs_wrapper_attributes  = sgs_gallery_wrapper_attributes( $attributes );
$gallery_responsive_css .= sgs_gallery_grid_layout_css( $root_sel . ' .sgs-gallery__grid', $attributes );
// A device tier whose layout differs from the desktop one (and the swipe row's card width and edge padding).
// The image grid's scrollbar wherever it scrolls (includes/helpers-scrollbar.php): hidden unless the block chooses
// otherwise. A swipe row or carousel on desktop takes the whole choice here (a narrower tier that stops scrolling
// resets the width in its layout rule below); a grid that scrolls only on a narrower tier takes its width in that
// tier's rule (sgs_gallery_layout_declarations) and the rest of the choice here.
if ( $sgs_gal_tiers['carousel'] || $sgs_gal_tiers['scroll'] ) {
	$gallery_responsive_css .= sgs_scrollbar_css(
		$root_sel . ' .sgs-gallery__grid',
		sgs_scrollbar_style( $attributes['scrollbarStyle'] ?? null, 'hidden' ),
		'',
		in_array( $layout, array( 'carousel', 'scroll' ), true )
	);
}
$gallery_responsive_css .= sgs_gallery_layout_css( $root_sel . ' .sgs-gallery__grid', $attributes );
$gallery_responsive_css .= sgs_gallery_scroll_css( $root_sel . ' .sgs-gallery__grid', $attributes );
// The carousel's arrows, pause button and dots (the button kit, prefix `arrow`; the carousel dots kit, prefix `dot`): rules only for a look setting that is set.
$gallery_responsive_css .= sgs_carousel_controls_css(
	$attributes,
	$root_sel,
	array(
		'arrows' => array( '.sgs-gallery__carousel-prev', '.sgs-gallery__carousel-next', '.sgs-gallery__pause' ),
		'dots'   => '.sgs-gallery__carousel-dots',
		'dot'    => '.sgs-gallery__dot',
		'active' => '.sgs-gallery__dot--active',
	)
);

// Lines between the grid layout's items: the shared Separators setting
// (includes/helpers-separators.php), flow path, on the image grid. Masonry and carousel
// draw none.
if ( 'grid' === $layout ) {
	$sgs_gal_sep_css = sgs_separators_css(
		$attributes['separators'] ?? array(),
		array(
			'list'     => $root_sel . ' .sgs-gallery__grid',
			'layout'   => 'flow',
			'gap_expr' => array(
				'row'    => 'var(--sgs-gap, 16px)',
				'column' => 'var(--sgs-gap, 16px)',
			),
		),
		sgs_separators_caps( 'sgs/gallery' )
	);
	if ( '' !== $sgs_gal_sep_css ) {
		$gallery_responsive_css           .= $sgs_gal_sep_css;
		$wrapper_classes                  .= ' ' . sgs_separators_root_attrs( '.sgs-gallery__grid' )['class'];
		$extra_attrs['data-sgs-sep-list']  = '.sgs-gallery__grid';
	}
}

// CSS combinators like `>` intact. Every value reaching $gallery_responsive_css
// is pre-sanitised (sgs_css_length_value() / sgs_css_keyword_sanitise() / wp_style_engine_get_styles),
// so no un-sanitised value survives to here.
if ( $gallery_responsive_css ) {
	// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_strip_all_tags() applied below; $gallery_responsive_css built from pre-sanitised values only.
	printf( '<style id="%s">%s</style>', esc_attr( $uid ), wp_strip_all_tags( $gallery_responsive_css ) );
}

// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- SGS_Container_Wrapper::render() escapes all output internally; variables are pre-sanitised above.
echo SGS_Container_Wrapper::render(
	$sgs_wrapper_attributes,
	$block,
	$inner_html,
	'layout',
	array(
		'tag'              => 'div',
		'extra_classes'    => explode( ' ', $wrapper_classes ),
		'extra_styles'     => array( $inline_styles ),
		'extra_attrs'      => $extra_attrs,
		// Spec 37 FR-37-16 (Spec 35 Phase 1.4, 2026-08-10): padding / margin /
		// max-width / content-width are stored as the {desktop,tablet,mobile}
		// object model, and sgs_emit_responsive_css() owns their responsive CSS.
		//
		// Safe for this block's OTHER responsive attrs: the flag only diverts a
		// value that is actually array-shaped. gap ("16") and the
		// gridTemplateColumns* family are flat strings here, so every is_array()
		// guard in the wrapper leaves them on the legacy scalar path unchanged —
		// the wrapper's own comment states that flipping this flag "never breaks
		// an un-migrated instance's columns".
		'container_queries' => true,
	)
);
// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
