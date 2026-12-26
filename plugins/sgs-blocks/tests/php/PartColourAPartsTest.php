<?php
/**
 * Colour settings on parts only the stylesheet painted: a set value prints at the part's own selector (hover following the
 * row or zone the part sits in); an unset one prints no rule.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourAPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourAPartsTest extends TestCase {

	use BlockHarnessRenderTrait;

	public static function parts(): array {
		$form = '.sgs-form-d6bb59be ';
		$zone = '.sgs-form-field__file-zone:not(.sgs-form-field__file-zone--native):hover .sgs-form-field__file-button';
		return array(
			// slug, base attributes, settings, fragments the printed CSS must hold.
			'form column heading' => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'gridColHeadingColour' => '#010101', 'gridColHeadingColourHover' => '#020202' ),
				array( '.sgs-form-field__column-heading{color:#010101}', '.sgs-form-field__column-heading:hover{color:#020202}' ),
			),
			'form saved notice'   => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'savedNoticeColour' => '#010101', 'savedNoticeColourHover' => '#020202' ),
				array( '.sgs-form__saved-notice{color:#010101}', '.sgs-form__saved-notice:hover{color:#020202}' ),
			),
			'form uploading text' => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'fileProgressColour' => '#010101', 'fileProgressColourHover' => '#020202' ),
				array( '.sgs-form-file__progress{color:#010101}', '.sgs-form-file__progress:hover{color:#020202}' ),
			),
			'form choose file'    => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'fileButtonColour' => '#010101', 'fileButtonColourHover' => '#020202', 'fileButtonBorderColour' => '#030303', 'fileButtonBorderColourHover' => '#040404' ),
				array( '.sgs-form-field__file-button{color:#010101;border-color:#030303;}', $zone . '{color:#020202;border-color:#040404;}' ),
			),
		);
	}

	/** @dataProvider parts */
	public function test_set_values_print_and_unset_values_print_nothing( string $slug, array $base, array $set, array $fragments ): void {
		$unset = $this->render_block( $slug, $base );
		$out   = $this->render_block( $slug, $base + $set );
		foreach ( $set as $value ) {
			if ( is_string( $value ) && str_starts_with( $value, '#' ) ) {
				$this->assertStringNotContainsString( $value, $unset['css'] . $unset['html'] );
			}
		}
		foreach ( $fragments as $fragment ) {
			$this->assertStringNotContainsString( $fragment, $unset['css'] . $unset['html'] );
			$this->assertStringContainsString( $fragment, $out['css'] . $out['html'] );
		}
	}
}
