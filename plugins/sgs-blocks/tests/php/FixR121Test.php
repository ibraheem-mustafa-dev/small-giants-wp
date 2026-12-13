<?php
/**
 * R121: the buy box's gallery thumbnails carry a shadow setting (the draft's picked thumbnail has an offset 3px 3px
 * shadow). The change names either the shared media atom's settings (thumbBoxShadow, thumbBoxShadowColour, as the main
 * photo's mainBoxShadow) or, where an atom cannot hold it, thumbShadow and thumbShadowColour; both spellings are accepted.
 * Same differential render as BuyboxMediaSlotsPrintTest.
 *
 * Run: php vendor/bin/phpunit --filter FixR121Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class FixR121Test extends TestCase {

	private function render( array $attrs ): string {
		return BuyboxSnapshotTest::render_fixture( 'standard', $attrs, null, array(), true );
	}

	public function test_the_buy_box_declares_a_thumbnail_shadow_setting_and_it_prints(): void {
		$block    = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/buybox/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$declared = array_values( array_filter( array( 'thumbBoxShadow', 'thumbShadow' ), static fn( $n ) => isset( $block['attributes'][ $n ] ) ) );
		$this->assertNotSame( array(), $declared, 'sgs/buybox block.json declares neither thumbBoxShadow nor thumbShadow: the thumbnails have no shadow setting an editor or the pipeline can save' );
		$off   = $this->render( array() );
		$tried = array();
		foreach ( array( array( 'thumbBoxShadow', 'thumbBoxShadowColour' ), array( 'thumbShadow', 'thumbShadowColour' ) ) as $names ) {
			$on = $this->render( array( $names[0] => '3px 3px 0 0', $names[1] => '#654321' ) );
			if ( $on !== $off && str_contains( $on, '#654321' ) ) {
				$this->assertStringNotContainsString( '#654321', $off );
				return;
			}
			$tried[] = $names[0];
		}
		$this->fail( 'declared, but neither ' . implode( ' nor ', $tried ) . ' prints the thumbnail shadow colour #654321 (the buy box has no thumbnail shadow setting)' );
	}

	public function test_the_selected_thumbnail_carries_its_own_shadow_and_the_others_do_not(): void {
		$off = $this->render( array() );
		$on  = $this->render( array( 'galleryThumbSelectedShadow' => '3px 3px 0 0', 'galleryThumbSelectedShadowColour' => '#654321' ) );
		$this->assertNotSame( $off, $on, 'galleryThumbSelectedShadow changed nothing the page prints' );
		$this->assertMatchesRegularExpression( '/\.product-card__thumb\[aria-current="true"\]\{[^}]*box-shadow:[^}]*#654321/', $on, 'the shadow must sit on the selected-thumbnail rule only' );
		$this->assertStringNotContainsString( '#654321', $off );
		$rest = $this->render( array( 'thumbBoxShadow' => '3px 3px 0 0', 'thumbBoxShadowColour' => '#123abc' ) );
		$this->assertDoesNotMatchRegularExpression( '/\[aria-current="true"\]\{[^}]*#123abc/', $rest, 'the resting thumbnail shadow must not leak onto the selected rule' );
	}

	public function test_the_thumbnail_element_map_places_the_resting_shadow_the_selected_shadow_and_the_size(): void {
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/buybox/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$thumb = $block['supports']['sgs']['elements']['gallery-thumb'];
		$this->assertSame( 'thumbBoxShadow', $thumb['attrMap']['css:box-shadow'] ?? null );
		$this->assertSame( 'galleryThumbSelectedShadow', $thumb['states']['current']['attrMap']['css:box-shadow'] ?? null );
		$this->assertSame( 'galleryThumbSelectedShadowColour', $thumb['states']['current']['attrMap']['css:box-shadow-color'] ?? null );
		$this->assertSame( 'galleryThumbSize', $thumb['attrMap']['css:width'] ?? null );
	}
}
