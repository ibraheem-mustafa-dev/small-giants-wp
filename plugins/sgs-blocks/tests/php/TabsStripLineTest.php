<?php
/**
 * Tests: sgs/tabs prints the thickness of the line under its tab strip only when one is saved.
 *
 * Renders the REAL src/blocks/tabs/render.php in the QA harness (a child process).
 *
 * Run with:
 *   vendor/bin/phpunit --filter TabsStripLineTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class TabsStripLineTest extends TestCase {

	/** The CSS the block prints for these attributes, over its declared defaults and one tab. */
	private function css( array $attrs ): string {
		$root     = dirname( __DIR__, 2 );
		$declared = json_decode( (string) file_get_contents( $root . '/src/blocks/tabs/block.json' ), true )['attributes'];
		$attrs   += array_filter( array_map( static fn( array $a ) => $a['default'] ?? null, $declared ), static fn( $v ) => null !== $v );
		$attrs_f  = tempnam( sys_get_temp_dir(), 'sgstab' );
		$inner_f  = tempnam( sys_get_temp_dir(), 'sgstab' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $inner_f, json_encode( array( array( 'name' => 'sgs/tab', 'attributes' => array( 'label' => 'Details' ), 'html' => '<p>Words</p>' ) ), JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' )
				. ' --slug sgs/tabs --attrs-file ' . escapeshellarg( $attrs_f ) . ' --inner-blocks-file ' . escapeshellarg( $inner_f )
			);
		} finally {
			@unlink( $attrs_f );
			@unlink( $inner_f );
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . $out );
		$this->assertStringContainsString( 'sgs-tabs__nav', (string) $decoded['html'], 'the strip is printed' );
		return (string) $decoded['css'] . (string) $decoded['html'];
	}

	private const RULE = '/\.sgs-tabs__nav\{border-(bottom|right)-width:([^;}]*);\}/';

	public function test_unset_prints_no_rule(): void {
		$this->assertDoesNotMatchRegularExpression( self::RULE, $this->css( array() ) );
	}

	public function test_a_saved_thickness_paints_the_line_under_the_strip(): void {
		$this->assertSame( 1, preg_match( self::RULE, $this->css( array( 'tabStripLineThickness' => '1px' ) ), $m ) );
		$this->assertSame( array( 'bottom', '1px' ), array( $m[1], $m[2] ) );
	}

	public function test_vertical_tabs_take_it_on_the_strips_side(): void {
		$this->assertSame( 1, preg_match( self::RULE, $this->css( array( 'tabStripLineThickness' => '0', 'orientation' => 'vertical' ) ), $m ) );
		$this->assertSame( 'right', $m[1] );
		$this->assertStringStartsWith( '0', $m[2] );
	}
}
