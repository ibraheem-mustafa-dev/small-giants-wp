<?php
/**
 * R119: an sgs/button that submits a form (isSubmit) disables itself while the form is sending (context.submitting) and
 * carries its `sendingLabel` words for the swap; a button with no sendingLabel prints no sending words.
 *
 * Run: php vendor/bin/phpunit --filter FixR119Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR119Test extends TestCase {
	use BlockHarnessRenderTrait;

	private function html( array $extra ): string {
		return $this->render_block( 'sgs/button', array_merge( array( 'text' => 'Send message', 'isSubmit' => true ), $extra ) )['html'];
	}

	public function test_a_submit_button_binds_disabled_to_the_form_submitting_state(): void {
		$html = $this->html( array() );
		$this->assertStringContainsString( '<button type="submit"', $html, 'positive control: it is a submit button' );
		$this->assertStringContainsString( 'data-wp-bind--disabled="context.submitting"', $html, 'own-submit button is not bound to context.submitting: ' . substr( $html, strpos( $html, '<button' ), 200 ) );
	}

	public function test_a_plain_button_is_not_bound(): void {
		$html = $this->render_block( 'sgs/button', array( 'text' => 'Read more', 'url' => '#' ) )['html'];
		$this->assertStringNotContainsString( 'context.submitting', $html );
	}

	public function test_the_sending_label_is_printed_for_the_swap(): void {
		$html = $this->html( array( 'sendingLabel' => 'Sending…' ) );
		$this->assertStringContainsString( 'Sending…', $html, 'the sendingLabel words are not printed on the submit button' );
	}

	public function test_the_sending_label_swaps_with_the_resting_label_and_the_button_follows_aria_busy(): void {
		$html = $this->html( array( 'label' => 'Send message', 'sendingLabel' => 'Sending…' ) );
		$this->assertStringContainsString( 'data-wp-bind--aria-busy="context.submitting"', $html );
		$this->assertStringContainsString( 'sgs-button__label sgs-button__label--resting">Send message</span>', $html, 'the resting label carries its modifier' );
		$this->assertStringContainsString( 'sgs-button__label sgs-button__label--sending">Sending…</span>', $html, 'the sending words sit in their own span' );
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/button/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-button\[aria-busy="true"\] \.sgs-button__label--resting\s*\{\s*display:\s*none/', $css, 'the busy button hides the resting label' );
		$this->assertMatchesRegularExpression( '/\.sgs-button\[aria-busy="true"\] \.sgs-button__label--sending\s*\{\s*display:\s*inline/', $css, 'the busy button shows the sending label' );
	}

	public function test_without_a_sending_label_the_label_markup_is_unchanged(): void {
		$html = $this->html( array( 'label' => 'Send message' ) );
		$this->assertStringContainsString( '<span class="sgs-button__label">Send message</span>', $html );
		$this->assertStringNotContainsString( '--sending', $html );
		$this->assertStringNotContainsString( '--resting', $html );
	}

	public function test_a_button_that_is_not_a_submit_prints_no_sending_words_or_binding(): void {
		$html = $this->render_block( 'sgs/button', array( 'label' => 'Read more', 'sendingLabel' => 'Sending…' ) )['html'];
		$this->assertStringNotContainsString( 'Sending…', $html );
		$this->assertStringNotContainsString( 'context.submitting', $html );
	}

	public function test_a_visual_only_or_icon_only_submit_stays_unbound_or_label_free(): void {
		$visual = $this->html( array( 'visualOnly' => true, 'sendingLabel' => 'Sending…' ) );
		$this->assertStringNotContainsString( 'context.submitting', $visual, 'a span cue is not a control' );
		$icon = $this->html( array( 'icon' => 'send', 'iconPosition' => 'only', 'sendingLabel' => 'Sending…' ) );
		$this->assertStringNotContainsString( 'Sending…', $icon, 'an icon-only button has no label to swap' );
		$this->assertStringContainsString( 'data-wp-bind--disabled="context.submitting"', $icon, 'an icon-only submit still disables while sending' );
	}

	public function test_the_forms_own_submit_prints_the_sending_label_only_when_set(): void {
		$on  = $this->render_block( 'sgs/form', array( 'submitLabel' => 'Send', 'sendingLabel' => 'Sending…' ) )['html'];
		$this->assertStringContainsString( 'sgs-form__button-label--sending">Sending…</span>', $on );
		$this->assertStringContainsString( 'data-wp-bind--aria-busy="context.submitting"', $on );
		$off = $this->render_block( 'sgs/form', array( 'submitLabel' => 'Send' ) )['html'];
		$this->assertStringNotContainsString( '--sending', $off );
		$this->assertStringContainsString( 'data-wp-bind--disabled="context.submitting"', $off, 'positive control: the built-in submit still binds' );
	}
}
