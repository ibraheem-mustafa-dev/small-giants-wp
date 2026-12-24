<?php
/**
 * The early-taps script is printed first in the head (includes/early-taps.php, src/shared/early-taps.js).
 *
 * @package SGS\Blocks
 */

use PHPUnit\Framework\TestCase;

/**
 * Where the plugin loads and hooks the inline script.
 */
final class EarlyTapsTest extends TestCase {

	/**
	 * The plugin loads the printer, which hooks the head before anything else there, and the build has an entry for the
	 * file it prints.
	 */
	public function test_the_script_is_printed_first_in_the_head(): void {
		$root = dirname( __DIR__, 2 );

		self::assertStringContainsString( "includes/early-taps.php';", (string) file_get_contents( $root . '/sgs-blocks.php' ) );
		$printer = (string) file_get_contents( $root . '/includes/early-taps.php' );
		self::assertStringContainsString( "add_action( 'wp_head', 'sgs_early_taps_print', 1 );", $printer );
		self::assertStringContainsString( '/build/shared/early-taps.js', $printer );
		self::assertSame( 2, substr_count( (string) file_get_contents( $root . '/webpack.config.js' ), "'shared/early-taps': path.resolve(" ) );
	}
}
