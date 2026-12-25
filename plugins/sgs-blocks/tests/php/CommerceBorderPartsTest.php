<?php
/**
 * The borders of the free-delivery bar, gift order, product search, option picker and buybox are painted by the shared assembler
 * (sgs_border_element_decls), and what each one prints for a value saved the old way is what the hand-built rules printed before.
 *
 * The "printed before" cases were recorded on the commit before the move (fix/border-4 plus the part A shapes), run green on the
 * unchanged render, and stay as the proof afterwards: an unset border prints nothing; a width, style, colour and radius saved the
 * old way (strings, boxes) reach the element as the same declarations. Then the new reach: a per-device value prints in its
 * media query, a hover colour prints a hover rule, and a width saved as one length is still read.
 *
 * Every case renders the real render.php through the QA harness (scripts/qa/lib/render-css-harness.php), as CartBorderPartsTest does.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CommerceBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceBorderPartsTest extends TestCase {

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
	 * The scoped CSS a block prints through its render.php, with the block's uid class replaced by UID.
	 *
	 * @param string               $slug  Block name.
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $extra   Extra harness arguments.
	 * @param string               $prepend A PHP file to prepend (stubs the render needs).
	 */
	private function render_css( string $slug, array $attrs, string $extra = '--stub-woocommerce', string $prepend = '' ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgscbp' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ( '' !== $prepend ? ' -d auto_prepend_file=' . escapeshellarg( $prepend ) : '' ) . ' ' . escapeshellarg( $harness ) . ' --slug ' . escapeshellarg( $slug ) . ' --attrs-file ' . escapeshellarg( $file )
				. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' ' . $extra . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed: ' . ( $decoded['error'] ?? '' ) );
		return (string) preg_replace( '/sgs-[a-z-]+-[0-9a-f]{8}/', 'UID', (string) $decoded['css'] );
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
	 * Only the border declarations of a set.
	 *
	 * @param string[] $decls Declarations.
	 * @return string[]
	 */
	private static function borders( array $decls ): array {
		return array_values( array_filter( $decls, static fn( $d ) => 0 === strpos( $d, 'border' ) ) );
	}

	// ── free-delivery-bar ────────────────────────────────────────────────────────────────────────────────────────

	private const FDB       = 'sgs/free-delivery-bar';
	private const FDB_ROOT  = '.UID.wp-block-sgs-free-delivery-bar';
	private const FDB_TRACK = '.UID.wp-block-sgs-free-delivery-bar .sgs-free-delivery-bar__track';

	/**
	 * Attributes that make the bar print: a threshold.
	 *
	 * @param array<string, mixed> $more Border attributes.
	 * @return array<string, mixed>
	 */
	private static function fdb( array $more = array() ): array {
		return array( 'freeDeliveryThresholdOverride' => '50' ) + $more;
	}

	public function test_an_unset_free_delivery_bar_prints_no_border(): void {
		$css = $this->render_css( self::FDB, self::fdb() );
		$this->assertSame( array(), self::borders( self::decls( $css, self::FDB_ROOT ) ) );
		$this->assertSame( array(), self::borders( self::decls( $css, self::FDB_TRACK ) ) );
	}

	public function test_the_free_delivery_card_prints_what_it_printed_before(): void {
		$css = $this->render_css(
			self::FDB,
			self::fdb(
				array(
					'borderWidth'  => self::box( '2px' ),
					'borderStyle'  => 'dashed',
					'borderColour' => '#101010',
					'borderRadius' => '8px',
				)
			)
		);
		$this->assertSame(
			array( 'border-color:#101010', 'border-radius:8px', 'border-style:dashed', 'border-width:2px 2px 2px 2px' ),
			self::borders( self::decls( $css, self::FDB_ROOT ) )
		);
	}

	public function test_the_free_delivery_track_prints_what_it_printed_before(): void {
		$css = $this->render_css(
			self::FDB,
			self::fdb(
				array(
					'freeDeliveryTrackBorderWidth'  => self::box( '1px' ),
					'freeDeliveryTrackBorderStyle'  => 'dotted',
					'freeDeliveryTrackBorderColour' => '#111111',
					'freeDeliveryTrackRadius'       => '9px',
				)
			)
		);
		$this->assertSame(
			array( 'border-color:#111111', 'border-radius:9px', 'border-style:dotted', 'border-width:1px 1px 1px 1px' ),
			self::borders( self::decls( $css, self::FDB_TRACK ) )
		);
	}

	public function test_a_track_radius_alone_prints_the_radius(): void {
		$css = $this->render_css( self::FDB, self::fdb( array( 'freeDeliveryTrackRadius' => '999px' ) ) );
		$this->assertSame( array( 'border-radius:999px' ), self::borders( self::decls( $css, self::FDB_TRACK ) ) );
	}

	public function test_the_free_delivery_card_and_track_take_a_hover_colour(): void {
		$css = $this->render_css(
			self::FDB,
			self::fdb(
				array(
					'borderWidth'                         => self::box( '2px' ),
					'borderColour'                        => '#101010',
					'borderColourHover'                   => '#abcdef',
					'freeDeliveryTrackBorderWidth'        => self::box( '1px' ),
					'freeDeliveryTrackBorderColour'       => '#111111',
					'freeDeliveryTrackBorderColourHover'  => '#fedcba',
				)
			)
		);
		$this->assertMatchesRegularExpression( '/\.UID\.wp-block-sgs-free-delivery-bar:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
		$this->assertMatchesRegularExpression( '/__track:hover[^{]*\{[^}]*border-color:#fedcba/', $css );
	}

	public function test_a_track_radius_set_per_device_prints_each_device_in_its_media_query(): void {
		$css = $this->render_css(
			self::FDB,
			self::fdb(
				array(
					'freeDeliveryTrackRadius' => array(
						'desktop' => array( 'topLeft' => '12px', 'topRight' => '12px', 'bottomRight' => '4px', 'bottomLeft' => '4px' ),
						'tablet'  => array( 'topLeft' => '6px' ),
					),
				)
			)
		);
		$this->assertMatchesRegularExpression( '/__track\{[^}]*border-top-left-radius:12px;[^}]*border-bottom-right-radius:4px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*__track\{[^}]*border-top-left-radius:6px/', $css );
	}

	public function test_a_track_border_width_set_per_device_prints_in_its_media_query(): void {
		$css = $this->render_css(
			self::FDB,
			self::fdb(
				array(
					'freeDeliveryTrackBorderWidth'  => array(
						'desktop' => self::box( '1px' ),
						'tablet'  => self::box( '3px' ),
					),
					'freeDeliveryTrackBorderColour' => '#111111',
				)
			)
		);
		$this->assertMatchesRegularExpression( '/__track\{[^}]*border-width:1px 1px 1px 1px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*__track\{[^}]*border-width:3px 3px 3px 3px/', $css );
	}

	// ── gift-order ───────────────────────────────────────────────────────────────────────────────────────────────

	private const GIFT = '.sgs-gift-order';

	/**
	 * The gift component's scoped CSS (the render on a single-product page prints it).
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	private function gift_css( array $attrs ): string {
		// Every rule starts at the box's own class (`UID` here); taken out so each case reads as the rule it prints.
		return str_replace( '.UID.sgs-gift-order', '.sgs-gift-order', $this->render_css( 'sgs/gift-order', $attrs, '', __DIR__ . '/stubs/gift-order-render-prepend.php' ) );
	}

	public function test_an_unset_gift_order_prints_no_border(): void {
		$this->assertSame( '', $this->gift_css( array() ) );
	}

	public function test_the_gift_panel_tile_and_fields_print_what_they_printed_before(): void {
		$css = $this->gift_css(
			array(
				'giftPanelBorderWidth'         => self::box( '2px' ),
				'giftPanelBorderColour'        => '#101010',
				'giftPanelBorderRadius'        => '8px',
				'giftTileBorderWidth'          => self::box( '1px' ),
				'giftTileBorderStyle'          => 'dashed',
				'giftTileBorderColour'         => '#111111',
				'giftTileSelectedBorderColour' => '#121212',
				'fieldBorderWidth'             => self::box( '1px' ),
				'fieldBorderStyle'             => 'dotted',
				'fieldBorderColour'            => '#131313',
				'fieldBorderRadius'            => '5px',
			)
		);
		$this->assertSame( array( 'border-color:#101010', 'border-radius:8px', 'border-style:solid', 'border-width:2px 2px 2px 2px' ), self::borders( self::decls( $css, self::GIFT ) ) );
		$this->assertSame( array( 'border-color:#111111', 'border-style:dashed', 'border-width:1px 1px 1px 1px' ), self::borders( self::decls( $css, self::GIFT . ' .sgs-gift-order__tile' ) ) );
		$this->assertSame( array( 'border-color:#121212' ), self::borders( self::decls( $css, self::GIFT . ' .sgs-gift-order__tile.sgs-gift-order__tile--selected' ) ) );
		$field = self::GIFT . ' .sgs-gift-order__input,' . self::GIFT . ' .sgs-gift-order__textarea';
		$this->assertSame( array( 'border-color:#131313', 'border-radius:5px', 'border-style:dotted', 'border-width:1px 1px 1px 1px' ), self::borders( self::decls( $css, $field ) ) );
	}

	public function test_the_gift_panel_tile_and_fields_take_a_hover_colour(): void {
		$css = $this->gift_css(
			array(
				'giftPanelBorderWidth'        => self::box( '2px' ),
				'giftPanelBorderColour'       => '#101010',
				'giftPanelBorderColourHover'  => '#abcdef',
				'giftTileBorderWidth'         => self::box( '1px' ),
				'giftTileBorderColour'        => '#111111',
				'giftTileBorderColourHover'   => '#fedcba',
				'fieldBorderWidth'            => self::box( '1px' ),
				'fieldBorderColour'           => '#131313',
				'fieldBorderColourHover'      => '#123456',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-gift-order:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
		$this->assertMatchesRegularExpression( '/__tile:hover[^{]*\{[^}]*border-color:#fedcba/', $css );
		$this->assertMatchesRegularExpression( '/__input:hover[^{]*\{[^}]*border-color:#123456/', $css );
	}

	public function test_a_gift_tile_radius_set_per_device_prints_each_device_in_its_media_query(): void {
		$css = $this->gift_css(
			array(
				'giftTileBorderRadius' => array(
					'desktop' => array( 'topLeft' => '12px', 'topRight' => '12px', 'bottomRight' => '4px', 'bottomLeft' => '4px' ),
					'tablet'  => array( 'topLeft' => '6px' ),
				),
			)
		);
		$this->assertMatchesRegularExpression( '/__tile\{[^}]*border-top-left-radius:12px;[^}]*border-bottom-right-radius:4px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*__tile\{[^}]*border-top-left-radius:6px/', $css );
	}

	// ── product-search ───────────────────────────────────────────────────────────────────────────────────────────

	private const PS_INPUT   = '.UID .sgs-product-search__input';
	private const PS_RESULTS = '.UID .sgs-product-search__results';

	public function test_an_unset_product_search_prints_no_input_border(): void {
		$css = $this->render_css( 'sgs/product-search', array() );
		$this->assertSame( array(), self::borders( self::decls( $css, self::PS_INPUT . ', ' . self::PS_RESULTS ) ) );
		$this->assertSame( array(), self::borders( self::decls( $css, self::PS_INPUT ) ) );
	}

	public function test_the_input_border_colour_prints_what_it_printed_before(): void {
		$css = $this->render_css( 'sgs/product-search', array( 'inputBorderColour' => '#101010' ) );
		$both = array_merge( self::decls( $css, self::PS_INPUT . ', ' . self::PS_RESULTS ), self::decls( $css, self::PS_INPUT ) );
		$this->assertContains( 'border-color:#101010', $both );
		$this->assertSame( array( 'border-color:#101010' ), array_values( array_unique( array_filter( $both, static fn( $d ) => 0 === strpos( $d, 'border' ) ) ) ) );
		// The listbox shares the input's border colour.
		$this->assertMatchesRegularExpression( '/__results[^{]*\{[^}]*border-color:#101010/', $css );
	}

	public function test_the_input_border_hover_colour_prints_a_hover_rule_on_input_and_listbox(): void {
		$css = $this->render_css( 'sgs/product-search', array( 'inputBorderColour' => '#101010', 'inputBorderColourHover' => '#abcdef' ) );
		$this->assertMatchesRegularExpression( '/__input:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
		$this->assertMatchesRegularExpression( '/__results:hover[^{]*\{[^}]*border-color:#abcdef/', $css );
		$this->assertMatchesRegularExpression( '/__input:focus-visible[^{]*\{[^}]*border-color:#abcdef/', $css );
	}

	public function test_the_input_border_gradient_ring_paints_on_the_input_and_the_listbox(): void {
		$css = $this->render_css( 'sgs/product-search', array( 'inputBorderColourGradient' => 'linear-gradient(90deg,#f00,#00f)' ) );
		$this->assertMatchesRegularExpression( '/__input::before\{[^}]*background:linear-gradient\(90deg,#f00,#00f\)/', $css );
		$this->assertMatchesRegularExpression( '/__results::before\{[^}]*background:linear-gradient\(90deg,#f00,#00f\)/', $css );
	}

	// ── option-picker ────────────────────────────────────────────────────────────────────────────────────────────

	private const OP_ROOT = '.UID.wp-block-sgs-option-picker';

	/**
	 * Attributes that make the picker print.
	 *
	 * @param array<string, mixed> $more Border attributes.
	 * @return array<string, mixed>
	 */
	private static function op( array $more = array() ): array {
		return array(
			'optionItems' => array(
				array( 'key' => 's', 'label' => 'Small' ),
				array( 'key' => 'l', 'label' => 'Large' ),
			),
			'typeKey'     => 'size',
		) + $more;
	}

	/**
	 * A set of declarations with each `var(--name)` replaced by the value the same CSS declares for it, so a colour that travelled
	 * through a custom property and one painted directly compare as the colour the visitor sees.
	 *
	 * @param string[] $decls Declarations.
	 * @param string   $css   The CSS the declarations came from.
	 * @return string[]
	 */
	private static function resolved( array $decls, string $css ): array {
		return array_map(
			static function ( $d ) use ( $css ) {
				return (string) preg_replace_callback(
					'/var\((--[a-z-]+)\)/',
					static fn( $m ) => preg_match( '/' . preg_quote( $m[1], '/' ) . ':([^;}]+)/', $css, $v ) ? $v[1] : $m[0],
					$d
				);
			},
			$decls
		);
	}

	public function test_an_unset_option_picker_prints_no_root_border(): void {
		$css = $this->render_css( 'sgs/option-picker', self::op() );
		$this->assertSame( array(), self::borders( self::decls( $css, self::OP_ROOT ) ) );
	}

	public function test_the_option_picker_root_border_prints_what_it_printed_before(): void {
		$css = $this->render_css(
			'sgs/option-picker',
			self::op(
				array(
					'borderWidth'  => self::box( '2px' ),
					'borderStyle'  => 'dashed',
					'borderColour' => '#101010',
					'borderRadius' => '8px',
				)
			)
		);
		$this->assertSame(
			array( 'border-color:#101010', 'border-radius:8px', 'border-style:dashed', 'border-width:2px 2px 2px 2px' ),
			self::resolved( self::borders( self::decls( $css, self::OP_ROOT ) ), $css )
		);
	}

	public function test_the_option_picker_pill_border_travels_as_the_custom_properties_it_always_did(): void {
		$css = $this->render_css(
			'sgs/option-picker',
			self::op(
				array(
					'pillBorderColour'         => '#111111',
					'pillBorderWidth'          => '3px',
					'pillBorderRadius'         => '9px',
					'pillSelectedBorderColour' => '#121212',
					'pillSelectedBorderRadius' => '10px',
				)
			)
		);
		$vars = self::decls( $css, self::OP_ROOT );
		foreach ( array( '--sgs-op-border:#111111', '--sgs-op-border-width:3px', '--sgs-op-pill-radius:9px', '--sgs-op-sel-border:#121212', '--sgs-op-sel-pill-radius:10px' ) as $var ) {
			$this->assertContains( $var, $vars, $var );
		}
	}

	public function test_the_option_picker_root_takes_a_hover_colour_and_a_per_device_radius(): void {
		$css = $this->render_css(
			'sgs/option-picker',
			self::op(
				array(
					'borderWidth'       => self::box( '2px' ),
					'borderColour'      => '#101010',
					'borderColourHover' => '#abcdef',
					'borderRadius'      => array(
						'desktop' => array( 'topLeft' => '8px' ),
						'tablet'  => array( 'topLeft' => '4px' ),
					),
				)
			)
		);
		$this->assertMatchesRegularExpression( '/wp-block-sgs-option-picker:hover\{border-color:#abcdef\}/', $css );
		$this->assertMatchesRegularExpression( '/wp-block-sgs-option-picker\{[^}]*border-top-left-radius:8px/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*wp-block-sgs-option-picker\{border-top-left-radius:4px/', $css );
	}

	public function test_the_option_picker_pill_takes_a_hover_colour_a_box_width_and_per_device_values(): void {
		$css  = $this->render_css(
			'sgs/option-picker',
			self::op(
				array(
					'pillBorderColour'         => '#111111',
					'pillBorderColourHover'    => '#222222',
					'pillBorderWidth'          => array(
						'desktop' => array( 'top' => '3px', 'right' => '1px', 'bottom' => '3px', 'left' => '1px' ),
						'tablet'  => self::box( '2px' ),
					),
					'pillBorderRadius'         => array(
						'desktop' => array( 'topLeft' => '9px' ),
						'mobile'  => array( 'bottomRight' => '2px' ),
					),
					'pillSelectedBorderRadius' => array(
						'desktop' => '10px',
						'tablet'  => array( 'topLeft' => '1px' ),
					),
				)
			)
		);
		$base = self::decls( $css, self::OP_ROOT );
		$mid  = 'var(--wp--custom--border-radius--medium, 6px)';
		$this->assertContains( '--sgs-op-border-hover:#222222', $base );
		$this->assertContains( '--sgs-op-border-width:3px 1px 3px 1px', $base );
		$this->assertContains( "--sgs-op-pill-radius:9px $mid $mid $mid", $base );
		$this->assertContains( '--sgs-op-sel-pill-radius:10px', $base );
		$this->assertMatchesRegularExpression( '/@media\(max-width:1023[^{]*\{[^}]*\{[^}]*--sgs-op-border-width:2px;[^}]*--sgs-op-sel-pill-radius:1px 10px 10px 10px/', $css );
		$this->assertStringContainsString( "--sgs-op-pill-radius:9px $mid 2px $mid", $css );
	}

	public function test_the_option_picker_pill_border_colours_take_one_value_per_device_and_per_side(): void {
		$css  = $this->render_css(
			'sgs/option-picker',
			self::op(
				array(
					'pillBorderColour'      => array(
						'desktop' => '#111111',
						'mobile'  => array( 'bottom' => '#333333' ),
					),
					'pillBorderColourHover' => array( 'top' => '#222222', 'left' => '#444444' ),
				)
			)
		);
		$base = self::decls( $css, self::OP_ROOT );
		$this->assertContains( '--sgs-op-border:#111111', $base );
		$this->assertContains( '--sgs-op-border-hover:#222222 currentColor currentColor #444444', $base );
		$this->assertMatchesRegularExpression( '/@media\(max-width:767[^{]*\{[^}]*\{--sgs-op-border:#111111 #111111 #333333 #111111;\}/', $css );
		$this->assertSame( 2, substr_count( $css, '--sgs-op-border:' ), 'a device that sets no colour prints none' );
	}
}
