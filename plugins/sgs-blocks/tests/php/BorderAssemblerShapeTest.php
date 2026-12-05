<?php
/**
 * Tests: the border assembler reads the target shape for style, colour and hover, and the gradient ring follows each side.
 *
 * The target shape (plan 2026-12-04, "Target shape"): style, colour and colour Hover take a string (every side, every
 * device) or a box `{top,right,bottom,left}` or a tier object `{desktop,tablet,mobile}` of boxes; gradient and hover gradient
 * take a string or a tier object of strings. An empty tier inherits the one above. A uniform string prints exactly what it
 * printed before the shape existed (BorderAssemblerGoldenTest); this file covers the new shapes and the ring fix.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BorderAssemblerShapeTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The new shapes and the per-side gradient ring.
 */
final class BorderAssemblerShapeTest extends TestCase {

	private const SEL = '.sgs-x-1';

	private const G1 = 'linear-gradient(90deg,#f00,#00f)';

	private const G2 = 'linear-gradient(180deg,#0f0,#00f)';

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
	 * Call the assembler with the standard colour map and no radius.
	 *
	 * @param array $attrs   Block attributes.
	 * @param array $options Extra options.
	 * @return array The assembler result.
	 */
	private function decls( array $attrs, array $options = array() ): array {
		return sgs_border_element_decls( $attrs, '', self::SEL, $options + array( 'colour' => self::COLOUR, 'radius' => false ) );
	}

	/**
	 * A width box with one length on every side.
	 *
	 * @param string $len A CSS length.
	 * @return array<string,string>
	 */
	private static function box( string $len ): array {
		return array(
			'top'    => $len,
			'right'  => $len,
			'bottom' => $len,
			'left'   => $len,
		);
	}

	/**
	 * A style box with one side set prints that side, with solid under the sides left unset.
	 */
	public function test_style_per_side_prints_longhands(): void {
		$out = $this->decls(
			array(
				'borderWidth' => array(
					'top'    => '2px',
					'bottom' => '2px',
				),
				'borderStyle' => array( 'top' => 'dashed' ),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-top-style:dashed', 'border-width:2px 0 2px 0' ), $out['base'] );
	}

	/**
	 * A style box with every side set and different prints four longhands and no shorthand.
	 */
	public function test_style_four_sides_prints_four_longhands(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '1px' ),
				'borderStyle' => array(
					'top'    => 'dashed',
					'right'  => 'dotted',
					'bottom' => 'double',
					'left'   => 'solid',
				),
			)
		);
		$this->assertSame(
			array( 'border-top-style:dashed', 'border-right-style:dotted', 'border-bottom-style:double', 'border-left-style:solid', 'border-width:1px 1px 1px 1px' ),
			$out['base']
		);
	}

	/**
	 * A style box with the same value on all four sides is the uniform string.
	 */
	public function test_style_box_of_one_value_collapses_to_the_shorthand(): void {
		$same = array(
			'top'    => 'dashed',
			'right'  => 'dashed',
			'bottom' => 'dashed',
			'left'   => 'dashed',
		);
		$a    = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => $same,
			)
		);
		$b    = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => 'dashed',
			)
		);
		$this->assertSame( $b, $a );
		$this->assertSame( array( 'border-style:dashed', 'border-width:2px 2px 2px 2px' ), $a['base'] );
	}

	/**
	 * A style tier object with only a desktop string is the uniform string.
	 */
	public function test_style_tier_with_desktop_string_is_the_uniform_string(): void {
		$a = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array( 'desktop' => 'dotted' ),
			)
		);
		$b = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => 'dotted',
			)
		);
		$this->assertSame( $b, $a );
	}

	/**
	 * Per-tier style prints the tablet and mobile values in their own buckets.
	 */
	public function test_style_per_tier_prints_each_tier(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array(
					'desktop' => 'solid',
					'tablet'  => array( 'top' => 'dotted' ),
					'mobile'  => 'dashed',
				),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array( 'border-top-style:dotted' ), $out['tablet'] );
		$this->assertSame( array( 'border-style:dashed' ), $out['mobile'] );
	}

	/**
	 * A tier that is none switches the border off at that tier only.
	 */
	public function test_style_none_at_one_tier_switches_off_that_tier(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array(
					'desktop' => 'solid',
					'mobile'  => 'none',
				),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array( 'border-style:none', 'border-width:0' ), $out['mobile'] );
		$this->assertSame( array(), $out['rules'] );
	}

	/**
	 * A tier object that is none on every set tier is the explicit none override.
	 */
	public function test_style_tier_all_none_is_the_none_override(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderStyle'  => array( 'desktop' => 'none' ),
				'borderColour' => 'primary',
			)
		);
		$this->assertSame( array(), $out['base'] );
		$this->assertSame( array( self::SEL . '{border-style:none;border-width:0;}' ), $out['rules'] );
	}

	/**
	 * Every style value passes sgs_border_style_allowed(): an unknown keyword paints solid, in a box and in a tier.
	 */
	public function test_style_values_are_checked_against_the_allow_list(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array(
					'desktop' => array(
						'top'    => 'wavy',
						'right'  => 'dashed',
						'bottom' => 'dashed',
						'left'   => 'dashed',
					),
					'tablet'  => 'red;}body{x:y',
				),
			)
		);
		$this->assertSame( array( 'border-top-style:solid', 'border-right-style:dashed', 'border-bottom-style:dashed', 'border-left-style:dashed', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array( 'border-style:solid' ), $out['tablet'] );
		foreach ( sgs_border_style_allowed() as $keyword ) {
			$one = $this->decls(
				array(
					'borderWidth' => self::box( '1px' ),
					'borderStyle' => array( 'top' => $keyword ),
				)
			);
			if ( 'none' !== $keyword ) {
				$this->assertContains( 'border-top-style:' . $keyword, $one['base'] );
			}
		}
	}

	/**
	 * A colour box prints each side that has a colour.
	 */
	public function test_colour_per_side_prints_longhands(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => self::box( '1px' ),
				'borderColour' => array(
					'top'    => 'primary',
					'bottom' => '#ff0000',
				),
			)
		);
		$this->assertSame(
			array(
				'border-style:solid',
				'border-width:1px 1px 1px 1px',
				'border-top-color:' . sgs_colour_value( 'primary' ),
				'border-bottom-color:#ff0000',
			),
			$out['base']
		);
	}

	/**
	 * Sides without a colour take the colour default when a width is set.
	 */
	public function test_colour_box_sides_left_unset_take_the_default(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => self::box( '1px' ),
				'borderColour' => array( 'top' => '#ff0000' ),
			),
			array( 'colour_default' => 'currentColor' )
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:1px 1px 1px 1px', 'border-color:currentColor', 'border-top-color:#ff0000' ), $out['base'] );
	}

	/**
	 * A colour tier object prints the tablet and mobile values in their own buckets, a box or a string each.
	 */
	public function test_colour_per_tier_prints_each_tier(): void {
		$out = $this->decls(
			array(
				'borderColour' => array(
					'desktop' => 'primary',
					'tablet'  => '#0000ff',
					'mobile'  => array( 'left' => '#00ff00' ),
				),
			)
		);
		$this->assertSame( array( 'border-color:' . sgs_colour_value( 'primary' ) ), $out['base'] );
		$this->assertSame( array( 'border-color:#0000ff' ), $out['tablet'] );
		$this->assertSame( array( 'border-left-color:#00ff00' ), $out['mobile'] );
	}

	/**
	 * A resting gradient keeps the flat colour out of the device that has the ring; the desktop flat colour is dropped.
	 */
	public function test_gradient_keeps_flat_colour_out_of_every_tier(): void {
		$out = $this->decls(
			array(
				'borderColour'         => array(
					'desktop' => 'primary',
					'tablet'  => '#0000ff',
				),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array(), $out['base'] );
		$this->assertSame( array(), $out['tablet'], 'a flat colour at a tier that cancels the ring prints in the ring rule, not the bucket' );
	}

	/**
	 * A hover colour box prints per side into the hover bucket.
	 */
	public function test_hover_colour_per_side_prints_longhands(): void {
		$out = $this->decls(
			array(
				'borderColour'      => 'primary',
				'borderColourHover' => array(
					'top'    => 'secondary',
					'bottom' => '#ff0000',
				),
			),
			array( 'hover_colour' => true )
		);
		$this->assertSame( array( 'border-top-color:' . sgs_colour_value( 'secondary' ), 'border-bottom-color:#ff0000' ), $out['hover'] );
		$this->assertSame( sgs_colour_value( 'secondary' ), $out['hover_colour'] );
	}

	/**
	 * A hover colour tier object prints the desktop value in the hover bucket and the other tiers as guarded hover rules.
	 */
	public function test_hover_colour_per_tier_prints_guarded_rules_per_tier(): void {
		$out = $this->decls(
			array(
				'borderColour'      => 'primary',
				'borderColourHover' => array(
					'desktop' => 'secondary',
					'tablet'  => '#0000ff',
					'mobile'  => array( 'top' => '#00ff00' ),
				),
			)
		);
		$this->assertSame( array( 'border-color:' . sgs_colour_value( 'secondary' ) ), $out['hover'] );
		$this->assertSame(
			array(
				SGS_Breakpoints::media( 'tablet' ) . '{' . sgs_hover_state_rules( self::SEL . ':not(.sgs-b-t)', 'border-color:#0000ff', ':focus-visible' ) . '}',
				SGS_Breakpoints::media( 'mobile' ) . '{' . sgs_hover_state_rules( self::SEL . ':not(.sgs-b-t)', 'border-top-color:#00ff00', ':focus-visible' ) . '}',
			),
			$out['rules']
		);
	}

	/**
	 * A flat hover only at the tablet tier has no desktop hover.
	 */
	public function test_hover_colour_only_at_tablet(): void {
		$out = $this->decls( array( 'borderColourHover' => array( 'tablet' => '#0000ff' ) ) );
		$this->assertSame( array(), $out['hover'] );
		$this->assertCount( 1, $out['rules'] );
	}

	/**
	 * The ring of a one-side gradient border paints that side only.
	 */
	public function test_one_side_gradient_ring_paints_only_that_side(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array( 'top' => '5px' ),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:5px 0 0 0' ), $out['base'] );
		$this->assertCount( 1, $out['rules'] );
		$this->assertStringContainsString( 'margin:-5px 0 0 0;', $out['rules'][0] );
		$this->assertStringContainsString( 'padding:5px 0 0 0;', $out['rules'][0] );
		$this->assertStringNotContainsString( 'margin:-5px;', $out['rules'][0] );
	}

	/**
	 * Each side of the ring takes its own width.
	 */
	public function test_ring_takes_each_sides_own_width(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array(
					'top'    => '1px',
					'right'  => '4px',
					'bottom' => '1px',
					'left'   => '2px',
				),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertStringContainsString( 'margin:-1px -4px -1px -2px;', $out['rules'][0] );
		$this->assertStringContainsString( 'padding:1px 4px 1px 2px;', $out['rules'][0] );
	}

	/**
	 * A box of one width on every side prints the ring it printed before.
	 */
	public function test_uniform_ring_is_unchanged(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, self::G1, null, '3px' ) ), $out['rules'] );
		$this->assertStringContainsString( 'margin:-3px;', $out['rules'][0] );
		$this->assertStringContainsString( 'padding:3px;', $out['rules'][0] );
	}

	/**
	 * With no width at all the ring uses the ring width option on every side.
	 */
	public function test_ring_without_width_uses_the_option(): void {
		$out = $this->decls( array( 'borderColourGradient' => self::G1 ), array( 'ring_width' => '2px' ) );
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, self::G1, null, '2px' ) ), $out['rules'] );
	}

	/**
	 * The ring follows a width stored per tier; a side a device leaves out takes the wider device's (tablet keeps the desktop top).
	 */
	public function test_ring_follows_a_tiered_width(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array(
					'desktop' => array( 'top' => '5px' ),
					'tablet'  => array( 'bottom' => '3px' ),
					'mobile'  => self::box( '2px' ),
				),
				'borderColourGradient' => self::G1,
			)
		);
		$desktop = sgs_border_gradient_css(
			self::SEL,
			self::G1,
			null,
			array(
				'top'    => '5px',
				'right'  => '0',
				'bottom' => '0',
				'left'   => '0',
			)
		);
		$this->assertSame(
			array(
				$desktop . SGS_Breakpoints::media( 'tablet' ) . '{' . self::SEL . '::before{margin:-5px 0 -3px 0;padding:5px 0 3px 0;}}'
				. SGS_Breakpoints::media( 'mobile' ) . '{' . self::SEL . '::before{margin:-2px;padding:2px;}}',
			),
			$out['rules']
		);
	}

	/**
	 * A tier with no width of its own keeps the ring the tier above gave it.
	 */
	public function test_ring_inherits_an_empty_width_tier(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array(
					'desktop' => self::box( '2px' ),
					'mobile'  => self::box( '2px' ),
				),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array( sgs_border_gradient_css( self::SEL, self::G1, null, '2px' ) ), $out['rules'] );
	}

	/**
	 * The gradient tier object prints one paint per device.
	 */
	public function test_gradient_per_tier_overrides_the_paint(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColourGradient' => array(
					'desktop' => self::G1,
					'mobile'  => self::G2,
				),
			)
		);
		$this->assertSame(
			array(
				sgs_border_gradient_css( self::SEL, self::G1, null, '3px' )
				. SGS_Breakpoints::media( 'mobile' ) . '{' . self::SEL . '::before{background:' . self::G2 . ';}}',
			),
			$out['rules']
		);
	}

	/**
	 * A gradient set only for a tier paints the ring at that tier and the flat colour above it.
	 */
	public function test_gradient_only_at_tablet_wraps_the_whole_ring(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColour'         => 'primary',
				'borderColourGradient' => array( 'tablet' => self::G1 ),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:3px 3px 3px 3px', 'border-color:' . sgs_colour_value( 'primary' ) ), $out['base'] );
		$this->assertSame( array( SGS_Breakpoints::media( 'tablet' ) . '{' . sgs_border_gradient_css( self::SEL, self::G1, null, '3px' ) . '}' ), $out['rules'] );
	}

	/**
	 * A gradient tier object holding only a desktop string is the plain string.
	 */
	public function test_gradient_tier_with_desktop_string_is_the_string(): void {
		$a = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColourGradient' => array( 'desktop' => self::G1 ),
			)
		);
		$b = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( $b, $a );
	}

	/**
	 * The hover gradient tier object overrides the hover paint of the ring.
	 */
	public function test_hover_gradient_per_tier_overrides_the_hover_paint(): void {
		$out = $this->decls(
			array(
				'borderWidth'               => self::box( '3px' ),
				'borderColourGradient'      => self::G1,
				'borderColourHoverGradient' => array(
					'desktop' => self::G2,
					'mobile'  => 'linear-gradient(0deg,#111,#222)',
				),
			)
		);
		$expected = sgs_border_gradient_css( self::SEL, self::G1, self::G2, '3px' )
			. SGS_Breakpoints::media( 'mobile' ) . '{' . sgs_hover_state_rules( self::SEL, 'background:linear-gradient(0deg,#111,#222);', ':focus-within', '::before' ) . '}';
		$this->assertSame( array( $expected ), $out['rules'] );
	}

	/**
	 * A hover gradient over a flat resting border gets a hover-only ring that follows the width per side.
	 */
	public function test_hover_only_ring_follows_the_side_width(): void {
		$out = $this->decls(
			array(
				'borderWidth'               => array( 'bottom' => '4px' ),
				'borderColour'              => 'primary',
				'borderColourHoverGradient' => self::G2,
			)
		);
		$width = array(
			'top'    => '0',
			'right'  => '0',
			'bottom' => '4px',
			'left'   => '0',
		);
		$this->assertSame(
			array(
				sgs_hover_media_wrap( sgs_border_gradient_css( SGS_HOVER_NOT_TOUCH . ' ' . self::SEL . ':hover', self::G2, null, $width ) ),
				sgs_border_gradient_css( self::SEL . ':has(:focus-visible)', self::G2, null, $width ),
			),
			$out['rules']
		);
	}

	/**
	 * The gradient helper takes a width for each side.
	 */
	public function test_gradient_helper_takes_a_width_per_side(): void {
		$css = sgs_border_gradient_css(
			self::SEL,
			self::G1,
			null,
			array(
				'top'    => '2px',
				'right'  => '0',
				'bottom' => '0',
				'left'   => '6px',
			)
		);
		$this->assertStringContainsString( 'margin:-2px 0 0 -6px;', $css );
		$this->assertStringContainsString( 'padding:2px 0 0 6px;', $css );
		$this->assertStringContainsString( 'border-radius:inherit;', $css );
		$this->assertSame( sgs_border_gradient_css( self::SEL, self::G1, null, '2px' ), sgs_border_gradient_css( self::SEL, self::G1, null, self::box( '2px' ) ) );
	}

	/**
	 * The edge width a self-ringing element hands focus.css reads a style stored per side or tier.
	 */
	public function test_edge_width_reads_the_new_style_shapes(): void {
		$this->assertSame( '', sgs_border_edge_width( self::box( '2px' ), array( 'desktop' => 'none' ) ) );
		$this->assertSame( '2px', sgs_border_edge_width( self::box( '2px' ), array( 'top' => 'dashed' ) ) );
	}

	/**
	 * A box with missing sides (a one-side edit on desktop) leaves the other sides unset, not `none`.
	 */
	public function test_box_with_missing_sides_leaves_them_unset(): void {
		$style  = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array( 'top' => 'dashed' ),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-top-style:dashed', 'border-width:2px 2px 2px 2px' ), $style['base'] );
		$this->assertSame( array(), $style['rules'] );
		$colour = $this->decls(
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderColour' => array( 'left' => '#123456' ),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 2px 2px 2px', 'border-left-color:#123456' ), $colour['base'] );
		$tablet = $this->decls( array( 'borderColour' => array( 'tablet' => array( 'bottom' => '#123456' ) ) ) );
		$this->assertSame( array( 'border-bottom-color:#123456' ), $tablet['tablet'] );
	}

	/**
	 * A plain string as one tier's value inside a tier object is every side at that tier, next to a box at another.
	 */
	public function test_string_value_inside_a_tier_object_beside_a_box(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderStyle'  => array(
					'desktop' => 'dashed',
					'tablet'  => array( 'top' => 'dotted' ),
					'mobile'  => 'solid',
				),
				'borderColour' => array(
					'desktop' => '#000000',
					'tablet'  => array( 'top' => '#ff0000' ),
				),
			)
		);
		$this->assertSame( array( 'border-style:dashed', 'border-width:2px 2px 2px 2px', 'border-color:#000000' ), $out['base'] );
		$this->assertSame( array( 'border-top-style:dotted', 'border-top-color:#ff0000' ), $out['tablet'] );
		$this->assertSame( array( 'border-style:solid' ), $out['mobile'] );
	}

	/**
	 * One side set to none hides that side only; the other sides keep their border.
	 */
	public function test_none_on_one_side_hides_only_that_side(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array( 'top' => 'none' ),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-top-style:none', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array(), $out['rules'] );
	}

	/**
	 * None on a device with no desktop style leaves the desktop border alone.
	 */
	public function test_none_at_tablet_with_no_desktop_style_keeps_the_desktop_border(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array(
					'tablet' => array(
						'top'    => 'none',
						'right'  => 'none',
						'bottom' => 'none',
						'left'   => 'none',
					),
				),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array( 'border-style:none', 'border-width:0' ), $out['tablet'] );
		$this->assertSame( array(), $out['rules'] );
	}

	/**
	 * Leaving none for a style at a smaller device prints the width there.
	 */
	public function test_leaving_none_at_a_smaller_device_reprints_the_width(): void {
		$out = $this->decls(
			array(
				'borderWidth' => self::box( '2px' ),
				'borderStyle' => array(
					'desktop' => 'none',
					'tablet'  => 'dashed',
				),
			)
		);
		$this->assertSame( array( 'border-style:none', 'border-width:0' ), $out['base'] );
		$this->assertSame( array( 'border-style:dashed', 'border-width:2px 2px 2px 2px' ), $out['tablet'] );
		$this->assertSame( array(), $out['mobile'] );
		$this->assertSame( array(), $out['rules'] );
	}

	/**
	 * Each device that leaves none reprints the width of the device above it that set one.
	 */
	public function test_none_at_tablet_then_a_style_at_mobile_reprints_the_tier_width(): void {
		$out = $this->decls(
			array(
				'borderWidth' => array(
					'desktop' => self::box( '2px' ),
					'tablet'  => self::box( '3px' ),
				),
				'borderStyle' => array(
					'tablet' => 'none',
					'mobile' => 'dotted',
				),
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:2px 2px 2px 2px' ), $out['base'] );
		$this->assertSame( array( 'border-style:none', 'border-width:0' ), $out['tablet'] );
		$this->assertSame( array( 'border-style:dotted', 'border-width:3px 3px 3px 3px' ), $out['mobile'] );
	}

	/**
	 * A flat colour at a device with no gradient there cancels the ring at that device and paints the flat colour.
	 */
	public function test_flat_colour_at_a_tier_cancels_the_inherited_gradient(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColour'         => array( 'tablet' => '#0000ff' ),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array( 'border-style:solid', 'border-width:3px 3px 3px 3px' ), $out['base'] );
		$this->assertSame( array(), $out['tablet'] );
		$this->assertSame(
			array(
				sgs_border_gradient_css( self::SEL, self::G1, null, '3px' )
				. SGS_Breakpoints::media( 'tablet' ) . '{' . self::SEL . '::before{display:none;}' . self::SEL . '{border-color:#0000ff;}}',
			),
			$out['rules']
		);
	}

	/**
	 * A device that sets neither a colour nor a gradient keeps what the device above has, ring or flat.
	 */
	public function test_a_tier_with_neither_colour_nor_gradient_inherits(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColour'         => array( 'tablet' => '#0000ff' ),
				'borderColourGradient' => self::G1,
				'borderColourHover'    => array( 'mobile' => '#00ff00' ),
			)
		);
		$this->assertSame( array(), $out['mobile'] );
		$this->assertStringNotContainsString( SGS_Breakpoints::media( 'mobile' ) . '{' . self::SEL . '::before{display:block', $out['rules'][0] );
	}

	/**
	 * A ring that returns after a cancelled device shows the pseudo-element again.
	 */
	public function test_ring_returns_after_a_cancelled_tier(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColour'         => array( 'tablet' => '#0000ff' ),
				'borderColourGradient' => array(
					'desktop' => self::G1,
					'mobile'  => self::G2,
				),
			)
		);
		$this->assertSame(
			array(
				sgs_border_gradient_css( self::SEL, self::G1, null, '3px' )
				. SGS_Breakpoints::media( 'tablet' ) . '{' . self::SEL . '::before{display:none;}' . self::SEL . '{border-color:#0000ff;}}'
				. SGS_Breakpoints::media( 'mobile' ) . '{' . sgs_border_gradient_css( self::SEL, self::G2, null, '3px' ) . self::SEL . '::before{display:block;}}',
			),
			$out['rules']
		);
	}

	/**
	 * A flat colour after a cancelled ring prints in the rule list, after the ring's own rule, so the ring's transparent border cannot win.
	 */
	public function test_flat_colour_after_a_ring_prints_after_the_ring_rule(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => self::box( '3px' ),
				'borderColour'         => array(
					'tablet' => '#0000ff',
					'mobile' => '#00ff00',
				),
				'borderColourGradient' => self::G1,
			)
		);
		$this->assertSame( array(), $out['mobile'] );
		$this->assertStringContainsString( SGS_Breakpoints::media( 'mobile' ) . '{' . self::SEL . '{border-color:#00ff00;}}', $out['rules'][0] );
	}

	/**
	 * Tablet and mobile hover colours outrank the desktop hover rule whatever order the caller prints them in.
	 */
	public function test_tier_hover_rules_outrank_the_desktop_hover_rule(): void {
		$out = $this->decls(
			array(
				'borderColour'      => 'primary',
				'borderColourHover' => array(
					'desktop' => 'secondary',
					'tablet'  => '#0000ff',
				),
			)
		);
		$this->assertStringContainsString( ':not(.sgs-b-t)', $out['rules'][0] );
		$this->assertStringNotContainsString( ':not(', implode( '', $out['hover'] ) );
	}
	/**
	 * A side a tablet box leaves out takes the desktop width, as the editor shows it (the editor twin is borderWidthBoxForTier).
	 */
	public function test_partial_tablet_width_inherits_the_missing_sides_from_desktop(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array(
					'desktop' => self::box( '1px' ),
					'tablet'  => array( 'top' => '3px' ),
				),
				'borderStyle'  => 'solid',
				'borderColour' => '#cc0000',
			)
		);
		$this->assertContains( 'border-width:1px 1px 1px 1px', $out['base'] );
		$this->assertContains( 'border-width:3px 1px 1px 1px', $out['tablet'] );
		$this->assertSame( array(), $out['mobile'], 'A mobile box that sets nothing inherits the tablet width without printing.' );
	}

	/**
	 * A mobile box reads over tablet, then desktop, side by side.
	 */
	public function test_partial_mobile_width_inherits_tablet_then_desktop(): void {
		$out = $this->decls(
			array(
				'borderWidth'  => array(
					'desktop' => self::box( '1px' ),
					'tablet'  => array(
						'top'    => '3px',
						'bottom' => '4px',
					),
					'mobile'  => array( 'bottom' => '6px' ),
				),
				'borderStyle'  => 'solid',
				'borderColour' => '#cc0000',
			)
		);
		$this->assertContains( 'border-width:3px 1px 4px 1px', $out['tablet'] );
		$this->assertContains( 'border-width:3px 1px 6px 1px', $out['mobile'] );
	}

	/**
	 * A tablet box with no side at all prints nothing, and a side no device sets stays 0.
	 */
	public function test_empty_tablet_width_prints_nothing_and_an_unset_side_stays_zero(): void {
		$out = $this->decls(
			array(
				'borderWidth' => array(
					'desktop' => array( 'top' => '2px' ),
					'tablet'  => array(),
					'mobile'  => array( 'bottom' => '5px' ),
				),
			)
		);
		$this->assertContains( 'border-width:2px 0 0 0', $out['base'] );
		$this->assertSame( array(), $out['tablet'] );
		$this->assertContains( 'border-width:2px 0 5px 0', $out['mobile'] );
	}

	/**
	 * The gradient ring's width on a device reads the same merged box.
	 */
	public function test_partial_tablet_width_reaches_the_gradient_ring(): void {
		$out = $this->decls(
			array(
				'borderWidth'          => array(
					'desktop' => self::box( '2px' ),
					'tablet'  => array( 'top' => '5px' ),
				),
				'borderColourGradient' => self::G1,
			)
		);
		$ring = implode( '', $out['rules'] );
		$this->assertStringContainsString( SGS_Breakpoints::media( 'tablet' ), $ring );
		$this->assertStringNotContainsString( '0 2px 2px 2px', $ring );
		$this->assertStringContainsString( '5px', $ring );
		$this->assertMatchesRegularExpression( '/5px[^}]*2px/', substr( $ring, (int) strpos( $ring, SGS_Breakpoints::media( 'tablet' ) ) ) );
	}
	/**
	 * An empty or blank colour string prints no declaration (it printed `border-color:` with nothing after it).
	 */
	public function test_blank_colour_string_prints_nothing(): void {
		$this->assertSame( array(), sgs_border_colour_decls( '' ) );
		$this->assertSame( array(), sgs_border_colour_decls( '   ' ) );
		$this->assertSame( array( 'border-color:#111' ), sgs_border_colour_decls( '#111' ) );
	}

	/**
	 * A flat colour that cancels the ring on tablet keeps the desktop hover colour for that device.
	 */
	public function test_flat_tablet_colour_over_a_ring_keeps_the_inherited_hover_colour(): void {
		$out  = $this->decls(
			array(
				'borderWidth'          => self::box( '1px' ),
				'borderColourGradient' => self::G1,
				'borderColourHover'    => '#00ff00',
				'borderColour'         => array( 'tablet' => '#111111' ),
			)
		);
		$rule = implode( '', $out['rules'] );
		$this->assertStringContainsString( self::SEL . '{border-color:#111111;}', $rule );
		$this->assertStringContainsString( ':hover{border-color:#00ff00}', $rule );
		$this->assertStringContainsString( self::SEL . ':not(.sgs-b-t):focus-visible{border-color:#00ff00}', $rule );
	}
}
