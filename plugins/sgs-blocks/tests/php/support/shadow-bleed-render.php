<?php
/**
 * WordPress stubs for running the shadow-bleed render filter: registered block types, their stylesheet paths and a
 * count of global-settings reads (a block that has no band rule reads none).
 *
 * @package SGS\Blocks\Tests
 */

$GLOBALS['sgs_test_settings_reads'] = 0;
$GLOBALS['sgs_test_dir']            = sys_get_temp_dir() . '/sgs-bleed-' . getmypid() . '/';
if ( ! is_dir( $GLOBALS['sgs_test_dir'] . 'assets/css' ) ) {
	mkdir( $GLOBALS['sgs_test_dir'] . 'assets/css', 0777, true );
}
file_put_contents( $GLOBALS['sgs_test_dir'] . 'plain.css', '.wp-block-sgs-text{color:red}' );
file_put_contents( $GLOBALS['sgs_test_dir'] . 'row.css', '.wp-block-sgs-row{--sgs-bleed-band:1;overflow-x:auto}' );
file_put_contents( $GLOBALS['sgs_test_dir'] . 'assets/css/fx-slide.css', '[data-sgs-fx~=slide]{--sgs-bleed-band:1}' );
if ( ! defined( 'SGS_BLOCKS_PATH' ) ) {
	define( 'SGS_BLOCKS_PATH', $GLOBALS['sgs_test_dir'] );
}

if ( ! function_exists( 'add_filter' ) ) {
	function add_filter() {
		return true;
	}
}
if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings() {
		++$GLOBALS['sgs_test_settings_reads'];
		return array();
	}
}
if ( ! class_exists( 'WP_Block_Type_Registry' ) ) {
	class WP_Block_Type_Registry {
		public static function get_instance() {
			return new self();
		}
		public function get_registered( $name ) {
			return '' === $name ? null : (object) array( 'style_handles' => array( 'sgs/row' === $name ? 'row.css' : 'plain.css' ) );
		}
	}
}
if ( ! function_exists( 'wp_styles' ) ) {
	function wp_styles() {
		return new class() {
			public function get_data( $handle, $key ) {
				return $GLOBALS['sgs_test_dir'] . $handle;
			}
		};
	}
}
