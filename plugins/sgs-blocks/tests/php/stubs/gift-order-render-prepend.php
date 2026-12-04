<?php
/**
 * Test scaffolding: defines the three classes `src/blocks/gift-order/render.php` needs before it prints (the Store API
 * registration, the session caps and the commerce asset enqueue), so the real render.php runs under
 * `scripts/qa/lib/render-css-harness.php`, loaded with `php -d auto_prepend_file=...`. Nothing here is shipped.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

namespace SGS\Blocks\Gift_Order {
	if ( ! class_exists( __NAMESPACE__ . '\Gift_Order_Store_Api' ) ) {
		class Gift_Order_Store_Api {
			public static function ensure_registered(): void {}
		}
	}
	if ( ! class_exists( __NAMESPACE__ . '\Gift_Order_Session' ) ) {
		class Gift_Order_Session {
			public static function limits(): array {
				return array( 'to' => 100, 'message' => 500 );
			}
			public static function get(): array {
				return array();
			}
		}
	}
}

namespace SGS\Blocks\Commerce_Blocks {
	if ( ! class_exists( __NAMESPACE__ . '\Commerce_Blocks_Assets' ) ) {
		class Commerce_Blocks_Assets {
			public static function enqueue(): void {}
		}
	}
}
