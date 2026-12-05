<?php
/**
 * Grid-item defaults (Spec 32 FR-32-12) on sgs/container.
 *
 * Grid-item state rules must reach every grid cell, whatever block it is, at
 * both depths: directly under the container and under its
 * `.sgs-container__inner` band (which renders whenever the grid has a content
 * width). The border default resolves its colour through sgs_colour_value().
 *
 * Run with: vendor/bin/phpunit --filter ContainerGridItemTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ContainerGridItemTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const CELL       = ':where(:not(.sgs-container__inner):not([aria-hidden="true"]):not(.sgs-container__lottie-bg):not(style):not(script))';
	private const INNER_CELL = ':where(.sgs-container__inner) > :where(:not([aria-hidden="true"]):not(.sgs-container__lottie-bg):not(style):not(script))';

	/**
	 * @param array<string, mixed> $attrs Container attributes.
	 * @return array{html: string, css: string, uid: string}
	 */
	private function render_grid( array $attrs ): array {
		$out = $this->render_block( 'sgs/container', $attrs );
		$this->assertSame( 1, preg_match( '/sgs-container-[0-9a-f]{8}/', $out['html'], $m ), 'no scope class' );
		$out['uid'] = $m[0];
		return $out;
	}

	public function test_hover_reaches_any_cell_under_the_band(): void {
		$out = $this->render_grid(
			array(
				'layout'                  => 'grid',
				'contentWidth'            => array( 'desktop' => 'normal' ),
				'gridItemBackgroundHover' => 'accent',
			)
		);

		$this->assertStringContainsString( '<div class="sgs-container__inner">', $out['html'] );
		$this->assertStringContainsString(
			'.' . $out['uid'] . ' > ' . self::INNER_CELL . ':hover{background-color:var(--wp--preset--color--accent',
			$out['css']
		);
		$this->assertStringContainsString(
			'.' . $out['uid'] . ' > ' . self::CELL . ':has(:focus-visible){background-color:var(--wp--preset--color--accent',
			$out['css']
		);
		$this->assertStringNotContainsString( '> .sgs-container:hover', $out['css'] );
	}

	public function test_text_gradient_and_border_ring_cover_both_depths(): void {
		$out = $this->render_grid(
			array(
				'layout'                     => 'grid',
				'gridItemTextColourGradient' => 'linear-gradient(90deg,#ff0000,#0000ff)',
				'gridItemBorderGradient'     => 'linear-gradient(90deg,#00ff00,#000000)',
				'gridItemBorderWidth'        => array(
					'top'    => '3px',
					'right'  => '3px',
					'bottom' => '3px',
					'left'   => '3px',
				),
				'gridItemBorderStyle'        => 'solid',
				'gridItemBorderColour'       => '#ccc',
			)
		);

		foreach ( array( self::CELL, self::INNER_CELL ) as $cell ) {
			$sel = '.' . $out['uid'] . ' > ' . $cell;
			$this->assertStringContainsString( $sel . '{background-image:linear-gradient(90deg,#ff0000,#0000ff);-webkit-background-clip:text', $out['css'] );
			$this->assertStringContainsString( $sel . '::before{content:""', $out['css'] );
		}
	}

	/**
	 * What the grid-item border printed before it was split into width, style and colour (recorded from the code at the start
	 * of border Task 4 part D, with `gridItemBorder` the one shorthand string of today's saved content): `--sgs-gi-border:` and
	 * the value, read by a zero-specificity consumer. The same border in the group shape must paint the same width, style and
	 * colour, now as declarations on a zero-specificity rule over the same cells.
	 *
	 * @return array<string, array{0: string, 1: string, 2: string, 3: string, 4: string}> Shorthand, width, style, colour, old value.
	 */
	public static function recorded_borders(): array {
		return array(
			'hex colour'          => array( '3px solid #ccc', '3px', 'solid', '#ccc', '3px solid #ccc' ),
			'palette slug'        => array( '2px dashed primary', '2px', 'dashed', 'primary', '2px dashed var(--wp--preset--color--primary, currentColor)' ),
			'any order in the old string' => array( 'primary 4px double', '4px', 'double', 'primary', '4px double var(--wp--preset--color--primary, currentColor)' ),
		);
	}

	/**
	 * @dataProvider recorded_borders
	 */
	public function test_a_saved_border_in_the_group_shape_paints_what_the_shorthand_painted( string $shorthand, string $width, string $style, string $colour, string $old_value ): void {
		$before = $this->render_grid(
			array(
				'layout'         => 'grid',
				'gridItemBorder' => $shorthand,
			)
		);
		// The old attribute is gone and nothing reads it (no fallback, FP-14).
		$this->assertStringNotContainsString( '--sgs-gi-border', $before['css'] );
		$this->assertStringNotContainsString( 'border-style', $before['css'] );

		$out = $this->render_grid(
			array(
				'layout'               => 'grid',
				'gridItemBorderWidth'  => array(
					'top'    => $width,
					'right'  => $width,
					'bottom' => $width,
					'left'   => $width,
				),
				'gridItemBorderStyle'  => $style,
				'gridItemBorderColour' => $colour,
			)
		);
		$expected_colour = 'primary' === $colour ? 'var(--wp--preset--color--primary, currentColor)' : $colour;
		$this->assertSame( $old_value, trim( $width . ' ' . $style . ' ' . $expected_colour ), 'the recorded value is the three parts' );
		foreach ( array( self::CELL, self::INNER_CELL ) as $cell ) {
			$this->assertStringContainsString(
				':where(.' . $out['uid'] . ' > ' . $cell . '){border-style:' . $style . ';border-width:' . "$width $width $width $width" . ';border-color:' . $expected_colour . ';}',
				$out['css']
			);
		}
		$this->assertStringNotContainsString( '--sgs-gi-border', $out['css'] );
	}

	public function test_border_rule_is_a_default_a_cells_own_styling_beats(): void {
		$out = $this->render_grid(
			array(
				'layout'              => 'grid',
				'gridItemBorderWidth' => array( 'top' => '1px' ),
			)
		);
		$this->assertStringContainsString( ':where(.' . $out['uid'] . ' > ' . self::CELL . '){', $out['css'] );
		// Negative control: the same rule written at one class (0,1,0) would not match.
		$this->assertStringNotContainsString( "\n." . $out['uid'] . ' > ' . self::CELL . '{border-', $out['css'] );
	}

	public function test_border_in_the_band_reaches_cells_under_the_inner_wrapper(): void {
		$out = $this->render_grid(
			array(
				'layout'               => 'grid',
				'contentWidth'         => array( 'desktop' => 'normal' ),
				'gridItemBorderWidth'  => array(
					'top'    => '1px',
					'right'  => '1px',
					'bottom' => '1px',
					'left'   => '1px',
				),
				'gridItemBorderColour' => 'primary',
			)
		);
		$this->assertStringContainsString( ':where(.' . $out['uid'] . ' > ' . self::INNER_CELL . '){border-style:solid;border-width:1px 1px 1px 1px;border-color:var(--wp--preset--color--primary, currentColor);}', $out['css'] );
	}

	public function test_hover_colour_and_a_hover_gradient_ring_paint_at_both_depths(): void {
		$out = $this->render_grid(
			array(
				'layout'                      => 'grid',
				'gridItemBorderWidth'         => array(
					'top'    => '3px',
					'right'  => '3px',
					'bottom' => '3px',
					'left'   => '3px',
				),
				'gridItemBorderColourHover'   => 'accent',
				'gridItemBorderGradient'      => 'linear-gradient(90deg,#00ff00,#000000)',
				'gridItemBorderGradientHover' => 'linear-gradient(90deg,#ff0000,#0000ff)',
			)
		);
		foreach ( array( self::CELL, self::INNER_CELL ) as $cell ) {
			$sel = '.' . $out['uid'] . ' > ' . $cell;
			// Recorded before the split: the ring is the same masked ::before, the same 3px, the same two paints.
			$this->assertStringContainsString( $sel . '::before{content:"";position:absolute;inset:0;margin:-3px;border-radius:inherit;padding:3px;background:linear-gradient(90deg,#00ff00,#000000);', $out['css'] );
			$this->assertStringContainsString( $sel . ':hover::before', $out['css'] );
			$this->assertStringContainsString( 'linear-gradient(90deg,#ff0000,#0000ff)', $out['css'] );
		}
	}

	public function test_a_gradient_with_no_width_paints_a_two_pixel_ring(): void {
		$out = $this->render_grid(
			array(
				'layout'                 => 'grid',
				'gridItemBorderGradient' => 'linear-gradient(90deg,#00ff00,#000000)',
			)
		);
		foreach ( array( self::CELL, self::INNER_CELL ) as $cell ) {
			$this->assertStringContainsString( '.' . $out['uid'] . ' > ' . $cell . '::before{content:"";position:absolute;inset:0;margin:-2px;border-radius:inherit;padding:2px;', $out['css'] );
		}
	}

	/**
	 * The corner radius printed `--sgs-gi-radius-<corner>` custom properties per corner and device (recorded before): the
	 * desktop corners 8px, 8px, 4px (a bare 4), 4px, then a mobile `top-left` 2px. It now prints the longhand declarations on
	 * the same cells, per device, a bare number as pixels.
	 */
	public function test_corner_radius_per_corner_and_device_paints_what_the_custom_properties_painted(): void {
		$out = $this->render_grid(
			array(
				'layout'               => 'grid',
				'gridItemBorderRadius' => array(
					'desktop' => array(
						'topLeft'     => '8px',
						'topRight'    => '8px',
						'bottomRight' => '4',
						'bottomLeft'  => '4px',
					),
					'mobile'  => array( 'topLeft' => '2px' ),
				),
			)
		);
		$this->assertStringNotContainsString( '--sgs-gi-radius', $out['css'] );
		foreach ( array( self::CELL, self::INNER_CELL ) as $cell ) {
			$sel = ':where(.' . $out['uid'] . ' > ' . $cell . ')';
			$this->assertStringContainsString( $sel . '{border-top-left-radius:8px;border-top-right-radius:8px;border-bottom-left-radius:4px;border-bottom-right-radius:4px;}', $out['css'] );
			$this->assertStringContainsString( '{' . $sel . '{border-top-left-radius:2px;}}', $out['css'] );
		}
	}

	public function test_nothing_set_prints_no_border_rule_and_no_scope_class(): void {
		$out = $this->render_block( 'sgs/container', array( 'layout' => 'grid' ) );
		$this->assertStringNotContainsString( 'border-', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-gi-', $out['css'] );
	}

	public function test_background_gradient_is_the_ground_value(): void {
		$out = $this->render_grid(
			array(
				'layout'                     => 'grid',
				'gridItemBackground'         => 'primary',
				'gridItemBackgroundGradient' => 'linear-gradient(90deg,#ffffff,#000000)',
			)
		);

		$this->assertStringContainsString( '--sgs-gi-bg:linear-gradient(90deg,#ffffff,#000000)', $out['css'] );
	}

	public function test_non_grid_layout_emits_no_cell_rules(): void {
		$out = $this->render_grid(
			array(
				'layout'                     => 'flex',
				'gap'                        => array( 'desktop' => '8px' ),
				'gridItemTextColourGradient' => 'linear-gradient(90deg,#ff0000,#0000ff)',
				'gridItemBackgroundHover'    => 'accent',
			)
		);

		$this->assertStringNotContainsString( ':not(.sgs-container__inner)', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-gi-', $out['css'] );
	}
}
