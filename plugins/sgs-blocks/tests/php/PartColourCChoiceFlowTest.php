<?php
/**
 * Colour settings for parts of the choice flow family that had none: the numbered step circles, the line between them, the
 * choose-an-option hint, the summary's total label and lines, a question's intro text, and the result step's email field
 * border and submit button.
 *
 * With nothing saved each block prints no rule for the part; a set value prints at the part's own selector.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourCChoiceFlowTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourCChoiceFlowTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const GUARD = ':where(:root:not(.sgs-touch-input))';

	private const FLOW_PARTS = array( 'stepper-circle{', 'stepper-connector{', 'continue-hint{', 'summary-total-label{', 'summary-lines li' );

	private function flow_css( array $attrs ): string {
		$out = $this->render_block( 'sgs/choice-flow', $attrs );
		return (string) preg_replace( '/sgs-choice-flow-[0-9a-f]{8}/', 'UID', $out['css'] );
	}

	private function question( array $extra = array() ): array {
		$out = $this->render_block(
			'sgs/choice-flow-question',
			array_merge(
				array(
					'question' => 'Which box?',
					'intro'    => 'Pick the size that suits you.',
					'options'  => array( array( 'label' => 'Single', 'value' => 'single' ) ),
				),
				$extra
			)
		);
		return array_map( static fn( string $s ): string => (string) preg_replace( '/sgs-cfq-[0-9a-f]{8}/', 'UID', $s ), $out );
	}

	private function result_block( array $extra = array() ): array {
		$out = $this->render_block( 'sgs/choice-flow-result', array_merge( array( 'action' => 'email' ), $extra ) );
		return array_map( static fn( string $s ): string => (string) preg_replace( '/sgs-cfr-[0-9a-f]{8}/', 'UID', $s ), $out );
	}

	public function test_flow_with_nothing_saved_prints_none_of_the_part_rules(): void {
		$css = $this->flow_css( array() );
		foreach ( self::FLOW_PARTS as $part ) {
			$this->assertStringNotContainsString( $part, $css );
		}
	}

	public function test_flow_values_print_at_each_part(): void {
		$css = $this->flow_css(
			array(
				'stepperCircleBackground'       => '#111111',
				'stepperActiveCircleBackground' => '#222222',
				'stepperConnectorColour'        => '#333333',
				'continueHintColour'            => '#444444',
				'summaryTotalLabelColour'       => '#555555',
				'summaryLineColour'             => '#666666',
				'summaryMutedLineColour'        => '#777777',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__stepper-circle\{background-color:#111111/', $css );
		$this->assertMatchesRegularExpression( '/\.is-current \.sgs-choice-flow__stepper-circle,[^{}]*\.is-complete \.sgs-choice-flow__stepper-circle\{background-color:#222222/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__stepper-connector\{background-color:#333333/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__continue-hint\{color:#444444/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__summary-summary-total-label\{color:#555555/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__summary-lines li:not\(\.is-muted\)\{color:#666666/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-choice-flow__summary-lines li\.is-pending\{color:#777777/', $css );
	}

	public function test_question_intro_prints_only_when_set(): void {
		$plain = $this->question();
		$this->assertStringNotContainsString( '__intro{', $plain['css'] );

		$set = $this->question( array( 'introColour' => '#123456' ) );
		$this->assertStringContainsString( '.UID.UID.sgs-choice-flow-question .sgs-choice-flow-question__intro{color:#123456}', $set['css'] );
	}

	public function test_result_with_nothing_saved_prints_no_style_and_no_scope_class(): void {
		$out = $this->result_block();
		$this->assertSame( '', $out['css'] );
		$this->assertStringNotContainsString( 'UID', $out['html'] );
	}

	public function test_result_email_values_and_hovers_print_at_the_field_and_the_button(): void {
		$out   = $this->result_block(
			array(
				'emailFieldBorderColour'      => '#111111',
				'emailFieldBorderColourHover' => '#222222',
				'emailButtonBackground'       => '#333333',
				'emailButtonBackgroundHover'  => '#444444',
				'emailButtonColour'           => '#555555',
				'emailButtonColourHover'      => '#666666',
			)
		);
		$field  = '.UID.UID.sgs-choice-flow-result .sgs-choice-flow-result__email-input';
		$button = '.UID.UID.sgs-choice-flow-result .sgs-choice-flow-result__email-submit';
		$this->assertStringContainsString( 'sgs-choice-flow-result UID', $out['html'] );
		$this->assertStringContainsString( $field . '{border-color:#111111', $out['css'] );
		$this->assertStringContainsString( $button . '{background-color:#333333', $out['css'] );
		$this->assertStringContainsString( $button . '{color:#555555', $out['css'] );
		$this->assertStringContainsString( self::GUARD, $out['css'] );
		$this->assertMatchesRegularExpression( '/email-input:focus-visible[^{}]*\{[^}]*#222222/', $out['css'] );
		$this->assertMatchesRegularExpression( '/email-submit:focus-visible[^{}]*\{[^}]*#444444/', $out['css'] );
		$this->assertMatchesRegularExpression( '/email-submit:focus-visible[^{}]*\{[^}]*#666666/', $out['css'] );
	}

	public function test_result_email_colours_print_nothing_on_another_action(): void {
		$out = $this->result_block( array( 'action' => 'recommend', 'emailButtonBackground' => '#333333' ) );
		$this->assertSame( '', $out['css'] );
		$this->assertStringNotContainsString( 'UID', $out['html'] );
	}
}
