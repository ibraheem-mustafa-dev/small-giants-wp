<?php
/**
 * A floating label starts where the typed text starts: sgs/form prints --sgs-form-label-rest-left (field padding-left plus
 * border-left) when a field padding sets a left side, and the field sheet reads it with 1rem as the fallback.
 *
 * Run: php vendor/phpunit/phpunit/phpunit --filter FormFloatingLabelStartTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormFloatingLabelStartTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $attrs ): string {
		$out = $this->render_block( 'sgs/form', array_merge( array( 'formId' => 'contact' ), $attrs ), array(), array(), '<div class="sgs-form-field">x</div>', true );
		return str_replace( ' ', '', $out['css'] );
	}

	public function test_left_padding_plus_the_default_border(): void {
		$css = $this->css( array( 'fieldPadding' => array( 'desktop' => array( 'left' => '18px' ) ) ) );
		$this->assertStringContainsString( '--sgs-form-label-rest-left:calc(18px+1px)', $css );
		$this->assertSame( 1, substr_count( $css, '--sgs-form-label-rest-left:' ), 'devices that inherit print nothing again' );
	}

	public function test_a_set_border_width_and_a_phone_padding(): void {
		$css = $this->css(
			array(
				'fieldPadding'     => array(
					'desktop' => array( 'left' => 20 ),
					'mobile'  => array( 'left' => '12px' ),
				),
				'fieldBorderWidth' => array(
					'top'    => '2px',
					'right'  => '2px',
					'bottom' => '2px',
					'left'   => '2px',
				),
			)
		);
		$this->assertStringContainsString( '--sgs-form-label-rest-left:calc(20px+2px)', $css );
		$this->assertStringContainsString( '--sgs-form-label-rest-left:calc(12px+2px)', $css );
	}

	public function test_an_underline_field_has_no_left_border(): void {
		$css = $this->css(
			array(
				'fieldPadding'     => array( 'desktop' => array( 'left' => '0' ) ),
				'fieldBorderWidth' => array( 'bottom' => '1px' ),
			)
		);
		$this->assertStringContainsString( '--sgs-form-label-rest-left:calc(0px+0px)', $css );
	}

	public function test_nothing_is_printed_without_a_left_padding(): void {
		foreach ( array( array(), array( 'fieldPadding' => array( 'desktop' => array( 'top' => '20px' ) ) ), array( 'fieldBorderWidth' => array( 'left' => '3px' ) ) ) as $attrs ) {
			$this->assertStringNotContainsString( '--sgs-form-label-rest-left', $this->css( $attrs ) );
		}
	}

	public function test_the_stylesheets_read_it_with_the_old_position_as_the_fallback(): void {
		$dir = dirname( __DIR__, 2 ) . '/src/blocks/form/';
		$this->assertStringContainsString( 'left: var(--sgs-form-label-rest-left, 1rem);', (string) file_get_contents( $dir . 'field-sheet/style.css' ) );
		$this->assertSame( 2, substr_count( (string) file_get_contents( $dir . 'field-features/style.css' ), 'left: var(--sgs-form-label-rest-left, 1rem);' ) );
	}
}
