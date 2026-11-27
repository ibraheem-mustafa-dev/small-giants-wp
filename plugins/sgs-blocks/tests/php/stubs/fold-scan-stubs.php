<?php
/**
 * WordPress stand-ins for FoldScanTest. Test support, not shipped code.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

if ( ! class_exists( 'WP_REST_Request' ) ) {
	class WP_REST_Request {
		private array $params;
		public function __construct( array $params = array() ) {
			$this->params = $params;
		}
		public function get_param( string $key ) {
			return $this->params[ $key ] ?? null;
		}
		public function get_header( string $key ) {
			return 'nonce';
		}
	}
	class WP_REST_Response {
		public $data;
		public function __construct( $data = null ) {
			$this->data = $data;
		}
	}
	class WP_REST_Server {
		const CREATABLE = 'POST';
	}
}
if ( ! function_exists( 'absint' ) ) {
	function absint( $v ) {
		return abs( (int) $v );
	}
}
if ( ! function_exists( 'current_user_can' ) ) {
	function current_user_can( $cap, ...$args ) {
		return (bool) $GLOBALS['fs_can'];
	}
}
if ( ! function_exists( 'wp_verify_nonce' ) ) {
	function wp_verify_nonce( $nonce, $action ) {
		return $GLOBALS['fs_nonce_ok'] ? 1 : false;
	}
}
if ( ! function_exists( 'get_post_status' ) ) {
	function get_post_status( $id ) {
		return $GLOBALS['fs_status'];
	}
}
if ( ! function_exists( 'get_post_meta' ) ) {
	function get_post_meta( $id, $key, $single = false ) {
		return $GLOBALS['fs_meta'][ $id ][ $key ] ?? '';
	}
}
if ( ! function_exists( 'update_post_meta' ) ) {
	function update_post_meta( $id, $key, $value ) {
		$GLOBALS['fs_meta'][ $id ][ $key ] = $value;
		return true;
	}
}
if ( ! function_exists( 'has_action' ) ) {
	function has_action( $hook ) {
		return $GLOBALS['fs_has_hook'];
	}
}
if ( ! function_exists( 'do_action' ) ) {
	function do_action( $hook, ...$args ) {
		if ( 'litespeed_purge_post' === $hook ) {
			$GLOBALS['fs_purged'][] = $args[0];
		}
	}
}
if ( ! function_exists( 'register_post_meta' ) ) {
	function register_post_meta( $type, $key, $args ) {
		$GLOBALS['fs_registered_meta'][ $key ] = $args;
		return true;
	}
}
if ( ! function_exists( 'add_action' ) ) {
	function add_action( ...$a ) {}
}
if ( ! function_exists( 'register_rest_route' ) ) {
	function register_rest_route( ...$a ) {}
}
if ( ! function_exists( 'rest_ensure_response' ) ) {
	function rest_ensure_response( $d ) {
		return $d instanceof WP_REST_Response ? $d : new WP_REST_Response( $d );
	}
}
