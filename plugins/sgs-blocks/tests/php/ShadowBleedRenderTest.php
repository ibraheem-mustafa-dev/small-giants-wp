<?php
/**
 * The band filter does its sizing only for a block that a band rule reaches, and finds that rule wherever it is: a
 * stylesheet of the type, a root effect stylesheet, the block's own `<style>` or a collected rule for its scope class.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;
use function SGS\Blocks\sgs_shadow_bleed_render;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class ShadowBleedRenderTest extends TestCase {

	private const TEXT = '<div class="wp-block-sgs-text sgs-text-1234abcd"><p>Words</p></div>';

	protected function setUp(): void {
		require_once __DIR__ . '/support/shadow-bleed-render.php';
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-shadow-bleed.php';
		$GLOBALS['sgs_collected_css'] = array();
	}

	private function collect( string $css ): void {
		$GLOBALS['sgs_collected_css'][ md5( $css ) ] = $css;
	}

	private function render( string $html, string $name = 'sgs/text' ): string {
		return sgs_shadow_bleed_render( $html, array( 'blockName' => $name ) );
	}

	public function test_another_blocks_collected_band_rule_leaves_this_block_unsized_and_unread(): void {
		$this->collect( '.sgs-mega-menu-9999aaaa{--sgs-bleed-band:1}' ); // A header's row, rendered before the page.

		$this->assertSame( self::TEXT, $this->render( self::TEXT ) );
		$this->assertSame( 0, $GLOBALS['sgs_test_settings_reads'], 'a block with no band rule read the global settings' );
	}

	public function test_a_collected_rule_for_the_blocks_own_scope_class_sizes_it(): void {
		$this->assertSame( self::TEXT, $this->render( self::TEXT ) );
		$this->collect( '.sgs-text-1234abcd{--sgs-bleed-band:1}' ); // Collected after an earlier block asked.

		$this->assertStringContainsString( '--sgs-shadow-bleed-top', $this->render( self::TEXT ) );
	}

	public function test_a_shadow_collected_for_the_scope_class_counts_beside_the_band_rule(): void {
		$this->collect( '.sgs-text-1234abcd{box-shadow:0 0 30px #000}' );
		$this->collect( '.sgs-text-1234abcd .row{--sgs-bleed-band:1}' );

		$this->assertStringContainsString( '--sgs-shadow-bleed-top:32px', $this->render( self::TEXT ) );
	}

	public function test_a_collector_emptied_between_pages_forgets_its_rules(): void {
		$this->collect( '.sgs-text-1234abcd{--sgs-bleed-band:1}' );
		$this->assertStringContainsString( '--sgs-shadow-bleed-top', $this->render( self::TEXT ) );
		$GLOBALS['sgs_collected_css'] = array();

		$this->assertSame( self::TEXT, $this->render( self::TEXT ) );
	}

	public function test_a_band_rule_in_the_type_stylesheet_sizes_it(): void {
		$this->assertStringContainsString( '--sgs-shadow-bleed-top', $this->render( '<div class="wp-block-sgs-row"></div>', 'sgs/row' ) );
	}

	public function test_a_band_rule_in_the_blocks_own_style_sizes_it(): void {
		$html = '<div class="wp-block-sgs-text sgs-text-1234abcd"></div><style>.sgs-text-1234abcd{--sgs-bleed-band: 1}</style>';

		$this->assertStringContainsString( '--sgs-shadow-bleed-top', $this->render( $html ) );
	}

	public function test_a_band_rule_in_a_root_effect_stylesheet_sizes_it(): void {
		$html = '<div class="wp-block-sgs-text" data-sgs-fx="slide"></div>';

		$this->assertStringContainsString( '--sgs-shadow-bleed-top', $this->render( $html ) );
	}
}
