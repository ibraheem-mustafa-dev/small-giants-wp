<?php
/**
 * Part fills and the commerce note's text colour: a set normal and hover value prints at the part's own selector, the hover
 * following the card or row the part sits in; an unset one prints no rule.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourAFillTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourAFillTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function printed( string $slug, array $attrs ): string {
		$out = $this->render_block( $slug, $attrs );
		return $out['css'] . $out['html'];
	}

	public static function fills(): array {
		$note  = array( 'text' => 'Note' );
		$field = array( 'fieldName' => 'x', 'label' => 'L' );
		$cases = array(
			// slug, base attributes, resting attribute, hover attribute, CSS property, resting selector end, hover selector end.
			'note text'       => array( 'sgs/commerce-note', $note, 'commerceNoteColour', 'commerceNoteColourHover', 'color', '.wp-block-sgs-commerce-note', '.wp-block-sgs-commerce-note:hover' ),
			'review avatar'   => array( 'sgs/google-reviews', array( 'dataSource' => 'placeholder' ), 'avatarBackgroundColour', 'avatarBackgroundColourHover', 'background-color', '.sgs-google-reviews__avatar-initials', '.sgs-google-reviews__review:hover .sgs-google-reviews__avatar' ),
			'post image'      => array( 'sgs/post-grid', array(), 'imageBackgroundColour', 'imageBackgroundColourHover', 'background-color', '.sgs-post-grid__image-placeholder', '.sgs-post-grid__card:hover .sgs-post-grid__image' ),
			'timeline media'  => array( 'sgs/timeline', array(), 'mediaBackgroundColour', 'mediaBackgroundColourHover', 'background-color', '.sgs-timeline__media-slot', '.sgs-timeline__entry:hover .sgs-timeline__media-slot' ),
		);
		foreach ( array( 'address', 'date', 'email', 'number', 'phone', 'select', 'textarea' ) as $type ) {
			$sel                    = '.sgs-form-field__input:not(.sgs-form--error-tint [aria-invalid="true"])';
			$cases[ $type . ' box' ] = array( 'sgs/form-field-' . $type, $field, 'fieldBackground', 'fieldBackgroundHover', 'background-color', $sel, $sel . ':hover' );
		}
		$cases['text box'] = array( 'sgs/form-field-text', $field, 'fieldBackground', 'fieldBackgroundHover', 'background-color', '.sgs-form-field__input', '.sgs-form-field__input:hover' );
		return $cases;
	}

	/** @dataProvider fills */
	public function test_set_values_print_and_unset_values_print_nothing( string $slug, array $base, string $rest, string $hover, string $property, string $rest_end, string $hover_end ): void {
		$unset = $this->printed( $slug, $base );
		$this->assertStringNotContainsString( '#010101', $unset );
		$this->assertStringNotContainsString( $hover_end, $unset, 'no hover rule while unset' );

		$set = $this->printed( $slug, $base + array( $rest => '#010101', $hover => '#020202' ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $rest_end, '/' ) . '\{' . preg_quote( $property, '/' ) . ':#010101;?\}/', $set );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $hover_end, '/' ) . '[^{}]*\{' . preg_quote( $property, '/' ) . ':#020202;?\}/', $set );
		$this->assertStringContainsString( ':where(:root:not(.sgs-touch-input))', $set, 'the hover rule sits inside the touch guard' );
	}
}
