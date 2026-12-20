<?php
/**
 * A repeated item set's picture slot (context `item`) takes the empty-state atom: with the block's `itemEmptyState` set to `tile`, each
 * item that holds no picture draws the shared no-photo tile named by the item's own alt text, else by the block's `itemEmptyLabel`;
 * unset, an item with no picture prints nothing, as before.
 *
 * Run: php vendor/bin/phpunit --filter GalleryItemEmptyStateTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class GalleryItemEmptyStateTest extends TestCase {
	use BlockHarnessRenderTrait;

	private function gallery( array $extra ): string {
		$items = array(
			array(
				'linkLabel' => 'Sanam',
				'linkUrl'   => '/sanam/',
				'alt'       => 'Sanam',
				'_key'      => 'a',
			),
			array(
				'linkLabel' => 'Shan',
				'linkUrl'   => '/shan/',
				'_key'      => 'b',
			),
		);
		$html  = $this->render_block( 'sgs/gallery', array_merge( array( 'mediaItems' => $items ), $extra ), array(), array(), '', true )['html'];
		return (string) preg_replace( '/<style\b.*?<\/style>/s', '', $html );
	}

	public function test_unset_an_item_without_a_picture_prints_no_tile(): void {
		$html = $this->gallery( array() );
		$this->assertStringContainsString( 'sgs-gallery__item', $html, 'positive control: the gallery rendered its items' );
		$this->assertStringNotContainsString( 'sgs-media-empty', $html );
	}

	public function test_a_tile_per_item_named_by_its_own_alt_with_the_block_label_as_fallback(): void {
		$html = $this->gallery(
			array(
				'itemEmptyState' => 'tile',
				'itemEmptyLabel' => 'Brand',
			)
		);
		$this->assertSame( 2, substr_count( $html, 'sgs-media-empty' ), 'one tile per item without a picture' );
		$this->assertMatchesRegularExpression( '/product-card__no-image-label">Sanam</', $html, 'the item named itself' );
		$this->assertMatchesRegularExpression( '/product-card__no-image-label">Brand</', $html, 'the item with no alt takes the block label' );
	}

	public function test_an_item_with_no_alt_and_no_block_label_draws_the_label_less_icon(): void {
		$html = $this->gallery( array( 'itemEmptyState' => 'tile' ) );
		$this->assertSame( 2, substr_count( $html, 'sgs-media-empty' ) );
		$this->assertSame( 1, substr_count( $html, 'product-card__no-image-label' ), 'only the named item prints a label' );
	}
}
