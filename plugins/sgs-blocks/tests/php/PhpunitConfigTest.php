<?php
/**
 * Tests: phpunit.xml.dist costs no time it need not.
 *
 * PHPUnit walks every folder a <source> <exclude> names before the first test that runs in a separate process, so an
 * exclude of a folder outside every <include> (node_modules, vendor) adds a minute to each such run and counts nothing.
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

/**
 * Class PhpunitConfigTest
 */
class PhpunitConfigTest extends TestCase {

	/**
	 * Every excluded source folder lies inside an included one.
	 */
	public function test_every_source_exclude_lies_inside_an_include(): void {
		$config = simplexml_load_file( SGS_BLOCKS_PLUGIN_DIR . '/phpunit.xml.dist' );
		$this->assertNotFalse( $config );

		$included = array();
		foreach ( $config->source->include->directory as $directory ) {
			$included[] = rtrim( (string) $directory, '/' ) . '/';
		}
		$this->assertNotEmpty( $included );

		$outside = array();
		foreach ( $config->xpath( '/phpunit/source/exclude/*' ) as $excluded ) {
			$path = rtrim( (string) $excluded, '/' ) . '/';
			if ( ! array_filter( $included, static fn ( string $root ): bool => str_starts_with( $path, $root ) ) ) {
				$outside[] = (string) $excluded;
			}
		}

		$this->assertSame( array(), $outside, 'These <exclude> entries lie outside every <include>: they exclude nothing and are walked anyway.' );
	}
}
