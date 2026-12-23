<?php
/**
 * sgs/icon-list's spacing is the shared per-device gap setting (a length or a "row column" pair per device), and the saved-content
 * rewrite behind `wp sgs icon-list-gap-migrate` keeps the look.
 *
 * - the fold: tests/php/run-icon-list-gap-fold-standalone.php.
 * - the render: each saved legacy value, run through the fold, prints the same effective row and column gap at every device as
 *   the legacy code printed (`tests/fixtures/close-standard/icon-list-gap-golden.json` holds the CSS the legacy render printed).
 *
 * Run: php vendor/bin/phpunit --filter IconListGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class IconListGapTest extends TestCase {

	/**
	 * The CSS the icon list's render prints for these attributes.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 */
	private function css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs['items'] = array( array( 'text' => 'a' ), array( 'text' => 'b' ) );
		$file   = tempnam( sys_get_temp_dir(), 'sgsil' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/icon-list --attrs-file ' . escapeshellarg( $file )
				. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed: ' . $out );
		return (string) preg_replace( '/sgs-ilist-[0-9a-f]{8}/', 'sgs-ilist-X', (string) $decoded['css'] );
	}

	public function test_the_fold_runner_passes(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-icon-list-gap-fold-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
	}

	/**
	 * @return array<string, array{0: array<string, mixed>}>
	 */
	public static function cases(): array {
		$cases = json_decode( (string) file_get_contents( dirname( __DIR__ ) . '/fixtures/close-standard/icon-list-gap-golden.json' ), true, 512, JSON_THROW_ON_ERROR );
		$out   = array();
		foreach ( $cases as $case ) {
			$out[ $case['id'] ] = array( $case );
		}
		return $out;
	}

	/**
	 * @dataProvider cases
	 * @param array<string, mixed> $case One golden case: `newCss` is what the new render prints for `newAttrs`.
	 */
	public function test_the_new_gap_prints_the_expected_css( array $case ): void {
		$this->assertSame( $case['newCss'], $this->css( (array) $case['newAttrs'] ), $case['id'] );
	}

	/**
	 * Negative control: the legacy string and rowGap print nothing now (the new render does not read them).
	 */
	public function test_the_legacy_names_print_no_gap_any_more(): void {
		$this->assertStringNotContainsString( '--sgs-icon-list-gap', $this->css( array( 'gap' => '11px', 'rowGap' => array( 'desktop' => '30px' ) ) ) );
	}
}
