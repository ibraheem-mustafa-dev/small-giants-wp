<?php
/**
 * Test scaffolding: as gift-order-render-prepend.php, with a stored gift value (on, a name and a note) and the helpers the
 * box's markup uses. Defines the three classes `src/blocks/gift-order/render.php` needs before it prints (the Store API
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
				return array( 'on' => true, 'to' => 'Sam', 'message' => 'Happy birthday, from all of us.' );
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

namespace {
	if ( ! function_exists( 'checked' ) ) {
		function checked( $checked, $current = true, $display = true ) {
			return (string) $checked === (string) $current ? " checked='checked'" : '';
		}
	}
	if ( ! function_exists( 'esc_textarea' ) ) {
		function esc_textarea( $text ) {
			return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
		}
	}
	if ( ! function_exists( 'wp_create_nonce' ) ) {
		function wp_create_nonce( $action = '' ) {
			return 'nonce';
		}
	}
}
