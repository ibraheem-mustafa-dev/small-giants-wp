<?php
/**
 * Tests: the nav-family blocks whose borders moved onto sgs_border_element_decls() paint what they painted before.
 *
 * Each case renders the real render.php (BlockHarnessRenderTrait), reads the CSS rules whose selector ends with the
 * element's selector, and reduces them to what a visitor sees: the effective width, style and colour of each side and
 * the radius of each corner, whichever mix of shorthand and longhand declarations printed them. The expected values
 * were recorded from the code BEFORE each block moved (unset, then the border set the way saved content sets it: a
 * string style, a string colour, a width box), so a move that changes what a side or corner paints fails here. The
 * hover cases check that an unset hover prints nothing and a set hover prints the colour under a hover selector.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BorderNavFamilyMoveTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * Effective border paint of one element, before and after the move onto the assembler.
 */
final class BorderNavFamilyMoveTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The attributes block.json defaults would supply (the harness applies none), so a render reads no missing key. */
	private const BASE = array(
		'sgs/mega-panel' => array(),
		'sgs/nav-drawer' => array(
			'drawerAlign'  => 'start',
			'submenuModel' => 'accordion',
		),
	);

	private const SIDES   = array( 'top', 'right', 'bottom', 'left' );
	private const CORNERS = array( 'top-left', 'top-right', 'bottom-right', 'bottom-left' );

	/**
	 * Split CSS text into [ selector, declaration text ] rules, flattening media queries into a `media` prefix.
	 *
	 * @param string $css CSS text.
	 * @return array<int, array{0: string, 1: string, 2: string}> media, selector, declarations.
	 */
	private function rules( string $css ): array {
		$out   = array();
		$media = '';
		$i     = 0;
		$n     = strlen( $css );
		while ( $i < $n ) {
			$open = strpos( $css, '{', $i );
			if ( false === $open ) {
				break;
			}
			$head = trim( substr( $css, $i, $open - $i ) );
			if ( str_starts_with( $head, '@media' ) || str_starts_with( $head, '@container' ) ) {
				$media = $head;
				$i     = $open + 1;
				continue;
			}
			$close = strpos( $css, '}', $open );
			if ( false === $close ) {
				break;
			}
			$out[] = array( $media, $head, substr( $css, $open + 1, $close - $open - 1 ) );
			$i     = $close + 1;
			// A second `}` right after a rule closes the media block.
			if ( '' !== $media && '}' === ( $css[ $i ] ?? '' ) ) {
				$media = '';
				++$i;
			}
		}
		return $out;
	}

	/**
	 * What the element paints at rest on the base (no media) rules: width, style and colour per side, radius per corner.
	 *
	 * @param string $css      CSS text.
	 * @param string $selector The element's selector as a rule head ends with it.
	 * @param string $state    '' for the resting rules, ':hover' for a rule whose head holds :hover.
	 * @return array<string, string>
	 */
	private function paint( string $css, string $selector, string $state = '' ): array {
		$map = array();
		foreach ( $this->rules( $css ) as list( $media, $head, $decls ) ) {
			if ( '' !== $media ) {
				continue;
			}
			$parts    = array_map( 'trim', explode( ',', $head ) );
			$hit      = false;
			$is_hover = (bool) preg_match( '/:hover|:active|:focus-visible|:focus-within|\.sgs-pressed/', $head );
			foreach ( $parts as $part ) {
				$bare = preg_replace( '/(:(hover|active|focus-within|focus-visible|has\(:focus-visible\))|\.sgs-pressed)$/', '', $part );
				$bare = preg_replace( '/^:where\([^)]*\)\s+/', '', (string) $bare );
				if ( str_ends_with( (string) $bare, $selector ) && ( ( ':hover' === $state ) === $is_hover ) ) {
					$hit = true;
				}
			}
			if ( ! $hit ) {
				continue;
			}
			foreach ( array_filter( array_map( 'trim', explode( ';', $decls ) ) ) as $decl ) {
				if ( ! str_contains( $decl, ':' ) ) {
					continue;
				}
				list( $prop, $value ) = array_map( 'trim', explode( ':', $decl, 2 ) );
				$this->apply( $map, $prop, $value );
			}
		}
		// A value that is `var(--x)` reads the custom property --x the same rules declared.
		foreach ( $map as $key => $value ) {
			if ( str_starts_with( (string) $key, '--' ) ) {
				continue;
			}
			if ( preg_match( '/^var\((--[\w-]+)\)$/', (string) $value, $m ) && isset( $map[ $m[1] ] ) ) {
				$map[ $key ] = $map[ $m[1] ];
			}
		}
		foreach ( array_keys( $map ) as $key ) {
			if ( str_starts_with( (string) $key, '--' ) ) {
				unset( $map[ $key ] );
			}
		}
		ksort( $map );
		return $map;
	}

	/**
	 * Fold one declaration into the per-side and per-corner map.
	 *
	 * @param array<string, string> $map   Map so far.
	 * @param string                $prop  Property.
	 * @param string                $value Value.
	 */
	private function apply( array &$map, string $prop, string $value ): void {
		$value = preg_replace( '/(?<![\d.])0(px|em|rem)\b/', '0', $value );
		$expand = static function ( string $v ): array {
			$p = preg_split( '/\s+(?![^(]*\))/', $v );
			$p = is_array( $p ) ? $p : array( $v );
			switch ( count( $p ) ) {
				case 1:
					return array( $p[0], $p[0], $p[0], $p[0] );
				case 2:
					return array( $p[0], $p[1], $p[0], $p[1] );
				case 3:
					return array( $p[0], $p[1], $p[2], $p[1] );
				default:
					return array( $p[0], $p[1], $p[2], $p[3] );
			}
		};
		foreach ( array( 'width', 'style', 'color' ) as $kind ) {
			if ( 'border-' . $kind === $prop ) {
				foreach ( $expand( $value ) as $k => $v ) {
					$map[ self::SIDES[ $k ] . '-' . $kind ] = $v;
				}
				return;
			}
			foreach ( self::SIDES as $side ) {
				if ( 'border-' . $side . '-' . $kind === $prop ) {
					$map[ $side . '-' . $kind ] = $value;
					return;
				}
			}
		}
		if ( 'border-radius' === $prop ) {
			foreach ( $expand( $value ) as $k => $v ) {
				$map[ 'radius-' . self::CORNERS[ $k ] ] = $v;
			}
			return;
		}
		foreach ( self::CORNERS as $corner ) {
			if ( 'border-' . $corner . '-radius' === $prop ) {
				$map[ 'radius-' . $corner ] = $value;
			}
		}
		if ( str_starts_with( $prop, '--' ) ) {
			$map[ $prop ] = $value;
		}
	}

	/**
	 * The paint of a box with one width, style and colour on every side.
	 *
	 * @param string $width  Width.
	 * @param string $style  Style.
	 * @param string $colour Colour.
	 * @return array<string, string>
	 */
	private static function all_sides( string $width, string $style, string $colour ): array {
		$out = array();
		foreach ( self::SIDES as $side ) {
			$out[ $side . '-width' ] = $width;
			$out[ $side . '-style' ] = $style;
			$out[ $side . '-color' ] = $colour;
		}
		ksort( $out );
		return $out;
	}

	/**
	 * Cases: label => block, attributes, element selector (ends with), expected resting paint, expected hover paint.
	 *
	 * @return array<string, array{0: string, 1: array<string, mixed>, 2: string, 3: array<string, string>, 4: array<string, string>}>
	 */
	public static function cases(): array {
		$box = array(
			'top'    => '2px',
			'right'  => '2px',
			'bottom' => '2px',
			'left'   => '2px',
		);
		return array(
			'nav-drawer close: unset'              => array( 'sgs/nav-drawer', array(), ' .sgs-nav-drawer__close', array(), array() ),
			'nav-drawer close: width/style/colour' => array(
				'sgs/nav-drawer',
				array(
					'closeBorderWidth'  => $box,
					'closeBorderStyle'  => 'dashed',
					'closeBorderColour' => '#ff0000',
				),
				' .sgs-nav-drawer__close',
				self::all_sides( '2px', 'dashed', '#ff0000' ),
				array(),
			),
			'nav-drawer close: width only'         => array(
				'sgs/nav-drawer',
				array( 'closeBorderWidth' => array( 'bottom' => '3px' ) ),
				' .sgs-nav-drawer__close',
				array(
					'bottom-style' => 'solid',
					'bottom-width' => '3px',
					'left-style'   => 'solid',
					'left-width'   => '0',
					'right-style'  => 'solid',
					'right-width'  => '0',
					'top-style'    => 'solid',
					'top-width'    => '0',
				),
				array(),
			),
			'mega-panel root: unset'               => array( 'sgs/mega-panel', array(), '.wp-block-sgs-mega-panel', array(
					'bottom-color'        => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'bottom-style'        => 'solid',
					'bottom-width'        => '1px',
					'left-color'          => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'left-style'          => 'solid',
					'left-width'          => '1px',
					'radius-bottom-left'  => '20px',
					'radius-bottom-right' => '20px',
					'radius-top-left'     => '20px',
					'radius-top-right'    => '20px',
					'right-color'         => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'right-style'         => 'solid',
					'right-width'         => '1px',
					'top-color'           => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'top-style'           => 'solid',
					'top-width'           => '1px',
				), array() ),
			'mega-panel root: width/style/colour/radius' => array(
				'sgs/mega-panel',
				array(
					'borderWidth'  => $box,
					'borderStyle'  => 'dashed',
					'borderColour' => '#ff0000',
					'borderRadius' => '10px',
				),
				'.wp-block-sgs-mega-panel',
				array(
					'bottom-color'        => '#ff0000',
					'bottom-style'        => 'dashed',
					'bottom-width'        => '2px',
					'left-color'          => '#ff0000',
					'left-style'          => 'dashed',
					'left-width'          => '2px',
					'radius-bottom-left'  => '10px',
					'radius-bottom-right' => '10px',
					'radius-top-left'     => '10px',
					'radius-top-right'    => '10px',
					'right-color'         => '#ff0000',
					'right-style'         => 'dashed',
					'right-width'         => '2px',
					'top-color'           => '#ff0000',
					'top-style'           => 'dashed',
					'top-width'           => '2px',
				),
				array(),
			),
			'mega-panel root: one width set'       => array( 'sgs/mega-panel', array( 'borderWidth' => array( 'top' => '3px' ) ), '.wp-block-sgs-mega-panel', array(
					'bottom-color'        => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'bottom-style'        => 'solid',
					'bottom-width'        => '1px',
					'left-color'          => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'left-style'          => 'solid',
					'left-width'          => '1px',
					'radius-bottom-left'  => '20px',
					'radius-bottom-right' => '20px',
					'radius-top-left'     => '20px',
					'radius-top-right'    => '20px',
					'right-color'         => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'right-style'         => 'solid',
					'right-width'         => '1px',
					'top-color'           => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'top-style'           => 'solid',
					'top-width'           => '3px',
				), array() ),
			'mega-panel root: zero width'          => array(
				'sgs/mega-panel',
				array(
					'borderWidth' => array(
						'top'    => '0',
						'right'  => '0',
						'bottom' => '0',
						'left'   => '0',
					),
				),
				'.wp-block-sgs-mega-panel',
				array(
					'bottom-color'        => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'bottom-style'        => 'solid',
					'bottom-width'        => '0',
					'left-color'          => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'left-style'          => 'solid',
					'left-width'          => '0',
					'radius-bottom-left'  => '20px',
					'radius-bottom-right' => '20px',
					'radius-top-left'     => '20px',
					'radius-top-right'    => '20px',
					'right-color'         => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'right-style'         => 'solid',
					'right-width'         => '0',
					'top-color'           => 'color-mix(in srgb, var(--wp--preset--color--text, #1A202C) 22%, transparent)',
					'top-style'           => 'solid',
					'top-width'           => '0',
				),
				array(),
			),
			// Recorded before the move: the resting paint. The hover colour is new with the move (it printed nothing before).
			'nav-drawer close: hover colour'       => array(
				'sgs/nav-drawer',
				array(
					'closeBorderWidth'       => $box,
					'closeBorderColour'      => '#ff0000',
					'closeBorderColourHover' => '#00ff00',
				),
				' .sgs-nav-drawer__close',
				self::all_sides( '2px', 'solid', '#ff0000' ),
				array(
					'bottom-color' => '#00ff00',
					'left-color'   => '#00ff00',
					'right-color'  => '#00ff00',
					'top-color'    => '#00ff00',
				),
			),
		);
	}

	/**
	 * Print the paint of each case, so a recording run can copy the values into cases().
	 *
	 * @param string               $label    Case label.
	 * @param string               $slug     Block.
	 * @param array<string, mixed> $attrs    Attributes.
	 * @param string               $selector Element selector tail.
	 * @param array<string, string> $rest    Expected resting paint.
	 * @param array<string, string> $hover   Expected hover paint.
	 */
	#[DataProvider( 'cases_flat' )]
	public function test_paint_is_unchanged( string $label, string $slug, array $attrs, string $selector, array $rest, array $hover ): void {
		$css = $this->render_block( $slug, $attrs + self::BASE[ $slug ] )['css'];
		$got = $this->paint( $css, $selector );
		if ( getenv( 'SGS_DUMP_NAV_PAINT' ) ) {
			fwrite( STDERR, $label . ' REST ' . wp_json_encode_stub( $got ) . ' HOVER ' . wp_json_encode_stub( $this->paint( $css, $selector, ':hover' ) ) . "\n" );
		}
		$this->assertSame( $rest, $got, $label . ': resting paint' );
		$this->assertSame( $hover, $this->paint( $css, $selector, ':hover' ), $label . ': hover paint' );
	}

	/**
	 * A paint map plus the circle's 50% corners, keys sorted as paint() sorts them.
	 *
	 * @param array<string, string> $paint Paint map.
	 * @return array<string, string>
	 */
	private function with_circle( array $paint ): array {
		foreach ( self::CORNERS as $corner ) {
			$paint[ 'radius-' . $corner ] = '50%';
		}
		ksort( $paint );
		return $paint;
	}

	/**
	 * The expander circle (nav-drawer-menu): an unset border prints nothing, a set one prints on the circle, and its hover
	 * colour prints only under the row's hover (the menu renders no CSS without a menu, so the CSS builder is called
	 * directly).
	 */
	public function test_caret_box_border_and_hover(): void {
		$dir = dirname( __DIR__, 2 ) . '/includes/';
		foreach ( array( 'helpers-responsive.php', 'helpers-border-style.php', 'helpers-hover-state.php', 'helpers-motion-easing.php', 'nav-drawer-menu-caret-box-css.php' ) as $file ) {
			require_once $dir . $file;
		}
		$box = array(
			'top'    => '2px',
			'right'  => '2px',
			'bottom' => '2px',
			'left'   => '2px',
		);
		$sel = '.u';
		$unset = sgs_nav_drawer_menu_caret_box_css( array(), $sel );
		$this->assertSame( array(), $this->paint( $unset, ' .sgs-nav-drawer-menu__caret' ) );
		$this->assertStringNotContainsString( 'border-color', $unset );

		$css = sgs_nav_drawer_menu_caret_box_css(
			array(
				'caretBoxBorderWidth'  => $box,
				'caretBoxBorderStyle'  => 'dotted',
				'caretBoxBorderColour' => '#ff0000',
			),
			$sel
		);
		$this->assertSame( $this->with_circle( self::all_sides( '2px', 'dotted', '#ff0000' ) ), $this->paint( $css, ' .sgs-nav-drawer-menu__caret' ) );
		$this->assertSame( array(), $this->paint( $css, ' .sgs-nav-drawer-menu__caret', ':hover' ), 'no hover colour set: no hover rule' );

		$css = sgs_nav_drawer_menu_caret_box_css(
			array(
				'caretBoxBorderWidth'       => $box,
				'caretBoxBorderStyle'       => 'dotted',
				'caretBoxBorderColour'      => '#ff0000',
				'caretBoxBorderColourHover' => '#00ff00',
			),
			$sel
		);
		$this->assertSame( $this->with_circle( self::all_sides( '2px', 'dotted', '#ff0000' ) ), $this->paint( $css, ' .sgs-nav-drawer-menu__caret' ) );
		$this->assertStringContainsString( 'accordion-summary:hover .sgs-nav-drawer-menu__caret', $css );
		$this->assertStringContainsString( 'border-color:#00ff00', $css );
	}

	/**
	 * The open row's circle (nav-drawer-menu): its fill and ring colour print on their own, with no resting fill, border or size
	 * set, so a setting-record run (one setting at a time) sees them paint; with the resting circle set they print after it.
	 */
	public function test_caret_box_open_look_prints_without_the_resting_circle(): void {
		$dir = dirname( __DIR__, 2 ) . '/includes/';
		foreach ( array( 'helpers-responsive.php', 'helpers-border-style.php', 'helpers-hover-state.php', 'helpers-motion-easing.php', 'nav-drawer-menu-caret-box-css.php' ) as $file ) {
			require_once $dir . $file;
		}
		$open = '.u .sgs-nav-drawer-menu__accordion[open] > .sgs-nav-drawer-menu__accordion-summary .sgs-nav-drawer-menu__caret{';
		$css  = sgs_nav_drawer_menu_caret_box_css(
			array(
				'caretBoxBgOpen'           => '#E7D768',
				'caretBoxBorderColourOpen' => '#D8CA50',
			),
			'.u'
		);
		$this->assertStringContainsString( $open . 'background-color:#E7D768;border-color:#D8CA50;}', $css );
		$this->assertStringNotContainsString( '.u .sgs-nav-drawer-menu__caret{', $css, 'no resting circle is drawn for an open look alone' );

		$css = sgs_nav_drawer_menu_caret_box_css(
			array(
				'caretBoxBorderWidth'      => array(
					'top'    => '2px',
					'right'  => '2px',
					'bottom' => '2px',
					'left'   => '2px',
				),
				'caretBoxBorderStyle'      => 'solid',
				'caretBoxBorderColour'     => '#ffffff',
				'caretBoxBorderColourOpen' => '#D8CA50',
			),
			'.u'
		);
		$this->assertGreaterThan( strpos( $css, '.u .sgs-nav-drawer-menu__caret{' ), strpos( $css, $open . 'border-color:#D8CA50;}' ), 'the open rule follows the resting circle' );
	}

	/**
	 * Every border-radius the CSS prints, as one corner map per declaration, in print order.
	 *
	 * @param string $css CSS text.
	 * @return array<int, array<string, string>>
	 */
	private function radii( string $css ): array {
		$out = array();
		foreach ( $this->rules( $css ) as list( $media, $head, $decls ) ) {
			$map = array();
			foreach ( array_filter( array_map( 'trim', explode( ';', $decls ) ) ) as $decl ) {
				if ( ! str_contains( $decl, ':' ) ) {
					continue;
				}
				list( $prop, $value ) = array_map( 'trim', explode( ':', $decl, 2 ) );
				if ( str_contains( $prop, 'radius' ) ) {
					$this->apply( $map, $prop, $value );
				}
			}
			if ( $map ) {
				ksort( $map );
				$out[] = $map;
			}
		}
		return $out;
	}

	/**
	 * The four corners set to one length.
	 *
	 * @param string $len Length.
	 * @return array<string, string>
	 */
	private static function corners( string $len ): array {
		$out = array();
		foreach ( self::CORNERS as $corner ) {
			$out[ 'radius-' . $corner ] = $len;
		}
		ksort( $out );
		return $out;
	}

	/**
	 * Each radius-only group's CSS (unset, then a saved length), built in a child process (see
	 * run-border-nav-radius-groups.php), keyed like radius_groups().
	 *
	 * @param array<string, array{0: string, 1: string, 2: string, 3: int}> $cases Provider rows.
	 * @return array<string, array{unset: string, set: string}>
	 */
	private function group_css_in_child( array $cases ): array {
		$spec = array();
		foreach ( $cases as $name => $row ) {
			$spec[ $name ] = array( 'group' => $row[0], 'attrs' => array( $row[1] => $row[2] ) );
		}
		$runner = __DIR__ . '/run-border-nav-radius-groups.php';
		$out    = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $runner ) . ' ' . escapeshellarg( base64_encode( (string) json_encode( $spec ) ) ) . ' 2>&1' );
		$r      = json_decode( $out, true );
		$this->assertIsArray( $r, 'radius runner did not return JSON: ' . $out );
		return $r;
	}

	/**
	 * Radius-only groups: an unset radius prints none, a saved length string prints it on every corner.
	 */
	public function test_radius_only_groups_paint_a_saved_length(): void {
		$cases = self::radius_groups();
		$all   = $this->group_css_in_child( $cases );
		foreach ( $cases as $name => $row ) {
			list( $group, , $value, $count ) = $row;
			$this->assertSame( array(), $this->radii( $all[ $name ]['unset'] ), $group . ': unset prints no radius' );
			$set = $this->radii( $all[ $name ]['set'] );
			$this->assertCount( $count, $set, $group . ': radius declarations' );
			foreach ( $set as $map ) {
				$this->assertSame( self::corners( $value ), $map, $group . ': every corner takes the saved length' );
			}
		}
	}

	/**
	 * The mega-panel drawer aside card (stacked, compact and plain layouts) prints exactly the CSS the old code printed for
	 * each scenario (fixtures/mega-panel-drawer-card.json: recorded from the code before the card moved onto the assembler).
	 */
	public function test_drawer_aside_card_css_is_unchanged(): void {
		$runner = __DIR__ . '/run-border-nav-drawer-card.php';
		$out    = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $runner ) . ' 2>&1' );
		$got    = json_decode( $out, true );
		$this->assertIsArray( $got, 'drawer card runner did not return JSON: ' . $out );
		$want = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/mega-panel-drawer-card.json' ), true );
		$this->assertNotEmpty( $want );
		foreach ( $want as $name => $case ) {
			foreach ( array( 'stacked', 'compact', 'plain' ) as $layout ) {
				$this->assertSame( $case[ $layout ], $got[ $name ][ $layout ], $name . ' / ' . $layout );
			}
		}
		// The gallery tile border colour inside the drawer copy prints exactly what it printed before.
		$tiles = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/mega-panel-drawer-tile.json' ), true );
		$this->assertNotEmpty( $tiles );
		foreach ( $tiles as $name => $case ) {
			$this->assertSame( $case['css'], $got[ 'tile:' . $name ]['css'], 'tile / ' . $name );
		}
		// New with the move: a hover colour paints under hover and focus-within on compact and stacked cards, never on the plain card.
		foreach ( array( 'stacked', 'compact' ) as $layout ) {
			$hover = array_filter( $this->rules( $got['__hover'][ $layout ] ), static fn( array $r ): bool => str_contains( $r[1], ':hover' ) );
			$this->assertNotEmpty( $hover, $layout . ': hover rule printed' );
			$this->assertStringContainsString( 'border-color:#22cc22', implode( '', array_column( $hover, 2 ) ), $layout );
		}
		$this->assertStringNotContainsString( '#22cc22', $got['__hover']['plain'], 'plain card paints no border colour' );
	}

	/**
	 * Group, attribute, saved value, radius declarations expected.
	 *
	 * @return array<string, array{0: string, 1: string, 2: string, 3: int}>
	 */
	public static function radius_groups(): array {
		return array(
			'drawerShell'   => array( 'drawerShell', 'drawerShellRadius', '18px', 1 ),
			'drawerLink'    => array( 'drawerLink', 'drawerLinkRadius', '6px', 1 ),
			'drawerCardTag' => array( 'drawerCardTag', 'drawerCardTagRadius', '999px', 1 ),
			'chromeLogoBox' => array( 'chromeLogoBox', 'chromeLogoBoxRadius', '12px', 1 ),
			'itemMedia'     => array( 'itemMedia', 'itemMediaRadius', '10px', 1 ),
			'itemBadge'     => array( 'itemBadge', 'itemBadgeBorderRadius', '4px', 1 ),
		);
	}

	/**
	 * Flatten cases() for the data provider.
	 *
	 * @return array<string, array<int, mixed>>
	 */
	public static function cases_flat(): array {
		$out = array();
		foreach ( self::cases() as $label => $c ) {
			$out[ $label ] = array( $label, $c[0], $c[1], $c[2], $c[3], $c[4] );
		}
		return $out;
	}
}

/**
 * JSON for the recording dump.
 *
 * @param mixed $v Value.
 * @return string
 */
function wp_json_encode_stub( $v ): string {
	return (string) json_encode( $v, JSON_UNESCAPED_SLASHES );
}
