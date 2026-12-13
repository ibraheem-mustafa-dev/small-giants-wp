<?php
/**
 * sgs/testimonial: which variants print a review's headline and date.
 *
 * The cloning route (scripts/computed-route/lib/fill-item-variant.mjs) picks the variant for a slide from this block's own
 * declaration (supports.sgs.variants and elements.<part>.absentIn). This test holds the declaration to what render.php prints:
 * a headline (summaryPhrase) and a date (reviewDate) print in review-card and in no variant that does not list them.
 *
 * Run with: vendor/bin/phpunit --filter TestimonialReviewFieldsByVariantTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TestimonialReviewFieldsByVariantTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const REVIEW = array(
		'quote'         => 'I gave half of them to my sister-in-law.',
		'reviewerName'  => 'KA',
		'summaryPhrase' => 'Healthy and filling snack',
		'reviewDate'    => 'June 2026',
		'showRating'    => true,
		'ratingStars'   => 5,
	);

	private function html( string $variant ): string {
		return $this->render_block( 'sgs/testimonial', array_merge( self::REVIEW, array( 'variant' => $variant ) ) )['html'];
	}

	public function test_review_card_prints_the_headline_the_date_the_stars_the_quote_and_the_name(): void {
		$html = $this->html( 'review-card' );

		$this->assertStringContainsString( 'Healthy and filling snack', $html );
		$this->assertMatchesRegularExpression( '/class="sgs-testimonial__date">June 2026</', $html );
		$this->assertStringContainsString( 'sgs-testimonial__rating', $html );
		$this->assertStringContainsString( 'I gave half of them', $html );
		$this->assertStringContainsString( '>KA<', $html );
	}

	public function test_classic_card_and_minimal_quote_print_neither_the_headline_nor_the_date(): void {
		foreach ( array( 'classic-card', 'minimal-quote', '' ) as $variant ) {
			$html = $this->html( $variant );

			$this->assertStringNotContainsString( 'Healthy and filling snack', $html, "variant '{$variant}' printed the headline" );
			$this->assertStringNotContainsString( 'June 2026', $html, "variant '{$variant}' printed the date" );
		}
	}

	public function test_the_block_json_variant_declaration_matches_what_prints(): void {
		$json     = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/testimonial/block.json' ), true );
		$variants = $json['supports']['sgs']['variants'];
		$prints   = array(
			'summaryPhrase' => 'Healthy and filling snack',
			'reviewDate'    => 'June 2026',
		);

		foreach ( $variants as $variant => $owned ) {
			$html = $this->html( $variant );
			foreach ( $prints as $attr => $text ) {
				if ( in_array( $attr, $owned, true ) ) {
					$this->assertStringContainsString( $text, $html, "{$variant} lists {$attr} but does not print it" );
				}
			}
		}
		$this->assertContains( 'summaryPhrase', $variants['review-card'] );
		$this->assertContains( 'reviewDate', $variants['review-card'] );
	}
}
