<?php
/**
 * The form's sent view (successDisplay `replace`): after a successful send it takes the form's place, with its own
 * icon, heading, message and reset button, and the words can show what the visitor entered.
 *
 * Run: php vendor/bin/phpunit --filter FormSentViewTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormSentViewTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function form( array $attrs ): array {
		return $this->render_block( 'sgs/form', array_merge( array( 'formId' => 'contact' ), $attrs ), array(), array(), '<div class="sgs-form-field">x</div>', true );
	}

	private function sent(): array {
		return $this->form(
			array(
				'successDisplay'        => 'replace',
				'successHeading'        => 'Message sent',
				'successMessage'        => 'Thanks, {field:name|there}. Your {field:topic:lower|general} enquiry is in.',
				'successResetLabel'     => 'Send another message',
				'successIconSvg'        => '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
				'successIconSize'       => array( 'desktop' => '84px' ),
				'successIconColour'     => '#2C3E50',
				'successIconBackground' => '#D8CA50',
				'successHeadingColour'  => '#2C3E50',
				'successTextColour'     => '#4A5563',
				'successHeadingFontSize' => array( 'desktop' => 34, 'mobile' => 26 ),
				'successTextFontSize'   => array( 'desktop' => 17 ),
			)
		);
	}

	public function test_the_sent_view_holds_icon_heading_message_and_reset_button(): void {
		$html = $this->sent()['html'];
		$this->assertStringContainsString( 'class="sgs-form__sent" tabindex="-1" data-wp-bind--hidden="!context.submitted"', $html );
		$this->assertStringContainsString( '<span class="sgs-form__sent-icon" aria-hidden="true"><svg', $html );
		$this->assertStringContainsString( '<h3 class="sgs-form__sent-heading">Message sent</h3>', $html );
		$this->assertStringContainsString( 'data-wp-on--click="actions.resetForm">Send another message</button>', $html );
		$this->assertSame( 1, substr_count( $html, 'class="sgs-form__message sgs-form__message--success"' ), 'the success message is printed once' );
	}

	public function test_tokens_become_holders_that_show_their_fallback(): void {
		$html = $this->sent()['html'];
		$this->assertStringContainsString( '<span class="sgs-form__sent-value" data-sgs-field="name" data-sgs-fallback="there">there</span>', $html );
		$this->assertStringContainsString( '<span class="sgs-form__sent-value" data-sgs-field="topic" data-sgs-case="lower" data-sgs-fallback="general">general</span>', $html );
		$this->assertStringNotContainsString( '{field:', $html );
	}

	public function test_its_looks_print_on_the_form_scope(): void {
		$css = str_replace( ' ', '', $this->sent()['css'] );
		foreach (
			array(
				'.sgs-form__sent-heading{color:#2C3E50;}',
				'.sgs-form__message--success{color:#4A5563;}',
				'.sgs-form__sent-icon{color:#2C3E50;}',
				'.sgs-form__sent-icon{background-color:#D8CA50;}',
				'width:84px',
				'height:84px',
				'font-size:34px',
				'font-size:26px',
				'font-size:17px',
			) as $rule
		) {
			$this->assertStringContainsString( $rule, $css );
		}
	}

	public function test_the_icon_and_message_follow_the_headings_alignment(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/forms/sent-view.php';
		$this->sent();
		$left = str_replace( ' ', '', sgs_form_sent_css( array( 'successHeadingTextAlign' => array( 'desktop' => 'left' ) ), '.f', array() ) );
		$this->assertStringContainsString( '.f.sgs-form__sent{text-align:left', $left );
		$this->assertStringContainsString( '.f.sgs-form__sent-icon,.f.sgs-form__message--success{margin-left:0;margin-right:auto', $left );
		// Negative control: no alignment leaves the centred view.
		$this->assertStringNotContainsString( 'margin-left', sgs_form_sent_css( array(), '.f', array() ) );
	}

	public function test_a_token_inside_a_tag_is_left_alone(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/forms/sent-view.php';
		$out = sgs_form_sent_tokens( '<a href="/x/{field:name}">Hello {field:name}</a>' );
		$this->assertStringContainsString( 'href="/x/{field:name}"', $out );
		$this->assertStringContainsString( 'data-sgs-field="name"', $out );
	}

	public function test_a_form_that_asks_for_no_sent_view_keeps_its_message_under_the_form(): void {
		// Negative control: the markup and CSS a saved form had before.
		$out = $this->form( array( 'successMessage' => 'Thank you.' ) );
		$this->assertDoesNotMatchRegularExpression( '/sgs-form__sent|resetForm/', $out['html'] . $out['css'] );
		$this->assertStringContainsString( 'class="sgs-form__message sgs-form__message--success"', $out['html'] );
		$this->assertStringContainsString( 'data-wp-bind--hidden="!context.submitted"', $out['html'] );
	}

	public function test_no_new_setting_carries_a_default_so_saved_forms_keep_their_scope_class(): void {
		$attributes = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form/block.json' ), true )['attributes'];
		$added      = array_filter( array_keys( $attributes ), static fn( $name ) => 0 === strpos( $name, 'success' ) && ! in_array( $name, array( 'successMessage', 'successRedirect', 'successRedirectSource' ), true ) );
		$this->assertNotEmpty( $added );
		foreach ( array_merge( $added, array( 'validFieldLook' ) ) as $name ) {
			$this->assertArrayNotHasKey( 'default', $attributes[ $name ], $name );
		}
	}

	public function test_blocks_shown_once_sent_move_out_of_the_fields_and_into_the_sent_view(): void {
		$content = '<div class="sgs-form-field">x</div><!--sgs-form-sent--><div class="sgs-form__sent-blocks">next steps</div><!--/sgs-form-sent-->';
		$attrs   = array(
			'formId'            => 'contact',
			'successDisplay'    => 'replace',
			'successMessage'    => 'Thanks',
			'successResetLabel' => 'Again',
		);
		$html    = $this->render_block( 'sgs/form', $attrs, array(), array(), '', true, array( 'content-file' => $content ) )['html'];
		$this->assertSame( 1, substr_count( $html, 'next steps' ) );
		$this->assertStringNotContainsString( '<!--sgs-form-sent-->', $html );
		$this->assertGreaterThan( strpos( $html, 'class="sgs-form__sent"' ), strpos( $html, 'next steps' ) );
		$this->assertLessThan( strpos( $html, 'actions.resetForm' ), strpos( $html, 'next steps' ) );
		// With the form kept, they print after the message, hidden until it is sent.
		unset( $attrs['successDisplay'] );
		$html = $this->render_block( 'sgs/form', $attrs, array(), array(), '', true, array( 'content-file' => $content ) )['html'];
		$this->assertStringContainsString( '<div data-wp-bind--hidden="!context.submitted" hidden><div class="sgs-form__sent-blocks">next steps', $html );
	}

	public function test_a_form_that_stays_paints_its_message_box_and_can_put_it_beside_the_button(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/forms/sent-view.php';
		$this->sent();
		$attrs = array(
			'successBackground' => 'transparent',
			'successPadding'    => array( 'desktop' => array( 'top' => '0px' ) ),
		);
		$css   = str_replace( ' ', '', sgs_form_sent_css( $attrs, '.f', array() ) );
		$this->assertStringContainsString( '.f.sgs-form__message--success{background-color:transparent', $css );
		$this->assertStringContainsString( 'padding-top:0px', $css );
		$this->assertStringNotContainsString( '.f.sgs-form__sent{', $css );
		$replace = str_replace( ' ', '', sgs_form_sent_css( $attrs + array( 'successDisplay' => 'replace' ), '.f', array() ) );
		$this->assertStringContainsString( '.f.sgs-form__sent{background-color:transparent', $replace );

		$beside = $this->form( array( 'successMessagePlace' => 'beside' ) )['html'];
		$this->assertMatchesRegularExpression( '#sgs-form__actions.*sgs-form__message--success.*</div>\s*</form>#s', $beside );
		$this->assertSame( 1, substr_count( $beside, 'sgs-form__message--success' ) );
		$this->assertDoesNotMatchRegularExpression( '#sgs-form__message--success.*</form>#s', $this->form( array() )['html'] );
	}

	public function test_hiding_what_sits_beside_the_form_is_off_by_default(): void {
		$this->assertStringNotContainsString( 'data-sgs-hides-beside', $this->form( array() )['html'] );
		$this->assertStringContainsString( 'data-sgs-hides-beside="true"', $this->form( array( 'successHidesBeside' => true ) )['html'] );
	}
}
