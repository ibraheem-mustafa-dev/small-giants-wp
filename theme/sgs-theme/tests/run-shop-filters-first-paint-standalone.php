<?php
/**
 * Standalone runner: the shop filters first-paint gate follows the page type (known during template render), not the
 * script's enqueue state, and the inline script and "All" label are printed safely.
 *
 * Run: php theme/sgs-theme/tests/run-shop-filters-first-paint-standalone.php
 *
 * @package SGS\Theme
 */

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t_shop']       = false;
	$GLOBALS['t_taxonomy']   = false;
	$GLOBALS['t_printed']    = '';
	$GLOBALS['t_inline_css'] = '';
	function add_action( ...$a ) {}
	function add_filter( ...$a ) {}
	function is_shop() {
		return $GLOBALS['t_shop'];
	}
	function is_post_type_archive( $t ) {
		return false;
	}
	function is_product_taxonomy() {
		return $GLOBALS['t_taxonomy'];
	}
	function wp_script_is( $h, $s ) {
		return false; // Scripts are not enqueued yet while the template renders.
	}
	function wp_style_is( $h, $s ) {
		return true;
	}
	function wp_print_inline_script_tag( $js ) {
		$GLOBALS['t_printed'] .= $js;
	}
	function wp_strip_all_tags( $s ) {
		return strip_tags( $s );
	}
	function __( $s, $d = '' ) {
		return $GLOBALS['t_label'] ?? $s;
	}
	/** A one-tag stand-in for WP_HTML_Tag_Processor: the first tag of a name, attributes added at its end. */
	class WP_HTML_Tag_Processor {
		private $html;
		public function __construct( $html ) {
			$this->html = $html;
		}
		public function next_tag( $name ) {
			return false !== strpos( $this->html, '<' . $name );
		}
		public function set_attribute( $k, $v ) {
			$this->html = preg_replace( '/^(\s*<[a-z]+)/', '$1 ' . $k . '="' . $v . '"', $this->html, 1 );
		}
		public function get_updated_html() {
			return $this->html;
		}
	}
	function wp_add_inline_style( $h, $css ) {
		$GLOBALS['t_inline_css'] = $css;
	}
}

namespace SGS\Theme {
	require dirname( __DIR__ ) . '/inc/shop-filters-first-paint.php';

	$pass  = 0;
	$fail  = 0;
	$check = static function ( bool $ok, string $label ) use ( &$pass, &$fail ): void {
		$ok ? $pass++ : $fail++;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	};

	$GLOBALS['_wp_current_template_content'] = '<!-- wp:html --><div class="sgs-shop-filters"></div>';
	$GLOBALS['t_shop']                       = true;
	$check( shop_filters_first_paint_active(), 'active on a shop page with the filter template while the script is not yet enqueued' );
	$GLOBALS['t_shop'] = false;
	$check( ! shop_filters_first_paint_active(), 'not active off the shop surface' );
	$GLOBALS['t_taxonomy'] = true;
	$check( is_shop_filters_surface() && shop_filters_first_paint_active(), "a product taxonomy's page (a brand's, say) is a shop surface" );
	$GLOBALS['t_taxonomy'] = false;
	$GLOBALS['t_shop']                       = true;
	$GLOBALS['_wp_current_template_content'] = '<p>no filters</p>';
	$check( ! shop_filters_first_paint_active(), 'not active when the template has no filter panel' );
	$GLOBALS['_wp_current_template_content'] = 'sgs-shop-filters';
	print_shop_filters_enhanced_class();
	$check( false !== strpos( $GLOBALS['t_printed'], "classList.add('is-enhanced')" ), 'the body class is printed through wp_print_inline_script_tag' );

	$GLOBALS['t_label'] = "A\"l\l\r\nx";
	add_shop_segmented_label_style();
	$check( ':root{--sgs-segmented-all-label:"A\\"l\\\\l  x";}' === $GLOBALS['t_inline_css'], 'quote and backslash are escaped and CR/LF become spaces' );

	$plain = adopt_shop_filters_toggle_block( '<button class="x">Buy</button>', array( 'attrs' => array( 'className' => 'x' ) ) );
	$check( '<button class="x">Buy</button>' === $plain && ! shop_filters_toggle_printed(), 'an sgs/button without the toggle class is left alone and is not the Filter button' );
	$adopted = adopt_shop_filters_toggle_block( '<button class="sgs-shop-filters__toggle">Filter</button>', array( 'attrs' => array( 'className' => 'a sgs-shop-filters__toggle' ) ) );
	$check( shop_filters_toggle_printed(), 'an sgs/button carrying the toggle class is the one Filter button (no second one is printed)' );
	$check( false !== strpos( $adopted, 'aria-controls="sgs-shop-filters"' ) && false !== strpos( $adopted, 'aria-expanded="false"' ), 'it gets aria-controls and aria-expanded' );

	$group = static fn( string $name, string $mark, bool $hidden ): string => '<h3 class="wp-block-heading sgs-shop-filters__group-heading' . $mark . '">' . $name . '</h3><div class="wp-block-woocommerce-product-filter-attribute' . ( $hidden ? ' wc-block-product-filter--hidden' : '' ) . '"><div class="wp-block-woocommerce-product-filter-chips"></div></div>';
	$open  = static function ( string $html ): array {
		preg_match_all( '/<h3 class="[^"]*sgs-filter-open[^"]*">([^<]+)/', open_first_shown_shop_filter_group( $html ), $m );
		return $m[1];
	};
	$check( array( 'Style' ) === $open( $group( 'Brand', '', true ) . $group( 'Style', '', false ) . $group( 'Fit', '', false ) ), 'a hidden first filter with no heading marked: the first group shown is marked open' );
	$check( array( 'Fit', 'Style' ) === array_reverse( $open( $group( 'Style', '', false ) . $group( 'Brand', '', false ) . $group( 'Fit', ' sgs-filter-open', true ) ) ), 'a marked group with a hidden filter hands its place to the first group shown' );
	$check( array( 'Fit' ) === $open( $group( 'Brand', '', true ) . $group( 'Style', '', false ) . $group( 'Fit', ' sgs-filter-open', false ) ), 'a marked group that is shown stays the only one marked' );
	$same = $group( 'Brand', '', false ) . $group( 'Style', '', true );
	$check( open_first_shown_shop_filter_group( $same ) === $same, 'the first group is shown: nothing is marked' );
	$none = $group( 'Brand', '', true ) . $group( 'Style', '', true );
	$check( open_first_shown_shop_filter_group( $none ) === $none, 'nothing to offer anywhere: nothing is marked' );

	echo "{$pass} passed, {$fail} failed\n";
	exit( $fail > 0 ? 1 : 0 );
}
