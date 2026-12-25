<?php
/**
 * A choice group's question (a <legend> with the field label class) takes its own colour and type on sgs/form
 * (legendColour, legend*), over the field label's.
 *
 * Run: php vendor/bin/phpunit --filter FormLegendTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormLegendTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $attrs ): string {
		return str_replace( ' ', '', $this->render_block( 'sgs/form', array_merge( array( 'formId' => 'contact' ), $attrs ), array(), array(), '<div class="sgs-form-field">x</div>', true )['css'] );
	}

	public function test_group_headings_take_their_own_colour_and_type_over_the_labels(): void {
		$css = $this->css(
			array(
				'labelColour'      => '#6B7784',
				'legendColour'     => '#2C3E50',
				'legendFontSize'   => array( 'desktop' => 15 ),
				'legendFontWeight' => '700',
			)
		);
		$this->assertStringContainsString( '.sgs-form-field__label{color:#6B7784;}', $css );
		$this->assertStringContainsString( 'legend.sgs-form-field__label{color:#2C3E50;}', $css );
		$this->assertMatchesRegularExpression( '/legend\.sgs-form-field__label\{[^}]*font-weight:700/', $css );
	}

	public function test_unset_group_headings_wear_the_field_labels_look(): void {
		// Negative control.
		$this->assertStringNotContainsString( 'legend.sgs-form-field__label', $this->css( array( 'labelColour' => '#6B7784' ) ) );
	}
}
