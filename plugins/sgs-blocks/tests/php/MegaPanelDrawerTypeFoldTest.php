<?php
/**
 * The saved-content rewrite behind `wp sgs mega-panel-drawer-type-migrate` (R258): sgs/mega-panel's retired drawer type settings
 * become the typography group names with a number and a unit, a second run changes nothing, and the Python source-file migration
 * reads the same table (tests/php/run-mega-panel-drawer-type-fold-standalone.php).
 *
 * Run: php vendor/bin/phpunit --filter MegaPanelDrawerTypeFoldTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class MegaPanelDrawerTypeFoldTest extends TestCase {

	public function test_the_fold_runner_passes(): void {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/run-mega-panel-drawer-type-fold-standalone.php' ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
	}

	public function test_the_table_names_every_retired_setting_and_a_new_attribute_for_each(): void {
		$map   = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/data/mega-panel-drawer-type-map.json' ), true, 512, JSON_THROW_ON_ERROR );
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/mega-panel/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		foreach ( $map['renames'] as $old => $spec ) {
			$this->assertArrayHasKey( $spec['to'], $block['attributes'], "$old moves to {$spec['to']}, which the block must declare" );
			if ( $spec['to'] !== $old ) {
				$this->assertArrayNotHasKey( $old, $block['attributes'], "$old is retired, so the block no longer declares it" );
			}
			if ( 'same' !== $spec['kind'] ) {
				$this->assertArrayHasKey( $spec['to'] . 'Unit', $block['attributes'], "{$spec['to']} takes a unit attribute" );
			}
		}
	}
}
