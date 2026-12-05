<?php
/**
 * Tests: the content blocks whose border moved onto the shared border parts keep painting what they painted.
 *
 * Border Task 4, part C. Each case renders the real render.php of label, icon-list (icon ring), multi-button (child
 * button default border) and button with a border set the way saved content sets it (string width, style and colour),
 * and compares the printed CSS declaration set with a golden recorded from the code before the move
 * (fixtures/border-content-move/<block>.json). The comparison is the one BorderElementParityTest uses: the set of
 * declarations per (media || selector); rule grouping and declaration order may change, the per-selector set may not.
 *
 * Record (writes the golden, then skips): SGS_RECORD_CONTENT_MOVE_GOLDENS=1 vendor/bin/phpunit --filter BorderContentMoveTest
 *
 * The second group asserts the shapes the shared border control now writes (per side, per device, hover) through the
 * assembler, directly.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/BorderElementParityTest.php';

/**
 * Border CSS parity for the content blocks that moved.
 */
final class BorderContentMoveTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** A 2px box on every side, the shape saved content stores. */
	private const BOX_2 = array(
		'top'    => '2px',
		'right'  => '2px',
		'bottom' => '2px',
		'left'   => '2px',
	);

	/**
	 * Every case as name => array( block folder, attributes ).
	 *
	 * @return array<string, array{0: string, 1: array<string, mixed>}>
	 */
	private static function case_table(): array {
		$text = array( 'text' => 'Parity' );
		$box  = self::BOX_2;
		$list = array( 'items' => array( array( 'text' => 'One' ) ) );
		$btn  = array(
			'text' => 'Go',
			'url'  => 'https://example.test',
		);
		return array(
			// Label: the radius (a length string) and the border.
			'label:unset'                   => array( 'label', $text ),
			'label:radius_string'           => array( 'label', $text + array( 'borderRadius' => '8px' ) ),
			'label:radius_zero'             => array( 'label', $text + array( 'borderRadius' => '0px' ) ),
			'label:radius_and_background'   => array(
				'label',
				$text + array(
					'borderRadius'     => '999px',
					'backgroundColour' => 'primary',
				),
			),
			// Label: the line marker's own corner radius (the line is the ::before box, a plain radius).
			'label:line_default'            => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line' ) ),
			'label:line_radius_px'          => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line', 'lineRadius' => '6px' ) ),
			'label:line_radius_zero'        => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line', 'lineRadius' => '0' ) ),
			'label:line_radius_percent'     => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line', 'lineRadius' => '50%' ) ),
			'label:line_radius_rem'         => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line', 'lineRadius' => '0.5rem', 'lineThickness' => '4px' ) ),
			'label:line_radius_unitless'    => array( 'label', $text + array( 'dot' => true, 'markerShape' => 'line', 'lineRadius' => '3' ) ),
			'label:border_string'           => array(
				'label',
				$text + array(
					'borderWidth'  => $box,
					'borderStyle'  => 'dashed',
					'borderColour' => 'primary',
				),
			),
			'label:border_radius_end_shape' => array(
				'label',
				$text + array(
					'borderWidth'  => $box,
					'borderColour' => 'primary',
					'borderRadius' => '12px',
					'endShapeLeft' => 'arrow',
				),
			),
			// Icon list: the ring round each icon.
			'icon-list:unset'               => array( 'icon-list', $list ),
			'icon-list:ring_width_only'     => array( 'icon-list', $list + array( 'iconBoxBorderWidth' => '2px' ) ),
			'icon-list:ring_and_colour'     => array(
				'icon-list',
				$list + array(
					'iconBoxBorderWidth'  => '2px',
					'iconBoxBorderColour' => 'primary',
				),
			),
			'icon-list:ring_with_fill'      => array(
				'icon-list',
				$list + array(
					'iconBoxBorderWidth'  => '3px',
					'iconBoxBorderColour' => '#112233',
					'iconBackgroundColour' => 'secondary',
					'iconBoxSize'         => '30px',
				),
			),
			'icon-list:colour_no_width'     => array( 'icon-list', $list + array( 'iconBoxBorderColour' => 'primary' ) ),
			// Multi-button: the default border the child buttons take.
			'multi-button:unset'            => array( 'multi-button', array() ),
			'multi-button:colour'           => array( 'multi-button', array( 'childBtnBorderColour' => 'primary' ) ),
			'multi-button:width_style_colour' => array(
				'multi-button',
				array(
					'childBtnBorderWidth'  => $box,
					'childBtnBorderStyle'  => 'dashed',
					'childBtnBorderColour' => 'primary',
				),
			),
			'multi-button:width_no_style'   => array( 'multi-button', array( 'childBtnBorderWidth' => $box ) ),
			'multi-button:unequal_width'    => array(
				'multi-button',
				array(
					'childBtnBorderWidth' => array(
						'top'    => '1px',
						'bottom' => '3px',
					),
					'childBtnBorderStyle' => 'dotted',
				),
			),
			// Button: width, style, colour, hover colour and the gradient ring.
			'button:unset'                  => array( 'button', $btn ),
			'button:colour'                 => array( 'button', $btn + array( 'borderColour' => 'primary' ) ),
			'button:width_style_colour'     => array(
				'button',
				$btn + array(
					'borderWidth'  => $box,
					'borderStyle'  => 'dashed',
					'borderColour' => 'primary',
				),
			),
			'button:hover_colour'           => array(
				'button',
				$btn + array(
					'borderWidth'       => $box,
					'borderColour'      => 'primary',
					'borderColourHover' => 'secondary',
				),
			),
			'button:gradient'               => array(
				'button',
				$btn + array(
					'borderWidth'          => $box,
					'borderColourGradient' => 'linear-gradient(90deg,#ff0000,#0000ff)',
				),
			),
			'button:style_none'             => array(
				'button',
				$btn + array(
					'borderWidth'  => $box,
					'borderStyle'  => 'none',
					'borderColour' => 'primary',
				),
			),
			'button:width_tiers'            => array(
				'button',
				$btn + array(
					'borderWidth'  => array(
						'desktop' => $box,
						'tablet'  => array(
							'top'    => '1px',
							'right'  => '1px',
							'bottom' => '1px',
							'left'   => '1px',
						),
					),
					'borderColour' => 'primary',
				),
			),
		);
	}

	/**
	 * Cases for the data provider.
	 *
	 * @return array<string, array{0: string, 1: string}>
	 */
	public static function cases(): array {
		$out = array();
		foreach ( array_keys( self::case_table() ) as $name ) {
			$out[ $name ] = array( explode( ':', $name )[0], $name );
		}
		return $out;
	}

	/**
	 * Render a case and parse its CSS.
	 *
	 * @param string               $block Block folder.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return array<string, array<int, string>>
	 */
	private function css_of( string $block, array $attrs ): array {
		$out = $this->render_block( 'sgs/' . $block, $attrs );
		return BorderElementParityTest::parse_css( $out['css'] );
	}

	/**
	 * A saved border prints the declarations the code before the move printed.
	 *
	 * @param string $block Block folder.
	 * @param string $name  Case name.
	 */
	#[DataProvider( 'cases' )]
	public function test_saved_border_prints_what_it_printed( string $block, string $name ): void {
		$attrs = self::case_table()[ $name ][1];
		$map   = $this->css_of( $block, $attrs );
		$file  = __DIR__ . '/fixtures/border-content-move/' . $block . '.json';

		if ( '1' === getenv( 'SGS_RECORD_CONTENT_MOVE_GOLDENS' ) ) {
			$golden          = is_file( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : array();
			$golden          = is_array( $golden ) ? $golden : array();
			$golden[ $name ] = $map;
			ksort( $golden );
			if ( ! is_dir( dirname( $file ) ) ) {
				mkdir( dirname( $file ), 0777, true );
			}
			file_put_contents( $file, json_encode( $golden, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "\n" );
			$this->markTestSkipped( "RECORD MODE: wrote golden for {$name}; nothing was asserted." );
		}

		$this->assertFileExists( $file, 'no golden for ' . $block . '; record with SGS_RECORD_CONTENT_MOVE_GOLDENS=1' );
		$golden = json_decode( (string) file_get_contents( $file ), true );
		$this->assertArrayHasKey( $name, $golden, "no golden for {$name}" );
		$want = self::canon( $golden[ $name ] );
		$got  = self::canon( $map );
		$lines = array();
		foreach ( array_unique( array_merge( array_keys( $want ), array_keys( $got ) ) ) as $key ) {
			$w = $want[ $key ] ?? null;
			$g = $got[ $key ] ?? null;
			if ( null === $w ) {
				$lines[] = "[{$key}] NEW: " . implode( '; ', $g );
			} elseif ( null === $g ) {
				$lines[] = "[{$key}] GONE: " . implode( '; ', $w );
			} elseif ( array_diff( $w, $g ) || array_diff( $g, $w ) ) {
				$lines[] = "[{$key}] missing: " . implode( '; ', array_diff( $w, $g ) ) . ' | extra: ' . implode( '; ', array_diff( $g, $w ) );
			}
		}
		$this->assertSame( array(), $lines, "{$name}: printed CSS declaration set changed:\n" . implode( "\n", $lines ) );
	}

	/**
	 * Spell every border the long way, so `border:2px solid red` and `border-width:2px 2px 2px 2px;border-style:solid;
	 * border-color:red` compare equal: the CSS text may change, what the visitor sees may not.
	 *
	 * @param array<string, array<int, string>> $map Parsed CSS.
	 * @return array<string, array<int, string>>
	 */
	private static function canon( array $map ): array {
		foreach ( $map as $key => $decls ) {
			$out = array();
			foreach ( $decls as $decl ) {
				if ( 1 === preg_match( '/^border:(\S+) (\S+) (.+)$/', $decl, $m ) ) {
					$out[] = 'border-width:' . $m[1];
					$out[] = 'border-style:' . $m[2];
					$out[] = 'border-color:' . $m[3];
					continue;
				}
				$out[] = $decl;
			}
			foreach ( $out as $i => $decl ) {
				if ( 1 === preg_match( '/^border-width:(\S+)$/', $decl, $m ) ) {
					$out[ $i ] = 'border-width:' . $m[1] . ' ' . $m[1] . ' ' . $m[1] . ' ' . $m[1];
				}
			}
			$out = array_values( array_unique( $out ) );
			sort( $out, SORT_STRING );
			$map[ $key ] = $out;
		}
		return $map;
	}

	/**
	 * Every declaration of a rendered map, as one "context || selector => prop:value" string list.
	 *
	 * @param array<string, array<int, string>> $map Parsed CSS.
	 * @return array<int, string>
	 */
	private static function flat( array $map ): array {
		$out = array();
		foreach ( $map as $key => $decls ) {
			foreach ( $decls as $decl ) {
				$out[] = $key . ' => ' . $decl;
			}
		}
		return $out;
	}

	/**
	 * The label's radius, stored the way the shared border panel writes it, prints per corner and per device.
	 */
	public function test_label_radius_tier_object_prints_per_corner_and_device(): void {
		$attrs = array(
			'text'         => 'Parity',
			'borderRadius' => array(
				'desktop' => array(
					'topLeft'     => '4px',
					'topRight'    => '4px',
					'bottomLeft'  => '4px',
					'bottomRight' => '4px',
				),
				'tablet'  => array( 'topLeft' => '10px' ),
			),
		);
		$flat  = implode( "\n", self::flat( $this->css_of( 'label', $attrs ) ) );
		$this->assertStringContainsString( 'border-top-left-radius:4px', $flat );
		$this->assertStringContainsString( 'border-bottom-right-radius:4px', $flat );
		$this->assertMatchesRegularExpression( '/@media[^\n]*\|\|[^\n]*=> border-top-left-radius:10px/', $flat );
		$this->assertStringContainsString( 'display:inline-block', $flat, 'a rounded label hugs its text' );
	}

	/**
	 * The line marker's radius, stored as the shared border panel writes it, rounds the line per corner and per device.
	 */
	public function test_label_line_radius_tier_object_prints_per_corner_and_device(): void {
		$attrs = array(
			'text'        => 'Parity',
			'dot'         => true,
			'markerShape' => 'line',
			'lineRadius'  => array(
				'desktop' => array(
					'topLeft'     => '2px',
					'topRight'    => '2px',
					'bottomLeft'  => '2px',
					'bottomRight' => '2px',
				),
				'mobile'  => array( 'topLeft' => '0px' ),
			),
		);
		$flat  = implode( "
", self::flat( $this->css_of( 'label', $attrs ) ) );
		$this->assertMatchesRegularExpression( '/::before => [^
]*border-top-left-radius:2px/', $flat );
		$this->assertMatchesRegularExpression( '/@media[^
]*::before => border-top-left-radius:0px/', $flat );
		$this->assertStringNotContainsString( 'border-radius:0 ', $flat . ' ', 'a set radius is not overwritten by the square default' );
	}

	/**
	 * The icon ring takes a box width, a per-device width, and a hover colour.
	 */
	public function test_icon_ring_takes_box_tier_and_hover(): void {
		$attrs = array(
			'items'                    => array( array( 'text' => 'One' ) ),
			'iconBoxBorderWidth'       => array(
				'desktop' => self::BOX_2,
				'tablet'  => array(
					'top'    => '1px',
					'right'  => '1px',
					'bottom' => '1px',
					'left'   => '1px',
				),
			),
			'iconBoxBorderColour'      => 'primary',
			'iconBoxBorderColourHover' => 'secondary',
		);
		$flat  = implode( "\n", self::flat( $this->css_of( 'icon-list', $attrs ) ) );
		$this->assertStringContainsString( 'border-width:2px 2px 2px 2px', $flat );
		$this->assertMatchesRegularExpression( '/@media[^\n]*=> border-width:1px 1px 1px 1px/', $flat );
		$this->assertMatchesRegularExpression( '/:hover[^\n]*=> border-color:var\(--wp--preset--color--secondary/', $flat );
	}

	/**
	 * An unset hover prints nothing, in every block this test covers.
	 */
	public function test_unset_hover_prints_no_hover_rule(): void {
		foreach ( array( 'label', 'icon-list', 'multi-button', 'button' ) as $block ) {
			$attrs = array(
				'label'        => array(
					'text'         => 'Parity',
					'borderWidth'  => self::BOX_2,
					'borderColour' => 'primary',
				),
				'icon-list'    => array(
					'items'               => array( array( 'text' => 'One' ) ),
					'iconBoxBorderWidth'  => '2px',
					'iconBoxBorderColour' => 'primary',
				),
				'multi-button' => array(
					'childBtnBorderWidth'  => self::BOX_2,
					'childBtnBorderColour' => 'primary',
				),
				'button'       => array(
					'text'         => 'Go',
					'url'          => 'https://example.test',
					'borderWidth'  => self::BOX_2,
					'borderColour' => 'primary',
				),
			)[ $block ];
			$flat  = implode( "\n", self::flat( $this->css_of( $block, $attrs ) ) );
			$this->assertDoesNotMatchRegularExpression( '/:hover[^\n]*=> border(-[a-z]+)*-color/', $flat, $block . ' printed a border hover with none set' );
			$this->assertStringNotContainsString( 'border-hover', $flat, $block . ' printed a border hover with none set' );
		}
	}

	/**
	 * The multi-button's child default border follows a per-side colour and a hover colour.
	 */
	public function test_multi_button_child_border_takes_sides_and_hover(): void {
		$attrs = array(
			'childBtnBorderWidth'       => self::BOX_2,
			'childBtnBorderColour'      => array(
				'top'    => 'primary',
				'bottom' => 'secondary',
			),
			'childBtnBorderColourHover' => 'accent',
		);
		$flat  = implode( "\n", self::flat( $this->css_of( 'multi-button', $attrs ) ) );
		$this->assertStringContainsString( '--sgs-mb-btn-border-default:var(--wp--preset--color--primary,currentColor) transparent var(--wp--preset--color--secondary,currentColor) transparent', $flat );
		$this->assertStringContainsString( '--sgs-mb-btn-border-hover-default:var(--wp--preset--color--accent,currentColor)', $flat );
	}

	/**
	 * The button's border colour and style take a per-side value and a per-device value.
	 */
	public function test_button_border_takes_sides_and_devices(): void {
		$attrs = array(
			'text'         => 'Go',
			'url'          => 'https://example.test',
			'borderWidth'  => self::BOX_2,
			'borderStyle'  => array(
				'desktop' => 'solid',
				'mobile'  => 'dotted',
			),
			'borderColour' => array(
				'desktop' => array(
					'top'    => 'primary',
					'bottom' => 'secondary',
				),
				'tablet'  => 'accent',
			),
		);
		$flat  = implode( "\n", self::flat( $this->css_of( 'button', $attrs ) ) );
		$this->assertStringContainsString( '--sgs-btn-border:var(--wp--preset--color--primary,currentColor) transparent var(--wp--preset--color--secondary,currentColor) transparent', $flat );
		$this->assertMatchesRegularExpression( '/@media[^\n]*=> --sgs-btn-border:var\(--wp--preset--color--accent/', $flat );
		$this->assertMatchesRegularExpression( '/@media[^\n]*=> border-style:dotted/', $flat );
	}

	/**
	 * A button's border gradient stored per device prints each device's own ring.
	 */
	public function test_button_gradient_takes_devices(): void {
		$attrs = array(
			'text'                 => 'Go',
			'url'                  => 'https://example.test',
			'borderWidth'          => self::BOX_2,
			'borderColourGradient' => array(
				'desktop' => 'linear-gradient(90deg,#ff0000,#0000ff)',
				'mobile'  => 'linear-gradient(90deg,#00ff00,#0000ff)',
			),
		);
		$flat  = implode( "
", self::flat( $this->css_of( 'button', $attrs ) ) );
		$this->assertStringContainsString( '#ff0000', $flat );
		$this->assertMatchesRegularExpression( '/@media[^
]*=> [^
]*#00ff00/', $flat );
	}
}
