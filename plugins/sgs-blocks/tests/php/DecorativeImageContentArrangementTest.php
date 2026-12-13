<?php
/**
 * sgs/decorative-image: how the layer's blocks sit inside it. The standard `justifyContent` and `alignItems` per-device settings
 * (the ones sgs/container, sgs/hero and the other layout blocks use) paint the content box through the shared keyword helpers
 * (sgs_keyword_tiers, sgs_emit_keyword_tier_overrides): a column that fills the layer once either is set at any device.
 *
 * Run with: vendor/bin/phpunit --filter DecorativeImageContentArrangementTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class DecorativeImageContentArrangementTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const INNER = '<p>Baked to order</p>';

	/** @return array{html:string,css:string} */
	private function layer( array $attrs ): array {
		return $this->render_block( 'sgs/decorative-image', array_merge( array( 'layerBackground' => '#EE8088' ), $attrs ), array(), array(), self::INNER );
	}

	/** The content box's own rules in the printed CSS, scope class masked. */
	private function content_rules( array $out ): string {
		preg_match_all( '/[^{}]*> \.sgs-decorative-image__content\{[^{}]*\}/', $out['css'], $m );
		return (string) preg_replace( '/sgs-di-[0-9a-f]{8}/', 'sgs-di-X', implode( "\n", $m[0] ) );
	}

	public function test_unset_keeps_the_plain_content_box_and_prints_no_arrangement(): void {
		$out = $this->layer( array() );
		$this->assertStringContainsString( '<div class="sgs-decorative-image__content">', $out['html'] );
		$this->assertSame( '', $this->content_rules( $out ) );
	}

	public function test_a_desktop_pair_makes_the_content_box_a_column_that_fills_the_layer(): void {
		$rules = $this->content_rules( $this->layer( array( 'justifyContent' => array( 'desktop' => 'center' ), 'alignItems' => array( 'desktop' => 'end' ) ) ) );
		$this->assertSame(
			'.sgs-di-X.sgs-decorative-image > .sgs-decorative-image__content{display:flex;flex-direction:column;height:100%;box-sizing:border-box;justify-content:center;align-items:end;}',
			$rules
		);
	}

	public function test_one_setting_alone_prints_only_its_own_declaration(): void {
		$rules = $this->content_rules( $this->layer( array( 'justifyContent' => array( 'desktop' => 'space-between' ) ) ) );
		$this->assertStringContainsString( 'justify-content:space-between', $rules );
		$this->assertStringNotContainsString( 'align-items', $rules );
		$rules = $this->content_rules( $this->layer( array( 'alignItems' => array( 'desktop' => 'stretch' ) ) ) );
		$this->assertStringContainsString( 'align-items:stretch', $rules );
		$this->assertStringNotContainsString( 'justify-content', $rules );
	}

	public function test_a_narrower_device_overrides_the_wider_one_in_its_own_media_query(): void {
		$out = $this->layer( array( 'justifyContent' => array( 'desktop' => 'flex-start', 'mobile' => 'center' ), 'alignItems' => array( 'tablet' => 'start' ) ) );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*> \.sgs-decorative-image__content\{justify-content:center;\}/', $out['css'], 'the mobile spread' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*> \.sgs-decorative-image__content\{align-items:start;\}/', $out['css'], 'the tablet cross alignment, with no desktop value' );
		$this->assertStringContainsString( 'display:flex', $this->content_rules( $out ), 'a value at any device switches the column on' );
	}

	public function test_a_value_outside_the_keyword_set_prints_nothing(): void {
		$out = $this->layer( array( 'justifyContent' => array( 'desktop' => 'center;color:red' ), 'alignItems' => array( 'desktop' => 'flex-wrapper' ) ) );
		$this->assertSame( '', $this->content_rules( $out ) );
		$this->assertStringNotContainsString( 'color:red', $out['css'] );
	}

	public function test_the_retired_single_value_settings_paint_nothing(): void {
		$out = $this->layer( array( 'contentJustify' => 'center', 'contentAlign' => 'flex-end' ) );
		$this->assertSame( '', $this->content_rules( $out ) );
		$this->assertStringNotContainsString( '--justify-', $out['html'] );
	}

	public function test_it_prints_no_inline_style(): void {
		$out = $this->layer( array( 'justifyContent' => array( 'desktop' => 'center' ) ) );
		$this->assertStringNotContainsString( 'style="', $out['html'] );
	}
}
