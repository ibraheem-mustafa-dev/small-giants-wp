<?php
/**
 * The buy box's priced pick pills and picker option pills print their family, line height, spacing and case when set.
 *
 * Run with: php vendor/bin/phpunit tests/php/BuyboxPickTextMembersTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxPickTextMembersTest extends TestCase {

	private static function html( array $attrs ): string {
		putenv( 'SGS_QA_GROUPS=' . json_encode( array( array( 'id' => 'g1', 'title' => 'Flavour', 'min' => 1, 'max' => 3, 'choices' => array( array( 'key' => 'a', 'label' => 'Oat' ), array( 'key' => 'b', 'label' => 'Choc' ) ) ) ) ) );
		try {
			return BuyboxSnapshotTest::render_fixture( 'standard', array_merge( array( 'buyboxLayout' => 'configurator', 'pickerStyle' => 'pill' ), $attrs ), null, array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ), true );
		} finally {
			putenv( 'SGS_QA_GROUPS' );
		}
	}

	public function test_priced_pill_text_members_print_on_the_priced_pills(): void {
		$html = self::html( array( 'pickPricedLineHeight' => array( 'desktop' => 1.73 ), 'pickPricedFontFamily' => 'Zzfam' ) );
		$this->assertStringContainsString( 'Zzfam', $html );
		$this->assertStringContainsString( 'line-height:1.73', $html );
	}

	public function test_option_pill_text_members_reach_the_option_picker(): void {
		$html = self::html( array( 'pickerPillLineHeight' => array( 'desktop' => 1.73 ), 'pickerPillTextTransform' => 'uppercase' ) );
		$this->assertMatchesRegularExpression( '/sgs-option-picker__pill[^{}]*\{[^}]*line-height:1\.73/', $html );
	}

	public function test_unset_members_print_nothing(): void {
		$html = self::html( array() );
		$this->assertStringContainsString( 'sgs-option-picker', $html, 'the pickers rendered' );
		$this->assertStringNotContainsString( 'line-height:1.73', $html );
		$this->assertStringNotContainsString( 'Zzfam', $html );
	}
}
