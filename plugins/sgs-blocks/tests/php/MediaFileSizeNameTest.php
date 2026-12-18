<?php
/**
 * A file the caller names a registered size for prints at that size, so a cropped copy keeps its shape and its srcset
 * lists only copies of that shape (render-sources.php::sgs_media_normalise_source, render-picture.php::sgs_media_file_size).
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
class MediaFileSizeNameTest extends TestCase {

	protected function setUp(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound -- WordPress stubs.
		if ( ! function_exists( 'sanitize_key' ) ) {
			function sanitize_key( $k ) {
				return strtolower( preg_replace( '/[^a-z0-9_\-]/i', '', (string) $k ) );
			}
		}
		if ( ! function_exists( 'absint' ) ) {
			function absint( $v ) {
				return abs( (int) $v );
			}
		}
		if ( ! function_exists( 'esc_attr' ) ) {
			function esc_attr( $v ) {
				return htmlspecialchars( (string) $v, ENT_QUOTES );
			}
		}
		if ( ! function_exists( 'esc_url' ) ) {
			function esc_url( $v ) {
				return (string) $v;
			}
		}
		if ( ! function_exists( 'wp_get_attachment_image' ) ) {
			function wp_get_attachment_image( $id, $size, $icon = false, $attr = array() ) {
				return '<img data-id="' . (int) $id . '" data-size="' . $size . '">';
			}
		}
		if ( ! function_exists( 'wp_get_attachment_image_srcset' ) ) {
			function wp_get_attachment_image_srcset( $id, $size ) {
				return 'a-' . $size . '.jpg 300w';
			}
		}
		// phpcs:enable
		require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/class-sgs-breakpoints.php';
		require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/media/render-sources.php';
		require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/media/render-picture.php';
	}

	private function file( array $raw ): array {
		return sgs_media_normalise_source(
			array_merge(
				array(
					'kind'   => 'image',
					'url'    => '/u/a-300x300.jpg',
					'width'  => 300,
					'height' => 300,
				),
				$raw
			),
			array()
		);
	}

	public function test_an_attachment_named_at_a_size_prints_at_that_size(): void {
		$file = $this->file(
			array(
				'id'   => 6,
				'size' => 'woocommerce_thumbnail',
			)
		);
		$this->assertSame( 'woocommerce_thumbnail', $file['size'] );
		$this->assertStringContainsString( 'data-size="woocommerce_thumbnail"', sgs_media_img_tag( $file, array() ) );
		$this->assertStringContainsString( 'a-woocommerce_thumbnail.jpg 300w', sgs_media_source_tag( $file, '(max-width: 767.98px)', '64px' ) );
	}

	public function test_without_a_size_the_attachment_prints_at_full_size(): void {
		$file = $this->file( array( 'id' => 6 ) );
		$this->assertSame( '', $file['size'] );
		$this->assertStringContainsString( 'data-size="full"', sgs_media_img_tag( $file, array() ) );
	}

	public function test_a_size_without_an_attachment_is_dropped(): void {
		$this->assertSame( '', $this->file( array( 'size' => 'woocommerce_thumbnail' ) )['size'] );
	}
}
