<?php
/**
 * The testimonial's quote top margin, role and organisation typography, and quote mark position. Each is off by default:
 * a card that sets none prints the markup and rules it printed before.
 *
 * Run with: vendor/bin/phpunit --filter TestimonialAttributionSettingsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TestimonialAttributionSettingsTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BASE = array(
		'quote'          => 'Lovely.',
		'reviewerName'   => 'Sam',
		'reviewerRole'   => 'Owner',
		'orgName'        => 'Example Ltd',
		'quoteMarkGlyph' => '"',
		'showRating'     => true,
		'ratingStars'    => 5,
		'variant'        => 'classic-card',
	);

	private function card( array $attrs = array() ): array {
		return $this->render_block( 'sgs/testimonial', array_merge( self::BASE, $attrs ) );
	}

	public function test_nothing_set_prints_no_new_rule_or_wrapper(): void {
		$out = $this->card();
		$this->assertStringNotContainsString( 'margin-top', $out['css'] );
		$this->assertStringNotContainsString( '__org{font', $out['css'] );
		$this->assertStringNotContainsString( '__role{font', $out['css'] );
		$this->assertStringNotContainsString( 'sgs-testimonial__rating-row', $out['html'] );
	}

	public function test_quote_margin_top_prints_on_the_quote(): void {
		$this->assertMatchesRegularExpression( '/__quote\{[^}]*margin-top:12px/', $this->card( array( 'quoteMarginTop' => '12px' ) )['css'] );
	}

	public function test_role_and_organisation_type_print_per_device(): void {
		$css = $this->card(
			array(
				'orgFontSize'    => array( 'mobile' => '13.5' ),
				'orgFontWeight'  => '600',
				'roleFontWeight' => '600',
			)
		)['css'];
		$this->assertMatchesRegularExpression( '/__org\{[^}]*font-weight:600/', $css );
		$this->assertMatchesRegularExpression( '/__role\{[^}]*font-weight:600/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*767[^{]*\{[^}]*__org\{font-size:13\.5px/', $css );
	}

	public function test_the_mark_joins_the_rating_line_after_the_stars(): void {
		$html = $this->card( array( 'quoteMarkPlacement' => 'rating-row' ) )['html'];
		$this->assertMatchesRegularExpression( '/<div class="sgs-testimonial__rating-row"><div class="sgs-testimonial__rating[^>]*>.*?<\/div><span class="sgs-testimonial__mark"/s', $html );
		$this->assertSame( 1, substr_count( $html, 'sgs-testimonial__mark' ) );
	}

	public function test_with_no_rating_the_mark_stays_first(): void {
		$html = $this->card( array( 'quoteMarkPlacement' => 'rating-row', 'showRating' => false ) )['html'];
		$this->assertStringNotContainsString( 'sgs-testimonial__rating-row', $html );
		$this->assertStringContainsString( 'sgs-testimonial__mark', $html );
	}

	public function test_the_minimal_quote_prints_no_rating_so_keeps_the_mark(): void {
		$html = $this->card( array( 'quoteMarkPlacement' => 'rating-row', 'variant' => 'minimal-quote' ) )['html'];
		$this->assertStringContainsString( 'sgs-testimonial__mark', $html );
	}
}
