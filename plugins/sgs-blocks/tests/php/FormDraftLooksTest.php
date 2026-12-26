<?php
/**
 * Form looks a draft states and the blocks print: a textarea height written as a keyword, the current step's ring width, a
 * choice question beside its choices.
 *
 * Run: php vendor/phpunit/phpunit/phpunit --filter FormDraftLooksTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormDraftLooksTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( string $slug, array $attrs ): string {
		$out = $this->render_block( $slug, $attrs, array(), array(), 'sgs/form' === $slug ? '<div class="sgs-form-field">x</div>' : '', true );
		return str_replace( ' ', '', $out['css'] );
	}

	public function test_a_textarea_height_keyword_is_printed_as_no_minimum(): void {
		foreach ( array( 'auto', 'none' ) as $keyword ) {
			$own = $this->css( 'sgs/form-field-textarea', array( 'fieldName' => 'note', 'inputMinHeight' => array( 'desktop' => $keyword ) ) );
			$this->assertStringContainsString( 'textarea.sgs-form-field__input{min-height:0;}', $own, $keyword );
			$form = $this->css( 'sgs/form', array( 'formId' => 'contact', 'fieldTextareaMinHeight' => array( 'desktop' => $keyword ) ) );
			$this->assertStringContainsString( 'textarea.sgs-form-field__input{min-height:0;}', $form, $keyword );
		}
	}

	public function test_a_textarea_height_left_blank_prints_no_minimum_rule(): void {
		$this->assertStringNotContainsString( 'min-height', $this->css( 'sgs/form-field-textarea', array( 'fieldName' => 'note' ) ) );
		$this->assertStringContainsString( 'min-height:85px', $this->css( 'sgs/form-field-textarea', array( 'fieldName' => 'note', 'inputMinHeight' => array( 'desktop' => '85px' ) ) ) );
	}
}
