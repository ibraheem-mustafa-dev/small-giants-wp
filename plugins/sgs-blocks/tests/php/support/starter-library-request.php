<?php
/**
 * One request's view of the starter library: a pattern registry that counts renders, the options, and stand-ins for the
 * areas and the seeder.
 *
 * @package SGS\Blocks\Tests
 */

namespace {
	$GLOBALS['sgs_test_renders'] = 0;
	$GLOBALS['sgs_test_seeded']  = 0;
	$GLOBALS['sgs_test_options'] = array();

	if ( ! defined( 'SGS_BLOCKS_VERSION' ) ) {
		define( 'SGS_BLOCKS_VERSION', '0.1.0' );
	}

	final class WP_Block_Patterns_Registry {
		private static $instance;
		private $registered_patterns = array();

		public static function get_instance() {
			return self::$instance ??= new self();
		}
		public function register( $name, $post_types ) {
			$this->registered_patterns[ $name ] = array(
				'name'      => $name,
				'postTypes' => $post_types,
				'filePath'  => $name . '.php',
			);
		}
		public function is_registered( $name ) {
			return isset( $this->registered_patterns[ $name ] );
		}
		public function get_all_registered() {
			++$GLOBALS['sgs_test_renders'];
			return array_values( $this->registered_patterns );
		}
	}

	function wp_installing() {
		return false;
	}
	function post_type_exists() {
		return true;
	}
	function get_option( $name, $default = false ) {
		return $GLOBALS['sgs_test_options'][ $name ] ?? $default;
	}
	function add_option( $name, $value ) {
		$GLOBALS['sgs_test_options'][ $name ] = $value;
		return true;
	}
	function update_option( $name, $value ) {
		return add_option( $name, $value );
	}
	function delete_option( $name ) {
		unset( $GLOBALS['sgs_test_options'][ $name ] );
		return true;
	}
}

namespace SGS\Blocks {
	final class Sgs_Active_Layout {
		public const AREA_DRAWER = 'drawer';
		public static function post_type( $area ) {
			return 'sgs_' . $area;
		}
	}
	final class Sgs_Header_Footer_Starter_Seeder {
		public static function default_pattern( $area ) {
			return 'sgs/framework-' . $area . '-default';
		}
		public static function seed_for_existing_site() {
			++$GLOBALS['sgs_test_seeded'];
		}
	}
}
