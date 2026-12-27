<?php
/**
 * A form's focused-field look outranks a field's own ground and hover, whatever the field holds at rest.
 *
 * Real case: the email, phone, choice and message boxes of an enquiry form held their own ground and stayed grey while
 * focused, beside text boxes that turned white.
 *
 * Run with: vendor/bin/phpunit --filter FieldFocusOutranksTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/stubs/shared-wp-stubs.php';
require_once dirname( __DIR__, 2 ) . '/includes/forms/field-own-style.php';
require_once dirname( __DIR__, 2 ) . '/includes/forms/field-focus-css.php';

final class FieldFocusOutranksTest extends TestCase {

	/**
	 * The class-level count of a selector: classes, attributes and pseudo-classes, `:not()` counting as what it holds and
	 * `:where()` as nothing.
	 */
	private static function weight( string $selector ): int {
		$selector = (string) preg_replace( '/:where\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/', '', $selector );
		return preg_match_all( '/\.[\w-]+|\[[^\]]*\]|(?<!:):(?!not\(|:)[\w-]+/', $selector );
	}

	/**
	 * The heaviest selector of every rule whose declarations hold the property.
	 */
	private static function heaviest( string $css, string $property ): int {
		preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$out = 0;
		foreach ( $rules as $rule ) {
			if ( str_contains( $rule[2], $property ) && ! str_starts_with( trim( $rule[1] ), '@' ) ) {
				foreach ( explode( ',', $rule[1] ) as $selector ) {
					$out = max( $out, self::weight( $selector ) );
				}
			}
		}
		return $out;
	}

	public function test_the_focused_ground_and_edge_outrank_a_fields_own(): void {
		ob_start();
		\SGS\Blocks\Forms\field_fill_only_style(
			array(
				'fieldBackground'      => '#eef2f5',
				'fieldBackgroundHover' => '#dde2e5',
			)
		);
		$fill_only = (string) ob_get_clean();
		$own       = \SGS\Blocks\Forms\field_own_style_css(
			array(
				'fieldBackground'        => '#eef2f5',
				'fieldBackgroundHover'   => '#dde2e5',
				'fieldBorderColourHover' => '#112233',
			),
			'sgs-fo-test'
		);
		$focus     = \SGS\Blocks\Forms\field_focus_css(
			array(
				'fieldFocusBackground'   => '#ffffff',
				'fieldFocusBorderColour' => '#0a7ea8',
			),
			'sgs-form-test'
		);
		$this->assertGreaterThanOrEqual( 4, self::heaviest( $fill_only, 'background' ), 'the field prints its own ground' );
		$this->assertGreaterThan( self::heaviest( $fill_only, 'background' ), self::heaviest( $focus, 'background-color' ) );
		$this->assertGreaterThan( self::heaviest( $own, 'background' ), self::heaviest( $focus, 'background-color' ) );
		$this->assertGreaterThan( self::heaviest( $own, 'border' ), self::heaviest( $focus, 'border-color' ) );
	}
}
