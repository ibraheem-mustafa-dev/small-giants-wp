<?php
/**
 * Menu item states, both menu blocks, top level and submenu rows: the current page's look outranks hover, focus, held and
 * open, the featured item outranks the current one, and every layer of an item changes at one speed.
 *
 * Renders the real render.php and reads the printed CSS: all state selectors rank equally, so for every state rule there
 * must be a current rule for the same layer and property printed after it at no lower specificity.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavCurrentRankTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class NavCurrentRankTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const MENUS = array( 'sgs-nav-bar-menu', 'sgs-nav-drawer-menu' );

	private const ATTRS = array(
		'ref'                     => 900,
		'itemColour'              => '#101010',
		'itemColourHover'         => '#202020',
		'itemColourCurrent'       => '#303030',
		'itemColourOpen'          => '#404040',
		'itemBg'                  => '#a0a0a0',
		'itemBgHover'             => '#b0b0b0',
		'itemBgCurrent'           => '#c0c0c0',
		'itemBgOpen'              => '#d0d0d0',
		'itemBorderWidth'         => array( 'bottom' => '3px' ),
		'itemBorderStyle'         => 'solid',
		'itemBorderColour'        => '#e00000',
		'itemBorderColourHover'   => array(
			'desktop' => '#00e000',
			'mobile'  => '#00aa00',
		),
		'itemBorderColourCurrent' => '#0000e0',
		'itemFontWeightHover'     => '700',
		'itemFontWeightCurrent'   => '600',
		'itemOpacityHover'        => 0.8,
		'submenuColour'           => '#111111',
		'submenuColourHover'      => '#222222',
		'submenuColourCurrent'    => '#333333',
		'submenuLinkBg'           => '#aaaaaa',
		'submenuLinkBgHover'      => '#bbbbbb',
		'submenuLinkBgCurrent'    => '#cccccc',
	);

	/**
	 * Rendered CSS per menu and attribute set.
	 *
	 * @var array<string, string>
	 */
	private static array $css = array();

	private function css( string $menu, array $attrs ): string {
		$key = $menu . md5( (string) json_encode( $attrs ) );
		if ( ! isset( self::$css[ $key ] ) ) {
			$link = static fn( string $label, string $url ): string => '<!-- wp:core/navigation-link ' . json_encode(
				array(
					'label' => $label,
					'url'   => $url,
					'kind'  => 'custom',
				)
			) . ' /-->';
			$post = array(
				'ID'           => 900,
				'post_type'    => 'wp_navigation',
				'post_status'  => 'publish',
				'post_title'   => 'Menu',
				'post_content' => $link( 'Plain', 'https://example.test/plain/' )
					. '<!-- wp:core/navigation-submenu {"label":"With arrow","kind":"custom","url":"https://example.test/split/"} -->'
					. $link( 'Child', 'https://example.test/split/child/' ) . '<!-- /wp:core/navigation-submenu -->',
			);
			$out  = $this->render_block(
				str_replace( 'sgs-', 'sgs/', $menu ),
				$attrs,
				array(),
				array(),
				'',
				true,
				array(
					'post-file'            => array( $post ),
					'wp-fidelity'          => true,
					'render-block-filters' => true,
				)
			);

			self::$css[ $key ] = $out['css'];
		}
		return self::$css[ $key ];
	}

	/**
	 * Split a selector list on its top-level commas.
	 *
	 * @param string $selectors The selector list.
	 */
	private static function split( string $selectors ): array {
		$out   = array( '' );
		$depth = 0;
		foreach ( str_split( $selectors ) as $char ) {
			$depth += ( '(' === $char ) <=> ( ')' === $char );
			if ( ',' === $char && 0 === $depth ) {
				$out[] = '';
				continue;
			}
			$out[ count( $out ) - 1 ] .= $char;
		}
		return array_map( 'trim', $out );
	}

	/**
	 * Specificity as one comparable number: ids, then classes, then elements.
	 *
	 * @param string $selector One selector.
	 */
	private static function specificity( string $selector ): int {
		$total = 0;
		while ( preg_match( '/:(where|is|not|has)(\((?:[^()]|(?2))*\))/', $selector, $m, PREG_OFFSET_CAPTURE ) ) {
			if ( 'where' !== $m[1][0] ) {
				$total += max( array_map( static fn( string $arg ): int => self::specificity( ltrim( $arg, '>~+ ' ) ), self::split( substr( $m[2][0], 1, -1 ) ) ) );
			}
			$selector = substr_replace( $selector, '', $m[0][1], strlen( $m[0][0] ) );
		}
		$total   += 1000000 * preg_match_all( '/#[\w-]+/', $selector );
		$total   += 1000 * preg_match_all( '/\.[\w-]+|\[[^\]]*\]|(?<!:):(?!:)[\w-]+(\([^)]*\))?/', $selector );
		$selector = preg_replace( '/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+(\([^)]*\))?/', ' ', $selector );
		return $total + preg_match_all( '/(?<![\w-])[a-z][\w-]*/', (string) $selector );
	}

	/**
	 * The layer a selector paints: the element its subject names, plus its pseudo-element.
	 *
	 * @param string $selector One selector.
	 */
	private static function layer( string $selector ): string {
		$pseudo = preg_match( '/::(before|after)$/', $selector, $m ) ? '::' . $m[1] : '';
		$flat   = $selector;
		// Keep :where(.x__link) compounds, drop every other bracketed condition.
		$flat  = preg_replace( '/:where\((\.[\w-]+__[\w-]+)\)/', '$1', $flat );
		$flat  = preg_replace( '/:(?:where|is|not|has)(\((?:[^()]|(?1))*\))/', '', (string) $flat );
		$flat  = preg_replace( '/\[[^\]]*\]/', '', (string) $flat );
		$parts = preg_split( '/\s*[>~+]\s*|\s+/', trim( (string) $flat ) );
		preg_match_all( '/__(box|sublink-marker|sublink|link|accordion-summary|submenu|subitem|caret|badge)(?![\w-])/', (string) end( $parts ), $names );
		return ( $names[1] ? end( $names[1] ) : '' ) . $pseudo;
	}

	/**
	 * Every declaration the CSS prints, in print order.
	 *
	 * @param string $css A block's printed CSS.
	 * @return array<int, array{at: int, media: string, selector: string, layer: string, state: string, spec: int, property: string}>
	 */
	private static function declarations( string $css ): array {
		preg_match_all( '/(@media[^{]+)\{|([^{}@]+)\{([^{}]*)\}|\}/', $css, $tokens, PREG_SET_ORDER );
		$out   = array();
		$media = '';
		foreach ( $tokens as $at => $token ) {
			if ( '}' === $token[0] ) {
				$media = '';
				continue;
			}
			if ( '' !== ( $token[1] ?? '' ) ) {
				$media = trim( $token[1] );
				continue;
			}
			foreach ( self::split( trim( $token[2] ) ) as $selector ) {
				$state = 'rest';
				if ( str_contains( $selector, '--featured' ) ) {
					$state = 'featured';
				} elseif ( preg_match( '/aria-current|data-sgs-nav-has-current/', $selector ) ) {
					$state = 'current';
				} elseif ( preg_match( '/:hover|sgs-pressed|:focus-visible|data-sgs-nav-has-focus/', $selector ) ) {
					$state = 'pointed';
				} elseif ( preg_match( '/aria-expanded="true"|\[open\]/', $selector ) ) {
					$state = 'open';
				}
				foreach ( explode( ';', $token[3] ) as $declaration ) {
					if ( str_contains( $declaration, ':' ) ) {
						$out[] = array(
							'at'       => $at,
							'media'    => $media,
							'selector' => $selector,
							'layer'    => self::layer( $selector ),
							'state'    => $state,
							'spec'     => self::specificity( $selector ),
							'property' => trim( strstr( $declaration, ':', true ) ),
						);
					}
				}
			}
		}
		return $out;
	}

	public function test_current_prints_after_hover_focus_and_open_at_equal_rank(): void {
		foreach ( self::MENUS as $menu ) {
			$decls   = self::declarations( $this->css( $menu, self::ATTRS ) );
			$current = array_filter( $decls, static fn( array $d ): bool => 'current' === $d['state'] );
			$covered = array();
			$lost    = array();
			foreach ( $decls as $d ) {
				if ( ! in_array( $d['state'], array( 'pointed', 'open' ), true ) ) {
					continue;
				}
				$same = array_filter( $current, static fn( array $c ): bool => $c['layer'] === $d['layer'] && $c['property'] === $d['property'] );
				if ( ! $same ) {
					continue; // Current sets nothing here, so the pointed look adds to it.
				}
				$covered[ $d['layer'] . ' ' . $d['property'] ] = true;
				$wins = array_filter( $same, static fn( array $c ): bool => $c['at'] > $d['at'] && $c['spec'] >= $d['spec'] && ( '' === $c['media'] || $c['media'] === $d['media'] ) );
				if ( ! $wins ) {
					$lost[] = $d['state'] . ' ' . $d['layer'] . ' ' . $d['property'] . ' ' . $d['media'] . ' ' . $d['selector'];
				}
			}
			$this->assertSame( array(), array_values( $lost ), $menu . ': these state rules beat the current look' );
			foreach ( array( 'box color', 'box::before background-color', 'box border-color', 'link font-weight', 'sublink color', 'sublink background-color', 'sublink font-weight' ) as $want ) {
				if ( 'sublink font-weight' === $want ) {
					continue; // No hover weight setting reaches a submenu row.
				}
				$this->assertArrayHasKey( $want, $covered, $menu . ': positive control, both a current and a hover or open rule print for ' . $want );
			}
		}
	}

	public function test_current_and_parent_rank_the_same_as_hover(): void {
		foreach ( self::MENUS as $menu ) {
			$decls = self::declarations( $this->css( $menu, self::ATTRS ) );
			$ranks = array();
			foreach ( $decls as $d ) {
				if ( in_array( $d['state'], array( 'pointed', 'open', 'current' ), true ) && 'box' === $d['layer'] && 'color' === $d['property'] ) {
					// The touch-input guard sits in :where() and adds nothing.
					$ranks[ $d['state'] ][ $d['spec'] ] = true;
				}
			}
			$this->assertSame( array( 3000 ), array_keys( $ranks['current'] ?? array() ), $menu . ': current and parent of current' );
			$this->assertSame( array( 3000 ), array_keys( $ranks['pointed'] ?? array() ), $menu . ': hover and focus' );
			$this->assertSame( array( 3000 ), array_keys( $ranks['open'] ?? array() ), $menu . ': open' );
		}
	}

	public function test_the_featured_item_still_beats_current(): void {
		foreach ( self::MENUS as $menu ) {
			$decls    = self::declarations( $this->css( $menu, self::ATTRS ) );
			$featured = array_filter( $decls, static fn( array $d ): bool => 'featured' === $d['state'] && 'box' === $d['layer'] && 'color' === $d['property'] );
			$this->assertNotEmpty( $featured, $menu );
			$first = reset( $featured );
			foreach ( $decls as $d ) {
				if ( 'current' === $d['state'] && 'box' === $d['layer'] && 'color' === $d['property'] ) {
					$this->assertTrue( $first['at'] > $d['at'] && $first['spec'] >= $d['spec'], $menu . ': featured prints after current at no lower rank' );
				}
			}
		}
	}

	public function test_a_submenu_current_look_left_unset_still_ranks_below_hover(): void {
		$attrs = self::ATTRS;
		unset( $attrs['submenuColourCurrent'], $attrs['submenuLinkBgCurrent'] );
		foreach ( self::MENUS as $menu ) {
			$decls = self::declarations( $this->css( $menu, $attrs ) );
			foreach ( array( 'color', 'background-color' ) as $property ) {
				$of      = static fn( string $state ): array => array_column( array_filter( $decls, static fn( array $d ): bool => $state === $d['state'] && 'sublink' === $d['layer'] && $property === $d['property'] ), 'at' );
				$current = $of( 'current' );
				$pointed = $of( 'pointed' );
				$this->assertTrue( $current && $pointed && max( $current ) < min( $pointed ), $menu . ': hover stays above a default ' . $property );
			}
		}
	}

	public function test_every_layer_of_an_item_has_the_items_speed(): void {
		foreach ( self::MENUS as $menu ) {
			$css    = $this->css( $menu, self::ATTRS );
			$layers = array( 'box', 'box::before', 'box::after', 'link', 'sublink' );
			if ( 'sgs-nav-drawer-menu' === $menu ) {
				$layers = array( 'box', 'box::before', 'box::after', 'link', 'sublink', 'caret', 'accordion-summary', 'sublink-marker' );
			}
			foreach ( $layers as $layer ) {
				$pattern = '/\.' . $menu . '__' . preg_quote( $layer, '/' ) . '(?![\w-]|::)[^{}]*\{[^{}]*transition:[^{};]*(?<![\w-])color var\(--sgs-nav-item-motion, var\(--wp--custom--transition--fast/';
				$this->assertMatchesRegularExpression( $pattern, $css, $menu . ' ' . $layer );
			}
			$this->assertMatchesRegularExpression( '/\.' . $menu . '__link(?![\w-])[^{}]*\{transition:[^{};]*background-color var\(--sgs-nav-item-motion/', $css, $menu . ' link' );
			// The bar's arrow has no colour of its own: it takes the box's as the box fades.
			if ( 'sgs-nav-bar-menu' === $menu ) {
				$this->assertDoesNotMatchRegularExpression( '/__caret(?![\w-])[^{}]*\{[^{}]*transition:[^{};]*(?<![\w-])color /', $css, $menu . ' caret' );
			}
			$this->assertDoesNotMatchRegularExpression( '/transition:\s*all/', $css, $menu );
			$this->assertMatchesRegularExpression( '/@media \(prefers-reduced-motion: reduce\)\{[^{}]*__box[^{}]*\{transition:none;\}/', $css, $menu );
		}
	}

	/**
	 * The `transition` values printed for a link that sits inside its item's box.
	 *
	 * @param string $css Rendered CSS.
	 */
	private static function inner_link_fades( string $css ): array {
		preg_match_all( '/([^{}]*__link:where\(:not\(\.sgs-nav-bar-menu__box\)\)[^{}]*)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$fades = array();
		foreach ( $rules as $rule ) {
			if ( preg_match( '/(?<![\w-])transition:([^;]+)/', $rule[2], $value ) ) {
				$fades[] = $value[1];
			}
		}
		return $fades;
	}

	/**
	 * A link inside the box takes the box's colour. A colour fade of its own restarts on each frame of the box's, so it
	 * trails. A link that is itself the box keeps its fade.
	 */
	public function test_a_link_inside_the_box_has_no_colour_fade_of_its_own(): void {
		$sweep = array(
			'ref'                      => 900,
			'itemColourHover'          => '#202020',
			'itemColourHoverTreatment' => 'sweep',
		);
		foreach ( array( self::ATTRS, $sweep ) as $attrs ) {
			$fades = self::inner_link_fades( $this->css( 'sgs-nav-bar-menu', $attrs ) );
			$this->assertNotEmpty( $fades );
			foreach ( $fades as $fade ) {
				$this->assertDoesNotMatchRegularExpression( '/(?<![\w-])color /', $fade );
			}
		}
		$this->assertNotEmpty( preg_grep( '/background-position /', self::inner_link_fades( $this->css( 'sgs-nav-bar-menu', $sweep ) ) ) );
	}
}
