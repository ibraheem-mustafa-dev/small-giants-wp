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
			$own = $this->css(
				'sgs/form-field-textarea',
				array(
					'fieldName'      => 'note',
					'inputMinHeight' => array( 'desktop' => $keyword ),
				)
			);
			$this->assertStringContainsString( 'textarea.sgs-form-field__input{min-height:0;}', $own, $keyword );
			$form = $this->css(
				'sgs/form',
				array(
					'formId'                 => 'contact',
					'fieldTextareaMinHeight' => array( 'desktop' => $keyword ),
				)
			);
			$this->assertStringContainsString( 'textarea.sgs-form-field__input{min-height:0;}', $form, $keyword );
		}
	}

	public function test_the_current_step_ring_takes_the_draft_width_on_current_and_passed_steps(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'formId'                      => 'contact',
				'stepNumberActiveBorderWidth' => '2px',
			)
		);
		$this->assertStringContainsString( '.sgs-form__progress-step--active.sgs-form__progress-step-number,', $css );
		$this->assertStringContainsString( '.sgs-form__progress-step--completed.sgs-form__progress-step-number{border-width:2px;}', $css );
		$this->assertStringNotContainsString( 'border-width', $this->css( 'sgs/form', array( 'formId' => 'contact' ) ) );
	}

	public function test_a_question_set_beside_shares_a_line_with_its_choices_on_that_device(): void {
		$tiles = array(
			'fieldName'         => 'reply',
			'label'             => 'Reply by',
			'questionPlacement' => array(
				'desktop' => 'beside',
				'mobile'  => 'above',
			),
			'questionGap'       => '16px',
		);
		$out   = $this->render_block( 'sgs/form-field-tiles', $tiles, array(), array(), '', true );
		$css   = str_replace( ' ', '', $out['css'] );
		$this->assertStringContainsString( 'sgs-form-field--question-beside', $out['html'] );
		$this->assertStringContainsString( '.sgs-form-field__group>.sgs-form-field__label{flex-basis:auto', $css );
		$this->assertStringContainsString( '{flex-basis:100%', $css );
		$this->assertStringContainsString( '.sgs-form-field--question-beside{column-gap:16px;}', $css );
		// The fieldset draws no box, so WebKit lays its legend out in the field's own row.
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form/field-sheet/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-form-field--question-beside > \.sgs-form-field__group \{\s*display: contents;/', $sheet );

		unset( $tiles['questionPlacement'] );
		$above = $this->render_block( 'sgs/form-field-tiles', $tiles, array(), array(), '', true );
		$this->assertStringNotContainsString( 'question-beside', $above['html'] );
		$this->assertStringNotContainsString( 'flex-basis', $above['css'] );
	}

	public function test_a_ticked_card_row_takes_its_own_fill_and_border(): void {
		$field = array(
			'fieldName'              => 'same',
			'optionPresentation'     => 'card',
			'options'                => array(
				array(
					'value' => 'y',
					'label' => 'Same address',
				),
			),
			'rowBackgroundChecked'   => '#e6f2f6',
			'rowBorderColourChecked' => '#0a7ea8',
		);
		$css   = str_replace( ' ', '', $this->css( 'sgs/form-field-checkbox', $field ) );
		$this->assertStringContainsString( '.sgs-form-field__option:has(input[type="checkbox"]:checked){background-color:#e6f2f6;border-color:#0a7ea8;}', $css );
		unset( $field['rowBackgroundChecked'], $field['rowBorderColourChecked'] );
		$this->assertStringNotContainsString( ':has(', $this->css( 'sgs/form-field-checkbox', $field ) );
	}

	public function test_a_textarea_height_left_blank_prints_no_minimum_rule(): void {
		$this->assertStringNotContainsString( 'min-height', $this->css( 'sgs/form-field-textarea', array( 'fieldName' => 'note' ) ) );
		$this->assertStringContainsString(
			'min-height:85px',
			$this->css(
				'sgs/form-field-textarea',
				array(
					'fieldName'      => 'note',
					'inputMinHeight' => array( 'desktop' => '85px' ),
				)
			)
		);
	}

	public function test_the_sent_view_prints_its_frames_spacing_and_reference(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/forms/sent-view.php';
		$css = str_replace(
			' ',
			'',
			sgs_form_sent_css(
				array(
					'successIconBorderWidth'  => array(
						'desktop' => array(
							'top'    => '2px',
							'right'  => '2px',
							'bottom' => '2px',
							'left'   => '2px',
						),
					),
					'successIconBorderColour' => '#3a2a22',
					'successIconShadow'       => '5px 5px 0px 0px',
					'successIconShadowColour' => '#3a2a22',
					'successIconRotate'       => -8,
					'successBackground'       => '#ffffff',
					'successMaxWidth'         => '760px',
					'successHeadingMarginTop' => array( 'desktop' => '12px' ),
					'successTextMaxWidth'     => 'none',
					'successResetMinHeight'   => 40,
				),
				'.f',
				array()
			)
		);
		foreach ( array( 'border-width:2px', 'box-shadow:', 'rotate:-8deg', 'background-color:#ffffff', 'max-width:760px', 'margin-top:12px', 'max-width:none', 'min-height:40px' ) as $rule ) {
			$this->assertStringContainsString( $rule, $css );
		}
		$plain = sgs_form_sent_css( array(), '.f', array() );
		foreach ( array( 'border', 'box-shadow', 'rotate', 'margin-top', 'min-height' ) as $rule ) {
			$this->assertStringNotContainsString( $rule, $plain );
		}

		$html = sgs_form_sent_tokens( 'Your reference is {reference:IND-}.' );
		$this->assertStringContainsString( '<span class="sgs-form__sent-reference" data-sgs-prefix="IND-"></span>', $html );
	}
}
