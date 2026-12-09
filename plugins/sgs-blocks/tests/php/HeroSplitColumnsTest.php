<?php
/**
 * sgs/hero split `gridTemplateColumns`: a track list written with functions (minmax(), repeat()) prints as written at every
 * device, commas included.
 *
 * Run with: vendor/bin/phpunit --no-configuration --bootstrap tests/php/bootstrap.php tests/php/HeroSplitColumnsTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class HeroSplitColumnsTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * @param array<string,mixed> $columns The gridTemplateColumns tier object.
	 * @return string The block's printed CSS.
	 */
	private function split_css( array $columns ): string {
		$out = $this->render_block( 'sgs/hero', array( 'variant' => 'split', 'gridTemplateColumns' => $columns ), array(), array(), '<p>Hi</p>', true );
		return $out['css'];
	}

	// MUST FAIL without the comma in the hero's track allowlist: the desktop list fell back to 1fr 1fr and the narrower ones were dropped.
	public function test_function_track_lists_print_as_written_at_every_device(): void {
		$css = $this->split_css(
			array(
				'desktop' => 'minmax(0, 1fr) minmax(0, 1.1fr)',
				'tablet'  => 'minmax(0, 1fr)',
				'mobile'  => 'repeat(1, minmax(0, 1fr))',
			)
		);
		$this->assertStringContainsString( 'grid-template-columns:minmax(0, 1fr) minmax(0, 1.1fr)}', $css );
		$this->assertMatchesRegularExpression( '/@media ?\(max-width:1023.98px\)\{\.sgs-hero-[0-9a-f]+\{grid-template-columns:minmax\(0, 1fr\)\}\}/', $css );
		$this->assertMatchesRegularExpression( '/@media ?\(max-width:767.98px\)\{\.sgs-hero-[0-9a-f]+\{grid-template-columns:repeat\(1, minmax\(0, 1fr\)\)\}\}/', $css );
		$this->assertStringNotContainsString( 'grid-template-columns:1fr 1fr', $css );
	}

	public function test_a_value_with_markup_characters_is_still_refused(): void {
		$css = $this->split_css( array( 'desktop' => '1fr}body{display:none' ) );
		$this->assertStringContainsString( 'grid-template-columns:1fr 1fr}', $css, 'negative control: a value that closes the rule falls back' );
		$this->assertStringNotContainsString( 'display:none', $css );
	}

	public function test_a_preset_prints_unchanged(): void {
		$this->assertStringContainsString( 'grid-template-columns:2fr 1fr}', $this->split_css( array( 'desktop' => '2fr 1fr' ) ), 'negative control: a preset ratio is unchanged' );
	}
}
