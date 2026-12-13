<?php
/**
 * The buy box's two photo labels (the sticker and the tag) are one definition used twice: the same settings under two
 * prefixes (gallerySticker, galleryTag), one markup builder and one scoped-CSS builder.
 *
 * Two promises:
 * 1. The sticker prints exactly what it printed before the tag took the sticker's full definition: each case's sticker
 *    markup and rules, and the whole page's hash, match tests/fixtures/buybox-photo-labels/sticker-baseline.json (captured from
 *    main before the merge; refresh only on purpose with SGS_CAPTURE_PHOTO_LABELS=1).
 * 2. The tag prints the same declarations as the sticker for the same values: every case, renamed to the tag's prefix,
 *    prints the sticker's markup and rules with the class name swapped.
 *
 * Run: php vendor/bin/phpunit --filter BuyboxPhotoLabelsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxPhotoLabelsTest extends TestCase {

	private const BASELINE = __DIR__ . '/../fixtures/buybox-photo-labels/sticker-baseline.json';

	/** Every case sets one label's settings under the sticker's prefix; the tag test renames the prefix. */
	private static function cases(): array {
		return array(
			'words only'            => array( 'attrs' => array( 'Text' => 'baked with love' ) ),
			'corner and offsets'    => array( 'attrs' => array( 'Text' => 'New', 'Position' => 'top-left', 'OffsetX' => '20px', 'OffsetY' => '2rem' ) ),
			'colours and pill'      => array( 'attrs' => array( 'Text' => 'Sale', 'BackgroundColour' => '#ffd400', 'TextColour' => 'primary', 'Shape' => 'pill' ) ),
			'notched tag and tilt'  => array( 'attrs' => array( 'Text' => 'Fresh', 'Shape' => 'tag', 'Rotation' => -4.5, 'Position' => 'top-right' ) ),
			'rounded and border'    => array(
				'attrs' => array(
					'Text'              => 'Hand made',
					'Shape'             => 'rounded',
					'Radius'            => '12px',
					'BorderWidth'       => array( 'top' => '2px', 'right' => '2px', 'bottom' => '2px', 'left' => '2px' ),
					'BorderStyle'       => 'dashed',
					'BorderColour'      => '#222222',
					'BorderColourHover' => '#aa0000',
				),
			),
			'per-device border'     => array(
				'attrs' => array(
					'Text'        => 'Device',
					'BorderWidth' => array( 'desktop' => array( 'top' => '3px', 'right' => '3px', 'bottom' => '3px', 'left' => '3px' ), 'mobile' => array( 'top' => '1px', 'right' => '1px', 'bottom' => '1px', 'left' => '1px' ) ),
					'Radius'      => array( 'desktop' => '10px', 'mobile' => '4px' ),
				),
			),
			'padding'               => array( 'attrs' => array( 'Text' => 'Roomy', 'Padding' => array( 'top' => '1rem', 'right' => '2rem', 'bottom' => '1rem', 'left' => '2rem' ) ) ),
			'type basics'           => array(
				'attrs' => array(
					'Text'          => 'Type',
					'FontSize'      => array( 'desktop' => 18, 'mobile' => 14 ),
					'FontFamily'    => 'heading',
					'FontWeight'    => '700',
					'FontStyle'     => 'italic',
					'TextTransform' => 'uppercase',
					'LineHeight'    => array( 'desktop' => 1.2 ),
					'LetterSpacing' => array( 'desktop' => 0.05 ),
				),
			),
			'type extras'           => array(
				'attrs' => array(
					'Text'                  => 'Extras',
					'TextDecoration'        => 'underline',
					'TextWrap'              => 'balance',
					'TextStrokeWidth'       => array( 'desktop' => 1 ),
					'TextStrokeColour'      => '#ffffff',
					'TextStrokeColourHover' => '#000000',
					'TextColumns'           => 2,
					'WritingMode'           => 'vertical-rl',
				),
			),
			'read aloud'            => array( 'attrs' => array( 'Text' => 'Read me', 'Decorative' => false ) ),
			'from the product'      => array( 'attrs' => array( 'Source' => 'product', 'Text' => 'Typed' ), 'product' => array( 'meta' => array( '_sgs_card_badge' => 'Best seller' ) ) ),
			'product without badge' => array( 'attrs' => array( 'Source' => 'product', 'Text' => 'Typed' ) ),
			'off'                   => array( 'attrs' => array() ),
		);
	}

	/** @return array<string, array{string}> */
	public static function case_names(): array {
		$out = array();
		foreach ( array_keys( self::cases() ) as $name ) {
			$out[ $name ] = array( $name );
		}
		return $out;
	}

	private static function prefixed( array $attrs, string $prefix ): array {
		$out = array();
		foreach ( $attrs as $suffix => $value ) {
			$out[ $prefix . $suffix ] = $value;
		}
		return $out;
	}

	private static function render( string $name, string $prefix ): string {
		$case = self::cases()[ $name ];
		return BuyboxSnapshotTest::render_fixture( 'standard', self::prefixed( $case['attrs'], $prefix ), null, $case['product'] ?? array(), true );
	}

	/** The label's markup and every rule that names its class, scope class masked. */
	private static function slice( string $html, string $class ): string {
		$html = BuyboxSnapshotTest::norm( $html );
		preg_match_all( '/<span class="' . preg_quote( $class, '/' ) . '[^"]*"[^>]*>.*?<\/span>/s', $html, $markup );
		preg_match_all( '/[^{}]*' . preg_quote( $class, '/' ) . '[^{}]*\{[^{}]*\}/', $html, $rules );
		return implode( "\n", $markup[0] ) . "\n--\n" . implode( "\n", $rules[0] );
	}

	/** @dataProvider case_names */
	public function test_the_sticker_prints_what_it_printed_before_the_tag_took_its_definition( string $name ): void {
		$html    = self::render( $name, 'gallerySticker' );
		$current = array(
			'slice' => self::slice( $html, 'sgs-buybox__gallery-sticker' ),
			'hash'  => hash( 'sha256', BuyboxSnapshotTest::norm( $html ) ),
		);
		if ( getenv( 'SGS_CAPTURE_PHOTO_LABELS' ) ) {
			$all          = is_file( self::BASELINE ) ? json_decode( (string) file_get_contents( self::BASELINE ), true ) : array();
			$all[ $name ] = $current;
			ksort( $all );
			file_put_contents( self::BASELINE, json_encode( $all, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "\n" );
			$this->markTestSkipped( 'baseline captured' );
		}
		$baseline = json_decode( (string) file_get_contents( self::BASELINE ), true );
		$this->assertArrayHasKey( $name, $baseline );
		$this->assertSame( $baseline[ $name ]['slice'], $current['slice'], 'the sticker markup and rules are unchanged' );
		$this->assertSame( $baseline[ $name ]['hash'], $current['hash'], 'the whole page is unchanged' );
	}

	/** @dataProvider case_names */
	public function test_the_tag_prints_the_same_declarations_as_the_sticker_for_the_same_values( string $name ): void {
		$sticker = self::slice( self::render( $name, 'gallerySticker' ), 'sgs-buybox__gallery-sticker' );
		$tag     = self::slice( self::render( $name, 'galleryTag' ), 'sgs-buybox__gallery-tag' );
		$this->assertSame( str_replace( 'sgs-buybox__gallery-sticker', 'sgs-buybox__gallery-tag', $sticker ), $tag );
	}

	public function test_the_negative_control_a_case_with_words_prints_something(): void {
		$this->assertStringContainsString( 'baked with love', self::slice( self::render( 'words only', 'galleryTag' ), 'sgs-buybox__gallery-tag' ) );
		$this->assertStringContainsString( 'clip-path', self::slice( self::render( 'notched tag and tilt', 'galleryTag' ), 'sgs-buybox__gallery-tag' ) );
		$this->assertStringContainsString( 'underline', self::slice( self::render( 'type extras', 'galleryTag' ), 'sgs-buybox__gallery-tag' ), 'the tag takes the sticker\'s extra type settings' );
		$this->assertStringContainsString( 'vertical-rl', self::slice( self::render( 'type extras', 'galleryTag' ), 'sgs-buybox__gallery-tag' ) );
		$this->assertStringContainsString( 'Best seller', self::slice( self::render( 'from the product', 'galleryTag' ), 'sgs-buybox__gallery-tag' ), 'the tag can take its words from each product' );
	}

	public function test_the_tag_declares_every_setting_the_sticker_declares_with_the_same_shape(): void {
		$attrs = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/buybox/block.json' ), true )['attributes'];
		$tag   = array();
		$stick = array();
		foreach ( $attrs as $name => $def ) {
			unset( $def['description'] );
			if ( str_starts_with( $name, 'galleryTag' ) ) {
				$tag[ substr( $name, strlen( 'galleryTag' ) ) ] = $def;
			} elseif ( str_starts_with( $name, 'gallerySticker' ) ) {
				$stick[ substr( $name, strlen( 'gallerySticker' ) ) ] = $def;
			}
		}
		$this->assertGreaterThan( 30, count( $stick ), 'the sticker has its full set, so the comparison is not vacuous' );
		ksort( $stick );
		ksort( $tag );
		$this->assertSame( array_keys( $stick ), array_keys( $tag ), 'the same setting names under both prefixes' );
		$this->assertSame( $stick, $tag, 'the same type, enum and default for every setting' );
	}

	public function test_the_two_labels_do_not_leak_into_each_other(): void {
		$html = BuyboxSnapshotTest::render_fixture(
			'standard',
			array( 'gallerySticker' . 'Text' => 'One', 'galleryStickerBackgroundColour' => '#111111', 'galleryTagText' => 'Two', 'galleryTagBackgroundColour' => '#222222', 'galleryTagTextDecoration' => 'underline' ),
			null,
			array(),
			true
		);
		$this->assertStringNotContainsString( '#222222', self::slice( $html, 'sgs-buybox__gallery-sticker' ) );
		$this->assertStringNotContainsString( '#111111', self::slice( $html, 'sgs-buybox__gallery-tag' ) );
		$this->assertStringNotContainsString( 'underline', self::slice( $html, 'sgs-buybox__gallery-sticker' ) );
	}
}
