<?php
/**
 * Standalone runner: with the plain filter panel on, a WooCommerce checkbox filter list (the brand list) prints every option in
 * its one scrolling box and no "Show N more" button, because the block's own context starts expanded with a limit no list reaches.
 * A site on the default panel, a block with no display limit, and a context that is not JSON are left as WooCommerce prints them.
 *
 * Run: php theme/sgs-theme/tests/run-shop-filter-list-all-options-standalone.php
 *
 * @package SGS\Theme
 */

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t_block'] = array();
	function add_action( ...$a ) {}
	function add_filter( ...$a ) {}
	function wp_validate_boolean( $v ) {
		return filter_var( $v, FILTER_VALIDATE_BOOLEAN );
	}
	function wp_json_encode( $v ) {
		return json_encode( $v, JSON_UNESCAPED_SLASHES );
	}

	/** A stand-in for WP_HTML_Tag_Processor: finds the first tag of a name, reads an attribute decoded and writes one encoded. */
	class WP_HTML_Tag_Processor {
		private $html;
		private $start = -1;
		private $end   = -1;
		public function __construct( $html ) {
			$this->html = $html;
		}
		public function next_tag( $query ) {
			$name = is_array( $query ) ? $query['tag_name'] : $query;
			if ( ! preg_match( '/<' . preg_quote( $name, '/' ) . '(\s[^>]*)?>/', $this->html, $m, PREG_OFFSET_CAPTURE ) ) {
				return false;
			}
			$this->start = $m[0][1];
			$this->end   = $m[0][1] + strlen( $m[0][0] );
			return true;
		}
		public function get_attribute( $name ) {
			$tag = substr( $this->html, $this->start, $this->end - $this->start );
			return preg_match( '/\s' . preg_quote( $name, '/' ) . '="([^"]*)"/', $tag, $m ) ? html_entity_decode( $m[1], ENT_QUOTES ) : null;
		}
		public function set_attribute( $name, $value ) {
			$tag = substr( $this->html, $this->start, $this->end - $this->start );
			$new = preg_replace_callback( '/(\s' . preg_quote( $name, '/' ) . '=")[^"]*(")/', static fn( $m ) => $m[1] . htmlspecialchars( $value, ENT_QUOTES ) . $m[2], $tag, 1 );
			$this->html = substr( $this->html, 0, $this->start ) . $new . substr( $this->html, $this->end );
			$this->end  = $this->start + strlen( $new );
			return true;
		}
		public function get_updated_html() {
			return $this->html;
		}
	}
}

namespace SGS\Blocks {
	function sgs_shop_setting( string $id ) {
		return array_key_exists( $id, $GLOBALS['t_block'] ) ? $GLOBALS['t_block'][ $id ] : null;
	}
}

namespace SGS\Theme {
	require dirname( __DIR__ ) . '/inc/shop-block-settings.php';
	require dirname( __DIR__ ) . '/inc/shop-filters-layout-settings.php';

	$pass  = 0;
	$fail  = 0;
	$check = static function ( bool $ok, string $label ) use ( &$pass, &$fail ): void {
		$ok ? $pass++ : $fail++;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	};

	// WooCommerce's checkbox list as a clone of a shop draft prints it: 16 brands, 15 printed, the button for the 16th.
	$list = static function ( string $context ): string {
		return '<div data-block-name="woocommerce/product-filter-checkbox-list" class="wp-block-woocommerce-product-filter-checkbox-list" data-wp-interactive="woocommerce/product-filter-checkbox-list" data-wp-context="' . $context . '">'
			. '<div class="wc-block-product-filter-checkbox-list__items"><div class="wc-block-product-filter-checkbox-list__item">Superdry</div></div>'
			. '<button type="button" class="wc-block-product-filter-checkbox-list__show-more-button" data-wp-on--click="actions.showAll" data-wp-bind--hidden="context.isExpanded">Show 1 more</button></div>';
	};
	$woo     = '{&quot;storeNamespace&quot;:&quot;woocommerce\/product-filters&quot;,&quot;displayLimit&quot;:15,&quot;isExpanded&quot;:false}';
	$context = static function ( string $html ): ?array {
		return preg_match( '/data-wp-context="([^"]*)"/', $html, $m ) ? json_decode( html_entity_decode( $m[1], ENT_QUOTES ), true ) : null;
	};
	$run     = static function ( array $block_settings, string $html ): string {
		$GLOBALS['t_block'] = $block_settings;
		return expand_plain_filter_list( $html, array( 'blockName' => 'woocommerce/product-filter-checkbox-list' ) );
	};

	$plain = array( 'sgs_shop_filter_panel_style' => 'plain' );
	$out   = $run( $plain, $list( $woo ) );
	$ctx   = $context( $out );
	$check( is_array( $ctx ) && true === $ctx['isExpanded'], 'plain panel: the list starts expanded, so the "Show N more" button is hidden' );
	$check( is_array( $ctx ) && $ctx['displayLimit'] >= 1000, 'plain panel: the display limit is past any list a shop holds, so every option is an item of the box' );
	$check( is_array( $ctx ) && 'woocommerce/product-filters' === $ctx['storeNamespace'], 'plain panel: the rest of the context is kept (store namespace)' );
	$check( str_replace( $woo, '', $list( $woo ) ) === str_replace( htmlspecialchars( wp_json_encode( $ctx ), ENT_QUOTES ), '', $out ), 'plain panel: only the context attribute changes; the items and the button are byte for byte as printed' );

	foreach ( array( array(), array( 'sgs_shop_filter_panel_style' => 'panel' ) ) as $settings ) {
		$check( $list( $woo ) === $run( $settings, $list( $woo ) ), 'default panel (' . json_encode( $settings ) . '): the list is left exactly as WooCommerce prints it' );
	}

	$other = '{&quot;storeNamespace&quot;:&quot;woocommerce\/product-filters&quot;,&quot;selected&quot;:true}';
	$check( $list( $other ) === $run( $plain, $list( $other ) ), 'plain panel: a block whose context holds no display limit is left alone' );
	$check( $list( '{not json' ) === $run( $plain, $list( '{not json' ) ), 'plain panel: a context that is not JSON is left alone' );
	$check( '<div class="x"></div>' === $run( $plain, '<div class="x"></div>' ), 'plain panel: markup with no context is left alone' );
	$check( '' === $run( $plain, '' ), 'plain panel: empty block output stays empty' );

	echo "{$pass} passed, {$fail} failed\n";
	exit( $fail > 0 ? 1 : 0 );
}
