<?php
/**
 * Runs run-trustpilot-settings-sanitiser-standalone.php in its own PHP process, so the
 * suite's gate covers it. The runner stubs get_option()/update_option() with a version
 * that applies the registered Settings API sanitiser, as WordPress does, which would
 * clash with the stubs other test files declare in the shared process.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * Class TrustpilotSettingsSanitiserTest
 */
final class TrustpilotSettingsSanitiserTest extends TestCase {

	public function test_sync_result_survives_the_settings_sanitiser(): void {
		if ( ! \function_exists( 'exec' ) || 'cli' !== PHP_SAPI ) {
			$this->markTestSkipped( 'Needs exec() and the PHP CLI to run the standalone runner in its own process.' );
		}
		$runner = __DIR__ . '/run-trustpilot-settings-sanitiser-standalone.php';
		$output = array();
		$code   = 1;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $runner ) . ' 2>&1', $output, $code );
		$text = implode( "\n", $output );
		$this->assertSame( 0, $code, $text );
		$this->assertStringContainsString( 'All checks passed.', $text );
		$this->assertStringNotContainsString( 'FAIL ', $text );
	}
}
