<?php
/**
 * The cart's borders are painted by the shared assembler (sgs_border_element_decls), and what each one prints for a value saved
 * the old way is what the hand-built rules printed before the move.
 *
 * Recorded on the commit before the move (fix/border-4, every border painted by its own rule), kept as the proof afterwards:
 * - an unset border prints nothing;
 * - a border colour set on a divider or underline (panel head, panel footer, Remove link, Save for later) reaches the element as one
 *   colour on its border: the old rule wrote `border-bottom-color` (or `border-top-color`), the assembler writes `border-color`; the
 *   element's stylesheet draws that one edge only, so the same line is the same colour;
 * - width, style, colour and a corner radius saved as strings and boxes print the same declarations on the stepper, the free-delivery
 *   band, the gift box, the gift fields, the upsell button, the pill and the trigger;
 * - a plain corner radius on the panel parts prints `border-radius`.
 * Then the new reach: a per-device value prints in its media query, a hover colour prints a hover rule, and a width saved before the box
 * shape (one length) is still read by the pill.
 *
 * The panel rules come from the pure builder sgs_cart_panel_css() in a child process, as CartDrawerLookTest does; the pill and the
 * trigger come from the real render.php through the QA harness.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartBorderPartsTest extends TestCase {

	private const P = '.sgs-cart-x.sgs-cart__panel';

	private const GIFT_FIELDS = '.sgs-cart__panel-gift-to,.sgs-cart-x.sgs-cart__panel .sgs-cart__panel-gift-message';

	private const ACTIONS = '.sgs-cart__item-save-for-later,.sgs-cart-x.sgs-cart__panel .sgs-cart__item-add-options';

	/**
	 * A box with the same length on every side.
	 *
	 * @param string $v CSS length.
	 * @return array<string, string>
	 */
	private static function box( string $v ): array {
		return array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $v );
	}

	/**
	 * The panel's scoped CSS for these attributes.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function panel_css( array $attributes ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgscb' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/helpers-cart-panel-extras.php', true ) . ';'
			. ' echo implode( "\n", sgs_cart_panel_css( ' . var_export( $attributes, true ) . ', "sgs-cart-x", true ) );';
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	/**
	 * The scoped CSS a cart prints through render.php for these attributes, with the block's uid class replaced by UID.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function render_css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgscbr' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/cart --attrs-file ' . escapeshellarg( $file )
				. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' --stub-woocommerce 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed' );
		return (string) preg_replace( '/sgs-cart-[0-9a-f]{8}/', 'UID', (string) $decoded['css'] );
	}

	/**
	 * The declarations every rule with exactly this selector prints, outside any media query, as a sorted set.
	 *
	 * @param string $css      The CSS text.
	 * @param string $selector The full selector.
	 * @return string[]
	 */
	private static function decls( string $css, string $selector ): array {
		$flat = preg_replace( '/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/', '', $css );
		$out  = array();
		if ( preg_match_all( '/([^{}]+)\{([^{}]*)\}/', (string) $flat, $m, PREG_SET_ORDER ) ) {
			foreach ( $m as $rule ) {
				if ( trim( $rule[1] ) !== $selector ) {
					continue;
				}
				foreach ( explode( ';', $rule[2] ) as $decl ) {
					if ( '' !== trim( $decl ) ) {
						$out[] = trim( $decl );
					}
				}
			}
		}
		$out = array_values( array_unique( $out ) );
		sort( $out );
		return $out;
	}

	/**
	 * The border colours that reach an element, whichever border-color property carries them.
	 *
	 * @param string[] $decls Declarations.
	 * @return string[] The distinct colour values.
	 */
	private static function border_colours( array $decls ): array {
		$out = array();
		foreach ( $decls as $decl ) {
			if ( preg_match( '/^border(?:-(?:top|right|bottom|left))?-color:(.+)$/', $decl, $m ) ) {
				$out[] = $m[1];
			}
		}
		return array_values( array_unique( $out ) );
	}

	public function test_an_unset_cart_prints_no_border_on_any_panel_part(): void {
		$css = $this->panel_css( array( 'itemQtyStyle' => 'stepper' ) );
		foreach ( array( '.sgs-cart__panel-header', '.sgs-cart__panel-footer', '.sgs-cart__item-remove--text', self::ACTIONS, '.sgs-cart__item-stepper', '.sgs-cart__free-delivery', '.sgs-cart__panel-gift', self::GIFT_FIELDS, '.sgs-cart__panel-upsell-add', '.sgs-cart__item-thumb', '.sgs-cart__panel-empty-cta' ) as $part ) {
			$own = array_filter( self::decls( $css, self::P . ' ' . $part ), static fn( $d ) => 0 === strpos( $d, 'border' ) );
			$this->assertSame( array(), array_values( $own ), $part . ' prints no border when nothing is set' );
		}
	}

	/**
	 * @return array<string, array{string, string, string}>
	 */
	public static function divider_colours(): array {
		return array(
			'panel head divider'   => array( 'panelHeadBorderColour', '.sgs-cart__panel-header', '#101010' ),
			'panel footer divider' => array( 'panelFooterBorderColour', '.sgs-cart__panel-footer', '#111111' ),
			'remove link line'     => array( 'itemRemoveBorderColour', '.sgs-cart__item-remove--text', '#121212' ),
			'save for later line'  => array( 'itemActionBorderColour', self::ACTIONS, '#131313' ),
		);
	}

	/**
	 * @dataProvider divider_colours
	 */
	public function test_a_divider_colour_reaches_its_element_as_the_one_border_colour( string $attr, string $part, string $colour ): void {
		$decls = self::decls( $this->panel_css( array( $attr => $colour ) ), self::P . ' ' . $part );
		$this->assertSame( array( $colour ), self::border_colours( $decls ), $part );
		$this->assertSame( array(), array_values( array_filter( $decls, static fn( $d ) => 0 !== strpos( $d, 'border' ) || ! preg_match( '/-color:|^border-color:/', $d ) ) ), $part . ' prints nothing but the colour' );
	}

	/**
	 * @dataProvider divider_colours
	 */
	public function test_a_divider_hover_colour_prints_a_hover_rule( string $attr, string $part, string $colour ): void {
		$css = $this->panel_css(
			array(
				$attr             => $colour,
				$attr . 'Hover'   => '#abcdef',
			)
		);
		$first = explode( ',', self::P . ' ' . $part )[0];
		$this->assertMatchesRegularExpression( '/' . preg_quote( $first, '/' ) . ':hover[^{]*\{[^}]*border[a-z-]*-color:#abcdef/', $css, $part . ' takes its hover colour' );
	}

	/**
	 * @return array<string, array{array<string, mixed>, string, string[]}>
	 */
	public static function bordered_parts(): array {
		$two = self::box( '2px' );
		return array(
			'stepper'       => array(
				array(
					'itemQtyStyle'       => 'stepper',
					'itemQtyBorderWidth' => $two,
					'itemQtyBorderStyle' => 'dashed',
					'itemQtyBorderColour' => '#141414',
					'itemQtyRadius'      => '10px',
				),
				'.sgs-cart__item-stepper',
				array( 'border-color:#141414', 'border-radius:10px', 'border-style:dashed', 'border-width:2px 2px 2px 2px' ),
			),
			'free delivery band' => array(
				array(
					'freeDeliveryBandBorderWidth'  => array( 'bottom' => '3px' ),
					'freeDeliveryBandBorderColour' => '#151515',
				),
				'.sgs-cart__free-delivery',
				array( 'border-color:#151515', 'border-style:solid', 'border-width:0 0 3px 0' ),
			),
			'gift box'      => array(
				array(
					'giftBoxBorderWidth'  => self::box( '1px' ),
					'giftBoxBorderStyle'  => 'dotted',
					'giftBoxBorderColour' => '#161616',
					'giftBoxRadius'       => '13px',
				),
				'.sgs-cart__panel-gift',
				array( 'border-color:#161616', 'border-radius:13px', 'border-style:dotted', 'border-width:1px 1px 1px 1px' ),
			),
			'gift fields'   => array(
				array(
					'giftFieldBorderWidth'  => $two,
					'giftFieldBorderColour' => '#171717',
					'giftFieldRadius'       => '14px',
				),
				self::GIFT_FIELDS,
				array( 'border-color:#171717', 'border-radius:14px', 'border-style:solid', 'border-width:2px 2px 2px 2px' ),
			),
			'upsell button' => array(
				array(
					'upsellButtonBorderWidth'  => self::box( '1px' ),
					'upsellButtonBorderColour' => '#181818',
					'upsellButtonRadius'       => '15px',
				),
				'.sgs-cart__panel-upsell-add',
				array( 'border-color:#181818', 'border-radius:15px', 'border-style:solid', 'border-width:1px 1px 1px 1px' ),
			),
			'item image'    => array( array( 'itemThumbRadius' => '6px' ), '.sgs-cart__item-thumb', array( 'border-radius:6px' ) ),
			'empty button'  => array( array( 'emptyCtaRadius' => '7px' ), '.sgs-cart__panel-empty-cta', array( 'border-radius:7px' ) ),
			'checkout'      => array( array( 'checkoutRadius' => '8px' ), '.sgs-cart__panel-checkout,.sgs-cart-x.sgs-cart__panel .sgs-cart__panel-view', array( 'border-radius:8px' ) ),
			'delivery track' => array( array( 'freeDeliveryTrackRadius' => '9px' ), '.sgs-cart__free-delivery-track', array( 'border-radius:9px' ) ),
			'upsell row'    => array( array( 'upsellRadius' => '11px' ), '.sgs-cart__panel-upsell', array( 'border-radius:11px' ) ),
			'upsell image'  => array( array( 'upsellImageRadius' => '12px' ), '.sgs-cart__panel-upsell-image', array( 'border-radius:12px' ) ),
		);
	}

	/**
	 * @dataProvider bordered_parts
	 * @param array<string, mixed> $attrs    Saved values, the old way.
	 * @param string               $part     The element's selector under the panel.
	 * @param string[]             $expected The declarations the old rules printed (a sorted set).
	 */
	public function test_a_value_saved_the_old_way_prints_what_it_printed_before( array $attrs, string $part, array $expected ): void {
		$this->assertSame( $expected, self::decls( $this->panel_css( $attrs ), self::P . ' ' . $part ), $part );
	}

	public function test_the_pill_and_the_trigger_print_what_they_printed_before(): void {
		$css = $this->render_css(
			array(
				'triggerStyle'        => 'pill',
				'displayMode'         => 'link',
				'pillBorderWidth'     => self::box( '2px' ),
				'pillBorderStyle'     => 'dashed',
				'pillBorderColour'    => '#202020',
				'triggerBorderRadius' => '12px',
			)
		);
		$this->assertSame(
			array( 'border-color:#202020', 'border-radius:12px', 'border-style:dashed', 'border-width:2px 2px 2px 2px' ),
			self::decls( $css, '.UID.wp-block-sgs-cart .sgs-cart__trigger' )
		);
	}

	public function test_an_unset_pill_and_trigger_print_no_border(): void {
		$css = $this->render_css(
			array(
				'triggerStyle' => 'pill',
				'displayMode'  => 'link',
			)
		);
		$own = array_filter( self::decls( $css, '.UID.wp-block-sgs-cart .sgs-cart__trigger' ), static fn( $d ) => 0 === strpos( $d, 'border' ) );
		$this->assertSame( array(), array_values( $own ) );
	}

	public function test_the_pill_takes_a_hover_colour(): void {
		$css = $this->render_css(
			array(
				'triggerStyle'         => 'pill',
				'displayMode'          => 'link',
				'pillBorderWidth'      => self::box( '2px' ),
				'pillBorderColour'     => '#202020',
				'pillBorderColourHover' => '#abcdef',
			)
		);
		$this->assertMatchesRegularExpression( '/\.UID\.wp-block-sgs-cart \.sgs-cart__trigger:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
	}

	public function test_a_corner_radius_set_per_device_prints_each_device_in_its_media_query(): void {
		$css = $this->panel_css(
			array(
				'itemQtyStyle' => 'stepper',
				'itemQtyRadius' => array(
					'desktop' => array( 'topLeft' => '12px', 'topRight' => '12px', 'bottomRight' => '4px', 'bottomLeft' => '4px' ),
					'tablet'  => array( 'topLeft' => '6px' ),
				),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-cart__item-stepper\{[^}]*border-top-left-radius:12px;[^}]*border-bottom-right-radius:4px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*\.sgs-cart__item-stepper\{[^}]*border-top-left-radius:6px/', $css );
	}

	public function test_a_border_width_set_per_device_prints_in_its_media_query(): void {
		$css = $this->panel_css(
			array(
				'giftBoxBorderWidth'  => array(
					'desktop' => self::box( '1px' ),
					'tablet'  => self::box( '3px' ),
				),
				'giftBoxBorderColour' => '#161616',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-cart__panel-gift\{[^}]*border-width:1px 1px 1px 1px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*\.sgs-cart__panel-gift\{[^}]*border-width:3px 3px 3px 3px/', $css );
	}

	public function test_a_stepper_hover_colour_prints_a_hover_rule(): void {
		$css = $this->panel_css(
			array(
				'itemQtyStyle'              => 'stepper',
				'itemQtyBorderWidth'        => self::box( '2px' ),
				'itemQtyBorderColour'       => '#141414',
				'itemQtyBorderColourHover'  => '#abcdef',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-cart__item-stepper:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
	}
}
