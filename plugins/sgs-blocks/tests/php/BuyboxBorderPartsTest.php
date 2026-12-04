<?php
/**
 * The borders sgs/buybox paints on its own parts (the box itself, the photo sticker, the option and priced pills, the picker
 * box, the option and tile border the box forwards to every picker, the RRP saving pill and the sticky bar) go through the
 * shared assembler, and each prints what the hand-built rules printed before.
 *
 * The "before" cases were recorded on the commit before the move and run green on the unchanged render; they stay as the
 * proof afterwards. Then the new reach: a hover colour prints a hover rule, a width saved as a box or per device prints, and a
 * radius saved per corner or per device prints in its media query.
 *
 * Every case renders the real render.php through the QA harness (BuyboxSnapshotTest::render_fixture).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter BuyboxBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxBorderPartsTest extends TestCase {

	private const ROOT = '.BB.wp-block-sgs-buybox';

	private static function box( string $v ): array {
		return array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $v );
	}

	/**
	 * The scoped CSS of one buy box, with the box's scope class replaced by BB and each option picker's by OP.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	private static function css( array $attrs = array() ): string {
		$term   = static fn( string $slug, string $label ): array => array(
			'id' => 0, 'slug' => $slug, 'label' => $label, 'colour' => '', 'image' => 0, 'badge' => '', 'description' => '',
		);
		$groups = array(
			array(
				'key' => 'pa_size', 'label' => 'Size', 'role' => 'priced', 'flags' => array(),
				'terms' => array( $term( 'small', 'Pack of 8' ), $term( 'large', 'Pack of 20' ) ),
			),
		);
		putenv( 'SGS_QA_GROUPS=' . json_encode( $groups ) );
		try {
			$html = BuyboxSnapshotTest::render_fixture(
				'standard',
				array_merge( array( 'buyboxLayout' => 'configurator', 'pickerStyle' => 'tile' ), $attrs ),
				null,
				array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ),
				true
			);
		} finally {
			putenv( 'SGS_QA_GROUPS' );
		}
		preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $html, $m );
		$css = implode( "\n", $m[1] );
		$css = (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', $css );
		return (string) preg_replace( '/sgs-op-[0-9a-f]{8}/', 'OP', $css );
	}

	/**
	 * The declarations of every rule with exactly this selector outside any media query, four equal sides read as one.
	 *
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
					$decl = trim( $decl );
					if ( '' !== $decl ) {
						$out[] = (string) preg_replace( '/^(border-width:)(\S+)( \2){3}$/', '$1$2', $decl );
					}
				}
			}
		}
		$out = array_values( array_unique( $out ) );
		sort( $out );
		return $out;
	}

	/**
	 * The declarations of the rules with this selector inside the media query of this width.
	 *
	 * @return string[]
	 */
	private static function media_decls( string $css, string $selector, string $max ): array {
		$out = array();
		if ( preg_match_all( '/@media\(max-width:' . preg_quote( $max, '/' ) . '[^{]*\{((?:[^{}]*\{[^{}]*\})*)\}/', $css, $media ) ) {
			foreach ( $media[1] as $inside ) {
				$out = array_merge( $out, self::decls( $inside, $selector ) );
			}
		}
		sort( $out );
		return array_values( array_unique( $out ) );
	}

	private static function borders( array $decls ): array {
		return array_values( array_filter( $decls, static fn( $d ) => str_starts_with( $d, 'border' ) ) );
	}

	// ── What was printed before the move ─────────────────────────────────────────────────────────────────────────────

	public function test_an_unset_buybox_prints_none_of_these_borders(): void {
		$css = self::css();
		foreach ( array( '', ' .sgs-buybox__gallery-sticker', ' .buybox__rrp-pill', ' .sgs-buybox__pick-option', ' .sgs-buybox__pick-box' ) as $part ) {
			$this->assertSame( array(), self::borders( self::decls( $css, self::ROOT . $part ) ), "part '$part'" );
		}
	}

	public function test_the_buybox_root_prints_what_it_printed_before(): void {
		$css = self::css(
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderColour' => '#101010',
				'borderRadius' => array( 'desktop' => array( 'topLeft' => '8px' ) ),
			)
		);
		$this->assertSame(
			array( 'border-color:#101010', 'border-style:solid', 'border-top-left-radius:8px', 'border-width:2px' ),
			self::borders( self::decls( $css, self::ROOT ) )
		);
	}

	public function test_the_photo_sticker_prints_what_it_printed_before(): void {
		$css = self::css(
			array(
				'galleryStickerText'        => 'New',
				'galleryStickerBorderWidth' => self::box( '1px' ),
				'galleryStickerBorderColour' => '#bb00bb',
				'galleryStickerRadius'      => '11px',
			)
		);
		$this->assertSame(
			array( 'border-color:#bb00bb', 'border-radius:11px', 'border-style:solid', 'border-width:1px' ),
			self::borders( self::decls( $css, self::ROOT . ' .sgs-buybox__gallery-sticker' ) )
		);
	}

	public function test_the_option_the_priced_pill_and_the_rrp_pill_radius_print_what_they_printed_before(): void {
		$css = self::css( array( 'pickOptionRadius' => '5px', 'pickPricedRadius' => '6px', 'rrpPillRadius' => '7px' ) );
		$this->assertSame( array( 'border-radius:5px' ), self::decls( $css, self::ROOT . ' .sgs-buybox__pick-option' ) );
		$this->assertSame( array( 'border-radius:7px' ), self::decls( $css, self::ROOT . ' .buybox__rrp-pill' ) );
		$pill = self::ROOT . ' .sgs-buybox__pick-box .sgs-option-picker:not(.sgs-option-picker--tile)';
		$this->assertSame( array( '--sgs-op-pill-radius:6px' ), self::decls( $css, $pill ) );
		$this->assertSame( array( 'border-radius:6px' ), self::decls( $css, $pill . ' .sgs-option-picker__pill' ) );
	}

	public function test_the_picker_box_prints_what_it_printed_before(): void {
		$css = self::css( array( 'pickerBoxBorderColour' => '#aa0000', 'pickerBoxBorderWidth' => '3px', 'pickerBoxRadius' => '9px' ) );
		$this->assertSame(
			array( 'border-color:#aa0000', 'border-radius:9px', 'border-style:solid', 'border-width:3px' ),
			self::borders( self::decls( $css, self::ROOT . ' .sgs-buybox__pick-box' ) )
		);
	}

	public function test_the_option_and_tile_border_reach_every_picker_as_they_did_before(): void {
		$css = self::css( array( 'pickerPillBorderColour' => '#00aa00', 'pickerPillBorderWidth' => '4px' ) );
		$this->assertContains( '--sgs-pick-border:#00aa00', self::decls( $css, self::ROOT ) );
		$vars = self::decls( $css, '.OP.wp-block-sgs-option-picker' );
		$this->assertContains( '--sgs-op-border:#00aa00', $vars );
		$this->assertContains( '--sgs-op-border-width:4px', $vars );
	}

	// ── What the move adds: Hover, boxes and per-device values ───────────────────────────────────────────────────────

	/** Does the CSS hold a hover rule on this selector that sets this colour? */
	private function assertHoverColour( string $css, string $selector, string $colour ): void {
		$this->assertMatchesRegularExpression( '/' . preg_quote( $selector, '/' ) . ':hover\{border-color:' . preg_quote( $colour, '/' ) . '\}/', $css, "hover $colour on $selector" );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $selector, '/' ) . ':focus-visible[^{]*\{border-color:' . preg_quote( $colour, '/' ) . '\}/', $css, "focus $colour on $selector" );
	}

	public function test_the_root_the_picker_box_the_sticker_and_the_bar_take_a_hover_colour(): void {
		$css = self::css(
			array(
				'borderWidth'                    => self::box( '2px' ),
				'borderColour'                   => '#101010',
				'borderColourHover'              => '#abcdef',
				'pickerBoxBorderColour'          => '#aa0000',
				'pickerBoxBorderColourHover'     => '#bb1111',
				'galleryStickerText'             => 'New',
				'galleryStickerBorderWidth'      => self::box( '1px' ),
				'galleryStickerBorderColour'     => '#bb00bb',
				'galleryStickerBorderColourHover' => '#cc00cc',
				'stickyBar'                      => array( 'mobile' => 'after-button' ),
				'stickyBarBorderColour'          => '#445566',
				'stickyBarBorderColourHover'     => '#665544',
			)
		);
		$this->assertHoverColour( $css, self::ROOT, '#abcdef' );
		$this->assertHoverColour( $css, self::ROOT . ' .sgs-buybox__pick-box', '#bb1111' );
		$this->assertHoverColour( $css, self::ROOT . ' .sgs-buybox__gallery-sticker', '#cc00cc' );
		$this->assertHoverColour( $css, self::ROOT . ' .sgs-buybox__bar', '#665544' );
		$this->assertSame( array( 'border-color:#445566' ), self::decls( $css, self::ROOT . ' .sgs-buybox__bar' ), 'the bar border colour is the bar own declaration' );
	}

	public function test_the_option_and_tile_border_hover_and_a_box_width_reach_every_picker(): void {
		$css = self::css(
			array(
				'pickerPillBorderColour'      => '#00aa00',
				'pickerPillBorderColourHover' => '#11bb11',
				'pickerPillBorderWidth'       => array( 'top' => '4px', 'right' => '4px', 'bottom' => '1px', 'left' => '4px' ),
			)
		);
		$this->assertContains( '--sgs-pick-border-hover:#11bb11', self::decls( $css, self::ROOT ) );
		$vars = self::decls( $css, '.OP.wp-block-sgs-option-picker' );
		$this->assertContains( '--sgs-op-border-hover:#11bb11', $vars );
		$this->assertContains( '--sgs-op-border-width:4px 4px 1px 4px', $vars );
	}

	public function test_a_picker_box_width_saved_per_device_prints_each_device_in_its_media_query(): void {
		$css = self::css(
			array(
				'pickerBoxBorderColour' => '#aa0000',
				'pickerBoxBorderWidth'  => array(
					'desktop' => array( 'top' => '3px', 'right' => '1px', 'bottom' => '3px', 'left' => '1px' ),
					'tablet'  => self::box( '2px' ),
				),
			)
		);
		$box = self::ROOT . ' .sgs-buybox__pick-box';
		$this->assertContains( 'border-width:3px 1px 3px 1px', self::decls( $css, $box ) );
		$this->assertContains( 'border-width:2px', self::media_decls( $css, $box, '1023' ) );
	}

	public function test_corners_saved_per_corner_or_per_device_print_in_their_media_query(): void {
		$css = self::css(
			array(
				'borderRadius'            => array( 'desktop' => array( 'topLeft' => '8px' ), 'tablet' => array( 'topLeft' => '4px' ) ),
				'rrpPillRadius'           => array( 'desktop' => array( 'topLeft' => '7px' ), 'mobile' => array( 'topLeft' => '2px' ) ),
				'pickOptionRadius'        => array( 'desktop' => '5px', 'tablet' => array( 'topRight' => '1px' ) ),
				'pickPricedRadius'        => array( 'desktop' => array( 'topLeft' => '6px' ), 'tablet' => array( 'bottomLeft' => '3px' ) ),
				'pickerBoxRadius'         => array( 'desktop' => array( 'topLeft' => '9px' ) ),
				'galleryStickerText'      => 'New',
				'galleryStickerRadius'    => array( 'desktop' => array( 'topLeft' => '11px' ), 'tablet' => array( 'topLeft' => '5px' ) ),
			)
		);
		$this->assertContains( 'border-top-left-radius:7px', self::decls( $css, self::ROOT . ' .buybox__rrp-pill' ) );
		$this->assertSame( array( 'border-top-left-radius:2px' ), self::media_decls( $css, self::ROOT . ' .buybox__rrp-pill', '767' ) );
		$this->assertContains( 'border-radius:5px', self::decls( $css, self::ROOT . ' .sgs-buybox__pick-option' ) );
		$this->assertSame( array( 'border-top-right-radius:1px' ), self::media_decls( $css, self::ROOT . ' .sgs-buybox__pick-option', '1023' ) );
		$this->assertContains( 'border-top-left-radius:9px', self::decls( $css, self::ROOT . ' .sgs-buybox__pick-box' ) );
		$this->assertContains( 'border-top-left-radius:8px', self::decls( $css, self::ROOT ) );
		$this->assertSame( array( 'border-top-left-radius:4px' ), self::media_decls( $css, self::ROOT, '1023' ) );
		$sticker = self::ROOT . ' .sgs-buybox__gallery-sticker';
		$this->assertContains( 'border-top-left-radius:11px', self::decls( $css, $sticker ) );
		$this->assertSame( array( 'border-top-left-radius:5px' ), self::media_decls( $css, $sticker, '1023' ) );
		$pill = self::ROOT . ' .sgs-buybox__pick-box .sgs-option-picker:not(.sgs-option-picker--tile)';
		$mid  = 'var(--wp--custom--border-radius--medium, 6px)';
		$this->assertContains( "--sgs-op-pill-radius:6px $mid $mid $mid", self::decls( $css, $pill ) );
		$this->assertContains( "--sgs-op-pill-radius:6px $mid $mid 3px", self::media_decls( $css, $pill, '1023' ) );
		$this->assertContains( 'border-top-left-radius:6px', self::decls( $css, $pill . ' .sgs-option-picker__pill' ) );
		$this->assertSame( array( 'border-bottom-left-radius:3px' ), self::media_decls( $css, $pill . ' .sgs-option-picker__pill', '1023' ) );
	}

	public function test_the_pill_and_tag_sticker_shapes_ignore_the_radius_setting(): void {
		$css = self::css( array( 'galleryStickerText' => 'New', 'galleryStickerShape' => 'pill', 'galleryStickerRadius' => '11px' ) );
		$this->assertSame( array( 'border-radius:999px' ), self::decls( $css, self::ROOT . ' .sgs-buybox__gallery-sticker' ) );
		$css = self::css( array( 'galleryStickerText' => 'New', 'galleryStickerShape' => 'tag', 'galleryStickerRadius' => '11px' ) );
		$this->assertNotContains( 'border-radius:11px', self::decls( $css, self::ROOT . ' .sgs-buybox__gallery-sticker' ) );
	}
}
