<?php
/**
 * sgs/buybox part colour settings: the saving badge, thumbnails, guided heading and buttons, price ladder band, notify-me
 * box and field, pick-a-set buttons and per-item line, and the note field.
 *
 * Nothing saved prints no rule for any of them (BuyboxSnapshotTest holds the whole render byte for byte); a saved value
 * prints on a selector that outranks the stylesheet's.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourDBuyboxTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class PartColourDBuyboxTest extends TestCase {

	private const ROOT = '.BB.wp-block-sgs-buybox';

	/** setting => array( selector after the root, declaration it prints for %s ). */
	private const PARTS = array(
		'savingBadgeBackgroundColour' => array( ' .sgs-buybox__saving-badge', 'background-color:%s' ),
		'savingBadgeTextColour'       => array( ' .sgs-buybox__saving-badge', 'color:%s' ),
		'guidedGroupTitleColour'      => array( ' .sgs-buybox-guided__group-title', 'color:%s' ),
		'valueLadderBackgroundColour' => array( ' .buybox__value-ladder', 'background-color:%s' ),
		'valueLadderBorderColour'     => array( ' .buybox__value-ladder', 'border-color:%s' ),
		'notifyBackgroundColour'      => array( ' .sgs-buybox__notify', 'background-color:%s' ),
		'notifyBorderColour'          => array( ' .sgs-buybox__notify', 'border-color:%s' ),
		'notifyInputBackgroundColour' => array( ' .sgs-buybox__notify-email', '--sgs-buybox-notify-input-bg:%s' ),
		'notifyInputBorderColour'     => array( ' .sgs-buybox__notify-email', '--sgs-buybox-notify-input-border:%s' ),
		'notifyInputColour'           => array( ' .sgs-buybox__notify-email', '--sgs-buybox-notify-input-colour:%s' ),
		'pickPerUnitColour'           => array( ' .sgs-buybox-pick__per-unit', 'color:%s' ),
		'pickStepBackgroundColour'    => array( ' .sgs-buybox-pick__step', 'background-color:%s' ),
		'pickStepTextColour'          => array( ' .sgs-buybox-pick__step', 'color:%s' ),
		'pickStepBorderColour'        => array( ' .sgs-buybox-pick__step', 'border-color:%s' ),
		'pickUndoBackgroundColour'    => array( ' .sgs-buybox-pick__undo', 'background-color:%s' ),
		'pickUndoTextColour'          => array( ' .sgs-buybox-pick__undo', 'color:%s' ),
		'pickUndoBorderColour'        => array( ' .sgs-buybox-pick__undo', 'border-color:%s' ),
		'guidedBackBackgroundColour'  => array( ' .sgs-buybox-guided__nav-btn--back', 'background-color:%s' ),
		'guidedBackTextColour'        => array( ' .sgs-buybox-guided__nav-btn--back', 'color:%s' ),
		'guidedBackBorderColour'      => array( ' .sgs-buybox-guided__nav-btn--back', 'border-color:%s' ),
		'guidedNextBackgroundColour'  => array( ' .sgs-buybox-guided__nav-btn--next', 'background-color:%s' ),
		'guidedNextTextColour'        => array( ' .sgs-buybox-guided__nav-btn--next', 'color:%s' ),
		'noteInputBackgroundColour'   => array( ' .sgs-buybox__note-input', 'background-color:%s' ),
		'noteInputBorderColour'       => array( ' .sgs-buybox__note-input', '--sgs-field-edge-colour:%s' ),
		'noteInputColour'             => array( ' .sgs-buybox__note-input', 'color:%s' ),
		'galleryThumbBackgroundColour' => array( ' .product-card__thumb', 'background-color:%s' ),
	);

	private function css( array $attrs ): string {
		$html = BuyboxSnapshotTest::render_fixture( 'standard', $attrs );
		preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $html, $m );
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', implode( "\n", $m[1] ) );
	}

	/** Every declaration block printed for exactly this selector. */
	private function rules( string $css, string $selector ): string {
		preg_match_all( '/(?<=^|[{}\n,])' . preg_quote( $selector, '/' ) . '(?=[{,])[^{}]*\{([^}]*)\}/', $css, $m );
		return implode( ';', $m[1] );
	}

	public function test_nothing_saved_prints_no_part_rule(): void {
		$css = $this->css( array() );
		foreach ( self::PARTS as list( $part, $decl ) ) {
			$this->assertStringNotContainsString( strtok( $decl, ':' ) . ':#', $this->rules( $css, self::ROOT . $part ) );
		}
		$this->assertStringNotContainsString( '--sgs-buybox-notify-input', $css );
		$this->assertStringNotContainsString( 'product-card__thumb[aria-current="true"]{background', $css );
	}

	public function test_each_normal_and_hover_value_prints_at_its_part(): void {
		$attrs = array();
		$i     = 0;
		foreach ( array_keys( self::PARTS ) as $name ) {
			$i++;
			$attrs[ $name ]           = sprintf( '#1100%02x', $i );
			$attrs[ $name . 'Hover' ] = sprintf( '#2200%02x', $i );
		}
		$css = $this->css( $attrs );
		$i   = 0;
		foreach ( self::PARTS as $name => list( $part, $decl ) ) {
			$i++;
			$this->assertStringContainsString( sprintf( $decl, sprintf( '#1100%02x', $i ) ), $this->rules( $css, self::ROOT . $part ), "$name normal" );
			$this->assertMatchesRegularExpression(
				'/' . preg_quote( self::ROOT . $part . ':hover', '/' ) . '[^{}]*\{[^}]*' . preg_quote( sprintf( $decl, sprintf( '#2200%02x', $i ) ), '/' ) . '/',
				$css,
				"$name hover"
			);
		}
	}

	public function test_the_chosen_thumbnail_takes_its_own_fill(): void {
		$css = $this->css( array( 'galleryThumbBackgroundColourCurrent' => '#334455' ) );
		$this->assertStringContainsString( self::ROOT . ' .product-card__thumb[aria-current="true"]{background-color:#334455}', $css );
	}
}
