<?php
/**
 * Tests: sgs_border_element_decls() prints byte-identical output for every shape a site stores today.
 *
 * A matrix of the shapes in use before the box/tier shape for style and colour (a uniform string for style, colour,
 * hover colour, gradient and hover gradient; a width box or tier object of boxes), run through the assembler, is compared with a
 * golden recorded from the assembler at commit cd7007b92 (before the shape change). A value saved on any site today
 * must print the same CSS: this test is that safety property.
 *
 * Gradient cases appear only with widths whose ring does not change (none, or the same width on all four sides at every
 * tier): the gradient ring now follows each side's own width, which is the one intended difference and has its own tests in
 * BorderAssemblerShapeTest.
 *
 * The second intended difference: a side that a tablet or mobile width box leaves out takes the wider device's width (it
 * printed `0`), so the `tier-sides` and `tier-mobile-un` cases were recorded again (the two shapes with a partial narrower box;
 * only their `border-width` declaration moved, tests in BorderAssemblerShapeTest).
 *
 * Record the golden (only against an assembler known to be right):
 *   SGS_RECORD_BORDER_GOLDEN=1 vendor/bin/phpunit --filter BorderAssemblerGoldenTest
 * Assert:
 *   vendor/bin/phpunit --filter BorderAssemblerGoldenTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * Golden comparison of the border assembler for today's shapes.
 */
final class BorderAssemblerGoldenTest extends TestCase {

	private const SEL = '.sgs-x-1';

	private const GOLDEN = __DIR__ . '/fixtures/border-assembler-golden.json';

	private const GRADIENT = 'linear-gradient(90deg,#f00,#00f)';

	private const HOVER_GRADIENT = 'linear-gradient(0deg,#0f0,#00f)';

	/**
	 * Load the helper under test.
	 */
	protected function setUp(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-border-style.php';
	}

	/**
	 * A width box with the same length on every side.
	 *
	 * @param string $len A CSS length.
	 * @return array<string,string>
	 */
	private static function uniform_box( string $len ): array {
		return array(
			'top'    => $len,
			'right'  => $len,
			'bottom' => $len,
			'left'   => $len,
		);
	}

	/**
	 * The widths of the matrix; the second element is true when a gradient ring leaves them unchanged.
	 *
	 * @return array<string,array{0:mixed,1:bool}>
	 */
	private static function widths(): array {
		return array(
			'none'           => array( null, true ),
			'uniform'        => array( self::uniform_box( '2px' ), true ),
			'unequal'        => array(
				array(
					'top'    => '1px',
					'right'  => '4px',
					'bottom' => '1px',
					'left'   => '1px',
				),
				false,
			),
			'top-only'       => array( array( 'top' => '1px' ), false ),
			'bottom-only'    => array( array( 'bottom' => '5px' ), false ),
			'tier-two'       => array(
				array(
					'desktop' => self::uniform_box( '2px' ),
					'tablet'  => self::uniform_box( '3px' ),
				),
				false,
			),
			'tier-equal'     => array(
				array(
					'desktop' => self::uniform_box( '2px' ),
					'tablet'  => self::uniform_box( '2px' ),
					'mobile'  => self::uniform_box( '2px' ),
				),
				true,
			),
			'tier-sides'     => array(
				array(
					'desktop' => array( 'top' => '2px' ),
					'mobile'  => array( 'left' => '3px' ),
				),
				false,
			),
			'tier-mobile-un' => array(
				array(
					'desktop' => self::uniform_box( '2px' ),
					'mobile'  => array(
						'top'    => '1px',
						'bottom' => '1px',
					),
				),
				false,
			),
		);
	}

	/**
	 * Every case of the matrix: name => array( attributes, options ).
	 *
	 * @return array<string,array{0:array,1:array}>
	 */
	private static function cases(): array {
		$colour_map = array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		);
		$option_sets = array(
			'plain'  => array( 'colour' => $colour_map ),
			'rich'   => array(
				'colour'         => $colour_map,
				'colour_default' => 'currentColor',
				'ring_width'     => '2px',
				'facts'          => true,
				'hover_colour'   => true,
			),
		);
		$cases       = array();
		foreach ( self::widths() as $w_name => $w ) {
			foreach ( array( '', 'solid', 'dashed', 'none', 'bogus' ) as $style ) {
				foreach ( array( '', 'primary', '#ff0000' ) as $flat ) {
					foreach ( array( '', 'secondary' ) as $hover ) {
						foreach ( array( array( '', '' ), array( self::GRADIENT, '' ), array( '', self::HOVER_GRADIENT ), array( self::GRADIENT, self::HOVER_GRADIENT ) ) as $g ) {
							if ( ( '' !== $g[0] || '' !== $g[1] ) && ! $w[1] ) {
								continue;
							}
							$attrs = array();
							if ( null !== $w[0] ) {
								$attrs['borderWidth'] = $w[0];
							}
							if ( '' !== $style ) {
								$attrs['borderStyle'] = $style;
							}
							if ( '' !== $flat ) {
								$attrs['borderColour'] = $flat;
							}
							if ( '' !== $hover ) {
								$attrs['borderColourHover'] = $hover;
							}
							if ( '' !== $g[0] ) {
								$attrs['borderColourGradient'] = $g[0];
							}
							if ( '' !== $g[1] ) {
								$attrs['borderColourHoverGradient'] = $g[1];
							}
							foreach ( $option_sets as $o_name => $options ) {
								$cases[ implode( '|', array( $w_name, $style, $flat, $hover, '' !== $g[0] ? 'g' : '-', '' !== $g[1] ? 'hg' : '-', $o_name ) ) ] = array( $attrs, $options + array( 'radius' => false ) );
							}
						}
					}
				}
			}
		}
		return $cases;
	}

	/**
	 * Run one case through the assembler.
	 *
	 * @param array $attrs   Block attributes.
	 * @param array $options Assembler options.
	 * @return array The assembler result.
	 */
	private static function assemble( array $attrs, array $options ): array {
		return sgs_border_element_decls( $attrs, '', self::SEL, $options );
	}

	/**
	 * Every case prints what the recorded golden holds.
	 */
	public function test_every_stored_shape_prints_byte_identical_css(): void {
		$actual = array();
		foreach ( self::cases() as $name => $case ) {
			$actual[ $name ] = self::assemble( $case[0], $case[1] );
		}
		if ( getenv( 'SGS_RECORD_BORDER_GOLDEN' ) ) {
			file_put_contents( self::GOLDEN, json_encode( $actual, JSON_UNESCAPED_SLASHES ) . "\n" );
			$this->markTestSkipped( 'Recorded ' . count( $actual ) . ' cases.' );
		}
		$golden = json_decode( (string) file_get_contents( self::GOLDEN ), true );
		$this->assertIsArray( $golden, 'The golden is missing: record it.' );
		$this->assertSame( array_keys( $golden ), array_keys( $actual ), 'The matrix changed: record the golden again.' );
		$bad = array();
		foreach ( $actual as $name => $out ) {
			if ( $golden[ $name ] !== $out ) {
				$bad[] = $name;
			}
		}
		$this->assertSame( array(), array_slice( $bad, 0, 10 ), count( $bad ) . ' of ' . count( $actual ) . ' cases print different CSS (first ten shown).' );
	}
}
