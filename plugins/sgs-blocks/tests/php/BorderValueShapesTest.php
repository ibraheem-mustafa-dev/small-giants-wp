<?php
/**
 * Every border setting that holds a value per device paints in each shape it can hold: one block.json types as string-or-object, and
 * a width or radius typed as an object alone, whose single value is one box.
 *
 * The settings come from the block.json files, so a new block or setting is covered without an edit here. Each one is rendered
 * from its block's fixture (BorderFixtureRenderTrait) unset, as a single value, as `{ desktop: <the same value> }`, as a value
 * per device, and as a box of sides (corners for a radius). It fails when a render throws or converts an array to a string, when
 * `{ desktop }` prints other output than the single value, or when a tablet, mobile or side value reaches no CSS of its device.
 *
 * A setting whose single value paints nothing here proves nothing: fixtures/border-values.json lists it under `unproven`, and
 * one that is not listed there fails. The same file's `looks` holds the choices (a layout, a style preset) that bring out the
 * parts the block's fixture does not draw, `sides` the sides of a setting that draws fewer than four, and `desktop` the settings
 * whose control saves a desktop value only (the part exists only on desktop), which are not rendered per device.
 * A product card's `ctaChoice` colours are unproven here because they paint only on a bound product that needs a choice
 * first; ProductCardChoiceLookTest proves them.
 *
 * SGS_BORDER_DUMP=<file> writes every single-value render to a file, and SGS_BORDER_PLUGIN=<plugins/sgs-blocks of another
 * checkout> renders that checkout instead: two dumps compare what two versions print for a single value.
 *
 * Run with: php vendor/bin/phpunit --filter BorderValueShapesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BorderFixtureRenderTrait.php';

final class BorderValueShapesTest extends TestCase {
	use BorderFixtureRenderTrait;

	private const HELD = __DIR__ . '/fixtures/border-values.json';

	/** @var array{faults: array<string, string[]>, unproven: string[], painted: int}|null */
	private static ?array $survey = null;

	/**
	 * What a setting holds, from its name; '' for a setting that is not a border's.
	 *
	 * @param string $attr Attribute name.
	 */
	private static function kind( string $attr ): string {
		if ( ! preg_match( '/border|radius/i', $attr ) ) {
			return '';
		}
		foreach ( array( 'gradient' => '/gradient/i', 'colour' => '/colou?r/i', 'radius' => '/radius/i', 'style' => '/style/i', 'width' => '/width/i' ) as $kind => $pattern ) {
			if ( preg_match( $pattern, $attr ) ) {
				return $kind;
			}
		}
		return '';
	}

	/**
	 * The border settings of a block that can hold a value per device: name => kind. A width or radius that is always an object
	 * has the kind `width-box` or `radius-box`.
	 *
	 * @param string $name Block name.
	 * @return array<string, string>
	 */
	private static function settings( string $name ): array {
		$out = array();
		foreach ( (array) ( self::block_json( $name )['attributes'] ?? array() ) as $attr => $def ) {
			$types = (array) ( $def['type'] ?? array() );
			$kind  = self::kind( (string) $attr );
			if ( '' === $kind || ! in_array( 'object', $types, true ) ) {
				continue;
			}
			if ( in_array( 'string', $types, true ) ) {
				$out[ (string) $attr ] = $kind;
			} elseif ( in_array( $kind, array( 'width', 'radius' ), true ) ) {
				$out[ (string) $attr ] = $kind . '-box';
			}
		}
		return $out;
	}

	/**
	 * The values one setting is tested with. Every colour and length is the setting's own, so finding it in a render finds what
	 * that setting painted; a style has the keywords CSS gives it, so a style is tested alone.
	 *
	 * @param string $kind Setting kind.
	 * @param int    $n    The setting's number within its block.
	 * @return array{single: string, tablet: string, sides: array<int|string, string>}
	 */
	private static function values( string $kind, int $n ): array {
		$colour = static fn( int $slot ): string => sprintf( '#%06x', $slot * 0x100000 + 0x0a0b0 + $n );
		$one    = array();
		foreach ( array( 1, 2, 3, 4 ) as $slot ) {
			$one[] = match ( $kind ) {
				'colour'   => $colour( 10 + $slot ),
				'gradient' => 'linear-gradient(91deg,' . $colour( 5 + $slot ) . ',#0a0b0c)',
				'style'    => array( 1 => 'double', 2 => 'groove', 3 => 'ridge', 4 => 'outset' )[ $slot ],
				default    => ( 1000 + $n ) . '.' . $slot . $slot . 'px',
			};
		}
		return array(
			'single' => $one[0],
			'tablet' => $one[1],
			'sides'  => match ( $kind ) {
				'radius', 'radius-box' => array( 'topLeft' => $one[2], 'bottomRight' => $one[3] ),
				'gradient' => array( $one[2] ),
				default    => array( 'top' => $one[2], 'bottom' => $one[3] ),
			},
		);
	}

	/**
	 * A setting's value in one shape.
	 *
	 * @param string $shape single, desktop, tiers or box.
	 * @param string $kind  Setting kind.
	 * @param int    $n     The setting's number within its block.
	 * @return string|array<string, mixed>
	 */
	private static function shaped( string $shape, string $kind, int $n ) {
		$v      = self::values( $kind, $n );
		$last   = 'gradient' === $kind ? $v['sides'][0] : $v['sides'];
		$whole  = static fn( string $value ) => match ( $kind ) {
			'width-box'  => array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $value ),
			'radius-box' => array_fill_keys( array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ), $value ),
			default      => $value,
		};
		$single = $whole( $v['single'] );
		return match ( $shape ) {
			'single'  => $single,
			'desktop' => array( 'desktop' => $single ),
			'tiers'   => array( 'desktop' => $single, 'tablet' => $whole( $v['tablet'] ), 'mobile' => $last ),
			'box'     => 'gradient' === $kind ? $single : $v['sides'],
		};
	}

	/**
	 * What a render of one shape shows to be wrong with one setting.
	 *
	 * @param string               $shape  desktop, tiers or box.
	 * @param string               $kind   Setting kind.
	 * @param int                  $n      The setting's number within its block.
	 * @param array<string, mixed> $render The render.
	 * @param string               $single What the single value printed.
	 * @param string[]             $drawn  The sides the setting draws; none for all.
	 * @return string[]
	 */
	private static function faults_of( string $shape, string $kind, int $n, array $render, string $single, array $drawn ): array {
		if ( ! $render['ok'] || $render['notices'] ) {
			return array( $shape . ' breaks: ' . trim( $render['error'] . ' ' . implode( ' ', $render['notices'] ) ) );
		}
		if ( 'desktop' === $shape ) {
			return self::printed( $render ) === $single ? array() : array( 'desktop prints other output than the single value' );
		}
		$v          = self::values( $kind, $n );
		$v['sides'] = $drawn ? array_intersect_key( $v['sides'], array_flip( $drawn ) ) : $v['sides'];

		$css = strtolower( $render['css'] );
		$out = array();
		if ( 'tiers' === $shape && false === strpos( self::media_css( $css, '1023' ), $v['tablet'] ) ) {
			$out[] = 'the tablet value paints nothing';
		}
		foreach ( 'gradient' === $kind && 'box' === $shape ? array() : $v['sides'] as $side => $value ) {
			if ( false === strpos( 'tiers' === $shape ? self::media_css( $css, '767' ) : $css, $value ) ) {
				$out[] = 'tiers' === $shape ? "the mobile value ($side) paints nothing" : "the $side value of a box paints nothing";
			}
		}
		return $out;
	}

	/**
	 * The attributes a setting's part needs before the setting can paint: the fixture's partners, and the off-by-default
	 * switch with the longest name the setting's name starts with.
	 *
	 * @param string $name Block name.
	 * @param string $attr Setting.
	 * @return array<string, mixed>
	 */
	private static function partners( string $name, string $attr ): array {
		$fixture = self::fixture( $name );
		$out     = (array) ( $fixture['preconditions'][ $attr ] ?? array() );
		foreach ( (array) ( $fixture['familyPreconditions'] ?? array() ) as $stem => $attrs ) {
			$out += 0 === strpos( $attr, (string) $stem ) ? $attrs : array();
		}
		$best = '';
		foreach ( (array) self::block_json( $name )['attributes'] as $key => $def ) {
			if ( 'boolean' === ( $def['type'] ?? '' ) && preg_match( '/^(?:show|enable|has|use)([A-Z]\w*)$/', (string) $key, $m ) && 0 === strpos( $attr, lcfirst( $m[1] ) ) && strlen( (string) $key ) > strlen( $best ) ) {
				$best = (string) $key;
			}
		}
		return $out + ( '' !== $best ? array( $best => true ) : array() );
	}

	/**
	 * What fixtures/border-values.json holds.
	 *
	 * @return array{looks: array<string, array<int, array<string, mixed>>>, sides: array<string, string[]>, desktop: string[], unproven: string[]}
	 */
	private static function listed(): array {
		return json_decode( (string) file_get_contents( self::HELD ), true, 512, JSON_THROW_ON_ERROR );
	}

	/**
	 * The choices a block is rendered with over its fixture: none, each of the fixture's variants, then the listed ones.
	 *
	 * @param string $name Block name.
	 * @return array<int, array<string, mixed>>
	 */
	private static function choices( string $name ): array {
		$out = array_merge( array( array() ), array_map( static fn( $v ) => (array) $v, (array) ( self::fixture( $name )['variants'] ?? array() ) ), self::listed()['looks'][ $name ] ?? array() );
		return array_values( array_unique( $out, SORT_REGULAR ) );
	}

	/**
	 * The attributes of one look: the block's fixture with the choices over it, and a width on every border.
	 *
	 * @param string               $name    Block name.
	 * @param array<string, mixed> $choices Choices.
	 * @return array<string, mixed>
	 */
	private static function look( string $name, array $choices ): array {
		$fixture = self::fixture( $name );
		$out     = array_merge( (array) ( $fixture['attributes'] ?? array() ), (array) ( $fixture['checkAttributes'] ?? array() ), $choices );
		foreach ( (array) ( self::block_json( $name )['attributes'] ?? array() ) as $attr => $def ) {
			$types = (array) ( $def['type'] ?? array() );
			if ( 'width' === self::kind( (string) $attr ) ) {
				$out[ $attr ] = in_array( 'object', $types, true ) ? array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), '3px' ) : ( in_array( 'string', $types, true ) ? '3px' : 3 );
			}
		}
		return array_filter( $out, static fn( $v ) => null !== $v );
	}

	/**
	 * What a render printed, for comparison: the CSS and the markup, instance ids and the time of the render (a countdown's
	 * numbers) masked. A block that hands its attributes to a script prints them in its markup, so a `{"desktop": "x"}` there reads as `"x"`,
	 * and a `{"desktop": {box}}` as `{box}`.
	 *
	 * @param array<string, mixed> $render Render result.
	 */
	private static function printed( array $render ): string {
		if ( ! $render['ok'] ) {
			return 'FAILED ' . $render['error'];
		}
		$markup = preg_replace(
			array( '#<style\b[^>]*>.*?</style>#s', '/\bdatetime="[^"]*"/', '/>\s*\d+\s*</', '/\{("|&quot;)desktop\1:(\1[^{}]*?\1|\{[^{}]*\})\}/' ),
			array( '', 'datetime=""', '>N<', '$2' ),
			$render['html']
		);
		return self::masked( $render['css'] . "\n/* markup */\n" . $markup );
	}

	/**
	 * The CSS inside the media queries that end at a width.
	 *
	 * @param string $css CSS.
	 * @param string $max The query's width, e.g. '1023'.
	 */
	private static function media_css( string $css, string $max ): string {
		preg_match_all( '/@media[^{]*max-width:\s*' . $max . '[^{]*(\{(?:[^{}]|(?1))*\})/', $css, $m );
		return implode( "\n", $m[1] );
	}

	/**
	 * Render jobs, each distinct one once.
	 *
	 * @param array<string, array{0: string, 1: array<string, mixed>}> $jobs Jobs by key.
	 * @return array<string, array<string, mixed>>
	 */
	private static function render_once( array $jobs ): array {
		$keys   = array_map( static fn( $job ) => md5( serialize( $job ) ), $jobs );
		$unique = array();
		foreach ( $jobs as $id => $job ) {
			$unique[ $keys[ $id ] ] = $job;
		}
		$done = self::render_fixtures( $unique );
		return array_map( static fn( $key ) => $done[ $key ], $keys );
	}

	/**
	 * Find, for each setting, attributes under which its single value paints.
	 *
	 * Each look is rendered with every flat setting of the block set, then with the gradients too, and once for each style (a style
	 * keyword is not the setting's own, so the others are left out). A setting no look paints that way is tried alone in the
	 * looks the fixture and the list name.
	 *
	 * @param array<string, array<string, string>> $blocks Block name => its settings.
	 * @return array<string, array<string, array<string, mixed>>> Block name => setting => attributes.
	 */
	private static function painting_attributes( array $blocks ): array {
		$found   = array_fill_keys( array_keys( $blocks ), array() );
		$choices = array_combine( array_keys( $blocks ), array_map( array( self::class, 'choices' ), array_keys( $blocks ) ) );
		foreach ( array( 'together', 'alone' ) as $way ) {
			for ( $i = 0; $i < max( array_map( 'count', $choices ) ); $i++ ) {
				$jobs = array();
				foreach ( $blocks as $name => $settings ) {
					$open = array_diff_key( $settings, $found[ $name ] );
					if ( ! isset( $choices[ $name ][ $i ] ) || ! $open ) {
						continue;
					}
					$look = self::look( $name, $choices[ $name ][ $i ] );
					$set  = array();
					$all  = $look;
					foreach ( array_keys( $settings ) as $n => $attr ) {
						$partners = self::partners( $name, $attr );
						// A precondition that names the render (`metadata.name`, such as the mega panel's drawer copy) puts the
						// whole render in another context, so its setting is tried alone and never folds the others into it.
						if ( 'together' === $way && isset( $partners['metadata'] ) ) {
							continue;
						}
						$set[ $settings[ $attr ] ][ $attr ] = self::shaped( 'single', $settings[ $attr ], $n );
						$all                               += $partners;
					}
					$flat = array_merge( $set['colour'] ?? array(), $set['radius'] ?? array(), $set['width'] ?? array(), $set['radius-box'] ?? array(), $set['width-box'] ?? array() );
					if ( 'together' === $way && array_intersect_key( $flat, $open ) ) {
						$jobs[ "$name|flat" ] = array( $name, array_merge( $all, $flat ) );
					}
					if ( 'together' === $way && array_intersect_key( $set['gradient'] ?? array(), $open ) ) {
						$jobs[ "$name|gradient" ] = array( $name, array_merge( $all, $flat, $set['gradient'] ) );
					}
					foreach ( array_keys( $settings ) as $n => $attr ) {
						if ( isset( $open[ $attr ] ) && ( 'alone' === $way || 'style' === $settings[ $attr ] ) ) {
							$jobs[ "$name|$attr" ] = array( $name, array_merge( 'alone' === $way ? array_merge( $look, self::partners( $name, $attr ) ) : array_merge( $all, $flat ), array( $attr => self::shaped( 'single', $settings[ $attr ], $n ) ) ) );
						}
					}
				}
				foreach ( self::render_once( $jobs ) as $id => $render ) {
					list( $name, $which ) = explode( '|', $id );

					$css = strtolower( $render['css'] );
					foreach ( array_keys( $blocks[ $name ] ) as $n => $attr ) {
						$kind  = $blocks[ $name ][ $attr ];
						$tried = $attr === $which || ( 'style' !== $kind && ( 'gradient' === $which || ( 'flat' === $which && 'gradient' !== $kind ) ) );
						if ( $tried && ! isset( $found[ $name ][ $attr ] ) && false !== strpos( $css, self::values( $kind, $n )['single'] ) ) {
							$found[ $name ][ $attr ] = $jobs[ $id ][1];
						}
					}
				}
			}
		}
		return $found;
	}

	/**
	 * Render every setting in every shape.
	 *
	 * The settings of a block that paint under the same attributes are first changed to a shape together; only where that shows
	 * a fault, and for a style per device or side, is each one rendered by itself.
	 *
	 * @return array{faults: array<string, string[]>, unproven: string[], painted: int}
	 */
	private static function survey(): array {
		if ( null !== self::$survey ) {
			return self::$survey;
		}
		$blocks = array_filter( array_combine( self::rendered_blocks(), array_map( array( self::class, 'settings' ), self::rendered_blocks() ) ) );
		if ( '' !== (string) getenv( 'SGS_BORDER_ONLY' ) ) {
			$blocks = array_intersect_key( $blocks, array_flip( explode( ',', (string) getenv( 'SGS_BORDER_ONLY' ) ) ) );
		}
		$drawn    = self::listed()['sides'];
		$desktop  = self::listed()['desktop'];
		$found    = self::painting_attributes( $blocks );
		$unproven = array();
		$groups   = array();
		$jobs     = array();
		foreach ( $blocks as $name => $settings ) {
			foreach ( array_keys( $settings ) as $n => $attr ) {
				if ( ! isset( $found[ $name ][ $attr ] ) ) {
					$unproven[] = "$name $attr";
					continue;
				}
				$at = $name . '|' . md5( serialize( $found[ $name ][ $attr ] ) );

				$groups[ $at ][ $attr ] = $n;
				$jobs[ "$at|single" ]   = array( $name, $found[ $name ][ $attr ] );
				foreach ( array( 'desktop', 'tiers', 'box' ) as $shape ) {
					if ( ( 'style' !== $settings[ $attr ] || 'desktop' === $shape ) && ! ( 'tiers' === $shape && in_array( "$name $attr", $desktop, true ) ) ) {
						$jobs[ "$at|$shape" ]           = $jobs[ "$at|$shape" ] ?? array( $name, $found[ $name ][ $attr ] );
						$jobs[ "$at|$shape" ][1][ $attr ] = self::shaped( $shape, $settings[ $attr ], $n );
					}
				}
			}
		}
		$done  = self::render_once( $jobs );
		$alone = array();
		foreach ( $groups as $at => $attrs ) {
			$name = strstr( $at, '|', true );
			foreach ( array( 'desktop', 'tiers', 'box' ) as $shape ) {
				$bad = false;
				foreach ( $attrs as $attr => $n ) {
					$kind = $blocks[ $name ][ $attr ];
					if ( 'tiers' === $shape && in_array( "$name $attr", $desktop, true ) ) {
						continue;
					}
					$bad  = $bad || ( ( 'style' !== $kind || 'desktop' === $shape ) && self::faults_of( $shape, $kind, $n, $done[ "$at|$shape" ], self::printed( $done[ "$at|single" ] ), $drawn[ "$name $attr" ] ?? array() ) );
				}
				foreach ( $attrs as $attr => $n ) {
					$kind = $blocks[ $name ][ $attr ];
					if ( ( $bad || ( 'style' === $kind && 'desktop' !== $shape ) ) && ! ( 'tiers' === $shape && in_array( "$name $attr", $desktop, true ) ) ) {
						$alone[ "$at|$shape|$attr" ] = array( $name, array_merge( $found[ $name ][ $attr ], array( $attr => self::shaped( $shape, $kind, $n ) ) ) );
					}
				}
			}
		}
		$faults = array();
		foreach ( self::render_once( $alone ) as $id => $render ) {
			list( $name, $hash, $shape, $attr ) = explode( '|', $id );

			$what = self::faults_of( $shape, $blocks[ $name ][ $attr ], $groups[ "$name|$hash" ][ $attr ], $render, self::printed( $done[ "$name|$hash|single" ] ), $drawn[ "$name $attr" ] ?? array() );
			if ( $what ) {
				$faults[ "$name $attr" ] = array_merge( $faults[ "$name $attr" ] ?? array(), $what );
			}
		}
		$file = (string) getenv( 'SGS_BORDER_DUMP' );
		if ( '' !== $file ) {
			$singles = array();
			foreach ( $done as $id => $render ) {
				if ( str_ends_with( $id, '|single' ) ) {
					$singles[ $id ] = $render['css'] . "\n" . $render['html'];
				}
			}
			file_put_contents( $file, json_encode( $singles, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES ) );
		}
		ksort( $faults );
		sort( $unproven );
		self::$survey = array(
			'faults'   => $faults,
			'unproven' => $unproven,
			'painted'  => array_sum( array_map( 'count', $found ) ),
		);
		return self::$survey;
	}

	public function test_every_border_setting_paints_in_every_shape_its_type_allows(): void {
		$survey = self::survey();
		$lines  = array();
		foreach ( $survey['faults'] as $id => $what ) {
			$lines[] = $id . "\n    " . implode( "\n    ", $what );
		}
		$this->assertGreaterThan( 0, $survey['painted'] );
		$this->assertSame( array(), $lines, count( $lines ) . ' of ' . ( $survey['painted'] + count( $survey['unproven'] ) ) . " settings:\n" . implode( "\n", $lines ) );
	}

	public function test_every_setting_the_survey_cannot_paint_is_listed(): void {
		$listed = self::listed()['unproven'];
		$found  = self::survey()['unproven'];
		$this->assertSame( array(), array_values( array_diff( $found, $listed ) ), 'These settings print nothing for a single value here: give the block fixture what they need, or list them.' );
		if ( '' === (string) getenv( 'SGS_BORDER_ONLY' ) ) {
			$this->assertSame( array(), array_values( array_diff( $listed, $found ) ), 'These settings paint now: take them off the list.' );
		}
	}
}
