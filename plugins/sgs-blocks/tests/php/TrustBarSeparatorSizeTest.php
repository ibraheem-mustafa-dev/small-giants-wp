<?php
/**
 * The trust bar's separator glyph takes its own font size and line height per device.
 *
 * @package SGS\Blocks
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/TrustBarRenderTrait.php';
require_once dirname( __DIR__, 2 ) . '/includes/helpers-trust-bar-item.php';

/**
 * The separator rule.
 *
 * @covers ::sgs_trust_bar_separator_css
 */
final class TrustBarSeparatorSizeTest extends TestCase {

	/** The reported case: a bigger sparkle at desktop, a smaller one on a phone, with no colour chosen. */
	public function test_size_and_line_height_print_per_device(): void {
		$css = sgs_trust_bar_separator_css(
			array(
				'textBadgeSeparator'           => '✦',
				'textBadgeSeparatorFontSize'   => array(
					'desktop' => '32px',
					'mobile'  => '24px',
				),
				'textBadgeSeparatorLineHeight' => array( 'desktop' => 1.2 ),
			),
			'.uid'
		);

		$this->assertStringContainsString( '.uid .sgs-trust-bar__separator{', $css );
		$this->assertStringContainsString( 'font-size:32px', $css );
		$this->assertStringContainsString( 'font-size:24px', $css );
		$this->assertStringContainsString( 'line-height:1.2', $css );
		$this->assertStringNotContainsString( 'color:', $css );
	}

	/** Nothing set prints nothing, and a colour alone prints only the colour. */
	public function test_unset_size_changes_nothing(): void {
		$this->assertSame( '', sgs_trust_bar_separator_css( array( 'textBadgeSeparator' => '✦' ), '.uid' ) );
		$this->assertSame(
			'.uid .sgs-trust-bar__separator{color:#ff0000;}',
			sgs_trust_bar_separator_css(
				array(
					'textBadgeSeparator'       => '✦',
					'textBadgeSeparatorColour' => '#ff0000',
				),
				'.uid'
			)
		);
	}

	/** No glyph, no rule. */
	public function test_no_glyph_prints_nothing(): void {
		$this->assertSame( '', sgs_trust_bar_separator_css( array( 'textBadgeSeparatorFontSize' => array( 'desktop' => '32px' ) ), '.uid' ) );
	}
}
