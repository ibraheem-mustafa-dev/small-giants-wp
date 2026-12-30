<?php
/**
 * The sgs/brand-strip `logo-else-text` display: a brand whose logo the shared media renderer refuses still shows its name.
 *
 * Run with: vendor/bin/phpunit --filter BrandStripLogoElseTextTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * Brand-strip fallback to the brand name.
 */
final class BrandStripLogoElseTextTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** A file URL with no attachment id and no width or height: the renderer prints nothing for it (FR-49-16). */
	private const UNSIZED = array(
		'kind' => 'image',
		'url'  => 'https://example.test/wp-content/uploads/logo.png',
	);

	/**
	 * Render one brand item.
	 *
	 * @param string $display brandDisplay.
	 * @param array  $source  The item's Source for desktop.
	 * @return string Rendered HTML.
	 */
	private function render_one( string $display, array $source ): string {
		$attrs = array(
			'brandDisplay' => $display,
			'logos'        => array(
				array(
					'_key'   => 'k1',
					'name'   => 'Acme',
					'source' => array( 'desktop' => $source ),
				),
			),
		);
		return $this->render_block( 'sgs/brand-strip', $attrs, array(), array(), '', true )['html'];
	}

	/**
	 * In logo-else-text a refused logo becomes the name tile.
	 */
	public function test_a_refused_logo_falls_back_to_the_name_in_logo_else_text(): void {
		$html = $this->render_one( 'logo-else-text', self::UNSIZED );

		$this->assertStringContainsString( '<span class="sgs-brand-strip__brand-text">Acme</span>', $html );
		$this->assertStringContainsString( 'sgs-brand-strip__item--text', $html );
	}

	/**
	 * Negative control: the logos display still skips it.
	 */
	public function test_negative_control_logos_mode_still_skips_a_refused_logo(): void {
		$html = $this->render_one( 'logos', self::UNSIZED );

		$this->assertStringNotContainsString( 'Acme', $html );
	}

	/**
	 * A logo the renderer accepts still prints as an image.
	 */
	public function test_a_sized_logo_still_prints_the_image(): void {
		$sized = array_merge(
			self::UNSIZED,
			array(
				'width'  => 200,
				'height' => 80,
			)
		);
		$html  = $this->render_one( 'logo-else-text', $sized );

		$this->assertStringContainsString( 'logo.png', $html );
		$this->assertStringNotContainsString( '<span class="sgs-brand-strip__brand-text">', $html );
	}

	/**
	 * Render a text strip with a hover colour on the brand names.
	 *
	 * @param array<string, mixed> $extra Attributes on top.
	 * @return string The block's scoped CSS.
	 */
	private function hover_css( array $extra = array() ): string {
		$attrs = array_merge(
			array(
				'brandDisplay'         => 'text',
				'brandTextColourHover' => '#141414',
				'logos'                => array(
					array(
						'_key' => 'k1',
						'name' => 'Acme',
					),
				),
			),
			$extra
		);
		return $this->render_block( 'sgs/brand-strip', $attrs, array(), array(), '', true )['css'];
	}

	/**
	 * Only the brand pointed at or focused takes the hover colour, never every name in the strip.
	 */
	public function test_the_hover_colour_belongs_to_the_brand_not_the_strip(): void {
		$css = $this->hover_css();

		$this->assertStringContainsString( '.sgs-brand-strip__item:hover .sgs-brand-strip__brand-text', $css );
		$this->assertStringContainsString( '.sgs-brand-strip__item:focus-visible .sgs-brand-strip__brand-text', $css );
		$this->assertStringContainsString( '.sgs-brand-strip__item:has(:focus-visible) .sgs-brand-strip__brand-text', $css );
		// Every hover or focus selector reaching the names hangs off the item.
		preg_match_all( '/[^,{}]*(?::hover|:focus-visible\)?) \.sgs-brand-strip__brand-text/', $css, $found );
		$this->assertSame( array(), preg_grep( '/__item(:hover|:focus-visible|:has\(:focus-visible\)) /', $found[0], PREG_GREP_INVERT ) );
	}

	/**
	 * With "keyboard focus keeps the resting look" on, the names change on pointer hover only.
	 */
	public function test_focus_rests_leaves_out_the_focus_half(): void {
		$css = $this->hover_css( array( 'sgsFocusRests' => true ) );

		$this->assertStringContainsString( '.sgs-brand-strip__item:hover .sgs-brand-strip__brand-text', $css );
		$this->assertStringNotContainsString( 'focus-visible .sgs-brand-strip__brand-text', $css );
	}
}
