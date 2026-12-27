<?php
/**
 * Product card: colours of the wishlist heart, the thumbnail strip, the value ladder band, the "+N" colour
 * count text and the no-reviews line.
 *
 * Run with: vendor/bin/phpunit --filter PartColourDProductCardTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourDProductCardTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BASE = array(
		'sourceMode'   => 'typed',
		'productName'  => 'Trial pack',
		'showWishlist' => true,
	);

	/** Setting => the part it paints and the property. */
	private const PARTS = array(
		'wishlistBackgroundColour'    => array( '.sgs-product-card__wishlist', 'background-color' ),
		'wishlistIconColour'          => array( '.sgs-product-card__wishlist', 'color' ),
		'thumbsBackgroundColour'      => array( '.product-card__thumbs', 'background-color' ),
		'thumbsBorderColour'          => array( '.product-card__thumbs', 'border-color' ),
		'valueLadderBackgroundColour' => array( '.product-card__value-ladder', 'background-color' ),
		'valueLadderBorderColour'     => array( '.product-card__value-ladder', 'border-color' ),
		'swatchMoreColour'            => array( '.sgs-product-card__swatch-more', 'color' ),
		'ratingEmptyColour'           => array( '.sgs-product-card__rating-empty-text', 'color' ),
	);

	/**
	 * Whether a rule whose selector holds the part (and state) declares the declaration.
	 *
	 * @param string $css         Printed CSS.
	 * @param string $part        Part selector.
	 * @param string $state       State suffix.
	 * @param string $declaration Property and value.
	 */
	private function declares( string $css, string $part, string $state, string $declaration ): bool {
		preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		foreach ( $rules as $rule ) {
			if ( false !== strpos( $rule[1], $part . $state ) && false !== strpos( ';' . $rule[2] . ';', ';' . $declaration . ';' ) ) {
				return true;
			}
		}
		return false;
	}

	public function test_normal_and_hover_values_print_on_each_part(): void {
		$attrs = self::BASE;
		foreach ( array_keys( self::PARTS ) as $i => $setting ) {
			$attrs[ $setting ]           = sprintf( '#11%02d00', $i );
			$attrs[ $setting . 'Hover' ] = sprintf( '#22%02d00', $i );
		}
		$css = $this->render_block( 'sgs/product-card', $attrs )['css'];

		foreach ( array_keys( self::PARTS ) as $i => $setting ) {
			list( $part, $property ) = self::PARTS[ $setting ];
			$this->assertTrue( $this->declares( $css, $part, '', $property . ':' . sprintf( '#11%02d00', $i ) ), $setting );
			$this->assertMatchesRegularExpression(
				'/' . preg_quote( $part, '/' ) . ':(hover|focus-visible|focus-within)[^{}]*\{[^{}]*' . sprintf( '#22%02d00', $i ) . '/',
				$css,
				$setting . 'Hover'
			);
		}
	}

	public function test_saved_heart_colours_print_on_the_pressed_state(): void {
		$css = $this->render_block(
			'sgs/product-card',
			self::BASE + array(
				'wishlistBackgroundColourSaved' => '#330000',
				'wishlistIconColourSaved'       => '#440000',
			)
		)['css'];
		$this->assertTrue( $this->declares( $css, '.sgs-product-card__wishlist', '[aria-pressed="true"]', 'background-color:#330000' ) );
		$this->assertTrue( $this->declares( $css, '.sgs-product-card__wishlist', '[aria-pressed="true"]', 'color:#440000' ) );
	}

	public function test_empty_settings_print_what_no_settings_print(): void {
		$empty = array(
			'wishlistBackgroundColourSaved' => '',
			'wishlistIconColourSaved'       => '',
		);
		foreach ( array_keys( self::PARTS ) as $setting ) {
			$empty[ $setting ]           = '';
			$empty[ $setting . 'Hover' ] = '';
		}
		// The instance class is a hash of the attributes, so it is masked before comparing.
		$mask = static function ( array $out ): string {
			return (string) preg_replace( '/(sgs-(?:product-card|pc)-)[0-9a-f]{6,}/', '$1X', $out['html'] . $out['css'] );
		};
		$this->assertSame(
			$mask( $this->render_block( 'sgs/product-card', self::BASE ) ),
			$mask( $this->render_block( 'sgs/product-card', self::BASE + $empty ) )
		);
	}
}
