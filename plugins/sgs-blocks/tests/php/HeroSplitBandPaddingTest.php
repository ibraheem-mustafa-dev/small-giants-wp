<?php
/**
 * sgs/hero split with a content width: the band's side padding is max(the block's own side padding, the centring), per device,
 * and the wrapper prints no side padding over it.
 *
 * Run with: vendor/bin/phpunit --no-configuration --bootstrap tests/php/bootstrap.php tests/php/HeroSplitBandPaddingTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class HeroSplitBandPaddingTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * @param array<string,mixed> $extra Extra attributes.
	 * @return array{html:string,css:string}
	 */
	private function split_hero( array $extra ): array {
		return $this->render_block( 'sgs/hero', array_merge( array( 'variant' => 'split' ), $extra ), array(), array(), '<p>Hi</p>', true );
	}

	private const PADDING = array(
		'desktop' => array( 'top' => '80px', 'right' => '40px', 'bottom' => '96px', 'left' => '40px' ),
		'tablet'  => array( 'top' => '64px', 'right' => '32px', 'bottom' => '96px', 'left' => '32px' ),
		'mobile'  => array( 'top' => '44px', 'right' => '20px', 'bottom' => '64px', 'left' => '20px' ),
	);

	// MUST FAIL without the band floor: the band ignored the block's side padding, and the wrapper's later side padding replaced the band.
	public function test_band_takes_the_own_side_padding_as_its_floor_per_device(): void {
		$css = $this->split_hero( array( 'contentWidth' => array( 'desktop' => '1120px' ), 'padding' => self::PADDING ) )['css'];
		$this->assertMatchesRegularExpression( '/\.sgs-hero-[0-9a-f]+\{padding-left:max\(40px,calc\(\(100% - 1120px\) \/ 2\)\);padding-right:max\(40px,calc\(\(100% - 1120px\) \/ 2\)\)\}/', $css );
		$this->assertMatchesRegularExpression( '/@media ?\(max-width:1023.98px\)\{\.sgs-hero-[0-9a-f]+\{padding-left:max\(32px,/', $css );
		$this->assertMatchesRegularExpression( '/@media ?\(max-width:767.98px\)\{\.sgs-hero-[0-9a-f]+\{padding-left:max\(20px,/', $css );
		$this->assertDoesNotMatchRegularExpression( '/padding-(left|right):(40|32|20)px/', $css, 'no bare side padding is printed to replace the band' );
		$this->assertMatchesRegularExpression( '/padding-top:80px/', $css, 'the other sides still print' );
	}

	public function test_band_with_no_side_padding_floors_at_the_page_gutter(): void {
		$css = $this->split_hero( array( 'contentWidth' => array( 'desktop' => '1120px' ) ) )['css'];
		$this->assertStringContainsString( 'padding-left:max(var(--wp--style--root--padding-left,24px),calc((100% - 1120px) / 2))', $css );
		$this->assertSame( 1, substr_count( $css, 'padding-left:max(' ), 'negative control: one rule, no per-device repeats' );
	}

	public function test_no_content_width_leaves_side_padding_to_the_wrapper(): void {
		$css = $this->split_hero( array( 'padding' => self::PADDING ) )['css'];
		$this->assertStringNotContainsString( 'calc((100% - ', $css, 'negative control: no band, no centring' );
		$this->assertMatchesRegularExpression( '/padding-left:40px/', $css, 'negative control: the wrapper prints the side padding' );
	}
}
