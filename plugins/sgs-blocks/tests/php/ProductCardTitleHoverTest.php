<?php
/**
 * Product card: the title's own hover colour. Unset prints no rule; set, it paints the title's link (or a title with no
 * link) on hover and keyboard focus, so it beats the colour the link inherits from the heading.
 *
 * Run with: vendor/bin/phpunit --filter ProductCardTitleHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ProductCardTitleHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $attrs ): string {
		$typed = array(
			'sourceMode'  => 'typed',
			'productName' => 'Trial pack',
			'titleColour' => '#141414',
		);
		$out   = $this->render_block( 'sgs/product-card', $typed + $attrs );
		return (string) preg_replace( '/sgs-pc-\d+|sgs-product-card-[0-9a-f]{8,32}/', 'UID', $out['css'] );
	}

	public function test_an_unset_title_hover_colour_prints_no_rule(): void {
		$this->assertStringNotContainsString( 'product-card__title-link', $this->css( array() ) );
	}

	public function test_a_set_title_hover_colour_paints_the_title_link_and_a_plain_title(): void {
		$css = $this->css( array( 'titleColourHover' => '#6f6152' ) );
		foreach ( array( '.UID .sgs-product-card__title .product-card__title-link', '.UID .sgs-product-card__title:not(:has(a))' ) as $sel ) {
			$this->assertStringContainsString( $sel . ':hover{color:#6f6152', $css );
			$this->assertStringContainsString( $sel . ':focus-visible{color:#6f6152', $css );
		}
	}
}
