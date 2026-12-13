<?php
/**
 * sgs/testimonial: the review date's own colour and font size (reviewDateColour, reviewDateFontSize).
 *
 * Both are opt-in: a card that sets neither prints no rule for `.sgs-testimonial__date`. A set value reaches the date through
 * a scoped rule (never an inline style), the colour through sgs_resolve_text_colour_or_gradient and the size through
 * sgs_typography_css_rule's tier object. Spec 48 R054.
 *
 * Run with: vendor/bin/phpunit --filter TestimonialReviewDateTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TestimonialReviewDateTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const REVIEW = array(
		'variant'       => 'review-card',
		'quote'         => 'I gave half of them to my sister-in-law.',
		'reviewerName'  => 'KA',
		'summaryPhrase' => 'Healthy and filling snack',
		'reviewDate'    => 'June 2026',
	);

	public function test_a_set_colour_and_size_reach_the_date_through_a_scoped_rule(): void {
		$out = $this->render_block(
			'sgs/testimonial',
			array_merge(
				self::REVIEW,
				array(
					'reviewDateColour'   => '#112233',
					'reviewDateFontSize' => array( 'desktop' => '13' ),
				)
			)
		);

		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__date\{color:#112233;\}/', $out['css'], 'colour rule on the date' );
		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__date\{[^}]*font-size:13px/', $out['css'], 'size rule on the date' );
		$this->assertStringNotContainsString( 'style="', $out['html'], 'no inline style on the card' );
	}

	public function test_a_card_that_sets_neither_prints_no_date_rule(): void {
		$out = $this->render_block( 'sgs/testimonial', self::REVIEW );

		$this->assertStringContainsString( 'class="sgs-testimonial__date">June 2026<', $out['html'], 'the date still prints' );
		$this->assertStringNotContainsString( '.sgs-testimonial__date{', $out['css'], 'negative control: unset prints no date rule' );
	}

	public function test_the_colour_rule_reaches_the_date_only(): void {
		$out = $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'reviewDateColour' => '#445566' ) ) );

		$this->assertSame( 1, substr_count( $out['css'], '#445566' ), 'one rule carries the date colour' );
		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__date\{color:#445566;\}/', $out['css'] );
	}
}
