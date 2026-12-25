<?php
/**
 * Tests: sgs/gallery linked items and the item tile.
 *
 * - An item with a link renders an <a>, never the lightbox button, and is left out of the lightbox list.
 * - Every new setting at its default emits nothing: a gallery that sets none of them renders byte-for-byte
 *   as it did before the settings existed.
 * - The tile settings paint (fill, border, radius, height, padding, contain fit).
 *
 * Renders the real block in a child process through the QA harness.
 *
 * Run with:
 *   vendor/bin/phpunit --filter GalleryLinkedTileTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class GalleryLinkedTileTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * A four-item gallery with the lightbox on.
	 *
	 * @param array<int, array<string, mixed>> $links Per-index item fields to merge (index => fields).
	 * @param array<string, mixed>             $extra Extra block attributes.
	 * @return array<string, mixed> Block attributes.
	 */
	private function attrs( array $links = array(), array $extra = array() ): array {
		$items = array();
		foreach ( array( 'a', 'b', 'c', 'd' ) as $i => $key ) {
			$items[] = array_merge(
				array(
					'source' => array( 'desktop' => array( 'kind' => 'image', 'url' => "https://example.com/{$key}.png", 'width' => 800, 'height' => 600 ) ),
					'alt'    => 'Image ' . strtoupper( $key ),
					'_key'   => "k{$i}",
				),
				$links[ $i ] ?? array()
			);
		}
		return array_merge(
			array(
				'mediaItems'     => $items,
				'layout'         => array(),
				'columns'        => array(
					'desktop' => 4,
					'tablet'  => 2,
					'mobile'  => 1,
				),
				'enableLightbox' => true,
			),
			$extra
		);
	}

	public function test_new_settings_at_their_defaults_emit_nothing(): void {
		$base = $this->render_block( 'sgs/gallery', $this->attrs() );
		$set  = $this->render_block(
			'sgs/gallery',
			$this->attrs(
				array( 1 => array( 'linkUrl' => '', 'linkTarget' => '', 'linkLabel' => '' ) ),
				array(
					'tileColour'               => '',
					'tileColourGradient'       => '',
					'tileColourHover'          => '',
					'tileColourHoverGradient'  => '',
					'tileBorderWidth'          => array(),
					'tileBorderStyle'          => '',
					'tileBorderColour'         => '',
					'tileBorderColourGradient' => '',
					'tileBorderRadius'         => array(),
					'tileMinHeight'            => array(),
					'tilePadding'              => array(),
				)
			)
		);
		// The scope class is a hash of every attribute, so it differs once an attribute is passed; the rest must not.
		$norm = static fn( string $s ): string => (string) preg_replace( '/sgs-(gallery|container)-[0-9a-f]{8}/', 'sgs-$1-UID', $s );
		$this->assertSame( $norm( $base['html'] ), $norm( $set['html'] ), 'HTML identical at defaults' );
		$this->assertSame( $norm( $base['css'] ), $norm( $set['css'] ), 'CSS identical at defaults' );
		// Negative control: the comparison can fail.
		$linked = $this->render_block( 'sgs/gallery', $this->attrs( array( 1 => array( 'linkUrl' => '/x/' ) ) ) );
		$this->assertNotSame( $norm( $base['html'] ), $norm( $linked['html'] ) );
		$this->assertStringNotContainsString( 'sgs-gallery__item-link', $base['html'] );
		$this->assertStringNotContainsString( 'sgs-gallery--tile', $base['html'] );
	}

	public function test_a_linked_item_is_an_anchor_that_never_opens_the_lightbox(): void {
		$out = $this->render_block(
			'sgs/gallery',
			$this->attrs(
				array(
					0 => array( 'linkUrl' => '/brands/a/' ),
					1 => array(
						'linkUrl'    => 'https://example.com/b',
						'linkTarget' => '_blank',
						'linkLabel'  => 'Brand B range',
					),
				)
			)
		);
		$html = $out['html'];
		$this->assertStringContainsString( '<a class="sgs-gallery__item-link sgs-focus--inset" href="/brands/a/">', $html );
		$this->assertMatchesRegularExpression( '#<a class="sgs-gallery__item-link sgs-focus--inset" href="https://example.com/b" target="_blank" rel="noopener noreferrer" aria-label="Brand B range \(opens in a new tab\)">#', $html );
		$this->assertSame( 2, substr_count( $html, 'sgs-gallery__item--linked' ) );
		// Only the two unlinked items keep a lightbox button, numbered from 0 within the lightbox list.
		$this->assertSame( 2, substr_count( $html, 'class="sgs-gallery__item-btn sgs-focus--inset"' ) );
		$this->assertStringContainsString( '{&quot;currentIndex&quot;:0}', $html );
		$this->assertStringContainsString( '{&quot;currentIndex&quot;:1}', $html );
		$this->assertStringNotContainsString( '{&quot;currentIndex&quot;:2}', $html );
		// The lightbox list holds the two unlinked images only.
		$this->assertSame( 2, substr_count( $html, '&quot;fullUrl&quot;' ) );
		$this->assertStringNotContainsString( 'a.png&quot;', $html );
	}

	public function test_a_linked_item_with_no_label_or_alt_text_is_still_named(): void {
		$out  = $this->render_block(
			'sgs/gallery',
			$this->attrs(
				array(
					0 => array(
						'alt'        => '',
						'decorative' => true,
						'linkUrl'    => 'https://brand.example/range/',
					),
				)
			)
		);
		$html = $out['html'];
		// A hidden (decorative) image leaves the link no visible name, so the link names itself.
		$this->assertMatchesRegularExpression( '#<a class="sgs-gallery__item-link sgs-focus--inset" href="https://brand.example/range/" aria-label="brand.example">#', $html );
	}

	public function test_a_link_with_an_unsafe_scheme_is_refused(): void {
		$out = $this->render_block(
			'sgs/gallery',
			$this->attrs( array( 0 => array( 'linkUrl' => 'javascript:alert(1)' ), 1 => array( 'linkUrl' => 'data:text/html,x' ) ) )
		);
		$this->assertStringNotContainsString( 'javascript:', $out['html'] );
		$this->assertStringNotContainsString( 'data:text', $out['html'] );
		$this->assertStringNotContainsString( 'sgs-gallery__item-link', $out['html'] );
		$this->assertSame( 4, substr_count( $out['html'], 'class="sgs-gallery__item-btn sgs-focus--inset"' ) );
	}

	public function test_a_linked_item_is_an_anchor_without_the_lightbox_too(): void {
		$out = $this->render_block(
			'sgs/gallery',
			$this->attrs( array( 2 => array( 'linkUrl' => 'mailto:hello@example.com' ) ), array( 'enableLightbox' => false ) )
		);
		$this->assertStringContainsString( 'href="mailto:hello@example.com"', $out['html'] );
		$this->assertSame( 1, substr_count( $out['html'], 'sgs-gallery__item--linked' ) );
	}

	public function test_the_tile_settings_paint(): void {
		$out = $this->render_block(
			'sgs/gallery',
			$this->attrs(
				array(),
				array(
					'tileColour'       => '#FAFAF8',
					'tileColourHover'  => '#ffffff',
					'tileBorderWidth'  => array(
						'top'    => '1px',
						'right'  => '1px',
						'bottom' => '1px',
						'left'   => '1px',
					),
					'tileBorderColour' => '#1e2a3c',
					'tileBorderRadius' => array(
						'desktop' => array(
							'topLeft'     => '12px',
							'topRight'    => '12px',
							'bottomLeft'  => '12px',
							'bottomRight' => '12px',
						),
					),
					'tileMinHeight'    => array(
						'desktop' => '64px',
						'mobile'  => '56px',
					),
					'tilePadding'      => array(
						'desktop' => array(
							'top'    => '8px',
							'right'  => '12px',
							'bottom' => '8px',
							'left'   => '12px',
						),
					),
				)
			)
		);
		$css  = $out['css'];
		$item = '.wp-block-sgs-gallery .sgs-gallery__item';
		$this->assertStringContainsString( $item . '{background-color:#FAFAF8}', $css );
		$this->assertStringContainsString( $item . ':hover{background-color:#ffffff}', $css );
		$this->assertStringContainsString( 'border-width:1px 1px 1px 1px;border-color:#1e2a3c;border-top-left-radius:12px', $css );
		$this->assertStringContainsString( $item . '{min-height:64px;--sgs-gallery-tap-min:0px;padding-top:8px;padding-right:12px;padding-bottom:8px;padding-left:12px;}', $css );
		$this->assertStringContainsString( '@media(max-width:767.98px){', $css );
		$this->assertStringContainsString( 'min-height:56px;', $css );
		$this->assertStringContainsString( 'sgs-gallery--tile', $out['html'] );
		$this->assertStringNotContainsString( ' style="', $out['html'] );
	}

	public function test_padding_alone_does_not_switch_tile_mode_on(): void {
		$out = $this->render_block(
			'sgs/gallery',
			$this->attrs( array(), array( 'tilePadding' => array( 'desktop' => array( 'top' => '8px' ) ) ) )
		);
		$this->assertStringNotContainsString( 'sgs-gallery--tile', $out['html'] );
		$this->assertStringContainsString( 'padding-top:8px;', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-gallery-tap-min', $out['css'] );
	}

	public function test_the_tap_floor_flag_prints_only_beside_a_tile_height_in_its_tier(): void {
		$out = $this->render_block( 'sgs/gallery', $this->attrs( array(), array( 'tileMinHeight' => array( 'mobile' => '30px' ) ) ) );
		$this->assertSame( 1, substr_count( $out['css'], '--sgs-gallery-tap-min:0px' ) );
		$this->assertMatchesRegularExpression( '/max-width:767.98px\)\{[^{]*\{min-height:30px;--sgs-gallery-tap-min:0px;\}/', $out['css'] );
	}

	/**
	 * Tile heights per device and the class each gives.
	 *
	 * @return array<string,array{0:array<string,string>,1:string}>
	 */
	public static function tile_height_tiers(): array {
		return array(
			'desktop height holds at every width' => array( array( 'desktop' => '64px' ), 'sgs-gallery--tile' ),
			'desktop and mobile heights'          => array(
				array(
					'desktop' => '64px',
					'mobile'  => '56px',
				),
				'sgs-gallery--tile',
			),
			'tablet height starts at tablet'      => array( array( 'tablet' => '64px' ), 'sgs-gallery--tile-tablet' ),
			'mobile height stays on phones'       => array( array( 'mobile' => '147px' ), 'sgs-gallery--tile-mobile' ),
		);
	}

	/**
	 * One tile class, for the largest device with a height.
	 *
	 * @dataProvider tile_height_tiers
	 *
	 * @param array<string,string> $heights Tile height per device.
	 * @param string               $expected The one tile class the root carries.
	 */
	public function test_tile_mode_starts_at_the_largest_device_with_a_height( array $heights, string $expected ): void {
		$out = $this->render_block( 'sgs/gallery', $this->attrs( array(), array( 'tileMinHeight' => $heights ) ) );
		preg_match_all( '/(?<![\w-])sgs-gallery--tile(?:-tablet|-mobile)?(?![\w-])/', $out['html'], $found );
		$this->assertSame( array( $expected ), $found[0] );
	}

	public function test_the_tile_border_colour_has_a_hover_state(): void {
		$base  = array(
			'tileBorderWidth'  => array(
				'top'    => '1px',
				'right'  => '1px',
				'bottom' => '1px',
				'left'   => '1px',
			),
			'tileBorderColour' => '#1e2a3c',
		);
		$item  = '.wp-block-sgs-gallery .sgs-gallery__item';
		$plain = $this->render_block( 'sgs/gallery', $this->attrs( array(), $base ) );
		$this->assertStringNotContainsString( $item . ':hover{border-color', $plain['css'] );

		$hover = $this->render_block( 'sgs/gallery', $this->attrs( array(), $base + array( 'tileBorderColourHover' => '#c8102e' ) ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $item, '/' ) . ':hover[^{]*\{border-color:#c8102e/', $hover['css'] );
	}
}
