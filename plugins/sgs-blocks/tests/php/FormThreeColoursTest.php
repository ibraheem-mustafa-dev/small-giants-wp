<?php
/**
 * The upload box border, help text and review introduction colours: each prints nothing while empty, and its rest and
 * hover values once set.
 *
 * Run: php vendor/phpunit/phpunit/phpunit --filter FormThreeColoursTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormThreeColoursTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function render( string $slug, array $attrs ): array {
		$out = $this->render_block( $slug, $attrs, array(), array(), 'sgs/form' === $slug ? '<div class="sgs-form-field">x</div>' : '', true );
		return array( $out['html'], str_replace( ' ', '', $out['css'] ) );
	}

	public function test_an_upload_field_prints_its_own_box_border_colour_at_rest_and_on_hover(): void {
		[ $html, $css ] = $this->render( 'sgs/form-field-file', array( 'fieldName' => 'script' ) );
		$this->assertStringNotContainsString( 'sgs-fz-', $html );
		$this->assertStringNotContainsString( 'border-color', $css );

		[ $html, $css ] = $this->render(
			'sgs/form-field-file',
			array(
				'fieldName'                  => 'script',
				'fileLabelBorderColour'      => '#c9c2b8',
				'fileLabelBorderColourHover' => '#141414',
			)
		);
		$this->assertMatchesRegularExpression( '/sgs-fz-[0-9a-f]{8}/', $html );
		$this->assertMatchesRegularExpression( '/\.sgs-form-field__file-zone\.sgs-fz-\w+\.sgs-form-field__file-label\{border-color:#c9c2b8/', $css );
		$this->assertMatchesRegularExpression( '/:not\(\.sgs-form-field__file-zone--native\):hover\.sgs-form-field__file-label[^{]*\{border-color:#141414/', $css );
		// A finger presses the input over the box, so the zone carries the pressed class, never the label.
		$this->assertMatchesRegularExpression( '/file-zone--native\)\.sgs-pressed\.sgs-form-field__file-label[^{]*\{border-color:#141414/', $css );
		$this->assertDoesNotMatchRegularExpression( '/file-label(\.sgs-pressed|:hover)/', $css );
	}

	public function test_a_native_look_upload_field_paints_the_input(): void {
		[ , $css ] = $this->render(
			'sgs/form-field-file',
			array(
				'fieldName'             => 'script',
				'zoneStyle'             => 'native',
				'fileLabelBorderColour' => '#c9c2b8',
			)
		);
		$this->assertStringContainsString( '.sgs-form-field__file-input{border-color:#c9c2b8', $css );
		$this->assertStringNotContainsString( ':hover', $css );
	}

	public function test_help_lines_and_the_upload_hint_take_the_help_text_colour(): void {
		[ , $css ] = $this->render( 'sgs/form', array( 'formId' => 'contact' ) );
		$this->assertStringNotContainsString( '.sgs-form-field__help{color', $css );
		$this->assertStringNotContainsString( '.sgs-form-field__file-hint{color', $css );

		[ , $css ] = $this->render(
			'sgs/form',
			array(
				'formId'              => 'contact',
				'helpTextColour'      => '#5e6873',
				'helpTextColourHover' => '#141414',
			)
		);
		foreach ( array( 'help', 'file-hint' ) as $part ) {
			$this->assertStringContainsString( '.sgs-form-field__' . $part . '{color:#5e6873', $css );
			$this->assertMatchesRegularExpression( '/\.sgs-form-field__' . $part . ':hover[^{]*\{color:#141414/', $css );
		}
	}

	public function test_the_review_introduction_takes_its_colour(): void {
		[ , $css ] = $this->render( 'sgs/form-review', array( 'intro' => 'Check these.' ) );
		$this->assertStringNotContainsString( '.sgs-form-review__intro', $css );

		[ , $css ] = $this->render(
			'sgs/form-review',
			array(
				'intro'            => 'Check these.',
				'introColour'      => '#4a5563',
				'introColourHover' => '#141414',
			)
		);
		$this->assertStringContainsString( '.sgs-form-review__intro{color:#4a5563', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-form-review__intro:hover[^{]*\{color:#141414/', $css );
	}
}
