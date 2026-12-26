<?php
/**
 * Buy box layout settings that are off until set: the gallery column's tablet share, the gap above the pickers, the Pick a set
 * margin, the hint gap, the caption's place, the phone bar's timing and words, the flavour option type and the dotted pill padding.
 *
 * Run with: vendor/bin/phpunit --filter BuyboxPickSettingsDefaultsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxPickSettingsDefaultsTest extends TestCase {

	private static function html( array $attrs = array() ): string {
		$term   = static fn( string $slug, string $label ): array => array( 'id' => 0, 'slug' => $slug, 'label' => $label, 'colour' => '', 'image' => 0, 'badge' => '', 'description' => '' );
		$groups = array(
			array( 'key' => 'pa_size', 'label' => 'Size', 'role' => 'priced', 'flags' => array(), 'terms' => array( $term( 'small', 'Pack of 8' ), $term( 'large', 'Pack of 20' ) ) ),
			array(
				'key' => 'flavour', 'label' => 'Flavour', 'role' => 'answer',
				'flags' => array( 'multi' => true, 'least' => 1, 'most' => 3, 'overflow' => 'replace', 'startWith' => 'vanilla', 'share' => 'equal' ),
				'terms' => array( $term( 'vanilla', 'Vanilla' ), $term( 'mango', 'Mango' ) ),
			),
		);
		putenv( 'SGS_QA_GROUPS=' . json_encode( $groups ) );
		try {
			$html = BuyboxSnapshotTest::render_fixture( 'standard', array_merge( array( 'buyboxLayout' => 'configurator' ), $attrs ), null, array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ), true );
		} finally {
			putenv( 'SGS_QA_GROUPS' );
		}
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', $html );
	}

	public function test_the_empty_values_render_what_an_unset_block_renders(): void {
		$plain = self::html();
		$this->assertSame(
			$plain,
			self::html(
				array(
					'galleryColumnRatioTier' => array(),
					'configBeforeGap'        => '',
					'pickMargin'             => array(),
					'pickHintGap'            => '',
					'pickCaptionPosition'    => '',
					'stickyBarWhen'          => '',
					'stickyBarSummaryText'   => '',
					'thumbStripSidePad'      => '',
					'pickOptionFontSize'     => array(),
					'pickPricedDotPadding'   => array(),
				)
			)
		);
		foreach ( array( 'data-summary-bar', 'column-gap:', 'sgs-buybox__extras--before{gap', '.sgs-buybox-pick{margin', ':has(.sgs-option-picker__swatch)', 'padding-inline:calc(var(--sgs-buybox-thumb-gutter)' ) as $needle ) {
			$this->assertStringNotContainsString( $needle, $plain );
		}
		$this->assertStringContainsString( '<figcaption class="sgs-buybox-pick__caption', $plain, 'the summary stays under the picture' );
	}

	public function test_each_set_value_prints_on_its_own_part(): void {
		$out = self::html(
			array(
				'galleryColumnRatioTier' => array( 'tablet' => 1 ),
				'stackBelow'             => 'mobile',
				'configBeforeGap'        => '0px',
				'pickMargin'             => array( 'top' => '0px' ),
				'pickHintGap'            => '10px',
				'stickyBarSummaryText'   => '{pack} Zookies',
				'thumbStripSidePad'      => '2px',
				'pickOptionFontSize'     => array( 'desktop' => 15 ),
				'pickPricedDotPadding'   => array( 'desktop' => array( 'left' => '10px' ) ),
			)
		);
		$this->assertStringContainsString( 'grid-template-columns:minmax(0,1fr) minmax(0,1fr);}}', $out );
		$this->assertStringContainsString( '.sgs-buybox__extras.sgs-buybox__extras--before{gap:0px;}', $out );
		$this->assertStringContainsString( '.sgs-buybox-pick{margin-top:0px;}', $out );
		$this->assertStringContainsString( 'column-gap:10px;}', $out );
		$this->assertStringContainsString( 'data-summary-bar="{pack} Zookies"', $out );
		$this->assertStringContainsString( 'padding-inline:calc(var(--sgs-buybox-thumb-gutter) + 2px);', $out );
		$this->assertStringContainsString( '.sgs-buybox__pick-option{font-size:15px;}', $out );
		$this->assertStringContainsString( '.sgs-option-picker__pill:has(.sgs-option-picker__swatch){padding-left:10px;}', $out );
		$this->assertStringNotContainsString( 'style="', $out );
	}

	public function test_the_caption_stands_in_the_box_when_asked(): void {
		$out = self::html( array( 'pickCaptionPosition' => 'box', 'pickHidePreview' => true, 'pickHidePerUnit' => true ) );
		$this->assertStringContainsString( '<p class="sgs-buybox-pick__caption sgs-buybox__pick-summary" data-sgs-caption></p>', $out );
		$this->assertStringNotContainsString( '<figcaption', $out );
		$this->assertSame( 1, substr_count( $out, 'data-sgs-caption' ) );
		$this->assertStringNotContainsString( 'sgs-buybox-pick__side"', $out, 'the emptied side column is not printed' );
	}

	public function test_the_bar_timing_flag_is_sent_only_when_asked(): void {
		require_once dirname( __DIR__, 2 ) . '/src/blocks/buybox/extras.php';
		if ( ! function_exists( 'sgs_resolve_on_tiers' ) ) {
			$this->markTestSkipped( 'helper not loaded' );
		}
		$this->assertArrayNotHasKey( 'w', sgs_buybox_sticky_bar_data( array() ) );
		$this->assertSame( 1, sgs_buybox_sticky_bar_data( array( 'stickyBarWhen' => 'off-screen' ) )['w'] );
	}
}
