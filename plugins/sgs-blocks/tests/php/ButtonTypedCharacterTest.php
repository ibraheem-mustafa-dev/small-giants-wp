<?php
/**
 * Button block: a typed character (iconCharacter) prints in the icon place in the
 * button's own font, sized as letters; custom artwork outranks it, and a button
 * without one prints what it printed before.
 *
 * Run with: vendor/bin/phpunit --filter ButtonTypedCharacterTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ButtonTypedCharacterTest extends TestCase {

	use BlockHarnessRenderTrait;

	public function test_character_replaces_the_library_drawing_and_is_sized_as_letters(): void {
		$out = $this->render_block(
			'sgs/button',
			array(
				'label'             => 'All gifts',
				'icon'              => 'arrow-right',
				'iconCharacter'     => '→',
				'iconSize'          => array( 'desktop' => 18 ),
				'iconLetterSpacing' => array( 'desktop' => '1px' ),
			)
		);

		$this->assertStringContainsString( '<span class="sgs-button__icon-glyph">→</span>', $out['html'] );
		$this->assertStringNotContainsString( '<svg', $out['html'] );
		$this->assertStringContainsString( '.sgs-button__icon-glyph{font-size:var(--sgs-btn-icon-size,1em);}', $out['css'] );
		$this->assertStringContainsString( 'letter-spacing:1px', $out['css'] );
		$this->assertStringNotContainsString( '.sgs-button__icon svg{width', $out['css'] );
	}

	public function test_character_without_a_size_takes_the_button_font(): void {
		$out = $this->render_block(
			'sgs/button',
			array(
				'label'         => 'All gifts',
				'iconCharacter' => '→',
			)
		);

		$this->assertStringContainsString( 'sgs-button__icon-glyph', $out['html'] );
		$this->assertStringNotContainsString( 'font-size:var(--sgs-btn-icon-size', $out['css'] );
	}

	public function test_markup_in_the_character_is_not_printed(): void {
		$out = $this->render_block(
			'sgs/button',
			array(
				'label'         => 'Go',
				'iconCharacter' => '<img src=x onerror=alert(1)>',
			)
		);

		$this->assertStringNotContainsString( 'onerror', $out['html'] );
	}

	public function test_library_and_custom_artwork_are_unchanged(): void {
		$library = $this->render_block(
			'sgs/button',
			array(
				'label' => 'Go',
				'icon'  => 'arrow-right',
			)
		);
		$custom  = $this->render_block(
			'sgs/button',
			array(
				'label'         => 'Go',
				'iconSvg'       => '<svg viewBox="0 0 24 24"><path d="M0 0h5v5z"/></svg>',
				'iconCharacter' => '→',
			)
		);

		$this->assertStringContainsString( '<svg', $library['html'] );
		$this->assertStringNotContainsString( 'sgs-button__icon-glyph', $library['html'] );
		$this->assertStringContainsString( '<svg', $custom['html'] );
		$this->assertStringNotContainsString( 'sgs-button__icon-glyph', $custom['html'] );
	}
}
