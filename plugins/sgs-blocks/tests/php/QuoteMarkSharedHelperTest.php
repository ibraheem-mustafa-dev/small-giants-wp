<?php
/**
 * The quote mark group (quoteMark*) is one shared piece: sgs/testimonial and sgs/quote print it through
 * includes/helpers-quote-mark.php::sgs_quote_mark() and mount src/components/QuoteMarkPanel.js, and carry no copy of either.
 * Their output is pinned by QuoteMarkWeightAndFamilyTest and TestimonialQuoteMarkShadowTest.
 *
 * Run with: vendor/bin/phpunit --filter QuoteMarkSharedHelperTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class QuoteMarkSharedHelperTest extends TestCase {

	private const BLOCKS = array( 'testimonial', 'quote' );

	private function source( string $relative ): string {
		return (string) file_get_contents( dirname( __DIR__, 2 ) . '/' . $relative );
	}

	public function test_each_block_prints_its_mark_through_the_shared_helper(): void {
		foreach ( self::BLOCKS as $slug ) {
			$render = $this->source( "src/blocks/$slug/render.php" );
			$this->assertStringContainsString( 'sgs_quote_mark(', $render, "$slug calls the shared helper" );
			$this->assertStringContainsString( 'helpers-quote-mark.php', $render, "$slug loads the shared helper" );
			$this->assertStringNotContainsString( "'quoteMarkColour'", $render, "$slug reads no quote mark setting itself" );
			$this->assertStringNotContainsString( "'quoteMarkSize'", $render, "$slug builds no mark rule itself" );
			$this->assertStringNotContainsString( "'quoteMarkGlyph'", $render, "$slug reads no mark glyph itself" );
		}
	}

	public function test_each_block_mounts_the_shared_editor_panel(): void {
		foreach ( self::BLOCKS as $slug ) {
			$edit = $this->source( "src/blocks/$slug/edit.js" );
			$this->assertStringContainsString( '<QuoteMarkPanel', $edit, "$slug mounts the shared panel" );
			$this->assertStringContainsString( '<QuoteMarkGlyph', $edit, "$slug draws the shared canvas mark" );
			$this->assertStringContainsString( 'quoteMarkColourRow(', $edit, "$slug takes the shared colour row" );
			$this->assertStringNotContainsString( "'Quote mark glyph'", $edit, "$slug carries no copy of the glyph field" );
			$this->assertStringNotContainsString( 'prefix="quoteMark"', $edit, "$slug carries no copy of the weight and font fields" );
		}
	}

	public function test_the_helper_prints_nothing_without_a_glyph_and_each_block_wraps_the_glyph_in_its_own_decorative_span(): void {
		$helper = $this->source( 'includes/helpers-quote-mark.php' );
		$this->assertStringContainsString( "'' === \$glyph", $helper, 'no glyph: no text and no rule' );
		$this->assertStringContainsString( 'class="sgs-testimonial__mark" aria-hidden="true"', $this->source( 'src/blocks/testimonial/render.php' ), 'the mark is decorative, and its markup sits in the block that styles it' );
		$this->assertStringContainsString( 'class="wp-block-sgs-quote__mark" aria-hidden="true"', $this->source( 'src/blocks/quote/render.php' ) );
	}
}
