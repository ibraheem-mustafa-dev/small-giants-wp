<?php
/**
 * Tests: border CSS of the review-family targets that BorderElementParityTest does not cover.
 *
 * Border Task 4 part C moved these borders onto sgs_border_element_decls() (or gave them the hover colour it now
 * paints). Each target renders for the same case matrix as BorderElementParityTest, with the attribute names the
 * target's own block.json uses, and the printed declaration set per selector is compared with a golden recorded from
 * the code BEFORE the move (string width, style and colour as saved content stores them). An unset hover must still
 * print nothing: the `h_hover_flat` and `i_hover_gradient` goldens hold the pre-move output and were re-recorded after
 * the move, only where a hover is now painted.
 *
 * Goldens live in tests/php/fixtures/border-reviews-family/<block>.json (prefix '') or <block>--<prefix>.json.
 * Record: SGS_RECORD_BORDER_GOLDENS=1 vendor/bin/phpunit --filter 'BorderReviewsFamilyMoveTest::test_border_css.*with data set "trust-bar\[textBadge\] /'
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/BorderElementParityTest.php';

/**
 * Per-target border CSS declaration-set parity for the review family.
 */
final class BorderReviewsFamilyMoveTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * Target => block, minimum attributes, and the attribute name of each border role (a missing role = not applicable).
	 */
	private const TARGETS = array(
		'form-review[card]'          => array(
			'block' => 'form-review',
			'base'  => array(),
			'names' => array(
				'width'   => 'cardBorderWidth',
				'style'   => 'cardBorderStyle',
				'colour'  => 'cardBorderColour',
				'hover'   => 'cardBorderColourHover',
				'radius'  => 'cardBorderRadius',
			),
		),
		'form-review[editButton]'    => array(
			'block' => 'form-review',
			'base'  => array(),
			'names' => array(
				'width'   => 'editButtonBorderWidth',
				'style'   => 'editButtonBorderStyle',
				'colour'  => 'editButtonBorderColour',
				'hover'   => 'editButtonBorderColourHover',
				'radius'  => 'editButtonBorderRadius',
			),
		),
		'message-preview[input]'     => array(
			'block' => 'message-preview',
			'base'  => array(
				'fields' => array(
					array(
						'label' => 'Name',
						'key'   => 'name',
					),
				),
			),
			'names' => array(
				'width'   => 'inputBorderWidth',
				'style'   => 'inputBorderStyle',
				'colour'  => 'inputBorderColour',
				'hover'   => 'inputBorderColourHover',
				'radius'  => 'inputBorderRadius',
			),
		),
		'google-reviews[arrow]'      => array(
			'block' => 'google-reviews',
			'base'  => array( 'dataSource' => 'placeholder' ),
			'names' => array(
				'width'          => 'arrowBorderWidth',
				'style'          => 'arrowBorderStyle',
				'colour'         => 'arrowColourBorder',
				'hover'          => 'arrowColourBorderHover',
				'gradient'       => 'arrowColourBorderGradient',
				'hover_gradient' => 'arrowColourBorderHoverGradient',
				'radius'         => 'arrowBorderRadius',
			),
		),
		'google-reviews[seeAll]'     => array(
			'block' => 'google-reviews',
			'base'  => array(
				'dataSource' => 'placeholder',
				'seeAllUrl'  => 'https://example.test/all',
			),
			'names' => array(
				'width'          => 'seeAllBorderWidth',
				'style'          => 'seeAllBorderStyle',
				'colour'         => 'seeAllColourBorder',
				'hover'          => 'seeAllColourBorderHover',
				'gradient'       => 'seeAllColourBorderGradient',
				'hover_gradient' => 'seeAllColourBorderHoverGradient',
				'radius'         => 'seeAllBorderRadius',
			),
		),
		'google-reviews[writeReview]' => array(
			'block' => 'google-reviews',
			'base'  => array( 'dataSource' => 'placeholder' ),
			'names' => array(
				'width'  => 'writeReviewBorderWidth',
				'style'  => 'writeReviewBorderStyle',
				'colour' => 'writeReviewColourBorder',
				'hover'  => 'writeReviewColourBorderHover',
				'radius' => 'writeReviewBorderRadius',
			),
		),
		'google-reviews[avatar]'     => array(
			'block' => 'google-reviews',
			'base'  => array( 'dataSource' => 'placeholder' ),
			'names' => array(
				'radius' => 'avatarBorderRadius',
			),
		),
		'social-icons[childIcon]'    => array(
			'block'   => 'social-icons',
			'content' => '<a class="sgs-icon">x</a>',
			'base'    => array(),
			'names' => array(
				'width'  => 'childIconBorderWidth',
				'style'  => 'childIconBorderStyle',
				'colour' => 'childIconBorderColour',
				'hover'  => 'childIconBorderColourHover',
			),
		),
		'trust-bar[iconCircle]'      => array(
			'block' => 'trust-bar',
			'base'  => array( 'badgeStyle' => 'icon-circle' ),
			'names' => array(
				'width'  => 'iconCircleBorderWidth',
				'style'  => 'iconCircleBorderStyle',
				'colour' => 'iconCircleBorderColour',
				'hover'  => 'iconCircleBorderColourHover',
				'radius' => 'iconCircleBorderRadius',
			),
		),
		'trust-bar[textBadge]'       => array(
			'block' => 'trust-bar',
			'base'  => array( 'badgeStyle' => 'text-only' ),
			'names' => array(
				'width'  => 'textBadgeBorderWidth',
				'colour' => 'textBadgeBorderColour',
				'hover'  => 'textBadgeBorderColourHover',
				'radius' => 'textBadgeRadius',
			),
		),
	);

	/**
	 * Targets whose width and radius block.json types as a string or an object, so a saved string must still print.
	 */
	private const STRING_SHAPED = array( 'trust-bar[textBadge]' );

	/**
	 * Targets whose radius was a plain string before the move (a saved string must still print).
	 */
	private const STRING_RADIUS = array( 'trust-bar[iconCircle]', 'trust-bar[textBadge]' );

	/**
	 * Targets whose radius block.json (and the editor) saves as a per-device object of corner boxes: a bare string was never
	 * a saved shape there, so the uniform-string case has no pre-move output to compare with.
	 */
	private const OBJECT_RADIUS = array(
		'google-reviews[arrow]',
		'google-reviews[seeAll]',
		'google-reviews[writeReview]',
		'google-reviews[avatar]',
	);

	/**
	 * Every (target, case) pair the target's roles allow.
	 *
	 * @return array<string, array{0: string, 1: string}>
	 */
	public static function cases(): array {
		$out = array();
		foreach ( self::TARGETS as $name => $target ) {
			$n = $target['names'];
			foreach ( array(
				'a_baseline'             => array(),
				'b_equal_sides'          => array( 'width', 'colour' ),
				'c_unequal_dashed_raw'   => array( 'width', 'style', 'colour' ),
				'd_style_none'           => array( 'width', 'style', 'colour' ),
				'e_widths_no_colour'     => array( 'width' ),
				'f_colour_no_widths'     => array( 'colour' ),
				'g_gradient'             => array( 'width', 'gradient' ),
				'h_hover_flat'           => array( 'width', 'colour', 'hover' ),
				'i_hover_gradient'       => array( 'width', 'gradient', 'hover_gradient' ),
				'j_radius_uniform'       => array( 'radius' ),
				'k_radius_tiers'         => array( 'radius' ),
				'n_string_width'         => array( 'width', 'colour', 'radius' ),
			) as $case => $needs ) {
				if ( 'n_string_width' === $case && ! in_array( $name, self::STRING_SHAPED, true ) ) {
					continue;
				}
				if ( 'k_radius_tiers' === $case && in_array( $name, self::STRING_RADIUS, true ) ) {
					continue;
				}
				if ( 'j_radius_uniform' === $case && in_array( $name, self::OBJECT_RADIUS, true ) ) {
					continue;
				}
				if ( array() === array_diff( $needs, array_keys( $n ) ) ) {
					$out[ $name . ' / ' . $case ] = array( $name, $case );
				}
			}
		}
		return $out;
	}

	/**
	 * Attributes for a case under the target's own names.
	 *
	 * @param string $name Target name.
	 * @param string $case Case name.
	 * @return array<string, mixed>
	 */
	private static function case_attrs( string $name, string $case ): array {
		$n   = self::TARGETS[ $name ]['names'];
		$two = array(
			'top'    => '2px',
			'right'  => '2px',
			'bottom' => '2px',
			'left'   => '2px',
		);
		$a   = array();
		switch ( $case ) {
			case 'a_baseline':
				break;
			case 'b_equal_sides':
				$a = array(
					$n['width']  => $two,
					$n['colour'] => 'primary',
				);
				break;
			case 'c_unequal_dashed_raw':
				$a = array(
					$n['width']  => array(
						'top'  => '1px',
						'left' => '4px',
					),
					$n['style']  => 'dashed',
					$n['colour'] => '#ff0000',
				);
				break;
			case 'd_style_none':
				$a = array(
					$n['width']  => $two,
					$n['style']  => 'none',
					$n['colour'] => 'primary',
				);
				break;
			case 'e_widths_no_colour':
				$a = array( $n['width'] => $two );
				break;
			case 'f_colour_no_widths':
				$a = array( $n['colour'] => 'primary' );
				break;
			case 'g_gradient':
				$a = array(
					$n['width']    => $two,
					$n['gradient'] => 'linear-gradient(90deg,#f00,#00f)',
				);
				break;
			case 'h_hover_flat':
				$a = array(
					$n['width']  => $two,
					$n['colour'] => 'primary',
					$n['hover']  => 'secondary',
				);
				break;
			case 'i_hover_gradient':
				$a = array(
					$n['width']          => $two,
					$n['gradient']       => 'linear-gradient(90deg,#f00,#00f)',
					$n['hover_gradient'] => 'linear-gradient(45deg,#0f0,#ff0)',
				);
				break;
			case 'j_radius_uniform':
				$a = array( $n['radius'] => '8px' );
				break;
			case 'k_radius_tiers':
				$a = array(
					$n['radius'] => array(
						'desktop' => array(
							'topLeft'     => '12px',
							'topRight'    => '12px',
							'bottomRight' => '4px',
							'bottomLeft'  => '4px',
						),
						'tablet'  => array( 'topLeft' => '6px' ),
						'mobile'  => array(
							'topLeft'  => '2px',
							'topRight' => '3px',
						),
					),
				);
				break;
			case 'n_string_width':
				// The shape this block's saved content holds today: a single CSS length, not a box.
				$a = array(
					$n['width']  => '2px',
					$n['colour'] => 'primary',
					$n['radius'] => '8px',
				);
				break;
		}
		return $a;
	}

	/**
	 * Render one target.
	 *
	 * @param string               $name  Target name.
	 * @param array<string, mixed> $attrs Case attributes.
	 * @return array{html: string, css: string}
	 */
	private function render_target( string $name, array $attrs ): array {
		$target = self::TARGETS[ $name ];
		return $this->render_block( 'sgs/' . $target['block'], array_merge( $target['base'], $attrs ), array(), array(), $target['content'] ?? '' );
	}

	/**
	 * Golden file of a target.
	 *
	 * @param string $name Target name.
	 */
	private static function golden_file( string $name ): string {
		$file = str_replace( array( '[', ']' ), array( '--', '' ), $name );
		return __DIR__ . '/fixtures/border-reviews-family/' . $file . '.json';
	}

	/**
	 * Render, parse and compare (or record) one case.
	 *
	 * @param string $name Target name.
	 * @param string $case Case name.
	 */
	#[DataProvider( 'cases' )]
	public function test_border_css_declaration_sets_are_unchanged( string $name, string $case ): void {
		$out  = $this->render_target( $name, self::case_attrs( $name, $case ) );
		$map  = BorderElementParityTest::parse_css( $out['css'] );
		$file = self::golden_file( $name );

		if ( '1' === getenv( 'SGS_RECORD_BORDER_GOLDENS' ) ) {
			$golden          = is_file( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : array();
			$golden          = is_array( $golden ) ? $golden : array();
			$golden[ $case ] = $map;
			ksort( $golden );
			if ( ! is_dir( dirname( $file ) ) ) {
				mkdir( dirname( $file ), 0777, true );
			}
			file_put_contents( $file, json_encode( $golden, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "\n" );
			$this->markTestSkipped( "RECORD MODE: wrote golden for {$name} / {$case}; nothing was asserted." );
		}

		$this->assertFileExists( $file, 'no golden for ' . $name . '; record with SGS_RECORD_BORDER_GOLDENS=1' );
		$golden = json_decode( (string) file_get_contents( $file ), true );
		$this->assertArrayHasKey( $case, $golden, "no golden for {$name} / {$case}" );

		$want = self::canon( $golden[ $case ] );
		$got  = self::canon( $map );
		$this->assertSame( $want, $got, "{$name} / {$case}: printed CSS declaration set changed" );
	}

	/**
	 * Targets whose width and colour take the shapes the border panel now saves.
	 *
	 * @return array<string, array{0: string}>
	 */
	public static function device_targets(): array {
		$out = array();
		foreach ( self::TARGETS as $name => $target ) {
			$n = $target['names'];
			if ( isset( $n['width'], $n['colour'] ) && 'social-icons[childIcon]' !== $name ) {
				$out[ $name ] = array( $name );
			}
		}
		return $out;
	}

	/**
	 * A width saved per device and a colour saved per side reach the element through the assembler: the tablet width in
	 * its own at-rule, the desktop width in the base rule, and each side's colour on that side.
	 *
	 * @param string $name Target name.
	 */
	#[DataProvider( 'device_targets' )]
	public function test_per_device_width_and_per_side_colour_print_through_the_assembler( string $name ): void {
		$n     = self::TARGETS[ $name ]['names'];
		$one   = array(
			'top'    => '1px',
			'right'  => '1px',
			'bottom' => '1px',
			'left'   => '1px',
		);
		$six   = array(
			'top'    => '6px',
			'right'  => '6px',
			'bottom' => '6px',
			'left'   => '6px',
		);
		$attrs = array(
			$n['width']  => array(
				'desktop' => $one,
				'tablet'  => $six,
			),
			$n['colour'] => array(
				'top'    => '#ff0000',
				'right'  => '#00ff00',
				'bottom' => '#00ff00',
				'left'   => '#00ff00',
			),
		);
		if ( isset( $n['style'] ) ) {
			$attrs[ $n['style'] ] = 'dotted';
		}
		$map  = BorderElementParityTest::parse_css( $this->render_target( $name, $attrs )['css'] );
		$base = array();
		$tab  = array();
		foreach ( $map as $key => $decls ) {
			if ( false !== strpos( $key, '@media' ) || false !== strpos( $key, '@container' ) ) {
				$tab = array_merge( $tab, $decls );
			} elseif ( false === strpos( $key, ':hover' ) && false === strpos( $key, 'focus' ) ) {
				$base = array_merge( $base, $decls );
			}
		}
		$this->assertContains( 'border-width:1px 1px 1px 1px', $base, "{$name}: desktop width is in the base rule" );
		$this->assertContains( 'border-width:6px 6px 6px 6px', $tab, "{$name}: tablet width is in its own at-rule" );
		$this->assertContains( 'border-top-color:#ff0000', $base, "{$name}: the top side has its own colour" );
		$this->assertContains( 'border-right-color:#00ff00', $base, "{$name}: the right side has its own colour" );
	}

	/**
	 * Canonical form of a declaration map: an at-rule name has no space before its condition.
	 *
	 * @param array<string, array<int, string>> $map Declaration map.
	 * @return array<string, array<int, string>>
	 */
	private static function canon( array $map ): array {
		$out = array();
		foreach ( $map as $key => $decls ) {
			$canon = (string) preg_replace( '/@(media|supports|container) \(/', '@$1(', (string) $key );
			if ( isset( $out[ $canon ] ) ) {
				$decls = array_values( array_unique( array_merge( $out[ $canon ], $decls ) ) );
				sort( $decls );
			}
			$out[ $canon ] = $decls;
		}
		ksort( $out );
		return $out;
	}
}
