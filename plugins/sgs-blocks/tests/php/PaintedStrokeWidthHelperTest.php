<?php
/**
 * The shared line-width helper (includes/helpers-painted-stroke.php): one length in, the two scoped rules out, nothing for a value
 * that is not one length. sgs/cart's close cross and the nav menus' caret both print through it.
 *
 * Run: php vendor/bin/phpunit --filter PaintedStrokeWidthHelperTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class PaintedStrokeWidthHelperTest extends TestCase {

	/**
	 * The helper's output for one call, built in a child process with the real helper file loaded.
	 *
	 * @param string $selector Scoped svg selector.
	 * @param mixed  $raw      Stored width.
	 * @return array<int, string> The rules.
	 */
	private function rules( string $selector, $raw ): array {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsstroke' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' echo json_encode( array( "rules" => sgs_painted_stroke_width_rules( '
			. var_export( $selector, true ) . ', ' . var_export( $raw, true ) . ' ) ) );';
		file_put_contents( $script, $code );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"rules"' ) ), true );
		$this->assertIsArray( $decoded, 'the child process did not return JSON: ' . $out );
		return $decoded['rules'];
	}

	public function test_a_length_prints_the_width_then_its_shapes_inheriting_it_with_non_scaling_strokes(): void {
		$this->assertSame(
			array(
				'.x svg{stroke-width:1.5px;}',
				'.x svg *{stroke-width:inherit;vector-effect:non-scaling-stroke;}',
			),
			$this->rules( '.x svg', '1.5px' )
		);
	}

	public function test_unset_or_not_one_length_prints_nothing(): void {
		foreach ( array( '', 'thick', '2px; color:red', '2px 3px', '"><x' ) as $junk ) {
			$this->assertSame( array(), $this->rules( '.x svg', $junk ), 'a junk width [' . $junk . '] reached the CSS' );
		}
		$this->assertSame( array(), $this->rules( '', '2px' ), 'no selector, no rule' );
	}
}
