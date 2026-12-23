<?php
/**
 * The mini-cart panel's controls each take a hover and keyboard-focus colour beside their resting one, and a text rule for
 * some members of a typography group prints those members only.
 *
 * Run with: php vendor/bin/phpunit tests/php/CartPanelHoverPartnersTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/CartPanelScopedCssTrait.php';

final class CartPanelHoverPartnersTest extends TestCase {

	use CartPanelScopedCssTrait;

	/** Attribute => [ part class, CSS property ]. */
	private const PARTNERS = array(
		'emptyCtaColourHover'   => array( 'sgs-cart__panel-empty-cta', 'color' ),
		'emptyCtaBgHover'       => array( 'sgs-cart__panel-empty-cta', 'background-color' ),
		'emptyLinkColourHover'  => array( 'sgs-cart__panel-empty-link', 'color' ),
		'panelCloseColourHover' => array( 'sgs-cart__panel-close', 'color' ),
		'panelCloseBgHover'     => array( 'sgs-cart__panel-close', 'background-color' ),
		'itemRemoveColourHover' => array( 'sgs-cart__item-remove--text', 'color' ),
		'itemActionColourHover' => array( 'sgs-cart__item-add-options', 'color' ),
	);

	public function test_each_hover_setting_paints_its_part_on_hover_and_keyboard_focus(): void {
		foreach ( self::PARTNERS as $key => list( $part, $prop ) ) {
			$css = $this->cart_panel_css( array( $key => '#13579b' ) );
			foreach ( array( 'hover', 'focus-visible' ) as $state ) {
				$this->assertMatchesRegularExpression( '/\.' . $part . ':' . $state . '[^{}]*\{[^}]*(?<![\w-])' . $prop . ':#13579b/', $css, "$key on :$state" );
			}
		}
	}

	public function test_an_unset_hover_setting_prints_nothing(): void {
		$css = $this->cart_panel_css( array() );
		foreach ( self::PARTNERS as list( $part ) ) {
			$this->assertDoesNotMatchRegularExpression( '/\.' . $part . ':hover/', $css );
		}
		$this->assertStringNotContainsString( '.sgs-cart__panel-close{background-color', $css );
	}

	public function test_the_close_button_takes_a_resting_ground(): void {
		$this->assertStringContainsString( '.sgs-cart__panel-close{background-color:#13579b;}', $this->cart_panel_css( array( 'panelCloseBg' => '#13579b' ) ) );
	}

	public function test_a_members_rule_prints_the_named_members_and_no_size(): void {
		$root = dirname( __DIR__, 2 );
		$code = 'define( "ABSPATH", "/" ); require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' $a = array( "aFontSize" => array( "desktop" => 37 ), "aFontSizeUnit" => "px", "aLineHeight" => array( "desktop" => 1.7 ), "aLineHeightUnit" => "px", "aTextTransform" => "uppercase", "aFontWeight" => "700" );'
			. ' echo "[" . sgs_typography_css_rule( $a, "a", ".x", "", false, false, array(), array(), array( "LineHeight", "TextTransform" ) ) . "]";'
			. ' echo "[" . sgs_typography_css_rule( array(), "a", ".x", "", false, false, array(), array(), array( "LineHeight" ) ) . "]";';
		$script = tempnam( sys_get_temp_dir(), 'sgsmem' );
		file_put_contents( $script, '<?php error_reporting( E_ERROR | E_PARSE ); ' . $code );
		$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		$this->assertStringContainsString( 'line-height:1.7px', $out );
		$this->assertStringContainsString( 'text-transform:uppercase', $out );
		$this->assertStringNotContainsString( 'font-size', $out );
		$this->assertStringNotContainsString( 'font-weight', $out );
		$this->assertStringEndsWith( '[]', $out, 'nothing set, nothing printed' );
	}
}
