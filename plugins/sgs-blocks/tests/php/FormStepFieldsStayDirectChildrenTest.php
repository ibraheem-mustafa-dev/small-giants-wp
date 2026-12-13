<?php
/**
 * A form step with padding paints it on the step element itself, so the step's fields stay direct children of the step's
 * grid (the form's half and third field widths and its gap setting only reach direct children). Real input: the Indus
 * trade-application step (padding 28px top, no side padding, no content width). A step that sets a content width keeps the
 * content band that carries the width cap; an unpadded step is unchanged.
 *
 * Run: php vendor/bin/phpunit --filter FormStepFieldsStayDirectChildrenTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormStepFieldsStayDirectChildrenTest extends TestCase {
	use BlockHarnessRenderTrait;

	private const FIELD = '<div class="sgs-form-field sgs-fix-field">x</div>';

	private static function box( string $top, string $right = '0', string $bottom = '0', string $left = '0' ): array {
		return array( 'top' => $top, 'right' => $right, 'bottom' => $bottom, 'left' => $left );
	}

	/** @return array{html: string, css: string} */
	private function step( array $attrs ): array {
		return $this->render_block( 'sgs/form-step', array_merge( array( 'label' => 'About you' ), $attrs ), array(), array(), self::FIELD, true );
	}

	/** The opening tag of the step's own element. */
	private static function step_tag( string $html ): string {
		preg_match( '/<div[^>]*class="[^"]*sgs-form-step[^"]*"[^>]*>/', $html, $m );
		return $m[0] ?? '';
	}


	/** Whether a rule printing `$decl` has a selector that is one of the step element's own classes (not a band or a child). */
	private static function printed_on_step( array $out, string $decl ): bool {
		$classes = array();
		if ( preg_match( '/class="([^"]*sgs-form-step[^"]*)"/', self::step_tag( $out['html'] ), $m ) ) {
			$classes = explode( ' ', $m[1] );
		}
		foreach ( $classes as $c ) {
			if ( '' !== $c && preg_match( '/(?:^|\})\.' . preg_quote( $c, '/' ) . '\{[^}]*' . preg_quote( $decl, '/' ) . '/', $out['css'] ) ) {
				return true;
			}
		}
		return false;
	}

	public function test_a_padded_step_keeps_its_fields_as_direct_children_and_paints_the_padding_on_itself(): void {
		$out = $this->step( array( 'contentWidth' => array(), 'padding' => array( 'desktop' => self::box( '28px' ) ) ) );
		$this->assertStringContainsString( 'sgs-fix-field', $out['html'], 'fixture field missing: ' . $out['html'] );
		$this->assertStringNotContainsString( 'sgs-form-step__content-band', $out['html'], 'the padded step wraps its fields in a content band: ' . $out['html'] );
		$this->assertStringNotContainsString( 'sgs-container__inner', $out['html'], 'the padded step prints an inner band around its fields' );
		$this->assertMatchesRegularExpression( '/<div[^>]*sgs-form-step[^>]*>\s*<div class=[^>]*sgs-fix-field/', $out['html'], 'the field is not the step\'s direct child' );
		$this->assertTrue( self::printed_on_step( $out, 'padding-top:28px' ), 'the 28px top padding is not printed on the step element: ' . $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/__inner[^{}]*\{[^}]*padding-top:28px/', $out['css'], 'the padding still paints a band' );
	}

	public function test_padding_at_every_device_is_printed_on_the_step_itself(): void {
		$out = $this->step(
			array(
				'padding' => array(
					'desktop' => self::box( '28px' ),
					'tablet'  => self::box( '20px' ),
					'mobile'  => self::box( '12px' ),
				),
			)
		);
		$this->assertStringNotContainsString( 'sgs-form-step__content-band', $out['html'] );
		foreach ( array( '28px', '20px', '12px' ) as $px ) {
			$this->assertStringContainsString( 'padding-top:' . $px, $out['css'], "padding-top $px is not printed: " . $out['css'] );
		}
	}

	public function test_side_padding_also_stays_on_the_step(): void {
		$out = $this->step( array( 'padding' => array( 'desktop' => self::box( '0', '18px', '0', '18px' ) ) ) );
		$this->assertStringNotContainsString( 'sgs-form-step__content-band', $out['html'] );
		$this->assertTrue( self::printed_on_step( $out, 'padding-left:18px' ), $out['css'] );
	}

	public function test_control_an_unpadded_step_is_unchanged_and_prints_no_band(): void {
		$out = $this->step( array() );
		$this->assertStringNotContainsString( 'sgs-form-step__content-band', $out['html'] );
		$this->assertMatchesRegularExpression( '/<div[^>]*sgs-form-step[^>]*>\s*<div class=[^>]*sgs-fix-field/', $out['html'] );
		$this->assertDoesNotMatchRegularExpression( '/padding-top/', $out['css'] );
	}

	public function test_control_a_step_with_a_content_width_keeps_its_band_and_its_cap(): void {
		$out = $this->step( array( 'contentWidth' => array( 'desktop' => '640px' ), 'padding' => array( 'desktop' => self::box( '28px' ) ) ) );
		$this->assertMatchesRegularExpression( '/max-width:640px/', $out['css'], 'the content width cap is lost: ' . $out['css'] );
	}
}
