<?php
/**
 * The testimonial's space between its parts (`gap`) and the review card's name line: its padding and how name and date sit.
 * Each is off by default: a card that sets none prints the markup and rules it printed before.
 *
 * Run with: vendor/bin/phpunit --filter TestimonialCardSpacingTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TestimonialCardSpacingTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BASE = array(
		'quote'         => 'Lovely.',
		'reviewerName'  => 'Sam',
		'reviewDate'    => 'June 2026',
		'summaryPhrase' => 'So good',
		'variant'       => 'review-card',
	);

	private function card( array $attrs = array() ): array {
		return $this->render_block( 'sgs/testimonial', array_merge( self::BASE, $attrs ) );
	}

	public function test_nothing_set_prints_no_new_class_rule_or_markup_change(): void {
		$out = $this->card();
		$this->assertStringNotContainsString( 'sgs-testimonial--gapped', $out['html'] );
		$this->assertDoesNotMatchRegularExpression( '/[{;]gap:/', $out['css'] );
		$this->assertStringNotContainsString( 'justify-content', $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/__footer--review\{[^}]*padding/', $out['css'] );
		$this->assertStringContainsString( 'sgs-testimonial__separator', $out['html'] );
	}

	public function test_gap_prints_per_device_and_marks_the_card(): void {
		$out = $this->card( array( 'gap' => array( 'desktop' => '12px', 'mobile' => '8px' ) ) );
		$this->assertStringContainsString( 'sgs-testimonial--gapped', $out['html'] );
		$this->assertMatchesRegularExpression( '/wp-block-sgs-testimonial\{gap:12px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media[^{]*767[^{]*\{[^}]*\{gap:8px/', $out['css'] );
	}

	public function test_a_zero_gap_counts_as_set(): void {
		$out = $this->card( array( 'gap' => array( 'desktop' => '0' ) ) );
		$this->assertStringContainsString( 'sgs-testimonial--gapped', $out['html'] );
		$this->assertMatchesRegularExpression( '/wp-block-sgs-testimonial\{gap:0/', $out['css'] );
	}

	public function test_name_line_padding_and_spread_print_and_drop_the_dot(): void {
		$out = $this->card(
			array(
				'reviewFooterPadding' => array( 'desktop' => array( 'top' => '14px' ) ),
				'reviewFooterJustify' => 'space-between',
			)
		);
		$this->assertMatchesRegularExpression( '/__footer--review\{[^}]*padding-top:14px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/__footer--review\{justify-content:space-between;\}/', $out['css'] );
		$this->assertStringNotContainsString( 'sgs-testimonial__separator', $out['html'] );
		$this->assertStringContainsString( 'sgs-testimonial__date', $out['html'] );
	}

	public function test_a_centred_name_line_keeps_the_dot_and_an_unknown_value_prints_nothing(): void {
		$centred = $this->card( array( 'reviewFooterJustify' => 'center' ) );
		$this->assertStringContainsString( 'justify-content:center', $centred['css'] );
		$this->assertStringContainsString( 'sgs-testimonial__separator', $centred['html'] );
		$this->assertStringNotContainsString( 'justify-content', $this->card( array( 'reviewFooterJustify' => 'red}body{' ) )['css'] );
	}

	public function test_another_layout_ignores_the_name_line_settings(): void {
		$out = $this->card( array( 'variant' => 'classic-card', 'reviewFooterJustify' => 'space-between' ) );
		$this->assertStringNotContainsString( 'justify-content', $out['css'] );
	}
}
