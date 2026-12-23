<?php
/**
 * The nav bar's and the nav drawer's submenu caret has a stroke width setting (px), like sgs/accordion's
 * iconStrokeWidth. The draft's caret line is 1.24px, the clone's 0.92px (the caret scales with its size).
 * Both blocks print their caret CSS through sgs_nav_menu_caret_css, which the child runner calls directly.
 *
 * Run: php vendor/bin/phpunit --filter NavCaretStrokeWidthTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavCaretStrokeWidthTest extends TestCase {

	public function test_caret_stroke_width_prints_on_the_caret_glyph_and_nothing_when_unset(): void {
		$out   = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-nav-caret-stroke-width-standalone.php' ) . ' 2>&1' );
		$lines = array_values( array_filter( explode( "\n", $out ) ) );
		$this->assertGreaterThanOrEqual( 20, count( $lines ), 'runner printed: ' . $out );
		$fails = array_values( array_filter( $lines, static fn( string $l ): bool => str_starts_with( $l, 'FAIL' ) ) );
		$this->assertSame( array(), array_map( static fn( string $l ): string => substr( $l, 0, 300 ), $fails ), 'failing checks' );
	}
}
