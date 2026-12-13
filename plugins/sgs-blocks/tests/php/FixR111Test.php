<?php
/**
 * R111: an icon-list row's hover colour fires on the same hover area as its text shift: the row (`.sgs-icon-list__item:hover`),
 * not the text span or the link, which a shifted text's transform shrinks away from the pointer. Only a list that sets a shift
 * (`itemTextShiftHover`) is keyed so: a list with no shift keeps the hover colour, gradient fallback and underline on the text and
 * the link, as before, so a padded or iconed row's empty space does not change colour where it never did.
 *
 * The bullet half of this card (dot centred on the first line from the item padding) is R091's change and test.
 *
 * Run: php vendor/bin/phpunit --filter FixR111Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR111Test extends TestCase {
	use BlockHarnessRenderTrait;

	public function test_hover_colour_is_keyed_on_the_row_hover_like_the_shift(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'              => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour'         => '#1e2a3c',
				'textColourHover'    => '#d8ca50',
				'itemTextShiftHover' => 8,
				'itemPaddingBlock'   => '9px',
			)
		);
		$this->assertStringContainsString( '__item:hover .sgs-icon-list__text{transform:translateX(8px)', $out['css'], 'positive control: the shift is keyed on the row hover' );
		preg_match_all( '/([^{}]*)\{color:#d8ca50\}/', $out['css'], $m );
		$hover_selectors = array_filter( $m[1], static fn( $s ) => str_contains( $s, ':hover' ) );
		$on_row          = array_filter( $hover_selectors, static fn( $s ) => 1 === preg_match( '/__item:hover\b/', $s ) );
		$this->assertNotEmpty( $on_row, 'the hover colour #d8ca50 is keyed on the text or link hover only (' . implode( ' | ', array_map( 'trim', $hover_selectors ) ) . '), not the row hover where the shift is keyed' );
	}
	/** The rules of $css whose declarations contain $needle, as selector strings. */
	private function selectors_painting( string $css, string $needle ): array {
		preg_match_all( '/([^{}]+)\{([^{}]*' . preg_quote( $needle, '/' ) . '[^{}]*)\}/', $css, $m );
		return array_map( 'trim', $m[1] );
	}

	public function test_every_hover_look_of_a_row_keys_on_the_row_and_the_resting_colour_is_unchanged(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'                    => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour'               => '#1e2a3c',
				'textColourHover'          => '#d8ca50',
				'linkUnderline'            => 'hover',
				'linkUnderlineColourHover' => '#cc0000',
				'itemTextShiftHover'       => 8,
			)
		);
		$css = $out['css'];
		// Colour: the text span and the link inside it both take the hover colour from the row's hover and from keyboard focus inside the row.
		$joined = implode( ' | ', $this->selectors_painting( $css, 'color:#d8ca50' ) );
		$this->assertMatchesRegularExpression( '/__item:hover \.sgs-icon-list__text(,|\s|\|)/', $joined . ' ', 'the text span takes the hover colour on the row hover: ' . $joined );
		$this->assertStringContainsString( '__item:hover .sgs-icon-list__text .sgs-icon-list__item-link', $joined, 'the link takes the hover colour on the row hover' );
		$this->assertStringContainsString( '__item:has(:focus-visible) .sgs-icon-list__text', $joined, 'keyboard focus inside the row paints it too' );
		$this->assertDoesNotMatchRegularExpression( '/__text:hover|__item-link:hover/', $joined, 'no hover colour stays keyed on the text or the link alone: ' . $joined );
		// The resting colour is untouched.
		$this->assertNotEmpty( preg_grep( '/__text$/', $this->selectors_painting( $css, 'color:#1e2a3c' ) ), 'resting colour on the text span' );
		// Underline: its hover colour follows the row as well.
		$underline = implode( ' | ', $this->selectors_painting( $css, 'text-decoration-color:#cc0000' ) );
		$this->assertStringContainsString( '__item:hover a', $underline, 'the underline appears on the row hover: ' . $underline );
		$this->assertDoesNotMatchRegularExpression( '/ a:hover/', $underline, 'the underline is not keyed on the link alone: ' . $underline );
	}

	/** A list that sets a hover colour but no shift: nothing in its CSS is keyed on the row. */
	public function test_with_no_shift_the_hover_look_stays_on_the_text_and_the_link(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'                    => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour'               => '#1e2a3c',
				'textColourHover'          => '#d8ca50',
				'linkUnderline'            => 'hover',
				'linkUnderlineColourHover' => '#cc0000',
			)
		);
		$css    = $out['css'];
		$joined = implode( ' | ', $this->selectors_painting( $css, 'color:#d8ca50' ) );
		$this->assertMatchesRegularExpression( '/__text:hover/', $joined, 'the text takes the hover colour on its own hover: ' . $joined );
		$this->assertMatchesRegularExpression( '/__item-link:hover/', $joined, 'the link takes it on its own hover: ' . $joined );
		$this->assertMatchesRegularExpression( '/__text:focus-visible|__item-link:focus-visible/', $joined, 'keyboard focus on the text or link paints it: ' . $joined );
		$this->assertDoesNotMatchRegularExpression( '/__item:hover|__item:has|__item:focus-within/', $joined, 'nothing is keyed on the row: ' . $joined );
		$underline = implode( ' | ', $this->selectors_painting( $css, 'text-decoration-color:#cc0000' ) );
		$this->assertMatchesRegularExpression( '/ a:hover/', $underline, 'the underline stays keyed on the link: ' . $underline );
		$this->assertDoesNotMatchRegularExpression( '/__item:hover/', $underline, 'the underline is not keyed on the row: ' . $underline );
	}

	public function test_with_no_shift_the_gradient_hover_fallback_stays_on_the_text_and_the_link(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'                   => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour'              => '#1e2a3c',
				'textColourHoverGradient' => 'linear-gradient(90deg,#d8ca50,#aa3300)',
			)
		);
		preg_match_all( '/([^{}]+)\{background-image:none;color:#d8ca50;\}/', $out['css'], $m );
		$sel = implode( ' | ', array_map( 'trim', $m[1] ) );
		$this->assertMatchesRegularExpression( '/__text:hover/', $sel, 'the fallback paints on the text hover: ' . $sel );
		$this->assertDoesNotMatchRegularExpression( '/__item:hover|__item:has/', $sel, 'nothing is keyed on the row: ' . $sel );
	}

	public function test_no_hover_colour_prints_no_hover_rule(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'      => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour' => '#1e2a3c',
			)
		);
		$this->assertSame( array(), $this->selectors_painting( $out['css'], 'color:#d8ca50' ) );
		$this->assertStringNotContainsString( '__text:hover', $out['css'] );
	}

	public function test_the_gradient_hover_colour_follows_the_row_too(): void {
		$out = $this->render_block(
			'sgs/icon-list',
			array(
				'items'                   => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/o/' ) ),
				'textColour'              => '#1e2a3c',
				'textColourHoverGradient' => 'linear-gradient(90deg,#d8ca50,#aa3300)',
				'itemTextShiftHover'      => 6,
			)
		);
		// The no-clip fallback of the hover gradient (a flat first-stop colour) sits inside an @supports block.
		preg_match_all( '/([^{}]+)\{background-image:none;color:#d8ca50;\}/', $out['css'], $m );
		$sel = implode( ' | ', array_map( 'trim', $m[1] ) );
		$this->assertStringContainsString( '__item:hover .sgs-icon-list__text', $sel, 'the gradient hover fallback paints on the row hover: ' . $sel );
		$this->assertDoesNotMatchRegularExpression( '/__text:hover|__item-link:hover/', $sel, 'no gradient hover fallback stays keyed on the text or the link alone: ' . $sel );
	}
}
