<?php
/**
 * Test helper: the few WordPress functions includes/product-filter-look.php calls outside its own helpers, as no-ops.
 *
 * @package SGS\Blocks\Tests
 */

namespace SGS\Blocks;

if ( ! function_exists( __NAMESPACE__ . '\add_filter' ) ) {
	/**
	 * No-op add_filter(): the look file registers its render_block filter when it loads.
	 *
	 * @return bool
	 */
	function add_filter(): bool {
		return true;
	}
}
if ( ! function_exists( __NAMESPACE__ . '\wp_enqueue_script_module' ) ) {
	/**
	 * No-op wp_enqueue_script_module().
	 *
	 * @return void
	 */
	function wp_enqueue_script_module(): void {}
}
if ( ! function_exists( __NAMESPACE__ . '\wp_style_engine_get_styles' ) ) {
	/**
	 * Empty wp_style_engine_get_styles(): the chips' own padding and radius are not part of these tests.
	 *
	 * @param array<string, mixed> $block_styles Style data.
	 * @return array<string, string>
	 */
	function wp_style_engine_get_styles( $block_styles ) {
		unset( $block_styles );
		return array( 'css' => '' );
	}
}
if ( ! function_exists( __NAMESPACE__ . '\sanitize_title' ) ) {
	/**
	 * Minimal sanitize_title().
	 *
	 * @param string $title Title.
	 * @return string
	 */
	function sanitize_title( $title ) {
		return strtolower( preg_replace( '/[^a-z0-9-]+/i', '-', trim( (string) $title ) ) );
	}
}
if ( ! function_exists( __NAMESPACE__ . '\wp_strip_all_tags' ) ) {
	/**
	 * Minimal wp_strip_all_tags().
	 *
	 * @param string $text Text.
	 * @return string
	 */
	function wp_strip_all_tags( $text ) {
		return trim( strip_tags( (string) $text ) );
	}
}
