<?php
/**
 * The three shared kits paint their borders through sgs_border_element_decls(): the button kit
 * (includes/helpers-button-style.php), the carousel dots kit (includes/helpers-carousel-dots.php) and the media atoms
 * (includes/media/atoms/shape.php).
 *
 * `fixtures/border-kits-harness.php` renders a fixed set of cases through the three kits in a child process and prints, per
 * context and selector, the SET of declarations that reach the element (rule grouping and order may change, what a visitor sees
 * may not). `fixtures/border-kits-move.json` holds `before`, recorded from the code before the move, and `intended`, the cases
 * whose declarations changed on purpose or that did not exist (each with its reason). A case is expected to print what `before`
 * recorded unless `intended` names it.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter BorderKitsMoveTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class BorderKitsMoveTest extends TestCase {

	/**
	 * The harness output by case, from one child process.
	 *
	 * @return array<string,array<string,string[]>>
	 */
	private static function printed(): array {
		static $cache = null;
		if ( null !== $cache ) {
			return $cache;
		}
		$raw     = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/fixtures/border-kits-harness.php' ) . ' 2>&1' );
		$decoded = json_decode( $raw, true );
		self::assertIsArray( $decoded, 'the harness did not print JSON: ' . $raw );
		$cache = $decoded;
		return $cache;
	}

	/**
	 * The recorded fixture.
	 *
	 * @return array{before: array<string,mixed>, intended: array<string,array{reason:string,sets:array<string,string[]>}>}
	 */
	private static function fixture(): array {
		$decoded = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/border-kits-move.json' ), true );
		self::assertIsArray( $decoded );
		return $decoded;
	}

	/**
	 * Every case name.
	 *
	 * @return array<string,array{0:string}>
	 */
	public static function cases(): array {
		$fixture = self::fixture();
		$names   = array_unique( array_merge( array_keys( $fixture['before'] ), array_keys( $fixture['intended'] ) ) );
		return array_combine( $names, array_map( static fn ( string $name ): array => array( $name ), $names ) );
	}

	#[DataProvider( 'cases' )]
	public function test_a_kit_border_prints_what_it_printed_unless_the_change_is_named( string $case ): void {
		$fixture  = self::fixture();
		$expected = $fixture['intended'][ $case ]['sets'] ?? $fixture['before'][ $case ];
		$this->assertArrayHasKey( $case, self::printed(), 'the harness no longer renders this case' );
		$this->assertEquals( $expected, self::printed()[ $case ], 'case: ' . $case );
	}

	public function test_every_intended_change_has_a_reason(): void {
		foreach ( self::fixture()['intended'] as $case => $entry ) {
			$this->assertNotSame( '', trim( (string) ( $entry['reason'] ?? '' ) ), $case . ' needs a reason' );
		}
	}

	public function test_unset_kits_print_nothing(): void {
		foreach ( array( 'button unset', 'dots unset', 'media unset' ) as $case ) {
			$this->assertSame( array(), self::printed()[ $case ], $case );
		}
	}

	public function test_one_side_gradient_ring_covers_that_side_only(): void {
		$sets = self::printed()['button one-side gradient ring'];
		$this->assertContains( 'padding:3px 0 0 0', $sets['|| .u .btn::before'] );
		$this->assertContains( 'margin:-3px 0 0 0', $sets['|| .u .btn::before'] );
	}

	public function test_a_selector_list_gives_every_part_its_own_ring(): void {
		$sets = self::printed()['button selector list gradient'];
		$this->assertArrayHasKey( '|| .u .a::before', $sets );
		$this->assertArrayHasKey( '|| .u .b::before', $sets );
	}

	public function test_a_hover_only_ring_on_a_guarded_button_prints_on_the_guarded_selector(): void {
		$keys = implode( ' ', array_keys( self::printed()['button guarded hover ring'] ) );
		$this->assertStringContainsString( '.u .btn:not([disabled]):hover::before', $keys );
		$this->assertStringContainsString( '.u .btn:not([disabled]):focus-visible::before', $keys );
		$this->assertStringNotContainsString( ':has(:focus-visible)', $keys, 'a button holds its own focus' );
	}

	public function test_a_media_gradient_border_is_the_shared_ring_on_the_surface(): void {
		$sets = self::printed()['media gradient'];
		$this->assertArrayHasKey( '|| .u::before', $sets );
		$this->assertContains( 'background:linear-gradient(90deg,#f00,#00f)', $sets['|| .u::before'] );
		$this->assertContains( 'border-color:transparent', $sets['|| .u'] );
	}

	public function test_a_media_border_with_no_width_above_zero_prints_nothing(): void {
		$this->assertSame( array(), self::printed()['media zero width'] );
	}
}
