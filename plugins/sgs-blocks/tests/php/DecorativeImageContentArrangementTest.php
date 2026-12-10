<?php
/**
 * sgs/decorative-image: how the layer's blocks sit inside it (contentJustify, contentAlign).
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

	private function content_class( array $attrs ): string {
		$out = $this->render_block( 'sgs/decorative-image', $attrs, array(), array(), self::INNER );
		$this->assertSame( 1, preg_match( '/<div class="(sgs-decorative-image__content[^"]*)"/', $out['html'], $m ), $out['html'] );
		return $m[1];
	}

	public function test_unset_keeps_the_plain_content_box(): void {
		$this->assertSame( 'sgs-decorative-image__content', $this->content_class( array( 'layerBackground' => '#EE8088' ) ) );
	}

	public function test_each_setting_adds_its_modifier_class(): void {
		$class = $this->content_class( array( 'contentJustify' => 'center', 'contentAlign' => 'flex-end' ) );
		$this->assertStringContainsString( 'sgs-decorative-image__content--justify-center', $class );
		$this->assertStringContainsString( 'sgs-decorative-image__content--align-flex-end', $class );
	}

	public function test_one_setting_alone_adds_only_its_class(): void {
		$class = $this->content_class( array( 'contentJustify' => 'space-between' ) );
		$this->assertStringContainsString( '--justify-space-between', $class );
		$this->assertStringNotContainsString( '--align-', $class );
	}

	public function test_a_value_outside_the_set_adds_nothing(): void {
		$this->assertSame( 'sgs-decorative-image__content', $this->content_class( array( 'contentJustify' => 'center;color:red', 'contentAlign' => 'baseline' ) ) );
	}

	public function test_it_prints_no_css_and_no_inline_style(): void {
		$out = $this->render_block( 'sgs/decorative-image', array( 'layerBackground' => '#EE8088', 'contentJustify' => 'center' ), array(), array(), self::INNER );
		$this->assertStringNotContainsString( 'justify-content', $out['css'] );
		$this->assertStringNotContainsString( 'style="', $out['html'] );
	}
}
