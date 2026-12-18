<?php
/**
 * Tests: the first-paint font collector, `Sgs_First_Paint_Fonts` (the font presets a page's first screen names, read
 * by the theme's font preload through `sgs_first_paint_font_slugs`).
 *
 * Run with:
 *   vendor/bin/phpunit --filter FirstPaintFontsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;
use SGS\Blocks\Sgs_First_Paint_Fonts;

final class FirstPaintFontsTest extends TestCase {

	protected function setUp(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		require_once __DIR__ . '/stubs/shared-wp-stubs.php';
		require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-first-paint-fonts.php';
		Sgs_First_Paint_Fonts::reset();
	}

	public function test_reads_a_preset_class_and_a_scoped_css_reference(): void {
		$html = '<p class="wp-block-sgs-text has-caveat-font-family">Hi</p>'
			. '<style>.sgs-c-1 .x{font-family:var(--wp--preset--font-family--young-serif)}</style>';
		$this->assertSame( array( 'caveat', 'young-serif' ), Sgs_First_Paint_Fonts::slugs_in( $html ) );
	}

	public function test_a_slug_named_twice_is_listed_once(): void {
		$html = '<span class="has-karla-font-family"></span><style>a{font-family:var(--wp--preset--font-family--karla)}</style>';
		$this->assertSame( array( 'karla' ), Sgs_First_Paint_Fonts::slugs_in( $html ) );
	}

	public function test_html_naming_no_font_gives_nothing(): void {
		$this->assertSame( array(), Sgs_First_Paint_Fonts::slugs_in( '<div class="sgs-container"><p>Text</p></div>' ) );
	}

	public function test_reads_both_global_styles_value_shapes(): void {
		$this->assertSame( 'caveat', Sgs_First_Paint_Fonts::slug_of( 'var:preset|font-family|caveat' ) );
		$this->assertSame( 'caveat', Sgs_First_Paint_Fonts::slug_of( 'var(--wp--preset--font-family--caveat)' ) );
		$this->assertSame( '', Sgs_First_Paint_Fonts::slug_of( 'Georgia, serif' ) );
	}

	public function test_merge_keeps_the_theme_slugs_first(): void {
		$this->assertSame( array( 'young-serif', 'karla' ), Sgs_First_Paint_Fonts::merge( array( 'young-serif', 'karla' ) ) );
	}

	public function test_without_the_motion_renderer_nothing_is_recorded_and_the_html_is_unchanged(): void {
		$html = '<p class="has-caveat-font-family">Hi</p>';
		$this->assertSame( $html, Sgs_First_Paint_Fonts::note( $html, array( 'blockName' => 'sgs/text' ) ) );
		$this->assertSame( array(), Sgs_First_Paint_Fonts::slugs() );
	}
}
