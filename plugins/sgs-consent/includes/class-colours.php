<?php
/**
 * The banner's two colours, taken from the theme and checked for contrast.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * Picks a readable background and text pair for any theme.
 */
class Colours {

	const MIN_CONTRAST = 4.5;

	/**
	 * Palette slugs that name a page's surface and its text: the SGS theme's, then WordPress's default themes'.
	 */
	const PAIRS = array(
		array( 'surface', 'text' ),
		array( 'base', 'contrast' ),
		array( 'background', 'foreground' ),
	);

	/**
	 * The pair as CSS values. A theme pair is returned as its CSS variable, so a theme that changes its palette (a dark
	 * mode, say) changes the banner with it.
	 *
	 * @return array{background:string,text:string}
	 */
	public static function pair(): array {
		$settings = Settings::all();
		if ( '' !== $settings['colour_background'] && '' !== $settings['colour_text'] ) {
			return array(
				'background' => $settings['colour_background'],
				'text'       => $settings['colour_text'],
			);
		}
		$palette = self::palette();
		foreach ( self::PAIRS as $pair ) {
			list( $background, $text ) = $pair;
			if ( isset( $palette[ $background ], $palette[ $text ] ) && self::contrast( $palette[ $background ], $palette[ $text ] ) >= self::MIN_CONTRAST ) {
				return array(
					'background' => 'var(--wp--preset--color--' . $background . ')',
					'text'       => 'var(--wp--preset--color--' . $text . ')',
				);
			}
		}
		return array(
			'background' => '#ffffff',
			'text'       => '#1d1d1f',
		);
	}

	/**
	 * The same pair as hex codes, for markup that cannot read the page's variables (a placeholder inside a frame).
	 *
	 * @return array{background:string,text:string}
	 */
	public static function hex_pair(): array {
		$pair    = self::pair();
		$palette = self::palette();
		foreach ( $pair as $part => $value ) {
			if ( preg_match( '/^var\(--wp--preset--color--([a-z0-9-]+)\)$/', $value, $match ) && isset( $palette[ $match[1] ] ) ) {
				$pair[ $part ] = $palette[ $match[1] ];
			}
		}
		return $pair;
	}

	/**
	 * The theme's palette as slug => hex. A colour that is not a plain hex cannot be measured, so it is left out.
	 *
	 * @return array<string,string>
	 */
	private static function palette(): array {
		$colours = array();
		$origins = (array) wp_get_global_settings( array( 'color', 'palette' ) );
		foreach ( array( 'theme', 'custom' ) as $origin ) {
			foreach ( (array) ( $origins[ $origin ] ?? array() ) as $entry ) {
				$hex = sanitize_hex_color( (string) ( $entry['color'] ?? '' ) );
				if ( $hex && isset( $entry['slug'] ) ) {
					$colours[ (string) $entry['slug'] ] = $hex;
				}
			}
		}
		return $colours;
	}

	/**
	 * WCAG contrast ratio of two hex colours.
	 *
	 * @param string $first  Hex colour.
	 * @param string $second Hex colour.
	 * @return float From 1 to 21.
	 */
	public static function contrast( string $first, string $second ): float {
		$light = max( self::luminance( $first ), self::luminance( $second ) );
		$dark  = min( self::luminance( $first ), self::luminance( $second ) );
		return ( $light + 0.05 ) / ( $dark + 0.05 );
	}

	/**
	 * WCAG relative luminance.
	 *
	 * @param string $hex Hex colour, three or six digits.
	 * @return float From 0 to 1.
	 */
	private static function luminance( string $hex ): float {
		$hex = ltrim( $hex, '#' );
		if ( 3 === strlen( $hex ) ) {
			$hex = $hex[0] . $hex[0] . $hex[1] . $hex[1] . $hex[2] . $hex[2];
		}
		$total = 0.0;
		foreach ( array( 0.2126, 0.7152, 0.0722 ) as $index => $weight ) {
			$channel = hexdec( substr( $hex, $index * 2, 2 ) ) / 255;
			$total  += $weight * ( $channel <= 0.04045 ? $channel / 12.92 : pow( ( $channel + 0.055 ) / 1.055, 2.4 ) );
		}
		return $total;
	}
}
