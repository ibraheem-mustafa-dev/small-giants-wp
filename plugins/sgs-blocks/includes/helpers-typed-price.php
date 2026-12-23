<?php
/**
 * A price a person typed, read with the shop's marks.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_typed_price_to_pence' ) ) {
	/**
	 * Read typed text such as "25", "£1,250.50" or "12,50" as pence.
	 *
	 * A mark with one or two digits after it at the end is the decimal mark, whether it is a dot, a comma or the
	 * shop's own. Any other mark groups thousands: it is followed by exactly three digits, the same mark is used
	 * throughout, and it is the shop's thousand mark or a space (with a decimal part it may also be the other of dot
	 * and comma). So "12,50" and "12.50" are twelve and a half in every shop, and "1,250" is one thousand two hundred
	 * and fifty only where the shop groups with a comma. Anything that could be read two ways is refused.
	 * `assets/js/gift-card-form.js::parsePence` applies the same rules.
	 *
	 * @param string $text     Typed text.
	 * @param string $decimal  The shop's decimal mark.
	 * @param string $thousand The shop's thousand mark, possibly empty.
	 * @param string $symbol   The shop's currency symbol as plain text; the pound sign is always accepted.
	 * @return int|null Pence above zero, or null when the text is not one readable amount.
	 */
	function sgs_typed_price_to_pence( string $text, string $decimal = '.', string $thousand = ',', string $symbol = '' ): ?int {
		$text = str_replace( array_filter( array( $symbol, '£' ) ), '', $text );
		// Every kind of space, the non-breaking ones included, reads as one plain space.
		$text = trim( (string) preg_replace( '/[\s\x{00A0}\x{202F}]+/u', ' ', $text ) );

		$decimal_marks = preg_quote( $decimal, '/' ) . '|\.|,';
		$used          = '';
		$fraction      = '';
		if ( 1 === preg_match( '/^(.*\d)(' . $decimal_marks . ')(\d{1,2})$/u', $text, $parts ) ) {
			list( , $text, $used, $fraction ) = $parts;
		}

		if ( 1 !== preg_match( '/^\d+$/', $text ) ) {
			$groups = array( ' ', $thousand );
			if ( '' !== $used ) {
				$groups = array_merge( $groups, array( '.', ',' ) );
			}
			$groups = array_diff( array_filter( $groups, 'strlen' ), array( $used ) );
			$marks  = implode(
				'|',
				array_map(
					static function ( $mark ) {
						return preg_quote( $mark, '/' );
					},
					$groups
				)
			);
			if ( 1 !== preg_match( '/^\d{1,3}(' . $marks . ')\d{3}(?:\1\d{3})*$/u', $text ) ) {
				return null;
			}
			$text = (string) preg_replace( '/\D/', '', $text );
		}

		if ( strlen( $text ) > 7 ) {
			return null;
		}
		$pence = ( (int) $text * 100 ) + (int) str_pad( $fraction, 2, '0' );

		return $pence > 0 ? $pence : null;
	}
}
