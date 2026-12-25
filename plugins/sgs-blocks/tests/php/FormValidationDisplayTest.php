<?php
/**
 * A form chooses how its errors show (validationDisplay: both, inline or browser) and the colour they wear (errorColour, errorFieldBackground) (R094).
 * - validationDisplay 'inline' marks the form root so view.js skips the browser popup (the Jest test fix-R094 drives that);
 * - errorColour / errorFieldBackground print --sgs-error-border / --sgs-error-bg on the form's scope (empty prints nothing);
 * - a required tiles group carries its own msgRequired copy (data-sgs-msg-required) like the other fields.
 *
 * Run: php vendor/bin/phpunit --filter FormValidationDisplayTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormValidationDisplayTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function form( array $attrs ): array {
		return $this->render_block( 'sgs/form', array_merge( array( 'formId' => 'contact' ), $attrs ), array(), array(), '<div class="sgs-form-field">x</div>', true );
	}

	public function test_error_colour_and_field_tint_print_on_the_form_scope(): void {
		$out = $this->form(
			array(
				'errorColour'          => '#C8412B',
				'errorFieldBackground' => '#FFF6F4',
			)
		);
		$css = str_replace( ' ', '', $out['css'] );
		$this->assertStringContainsString( '--sgs-error-border:#C8412B', $css, 'errorColour #C8412B does not print --sgs-error-border on the form scope (the form paints its default red)' );
		$this->assertStringContainsString( '--sgs-error-bg:#FFF6F4', $css, 'errorFieldBackground #FFF6F4 does not print --sgs-error-bg on the form scope' );
	}

	public function test_inline_mode_marks_the_form_root(): void {
		$out = $this->form( array( 'validationDisplay' => 'inline' ) );
		$this->assertMatchesRegularExpression(
			'/sgs-form--(validation-)?inline|data-sgs-validation(-display)?="inline"|data-validation(-display)?="inline"/',
			$out['html'],
			'validationDisplay inline leaves no marker on the form root, so view.js cannot tell it from the default'
		);
	}

	public function test_default_form_carries_no_validation_marker_and_no_error_vars(): void {
		// Negative control: today's markup and CSS, unchanged when the settings are unset.
		$out = $this->form( array() );
		$this->assertDoesNotMatchRegularExpression( '/sgs-form--(validation-)?inline|data-sgs-validation|--sgs-error-bg/', $out['html'] . $out['css'] );
	}

	public function test_required_tiles_group_declares_and_prints_its_own_required_message(): void {
		// WordPress drops attributes a block does not declare before render.php runs, so the declaration is the gap.
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form-field-tiles/block.json' ), true );
		$this->assertArrayHasKey( 'msgRequired', $json['attributes'], 'sgs/form-field-tiles declares no msgRequired attribute (the other fields do), so a required tiles group has no message of its own' );
		$out = $this->render_block(
			'sgs/form-field-tiles',
			array(
				'fieldName'   => 'topic',
				'label'       => 'What is it about?',
				'required'    => true,
				'msgRequired' => 'Please choose at least one topic',
				'tiles'       => array(
					array( 'value' => 'order', 'label' => 'My order' ),
					array( 'value' => 'other', 'label' => 'Something else' ),
				),
			)
		);
		$this->assertStringContainsString( 'data-sgs-msg-required="Please choose at least one topic"', $out['html'] );
	}

	public function test_error_colour_and_tint_mark_the_form_and_print_only_on_that_form(): void {
		$out = $this->form(
			array(
				'errorColour'          => '#C8412B',
				'errorFieldBackground' => '#FFF6F4',
			)
		);
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--error-colour\b/', $out['html'], 'errorColour leaves no class for the label to wear it' );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--error-tint\b/', $out['html'], 'errorFieldBackground leaves no class for the invalid field tint' );
		// Only the colour: the tint class and variable stay off.
		$only = $this->form( array( 'errorColour' => '#C8412B' ) );
		$this->assertStringContainsString( '--sgs-error-border:#C8412B', str_replace( ' ', '', $only['css'] ) );
		$this->assertDoesNotMatchRegularExpression( '/sgs-form--error-tint|--sgs-error-bg/', $only['html'] . $only['css'], 'an unset tint prints nothing' );
		$this->assertStringContainsString( 'sgs-form--error-colour', $only['html'] );
	}

	public function test_a_palette_colour_resolves_to_its_preset_variable(): void {
		$out = $this->form( array( 'errorColour' => 'accent' ) );
		$this->assertStringContainsString( '--sgs-error-border:var(--wp--preset--color--accent', str_replace( ' ', '', $out['css'] ) );
	}

	public function test_only_inline_changes_the_validation_markup(): void {
		// Control: the default word, an empty value and a value the form does not offer behave as today's form (no marker).
		foreach ( array( 'both', '', 'nonsense' ) as $value ) {
			$out = $this->form( array( 'validationDisplay' => $value ) );
			$this->assertDoesNotMatchRegularExpression( '/sgs-form--validation-inline/', $out['html'], "validationDisplay '{$value}' must not mark the form inline" );
		}
		$inline = $this->form( array( 'validationDisplay' => 'inline' ) );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--validation-inline\b/', $inline['html'] );
	}

	public function test_browser_mode_marks_the_form_for_the_popup_alone(): void {
		// Browser only: the inline class keeps the :user-invalid look off, and its own class tells view.js to mark nothing.
		$out = $this->form( array( 'validationDisplay' => 'browser' ) );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--validation-browser\b/', $out['html'], 'validationDisplay browser leaves no browser class for view.js' );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--validation-inline\b/', $out['html'], 'validationDisplay browser must keep the :user-invalid look off through the inline class' );
		// Control: inline marks the inline class and never the browser class.
		$inline = $this->form( array( 'validationDisplay' => 'inline' ) );
		$this->assertDoesNotMatchRegularExpression( '/sgs-form--validation-browser/', $inline['html'] );
	}

	public function test_valid_field_look_none_marks_the_form_and_the_green_rule_skips_it(): void {
		$none = $this->form( array( 'validFieldLook' => 'none' ) );
		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-form--valid-plain\b/', $none['html'] );
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form/field-sheet/style.css' );
		$this->assertStringContainsString( ':user-valid:not(:placeholder-shown):not(:focus):not(:where(.sgs-form--valid-plain *))', $sheet );
		// Controls: the default, the default word and a value the form does not offer keep the green look.
		foreach ( array( array(), array( 'validFieldLook' => 'tick' ), array( 'validFieldLook' => 'nonsense' ) ) as $attrs ) {
			$this->assertStringNotContainsString( 'sgs-form--valid-plain', $this->form( $attrs )['html'] );
		}
	}

	public function test_tiles_message_sits_on_the_first_tile_input_the_form_script_reads(): void {
		$out = $this->render_block(
			'sgs/form-field-tiles',
			array(
				'fieldName'   => 'topic',
				'label'       => 'What is it about?',
				'required'    => true,
				'multiSelect' => true,
				'msgRequired' => 'Please choose at least one topic',
				'tiles'       => array(
					array( 'value' => 'order', 'label' => 'My order' ),
					array( 'value' => 'other', 'label' => 'Something else' ),
				),
			)
		);
		$this->assertMatchesRegularExpression( '/<input type="checkbox"[^>]*data-sgs-msg-required="Please choose at least one topic"/', $out['html'], 'the first tile input carries the message custom-messages.js::syncGroupRequired reads' );
		$this->assertStringContainsString( 'data-sgs-group-required', $out['html'] );
		// Control: no message, no attribute.
		$none = $this->render_block( 'sgs/form-field-tiles', array( 'fieldName' => 'topic', 'label' => 'Topic', 'required' => true, 'multiSelect' => true, 'tiles' => array( array( 'value' => 'a', 'label' => 'A' ) ) ) );
		$this->assertStringNotContainsString( 'data-sgs-msg-required', $none['html'] );
	}
}
