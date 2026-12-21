<?php
/**
 * Tests: where a block-link overlay rings (Spec 32 section 14, `settings.custom.focus.blockLinkRing`).
 *
 * A site that has not opted in keeps the overlay's inset ring (`sgs-focus--inset`, inside the block's edge, so an
 * overflow-hidden card cannot clip it). A site whose snapshot sets `blockLinkRing: outside` rings the block itself
 * outside, through the card ring that focus.css already draws (`sgs-focus-card` on the root, `sgs-focus-source` on the
 * overlay, no inset class). The inert overlay beside a lender link is untouched either way.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

final class BlockLinkRingTest extends TestCase {

	private function overlay( string $root, array $focus ): string {
		foreach ( array( 'untrailingslashit' => 'rtrim( $v, "/\\\\" )', 'esc_url' => '(string) $v', 'esc_attr' => 'htmlspecialchars( (string) $v, ENT_QUOTES )', 'wp_parse_url' => 'parse_url( $v, $c )' ) as $name => $body ) {
			if ( ! function_exists( $name ) ) {
				// phpcs:ignore Squiz.PHP.Eval.Discouraged -- stubs the WordPress helpers the pure string function calls.
				eval( 'function ' . $name . '( $v, $c = -1 ) { return ' . $body . '; }' );
			}
		}
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		if ( ! function_exists( 'sgs_global_custom_setting' ) ) {
			// phpcs:ignore Squiz.PHP.Eval.Discouraged -- stubs the theme settings reader.
			eval( 'function sgs_global_custom_setting( string $key ) { return $GLOBALS["sgs_test_custom"][ $key ] ?? null; }' );
		}
		$GLOBALS['sgs_test_custom'] = array() === $focus ? array() : array( 'focus' => $focus );
		require_once dirname( __DIR__, 2 ) . '/includes/hover-effects/link-overlay.php';
		return ( '\\SGS\\Blocks\\insert_block_link_overlay' )( $root, 0, 'https://example.test/x', false, 'Go' );
	}

	private function first_tag( string $html ): string {
		return 1 === preg_match( '/^<[^>]+>/', $html, $m ) ? $m[0] : '';
	}

	private function overlay_tag( string $html ): string {
		return 1 === preg_match( '/<a [^>]*sgs-block-link-overlay[^>]*>/', $html, $m ) ? $m[0] : '';
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_a_site_that_has_not_opted_in_keeps_the_inset_ring(): void {
		$html = $this->overlay( '<div class="card"><p>Text</p></div>', array( 'offset' => '3px' ) );
		$this->assertStringContainsString( 'sgs-block-link-overlay sgs-focus--inset', $this->overlay_tag( $html ) );
		$this->assertStringNotContainsString( 'sgs-focus-card', $html );
		$this->assertStringNotContainsString( 'sgs-focus-source', $html );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_a_site_with_blockLinkRing_outside_rings_the_block_outside(): void {
		$html = $this->overlay( '<div class="card"><p>Text</p></div>', array( 'blockLinkRing' => 'outside' ) );
		$this->assertSame( '<div class="sgs-focus-card card">', $this->first_tag( $html ), 'the root takes the card ring' );
		$this->assertStringContainsString( 'class="sgs-block-link-overlay sgs-focus-source"', $this->overlay_tag( $html ) );
		$this->assertStringNotContainsString( 'sgs-focus--inset', $html, 'no inset ring, so the ring is the card\'s, outside' );
		$this->assertStringNotContainsString( 'tabindex="-1"', $this->overlay_tag( $html ), 'the overlay keeps its tab stop' );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_a_root_with_no_class_gets_one_and_any_other_value_does_not_opt_in(): void {
		$html = $this->overlay( '<div><p>Text</p></div>', array( 'blockLinkRing' => 'outside' ) );
		$this->assertSame( '<div class="sgs-focus-card">', $this->first_tag( $html ) );
		$none = $this->overlay( '<div><p>Text</p></div>', array( 'blockLinkRing' => 'inside' ) );
		$this->assertStringContainsString( 'sgs-focus--inset', $none );
		$this->assertStringNotContainsString( 'sgs-focus-card', $none );
	}

	#[RunInSeparateProcess]
	#[PreserveGlobalState( false )]
	public function test_the_inert_overlay_beside_a_lender_link_is_the_same_on_an_opted_in_site(): void {
		$root  = '<div class="card"><a href="https://example.test/x">Title</a></div>';
		$plain = $this->overlay( $root, array() );
		$out   = $this->overlay( $root, array( 'blockLinkRing' => 'outside' ) );
		$this->assertSame( $plain, $out );
		$this->assertStringNotContainsString( 'sgs-focus-card', $out );
	}
}
