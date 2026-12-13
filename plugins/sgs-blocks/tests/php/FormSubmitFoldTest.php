<?php
/**
 * The saved-content conversion behind `wp sgs form-submit-migrate`: runs tests/php/run-form-submit-fold-standalone.php, which
 * asserts that a form's `isSubmit` button becomes the form's own Submit settings and is removed, the settings with no home on the
 * form are reported, the negative controls (a submit button outside a form, a button that does not submit, a second submit button,
 * a button holding blocks) change nothing, and that a second run changes nothing.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FormSubmitFoldTest extends TestCase {

	public function test_the_standalone_fold_runner_passes(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-form-submit-fold-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
		$this->assertStringContainsString( 'all passed', implode( "\n", $output ) );
	}
}
