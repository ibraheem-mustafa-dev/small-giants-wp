<?php
/**
 * Tests: sgs_border_element_decls() assembles one element's whole border.
 *
 * Width and style through sgs_border_box_decls(), flat colour as a declaration,
 * a gradient through the masked ring rule (taking the hover paint with it), a
 * hover-only gradient ring, the explicit `none` override, corner radius at three
 * tiers, and prefixed attribute names.
 *
 * The corner-radius cases call wp_style_engine_get_styles(), which several test
 * files stub differently, so they run in a plain child process
 * (run-border-element-radius.php) with a stub in WordPress's own return shape.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BorderElementDeclsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The shared border assembler.
 */
final class BorderElementDeclsTest extends TestCase {

	private const SEL = '.sgs-x-1';

	private const COLOUR = array(
		'base'           => 'borderColour',
		'hover'          => 'borderColourHover',
		'gradient'       => 'borderColourGradient',
		'hover_gradient' => 'borderColourHoverGradient',
	);

	/**
	 * Load the helper under test.
	 */
	protected function setUp(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-border-style.php';
	}

	/**
	 * Call the helper on the test selector with the standard colour map.
	 *
	 * @param array  $attrs   Block attributes.
	 * @param array  $options Helper options; the colour map is added.
	 * @param string $prefix  Attribute prefix.
	 * @return array The helper's result.
	 */
	private function decls( array $attrs, array $options = array(), string $prefix = '' ): array {
		return sgs_border_element_decls( $attrs, $prefix, self::SEL, $options + array( 'colour' => self::COLOUR ) );
	}

	/**
	 * No attributes prints nothing.
	 */
	public function test_no_attributes_prints_nothing(): void {
		$this->assertSame(
			array(
				'base'   => array(),
				'tablet' => array(),
				'mobile' => array(),
				'hover'  => array(),
				'rules'  => array(),
			),
			$this->decls( array() )
		);
	}

	/**
	 * Equal sides default solid and slug colour.
	 */
	public function test_equal_sides_default_solid_and_slug_colour(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array(
					'top'    => '2px',
					'right'  => '2px',
					'bottom' => '2px',
					'left'   => '2px',
				),
				'borderColour' => 'primary',
			)
		);
		$this->assertSame(
			array( 'border-style:solid', 'border-width:2px 2px 2px 2px', 'border-color:' . sgs_colour_value( 'primary' ) ),
			$out['base']
		);
		$this->assertSame( array(), $out['rules'] );
	}

	/**
	 * Unequal sides zero fill and raw colour.
	 */
	public function test_unequal_sides_zero_fill_and_raw_colour(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array(
					'top'  => '1px',
					'left' => '4px',
				),
				'borderStyle'  => 'dashed',
				'borderColour' => '#ff0000',
			)
		);
		$this->assertSame( array( 'border-style:dashed', 'border-width:1px 0 0 4px', 'border-color:#ff0000' ), $out['base'] );
	}

	/**
	 * Colour without width still prints colour.
	 */
	public function test_colour_without_width_still_prints_colour(): void {
		$out = $this->decls( array( 'borderColour' => 'primary' ) );
		$this->assertSame( array( 'border-color:' . sgs_colour_value( 'primary' ) ), $out['base'] );
	}

	/**
	 * Explicit none prints override and no colour or hover.
	 */
	public function test_explicit_none_prints_override_and_no_colour_or_hover(): void {
		$out = $this->decls(
			array(
				'borderWidth'       => array( 'top' => '2px' ),
				'borderStyle'       => 'none',
				'borderColour'      => 'primary',
				'borderColourHover' => 'secondary',
			)
		);
		$this->assertSame( array(), $out['base'] );
		$this->assertSame( array(), $out['hover'] );
		$this->assertSame( array( self::SEL . '{border-style:none;border-width:0;}' ), $out['rules'] );
	}

	/**
	 * An explicit none style always prints the override.
	 */
	public function test_none_override_always_prints(): void {
		$out = $this->decls( array( 'borderStyle' => 'none' ) );
		$this->assertSame( array( self::SEL . '{border-style:none;border-width:0;}' ), $out['rules'] );
	}

	/**
	 * Gradient paints through the ring with top width.
	 */
	public function test_gradient_paints_through_the_ring_with_top_width(): void {
		$grad = 'linear-gradient(90deg,#f00,#00f)';
		$out  = $this->decls(
			array(
				'borderWidth'          => array(
					'top'    => '3px',
					'right'  => '3px',
					'bottom' => '3px',
					'left'   => '3px',
				),
				'borderColour'         => 'primary',
				'borderColourGradient' => $grad,
			)
		);
		$this->assertNotContains( 'border-color:' . sgs_colour_value( 'primary' ), $out['base'] );
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, $grad, null, '3px' ) ), $out['rules'] );
	}

	/**
	 * Gradient ring takes the flat hover paint.
	 */
	public function test_gradient_ring_takes_the_flat_hover_paint(): void {
		$grad = 'linear-gradient(90deg,#f00,#00f)';
		$out  = $this->decls(
			array(
				'borderColourGradient' => $grad,
				'borderColourHover'    => 'secondary',
			)
		);
		$this->assertSame( array(), $out['hover'] );
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, $grad, sgs_colour_value( 'secondary' ), '1px' ) ), $out['rules'] );
	}

	/**
	 * The ring width option applies only when no side has a width; a width on one side rings that side only.
	 */
	public function test_ring_width_option_when_no_width(): void {
		$grad = 'linear-gradient(90deg,#f00,#00f)';
		$none = $this->decls( array( 'borderColourGradient' => $grad ), array( 'ring_width' => '2px' ) );
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, $grad, null, '2px' ) ), $none['rules'] );
		$out = $this->decls(
			array(
				'borderWidth'          => array( 'bottom' => '5px' ),
				'borderColourGradient' => $grad,
			),
			array( 'ring_width' => '2px' )
		);
		$this->assertStringContainsString( 'margin:0 0 -5px 0;', $out['rules'][0] );
	}

	/**
	 * Flat hover is a hover declaration.
	 */
	public function test_flat_hover_is_a_hover_declaration(): void {
		$out = $this->decls(
			array(
				'borderColour'      => 'primary',
				'borderColourHover' => 'secondary',
			)
		);
		$this->assertSame( array( 'border-color:' . sgs_colour_value( 'secondary' ) ), $out['hover'] );
	}

	/**
	 * Hover gradient over flat resting gets a hover only ring.
	 */
	public function test_hover_gradient_over_flat_resting_gets_a_hover_only_ring(): void {
		$grad = 'linear-gradient(0deg,#0f0,#00f)';
		$out  = $this->decls(
			array(
				'borderColour'              => 'primary',
				'borderColourHoverGradient' => $grad,
			)
		);
		$this->assertSame( array(), $out['hover'] );
		$this->assertSame(
			array(
				sgs_hover_media_wrap( sgs_border_gradient_css( SGS_HOVER_NOT_TOUCH . ' ' . self::SEL . ':hover', $grad, null, '1px' ) ),
				sgs_border_gradient_css( self::SEL . ':has(:focus-visible)', $grad, null, '1px' ),
			),
			$out['rules']
		);
	}

	/**
	 * A tier-object width prints each device tier into its own list; a side a device leaves out takes the wider device's width.
	 */
	public function test_tiered_width_prints_each_tier(): void {
		$out = $this->decls(
			array(
				'borderWidth' => array(
					'desktop' => array( 'top' => '2px' ),
					'tablet'  => array( 'left' => '3px' ),
				),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 0 0 0' ), $out['base'] );
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 0 0 3px' ), $out['tablet'] );
		$this->assertSame( array(), $out['mobile'] );
	}

	/**
	 * Colour default only with a width.
	 */
	public function test_colour_default_only_with_a_width(): void {
		$options = array( 'colour_default' => 'currentColor' );
		$this->assertSame( array(), $this->decls( array(), $options )['base'] );
		$out = $this->decls( array( 'borderWidth' => array( 'top' => '1px' ) ), $options );
		$this->assertContains( 'border-color:currentColor', $out['base'] );
	}

	/**
	 * Corner radius, run in a child process (see run-border-element-radius.php):
	 * a uniform string, three tiers, the radius switch, and prefixed names.
	 */
	public function test_radius_cases_in_a_child_process(): void {
		$runner = __DIR__ . '/run-border-element-radius.php';
		$out    = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $runner ) . ' 2>&1' );
		$r      = json_decode( $out, true );
		$this->assertIsArray( $r, 'radius runner did not return JSON: ' . $out );

		$this->assertSame( array( 'border-radius:8px' ), $r['uniform']['base'] );

		$this->assertSame( array( 'border-top-left-radius:10px', 'border-bottom-right-radius:6px' ), $r['tiers']['base'] );
		$this->assertSame( array( 'border-top-right-radius:4px' ), $r['tiers']['tablet'] );
		$this->assertSame( array( 'border-top-left-radius:2px;border-bottom-left-radius:3px' ), $r['tiers']['mobile'] );

		$this->assertSame( array(), $r['off']['base'] );

		$this->assertSame( array( 'border-radius:8px' ), $r['number']['base'] );
		$this->assertSame( array(), $r['breakout']['base'] );

		$this->assertSame( array( 'border-style:solid', 'border-width:1px 0 0 0', 'border-radius:6px' ), $r['named']['base'] );

		$this->assertSame(
			array( 'border-style:dotted', 'border-width:1px 0 0 0', 'border-color:#123456', 'border-radius:4px' ),
			$r['prefix']['base']
		);
	}

	/**
	 * `hover_colour` hands back the flat hover border colour without parsing the `hover` declarations.
	 */
	public function test_hover_colour_option_returns_the_flat_hover_colour(): void {
		$colour = array( 'colour' => array( 'base' => 'borderColour', 'hover' => 'borderColourHover' ), 'hover_colour' => true );
		$out    = $this->decls( array( 'borderColourHover' => '#B7410E' ), $colour );
		$this->assertSame( '#B7410E', $out['hover_colour'] );
		$this->assertSame( array( 'border-color:#B7410E' ), $out['hover'] );
		$this->assertSame( '', $this->decls( array( 'borderColour' => '#111111' ), $colour )['hover_colour'], 'no hover colour set' );
		$this->assertArrayNotHasKey( 'hover_colour', $this->decls( array( 'borderColourHover' => '#B7410E' ), array( 'colour' => $colour['colour'] ) ) );
	}

	/**
	 * Without the `facts` option the result has no facts entry.
	 */
	public function test_facts_are_absent_unless_asked_for(): void {
		$out = $this->decls( array( 'borderWidth' => array( 'top' => '2px' ) ) );
		$this->assertArrayNotHasKey( 'facts', $out );
	}

	/**
	 * The facts carry the resolved top width, style keyword, colour paint and the painted edge width (ee3eb2df9).
	 */
	public function test_facts_report_width_style_and_paint(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array( 'top' => '2px', 'right' => '2px', 'bottom' => '2px', 'left' => '2px' ),
				'borderStyle'  => 'dashed',
				'borderColour' => '#3A2A22',
			),
			array( 'facts' => true )
		);
		$this->assertSame(
			array(
				'width_top' => '2px',
				'style'     => 'dashed',
				'paint'     => 'background-color:#3A2A22',
				'has_width' => true,
				'edge'      => '2px',
				'has_ring'  => false,
			),
			$out['facts']
		);
		$this->assertSame( array( 'border-style:dashed', 'border-width:2px 2px 2px 2px', 'border-color:#3A2A22' ), $out['base'] );
	}

	/**
	 * A gradient wins the paint; an unset style reads solid; nothing set reads empty.
	 */
	public function test_facts_gradient_wins_and_empty_reads_empty(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array( 'top' => '3px' ),
				'borderColour'         => '#111111',
				'borderColourGradient' => 'linear-gradient(90deg,#ff0000,#0000ff)',
			),
			array( 'facts' => true )
		);
		$this->assertSame( 'solid', $out['facts']['style'] );
		$this->assertSame( 'background-image:linear-gradient(90deg,#ff0000,#0000ff)', $out['facts']['paint'] );

		$empty = $this->decls( array(), array( 'facts' => true ) );
		$this->assertSame( '', $empty['facts']['width_top'] );
		$this->assertSame( '', $empty['facts']['paint'] );
		$this->assertFalse( $empty['facts']['has_width'], 'no width at any tier' );
		$this->assertFalse( $empty['facts']['has_ring'] );
	}

	/**
	 * A style of none reports none and no paint.
	 */
	public function test_facts_style_none_has_no_paint(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array( 'top' => '2px' ),
				'borderStyle'  => 'none',
				'borderColour' => '#111111',
			),
			array( 'facts' => true )
		);
		$this->assertSame( 'none', $out['facts']['style'] );
		$this->assertSame( '', $out['facts']['paint'] );
	}

	/**
	 * `colour_as_paint` keeps the colour out of the border: no border-color, no ring, no hover; the paint is still reported.
	 */
	public function test_colour_as_paint_prints_no_border_colour(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array( 'top' => '2px' ),
				'borderColour'         => '#3A2A22',
				'borderColourHover'    => '#ff0000',
				'borderColourGradient' => 'linear-gradient(90deg,#ff0000,#0000ff)',
			),
			array( 'facts' => true, 'colour_as_paint' => true )
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 0 0 0' ), $out['base'] );
		$this->assertSame( array(), $out['rules'] );
		$this->assertSame( array(), $out['hover'] );
		$this->assertSame( 'background-image:linear-gradient(90deg,#ff0000,#0000ff)', $out['facts']['paint'] );
	}
}
