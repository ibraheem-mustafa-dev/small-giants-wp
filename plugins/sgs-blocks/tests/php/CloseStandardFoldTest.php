<?php
/**
 * The saved-content rename behind `wp sgs close-standard-migrate`: runs tests/php/run-close-standard-fold-standalone.php, which
 * asserts every rename, the per-device tap-area collapse, the refusals, the both-names case, the negative controls and that a
 * second run changes nothing.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CloseStandardFoldTest extends TestCase {

	public function test_the_standalone_fold_runner_passes(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-close-standard-fold-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
		$this->assertStringContainsString( 'all passed', implode( "\n", $output ) );
	}
}
