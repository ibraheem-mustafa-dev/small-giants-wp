<?php
/**
 * sgs/product-card: every border on the card is painted by the shared assembler (sgs_border_element_decls), and each one
 * prints for a value saved the old way what the hand-built rules printed before the move.
 *
 * The "saved the old way" half was recorded on the commit before the move (every one of these parts painted its own rule) and
 * is kept as the proof afterwards:
 * - an unset card prints no border on the trial tag, the saving badge, the attribute tag, the colour dots, the count chip or
 *   the wishlist heart;
 * - a corner radius saved as one length prints `border-radius` on the trial tag (a bare number is px; an explicit zero prints
 *   nothing), on the saving badge (zero prints nothing) and on the attribute tag (zero prints `0px`);
 * - a border colour saved on the colour dots, the count chip and the wishlist heart is one `border-color` on that part.
 * Then the new reach: a hover colour prints a hover rule on the card, the tag, the dots, the chip and the heart; a per-device
 * corner radius prints in its media query; a hover gradient on the card paints through the assembler's ring; and the three
 * picker values the card forwards to its option pickers (pill colour, pill corners, selected pill corners) keep a corner or
 * colour object whole instead of turning it into the word Array.
 *
 * Run with: vendor/bin/phpunit --filter ProductCardBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ProductCardBorderPartsTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BASE = array(
		'sourceMode'   => 'typed',
		'productName'  => 'Trial pack',
		'variantStyle' => 'trial',
		'tagText'      => 'Trial',
	);

	private const TAG = '.UID.sgs-product-card__tag--trial';

	private const BADGE = '.UID .sgs-product-card__saving-badge';

	private const ATTR_TAG = '.UID .sgs-product-card__attribute-tag';

	private const ROOT = '.UID.wp-block-sgs-product-card';

	private const SWATCH = '.UID.wp-block-sgs-product-card .sgs-product-card__swatch';

	private const CHIP = '.UID.wp-block-sgs-product-card .sgs-product-card__swatch-more';

	private const HEART = '.UID.wp-block-sgs-product-card .sgs-product-card__wishlist';

	/**
	 * The card's scoped CSS for these attributes, the uid class replaced by UID.
	 *
	 * @param array<string, mixed> $attrs Attributes added to the typed card.
	 */
	private function css( array $attrs ): string {
		$out = $this->render_block( 'sgs/product-card', self::BASE + $attrs );
		return (string) preg_replace( '/sgs-pc-\d+|sgs-product-card-[0-9a-f]{8,32}/', 'UID', $out['css'] );
	}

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
	 * The declarations every rule with exactly this selector prints outside any media query, as a sorted set.
	 *
	 * @param string $css      The CSS text.
	 * @param string $selector The full selector.
	 * @return string[]
	 */
	private static function decls( string $css, string $selector ): array {
		return self::collect( (string) preg_replace( '/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/', '', $css ), $selector );
	}

	/**
	 * The declarations of every rule with exactly this selector, inside the media queries only.
	 *
	 * @param string $css      The CSS text.
	 * @param string $selector The full selector.
	 * @return string[]
	 */
	private static function media_decls( string $css, string $selector ): array {
		$inside = '';
		if ( preg_match_all( '/@media[^{]*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/', $css, $m ) ) {
			$inside = implode( '', $m[1] );
		}
		return self::collect( $inside, $selector );
	}

	/**
	 * Declarations of the rules whose selector is exactly this one.
	 *
	 * @param string $css      Rules, no media queries.
	 * @param string $selector The full selector.
	 * @return string[]
	 */
	private static function collect( string $css, string $selector ): array {
		$out = array();
		if ( preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $m, PREG_SET_ORDER ) ) {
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
	private static function border_only( array $decls ): array {
		return array_values( array_filter( $decls, static fn( $d ) => 0 === strpos( $d, 'border' ) ) );
	}

	public function test_an_unset_card_prints_no_border_on_any_part(): void {
		$css = $this->css( array( 'tagBorderRadius' => '8px' ) );
		$this->assertSame( array( 'border-radius:8px' ), self::border_only( self::decls( $css, self::TAG ) ), 'the tag rule printed, so the negative control is not vacuous' );
		foreach ( array( self::BADGE, self::ATTR_TAG, self::SWATCH, self::CHIP, self::HEART ) as $part ) {
			$this->assertSame( array(), self::border_only( self::decls( $css, $part ) ), $part . ' prints no border when nothing is set' );
		}
	}

	public function test_the_trial_tag_radius_prints_as_it_did_before(): void {
		$this->assertSame( array( 'border-radius:0.5rem' ), self::border_only( self::decls( $this->css( array( 'tagBorderRadius' => '0.5rem' ) ), self::TAG ) ) );
		$this->assertSame( array( 'border-radius:16px' ), self::border_only( self::decls( $this->css( array( 'tagBorderRadius' => 16 ) ), self::TAG ) ), 'a bare number is px' );
		$this->assertSame( array(), self::border_only( self::decls( $this->css( array( 'tagBorderRadius' => '0' ) ), self::TAG ) ), 'an explicit zero prints nothing' );
		$this->assertSame( array(), self::border_only( self::decls( $this->css( array( 'tagBorderRadius' => '0px' ) ), self::TAG ) ), 'a zero length prints nothing' );
	}

	public function test_a_corner_radius_saved_as_a_number_still_loads_and_prints_px(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/product-card/block.json' ), true );
		foreach ( array( 'tagBorderRadius', 'savingBadgeBorderRadius', 'attributeTagBorderRadius' ) as $name ) {
			$this->assertContains( 'number', (array) $json['attributes'][ $name ]['type'], $name . ' keeps number in its type (WordPress drops a saved value whose type is not declared)' );
		}
		$this->assertSame( array( 'border-radius:16px' ), self::border_only( self::decls( $this->css( array( 'tagBorderRadius' => 16 ) ), self::TAG ) ) );
		$this->assertSame( array( 'border-radius:6px' ), self::border_only( self::decls( $this->css( array( 'savingBadgeBorderRadius' => 6 ) ), self::BADGE ) ) );
		$this->assertSame( array( 'border-radius:4px' ), self::border_only( self::decls( $this->css( array( 'attributeTagBorderRadius' => 4 ) ), self::ATTR_TAG ) ) );
	}

	public function test_the_trial_tag_radius_prints_once_beside_a_width_and_colour(): void {
		$css   = $this->css(
			array(
				'tagBorderRadius' => '8px',
				'tagBorderWidth'  => self::box( '2px' ),
				'tagBorderColour' => '#3a2a1a',
			)
		);
		$decls = self::decls( $css, self::TAG );
		$this->assertContains( 'border-radius:8px', $decls );
		$this->assertContains( 'border-color:#3a2a1a', $decls );
		$this->assertContains( 'border-width:2px 2px 2px 2px', $decls );
		$this->assertSame( 1, count( array_filter( $decls, static fn( $d ) => 0 === strpos( $d, 'border-radius' ) ) ) );
	}

	public function test_the_saving_badge_radius_prints_as_it_did_before(): void {
		$this->assertSame( array( 'border-radius:6px' ), self::border_only( self::decls( $this->css( array( 'savingBadgeBorderRadius' => '6px' ) ), self::BADGE ) ) );
		$this->assertSame( array( 'border-radius:1.5rem' ), self::border_only( self::decls( $this->css( array( 'savingBadgeBorderRadius' => '1.5rem' ) ), self::BADGE ) ) );
		$this->assertSame( array(), self::border_only( self::decls( $this->css( array( 'savingBadgeBorderRadius' => '0' ) ), self::BADGE ) ), 'an explicit zero prints nothing' );
	}

	public function test_the_saving_badge_keeps_its_padding_and_fill_beside_the_radius(): void {
		$css = $this->css(
			array(
				'savingBadgeBorderRadius'     => '6px',
				'savingBadgeBackgroundColour' => '#112233',
				'savingBadgePadding'          => self::box( '4px' ),
			)
		);
		$all = self::decls( $css, self::BADGE );
		$this->assertContains( 'border-radius:6px', $all );
		$this->assertContains( 'background-color:#112233', $all );
		$this->assertTrue( (bool) array_filter( $all, static fn( $d ) => 0 === strpos( $d, 'padding' ) ) );
	}

	public function test_the_attribute_tag_radius_prints_as_it_did_before(): void {
		$this->assertSame( array( 'border-radius:4px' ), self::border_only( self::decls( $this->css( array( 'attributeTagBorderRadius' => '4px' ) ), self::ATTR_TAG ) ) );
		$this->assertSame( array( 'border-radius:50%' ), self::border_only( self::decls( $this->css( array( 'attributeTagBorderRadius' => '50%' ) ), self::ATTR_TAG ) ) );
		$this->assertSame( array( 'border-radius:0px' ), self::border_only( self::decls( $this->css( array( 'attributeTagBorderRadius' => '0px' ) ), self::ATTR_TAG ) ), 'an explicit zero length prints as it did' );
	}

	public function test_the_attribute_tag_width_and_colour_print_as_they_did_before(): void {
		$css = $this->css(
			array(
				'attributeTagBorderWidth'  => self::box( '1px' ),
				'attributeTagBorderColour' => '#445566',
			)
		);
		$this->assertSame( array( 'border-color:#445566', 'border-style:solid', 'border-width:1px 1px 1px 1px' ), self::border_only( self::decls( $css, self::ATTR_TAG ) ) );
	}

	public function test_the_dots_chip_and_heart_colours_print_as_one_border_color(): void {
		$css = $this->css(
			array(
				'swatchBorderColour'     => 'primary',
				'swatchMoreBorderColour' => '#111111',
				'wishlistBorderColour'   => 'secondary',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--primary, currentColor)' ), self::decls( $css, self::SWATCH ) );
		$this->assertSame( array( 'border-color:#111111' ), self::decls( $css, self::CHIP ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--secondary, currentColor)' ), self::decls( $css, self::HEART ) );
	}

	public function test_the_card_root_border_prints_as_it_did_before(): void {
		$css   = $this->css(
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderStyle'  => 'dashed',
				'borderColour' => 'primary',
				'borderRadius' => array( 'desktop' => array( 'topLeft' => '12px', 'topRight' => '12px', 'bottomRight' => '4px', 'bottomLeft' => '4px' ) ),
			)
		);
		$decls = self::decls( $css, self::ROOT );
		$this->assertContains( 'border-style:dashed', $decls );
		$this->assertContains( 'border-width:2px 2px 2px 2px', $decls );
		$this->assertContains( 'border-color:var(--wp--preset--color--primary, currentColor)', $decls );
		$this->assertContains( 'border-top-left-radius:12px', $decls );
	}

	public function test_the_card_hover_colour_prints_one_hover_and_focus_rule(): void {
		$css = $this->css(
			array(
				'borderWidth'       => self::box( '2px' ),
				'borderColour'      => 'primary',
				'borderColourHover' => 'secondary',
			)
		);
		$this->assertSame( 1, substr_count( $css, ':hover{border-color:var(--wp--preset--color--secondary, currentColor);}' ) );
		$this->assertStringContainsString( ':focus-visible,' . self::ROOT . ':has(:focus-visible){border-color:var(--wp--preset--color--secondary, currentColor);}', $css );
	}

	public function test_a_hover_colour_prints_a_hover_rule_on_each_part(): void {
		$css = $this->css(
			array(
				'tagBorderWidth'              => self::box( '1px' ),
				'tagBorderColour'             => '#111111',
				'tagBorderColourHover'        => '#222222',
				'attributeTagBorderWidth'     => self::box( '1px' ),
				'attributeTagBorderColour'    => '#111111',
				'attributeTagBorderColourHover' => '#333333',
				'swatchBorderColour'          => '#111111',
				'swatchBorderColourHover'     => '#444444',
				'swatchMoreBorderColour'      => '#111111',
				'swatchMoreBorderColourHover' => '#555555',
				'wishlistBorderColour'        => '#111111',
				'wishlistBorderColourHover'   => '#666666',
			)
		);
		foreach ( array(
			self::TAG      => '#222222',
			self::ATTR_TAG => '#333333',
			self::SWATCH   => '#444444',
			self::CHIP     => '#555555',
			self::HEART    => '#666666',
		) as $selector => $hover ) {
			$this->assertMatchesRegularExpression(
				'/' . preg_quote( $selector, '/' ) . ':hover[^{]*\{border-color:' . preg_quote( $hover, '/' ) . ';\}/',
				$css,
				$selector . ' paints its hover border colour'
			);
		}
	}

	public function test_a_per_device_corner_prints_in_its_media_query(): void {
		$css = $this->css(
			array(
				'savingBadgeBorderRadius'  => array(
					'desktop' => array( 'topLeft' => '10px', 'topRight' => '10px', 'bottomRight' => '10px', 'bottomLeft' => '10px' ),
					'tablet'  => array( 'topLeft' => '6px' ),
				),
				'tagBorderRadius'          => array( 'desktop' => array( 'topLeft' => '9px', 'topRight' => '9px', 'bottomRight' => '9px', 'bottomLeft' => '9px' ), 'mobile' => array( 'topLeft' => '2px' ) ),
				'attributeTagBorderRadius' => array( 'desktop' => array( 'topLeft' => '8px', 'topRight' => '8px', 'bottomRight' => '8px', 'bottomLeft' => '8px' ), 'tablet' => array( 'topRight' => '3px' ) ),
			)
		);
		$this->assertContains( 'border-top-left-radius:10px', self::decls( $css, self::BADGE ) );
		$this->assertContains( 'border-top-left-radius:6px', self::media_decls( $css, self::BADGE ) );
		$this->assertContains( 'border-top-left-radius:9px', self::decls( $css, self::TAG ) );
		$this->assertContains( 'border-top-left-radius:2px', self::media_decls( $css, self::TAG ) );
		$this->assertContains( 'border-top-right-radius:3px', self::media_decls( $css, self::ATTR_TAG ) );
	}

	public function test_a_hover_gradient_on_the_card_paints_the_assemblers_ring(): void {
		$css = $this->css(
			array(
				'borderWidth'               => self::box( '2px' ),
				'borderColourGradient'      => 'linear-gradient(90deg,#f00,#00f)',
				'borderColourHoverGradient' => 'linear-gradient(45deg,#0f0,#ff0)',
			)
		);
		$this->assertStringContainsString( 'linear-gradient(45deg,#0f0,#ff0)', $css );
		$this->assertStringContainsString( '::before', $css );
	}

	public function test_the_picker_values_the_card_forwards_keep_an_object_whole(): void {
		$out = $this->render_block(
			'sgs/product-card',
			self::BASE + array(
				'packSizes'                      => array( array( 'label' => '1', 'price' => '£1' ) ),
				'pickerPillBorderColour'         => '#101010',
				'pickerPillBorderRadius'         => array( 'desktop' => array( 'topLeft' => '6px' ) ),
				'pickerPillSelectedBorderRadius' => '4px',
			)
		);
		$this->assertStringNotContainsString( 'Array', $out['html'] . $out['css'] );
	}

	public function test_the_tag_takes_its_own_shadow_and_none_removes_the_stylesheet_one(): void {
		$shadows = static fn( string $css ) => array_values( array_filter( self::decls( $css, self::TAG ), static fn( $d ) => 0 === strpos( $d, 'box-shadow' ) ) );
		$this->assertSame( array(), $shadows( $this->css( array( 'tagBorderRadius' => '8px' ) ) ), 'unset leaves the stylesheet shadow' );
		$this->assertSame( array( 'box-shadow:none' ), $shadows( $this->css( array( 'tagShadow' => 'none' ) ) ) );
		$saved = array(
			'tagShadow'       => '0px 2px 6px 0px',
			'tagShadowColour' => '#000000',
		);
		$this->assertSame( array( 'box-shadow:0px 2px 6px 0px #000000' ), $shadows( $this->css( $saved ) ) );
	}
}
