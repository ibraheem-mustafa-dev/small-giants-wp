<?php
/**
 * R106: a split hero whose media slot has no picture draws the shared no-photo tile in the slot's frame when the slot's
 * `splitEmptyState` is 'tile' (label from `splitEmptyLabel`); with the setting unset it prints nothing, as today.
 *
 * Run: php vendor/bin/phpunit --filter FixR106Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR106Test extends TestCase {
	use BlockHarnessRenderTrait;

	private function hero( array $extra ): string {
		$html = $this->render_block( 'sgs/hero', array_merge( array( 'variant' => 'split' ), $extra ), array(), array(), '<h1>Sanam</h1>', true )['html'];
		return (string) preg_replace( '/<style\b.*?<\/style>/s', '', $html ); // The markup only: the scoped CSS names classes the markup may not carry.
	}

	public function test_unset_an_empty_slot_prints_no_tile(): void {
		$html = $this->hero( array() );
		$this->assertStringContainsString( 'sgs-hero__content', $html, 'positive control: the hero rendered' );
		$this->assertStringNotContainsString( 'no-image', $html );
		$this->assertStringNotContainsString( 'sgs-hero__media', $html, 'the empty slot prints no grid cell today' );
	}

	public function test_empty_state_tile_draws_the_tile_with_its_label_in_the_slot_cell(): void {
		$html = $this->hero( array( 'splitEmptyState' => 'tile', 'splitEmptyLabel' => 'Sanam logo', 'splitRatio' => array( 'desktop' => '4 / 3' ) ) );
		$this->assertStringContainsString( 'sgs-hero__media', $html, 'the empty split slot prints no media cell even with splitEmptyState tile' );
		$this->assertStringContainsString( 'product-card__no-image', $html, 'no tile drawn in the empty slot' );
		$this->assertStringContainsString( 'Sanam logo', $html, 'the tile does not carry the label' );
	}

	public function test_the_tile_without_a_label_draws_the_picture_icon(): void {
		$html = $this->hero( array( 'splitEmptyState' => 'tile' ) );
		$this->assertStringContainsString( 'product-card__no-image', $html );
		$this->assertStringContainsString( '<svg', $html, 'no label: the shared tile draws its picture icon' );
		$this->assertStringNotContainsString( 'no-image-label', $html );
	}

	public function test_the_tile_takes_the_frames_ratio_and_corners(): void {
		$out = $this->render_block(
			'sgs/hero',
			array(
				'variant'         => 'split',
				'splitEmptyState' => 'tile',
				'splitRatio'      => array( 'desktop' => '4 / 3' ),
				'splitRadius'     => array( 'desktop' => array( 'topLeft' => '12px', 'topRight' => '12px', 'bottomRight' => '12px', 'bottomLeft' => '12px' ) ),
			),
			array(),
			array(),
			'<h1>Sanam</h1>',
			true
		);
		$css = $out['css'] . ( preg_match_all( '/<style\b[^>]*>(.*?)<\/style>/s', $out['html'], $m ) ? implode( '', $m[1] ) : '' );
		$this->assertMatchesRegularExpression( '/class="sgs-media-el sgs-media-empty"><div class="product-card__no-image"/', $out['html'], 'the tile sits in the media-level element the frame rules address' );
		$this->assertMatchesRegularExpression( '/-split \.sgs-media-el\{[^}]*aspect-ratio:4 \/ 3/', $css, 'the frame rule reaches the tile element: ' . $css );
		$this->assertMatchesRegularExpression( '/-split \.sgs-media-el\{[^}]*border-top-left-radius:12px/', $css );
	}

	public function test_an_unusable_source_counts_as_empty_and_draws_the_tile_not_a_broken_picture(): void {
		$html = $this->hero( array( 'splitEmptyState' => 'tile', 'splitMedia' => array( 'desktop' => array( 'kind' => 'image', 'url' => '' ) ) ) );
		// A source that resolves to no file counts as empty: the tile shows, and no <img> or <picture> prints.
		$this->assertStringContainsString( 'product-card__no-image', $html );
		$this->assertStringNotContainsString( '<img', $html );
	}

	public function test_the_media_block_slot_takes_the_same_setting(): void {
		$out = $this->render_block( 'sgs/media', array( 'emptyState' => 'tile', 'emptyLabel' => 'Photo to come' ), array(), array(), '', true );
		$this->assertStringContainsString( 'product-card__no-image', $out['html'], 'a media block with no source draws the tile when asked' );
		$this->assertStringContainsString( 'Photo to come', $out['html'] );
		$off = $this->render_block( 'sgs/media', array(), array(), array(), '', true );
		$this->assertSame( '', trim( $off['html'] ), 'unset: an empty media block still prints nothing' );
	}

	public function test_any_value_other_than_tile_draws_nothing(): void {
		$html = $this->hero( array( 'splitEmptyState' => 'banner' ) );
		$this->assertStringContainsString( 'sgs-hero__content', $html, 'positive control: the hero rendered' );
		$this->assertStringNotContainsString( 'no-image', $html );
		$this->assertStringNotContainsString( 'sgs-hero__media', $html );
	}
}
