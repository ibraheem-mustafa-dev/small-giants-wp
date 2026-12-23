<?php
/**
 * Standalone check of includes/woocommerce/jquery-defer.php: `php tests/php/run-jquery-defer-standalone.php`.
 * A product page's jQuery is deferred only when nothing after it can tell the difference.
 *
 * @package SGS\Blocks
 */

// phpcs:disable

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	function add_action() {}
	$GLOBALS['scripts'] = (object) array( 'registered' => array() );
	function wp_scripts() {
		return $GLOBALS['scripts'];
	}
}

namespace SGS\Blocks {
	$file = dirname( __DIR__, 2 ) . '/includes/woocommerce/jquery-defer.php';
	if ( is_readable( $file ) ) {
		require $file;
	}

	$failed = 0;
	function ok( $condition, $label ) {
		global $failed;
		$failed += $condition ? 0 : 1;
		echo ( $condition ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	}
	if ( ! function_exists( __NAMESPACE__ . '\\sgs_defer_jquery_in_page' ) ) {
		echo "FAIL  the rule does not exist\n";
		exit( 1 );
	}

	foreach ( array(
		'jquery-core'    => array(),
		'jquery-migrate' => array(),
		'jquery'         => array( 'jquery-core', 'jquery-migrate' ),
		'woocommerce'    => array( 'jquery', 'js-cookie' ),
		'js-cookie'      => array(),
		'wallet'         => array( 'woocommerce' ),
		'tracker'        => array( 'jquery' ),
		'attribution'    => array(),
	) as $handle => $deps ) {
		\wp_scripts()->registered[ $handle ] = (object) array( 'deps' => $deps );
	}
	$depends = static function ( string $handle ): bool {
		$seen = array();
		return sgs_script_depends_on_jquery( $handle, $seen );
	};
	ok( $depends( 'woocommerce' ) && $depends( 'wallet' ) && ! $depends( 'attribution' ) && ! $depends( 'missing' ), 'a script depends on jQuery directly or through another' );

	$own  = array( '/wp-includes/', '/wp-content/plugins/woocommerce/', '/wp-content/plugins/sgs-blocks/', '/wp-content/themes/shop/' );
	$run  = static function ( string $after, string $before = '' ) use ( $depends, $own ): array {
		$html = '<html><head>' . $before
			. '<script type="text/javascript" src="https://s.test/wp-includes/js/jquery/jquery.min.js?ver=3" id="jquery-core-js"></script>'
			. '<script src="https://s.test/wp-includes/js/jquery/jquery-migrate.min.js" id="jquery-migrate-js"></script>'
			. '</head><body>' . $after . '</body></html>';
		return array( $html, sgs_defer_jquery_in_page( $html, $depends, $own ) );
	};
	$deferred = static function ( string $after, string $before = '' ) use ( $run ): bool {
		list( , $out ) = $run( $after, $before );
		return 1 === preg_match( '/<script defer [^>]*id="jquery-core-js"/', $out ) && 1 === preg_match( '/<script defer [^>]*id="jquery-migrate-js"/', $out );
	};
	$left = static function ( string $after, string $before = '' ) use ( $run ): bool {
		list( $html, $out ) = $run( $after, $before );
		return $html === $out;
	};

	$shop = '<script src="https://s.test/wp-content/plugins/woocommerce/woocommerce.min.js" id="woocommerce-js" defer data-wp-strategy="defer"></script>'
		. '<script>(function(){document.body.className+=" js";})();</script>'
		. '<script src="https://s.test/wp-content/plugins/woocommerce/order-attribution.min.js" id="attribution-js"></script>';
	ok( $deferred( $shop ), 'only the shop\'s own deferred scripts use it: both jQuery tags are deferred' );
	ok( $deferred( $shop . '<script type="text/plain" src="https://s.test/wp-content/plugins/pay/product.js" id="wallet-js"></script><script type="text/plain">jQuery(function(){});</script>' ), 'payment scripts held back to run later do not stop it' );
	ok( $deferred( $shop, '<script>var early = 1;</script>' ), 'a script before jQuery could never use it' );
	ok( $deferred( '<script type="module" src="https://elsewhere.test/a.js"></script><script type="speculationrules">{"a":"jQuery"}</script>' ), 'modules and data are not parser scripts' );

	ok( $left( $shop . '<script src="https://s.test/wp-content/plugins/feed/events.js" id="tracker-js"></script>' ), 'another plugin\'s script that declares jQuery and runs while parsing leaves the page alone' );
	ok( $left( '<script async src="https://s.test/wp-content/plugins/woocommerce/a.js" id="woocommerce-js" data-wp-strategy="defer"></script>' ), 'an async dependant could run first (the attribute text "defer" is not a defer)' );
	ok( $left( '<script src="https://s.test/wp-content/plugins/other/a.js" id="other-js"></script>' ), 'another plugin\'s parser script might use jQuery without saying' );
	ok( $left( '<script async src="https://elsewhere.test/a.js"></script>' ), 'so might an async one from another site' );
	ok( $left( '<script>jQuery(function($){ $(".x").hide(); });</script>' ), 'inline jQuery (the queued shop snippets included)' );
	ok( $left( '<script>$( document ).ready( go );</script>' ), 'inline $' );
	ok( $left( '<script>(function(d){var s=d.createElement("script");s.src="x";d.head.appendChild(s);})(document);</script>' ), 'an inline loader: what it adds can run at any time' );
	ok( $left( '<script src="https://www.googletagmanager.com/gtag/js?id=G" async></script>' ), 'a tag manager runs any code' );
	ok( $left( '<a href="#" onclick="jQuery(\'.x\').toggle();">x</a>' ), 'an on… attribute that uses jQuery' );
	$none = '<html><head></head><body><script>jQuery();</script></body></html>';
	ok( $none === sgs_defer_jquery_in_page( $none, $depends, $own ), 'a page without jQuery is untouched' );
	list( , $once ) = $run( $shop );
	ok( $once === sgs_defer_jquery_in_page( $once, $depends, $own ), 'running twice adds nothing' );

	echo $failed ? "\n$failed failed\n" : "\nall passed\n";
	exit( $failed ? 1 : 0 );
}
