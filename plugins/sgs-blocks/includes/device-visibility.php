<?php
/**
 * Device visibility — server-side class injection.
 *
 * Adds sgs-hide-mobile, sgs-hide-tablet, sgs-hide-desktop CSS classes
 * to block wrapper elements based on the sgsHideOnMobile, sgsHideOnTablet,
 * and sgsHideOnDesktop block attributes.
 *
 * Works with ALL block types (core and SGS, static and dynamic).
 * The display:none media queries are GENERATED from the canonical
 * SGS_Breakpoints source (mobile <= 767px, tablet 768–1023px, desktop
 * >= 1024px) and injected as inline CSS on the extensions stylesheet — so
 * there is ONE breakpoint source shared with the Spec 37 FR-37-16 responsive
 * engine (FP-1), never a second hardcoded 600/1024 pair. Content remains in the
 * DOM for SEO (display:none only hides visually).
 *
 * -------------------------------------------------------------------------
 * COEXISTENCE NOTE — WP 7.0 native block visibility (Decision 25, Phase 6)
 * -------------------------------------------------------------------------
 *
 * WordPress 7.0 ships native device-type show/hide controls in the block
 * toolbar and inspector sidebar. The native system uses the block support
 * key `'visibility'` in block.json and stores state in
 * `block.metadata.blockVisibility.viewport` with three keys:
 * mobile (<= 480px), tablet (480–782px), desktop (> 782px).
 *
 * PRECEDENCE RULE — two UIs coexist short-term:
 *
 *   1. WP-native visibility (preferred for simple show/hide): operator
 *      controls appear in every block's toolbar and inspector automatically
 *      once a block declares `"visibility": true` in its block.json supports.
 *      This extension does NOT interfere with native visibility.
 *
 *   2. SGS device-visibility extension (this file): use ONLY when native
 *      visibility is insufficient — for example, combined conditions such as
 *      "show on mobile AND only when logged-in", or breakpoints that differ
 *      from WP-native's fixed three sizes.
 *
 * RETIRE CRITERIA: When WP-native visibility reaches feature parity with
 * all condition types supported here (combined conditions, custom breakpoints,
 * login-state etc.), this extension will be retired. Expected WP 7.1 adds
 * configurable breakpoints and theme.json integration.
 *
 * SGS blocks do NOT currently declare `"visibility": true` in block.json
 * because this extension provides a superset of the native feature.
 * Add `"supports": { "visibility": true }` to any block's block.json to
 * opt that block into the native WP toolbar/inspector panel in ADDITION to
 * this extension's controls.
 *
 * @see https://make.wordpress.org/core/2026/03/15/block-visibility-in-wordpress-7-0/
 * -------------------------------------------------------------------------
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

// The canonical device-tier breakpoint source (mobile <= 767, tablet <= 1023).
require_once __DIR__ . '/class-sgs-breakpoints.php';

add_filter( 'render_block', __NAMESPACE__ . '\\inject_device_visibility_classes', 10, 2 );

// A block inside a mega panel marked "nav bar only" or "drawer only" (`sgsShowIn`) is not rendered at all in the
// other context, so no hidden duplicate reaches the page and its CSS is never collected.
add_filter( 'pre_render_block', __NAMESPACE__ . '\\skip_block_outside_its_mega_context', 10, 2 );

// Inject the generated hide-* media queries onto the extensions stylesheet
// (priority 20 so the sgs-extensions / sgs-extensions-editor handles are
// already registered by class-sgs-blocks at priority 10).
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\\enqueue_device_visibility_css', 20 );
// The editor arm hooks `enqueue_block_assets`, NOT `enqueue_block_editor_assets`
// (changed 2026-07-31). It must fire on the SAME event as the parent style it
// attaches to — `Sgs_Blocks::enqueue_editor_extension_styles()` moved to the
// iframe-aware hook to stop WP core warning that the style "was added to the
// iframe incorrectly". `enqueue_device_visibility_editor_css()` is guarded on
// `wp_style_is( 'sgs-extensions-editor', 'enqueued' )`, so leaving it on the old
// hook would make that guard evaluate false and delete these media queries from
// the editor SILENTLY — no error, no warning, just no device visibility. The
// guard is also what makes this safe on the front end, where `enqueue_block_assets`
// fires too but `sgs-extensions-editor` is never enqueued.
add_action( 'enqueue_block_assets', __NAMESPACE__ . '\\enqueue_device_visibility_editor_css', 20 );

/**
 * Build the device-visibility media queries from the canonical breakpoint source.
 *
 * Emits exactly three rules whose bounds are DERIVED from SGS_Breakpoints
 * (the Spec 37 FR-37-16 / FP-1 single source), never a hardcoded pair:
 *   - .sgs-hide-mobile  : up to MOBILE_MAX + 0.98px   (767.98)
 *   - .sgs-hide-tablet  : MOBILE_MAX + 1 .. TABLET_MAX + 0.98px (768 to 1023.98)
 *   - .sgs-hide-desktop : from TABLET_MAX + 1          (1024)
 *
 * The upper bounds carry the `.98px` the media pipeline already uses
 * (`SGS_Breakpoints::query()`, the Bootstrap convention). A zoomed
 * browser or a scaled display gives a viewport such as 1023.4px, which a
 * whole-pixel upper bound at 1023 and a lower bound at 1024 would both miss: an
 * element hidden on desktop and its twin hidden on tablet and phone would both
 * show. With the fractional upper bounds every viewport width from 0 to 767.98px is mobile,
 * 768 to 1023.98px is tablet and 1024px up is desktop; only the 0.02px between
 * 767.98 and 768 (and between 1023.98 and 1024) matches no tier, and no device
 * viewport lands there.
 *
 * @return string The generated CSS.
 */
function device_visibility_css(): string {
	return sprintf(
		'@media %1$s{.sgs-hide-mobile{display:none !important;}}' .
		'@media %2$s{.sgs-hide-tablet{display:none !important;}}' .
		'@media %3$s{.sgs-hide-desktop{display:none !important;}}',
		\SGS_Breakpoints::query_fractional( 'mobile' ),
		\SGS_Breakpoints::query_fractional( 'tablet-only' ),
		\SGS_Breakpoints::query_fractional( 'desktop' )
	);
}

/**
 * Attach the generated visibility CSS to the frontend extensions stylesheet.
 */
function enqueue_device_visibility_css(): void {
	if ( wp_style_is( 'sgs-extensions', 'enqueued' ) ) {
		wp_add_inline_style( 'sgs-extensions', device_visibility_css() );
	}
}

/**
 * Attach the generated visibility CSS to the editor extensions stylesheet,
 * so the editor preview hides at the same breakpoints as the frontend.
 */
function enqueue_device_visibility_editor_css(): void {
	if ( wp_style_is( 'sgs-extensions-editor', 'enqueued' ) ) {
		wp_add_inline_style( 'sgs-extensions-editor', device_visibility_css() );
	}
}

/**
 * Whether a block marked with `sgsShowIn` prints in the mega-panel context now rendering.
 *
 * `''` (the default) prints everywhere. `bar` prints in the nav bar's dropdown and `drawer` in the mobile nav
 * drawer's copy of the panel. The context is the top of the stack `sgs_mega_render_item_panel()` pushes
 * (`sgs_mega_render_context()`: `''` for the bar, `drawer` for the drawer). The setting acts only while a mega panel
 * renders (the stack holds a context): a block printed anywhere else has no second copy to choose between and always
 * prints. An unknown value prints everywhere.
 *
 * @param mixed $show_in The block's `sgsShowIn` attribute.
 * @return bool True when the block prints.
 */
function mega_show_in_allows( $show_in ): bool {
	if ( 'bar' !== $show_in && 'drawer' !== $show_in ) {
		return true;
	}
	$stack = $GLOBALS['sgs_mega_render_context_stack'] ?? array();
	if ( ! is_array( $stack ) || empty( $stack ) || ! function_exists( 'sgs_mega_render_context' ) ) {
		return true;
	}
	$now = 'drawer' === \sgs_mega_render_context() ? 'drawer' : 'bar';
	return $show_in === $now;
}

/**
 * `pre_render_block` filter: an empty string for a block whose `sgsShowIn` is the other mega-panel context.
 *
 * @param string|null $pre_render   Short-circuit value so far (null: render normally).
 * @param array       $parsed_block The parsed block (blockName, attrs, ...).
 * @return string|null '' to drop the block, otherwise the value unchanged.
 */
function skip_block_outside_its_mega_context( $pre_render, $parsed_block ) {
	if ( null !== $pre_render || ! is_array( $parsed_block ) ) {
		return $pre_render;
	}
	$show_in = $parsed_block['attrs']['sgsShowIn'] ?? '';
	return mega_show_in_allows( $show_in ) ? $pre_render : '';
}

/**
 * Inject device visibility CSS classes into the rendered block HTML.
 *
 * Reads the sgsHideOnMobile, sgsHideOnTablet, and sgsHideOnDesktop
 * boolean attributes and adds the corresponding CSS classes to the
 * outermost wrapper element of the block.
 *
 * @param string $block_content The rendered block HTML.
 * @param array  $block         The parsed block data including attrs.
 * @return string Modified block HTML with visibility classes.
 */
function inject_device_visibility_classes( string $block_content, array $block ): string {
	// Skip empty blocks (spacers, separators with no wrapper, etc.).
	if ( empty( $block_content ) || empty( $block['blockName'] ) ) {
		return $block_content;
	}

	$attrs = $block['attrs'] ?? [];

	// Collect the classes to add.
	$classes = [];

	if ( ! empty( $attrs['sgsHideOnMobile'] ) ) {
		$classes[] = 'sgs-hide-mobile';
	}

	if ( ! empty( $attrs['sgsHideOnTablet'] ) ) {
		$classes[] = 'sgs-hide-tablet';
	}

	if ( ! empty( $attrs['sgsHideOnDesktop'] ) ) {
		$classes[] = 'sgs-hide-desktop';
	}

	// "When the menu collapses to a burger" (Wave 3C U-10). The header writes
	// the matching rules at its burger-owning menu's collapse point
	// (site-header/render.php); the JS twin is responsive-visibility.js's
	// COLLAPSE_CLASSES. An off-list value adds nothing.
	$collapse_classes = array(
		'hide' => 'sgs-hide-collapsed',
		'only' => 'sgs-only-collapsed',
	);
	$collapse_value   = (string) ( $attrs['sgsCollapseVisibility'] ?? '' );
	if ( isset( $collapse_classes[ $collapse_value ] ) ) {
		$classes[] = $collapse_classes[ $collapse_value ];
	}

	// Nothing to do if no visibility attributes are set.
	if ( empty( $classes ) ) {
		return $block_content;
	}

	$new_classes = implode( ' ', $classes );

	// Use the WP HTML Tag Processor for safe, standards-compliant manipulation.
	$processor = new \WP_HTML_Tag_Processor( $block_content );

	// Advance to the first VISIBLE wrapper tag, skipping any leading scoped
	// <style>/<script> the block emits (the no-inline contract prepends a
	// scoped <style> to many blocks). Without this, the visibility class lands
	// on the <style> tag — which the CSS collector then lifts to <head>, so the
	// class silently vanishes and the wrapper never hides. Universal fix.
	$found_wrapper = false;
	while ( $processor->next_tag() ) {
		$tag = $processor->get_tag();
		if ( 'STYLE' !== $tag && 'SCRIPT' !== $tag ) {
			$found_wrapper = true;
			break;
		}
	}

	if ( $found_wrapper ) {
		$existing_class = $processor->get_attribute( 'class' );

		if ( $existing_class ) {
			// Avoid duplicate classes if the static save already added them.
			foreach ( $classes as $class ) {
				if ( false === strpos( $existing_class, $class ) ) {
					$processor->add_class( $class );
				}
			}
		} else {
			$processor->set_attribute( 'class', $new_classes );
		}

		return $processor->get_updated_html();
	}

	// If we couldn't find a tag (unusual), return unchanged.
	return $block_content;
}
