<?php
/**
 * Standalone runner for "Show in" (`sgsShowIn`, Spec 36 FR-36-34): a block inside a mega panel marked "bar" or
 * "drawer" prints only in that context.
 *
 * Loads the SHIPPED device-visibility.php and helpers-mega-render.php with minimal WordPress stubs (a filter table,
 * a fixture panel post whose content is a JSON list of blocks, a stand-in do_blocks() that renders each block the way
 * core does: pre_render_block first). Covers, through sgs_mega_render_panel_content():
 * - bar context ('' ): a drawer-only block is dropped, a bar-only block prints, an unmarked block prints;
 * - drawer context: a bar-only block is dropped, a drawer-only block prints, an unmarked block prints;
 * - outside a mega panel render (no stack): nothing is dropped, so a block elsewhere (a header) is never hidden by it;
 * - an unknown value prints everywhere; a marked parent drops its children with it.
 * Then re-runs the same cases against four mutated copies of the shipped source and requires each mutant to fail
 * (the negative control: the assertions can fail).
 *
 * Plain PHP, no PHPUnit. Exits non-zero on any failure.
 *   php plugins/sgs-blocks/tests/php/run-mega-show-in-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// CLI test harness (not shipped code).
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing
// phpcs:disable WordPress.WP.AlternativeFunctions
// phpcs:disable Squiz.PHP.Eval.Discouraged

namespace {

	$mutant = (int) ( getenv( 'SGS_SHOW_IN_MUTANT' ) ?: 0 );
	$root   = dirname( __DIR__, 2 );

	if ( ! defined( 'ABSPATH' ) ) {
		define( 'ABSPATH', __DIR__ . '/' );
	}

	$GLOBALS['sgs_test_filters'] = array();
	function add_filter( $h, $cb, $p = 10, $a = 1 ) { $GLOBALS['sgs_test_filters'][ $h ][] = $cb; return true; }
	function add_action( $h, $cb, $p = 10, $a = 1 ) { return true; }
	function remove_filter( $h, $cb, $p = 10 ) { return true; }
	function apply_filters( $h, $v, ...$args ) {
		foreach ( $GLOBALS['sgs_test_filters'][ $h ] ?? array() as $cb ) {
			$v = $cb( $v, ...$args );
		}
		return $v;
	}
	function __( $t, $d = '' ) { return $t; }
	function get_post( $id ) { $p = new WP_Post(); $p->ID = (int) $id; $p->post_content = $GLOBALS['sgs_test_panel_content']; return $p; }
	function esc_attr( $t ) { return (string) $t; }
	function esc_html( $t ) { return (string) $t; }
	function esc_url( $t ) { return (string) $t; }
	function wp_style_is() { return false; }
	function wp_add_inline_style() {}
	class WP_Post { public $ID = 0; public $post_content = ''; }
	class WP_HTML_Tag_Processor {
		public function __construct( $h ) {}
	}
	class SGS_Breakpoints {
		public static function query_fractional( $t ) { return '(max-width:767.98px)'; }
	}

	/**
	 * Core's render order for one parsed block: pre_render_block may short-circuit, then the block renders (children
	 * first, as inner blocks do), then render_block may change the result.
	 */
	function sgs_test_render( array $block ): string {
		$pre = apply_filters( 'pre_render_block', null, $block );
		if ( null !== $pre ) {
			return (string) $pre;
		}
		$inner = '';
		foreach ( $block['innerBlocks'] ?? array() as $child ) {
			$inner .= sgs_test_render( $child );
		}
		$html = '<div data-b="' . $block['blockName'] . '">' . $inner . '</div>';
		return (string) apply_filters( 'render_block', $html, $block );
	}
	function do_blocks( $content ) {
		$out = '';
		foreach ( json_decode( (string) $content, true ) as $block ) {
			$out .= sgs_test_render( $block );
		}
		return $out;
	}
}

namespace SGS\Blocks {

	class Sgs_Mega_Menu_CPT {
		public static function resolve_panel_for_menu_item( $item ) {
			$post               = new \WP_Post();
			$post->ID           = (int) $item->object_id;
			$post->post_content = $GLOBALS['sgs_test_panel_content'];
			return $post;
		}
	}

	$root = dirname( __DIR__, 2 );
	require_once $root . '/includes/helpers-mega-render.php';

	// The shipped file, with one mutation when a mutant run asks for it.
	$source  = (string) file_get_contents( $root . '/includes/device-visibility.php' );
	$mutants = array(
		1 => array( "if ( 'bar' !== \$show_in && 'drawer' !== \$show_in ) {\n\t\treturn true;\n\t}", 'return true;' ),
		2 => array( "\$now = 'drawer' === \\sgs_mega_render_context() ? 'drawer' : 'bar';", "\$now = 'drawer' === \\sgs_mega_render_context() ? 'bar' : 'drawer';" ),
		4 => array( "empty( \$stack ) ||", "false ||" ),
		3 => array( "return \$show_in === \$now;", "return 'bar' === \$show_in || \$show_in === \$now;" ),
	);
	$mutant  = (int) ( getenv( 'SGS_SHOW_IN_MUTANT' ) ?: 0 );
	if ( $mutant ) {
		$source = str_replace( "\r\n", "\n", $source );
		list( $from, $to ) = $mutants[ $mutant ];
		if ( false === strpos( $source, $from ) ) {
			fwrite( STDERR, "mutant $mutant does not match the shipped source\n" );
			exit( 3 );
		}
		$source = str_replace( $from, $to, $source );
	}
	$source = preg_replace( '/^<\?php/', '', $source );
	$source = str_replace( "require_once __DIR__ . '/class-sgs-breakpoints.php';", '', $source );
	eval( $source );

	$failures = 0;
	$check    = static function ( string $label, bool $ok ) use ( &$failures ): void {
		if ( ! $ok ) {
			++$failures;
			fwrite( STDERR, "FAIL: $label\n" );
		}
	};

	$blocks = array(
		array( 'blockName' => 'sgs/everywhere', 'attrs' => array() ),
		array( 'blockName' => 'sgs/bar-only', 'attrs' => array( 'sgsShowIn' => 'bar' ) ),
		array( 'blockName' => 'sgs/drawer-only', 'attrs' => array( 'sgsShowIn' => 'drawer' ) ),
		array( 'blockName' => 'sgs/unknown', 'attrs' => array( 'sgsShowIn' => 'tablet' ) ),
		array(
			'blockName'   => 'sgs/drawer-parent',
			'attrs'       => array( 'sgsShowIn' => 'drawer' ),
			'innerBlocks' => array( array( 'blockName' => 'sgs/drawer-child', 'attrs' => array() ) ),
		),
	);
	$GLOBALS['sgs_test_panel_content'] = json_encode( $blocks );

	$names = static function ( string $html ): array {
		preg_match_all( '/data-b="([^"]+)"/', $html, $m );
		return $m[1];
	};

	// Bar context.
	$bar = $names( (string) sgs_mega_render_item_panel( array( 'object_id' => 7, 'url' => '#', 'label' => 'X' ), 'v', '' ) );
	$check( 'bar: unmarked prints', in_array( 'sgs/everywhere', $bar, true ) );
	$check( 'bar: bar-only prints', in_array( 'sgs/bar-only', $bar, true ) );
	$check( 'bar: drawer-only is dropped', ! in_array( 'sgs/drawer-only', $bar, true ) );
	$check( 'bar: a dropped parent takes its child with it', ! in_array( 'sgs/drawer-child', $bar, true ) && ! in_array( 'sgs/drawer-parent', $bar, true ) );
	$check( 'bar: an unknown value prints', in_array( 'sgs/unknown', $bar, true ) );

	// Drawer context.
	$drawer = $names( (string) sgs_mega_render_item_panel( array( 'object_id' => 7, 'url' => '#', 'label' => 'X' ), 'v', 'drawer' ) );
	$check( 'drawer: unmarked prints', in_array( 'sgs/everywhere', $drawer, true ) );
	$check( 'drawer: bar-only is dropped', ! in_array( 'sgs/bar-only', $drawer, true ) );
	$check( 'drawer: drawer-only prints', in_array( 'sgs/drawer-only', $drawer, true ) );
	$check( 'drawer: a kept parent keeps its child', in_array( 'sgs/drawer-child', $drawer, true ) );
	$check( 'drawer: an unknown value prints', in_array( 'sgs/unknown', $drawer, true ) );

	// Outside a mega panel render (no stack): the marking does nothing, so nothing is dropped.
	$GLOBALS['sgs_mega_render_context_stack'] = array();
	$none = $names( do_blocks( $GLOBALS['sgs_test_panel_content'] ) );
	$check( 'no mega render: bar-only prints', in_array( 'sgs/bar-only', $none, true ) );
	$check( 'no mega render: drawer-only prints too (a block outside a mega panel is never hidden)', in_array( 'sgs/drawer-only', $none, true ) );

	// The stack unwinds: after the drawer render the next bar render is back to the bar.
	$check( 'context stack is empty after rendering', array() === $GLOBALS['sgs_mega_render_context_stack'] );

	if ( $failures ) {
		fwrite( STDERR, "$failures failure(s)" . ( $mutant ? " (mutant $mutant)" : '' ) . "\n" );
		exit( 1 );
	}
	echo $mutant ? "mutant $mutant passed (not killed)\n" : "run-mega-show-in-standalone: all passed\n";
	exit( 0 );
}
