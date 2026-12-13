<?php
/**
 * R157: the buy box prints the two labels a draft draws on the product photo: the photo sticker (a pill badge) and the photo
 * tag (a second label under the galleryTag prefix), each from its own settings and only when its words are set.
 *
 * Run: php vendor/bin/phpunit --filter FixR157Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class FixR157Test extends TestCase {

	private function render( array $attrs ): string {
		return BuyboxSnapshotTest::render_fixture( 'standard', $attrs, null, array(), true );
	}

	public function test_the_photo_tag_prints_beside_the_sticker_with_its_own_look_and_nothing_when_unset(): void {
		$off = $this->render( array() );
		$this->assertStringNotContainsString( 'sgs-buybox__gallery-tag', $off, 'the tag is off until galleryTagText is set' );
		$on = $this->render(
			array(
				'galleryStickerText'             => 'Build your own',
				'galleryStickerPosition'         => 'top-left',
				'galleryTagText'                 => 'baked with love',
				'galleryTagPosition'             => 'bottom-right',
				'galleryTagBackgroundColour'     => '#ee8088',
				'galleryTagRotation'             => -4,
				'galleryTagShape'                => 'tag',
			)
		);
		$this->assertStringContainsString( 'class="sgs-buybox__gallery-sticker sgs-buybox__gallery-sticker--top-left"', $on );
		$this->assertStringContainsString( 'class="sgs-buybox__gallery-tag sgs-buybox__gallery-tag--bottom-right"', $on );
		$this->assertStringContainsString( 'baked with love', $on );
		$this->assertMatchesRegularExpression( '/\.sgs-buybox__gallery-tag\{[^}]*background:#ee8088[^}]*rotate\(-4deg\)/', $on, 'the tag paints from its own settings' );
		$this->assertMatchesRegularExpression( '/\.sgs-buybox__gallery-tag\{[^}]*clip-path:polygon/', $on );
		$sticker_only = $this->render( array( 'galleryStickerText' => 'Build your own', 'galleryStickerBackgroundColour' => '#123456' ) );
		$this->assertStringNotContainsString( 'sgs-buybox__gallery-tag', $sticker_only, 'a sticker alone prints no tag' );
		$this->assertDoesNotMatchRegularExpression( '/gallery-tag\{[^}]*#123456/', $sticker_only );
		$this->assertDoesNotMatchRegularExpression( '/gallery-sticker\{[^}]*#ee8088/', $on, 'the tag settings do not leak onto the sticker' );
	}
}
