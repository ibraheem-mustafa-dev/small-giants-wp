<?php
/**
 * sgs/counter: the figure has its own typography group (size per device with a unit or a CSS length, weight, family, line height and
 * letter spacing), printed on `.sgs-counter__number` through the shared sgs_typography_css_rule after the native size and line height,
 * so it wins where both are set. Every attribute is empty by default, so a counter that sets none prints what it printed before.
 *
 * Run with: vendor/bin/phpunit --filter CounterNumberTypographyTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class CounterNumberTypographyTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The figure's rules carry the counter's own scope class. */
	private const NUMBER = '\.sgs-cnt-[0-9a-f]{8} \.sgs-counter__number';

	private function number_rules( string $css ): string {
		preg_match_all( '/' . self::NUMBER . '\{[^}]*\}/', $css, $m );
		return implode( '', $m[0] );
	}

	public function test_the_indus_figure_prints_its_size_weight_line_height_and_letter_spacing_on_the_number(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'number'              => 1962,
				'numberFontSize'      => array( 'desktop' => 'clamp(38px, 4.6vw, 62px)' ),
				'numberFontWeight'    => '800',
				'numberLineHeight'    => array( 'desktop' => 1 ),
				'numberLetterSpacing' => array( 'desktop' => -0.015 ),
			),
			array(),
			array(),
			'',
			true
		);
		$rules = $this->number_rules( $out['css'] );

		$this->assertStringContainsString( 'font-size:clamp(38px, 4.6vw, 62px)', $rules );
		$this->assertStringContainsString( 'font-weight:800', $rules );
		$this->assertStringContainsString( 'line-height:1', $rules );
		$this->assertStringContainsString( 'letter-spacing:-0.015em', $rules );
		$this->assertStringNotContainsString( 'sgs-counter__label{', $rules );
	}

	public function test_a_per_device_size_prints_inside_its_media_query(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'numberFontSize'     => array( 'desktop' => 62, 'tablet' => 48, 'mobile' => 38 ),
				'numberFontSizeUnit' => 'px',
			),
			array(),
			array(),
			'',
			true
		);

		$this->assertMatchesRegularExpression( '/' . self::NUMBER . '\{[^}]*font-size:62px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*' . self::NUMBER . '\{[^}]*font-size:48px/', $out['css'], 'tablet' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*' . self::NUMBER . '\{[^}]*font-size:38px/', $out['css'], 'mobile' );
	}

	public function test_the_group_prints_after_the_native_size_so_it_wins_where_both_are_set(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'style'          => array( 'typography' => array( 'fontSize' => '20px' ) ),
				'numberFontSize' => array( 'desktop' => 62 ),
			),
			array(),
			array(),
			'',
			true
		);

		$native = strpos( $out['css'], 'font-size:20px' );
		$group  = strpos( $out['css'], 'font-size:62px' );
		$this->assertNotFalse( $native, 'the native size still prints' );
		$this->assertNotFalse( $group );
		$this->assertGreaterThan( $native, $group, 'the group prints after the native size' );
	}

	public function test_a_counter_that_sets_no_number_typography_prints_none(): void {
		$out = $this->render_block( 'sgs/counter', array( 'number' => 1962, 'label' => 'Since' ), array(), array(), '', true );

		$rules = $this->number_rules( $out['css'] );
		$this->assertStringNotContainsString( 'font-size', $rules, 'negative control: nothing set, nothing printed' );
		$this->assertStringNotContainsString( 'font-weight', $rules );
		$this->assertStringNotContainsString( 'letter-spacing', $rules );
		$this->assertStringNotContainsString( 'line-height', $rules );
		$this->assertStringNotContainsString( 'font-family', $rules );
	}

	public function test_the_label_keeps_its_own_group(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'label'           => 'Since',
				'labelFontSize'   => array( 'desktop' => 14.5 ),
				'labelFontWeight' => '500',
			),
			array(),
			array(),
			'',
			true
		);

		$this->assertMatchesRegularExpression( '/\.sgs-cnt-[0-9a-f]{8} \.sgs-counter__label\{[^}]*font-size:14.5px/', $out['css'] );
		$this->assertStringNotContainsString( 'font-weight:500', $this->number_rules( $out['css'] ), 'the label weight never reaches the figure' );
	}
}
