<?php
/**
 * The saved-content rewrite behind `wp sgs counter-number-type-migrate`: sgs/counter's native font size and line height become the
 * number type group, a value already in the group wins, a second run changes nothing, and the Python source-file migration reads the
 * same table (tests/php/run-counter-number-type-fold-standalone.php). The rendered result is compared with the old render's CSS in
 * CounterNumberTypographyTest; the command's dry run, `--apply`, second run and rollback on a fixture post are in
 * tests/php/run-counter-number-type-command-standalone.php.
 *
 * Run: php vendor/bin/phpunit --filter CounterNumberTypeFoldTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CounterNumberTypeFoldTest extends TestCase {

	public function test_the_fold_runner_passes(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-counter-number-type-fold-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
	}

	public function test_the_command_dry_runs_applies_and_a_second_run_changes_nothing(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-counter-number-type-command-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
	}

	public function test_the_table_names_attributes_the_block_declares_and_the_unit_partners(): void {
		$map   = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/data/counter-number-type-map.json' ), true, 512, JSON_THROW_ON_ERROR );
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/counter/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		foreach ( array( 'size_to', 'size_unit_to', 'line_to', 'line_unit_to' ) as $key ) {
			$this->assertArrayHasKey( $map[ $key ], $block['attributes'], "{$map[$key]} must be declared by the block" );
		}
		$this->assertSame( $block['attributes'][ $map['size_unit_to'] ]['default'], $map['bare_unit'], 'a bare number takes the unit the block defaults to' );
	}
}
