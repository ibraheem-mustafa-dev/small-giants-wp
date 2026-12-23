<?php
/**
 * SGS per-instance scoped-CSS registry / collector (P-STYLE-TAG-CONSOLIDATION).
 *
 * Spec 32 §6.2 / FR-32-11. Every SGS block emits its per-instance scoped CSS as
 * a `<style>` tag inside its rendered HTML (§6.1(b) — the sanctioned no-inline
 * mechanism). Emitted per-instance that is ~100 scattered `<style>` tags / ~33KB
 * in the page body (measured live page 8, 2026-07-12). This collector CONSOLIDATES
 * them: a single late `render_block` filter lifts every SGS block's `<style>` tag
 * out of its rendered output into a per-request buffer, and ONE output-buffer
 * callback places the consolidated CSS in the `<head>` — as an inline `<style>`
 * ('head' mode, the default) or a cached external `<link>` ('file' mode). See
 * §6.2(b). The mode is operator-selectable (SGS → CSS Output settings).
 *
 * WHY a render_block chokepoint, not ~60 per-block emit-site edits: the /qc-council
 * (2026-07-12) found SGS emits its scoped `<style>` via 6 structurally-distinct
 * shapes across ~60 render.php + the container wrapper + custom-css.php. All 6
 * shapes produce a `<style>` tag IN THE BLOCK'S RENDERED HTML, so a single filter
 * that lifts `<style>` tags from each sgs/* block's output captures all of them
 * universally (FP-9) — no per-shape audit, no risk of missing a block, and the
 * container wrapper (prepended tag) + custom-css residual (appended tag) are both
 * caught without touching either file.
 *
 * residual precedence (Spec 32 FR-32-13): custom-css.php APPENDS its
 * `sgsCustomCss` residual `<style>` after the block's own output (priority 10).
 * This filter runs LATER (priority 99), so for each block the tags appear in
 * document order [block-own … residual] and are buffered in that order —
 * source-order precedence is preserved intact. Nested blocks: a child's
 * render_block fires (and its `<style>` is lifted) before its parent's, so a
 * parent never double-counts a child's CSS.
 *
 * EDITOR PARITY (/qc-council CRITICAL): ServerSideRender / the block-renderer
 * REST route has no `wp_footer`, so the editor MUST keep the block's `<style>`
 * inline. The predicate is `! is_admin() && ! wp_is_serving_rest_request()` — the
 * naive `! is_admin()` is WRONG (is_admin() is false during REST), which would
 * route the editor preview into a buffer that never flushes → unstyled canvas.
 *
 * @package SGS\Blocks
 * @since   1.17.0
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/media/lead-image-preload.php';
require_once __DIR__ . '/helpers-hover-state.php';

/**
 * Per-request buffer of consolidated scoped CSS, keyed by a content hash so
 * identical block instances (deterministic md5-of-attributes uids) collapse to
 * one rule. Insertion order is preserved (PHP arrays iterate insertion-ordered;
 * overwriting a key does NOT move it) — do NOT sort/regroup this on flush.
 *
 * @var array<string,string>
 */
$GLOBALS['sgs_collected_css'] = array();

/**
 * True only for a genuine front-end page render — NOT the block-editor's
 * ServerSideRender / block-renderer REST preview (which has no wp_footer).
 *
 * @return bool
 */
function sgs_is_frontend_render(): bool {
	if ( \is_admin() ) {
		return false;
	}
	// wp_is_serving_rest_request() is native since WP 6.5, always available
	// at the plugin's 6.7 floor; REST_REQUEST constant is the
	// belt-and-braces fallback for the block-renderer REST route.
	if ( \wp_is_serving_rest_request() ) {
		return false;
	}
	if ( \defined( 'REST_REQUEST' ) && \REST_REQUEST ) {
		return false;
	}
	return true;
}

/**
 * Register a finished scoped-CSS string into the per-request buffer. Deduped by
 * content hash; insertion order preserved for an earlier change residual precedence.
 *
 * @param string $css Already-sanitised CSS text (no `<style>` wrapper).
 * @return void
 */
function sgs_collect_css( string $css ): void {
	$css = \trim( $css );
	if ( '' === $css ) {
		return;
	}
	// A fenced shared group (helpers-shared-rules.php) inside a block's one `<style>` is cut out here, as sgs_style_tags()
	// cuts it into a tag of its own: each stretch is collected in order, so the shared text is kept once, where the first
	// instance printed it, whichever way the block printed its CSS.
	if ( \defined( 'SGS_SHARED_RULES_OPEN' ) && false !== \strpos( $css, \SGS_SHARED_RULES_OPEN ) ) {
		$parts = \preg_split( '#' . \preg_quote( \SGS_SHARED_RULES_OPEN, '#' ) . '(.*?)' . \preg_quote( \SGS_SHARED_RULES_CLOSE, '#' ) . '#s', $css, -1, PREG_SPLIT_DELIM_CAPTURE );
		if ( \is_array( $parts ) && \count( $parts ) > 1 ) {
			foreach ( $parts as $part ) {
				sgs_collect_css( $part );
			}
			return;
		}
	}
	$key = \md5( $css );
	if ( ! isset( $GLOBALS['sgs_collected_css'][ $key ] ) ) {
		$GLOBALS['sgs_collected_css'][ $key ] = $css;
	}
}

/**
 * Lift filter (render_block): on the front end, pull every `<style>` tag out of
 * an sgs/* block's rendered HTML into the buffer and return the HTML without them.
 * In the editor (REST) the block's `<style>` is left inline, unchanged.
 *
 * Scoped to sgs/* blocks so a core/html block (or any non-SGS block) that
 * legitimately contains a `<style>` is never touched.
 *
 * @param string $block_content Rendered block HTML.
 * @param array  $block         Parsed block (blockName, attrs, …).
 * @return string
 */
function sgs_lift_block_css( string $block_content, array $block ): string {
	if ( '' === $block_content ) {
		return $block_content;
	}
	if ( false === \strpos( $block_content, '<style' ) ) {
		return $block_content;
	}
	// Editor preview (REST) has no wp_footer flush — keep the CSS inline.
	if ( ! sgs_is_frontend_render() ) {
		return $block_content;
	}

	// An sgs/* block: lift every `<style …>…</style>` in document order. SGS CSS is
	// sanitised at source, so no nested `</style>` can occur. Any other block: lift
	// only the Additional-CSS residual custom-css.php appended (Spec 32 FR-32-20), so
	// a core/html block's own `<style>` is left where its author put it.
	$name    = (string) ( $block['blockName'] ?? '' );
	$pattern = 0 === \strpos( $name, 'sgs/' )
		? '#<style\b[^>]*>(.*?)</style>#is'
		: '#<style id="sgs-custom-css-[a-z0-9-]+">(.*?)</style>#is';
	return (string) \preg_replace_callback(
		$pattern,
		static function ( $m ) {
			sgs_collect_css( $m[1] );
			return '';
		},
		$block_content
	);
}
\add_filter( 'render_block', __NAMESPACE__ . '\\sgs_lift_block_css', 99, 2 );

/*
 * ─────────────────────────────────────────────────────────────────────────────
 * Head-placement + output modes. Spec 32 §6.2(b).
 *
 * ONE output buffer (template_redirect) places the consolidated CSS into the
 * `<head>` on EVERY front-end render — inline `<style>` ('head' mode, default) or a
 * cached content-hashed external `<link>` ('file' mode), injected right
 * before `</head>` so it follows the block style.css handles (per-instance
 * overrides win by source order). Placing it every render makes the output
 * self-consistent under full-page caching (the cached HTML always carries the
 * matching link/style) — there is NO pointer, NO cold/warm transition, and NO
 * cache-freeze (the failure LiteSpeed's page cache caused an earlier
 * generate-then-serve design, reproduced live 2026-07-12 then removed here).
 *
 * File-mode invalidation is automatic: changed CSS → new content hash → new
 * filename → the freshly-rendered HTML links it. A global CSS epoch (prefixed on
 * the filename) is bumped on a save of public content (pages, wp_template,
 * wp_template_part, wp_global_styles and product are all CPTs → covers content,
 * template and global-styles edits: sgs_css_on_save) and on plugin deploy (version+mtime signature) — each bump purges
 * the LiteSpeed full-page cache (so cached HTML re-renders) and GCs orphaned
 * files. Uploads not writable → self-contained inline fallback.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Output mode for the page-specific CSS (admin-selectable on SGS → CSS Output,
 * still filterable):
 *   'head' — DEFAULT — one inline `<style>` before `</head>`. The CSS differs on
 *            every page, so a file would gain no caching and cost one
 *            render-blocking request (Spec 32 FR-32-32).
 *   'file' — one cached, content-hashed external stylesheet `<link>`.
 * Filter: `sgs_css_output_mode`.
 *
 * @return string
 */
function sgs_css_output_mode(): string {
	$mode = \get_option( 'sgs_css_output_mode', 'head' );
	$mode = \apply_filters( 'sgs_css_output_mode', $mode );
	// 'inline' is a legacy alias for 'head'.
	return 'file' === $mode ? 'file' : 'head';
}

/**
 * Open ONE output buffer for a genuine front-end page render (both 'head' and
 * 'file' modes) so the consolidated CSS — only known after the blocks render —
 * can be placed into the `<head>`. A single disciplined ob_start with one
 * matching callback: no nesting, no third-party dependency, no per-view pointer.
 * Never runs in the editor's ServerSideRender REST route (that keeps inline).
 *
 * @return void
 */
function sgs_css_start_buffer(): void {
	if ( ! sgs_is_frontend_render() ) {
		return;
	}
	\ob_start( __NAMESPACE__ . '\\sgs_css_inject' );
}
\add_action( 'template_redirect', __NAMESPACE__ . '\\sgs_css_start_buffer', 0 );

/**
 * Output-buffer callback: place the consolidated CSS into the `<head>` (right
 * before `</head>`, so it follows the block style.css handles WP already printed
 * and per-instance overrides win by source order). In 'head' mode an inline
 * `<style>`; in 'file' mode a `<link>` to a cached content-hashed external file
 * (inline `<style>` fallback if the file cannot be written).
 *
 * Because the CSS is placed on EVERY render, the output is self-consistent even
 * under a full-page cache (the cached HTML always carries the matching
 * link/style, and its content-hashed file still exists) — so there is no pointer,
 * no cold/warm transition, and no cache-freeze (the failure LiteSpeed's page
 * cache caused the earlier generate-then-serve design). Invalidation is
 * automatic: changed CSS → new hash → new filename → the freshly-rendered HTML
 * links it; the epoch bump + LiteSpeed purge refresh any cached HTML.
 *
 * The same pass first adds the head preload of the page's lead image
 * (`media/lead-image-preload.php::sgs_lead_image_preload`), whether or not any
 * CSS was collected.
 *
 * @param string $html Full buffered page HTML.
 * @return string
 */
function sgs_css_inject( string $html ): string {
	return sgs_css_place( sgs_lead_image_preload( $html ) );
}

/**
 * Place the consolidated CSS into the `<head>` (see sgs_css_inject()).
 *
 * @param string $html Full buffered page HTML.
 * @return string
 */
function sgs_css_place( string $html ): string {
	if ( empty( $GLOBALS['sgs_collected_css'] ) ) {
		return $html;
	}
	// Insertion order = document order (residual-last per block). Do NOT sort. Every hover rule leaves under the
	// hover-on-touch contract (helpers-hover-state.php::sgs_touch_hover_css), whichever emitter printed it.
	$css = \sgs_touch_hover_css( \wp_strip_all_tags( \implode( '', $GLOBALS['sgs_collected_css'] ) ) );
	if ( '' === \trim( $css ) ) {
		return $html;
	}

	$markup = '';
	if ( 'file' === sgs_css_output_mode() && sgs_css_is_writable() ) {
		$url = sgs_css_write_file( 'sgs-' . sgs_css_epoch() . '-' . \md5( $css ), $css );
		if ( null !== $url ) {
			// phpcs:ignore WordPress.WP.EnqueuedResources.NonEnqueuedStylesheet -- injected into the already-printed <head> via the output buffer; wp_enqueue_style cannot place it here (the buffer runs after wp_head).
			$markup = '<link rel="stylesheet" id="sgs-blocks-collected-css" href="' . \esc_url( $url ) . '" media="all" />';
		}
	}
	if ( '' === $markup ) {
		// 'head' mode, or a file-mode write failure → self-contained inline fallback.
		$markup = '<style id="sgs-blocks-collected">' . $css . '</style>'; // CSS pre-sanitised at source + wp_strip_all_tags above.
	}

	$pos = \stripos( $html, '</head>' );
	if ( false === $pos ) {
		return $html . $markup;
	}
	return \substr( $html, 0, $pos ) . $markup . \substr( $html, $pos );
}

/**
 * The uploads sub-directory (path + url) for consolidated CSS files.
 *
 * @return array{path:string,url:string}
 */
function sgs_css_dir(): array {
	$up = \wp_upload_dir();
	return array(
		'path' => \trailingslashit( $up['basedir'] ) . 'sgs-css',
		'url'  => \trailingslashit( $up['baseurl'] ) . 'sgs-css',
	);
}

/**
 * Current global CSS epoch. Baked into every filename + pointer so a bump makes
 * every stored pointer stale by construction.
 *
 * @return int
 */
function sgs_css_epoch(): int {
	return (int) \get_option( 'sgs_css_epoch', 1 );
}

/**
 * Bump the epoch (invalidate all pointers), purge the LiteSpeed full-page cache,
 * and GC now-orphaned files.
 *
 * @return void
 */
function sgs_css_bump_epoch(): void {
	\update_option( 'sgs_css_epoch', sgs_css_epoch() + 1, false );
	if ( \has_action( 'litespeed_purge_all' ) ) {
		\do_action( 'litespeed_purge_all' );
	}
	sgs_css_gc();
}

/**
 * A content / template / template-part / global-styles / product save bumps the epoch when the public can see the post
 * now or could before the save: a publish, an edit of published content, an unpublish or a binning. A draft, auto-draft,
 * private post or order changes no public page, so the page cache stays.
 *
 * Hooked on the status transition, which `wp_insert_post()` fires with the old status on every save.
 *
 * @param string   $new_status Status after the save.
 * @param string   $old_status Status before it.
 * @param \WP_Post $post       The saved post.
 * @return void
 */
function sgs_css_on_save( $new_status, $old_status, $post ): void {
	if ( 'revision' === $post->post_type ) {
		return;
	}
	if ( \is_post_status_viewable( $new_status ) || \is_post_status_viewable( $old_status ) ) {
		sgs_css_bump_epoch();
	}
}
\add_action( 'transition_post_status', __NAMESPACE__ . '\\sgs_css_on_save', 10, 3 );

/**
 * Init: bump the epoch once after a plugin deploy (version + main-file mtime
 * signature change) — catches render-logic changes that fire no save_post.
 *
 * @return void
 */
function sgs_css_check_deploy(): void {
	$sig    = \SGS_BLOCKS_VERSION . '|' . (string) @\filemtime( \SGS_BLOCKS_PATH . 'sgs-blocks.php' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- filemtime may warn on a race; the null path is handled.
	$stored = \get_option( 'sgs_css_plugin_sig' );
	if ( $stored === $sig ) {
		return;
	}
	\update_option( 'sgs_css_plugin_sig', $sig, false );
	if ( false !== $stored ) { // Not the first-ever install.
		sgs_css_bump_epoch();
	}
}
\add_action( 'init', __NAMESPACE__ . '\\sgs_css_check_deploy' );

/**
 * Whether the uploads CSS dir is writable (cached per request).
 *
 * @return bool
 */
function sgs_css_is_writable(): bool {
	static $writable = null;
	if ( null !== $writable ) {
		return $writable;
	}
	$dir      = sgs_css_dir()['path'];
	$writable = \wp_mkdir_p( $dir ) && \wp_is_writable( $dir );
	return $writable;
}

/**
 * Write the immutable-cache .htaccess once (content-hashed filenames are safe to
 * cache forever).
 *
 * @param string $dir CSS dir path.
 * @return void
 */
function sgs_css_write_htaccess( string $dir ): void {
	$ht = $dir . '/.htaccess';
	if ( \file_exists( $ht ) ) {
		return;
	}
	$rules  = "<IfModule mod_headers.c>\n";
	$rules .= "<FilesMatch \"\\.css$\">\n";
	$rules .= "Header set Cache-Control \"public, max-age=31536000, immutable\"\n";
	$rules .= "</FilesMatch>\n</IfModule>\n";
	@\file_put_contents( $ht, $rules ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents, WordPress.PHP.NoSilencedErrors.Discouraged -- one-time best-effort header rule; inline fallback covers a write failure.
}

/**
 * Atomically write the consolidated CSS to a content-hashed file (tmp + rename).
 *
 * @param string $name Epoch-and-hash basename (no extension).
 * @param string $css  Consolidated CSS.
 * @return string|null Public URL, or null on failure (caller stays inline).
 */
function sgs_css_write_file( string $name, string $css ): ?string {
	if ( ! sgs_css_is_writable() ) {
		return null;
	}
	$d = sgs_css_dir();
	sgs_css_write_htaccess( $d['path'] );
	$file = $d['path'] . '/' . $name . '.css';
	$url  = $d['url'] . '/' . $name . '.css';
	if ( \file_exists( $file ) ) {
		return $url;
	}
	$tmp = $file . '.' . \wp_generate_password( 8, false ) . '.tmp';
	// phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.PHP.NoSilencedErrors.Discouraged -- atomic tmp+rename needs native fs ops; failure falls back to inline.
	if ( false === \file_put_contents( $tmp, $css ) ) {
		return null;
	}
	if ( ! @\rename( $tmp, $file ) ) {
		@\unlink( $tmp );
		return \file_exists( $file ) ? $url : null;
	}
	// phpcs:enable WordPress.WP.AlternativeFunctions, WordPress.PHP.NoSilencedErrors.Discouraged
	return $url;
}

/**
 * Delete consolidated CSS files that do not belong to the current epoch.
 *
 * @return void
 */
function sgs_css_gc(): void {
	$prefix = 'sgs-' . sgs_css_epoch() . '-';
	foreach ( (array) \glob( sgs_css_dir()['path'] . '/sgs-*.css' ) as $f ) {
		if ( 0 !== \strpos( \basename( (string) $f ), $prefix ) ) {
			@\unlink( $f ); // phpcs:ignore WordPress.WP.AlternativeFunctions.unlink_unlink, WordPress.PHP.NoSilencedErrors.Discouraged -- best-effort orphan GC.
		}
	}
}
