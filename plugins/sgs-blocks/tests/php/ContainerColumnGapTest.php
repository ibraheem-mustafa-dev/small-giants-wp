<?php
/**
 * A container's column count works out each column's width from the gap between columns. A two-value gap (`<row> <column>`, the
 * container's one Gap setting holding both axes) gives the column half, never the whole pair inside the calc().
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ContainerColumnGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ContainerColumnGapTest extends TestCase {

	/**
	 * Runs PHP in a child process with the QA stubs and the container helpers loaded, and returns its output.
	 *
	 * @param string $body PHP statements that echo the result.
	 */
	private function run_php( string $body ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgscg' );
		$code   = '<?php define( "ABSPATH", "/" ); '
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/helpers-css-safety.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/helpers-responsive.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/helpers-container.php', true ) . ';'
			. ' ' . $body;
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_a_two_value_gap_gives_the_column_gap_in_the_column_width(): void {
		$out = $this->run_php( 'echo sgs_intrinsic_columns_track( 3, "32px 20px" );' );
		$this->assertStringContainsString( '(2 * 20px)', $out, 'the column half (20px) is the space between columns' );
		$this->assertStringNotContainsString( '32px', $out, 'the row half is not in the column width' );
	}

	public function test_a_one_value_gap_is_used_whole(): void {
		$out = $this->run_php( 'echo sgs_intrinsic_columns_track( 4, "16px" );' );
		$this->assertStringContainsString( '(3 * 16px)', $out );
	}

	public function test_a_function_gap_with_spaces_inside_stays_whole(): void {
		$out = $this->run_php( 'echo sgs_intrinsic_columns_track( 3, "clamp(8px, 2vw, 20px)" ), "|", sgs_intrinsic_columns_track( 3, "32px clamp(8px, 2vw, 20px)" );' );
		list( $one, $two ) = explode( '|', $out );
		$this->assertStringContainsString( '(2 * clamp(8px, 2vw, 20px))', $one, 'one function value is one length' );
		$this->assertStringContainsString( '(2 * clamp(8px, 2vw, 20px))', $two, 'a function as the column half stays whole' );
		$this->assertStringNotContainsString( '32px', $two );
	}

	public function test_no_gap_is_zero(): void {
		$out = $this->run_php( 'echo sgs_intrinsic_columns_track( 3, "" );' );
		$this->assertStringContainsString( '(2 * 0px)', $out );
	}

	public function test_the_tier_gap_a_two_value_setting_resolves_to_feeds_the_column_width(): void {
		$out = $this->run_php( '$a = array( "gap" => array( "desktop" => "32px 20px", "mobile" => "24px 12px" ) ); echo sgs_intrinsic_columns_track( 2, sgs_container_tier_gap( $a, "desktop" ) ), "|", sgs_intrinsic_columns_track( 2, sgs_container_tier_gap( $a, "mobile" ) );' );
		list( $desktop, $mobile ) = explode( '|', $out );
		$this->assertStringContainsString( '(1 * 20px)', $desktop );
		$this->assertStringContainsString( '(1 * 12px)', $mobile );
	}
}
