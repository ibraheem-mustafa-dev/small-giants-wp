<?php
/**
 * A field's own label look (colour and typography), for a field outside an sgs/form or one that differs from its form.
 *
 * The survey test is the detector: every block whose render.php prints its label through field_label() must declare
 * the whole label set with sgs/form's own names and types, so no field block is left without the settings.
 *
 * Run with: vendor/bin/phpunit --filter FieldLabelLookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/stubs/shared-wp-stubs.php';

final class FieldLabelLookTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const SET = array(
		'labelColour',
		'labelFontSize',
		'labelFontSizeUnit',
		'labelFontFamily',
		'labelFontWeight',
		'labelFontStyle',
		'labelTextTransform',
		'labelTextDecoration',
		'labelLineHeight',
		'labelLineHeightUnit',
		'labelLetterSpacing',
		'labelLetterSpacingUnit',
		'labelTextAlign',
		'labelTextWrap',
		'labelTextStrokeWidth',
		'labelTextStrokeColour',
		'labelTextStrokeColourHover',
		'labelTextColumns',
		'labelWritingMode',
	);

	private function block_json( string $slug ): array {
		return json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . "/src/blocks/{$slug}/block.json" ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a repo file.
	}

	public function test_every_block_that_prints_a_field_label_declares_the_label_set(): void {
		$form  = $this->block_json( 'form' )['attributes'];
		$found = array();
		foreach ( glob( dirname( __DIR__, 2 ) . '/src/blocks/*/render.php' ) as $render ) {
			if ( false === strpos( (string) file_get_contents( $render ), 'field_label( ' ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a repo file.
				continue;
			}
			$slug    = basename( dirname( $render ) );
			$found[] = $slug;
			$json    = $this->block_json( $slug );
			foreach ( self::SET as $name ) {
				$this->assertArrayHasKey( $name, $json['attributes'], "{$slug} declares {$name}" );
				$this->assertSame( $form[ $name ]['type'], $json['attributes'][ $name ]['type'], "{$slug} {$name} has sgs/form's type" );
			}
			$this->assertSame( 'label', $json['supports']['sgs']['elements']['label']['prefix'] ?? '', "{$slug} label part" );
		}
		$this->assertContains( 'form-field-textarea', $found );
		$this->assertContains( 'form-field-text', $found );
	}

	public function test_a_set_label_look_prints_a_rule_that_outranks_the_forms_own_and_is_carried_on_the_label(): void {
		$out  = $this->render_block(
			'form-field-email',
			array(
				'fieldName'       => 'from',
				'label'           => 'From',
				'labelColour'     => '#3a2a22',
				'labelFontSize'   => array( 'desktop' => 15 ),
				'labelFontWeight' => '700',
			)
		);
		$html = implode( '', array_filter( $out, 'is_string' ) );
		$this->assertMatchesRegularExpression( '/class="sgs-form-field__label (sgs-fl-[0-9a-f]{8})"/', $html );
		preg_match( '/class="sgs-form-field__label (sgs-fl-[0-9a-f]{8})"/', $html, $m );
		$selector = '.sgs-form-field .sgs-form-field__label.' . $m[1];
		$this->assertStringContainsString( $selector . '{color:#3a2a22;}', $html );
		$this->assertStringContainsString( 'font-size:15px', $html );
		$this->assertStringContainsString( 'font-weight:700', $html );
	}

	public function test_a_field_with_no_label_look_prints_the_label_as_before(): void {
		$out  = $this->render_block(
			'form-field-email',
			array(
				'fieldName' => 'from',
				'label'     => 'From',
			)
		);
		$html = implode( '', array_filter( $out, 'is_string' ) );
		$this->assertStringContainsString( 'class="sgs-form-field__label">From', $html );
		$this->assertStringNotContainsString( 'sgs-fl-', $html );
	}
}
