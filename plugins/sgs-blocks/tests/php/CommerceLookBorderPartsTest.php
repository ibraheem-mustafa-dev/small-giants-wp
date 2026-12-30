<?php
/**
 * The cart and checkout look extension's borders and the product filter look's borders print the declarations they
 * printed before they moved onto the shared assembler (sgs_border_element_decls), and the assembler adds what the hand-built
 * rules never printed: a hover colour, a per-side or per-device width and corner.
 *
 * The "before" half was recorded on the commit before the move (fix/border-4: the cards already on the assembler, the field's
 * edge, the stepper's corner, the table's two corner columns and the filter chips, count pill and sort select painted by hand)
 * with the same cases and the same extractor (tests/php/fixtures/border-parts/css-border-decls.php: border declarations, a
 * shorthand and its longhands compared equal), and is kept as the proof afterwards. Values are what today's saved content holds:
 * a width as a box or a tier object of boxes, style and colour as strings, a corner as a corner object per device, a filter
 * width and corner as one length, a table corner as a length per device.
 *
 * Each writer runs in a child process (its include files define functions this PHPUnit process must not load).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceLookBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookBorderPartsTest extends TestCase {

	/**
	 * Card prefixes and the block each one's element exists on.
	 */
	private const CARD_BLOCKS = array(
		'sgsItem'        => 'cart',
		'sgsItemImage'   => 'cart',
		'sgsSummary'     => 'cart',
		'sgsStep'        => 'checkout',
		'sgsOption'      => 'checkout',
		'sgsNotice'      => 'checkout',
		'sgsBar'         => 'checkout',
		'sgsItemStepper' => 'cart',
	);

	private const CARDS_BEFORE = array(
		'sgsItem cart set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsItem cart unset' => array(),
		'sgsItem cart tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsItemImage cart set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsItemImage cart unset' => array(),
		'sgsItemImage cart tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsSummary cart set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsSummary cart unset' => array(),
		'sgsSummary cart tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsStep checkout set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsStep checkout unset' => array(),
		'sgsStep checkout tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsOption checkout set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsOption checkout unset' => array(),
		'sgsOption checkout tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsNotice checkout set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsNotice checkout unset' => array(),
		'sgsNotice checkout tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsBar checkout set' => array(
			'@media(max-width:1023.98px) border-top-left-radius:4px',
			'border-bottom-left-radius:8px',
			'border-bottom-right-radius:8px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:8px',
			'border-top-right-radius:8px',
			'border-width:2px 2px 2px 2px',
		),
		'sgsBar checkout unset' => array(),
		'sgsBar checkout tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsItemStepper cart set' => array(
			'border-bottom-left-radius:12px',
			'border-bottom-right-radius:12px',
			'border-color:#3a2a22',
			'border-style:dashed',
			'border-top-left-radius:12px',
			'border-top-right-radius:12px',
			'border-width:2px 2px 2px 2px',
			'overflow:hidden',
		),
		'sgsItemStepper cart unset' => array(),
		'sgsItemStepper cart tier width' => array(
			'@media(max-width:1023.98px) border-style:solid',
			'@media(max-width:1023.98px) border-width:1px 1px 1px 1px',
			'border-color:#3a2a22',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
		'sgsButton cart set' => array(
			'border-color:#222222',
			'border-style:solid',
			'border-width:3px 3px 3px 3px',
		),
		'sgsField cart set' => array(
			'@media(max-width:767.98px) border-top-left-radius:2px',
			'border-bottom-left-radius:6px',
			'border-bottom-right-radius:6px',
			'border-color:#333333',
			'border-style:solid',
			'border-top-left-radius:6px',
			'border-top-right-radius:6px',
			'border-width:1px 1px 1px 1px',
		),
		'sgsField cart width only' => array(
			'border-bottom-left-radius:6px',
			'border-bottom-right-radius:6px',
			'border-style:solid',
			'border-top-left-radius:6px',
			'border-top-right-radius:6px',
			'border-width:1px 1px 1px 1px',
		),
		'sgsSummaryFill checkout radius' => array(
			'@media(max-width:1023.98px) border-bottom-left-radius:6px',
			'@media(max-width:1023.98px) border-bottom-right-radius:6px',
			'@media(max-width:1023.98px) border-top-left-radius:6px',
			'@media(max-width:1023.98px) border-top-right-radius:6px',
			'border-bottom-left-radius:10px',
			'border-bottom-right-radius:10px',
			'border-top-left-radius:10px',
			'border-top-right-radius:10px',
		),
		'sgsCheckboxInput checkout radius' => array(
			'@media(max-width:767.98px) border-bottom-left-radius:2px',
			'@media(max-width:767.98px) border-bottom-right-radius:2px',
			'@media(max-width:767.98px) border-top-left-radius:2px',
			'@media(max-width:767.98px) border-top-right-radius:2px',
			'border-bottom-left-radius:4px',
			'border-bottom-right-radius:4px',
			'border-top-left-radius:4px',
			'border-top-right-radius:4px',
		),
	);

	// The one declaration the move adds: a chip width now prints on `border-style:solid` (the assembler's rule: a width paints solid
	// unless a style says otherwise; WooCommerce's chip already draws its border solid, so the chip looks the same).
	private const FILTER_BEFORE = array(
		'chips width radius string' => array(
			'border-bottom-left-radius:12px',
			'border-bottom-right-radius:12px',
			'border-style:solid',
			'border-top-left-radius:12px',
			'border-top-right-radius:12px',
			'border-width:2px 2px 2px 2px',
		),
		'chips unset' => array(),
		'count pill default' => array(
			'border-bottom-left-radius:999px',
			'border-bottom-right-radius:999px',
			'border-top-left-radius:999px',
			'border-top-right-radius:999px',
		),
		'count pill radius' => array(
			'border-bottom-left-radius:6px',
			'border-bottom-right-radius:6px',
			'border-top-left-radius:6px',
			'border-top-right-radius:6px',
		),
		'count radius pill off' => array(),
		'sort string' => array(
			'border-bottom-left-radius:999px',
			'border-bottom-right-radius:999px',
			'border-color:#3A2A22',
			'border-style:solid',
			'border-top-left-radius:999px',
			'border-top-right-radius:999px',
			'border-width:2px 2px 2px 2px',
		),
		'sort unset' => array(),
		'sort hover' => array(
			'border-color:#3A2A22',
			'border-color:#B0306A',
			'border-style:solid',
			'border-width:2px 2px 2px 2px',
		),
	);

	/**
	 * A box with the same length on every side.
	 *
	 * @param string $v CSS length.
	 * @return array<string, string>
	 */
	private static function box( string $v ): array {
		return array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $v );
	}

	/**
	 * A corner object with the same length on every corner.
	 *
	 * @param string $v CSS length.
	 * @return array<string, string>
	 */
	private static function corners( string $v ): array {
		return array_fill_keys( array( 'topLeft', 'topRight', 'bottomLeft', 'bottomRight' ), $v );
	}

	/**
	 * The border declarations each case prints, from a child process.
	 *
	 * @param string                                                  $setup PHP that loads the writer.
	 * @param string                                                  $call  PHP expression of the CSS for `$kind` (block or look kind) and `$attrs`.
	 * @param array<string, array{0: string, 1: array<string,mixed>}> $cases Case name => [ kind, attributes ].
	 * @param string[]                                                $keep  'hover' to keep the declarations of hover and focus rules.
	 * @return array<string, string[]>
	 */
	private function run_cases( string $setup, string $call, array $cases, array $keep = array() ): array {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsclb' );
		$code   = "<?php\n" . $setup . "\nrequire_once " . var_export( $root . '/tests/php/fixtures/border-parts/css-border-decls.php', true ) . ";\n"
			. '$cases = json_decode( ' . var_export( json_encode( $cases ), true ) . ", true );\n"
			. '$keep = json_decode( ' . var_export( json_encode( $keep ), true ) . ", true );\n"
			. "\$out = array();\nforeach ( \$cases as \$name => list( \$kind, \$attrs ) ) {\n\t\$css = " . $call . ";\n\t\$out[ \$name ] = sgs_test_border_decls( \$css, \$keep );\n}\necho json_encode( \$out );\n";
		file_put_contents( $script, $code );
		try {
			$raw = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $raw, true );
		$this->assertIsArray( $decoded, 'the child process printed JSON: ' . substr( $raw, 0, 300 ) );
		return $decoded;
	}

	/**
	 * Run cart and checkout look cases.
	 *
	 * @param array<string, array{0: string, 1: array<string,mixed>}> $cases Case name => [ block, attributes ].
	 * @param string[]                                                $keep  'hover' to keep hover and focus rules.
	 * @return array<string, string[]>
	 */
	private function look( array $cases, array $keep = array() ): array {
		$root  = dirname( __DIR__, 2 ) . '/';
		$setup = "define( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';";
		return $this->run_cases( $setup, "\\SGS\\Blocks\\sgs_commerce_look_css( \$attrs, \$kind, 'sgs-x' )", $cases, $keep );
	}

	/**
	 * Run product filter look cases ( kind 'chips' or 'sort' ).
	 *
	 * @param array<string, array{0: string, 1: array<string,mixed>}> $cases Case name => [ kind, attributes ].
	 * @param string[]                                                $keep  'hover' to keep hover and focus rules.
	 * @return array<string, string[]>
	 */
	private function filter( array $cases, array $keep = array() ): array {
		$root  = dirname( __DIR__, 2 ) . '/';
		$setup = "define( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire " . var_export( $root . 'tests/php/fixtures/border-parts/filter-look-stubs.php', true ) . ";\n"
			. "require ABSPATH . 'includes/product-filter-look.php';";
		$call  = "( 'chips' === \$kind ? \\SGS\\Blocks\\sgs_filter_look_chips_css( \$attrs, 'sgs-look-1' ) : \\SGS\\Blocks\\sgs_filter_look_sort_css( \$attrs, 'sgs-look-1' ) )";
		return $this->run_cases( $setup, $call, $cases, $keep );
	}

	/**
	 * The card, stepper, button, field and table-corner cases saved the way today's content saves them.
	 *
	 * @return array<string, array{0: string, 1: array<string,mixed>}>
	 */
	private static function card_cases(): array {
		$tier  = array(
			'desktop' => self::box( '2px' ),
			'tablet'  => self::box( '1px' ),
		);
		$cases = array();
		foreach ( self::CARD_BLOCKS as $prefix => $block ) {
			$set = array(
				$prefix . 'BorderWidth'  => self::box( '2px' ),
				$prefix . 'BorderStyle'  => 'dashed',
				$prefix . 'BorderColour' => '#3a2a22',
			);
			if ( 'sgsItemStepper' === $prefix ) {
				$set['sgsItemStepperRadius'] = '12px';
			} else {
				$set[ $prefix . 'BorderRadius' ] = array(
					'desktop' => self::corners( '8px' ),
					'tablet'  => array( 'topLeft' => '4px' ),
				);
			}
			$cases[ $prefix . ' ' . $block . ' set' ]        = array( $block, $set );
			$cases[ $prefix . ' ' . $block . ' unset' ]      = array( $block, array() );
			$cases[ $prefix . ' ' . $block . ' tier width' ] = array(
				$block,
				array(
					$prefix . 'BorderWidth'  => $tier,
					$prefix . 'BorderColour' => '#3a2a22',
				),
			);
		}
		$cases['sgsButton cart set']                = array(
			'cart',
			array(
				'sgsButtonBorderWidth'  => self::box( '3px' ),
				'sgsButtonBorderStyle'  => 'solid',
				'sgsButtonBorderColour' => '#222222',
			),
		);
		$cases['sgsField cart set']                 = array(
			'cart',
			array(
				'sgsFieldBorderWidth'  => self::box( '1px' ),
				'sgsFieldBorderStyle'  => 'solid',
				'sgsFieldBorderColour' => '#333333',
				'sgsFieldBorderRadius' => array(
					'desktop' => self::corners( '6px' ),
					'mobile'  => array( 'topLeft' => '2px' ),
				),
			),
		);
		$cases['sgsField cart width only']          = array(
			'cart',
			array(
				'sgsFieldBorderWidth'  => self::box( '1px' ),
				'sgsFieldBorderRadius' => array( 'desktop' => self::corners( '6px' ) ),
			),
		);
		$cases['sgsSummaryFill checkout radius']    = array(
			'checkout',
			array(
				'sgsSummaryFillRadius' => array(
					'desktop' => '10px',
					'tablet'  => '6px',
				),
			),
		);
		$cases['sgsCheckboxInput checkout radius']  = array(
			'checkout',
			array(
				'sgsCheckboxInputRadius' => array(
					'desktop' => '4px',
					'mobile'  => '2px',
				),
			),
		);
		return $cases;
	}

	/**
	 * The filter look cases saved the way today's content saves them (one length for a width or a corner).
	 *
	 * @return array<string, array{0: string, 1: array<string,mixed>}>
	 */
	private static function filter_cases(): array {
		return array(
			'chips width radius string' => array(
				'chips',
				array(
					'sgsChipBorderWidth' => '2px',
					'sgsChipRadius'      => '12px',
				),
			),
			'chips unset'               => array( 'chips', array() ),
			'count pill default'        => array( 'chips', array( 'sgsChipCountPill' => true ) ),
			'count pill radius'         => array(
				'chips',
				array(
					'sgsChipCountPill'   => true,
					'sgsChipCountRadius' => '6px',
				),
			),
			'count radius pill off'     => array( 'chips', array( 'sgsChipCountRadius' => '6px' ) ),
			'sort string'               => array(
				'sort',
				array(
					'sgsSortBorderColour' => '#3A2A22',
					'sgsSortBorderWidth'  => '2px',
					'sgsSortBorderRadius' => '999px',
				),
			),
			'sort unset'                => array( 'sort', array() ),
			'sort hover'                => array(
				'sort',
				array(
					'sgsSortBorderWidth'       => '2px',
					'sgsSortBorderColour'      => '#3A2A22',
					'sgsSortHoverBorderColour' => '#B0306A',
					'sgsSortHoverBackground'   => '#F9CF6E',
				),
			),
		);
	}

	/**
	 * Every card, the stepper, the primary button, the field and the table's corner columns print what they printed before.
	 */
	public function test_look_borders_print_what_they_printed_before(): void {
		$got = $this->look( self::card_cases() );
		foreach ( self::CARDS_BEFORE as $name => $expected ) {
			$this->assertSame( $expected, $got[ $name ], $name );
		}
		$this->assertSame( count( self::CARDS_BEFORE ), count( $got ) );
	}

	/**
	 * The filter chips, the count pill and the sort select print what they printed before for a width and corner saved as one length.
	 */
	public function test_filter_look_borders_print_what_they_printed_before(): void {
		$got = $this->filter( self::filter_cases(), array( 'hover' ) );
		foreach ( self::FILTER_BEFORE as $name => $expected ) {
			$this->assertSame( $expected, $got[ $name ], $name );
		}
	}

	/**
	 * The table rows that list the corner radius column, as `[ attribute name, block ]`.
	 *
	 * @return array<int, array{0: string, 1: string}>
	 */
	private static function radius_rows(): array {
		$table = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/woocommerce/commerce-look/selectors.json' ), true );
		$out   = array();
		foreach ( $table['rows'] as $id => $row ) {
			if ( ! in_array( 'radius', (array) ( $row['columns'] ?? array() ), true ) ) {
				continue;
			}
			$prefix = ! empty( $row['prefix'] ) ? $row['prefix'] : 'sgs' . str_replace( ' ', '', ucwords( str_replace( '_', ' ', $id ) ) );
			$out[]  = array( $prefix . 'Radius', ! empty( $row['checkout'] ) ? 'checkout' : 'cart' );
		}
		return $out;
	}

	/**
	 * A hover colour prints a hover rule on every card, the stepper, the button and the field.
	 */
	public function test_a_hover_colour_prints_a_hover_rule_on_each_look_border(): void {
		$cases = array();
		foreach ( self::CARD_BLOCKS as $prefix => $block ) {
			$cases[ $prefix ] = array(
				$block,
				array(
					$prefix . 'BorderWidth'       => self::box( '2px' ),
					$prefix . 'BorderColour'      => '#3a2a22',
					$prefix . 'BorderColourHover' => '#b0306a',
				),
			);
		}
		foreach ( array( 'sgsButton', 'sgsField' ) as $prefix ) {
			$cases[ $prefix ] = array(
				'cart',
				array(
					$prefix . 'BorderWidth'       => self::box( '2px' ),
					$prefix . 'BorderColour'      => '#3a2a22',
					$prefix . 'BorderColourHover' => '#b0306a',
				),
			);
		}
		$got = $this->look( $cases, array( 'only-hover' ) );
		foreach ( array_keys( $cases ) as $name ) {
			// A field also keeps its own frame on the box being typed in, which is a focus rule.
			$typed = 'sgsField' === $name ? array( 'border-style:solid', 'border-width:2px 2px 2px 2px' ) : array();
			$this->assertSame( array_merge( array( 'border-color:#b0306a' ), $typed ), $got[ $name ], $name . ' paints its hover colour on :hover, and no other colour there' );
		}
		// Negative control: no hover colour, no hover rule.
		$none = $this->look(
			array(
				'item' => array(
					'cart',
					array(
						'sgsItemBorderWidth'  => self::box( '2px' ),
						'sgsItemBorderColour' => '#3a2a22',
					),
				),
			),
			array( 'only-hover' )
		);
		$this->assertSame( array(), $none['item'] );
	}

	/**
	 * A width, a style and a corner per device print through the assembler into each device's media query.
	 */
	public function test_per_side_and_per_device_values_print_in_their_media_queries(): void {
		$got = $this->look(
			array(
				'item'  => array(
					'cart',
					array(
						'sgsItemBorderWidth' => array(
							'desktop' => self::box( '2px' ),
							'mobile'  => array( 'top' => '4px' ),
						),
						'sgsItemBorderStyle' => array(
							'desktop' => 'solid',
							'mobile'  => array( 'top' => 'dashed' ),
						),
					),
				),
				'table' => array(
					'checkout',
					array(
						'sgsSummaryFillRadius' => array(
							'desktop' => self::corners( '10px' ),
							'tablet'  => array( 'topLeft' => '6px' ),
						),
					),
				),
			)
		);
		$this->assertSame(
			array(
				'@media(max-width:767.98px) border-top-style:dashed',
				'@media(max-width:767.98px) border-width:4px 2px 2px 2px',
				'border-style:solid',
				'border-width:2px 2px 2px 2px',
			),
			$got['item']
		);
		$this->assertSame(
			array(
				'@media(max-width:1023.98px) border-top-left-radius:6px',
				'border-bottom-left-radius:10px',
				'border-bottom-right-radius:10px',
				'border-top-left-radius:10px',
				'border-top-right-radius:10px',
			),
			$got['table']
		);
	}

	/**
	 * A field's border colour per device and per side prints on the controls.
	 */
	public function test_a_field_border_colour_prints_per_device_and_per_side(): void {
		$got = $this->look(
			array(
				'device' => array(
					'checkout',
					array(
						'sgsFieldBorderWidth'  => self::box( '2px' ),
						'sgsFieldBorderColour' => array( 'desktop' => '#111111', 'tablet' => '#222222', 'mobile' => '#333333' ),
					),
				),
				'side'   => array(
					'checkout',
					array(
						'sgsFieldBorderWidth'  => self::box( '2px' ),
						'sgsFieldBorderColour' => array( 'top' => '#444444', 'bottom' => '#555555' ),
					),
				),
			)
		);
		$this->assertContains( 'border-color:#111111', $got['device'] );
		$this->assertContains( '@media(max-width:1023.98px) border-color:#222222', $got['device'] );
		$this->assertContains( '@media(max-width:767.98px) border-color:#333333', $got['device'] );
		$this->assertContains( 'border-top-color:#444444', $got['side'] );
		$this->assertContains( 'border-bottom-color:#555555', $got['side'] );
	}

	/**
	 * Every table row with a corner radius column paints it (each such row needs its own branch in table.php).
	 */
	public function test_every_table_row_with_a_radius_column_prints_its_corners(): void {
		$rows = self::radius_rows();
		$this->assertCount( 5, $rows, 'the five rows with a corner radius column: ' . json_encode( $rows ) );
		$cases = array();
		foreach ( $rows as list( $name, $block ) ) {
			$cases[ $name ] = array( $block, array( $name => array( 'desktop' => self::corners( '5px' ) ) ) );
		}
		$got = $this->look( $cases );
		foreach ( $cases as $name => $unused ) {
			$this->assertContains( 'border-top-left-radius:5px', $got[ $name ], $name );
		}
	}

	/**
	 * A filter chip's width and corners, the count pill's corners and the sort select's width, colour, hover colour and corners
	 * take a box or a value per device, which the one-length hand-built rules never printed.
	 */
	public function test_filter_look_borders_take_per_side_and_per_device_values(): void {
		$tier_width = array(
			'desktop' => self::box( '2px' ),
			'tablet'  => self::box( '1px' ),
		);
		$got        = $this->filter(
			array(
				'chips' => array(
					'chips',
					array(
						'sgsChipBorderWidth' => $tier_width,
						'sgsChipRadius'      => array(
							'desktop' => self::corners( '12px' ),
							'tablet'  => array( 'topLeft' => '6px' ),
						),
					),
				),
				'count' => array(
					'chips',
					array(
						'sgsChipCountPill'   => true,
						'sgsChipCountRadius' => array(
							'desktop' => self::corners( '6px' ),
							'mobile'  => array( 'topLeft' => '2px' ),
						),
					),
				),
				'sort'  => array(
					'sort',
					array(
						'sgsSortBorderWidth'       => self::box( '2px' ),
						'sgsSortBorderColour'      => array(
							'desktop' => '#3A2A22',
							'mobile'  => '#111111',
						),
						'sgsSortHoverBorderColour' => '#B0306A',
						'sgsSortBorderRadius'      => array(
							'desktop' => self::corners( '9px' ),
							'tablet'  => array( 'topLeft' => '3px' ),
						),
					),
				),
			),
			array( 'hover' )
		);
		$this->assertContains( '@media(max-width:1023.98px) border-width:1px 1px 1px 1px', $got['chips'] );
		$this->assertContains( '@media(max-width:1023.98px) border-top-left-radius:6px', $got['chips'] );
		$this->assertContains( 'border-top-left-radius:12px', $got['chips'] );
		$this->assertContains( '@media(max-width:767.98px) border-top-left-radius:2px', $got['count'] );
		$this->assertContains( 'border-top-left-radius:6px', $got['count'] );
		$this->assertContains( '@media(max-width:767.98px) border-color:#111111', $got['sort'] );
		$this->assertContains( '@media(max-width:1023.98px) border-top-left-radius:3px', $got['sort'] );
		$this->assertContains( 'border-color:#B0306A', $got['sort'] );
		$this->assertContains( 'border-width:2px 2px 2px 2px', $got['sort'] );
	}
}
