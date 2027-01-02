<?php
/**
 * Standalone render.php executor for CSS-effect assertions
 * (scripts/qa/assert-css-effect.js is the caller; T3 gap: fix.js's own
 * self-test asks "was the edit made correctly?" for all 15 assertions and
 * never "does the resulting PHP emit the correct CSS?" — this harness answers
 * that second question without a live deploy).
 *
 * GROUND-TRUTH: confirmed against the real files this harness drives —
 * plugins/sgs-blocks/src/blocks/{card-grid,form,modal,pricing-table}/render.php
 * (read in full) and plugins/sgs-blocks/includes/helpers-tokens.php (sgs_colour_value,
 * sgs_css_gradient_value, sgs_background_paint_decl, sgs_emit_state_colour_css —
 * read at their real line numbers). Nothing here reimplements that logic; it
 * loads and runs the real files.
 *
 * WHAT IT DOES
 * ------------
 * 1. Defines ABSPATH + loads scripts/qa/lib/wp-stubs.php (WP core function/
 *    class stubs — NOT SGS logic, which is always the real files).
 * 2. Builds a stub $block (WP_Block-shaped) + reads $attributes from the
 *    caller.
 * 3. require()s the target render.php with output buffering on.
 * 4. Extracts every <style>...</style> block from the captured HTML and
 *    concatenates their contents into one CSS string.
 * 5. Prints a single JSON object to stdout: {ok, html, css, error}.
 *
 * SCOPE / HONESTY
 * ----------------
 * Only the manual/default `source` render path is exercised faithfully —
 * WP_Query / render_block()-delegating branches (query, wc-product,
 * cpt-collection) are stubbed thinly (see wp-stubs.php) and a caller MUST
 * keep `source` unset or 'manual' to stay on the faithfully-covered path.
 * If render.php fatals or throws, {ok:false, error:"..."} is printed and the
 * caller must treat that as NOT RUN, never as a pass or a fail of the CSS
 * assertion — a crash proves nothing about the CSS the block would emit on a
 * real site with the same attributes.
 *
 * USAGE
 * -----
 *   php render-css-harness.php --slug sgs/card-grid --attrs '{"titleColourHover":"#f00"}'
 *   php render-css-harness.php --slug sgs/card-grid --attrs-file attrs.json
 *   php render-css-harness.php --slug sgs/accordion-item --attrs '{}' --context-file context.json
 *   php render-css-harness.php --slug sgs/card-grid --render-file /path/to/render.php --attrs '{...}'
 *       (--render-file overrides the slug->real-path resolution — the
 *       integration point a codemod uses to check ITS OWN proposed edit,
 *       written to a temp file, before ever touching the real tree.)
 *   php render-css-harness.php --slug sgs/hero --attrs-file attrs.json --motion-targets
 *       (--motion-targets registers the real block.json types and a WP_Block-shaped block,
 *       applies the block.json attribute defaults as WordPress does, and adds a `targets`
 *       map: every declared part resolved by the real Sgs_Motion_Targets::resolve. The
 *       motion part render-path gate, scripts/check-motion-part-render-paths.py, reads it.)
 *   --product-file product.json   a minimal WooCommerce product (wc-product-stub.php)
 *   --wc-attributes               WooCommerce's attribute-taxonomy lookups (wc_get_attribute_taxonomy_names, get_term_by, get_term_meta, WP_Term) over --taxonomies-file
 *   --manifest-file manifest.json a variable product's Product_Manifest, read through build()'s cache (manifest-stub.php)
 *   --post-file post.json         the global post get_post() returns (an object: ID, post_type, ...), or a list of
 *                                 them: the posts every WP_Query returns, each the current post while its child renders
 *   --attachments-file a.json     attachment ID => image URL (the harness has no media library)
 *   --attachment-meta-file m.json attachment ID => {width, height} (the harness has no media library metadata)
 *   --render-children             render_block() renders sgs/* children through their real render.php
 *   --first-section               the block sits in the page's first top-level section (first-section-stub.php)
 *   --page-trail                  the block is the page's first section and shows its breadcrumb trail (SGS\Blocks\Page_Breadcrumbs)
 *   --armed                       the page's motion renderer is armed and the block sits below the fold
 *   --queried-file q.json         the request's queried post ({"id": N, "post_type": "..."}): is_singular() and
 *                                 get_queried_object_id() answer as on that post's own page
 *
 *   Opt-in WordPress behaviour, used by the setting check (scripts/setting-record/); without them the output is unchanged:
 *   --render-block-filters        add_filter()/add_action() keep a hook table; every plugin file that registers a render_block,
 *                                 render_block_data or render_block_<name> filter is loaded (sgs_qa_render_block_filter_files(),
 *                                 less the files SGS_QA_RENDER_BLOCK_FILTER_SKIPPED says cannot apply offline); the block
 *                                 passes through `render_block_data` (its frames open), then `render_block` (its frames close
 *                                 on the block's own root tag) and `render_block_<name>`, as WP_Block::render() does (sgs/*
 *                                 children rendered in this process too); what the page's asset hooks (wp_enqueue_scripts,
 *                                 enqueue_block_assets, and anything the render queued for them) attach with
 *                                 wp_add_inline_style() joins `css`
 *   --print-footer                do_action( 'wp_footer' ) runs after the render and its listeners' output (a scrim, a
 *                                 detached menu chip) is appended to `html`, its <style> to `css`; `footerHtml` holds it alone
 *   --wp-fidelity                 get_block_wrapper_attributes() adds the generated wp-block-<name> class, className and
 *                                 align (wp-stubs.php::sgs_qa_wrapper_attributes_as_wordpress), wp_style_engine_get_styles()
 *                                 writes padding and margin, and $block->parsed_block carries the saved attributes; WordPress
 *                                 functions and classes the plugin calls that a plain render never needed are defined
 *                                 (wp_get_attachment_url, wp_get_registered_image_subsizes, get_attached_file,
 *                                 untrailingslashit, get_queried_object, wp_get_global_styles, did_action, wp_register_style,
 *                                 WP_Block_List for $block->inner_blocks, a style registry behind wp_style_is(); the product
 *                                 stub gains the attribute and term reads of the configurator's groups); the plugin's
 *                                 Wishlist_Cards_Rest and Product_Field_Variations classes are loaded
 *   --host-html-file F            the block is a WooCommerce block SGS adds settings to (setting-record/host_block.py): its own markup is the
 *                                 captured copy in F (host-render.php prints it; --host-root-class names the marker class that gives the
 *                                 check a root to name parts from), and the WooCommerce painters SGS_QA_RENDER_BLOCK_FILTER_SKIPPED leaves
 *                                 out of every other render (SGS_QA_RENDER_BLOCK_FILTER_HOST) run on it under --render-block-filters
 *   --earlier-blocks-file F       blocks that render before the main one in this same process ({slug, attributes, innerBlocks, content}),
 *                                 so a page-level collector (the one FAQPage) holds what they gave it; their markup is dropped
 *   --interactivity-state        the JSON gains `interactivityState`: every namespace's state wp_interactivity_state()
 *                                 collected during the render (closures, which WordPress derives in the browser, left out)
 *
 * @package SGS\Blocks\QA
 */

declare(strict_types=1);

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing
// (CLI harness, not shipped plugin code — matches the established
// run-*-standalone.php idiom in plugins/sgs-blocks/tests/php/.)

$sgs_blocks_dir = dirname( __DIR__, 3 ); // plugins/sgs-blocks

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', $sgs_blocks_dir . '/' );
}

// Real value — mirrors `define( 'SGS_BLOCKS_PATH', plugin_dir_path( __FILE__ ) )`
// in plugins/sgs-blocks/sgs-blocks.php:28. A few render.php files (e.g.
// google-reviews) build an asset URL from this constant.
if ( ! defined( 'SGS_BLOCKS_PATH' ) ) {
	define( 'SGS_BLOCKS_PATH', $sgs_blocks_dir . '/' );
}

// Real values — mirrors plugins/sgs-blocks/sgs-blocks.php:45-46. business-info's
// 'attribution' displayType reads these directly (never client-configurable —
// see that render.php branch's own doc comment).
if ( ! defined( 'SGS_ATTRIBUTION_URL' ) ) {
	define( 'SGS_ATTRIBUTION_URL', 'https://smallgiantsstudio.co.uk/' );
}
if ( ! defined( 'SGS_ATTRIBUTION_TEXT' ) ) {
	define( 'SGS_ATTRIBUTION_TEXT', 'Website by Small Giants Studio' );
}

// The opt-in flags that change what the stubs do are read before the stubs and the plugin files load, so a file that
// registers a hook as it loads (helpers-scrim.php, nav-detach-chip.php) records it in the hook table.
$sgs_qa_argv = array_slice( $argv, 1 );
if ( in_array( '--render-block-filters', $sgs_qa_argv, true ) || in_array( '--print-footer', $sgs_qa_argv, true ) ) {
	$GLOBALS['sgs_qa_hook_table'] = array();
	$GLOBALS['sgs_qa_hook_fire']  = array();
}
if ( in_array( '--wp-fidelity', $sgs_qa_argv, true ) ) {
	$GLOBALS['sgs_qa_wp_fidelity'] = true;
}
if ( in_array( '--interactivity-state', $sgs_qa_argv, true ) ) {
	$GLOBALS['sgs_qa_interactivity_capture'] = array();
}

require_once __DIR__ . '/wp-stubs.php';

// Real SGS code, not a stub — every form-field-* render.php calls
// SGS\Blocks\Forms\field_id()/field_open()/etc. via `use function` imports,
// but (per plugins/sgs-blocks/sgs-blocks.php:73) those functions are loaded
// once by the plugin bootstrap, never by the individual render.php files
// themselves. The harness has no bootstrap, so it must load this file the
// same way the bootstrap does — require_once'ing the real implementation,
// never reimplementing field_id()/field_open()/etc. as stubs here.
require_once $sgs_blocks_dir . '/includes/conditional-field.php';
require_once $sgs_blocks_dir . '/includes/forms/field-render-helpers.php';
// sgs/form keeps its email settings for the submit handler through this class (Form_Mailer::settings_from()).
require_once $sgs_blocks_dir . '/includes/forms/class-form-mailer.php';
// A block shown only for some visitors tells the page cache so (conditional-visibility.php) through this class.
require_once $sgs_blocks_dir . '/includes/class-litespeed-compat.php';

// Real SGS code: sgs/trustpilot-reviews calls sgs_trustpilot_score_label(), which the plugin
// bootstrap loads from this file (sgs-blocks.php), not the render.php itself.
require_once $sgs_blocks_dir . '/includes/trustpilot-helpers.php';

// Real SGS code: sgs_link_attributes(), which sgs/mega-group calls and the plugin bootstrap loads
// through includes/render-helpers.php rather than the render.php itself.
require_once $sgs_blocks_dir . '/includes/helpers-link.php';

// Real SGS code: the shared scrollbar choice (sgs_scrollbar_style(), sgs_scrollbar_css()), which the plugin bootstrap
// loads from sgs-blocks.php for every block with a scrolling area.
require_once $sgs_blocks_dir . '/includes/helpers-scrollbar.php';

// Real SGS code: sgs/gallery, sgs/card-grid, sgs/timeline and the nav blocks call Sgs_Motion_Loop_Delays (and through it
// the stagger function and the emitter's per-device writer), and sgs/post-grid calls Sgs_Motion_Loop_Inherit for the
// cards' inherited entrance, which the plugin bootstrap loads through includes/motion-loader.php rather than the
// render.php itself.
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-stagger.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-emitter.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-loop-delays.php';
// The loop items' hover markers read the item part's sanitised motion document.
require_once $sgs_blocks_dir . '/includes/motion/field-types/class-sgs-motion-document.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-loop-inherit.php';
// Sgs_Motion_Loop_Inherit::item_part() asks the target resolver which part an item selector names, so the resolver loads
// with it (the plugin loads it through includes/helpers-button-focus.php). Without a registered block type it resolves
// nothing, so no render changes unless --motion-targets also registers the types.
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-custom-target.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-targets.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-delegate.php';
// A block that prints media through SGS_Media_Element::render() reaches the load-priority resolver, which asks the motion
// renderer whether the page is armed (an unarmed page prints lazy images).
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-fold.php';
require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-renderer.php';

// Real SGS code: sgs/product-card's bound paths call sgs_product_card_has_real_image() (the no-photo box), which the
// plugin bootstrap loads from this file (sgs-blocks.php), not the render.php itself.
require_once $sgs_blocks_dir . '/includes/product-card-no-photo.php';
// The card's and buybox's pictures go through the shared renderer by way of this file.
require_once $sgs_blocks_dir . '/includes/product-card-media.php';

// Real SGS code: the configurator paths of sgs/product-card and sgs/buybox call sgs_price_trim_zeros_applies(), which
// the plugin bootstrap loads from this file (sgs-blocks.php), not the render.php itself.
require_once $sgs_blocks_dir . '/includes/price-trim-zeros.php';

// Real SGS code: sgs/buybox asks Sgs_Toast::request() for its add-to-cart toast during its render, which the plugin
// bootstrap loads from this file (sgs-blocks.php). register() only hooks the footer print, so it is not called here.
require_once $sgs_blocks_dir . '/includes/class-sgs-toast.php';

// Real SGS code: sgs/buybox's notify-me form asks Turnstile::is_configured(), which the plugin bootstrap loads from this
// file (sgs-blocks.php). register() only hooks the admin settings page, so it is not called here.
require_once $sgs_blocks_dir . '/includes/class-turnstile.php';

// Real SGS code: sgs/hero lifts section-anchored layers out of its content with sgs_lift_section_anchored_layers(),
// which the plugin bootstrap loads from this file (sgs-blocks.php), not the render.php itself.
require_once $sgs_blocks_dir . '/includes/section-anchored-layers.php';
require_once $sgs_blocks_dir . '/includes/helpers-svg-parts.php';

/**
 * Parse --flag value / --flag=value style CLI args.
 *
 * @param array $argv Raw argv (without script name).
 * @return array<string,string>
 */
function harness_parse_args( array $argv ): array {
	$out = array();
	$i   = 0;
	$n   = count( $argv );
	while ( $i < $n ) {
		$arg = $argv[ $i ];
		if ( 0 === strpos( $arg, '--' ) ) {
			$key = substr( $arg, 2 );
			if ( strpos( $key, '=' ) !== false ) {
				list( $key, $val ) = explode( '=', $key, 2 );
				$out[ $key ]       = $val;
			} elseif ( $i + 1 < $n && 0 !== strpos( $argv[ $i + 1 ], '--' ) ) {
				$out[ $key ] = $argv[ $i + 1 ];
				++$i;
			} else {
				$out[ $key ] = '1';
			}
		}
		++$i;
	}
	return $out;
}

/**
 * Resolve a block slug (sgs/card-grid) to its real render.php path.
 *
 * @param string $slug Block slug e.g. "sgs/card-grid".
 * @param string $blocks_dir plugins/sgs-blocks absolute path.
 * @return string Absolute path.
 */
function harness_resolve_render_path( string $slug, string $blocks_dir ): string {
	$name = str_starts_with( $slug, 'sgs/' ) ? substr( $slug, 4 ) : $slug;
	return $blocks_dir . '/src/blocks/' . $name . '/render.php';
}

function harness_fail( string $message ): void {
	echo json_encode(
		array(
			'ok'    => false,
			'error' => $message,
		)
	);
	exit( 1 );
}

$args = harness_parse_args( array_slice( $argv, 1 ) );

$slug = $args['slug'] ?? '';
if ( '' === $slug ) {
	harness_fail( 'missing --slug' );
}

if ( isset( $args['render-file'] ) ) {
	$render_path = $args['render-file'];
} elseif ( isset( $args['host-html-file'] ) ) {
	// A WooCommerce block SGS extends has no render.php of ours: its markup is the captured copy, printed by host-render.php.
	$render_path                   = __DIR__ . '/host-render.php';
	$GLOBALS['sgs_qa_host_render'] = true;
} else {
	$render_path = harness_resolve_render_path( $slug, $sgs_blocks_dir );
}

if ( ! is_file( $render_path ) ) {
	harness_fail( 'render.php not found: ' . $render_path );
}

if ( isset( $args['attrs-file'] ) ) {
	if ( ! is_file( $args['attrs-file'] ) ) {
		harness_fail( 'attrs-file not found: ' . $args['attrs-file'] );
	}
	$attrs_json = file_get_contents( $args['attrs-file'] );
} elseif ( isset( $args['attrs'] ) ) {
	$attrs_json = $args['attrs'];
} else {
	$attrs_json = '{}';
}

$attributes = json_decode( $attrs_json, true );
if ( ! is_array( $attributes ) ) {
	harness_fail( 'invalid JSON for attrs: ' . json_last_error_msg() );
}
$harness_saved_attrs = $attributes; // what a post saves: no defaults, no forced source (--render-block-filters, --wp-fidelity)

// Force the faithfully-covered render path unless the caller explicitly
// opted into something else (never silently — the caller sees the value it
// passed).
if ( ! isset( $attributes['source'] ) ) {
	$attributes['source'] = 'manual';
}

// Minimal WP_Block-shaped stub. parsed_block.attrs.anchor is the only field
// SGS render.php files read off $block directly (uid derivation).
class SGS_QA_Stub_Inner_Block {
	public string $name;
	public array $attributes;
	public $inner_blocks = array(); // a list; a WP_Block_List under --wp-fidelity
	public array $parsed_block = array();
	private string $html;
	public function __construct( string $name, array $attributes, string $html ) {
		$this->name       = $name;
		$this->attributes = $attributes;
		$this->html       = $html;
	}
	public function render(): string {
		return $this->html;
	}
}

class SGS_QA_Stub_Block {
	public array $parsed_block;
	public $inner_blocks = array(); // a list; a WP_Block_List under --wp-fidelity
	public array $attributes;
	public array $context;
	public ?object $block_type;
	public function __construct( array $attributes, array $context = array(), ?object $block_type = null ) {
		$this->attributes   = $attributes;
		$this->context      = $context;
		$this->block_type   = $block_type;
		$this->parsed_block = array(
			'attrs' => array( 'anchor' => '' ),
		);
	}
}

// --context / --context-file stand in for the ancestor block context WP_Block
// hands a child block (only the keys its block.json `usesContext` lists).
$context = array();
if ( isset( $args['context-file'] ) ) {
	if ( ! is_file( $args['context-file'] ) ) {
		harness_fail( 'context-file not found: ' . $args['context-file'] );
	}
	$context = json_decode( (string) file_get_contents( $args['context-file'] ), true );
} elseif ( isset( $args['context'] ) ) {
	$context = json_decode( $args['context'], true );
}
if ( ! is_array( $context ) ) {
	harness_fail( 'invalid JSON for context: ' . json_last_error_msg() );
}

// The registered block type's attribute schema, read from the block.json beside
// render.php (what WP_Block::$block_type->attributes holds at runtime).
$block_type = null;
$block_json = dirname( $render_path ) . '/block.json';
// every block.json a render reads or looks for, with the md5 of the bytes read (setting-record/included-files.php)
$GLOBALS['sgs_qa_read_files'][] = $block_json;
if ( is_file( $block_json ) ) {
	$block_raw = (string) file_get_contents( $block_json );
	$GLOBALS['sgs_qa_read_md5'][ $block_json ] = md5( $block_raw );
	$block_meta = json_decode( $block_raw, true );
	if ( is_array( $block_meta ) ) {
		$block_type = (object) array( 'attributes' => is_array( $block_meta['attributes'] ?? null ) ? $block_meta['attributes'] : array() );
	}
} else {
	$GLOBALS['sgs_qa_read_md5'][ $block_json ] = 'missing';
}

// --motion-targets: the registered block type, WordPress's attribute defaults and a WP_Block-shaped block, so the real
// motion target resolver and the container wrapper's motion band force run (motion-targets-stubs.php says why opt-in).
$motion_targets = isset( $args['motion-targets'] );
if ( $motion_targets ) {
	require_once __DIR__ . '/motion-targets-stubs.php';
	require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-custom-target.php';
	require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-targets.php';
	// Real SGS code: the nav bar's motion-model path marks its items through Sgs_Motion_Markup.
	require_once $sgs_blocks_dir . '/includes/motion/class-sgs-motion-markup.php';
	$attributes = sgs_qa_apply_attribute_defaults( $attributes, null !== $block_type ? $block_type->attributes : array() );
	$block      = new SGS_QA_Motion_Block( $slug, $attributes, $context, $block_type );
} else {
	$block = new SGS_QA_Stub_Block( $attributes, $context, $block_type );
}

// --inner-blocks-file: JSON list of {name, attributes, html}; each becomes a $block->inner_blocks
// entry whose render() returns html (what a composite parent such as sgs/tabs iterates) and a
// $block->parsed_block['innerBlocks'] row {blockName, attrs} (the saved attributes a parent reads).
// A row may carry `innerBlocks` (rows again): a composite parent that reads its children's children, such as an accordion's FAQ JSON-LD, finds them on `inner_blocks`, each with the `parsed_block` a `new WP_Block( ... )` renders from (its `html` as `innerHTML`).
$sgs_qa_stub_row = static function ( array $row ) use ( &$sgs_qa_stub_row ): SGS_QA_Stub_Inner_Block {
	$attrs = is_array( $row['attributes'] ?? null ) ? $row['attributes'] : array();
	$stub  = new SGS_QA_Stub_Inner_Block( (string) ( $row['name'] ?? '' ), $attrs, (string) ( $row['html'] ?? '' ) );
	$stub->parsed_block = array(
		'blockName' => (string) ( $row['name'] ?? '' ),
		'attrs'     => $attrs,
		'innerHTML' => (string) ( $row['html'] ?? '' ),
	);
	foreach ( is_array( $row['innerBlocks'] ?? null ) ? $row['innerBlocks'] : array() as $child ) {
		$stub->inner_blocks[] = $sgs_qa_stub_row( $child );
	}
	return $stub;
};
if ( isset( $args['inner-blocks-file'] ) ) {
	if ( ! is_file( $args['inner-blocks-file'] ) ) {
		harness_fail( 'inner-blocks-file not found: ' . $args['inner-blocks-file'] );
	}
	$inner_rows = json_decode( (string) file_get_contents( $args['inner-blocks-file'] ), true );
	if ( ! is_array( $inner_rows ) ) {
		harness_fail( 'invalid JSON for inner-blocks-file: ' . json_last_error_msg() );
	}
	foreach ( $inner_rows as $row ) {
		$block->parsed_block['innerBlocks'][] = array(
			'blockName' => (string) ( $row['name'] ?? '' ),
			'attrs'     => is_array( $row['attributes'] ?? null ) ? $row['attributes'] : array(),
		);
		$block->inner_blocks[] = $sgs_qa_stub_row( $row );
	}
}

// --wp-fidelity: WP_Block holds its children in a WP_Block_List (countable, iterable), at every depth, empty included.
if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
	$sgs_qa_block_list = static function ( object $parent ) use ( &$sgs_qa_block_list ): void {
		foreach ( $parent->inner_blocks as $child ) {
			$sgs_qa_block_list( $child );
		}
		$parent->inner_blocks = new WP_Block_List( $parent->inner_blocks );
	};
	$sgs_qa_block_list( $block );
}

// --product-file: one minimal WooCommerce product for wc_get_product() (wc-product-stub.php documents its limits).
if ( isset( $args['product-file'] ) ) {
	if ( ! is_file( $args['product-file'] ) ) {
		harness_fail( 'product-file not found: ' . $args['product-file'] );
	}
	$product_tree = json_decode( (string) file_get_contents( $args['product-file'] ), true );
	if ( ! is_array( $product_tree ) ) {
		harness_fail( 'invalid JSON for product-file: ' . json_last_error_msg() );
	}
	if ( array_is_list( $product_tree ) ) {
		$GLOBALS['sgs_qa_products'] = $product_tree;
		$GLOBALS['sgs_qa_product']  = $product_tree[0] ?? array();
	} else {
		$GLOBALS['sgs_qa_product'] = $product_tree;
	}
	require_once __DIR__ . '/wc-product-stub.php';
	// --wp-fidelity: a product the cart's empty state or an add-to-basket button resolves (sgs_cart_empty_product) is
	// read through the configurator's groups (the plugin bootstrap loads them): pure rules and a class that reads the
	// product's attributes and post meta, so a simple product needs nothing more.
	if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
		require_once $sgs_blocks_dir . '/includes/configurator-picks/functions.php';
		require_once $sgs_blocks_dir . '/includes/configurator-picks/class-configurator-groups.php';
	}
}

// --manifest-file: a variable product's Product_Manifest, served through build()'s own read-through cache
// (manifest-stub.php documents what it answers); pair it with a --product-file whose product is "type": "variable".
if ( isset( $args['manifest-file'] ) ) {
	if ( ! is_file( $args['manifest-file'] ) ) {
		harness_fail( 'manifest-file not found: ' . $args['manifest-file'] );
	}
	$manifest_tree = json_decode( (string) file_get_contents( $args['manifest-file'] ), true );
	if ( ! is_array( $manifest_tree ) ) {
		harness_fail( 'invalid JSON for manifest-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_manifest'] = $manifest_tree;
	require_once __DIR__ . '/manifest-stub.php';
}

// WP_HTML_Tag_Processor on every render: a block that prints its own items tags them with their loop index
// (Sgs_Motion_Loop_Delays::tag_by_class: form fields, form tiles, choice-flow options), and a delegating render tags the
// children it prints.
require_once __DIR__ . '/tag-processor-stub.php';

// --render-children: render_block() renders an sgs/* child through its real render.php in this process (what a block
// that delegates to another block's render, such as a products-mode sgs/card-grid, prints), with a catalogue product
// file's matching product as the current product. Without it render_block() prints a placeholder comment.
if ( isset( $args['render-children'] ) ) {
	$GLOBALS['sgs_qa_render_child'] = static function ( array $parsed_block ) use ( $sgs_blocks_dir ): string {
		// --render-block-filters: render_block() passes the child through `render_block_data` first (its frames open there).
		if ( isset( $GLOBALS['sgs_qa_render_block_filters'] ) ) {
			$parsed_block = sgs_qa_render_block_data( $parsed_block );
		}
		$child_slug = (string) ( $parsed_block['blockName'] ?? '' );
		$child_path = harness_resolve_render_path( $child_slug, $sgs_blocks_dir );
		if ( ! str_starts_with( $child_slug, 'sgs/' ) || ! is_file( $child_path ) ) {
			return '<!-- harness stub: no render.php for block=' . esc_attr( $child_slug ) . ' -->';
		}
		$child_attrs = is_array( $parsed_block['attrs'] ?? null ) ? $parsed_block['attrs'] : array();
		foreach ( $GLOBALS['sgs_qa_products'] ?? array() as $catalogue_product ) {
			if ( (int) ( $catalogue_product['id'] ?? 0 ) === (int) ( $child_attrs['productId'] ?? 0 ) ) {
				$GLOBALS['sgs_qa_product'] = $catalogue_product;
			}
		}
		foreach ( $GLOBALS['sgs_qa_posts'] ?? array() as $catalogue_post ) {
			if ( (int) ( $catalogue_post->ID ?? 0 ) === (int) ( $child_attrs['productId'] ?? 0 ) ) {
				$GLOBALS['sgs_qa_post'] = $catalogue_post;
			}
		}
		$child_json                     = dirname( $child_path ) . '/block.json';
		$GLOBALS['sgs_qa_read_files'][] = $child_json;
		$child_meta                     = array();
		if ( is_file( $child_json ) ) {
			$child_raw                                 = (string) file_get_contents( $child_json );
			$GLOBALS['sgs_qa_read_md5'][ $child_json ] = md5( $child_raw );
			$child_meta                                = json_decode( $child_raw, true );
		} else {
			$GLOBALS['sgs_qa_read_md5'][ $child_json ] = 'missing';
		}
		$child_type = (object) array( 'attributes' => is_array( $child_meta['attributes'] ?? null ) ? $child_meta['attributes'] : array() );
		$render     = static function ( array $attributes, string $content, object $block, string $render_path ): string {
			ob_start();
			require $render_path;
			return (string) ob_get_clean();
		};
		$outer = $GLOBALS['sgs_qa_current_block'] ?? null;
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			$GLOBALS['sgs_qa_current_block'] = array( 'name' => $child_slug, 'attrs' => $child_attrs, 'supports' => is_array( $child_meta['supports'] ?? null ) ? $child_meta['supports'] : array() );
		}
		$child_block = new SGS_QA_Stub_Block( $child_attrs, array(), $child_type );
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			$child_block->parsed_block = array_merge( array( 'blockName' => $child_slug ), $parsed_block, array( 'attrs' => array_merge( array( 'anchor' => '' ), $child_attrs ) ) );
		}
		$child_html = $render( $child_attrs, '', $child_block, $child_path );
		if ( isset( $GLOBALS['sgs_qa_render_block_filters'] ) ) {
			$child_html = sgs_qa_render_block_filters( $child_html, $parsed_block, $child_block );
		}
		$GLOBALS['sgs_qa_current_block'] = $outer;
		return $child_html;
	};
}

// --queried-file: the request's queried post ({"id": N, "post_type": "..."}), which is_singular() and
// get_queried_object_id() answer from (wp-stubs.php), as on that post's own page.
if ( isset( $args['queried-file'] ) ) {
	if ( ! is_file( $args['queried-file'] ) ) {
		harness_fail( 'queried-file not found: ' . $args['queried-file'] );
	}
	$queried_tree = json_decode( (string) file_get_contents( $args['queried-file'] ), true );
	if ( ! is_array( $queried_tree ) ) {
		harness_fail( 'invalid JSON for queried-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_queried'] = $queried_tree;
}

// --first-section: the block renders inside the page's first top-level section (first-section-stub.php).
if ( isset( $args['first-section'] ) ) {
	require_once __DIR__ . '/first-section-stub.php';
}
// --armed: the page's motion renderer is armed and the block sits below the fold (first-section-stub.php, fold false).
if ( isset( $args['armed'] ) && ! isset( $args['first-section'] ) ) {
	$GLOBALS['sgs_qa_stub_fold'] = false;
	require_once __DIR__ . '/first-section-stub.php';
}

// --attachments-file: attachment ID => image URL, what wp_get_attachment_image_url() answers (wp-stubs.php).
if ( isset( $args['attachments-file'] ) ) {
	if ( ! is_file( $args['attachments-file'] ) ) {
		harness_fail( 'attachments-file not found: ' . $args['attachments-file'] );
	}
	$attachments_tree = json_decode( (string) file_get_contents( $args['attachments-file'] ), true );
	if ( ! is_array( $attachments_tree ) ) {
		harness_fail( 'invalid JSON for attachments-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_attachments'] = $attachments_tree;
}

// --attachment-meta-file: attachment ID => {"width": N, "height": N}, what wp_get_attachment_metadata() answers (wp-stubs.php),
// so an image with an attachment ID has a size and can be a page's lead image.
if ( isset( $args['attachment-meta-file'] ) ) {
	if ( ! is_file( $args['attachment-meta-file'] ) ) {
		harness_fail( 'attachment-meta-file not found: ' . $args['attachment-meta-file'] );
	}
	$attachment_meta = json_decode( (string) file_get_contents( $args['attachment-meta-file'] ), true );
	if ( ! is_array( $attachment_meta ) ) {
		harness_fail( 'invalid JSON for attachment-meta-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_attachment_meta'] = $attachment_meta;
}

// --post-file: the global post get_post() returns, as an object (ID, post_type, post_title, ...).
if ( isset( $args['post-file'] ) ) {
	if ( ! is_file( $args['post-file'] ) ) {
		harness_fail( 'post-file not found: ' . $args['post-file'] );
	}
	$post_tree = json_decode( (string) file_get_contents( $args['post-file'] ), true );
	if ( ! is_array( $post_tree ) ) {
		harness_fail( 'invalid JSON for post-file: ' . json_last_error_msg() );
	}
	if ( array_is_list( $post_tree ) ) {
		// A catalogue: the posts a WP_Query returns (wp-stubs.php), each the current post while its child renders.
		$GLOBALS['sgs_qa_posts'] = array_map( static fn( $p ) => sgs_qa_make_post( (array) $p ), $post_tree );
		$GLOBALS['sgs_qa_post']  = $GLOBALS['sgs_qa_posts'][0] ?? null;
	} else {
		$GLOBALS['sgs_qa_post'] = sgs_qa_make_post( $post_tree );
	}
}

// --post-content-file: the serialised content of the global post (get_post() returns it).
if ( isset( $args['post-content-file'] ) ) {
	if ( ! is_file( $args['post-content-file'] ) ) {
		harness_fail( 'post-content-file not found: ' . $args['post-content-file'] );
	}
	$GLOBALS['sgs_qa_post'] = (object) array(
		'ID'           => 1,
		'post_content' => (string) file_get_contents( $args['post-content-file'] ),
	);
}

// --global-settings-file: JSON tree wp_get_global_settings() returns (e.g. {"custom":{"dark":{...}}}).
if ( isset( $args['global-settings-file'] ) ) {
	if ( ! is_file( $args['global-settings-file'] ) ) {
		harness_fail( 'global-settings-file not found: ' . $args['global-settings-file'] );
	}
	$settings_tree = json_decode( (string) file_get_contents( $args['global-settings-file'] ), true );
	if ( ! is_array( $settings_tree ) ) {
		harness_fail( 'invalid JSON for global-settings-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_global_settings'] = $settings_tree;
}

// --taxonomies-file: JSON registry for taxonomy_exists()/get_terms() (see wp-stubs.php).
if ( isset( $args['taxonomies-file'] ) ) {
	if ( ! is_file( $args['taxonomies-file'] ) ) {
		harness_fail( 'taxonomies-file not found: ' . $args['taxonomies-file'] );
	}
	$taxonomy_tree = json_decode( (string) file_get_contents( $args['taxonomies-file'] ), true );
	if ( ! is_array( $taxonomy_tree ) ) {
		harness_fail( 'invalid JSON for taxonomies-file: ' . json_last_error_msg() );
	}
	$GLOBALS['sgs_qa_taxonomies'] = $taxonomy_tree;
}
// --wc-attributes: WooCommerce's attribute-taxonomy lookups over the --taxonomies-file registry, for a block that binds to a
// product attribute (sgs/option-picker's swatch and second-line lookups). Opt-in per render: declaring them globally would send
// every render that passes a taxonomies file down the attribute path. A term's meta is `meta` (key => value) in the registry's row.
if ( isset( $args['wc-attributes'] ) ) {
	if ( ! class_exists( 'WP_Term', false ) ) {
		class WP_Term { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- opt-in stand-in for core's class.
			public $term_id = 0;
			public $slug    = '';
			public $name    = '';
			public $meta    = array();
		}
	}
	if ( ! function_exists( 'wc_get_attribute_taxonomy_names' ) ) {
		function wc_get_attribute_taxonomy_names() { // phpcs:ignore Universal.Files.SeparateFunctionsFromOO.Mixed -- opt-in stand-in.
			return array_values( array_filter( array_keys( (array) ( $GLOBALS['sgs_qa_taxonomies'] ?? array() ) ), static fn( $name ) => 0 === strpos( (string) $name, 'pa_' ) ) );
		}
	}
	if ( ! function_exists( 'get_term_by' ) ) {
		function get_term_by( $field, $value, $taxonomy = '' ) { // phpcs:ignore Universal.Files.SeparateFunctionsFromOO.Mixed -- opt-in stand-in.
			foreach ( (array) ( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ]['terms'] ?? array() ) as $row ) {
				if ( 'slug' === $field && (string) ( $row['slug'] ?? '' ) === (string) $value ) {
					$term = new WP_Term();
					foreach ( (array) $row as $k => $v ) {
						$term->$k = $v;
					}
					return $term;
				}
			}
			return false;
		}
	}
	if ( ! function_exists( 'get_term_meta' ) ) {
		function get_term_meta( $term_id, $key = '', $single = false ) { // phpcs:ignore Universal.Files.SeparateFunctionsFromOO.Mixed -- opt-in stand-in.
			foreach ( (array) ( $GLOBALS['sgs_qa_taxonomies'] ?? array() ) as $tax ) {
				foreach ( (array) ( $tax['terms'] ?? array() ) as $row ) {
					if ( (int) ( $row['term_id'] ?? 0 ) === (int) $term_id && array_key_exists( $key, (array) ( $row['meta'] ?? array() ) ) ) {
						return $single ? $row['meta'][ $key ] : array( $row['meta'][ $key ] );
					}
				}
			}
			return $single ? '' : array();
		}
	}
}
// --stub-woocommerce: declares an empty `WooCommerce` class so a block that returns early on
// `class_exists( 'WooCommerce' )` reaches its CSS code. No WC() function or commerce data is created, so the
// block takes its own WooCommerce-less fallbacks (home_url() URLs). Opt-in per render; never global.
if ( isset( $args['stub-woocommerce'] ) && ! class_exists( 'WooCommerce', false ) ) {
	class WooCommerce {} // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- opt-in presence marker.
}
// The same opt-in marks WooCommerce's account and order-tracking shortcodes present (sgs/account wraps them in its own
// markup); their output() prints nothing, so only the SGS markup around them renders.
if ( isset( $args['stub-woocommerce'] ) && ! class_exists( 'WC_Shortcode_My_Account', false ) ) {
	class WC_Shortcode_My_Account { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- opt-in presence marker.
		public static function output( $atts = array() ) {}
	}
}
if ( isset( $args['stub-woocommerce'] ) && ! class_exists( 'WC_Shortcode_Order_Tracking', false ) ) {
	class WC_Shortcode_Order_Tracking { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- opt-in presence marker.
		public static function output( $atts = array() ) {}
	}
}
// --content stands in for rendered InnerBlocks (a composite block with no inner
// content renders nothing, so its colours are never emitted).
$content = isset( $args['content'] ) ? (string) $args['content'] : '';
if ( isset( $args['content-file'] ) && is_file( $args['content-file'] ) ) {
	$content = (string) file_get_contents( $args['content-file'] ); // A long content (a rendered accordion's items) does not fit a command line.
}

// What the targets step below reads, taken before the render: render.php runs in this scope, so a variable it assigns
// (sgs/business-info's hours loop writes `$slug`) must not reach the resolver.
$harness_slug     = $slug;
$harness_elements = null !== $block_type && is_array( $block_meta['supports']['sgs']['elements'] ?? null ) ? $block_meta['supports']['sgs']['elements'] : array();

// --wp-fidelity: the mega menu post type's class (sgs-blocks.php loads it): a nav item that opens a mega panel resolves
// its panel post through it (get_post() must answer a WP_Post of type `sgs_mega_menu`, status publish: a --post-file post).
// register() is not called, so no hook is added.
if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
	// The plugin's version constant (sgs-blocks.php defines it): the stylesheet handles the asset hooks register carry it.
	if ( ! defined( 'SGS_BLOCKS_VERSION' ) && preg_match( "/define\(\s*'SGS_BLOCKS_VERSION',\s*'([^']+)'/", (string) file_get_contents( $sgs_blocks_dir . '/sgs-blocks.php' ), $sgs_qa_version ) ) {
		define( 'SGS_BLOCKS_VERSION', $sgs_qa_version[1] );
	}
	require_once $sgs_blocks_dir . '/includes/class-sgs-mega-menu-cpt.php';
	// Real SGS classes the plugin bootstrap loads (sgs-blocks.php, class-sgs-blocks.php) and a render calls by name:
	// sgs/wishlist-panel signs its card template with Wishlist_Cards_Rest, sgs/buybox asks Product_Field_Variations to
	// request a bound field's per-variation values. register() is not called, so no hook is added.
	require_once $sgs_blocks_dir . '/includes/wishlist/class-wishlist-cards-rest.php';
	require_once $sgs_blocks_dir . '/includes/class-product-field-variations.php';
}

// --page-trail: the mark Page_Breadcrumbs::find_section() puts on the page's first section.
if ( isset( $args['page-trail'] ) ) {
	require_once $sgs_blocks_dir . '/includes/class-page-breadcrumbs.php';
	$block->parsed_block[ \SGS\Blocks\Page_Breadcrumbs::MARK ] = 'inside';
}

// --wp-fidelity: the block as WP_Block holds it (its saved attributes, children and content), and the block
// get_block_wrapper_attributes() describes.
if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
	$block->parsed_block = array_merge(
		$block->parsed_block,
		array(
			'blockName' => $harness_slug,
			'attrs'     => array_merge( array( 'anchor' => '' ), $harness_saved_attrs ),
			'innerHTML' => $content,
		)
	);
	$GLOBALS['sgs_qa_current_block'] = array(
		'name'     => $harness_slug,
		'attrs'    => $attributes,
		'supports' => is_array( $block_meta['supports'] ?? null ) ? $block_meta['supports'] : array(),
	);
}

// --render-block-filters: every plugin file that registers a `render_block`, `render_block_data` or
// `render_block_<name>` filter is loaded (sgs_qa_render_block_filter_files() finds them), so a filter added to the plugin
// is on the page of every render without an edit here. The files below are left out because they cannot change a block's
// markup or CSS in an offline render, or because they move what the render prints:
//   asset delivery, not markup: class-sgs-css-registry.php (lifts a block's <style> into the head: the check reads the
//     <style> where the block prints it), class-sgs-motion-registry.php and configurator-asset-optimiser.php (enqueue or
//     dequeue script and style handles), motion/class-sgs-motion-loop-assets.php (enqueues the loop module);
//   the plugin's bootstrap: class-sgs-blocks.php (registers every REST route, admin screen and block; its one
//     render_block hook, the inline-format sheet, is added below from helpers-inline-formats.php);
//   WooCommerce core blocks only (they never name an sgs/* block): gift-card/class-gift-card-purchase.php,
//     sgs-order-confirmation-messages.php, product-collection-card-min.php, product-filter-chips-gap.php,
//     product-filter-look.php, woocommerce/ (checkout-*, commerce-look/, stripe-appearance.php);
//   core blocks only: post-content-lists.php (core/post-content), post-time-to-read-short.php (core/post-time-to-read);
//   JSON-LD only: review-schema.php (appends a <script type="application/ld+json">, no paint);
//   needs a hook the runner never fires: media/hidden-render.php (enters on `pre_render_block`; its `render_block`
//     listener only leaves), class-sgs-header-rules.php and class-sgs-footer-rules.php (`pre_render_block`, template parts).
const SGS_QA_RENDER_BLOCK_FILTER_SKIPPED = array(
	'class-sgs-css-registry.php',
	'class-sgs-motion-registry.php',
	'configurator-asset-optimiser.php',
	'motion/class-sgs-motion-loop-assets.php',
	'class-sgs-blocks.php',
	'gift-card/class-gift-card-purchase.php',
	'sgs-order-confirmation-messages.php',
	'product-collection-card-min.php',
	'product-filter-chips-gap.php',
	'product-filter-look.php',
	'woocommerce/',
	'post-content-lists.php',
	'post-time-to-read-short.php',
	'review-schema.php',
	'media/hidden-render.php',
	'class-sgs-header-rules.php',
	'class-sgs-footer-rules.php',
);
// The files SGS_QA_RENDER_BLOCK_FILTER_SKIPPED leaves out that a host block's render (--host-html-file: a WooCommerce block SGS adds
// settings to) loads: the painters of those settings (a name ending in `/` is a folder). They name WooCommerce blocks only, so no
// sgs/* render loads them and the sgs/* records stay as they were. The other WooCommerce listeners stay out: the checkout's strings,
// delivery cards and payment loading, the Stripe appearance, the gift card purchase and the order confirmation change copy and
// behaviour, never a setting's paint.
const SGS_QA_RENDER_BLOCK_FILTER_HOST = array(
	'product-collection-card-min.php',
	'product-filter-chips-gap.php',
	'product-filter-look.php',
	'woocommerce/commerce-look/',
	'woocommerce/shop-settings/',
);
// Files a registering file asks for, loaded first (not themselves registering): conditional-visibility.php asks
// sgs_collection_has_results() (sgsConditionCollectionQueryId), the fx-*.php filters ask the token matcher and the root
// locator (class-sgs-blocks.php loads those two before them). The order is the one the hand list had, then the fx helpers.
const SGS_QA_RENDER_BLOCK_FILTER_FIRST = array(
	'fx-token-match.php',
	'fx-root-offset.php',
	'conditional-visibility.php',
	'product-collection-empty-detection.php',
	'device-visibility.php',
	'child-sizing.php',
	'custom-css.php',
	'float-position.php',
	'heading-anchors.php',
	'hover-effects/block-link.php',
	'fx-magnet.php',
);

require_once __DIR__ . '/render-block-registrars.php';

/**
 * The files under includes/ and src/ that register a render_block, render_block_data or render_block_<name> filter,
 * less SGS_QA_RENDER_BLOCK_FILTER_SKIPPED. The SGS_QA_RENDER_BLOCK_FILTER_FIRST files lead, in that order; the rest
 * follow sorted by path.
 *
 * @param string $blocks_dir plugins/sgs-blocks absolute path.
 * @return string[] Absolute paths.
 */
function sgs_qa_render_block_filter_files( string $blocks_dir, bool $host = false ): array {
	$relative = array();
	foreach ( sgs_qa_render_block_registrars( $blocks_dir ) as $rel ) {
		$key = 0 === strpos( $rel, 'includes/' ) ? substr( $rel, 9 ) : $rel;
		foreach ( SGS_QA_RENDER_BLOCK_FILTER_SKIPPED as $skip ) {
			if ( $host ) {
				foreach ( SGS_QA_RENDER_BLOCK_FILTER_HOST as $painter ) {
					if ( $key === $painter || ( '/' === substr( $painter, -1 ) && 0 === strpos( $key, $painter ) ) ) {
						continue 2;
					}
				}
			}
			if ( $key === $skip || ( '/' === substr( $skip, -1 ) && 0 === strpos( $key, $skip ) ) ) {
				continue 2;
			}
		}
		$relative[ $key ] = $rel;
	}
	ksort( $relative, SORT_STRING );
	$ordered = array();
	foreach ( SGS_QA_RENDER_BLOCK_FILTER_FIRST as $first ) {
		$ordered[] = $blocks_dir . '/includes/' . $first;
		unset( $relative[ $first ] );
	}
	foreach ( $relative as $rel ) {
		$ordered[] = $blocks_dir . '/' . $rel;
	}
	return $ordered;
}

if ( isset( $args['render-block-filters'] ) ) {
	$GLOBALS['sgs_qa_render_block_filters'] = true;
	$GLOBALS['sgs_qa_inline_styles']        = array(); // wp_add_inline_style() text: what the render and the enqueue hooks below attach.
	$GLOBALS['sgs_qa_did_action']           = array();
	// A <style> or <script> a block prints first is lifted into the head by the CSS registry on a site (a filter this
	// runner leaves out), so the root tag the last-priority listeners see (the focus-rests, layout-width and motion
	// frames close on it) is the block's own. This listener, just before them, sets the leading ones aside;
	// sgs_qa_render_block_filters() puts them back.
	$GLOBALS['sgs_qa_lead_assets'] = '';
	add_filter(
		'render_block',
		static function ( $html ) {
			$GLOBALS['sgs_qa_lead_assets'] = '';
			while ( is_string( $html ) && preg_match( '/^\s*<(style|script)\b[^>]*>.*?<\/\1>/is', $html, $lead ) ) {
				$GLOBALS['sgs_qa_lead_assets'] .= $lead[0];
				$html                           = substr( $html, strlen( $lead[0] ) );
			}
			return $html;
		},
		PHP_INT_MAX - 1
	);
	foreach ( sgs_qa_render_block_filter_files( $sgs_blocks_dir, ! empty( $GLOBALS['sgs_qa_host_render'] ) ) as $filter_file ) {
		require_once $filter_file;
	}
	// The registrations the plugin bootstrap makes outside a file's own top level:
	if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
		\Sgs_Layout_Width::register(); // sgs-blocks.php: the `sizes` frame (render_block_data opens it, render_block closes it).
	}
	// helpers-inline-formats.php: class-sgs-blocks.php hooks its sheet loader and registers the sheet on `init`.
	require_once $sgs_blocks_dir . '/includes/helpers-inline-formats.php';
	add_filter( 'render_block', 'sgs_inline_formats_maybe_enqueue', 10, 2 );
	// lottie-render.php: sgs-blocks.php adds the Lottie layer's source after the motion renderer wrote the layer.
	require_once $sgs_blocks_dir . '/includes/lottie-render.php';
	add_filter( 'render_block', 'sgs_lottie_layer_add_source', 100 );
	// The motion renderer (required above; this flag's hook table holds its render_block filters) writes a block's
	// `sgsMotion` document into its markup (data-sgs-mc, data-sgs-mh and the rules for them) through the rest of the
	// motion model, which the plugin bootstrap loads through includes/motion-loader.php (the same order: the folder,
	// then field-types/). Without these a block that carries a motion document fatals in the filter.
	require_once __DIR__ . '/collect-css-stub.php'; // sgs_collect_css(): the head's CSS buffer, which the renderer fills.
	foreach ( array( '', '/field-types' ) as $motion_folder ) {
		$motion_files = glob( $sgs_blocks_dir . '/includes/motion' . $motion_folder . '/*.php' );
		sort( $motion_files, SORT_STRING );
		foreach ( $motion_files as $motion_file ) {
			if ( false === strpos( basename( $motion_file ), 'rest' ) ) { // class-sgs-fold-scan-rest.php registers REST routes only.
				require_once $motion_file;
			}
		}
	}
}

/**
 * A block's output through `render_block` then `render_block_<name>`, as WP_Block::render() passes it.
 *
 * @param string $html         The block's output.
 * @param array  $parsed_block The parsed block.
 * @param object $block        The block instance.
 * @return string
 */
function sgs_qa_render_block_filters( string $html, array $parsed_block, object $block ): string {
	$name                         = (string) ( $parsed_block['blockName'] ?? '' );
	$fire                         = $GLOBALS['sgs_qa_hook_fire'];
	$GLOBALS['sgs_qa_hook_fire'] = array_merge( $fire, array( 'render_block', 'render_block_' . $name ) );
	$html                         = (string) apply_filters( 'render_block', $html, $parsed_block, $block );
	$html                         = (string) apply_filters( 'render_block_' . $name, $html, $parsed_block, $block );
	$GLOBALS['sgs_qa_hook_fire'] = $fire;
	// The leading <style>/<script> the listener before the closing priority set aside go back on (a site's CSS registry
	// would have lifted them into the head; the runner keeps them in the markup for the check to read).
	$html                         = ( $GLOBALS['sgs_qa_lead_assets'] ?? '' ) . $html;
	$GLOBALS['sgs_qa_lead_assets'] = '';
	return $html;
}

/**
 * A parsed block through `render_block_data`, as WP_Block's caller (render_block()) passes it before the block renders:
 * the filters that open a render frame (focus rests, layout width, the motion renderer, a loop's context) and those that
 * fill a missing attribute (time-text fallback words) run here.
 *
 * @param array $parsed_block The parsed block ({blockName, attrs, innerBlocks, innerHTML}).
 * @return array The filtered parsed block.
 */
function sgs_qa_render_block_data( array $parsed_block ): array {
	$fire                         = $GLOBALS['sgs_qa_hook_fire'];
	$GLOBALS['sgs_qa_hook_fire'] = array_merge( $fire, array( 'render_block_data' ) );
	$filtered                     = apply_filters( 'render_block_data', $parsed_block, $parsed_block, null );
	$GLOBALS['sgs_qa_hook_fire'] = $fire;
	return is_array( $filtered ) ? $filtered : $parsed_block;
}

/**
 * Fires an action the way the runner does for a page (its listeners run, did_action() counts it), then stops firing it.
 *
 * @param string $tag Action name.
 * @return void
 */
function sgs_qa_fire_action( string $tag ): void {
	$GLOBALS['sgs_qa_hook_fire'][] = $tag;
	do_action( $tag );
	$GLOBALS['sgs_qa_hook_fire']   = array_values( array_diff( $GLOBALS['sgs_qa_hook_fire'], array( $tag ) ) );
	$GLOBALS['sgs_qa_did_action'][ $tag ] = ( $GLOBALS['sgs_qa_did_action'][ $tag ] ?? 0 ) + 1;
}

// --earlier-blocks-file: JSON list of {slug, attributes, innerBlocks (rows as --inner-blocks-file), content} blocks that render
// before the main block in this same process, as the blocks above it on a page do: their page-level collectors (the FAQPage
// collector, includes/product-faq-schema.php) hold what they collected when the main block renders and the footer prints.
// Their own markup is dropped (`html` carries the main block's alone); each renders from its real render.php.
if ( isset( $args['earlier-blocks-file'] ) ) {
	if ( ! is_file( $args['earlier-blocks-file'] ) ) {
		harness_fail( 'earlier-blocks-file not found: ' . $args['earlier-blocks-file'] );
	}
	$earlier_rows = json_decode( (string) file_get_contents( $args['earlier-blocks-file'] ), true );
	if ( ! is_array( $earlier_rows ) ) {
		harness_fail( 'invalid JSON for earlier-blocks-file: ' . json_last_error_msg() );
	}
	foreach ( $earlier_rows as $earlier ) {
		$earlier_slug = (string) ( $earlier['slug'] ?? '' );
		$earlier_path = harness_resolve_render_path( $earlier_slug, $sgs_blocks_dir );
		if ( ! is_file( $earlier_path ) ) {
			harness_fail( 'earlier block has no render.php: ' . $earlier_slug );
		}
		$earlier_meta  = json_decode( (string) file_get_contents( dirname( $earlier_path ) . '/block.json' ), true );
		$earlier_type  = (object) array( 'attributes' => is_array( $earlier_meta['attributes'] ?? null ) ? $earlier_meta['attributes'] : array() );
		$earlier_attrs = is_array( $earlier['attributes'] ?? null ) ? $earlier['attributes'] : array();
		if ( $motion_targets ) {
			$earlier_attrs = sgs_qa_apply_attribute_defaults( $earlier_attrs, $earlier_type->attributes );
			$earlier_block = new SGS_QA_Motion_Block( $earlier_slug, $earlier_attrs, array(), $earlier_type );
		} else {
			$earlier_block = new SGS_QA_Stub_Block( $earlier_attrs, array(), $earlier_type );
		}
		foreach ( is_array( $earlier['innerBlocks'] ?? null ) ? $earlier['innerBlocks'] : array() as $earlier_row ) {
			$earlier_block->parsed_block['innerBlocks'][] = array(
				'blockName' => (string) ( $earlier_row['name'] ?? '' ),
				'attrs'     => is_array( $earlier_row['attributes'] ?? null ) ? $earlier_row['attributes'] : array(),
			);
			$earlier_block->inner_blocks[] = $sgs_qa_stub_row( $earlier_row );
		}
		$earlier_render = static function ( array $attributes, string $content, object $block, string $render_path ): void {
			ob_start();
			try {
				require $render_path;
			} catch ( \Throwable $e ) {
				ob_end_clean();
				harness_fail( $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine() );
			}
			ob_end_clean();
		};
		$earlier_render( $earlier_attrs, (string) ( $earlier['content'] ?? '' ), $earlier_block, $earlier_path );
	}
}

$html  = '';
$error = null;
// The real focus-rests render stack (includes/class-sgs-focus-rests.php): the frame WordPress opens for the block
// on render_block_data, so `sgsFocusRests` reaches sgs_hover_state_rules() exactly as on a live page.
require_once $sgs_blocks_dir . '/includes/class-sgs-focus-rests.php';
\SGS\Blocks\Sgs_Focus_Rests::reset();
$harness_block = array(
	'blockName' => $harness_slug,
	'attrs'     => is_array( $attributes ?? null ) ? $attributes : array(),
);
if ( isset( $args['render-block-filters'] ) ) {
	// render_block() runs `render_block_data` before the block renders: the frames open from the plugin's own listeners
	// (Sgs_Focus_Rests, Sgs_Layout_Width, the motion renderer) and close on `render_block` below, after the filters
	// that change the markup, as on a site.
	$harness_parsed = array_merge(
		array(
			'blockName'   => $harness_slug,
			'attrs'       => $harness_saved_attrs,
			'innerBlocks' => array(),
			'innerHTML'   => $content,
		),
		isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ? $block->parsed_block : array(),
		array( 'blockName' => $harness_slug )
	);
	$harness_parsed = sgs_qa_render_block_data( $harness_parsed );
	if ( is_array( $harness_parsed['attrs'] ?? null ) ) {
		$attributes = array_merge( $attributes, array_diff_key( $harness_parsed['attrs'], array( 'anchor' => 1 ) ) );
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			$block->parsed_block['attrs'] = $harness_parsed['attrs'];
		}
	}
} else {
	\SGS\Blocks\Sgs_Focus_Rests::open_frame( $harness_block );
}
ob_start();
try {
	// $attributes / $content / $block are the three variables every SGS
	// render.php declares via its @var docblock and reads directly — this is
	// the same calling convention WordPress's own block renderer uses.
	require $render_path;
} catch ( \Throwable $e ) {
	$error = $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine();
}
$html = ob_get_clean();
if ( ! isset( $args['render-block-filters'] ) ) {
	$html = (string) \SGS\Blocks\Sgs_Focus_Rests::close_frame( $html, $harness_block );
}

if ( null !== $error ) {
	harness_fail( $error );
}

if ( isset( $args['render-block-filters'] ) ) {
	$html = sgs_qa_render_block_filters( $html, $harness_parsed, $block );
	// What the page's asset hooks attach to a stylesheet with wp_add_inline_style() is on the page too, added to `css`:
	// the filters' own wp_enqueue_scripts listeners (device-visibility.php's media queries), those a render queued for it
	// (Heading_Look::enqueue() puts the drawer title's heading look on `global-styles`) and `enqueue_block_assets`
	// (the named button presets, the dark shadow sheet, the inline-format palette).
	sgs_qa_fire_action( 'wp_enqueue_scripts' );
	sgs_qa_fire_action( 'enqueue_block_assets' );
}

$footer_html = null;
if ( isset( $args['print-footer'] ) ) {
	$GLOBALS['sgs_qa_hook_fire'][] = 'wp_footer';
	ob_start();
	do_action( 'wp_footer' );
	$footer_html = (string) ob_get_clean();
	$html       .= $footer_html;
}

// Extract every <style ...>...</style> block's inner CSS.
$css = '';
if ( preg_match_all( '#<style\b[^>]*>(.*?)</style>#s', $html, $matches ) ) {
	$css = implode( "\n", $matches[1] );
}

if ( ! empty( $GLOBALS['sgs_qa_inline_styles'] ) ) {
	$css .= "\n" . implode( "\n", $GLOBALS['sgs_qa_inline_styles'] );
}

// --render-block-filters: what the render handed to sgs_collect_css() is in the page head on a site.
if ( isset( $args['render-block-filters'] ) && ! empty( $GLOBALS['sgs_collected_css'] ) ) {
	$css .= "
" . implode( "
", $GLOBALS['sgs_collected_css'] );
}

$result = array(
	'ok'   => true,
	'html' => $html,
	'css'  => $css,
);
if ( null !== $footer_html ) {
	$result['footerHtml'] = $footer_html;
}
if ( isset( $GLOBALS['sgs_qa_interactivity_capture'] ) ) {
	$plain_state = static function ( $value ) use ( &$plain_state ) {
		if ( $value instanceof \Closure ) {
			return null;
		}
		if ( is_array( $value ) ) {
			$out = array();
			foreach ( $value as $k => $v ) {
				if ( ! ( $v instanceof \Closure ) ) {
					$out[ $k ] = $plain_state( $v );
				}
			}
			return array_is_list( $out ) ? $out : (object) $out;
		}
		return $value;
	};
	$result['interactivityState'] = (object) array_map( $plain_state, $GLOBALS['sgs_qa_interactivity_capture'] );
}

// Every declared part resolved by the real resolver, relative to a placeholder scope class the caller maps onto the
// rendered root. A part the resolver does not offer (`"motion": false`) resolves to null.
if ( $motion_targets ) {
	$targets = array();
	foreach ( array_keys( $harness_elements ) as $part ) {
		$targets[ (string) $part ] = \SGS\Blocks\Motion\Sgs_Motion_Targets::resolve( $harness_slug, 'sgs-qa-scope', (string) $part, array() );
	}
	$result['targets'] = (object) $targets;
}

echo json_encode( $result );
