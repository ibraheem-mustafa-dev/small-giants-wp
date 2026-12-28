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
		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__date[,{][^}]*font-size:13px/', $out['css'], 'size rule on the date' );
		$this->assertStringNotContainsString( 'style="', $out['html'], 'no inline style on the card' );
	}

	public function test_the_mark_before_the_date_takes_the_dates_size(): void {
		$out = $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'reviewDateFontSize' => array( 'desktop' => '13' ) ) ) );

		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__footer--review \.sgs-testimonial__separator\{[^}]*font-size:13px/', $out['css'] );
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

	/**
	 * The scope class (`sgs-testimonial-<hash>`) hashes the attributes WordPress hands render.php, defaults included, so a default
	 * on a new attribute would re-hash every saved testimonial. The three review-date attributes therefore declare none.
	 */
	public function test_the_review_date_attributes_declare_no_default(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/testimonial/block.json' ), true );

		foreach ( array( 'reviewDateColour', 'reviewDateFontSize', 'reviewDateFontSizeUnit', 'reviewFooterGap' ) as $name ) {
			$this->assertArrayHasKey( $name, $json['attributes'], $name . ' is declared' );
			$this->assertArrayNotHasKey( 'default', $json['attributes'][ $name ], $name . ' carries no default (a default re-hashes every saved card)' );
		}
	}

	public function test_a_size_with_no_unit_prints_px(): void {
		$out = $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'reviewDateFontSize' => array( 'desktop' => '13' ) ) ) );

		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__date[,{][^}]*font-size:13px/', $out['css'], 'unit unset falls back to px' );
	}

	public function test_a_set_space_round_the_dot_reaches_the_name_and_date_line_only(): void {
		$out = $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'reviewFooterGap' => array( 'desktop' => '3px' ) ) ) );

		$this->assertMatchesRegularExpression( '/ \.sgs-testimonial__footer--review\{[^{}]*column-gap:3px/', $out['css'] );
		$this->assertStringNotContainsString( 'column-gap', $this->render_block( 'sgs/testimonial', self::REVIEW )['css'], 'unset keeps the stylesheet\'s space' );
		$this->assertStringNotContainsString( 'column-gap', $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'variant' => 'rating-led', 'reviewFooterGap' => array( 'desktop' => '3px' ) ) ) )['css'], 'a layout without the line prints nothing' );
	}
}
