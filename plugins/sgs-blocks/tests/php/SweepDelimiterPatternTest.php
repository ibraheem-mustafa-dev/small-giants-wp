<?php
/**
 * Tests: the saved-content sweeps match a block delimiter with one pattern that holds on long saved settings, and a pattern
 * error stops the sweep instead of reading as "nothing to change" (scripts/lib/sweep-preg.php).
 *
 * A delimiter's attributes matched as `\{(?:(?!-->).)*?\}` run a lookahead per character; on eye-care-test's 27.5 KB account
 * delimiter that exhausted PCRE's JIT stack, preg_replace_callback returned null, and the sweep reported 0 posts to change.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter SweepDelimiterPatternTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class SweepDelimiterPatternTest extends TestCase {

	public function test_no_script_matches_a_delimiter_with_the_per_character_lookahead(): void {
		$root  = dirname( __DIR__, 2 ) . '/scripts';
		$found = array();
		$it    = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $root, FilesystemIterator::SKIP_DOTS ) );
		foreach ( $it as $file ) {
			if ( 'php' === $file->getExtension() && false !== strpos( (string) file_get_contents( $file->getPathname() ), '(?!-->).)*?' ) ) {
				$found[] = substr( $file->getPathname(), strlen( $root ) + 1 );
			}
		}
		$this->assertSame( array(), $found, 'MUST FAIL before the shared pattern: these files match a delimiter with a per-character lookahead' );
	}

	public function test_a_pattern_error_stops_the_sweep(): void {
		require_once dirname( __DIR__, 2 ) . '/scripts/lib/sweep-preg.php';
		$this->assertSame( 'a', sgs_sweep_preg_result( 'a', 'probe' ) );
		$this->expectException( RuntimeException::class );
		$this->expectExceptionMessageMatches( '/probe/' );
		sgs_sweep_preg_result( null, 'probe' );
	}

	public function test_the_shared_pattern_matches_a_30_kb_delimiter(): void {
		require_once dirname( __DIR__, 2 ) . '/scripts/lib/sweep-preg.php';
		$json = json_encode( array( 'a' => str_repeat( 'x', 30000 ) ) );
		$this->assertSame( 1, preg_match( '#<!--(\s+)wp:sgs/(account)(\s+)(' . SGS_SWEEP_ATTRS_PATTERN . ')(\s+)(/?)-->#s', "<!-- wp:sgs/account $json /-->", $m ) );
		$this->assertSame( $json, $m[4] );
		// A bare delimiter is not swallowed into the next one's attributes.
		$this->assertSame( 1, preg_match_all( '#<!--(\s+)wp:sgs/(cart)(\s+)(' . SGS_SWEEP_ATTRS_PATTERN . ')(\s+)(/?)-->#s', '<!-- wp:sgs/cart /--><!-- wp:sgs/cart {"a":1} /-->', $all ) );
		$this->assertSame( '{"a":1}', $all[4][0] );
		// MUST FAIL on a plain lazy `.*?`: a malformed delimiter (no space before `-->`) never swallows the next block's attributes.
		preg_match_all( '#<!--(\s+)wp:sgs/(cart)(\s+)(' . SGS_SWEEP_ATTRS_PATTERN . ')(\s+)(/?)-->#s', '<!-- wp:sgs/cart {"x":1}--><!-- wp:sgs/cart {"pillMinHeight":"40px"} /-->', $next );
		$this->assertSame( array( '{"pillMinHeight":"40px"}' ), $next[4] );
		// Thousands of nested objects and dashes in one delimiter match whole.
		$items = array_fill( 0, 20000, array( 'k' => 'a-b' ) );
		$deep  = json_encode( array( 'items' => $items ) );
		$this->assertSame( 1, preg_match( '#<!--(\s+)wp:sgs/(cart)(\s+)(' . SGS_SWEEP_ATTRS_PATTERN . ')(\s+)(/?)-->#s', "<!-- wp:sgs/cart $deep /-->", $d ) );
		$this->assertSame( $deep, $d[4] );
	}
}
