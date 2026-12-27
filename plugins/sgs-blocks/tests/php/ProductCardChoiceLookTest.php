<?php
/**
 * The bound product card's second button look (products that need a choice first) and the button's outer space: rendered
 * through the render harness with a WooCommerce product stub.
 *
 * @package SGS\Blocks
 */

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class ProductCardChoiceLookTest extends TestCase {

	private const CREAM = array( 'ctaChoiceColourBackground' => '#fffaf0' );

	/**
	 * Render one product-card path.
	 *
	 * @param string              $name  Render path in tests/fixtures/motion/render-paths.json.
	 * @param array<string,mixed> $extra Attributes added to the path's own.
	 * @return string HTML and CSS.
	 */
	private function render( string $name, array $extra ): string {
		$all    = json_decode( (string) file_get_contents( __DIR__ . '/../fixtures/motion/render-paths.json' ), true, 512, JSON_THROW_ON_ERROR );
		$group  = $all['blocks']['product-card'];
		$path   = $group['paths'][ $name ];
		$files  = array(
			'attrs-file' => array_merge( $group['base'] ?? array(), $path['attrs'], $extra ),
		);
		$plugin = dirname( __DIR__, 2 );
		foreach ( array(
			'product'  => 'product-file',
			'manifest' => 'manifest-file',
		) as $key => $flag ) {
			if ( isset( $path[ $key ] ) ) {
				$files[ $flag ] = $path[ $key ];
			}
		}
		$cmd = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $plugin . '/scripts/qa/lib/render-css-harness.php' ) . ' --slug sgs/product-card';
		$tmp = array();
		foreach ( $files as $flag => $value ) {
			$f = tempnam( sys_get_temp_dir(), 'sgscl' );
			file_put_contents( $f, json_encode( $value, JSON_THROW_ON_ERROR ) );
			$tmp[] = $f;
			$cmd  .= ' --' . $flag . ' ' . escapeshellarg( $f );
		}
		$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		foreach ( $tmp as $f ) {
			if ( is_file( $f ) ) {
				unlink( $f );
			}
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . substr( $out, 0, 400 ) );
		return (string) $decoded['html'] . "\n/*css*/\n" . (string) $decoded['css'];
	}

	/**
	 * The declarations of every rule scoped to the needs-choice card.
	 *
	 * @param string $out HTML and CSS.
	 * @return string The matching rules.
	 */
	private function choice_rules( string $out ): string {
		preg_match_all( '/\.product-card--needs-choice \.product-card__[^{}]*\{[^{}]*\}/', $out, $m );
		return implode( "\n", $m[0] );
	}

	/**
	 * The two render paths of a variable product.
	 *
	 * @return array<string,array{0:string}>
	 */
	public static function variable_paths(): array {
		return array(
			'variable product, read-only card'    => array( 'readonly-variable' ),
			'variable product, configurator card' => array( 'interactive-variable' ),
		);
	}

	/**
	 * A variable product's card takes the second colour.
	 *
	 * @dataProvider variable_paths
	 * @param string $name Render path.
	 */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'variable_paths' )]
	public function test_a_card_that_needs_a_choice_takes_the_second_colour( string $name ): void {
		$out = $this->render( $name, self::CREAM + array( 'ctaColourBackground' => '#f9cf6e' ) );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bproduct-card--needs-choice\b/', $out );
		$this->assertStringContainsStringIgnoringCase( '#fffaf0', $this->choice_rules( $out ) );
		$this->assertStringContainsStringIgnoringCase( '#f9cf6e', $out, 'the button keeps its own look in the base rule' );
	}

	public function test_a_simple_product_keeps_the_button_it_has(): void {
		$out = $this->render( 'live-wc-simple', self::CREAM );
		$this->assertStringContainsString( 'product-card--live', $out );
		$this->assertStringNotContainsString( 'needs-choice', $out );
		$this->assertStringNotContainsStringIgnoringCase( '#fffaf0', $out );
	}

	public function test_nothing_saved_prints_nothing_new(): void {
		$out = $this->render( 'readonly-variable', array() );
		$this->assertStringNotContainsString( 'needs-choice', $out );
		$this->assertStringNotContainsString( '__price-row{margin-top:auto}', $out );
	}

	public function test_the_space_above_the_button_prints_and_the_price_row_takes_the_spare_height(): void {
		$out = $this->render( 'live-wc-simple', array( 'ctaMargin' => array( 'desktop' => array( 'top' => '8px' ) ) ) );
		$this->assertMatchesRegularExpression( '/\.product-card__add-to-cart[^{}]*\{[^{}]*margin[^{}]*8px/', $out );
		$this->assertStringContainsString( '__price-row{margin-top:auto}', $out );
	}

	public function test_a_side_space_leaves_the_button_pinned_as_before(): void {
		$out = $this->render( 'live-wc-simple', array( 'ctaMargin' => array( 'desktop' => array( 'left' => '8px' ) ) ) );
		$this->assertStringNotContainsString( '__price-row{margin-top:auto}', $out );
	}

	public function test_the_second_look_keeps_the_buttons_own_colours_where_it_sets_none(): void {
		require_once __DIR__ . '/BlockHarnessRenderTrait.php';
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
		}
		require_once dirname( __DIR__, 2 ) . '/includes/product-card-per-product.php';
		$this->assertSame( array(), sgs_product_card_choice_look( array( 'ctaColourBackground' => 'primary' ) ) );
		$this->assertSame(
			array(
				'ctaChoiceColourBackground' => 'surface',
				'ctaChoiceColourText'       => 'ink',
				'ctaChoiceColourTextHover'  => 'accent',
			),
			sgs_product_card_choice_look(
				array(
					'ctaColourBackground'       => 'primary',
					'ctaChoiceColourBackground' => 'surface',
					'ctaColourText'             => 'ink',
					'ctaColourTextHover'        => 'accent',
				)
			)
		);
	}
}
