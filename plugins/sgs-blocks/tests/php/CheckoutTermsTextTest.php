<?php
/**
 * The checkout terms line's own text settings (sgsTerms*) reach the words, which sit in a
 * span.wc-block-components-checkbox__label inside .wc-block-checkout__terms. The Checkbox label settings
 * (sgsCheckboxLabel*) paint that span directly, so without the terms row's text on the span the tick-box label's size and
 * weight win over the terms line's own (Mama's draft: terms 13px/400, tick-box labels 16px/700; Eye Care: 12.5px and 15px).
 * The terms row's box settings (border, padding, margin) stay on the terms block only.
 *
 * Run: php vendor/bin/phpunit --filter CheckoutTermsTextTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CheckoutTermsTextTest extends TestCase {

	private const TERMS_BOX = '.wc-block-checkout__terms';
	private const LABEL     = '.wc-block-components-checkbox__label';

	private function css( array $attrs, string $block = 'checkout' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsterms' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n"
			. 'echo \\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), ' . var_export( $block, true ) . ", 'sgs-x' );\n"
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/**
	 * The css text's rules as [ selector list, declarations ].
	 *
	 * @return array<int, array{0:string,1:string}>
	 */
	private function rules( string $css ): array {
		preg_match_all( '/([^{}]*)\{([^}]*)\}/', $css, $m, PREG_SET_ORDER );
		return array_map( static fn( $r ) => array( trim( $r[1] ), trim( $r[2] ) ), $m );
	}

	/**
	 * The declarations of every rule one of whose selectors is exactly the given part inside the scope.
	 */
	private function declarations_on( string $css, string $part ): string {
		$out = '';
		foreach ( $this->rules( $css ) as $r ) {
			foreach ( explode( ',', $r[0] ) as $sel ) {
				if ( trim( $sel ) === '.sgs-x ' . $part ) {
					$out .= $r[1];
				}
			}
		}
		return $out;
	}

	/**
	 * The number of classes in a selector (its specificity's middle column for the plain class selectors used here).
	 */
	private function classes_in( string $selector ): int {
		return substr_count( $selector, '.' );
	}

	/**
	 * @return array<string, array{0:array<string,mixed>,1:string,2:string,3:string,4:string}>
	 */
	public static function drafts(): array {
		return array(
			'Mama checkout: terms 13px/400, tick-box labels 16px/700' => array(
				array(
					'sgsTermsFontSize'             => 13,
					'sgsTermsFontSizeUnit'         => 'px',
					'sgsTermsFontWeight'           => '400',
					'sgsCheckboxLabelFontSize'     => 16,
					'sgsCheckboxLabelFontSizeUnit' => 'px',
					'sgsCheckboxLabelFontWeight'   => '700',
				),
				'font-size:13px',
				'font-weight:400',
				'font-size:16px',
				'font-weight:700',
			),
			'Eye Care checkout: terms 12.5px, tick-box labels 15px' => array(
				array(
					'sgsTermsFontSize'             => 12.5,
					'sgsTermsFontSizeUnit'         => 'px',
					'sgsTermsFontWeight'           => '300',
					'sgsCheckboxLabelFontSize'     => 15,
					'sgsCheckboxLabelFontSizeUnit' => 'px',
					'sgsCheckboxLabelFontWeight'   => '500',
				),
				'font-size:12.5px',
				'font-weight:300',
				'font-size:15px',
				'font-weight:500',
			),
		);
	}

	/**
	 * @dataProvider drafts
	 */
	public function test_the_terms_size_and_weight_print_on_the_label_span_and_out_rank_the_tick_box_label( array $attrs, string $size, string $weight, string $label_size, string $label_weight ): void {
		$css  = $this->css( $attrs );
		$span = self::TERMS_BOX . ' ' . self::LABEL;
		$on   = $this->declarations_on( $css, $span );
		$this->assertStringContainsString( $size, $on, "terms size on the span: $css" );
		$this->assertStringContainsString( $weight, $on, "terms weight on the span: $css" );
		// The tick-box label rule still prints its own size and weight on every other label.
		$own = $this->declarations_on( $css, self::LABEL );
		$this->assertStringContainsString( $label_size, $own, "the tick-box label keeps its size: $css" );
		$this->assertStringContainsString( $label_weight, $own, "the tick-box label keeps its weight: $css" );
		// The terms rule has more classes than the tick-box rule (0,3,0 against 0,2,0), so it wins at every width without !important.
		$this->assertGreaterThan( $this->classes_in( '.sgs-x ' . self::LABEL ), $this->classes_in( '.sgs-x ' . $span ) );
		$this->assertStringNotContainsString( '!important', $css );
	}

	public function test_the_terms_colour_and_alignment_reach_the_words_too(): void {
		$css = $this->css(
			array(
				'sgsTermsColour'    => '#555555',
				'sgsTermsTextAlign' => 'center',
			)
		);
		$on = $this->declarations_on( $css, self::TERMS_BOX . ' ' . self::LABEL );
		$this->assertStringContainsString( 'color:#555555', $on, $css );
		$this->assertStringContainsString( 'text-align:center', $on, $css );
	}

	public function test_the_terms_box_styles_stay_on_the_terms_block_and_never_reach_the_span(): void {
		$css = $this->css(
			array(
				'sgsTermsPadding'   => array( 'desktop' => array( 'top' => '12px', 'bottom' => '12px' ) ),
				'sgsTermsBorderTop' => array( 'desktop' => array( 'width' => '2px', 'style' => 'solid', 'colour' => '#cccccc' ) ),
				'sgsTermsMargin'    => array( 'desktop' => array( 'top' => '20px' ) ),
				'sgsTermsFontSize'  => 13,
				'sgsTermsFontSizeUnit' => 'px',
			)
		);
		$box = $this->declarations_on( $css, self::TERMS_BOX );
		$this->assertMatchesRegularExpression( '/padding/', $css, 'control: the padding prints at all' );
		$this->assertMatchesRegularExpression( '/border-top|border:/', $css, 'control: the border prints at all' );
		foreach ( $this->rules( $css ) as $r ) {
			foreach ( explode( ',', $r[0] ) as $sel ) {
				if ( str_contains( $sel, self::TERMS_BOX . ' ' ) && str_contains( $sel, 'checkbox__label' ) ) {
					$this->assertDoesNotMatchRegularExpression( '/padding|border|margin/', $r[1], "a box style printed on the span: {$r[0]}{{$r[1]}}" );
				}
			}
		}
		$this->assertStringContainsString( 'font-size:13px', $this->declarations_on( $css, self::TERMS_BOX . ' ' . self::LABEL ) );
		$this->assertNotSame( '', $box );
	}

	public function test_without_terms_settings_nothing_prints_on_the_span_and_the_tick_box_label_is_unchanged(): void {
		$css = $this->css(
			array(
				'sgsCheckboxLabelFontSize'     => 16,
				'sgsCheckboxLabelFontSizeUnit' => 'px',
				'sgsCheckboxLabelFontWeight'   => '700',
			)
		);
		$this->assertSame( '', $this->declarations_on( $css, self::TERMS_BOX . ' ' . self::LABEL ), $css );
		$this->assertStringContainsString( 'font-size:16px', $this->declarations_on( $css, self::LABEL ) );
		$this->assertStringContainsString( 'font-weight:700', $this->declarations_on( $css, self::LABEL ) );
	}

	public function test_the_cart_has_no_terms_row(): void {
		$css = $this->css(
			array(
				'sgsTermsFontSize'     => 13,
				'sgsTermsFontSizeUnit' => 'px',
			),
			'cart'
		);
		$this->assertStringNotContainsString( 'checkout__terms', $css );
	}
}
