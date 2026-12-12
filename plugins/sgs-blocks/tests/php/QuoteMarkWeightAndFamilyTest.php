<?php
/**
 * R093 (widened): testimonial and quote marks carry weight and family settings; each new setting prints only when set, a family prints as the theme font, a tablet size prints in its own media query, and a glyph is escaped and cut to 8 characters.
 * - sgs/testimonial: quoteMarkFontWeight and quoteMarkFontFamily (unset = today's inherited weight and family) print on the mark.
 * - sgs/quote: the quote-mark group (glyph, colour, size, weight, family), unset by default; a set glyph prints an
 *   aria-hidden mark element before the quote and the look settings print on it.
 *
 * Run: php vendor/bin/phpunit --filter QuoteMarkWeightAndFamilyTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class QuoteMarkWeightAndFamilyTest extends TestCase {

	use BlockHarnessRenderTrait;

	public function test_testimonial_mark_prints_weight_and_family(): void {
		$out = $this->render_block(
			'sgs/testimonial',
			array(
				'quote'                => 'Brilliant.',
				'reviewerName'         => 'A. Client',
				'quoteMarkGlyph'       => "\u{201C}",
				'quoteMarkSize'        => array( 'desktop' => '60px' ),
				'quoteMarkFontWeight'  => '800',
				'quoteMarkFontFamily'  => 'montserrat',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__mark\{font-size:60px;?\}/', $out['css'], 'control: the existing mark size prints' );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-weight:\s*800/', $out['css'], 'quoteMarkFontWeight 800 prints no font-weight on .sgs-testimonial__mark (the mark inherits the card weight)' );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-family:[^;}]*montserrat/i', $out['css'], 'quoteMarkFontFamily prints no font-family on .sgs-testimonial__mark' );
	}

	public function test_testimonial_mark_without_the_new_settings_prints_no_weight_or_family(): void {
		$out = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Brilliant.', 'reviewerName' => 'A. Client', 'quoteMarkGlyph' => "\u{201C}", 'quoteMarkSize' => array( 'desktop' => '60px' ) ) );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-(weight|family)/', $out['css'] );
	}

	public function test_quote_block_prints_a_mark_with_its_look(): void {
		$out = $this->render_block(
			'sgs/quote',
			array(
				'quote'               => 'Packed the way we would for family.',
				'quoteMarkGlyph'      => "\u{201C}",
				'quoteMarkColour'     => '#1F5FA8',
				'quoteMarkSize'       => array( 'desktop' => '56px' ),
				'quoteMarkFontWeight' => '800',
			),
			array(),
			array(),
			'<p>Packed the way we would for family.</p>'
		);
		$this->assertSame( 1, preg_match( '/<span class="([^"]*mark[^"]*)"[^>]*aria-hidden="true"[^>]*>\x{201C}<\/span>/u', $out['html'], $m ), 'sgs/quote prints no aria-hidden mark element for quoteMarkGlyph (the block has no mark setting): ' . substr( $out['html'], 0, 300 ) );
		$class = explode( ' ', $m[1] )[0];
		$this->assertMatchesRegularExpression( '/\.' . preg_quote( $class, '/' ) . '\{[^}]*color:#1F5FA8/i', $out['css'], 'the mark colour does not print on the mark' );
		$this->assertMatchesRegularExpression( '/\.' . preg_quote( $class, '/' ) . '\{[^}]*font-weight:\s*800/', $out['css'], 'the mark weight does not print on the mark' );
	}

	public function test_quote_block_without_a_glyph_prints_no_mark(): void {
		$out = $this->render_block( 'sgs/quote', array( 'quote' => 'Plain.' ), array(), array(), '<p>Plain.</p>' );
		$this->assertStringNotContainsString( '__mark', $out['html'] . $out['css'] );
	}
	public function test_testimonial_mark_weight_alone_prints_only_the_weight(): void {
		$out = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Brilliant.', 'reviewerName' => 'A. Client', 'quoteMarkGlyph' => "\u{201C}", 'quoteMarkFontWeight' => '400' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-weight:\s*400/', $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-family/', $out['css'], 'no family was set' );
	}

	public function test_testimonial_mark_family_prints_as_the_theme_font(): void {
		$out = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Brilliant.', 'reviewerName' => 'A. Client', 'quoteMarkGlyph' => "\u{201C}", 'quoteMarkFontFamily' => 'montserrat' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-family:\s*(?:var\(--wp--preset--font-family--montserrat|montserrat)/', $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-testimonial__mark\{[^}]*font-weight/', $out['css'], 'no weight was set' );
	}

	public function test_testimonial_weight_without_a_glyph_prints_no_mark_rule(): void {
		$out = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Brilliant.', 'reviewerName' => 'A. Client', 'quoteMarkFontWeight' => '800' ) );
		$this->assertStringNotContainsString( '__mark', $out['html'] . $out['css'] );
	}

	public function test_quote_mark_family_and_tablet_size_print_on_the_mark(): void {
		$out = $this->render_block(
			'sgs/quote',
			array(
				'quote'               => 'Plain.',
				'quoteMarkGlyph'      => "\u{201C}",
				'quoteMarkSize'       => array( 'desktop' => '56px', 'tablet' => '40px' ),
				'quoteMarkFontFamily' => 'montserrat',
			),
			array(),
			array(),
			'<p>Plain.</p>'
		);
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-quote__mark\{[^}]*font-family:\s*(?:var\(--wp--preset--font-family--montserrat|montserrat)/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-quote__mark\{[^}]*font-size:56px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*\.wp-block-sgs-quote__mark\{[^}]*font-size:40px/', $out['css'], 'the tablet size prints in its own media query' );
		$this->assertDoesNotMatchRegularExpression( '/\.wp-block-sgs-quote__mark\{[^}]*font-weight/', $out['css'], 'no weight was set' );
		$this->assertStringContainsString( '<p>Plain.</p>', $out['html'], 'the body is still printed after the mark' );
		$this->assertLessThan( strpos( $out['html'], '<p>Plain.</p>' ), strpos( $out['html'], 'wp-block-sgs-quote__mark' ), 'the mark leads the body' );
	}

	public function test_quote_mark_glyph_is_escaped_and_cut_to_eight_characters(): void {
		$out = $this->render_block( 'sgs/quote', array( 'quote' => 'Plain.', 'quoteMarkGlyph' => '<b>"</b>123456789' ), array(), array(), '<p>Plain.</p>' );
		$this->assertStringNotContainsString( '<b>', $out['html'] );
		$this->assertSame( 1, preg_match( '/wp-block-sgs-quote__mark" aria-hidden="true">([^<]*)<\/span>/u', $out['html'], $m ), $out['html'] );
		$this->assertLessThanOrEqual( 8, mb_strlen( html_entity_decode( $m[1] ) ) );
	}

	public function test_quote_weight_without_a_glyph_prints_no_mark(): void {
		$out = $this->render_block( 'sgs/quote', array( 'quote' => 'Plain.', 'quoteMarkFontWeight' => '800', 'quoteMarkColour' => '#1F5FA8' ), array(), array(), '<p>Plain.</p>' );
		$this->assertStringNotContainsString( '__mark', $out['html'] . $out['css'] );
	}
}
