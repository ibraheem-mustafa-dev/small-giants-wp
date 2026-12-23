<?php
/**
 * Gift card money helpers (Spec 27, FR-27-GC2).
 *
 * Every amount in the gift-card domain is an integer number of pence. Floats
 * never carry money: text input is parsed digit by digit into pence, so
 * 0.1 + 0.2 style drift cannot reach a balance. Typed text is read with the
 * shop's decimal and thousand marks (`sgs_typed_price_to_pence()`).
 *
 * @package SGS\Blocks\Gift_Card
 */

namespace SGS\Blocks\Gift_Card;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/../helpers-typed-price.php';

/**
 * Pure pence arithmetic.
 */
final class Gift_Card_Money {

	/** Largest single amount accepted (pence): 10,000 pounds. */
	const MAX_PENCE = 1000000;

	/**
	 * Parse a pounds string ("25", "25.5", "£25.50", "12,50") into pence, by the rules of
	 * `sgs_typed_price_to_pence()` with the shop's marks.
	 *
	 * Returns null for anything that is not a positive amount with at most two
	 * decimal places, or that exceeds {@see self::MAX_PENCE}.
	 *
	 * @param int|string $value Pounds as text, or pence as an int when $is_pence.
	 * @param bool       $is_pence Treat an int as already being pence.
	 * @return int|null
	 */
	public static function to_pence( $value, bool $is_pence = false ): ?int {
		if ( $is_pence ) {
			if ( ! \is_int( $value ) ) {
				return null;
			}
			return ( $value > 0 && $value <= self::MAX_PENCE ) ? $value : null;
		}

		if ( ! \is_string( $value ) && ! \is_int( $value ) ) {
			return null;
		}
		$shop  = self::shop_currency();
		$pence = \sgs_typed_price_to_pence( (string) $value, $shop['decimal'], $shop['thousand'], $shop['symbol'] );

		return ( null !== $pence && $pence <= self::MAX_PENCE ) ? $pence : null;
	}

	/**
	 * Format pence for display ("£25.00").
	 *
	 * @param int    $pence  Amount in pence (may be negative).
	 * @param string $symbol Currency symbol.
	 * @return string
	 */
	public static function format( int $pence, string $symbol = '£' ): string {
		$sign = $pence < 0 ? '-' : '';
		$abs  = \abs( $pence );
		return $sign . $symbol . \intdiv( $abs, 100 ) . '.' . \str_pad( (string) ( $abs % 100 ), 2, '0', STR_PAD_LEFT );
	}

	/**
	 * Format pence in whole currency units when the amount has no pence ("£15"), else with decimals ("£12.50").
	 *
	 * Used for the amount tiles and range text of the purchase form. `format()` keeps its decimals for the basket,
	 * checkout, emails and balances. The symbol and its position default to the shop's own settings.
	 *
	 * @param int         $pence    Amount in pence (may be negative).
	 * @param string|null $symbol   Currency symbol, or null for the shop's.
	 * @param string|null $position WooCommerce position: left, right, left_space or right_space; null for the shop's.
	 * @return string
	 */
	public static function format_whole( int $pence, ?string $symbol = null, ?string $position = null ): string {
		$abs    = \abs( $pence );
		$number = self::shop_number( $abs, 0 !== $abs % 100 );
		return ( $pence < 0 ? '-' : '' ) . self::place_symbol( $number, $symbol, $position );
	}

	/**
	 * Format pence with decimals in the shop's currency symbol and position ("£25.00", "25.00 €").
	 *
	 * @param int         $pence    Amount in pence (may be negative).
	 * @param string|null $symbol   Currency symbol, or null for the shop's.
	 * @param string|null $position WooCommerce position; null for the shop's.
	 * @return string
	 */
	public static function format_price( int $pence, ?string $symbol = null, ?string $position = null ): string {
		return ( $pence < 0 ? '-' : '' ) . self::place_symbol( self::shop_number( \abs( $pence ), true ), $symbol, $position );
	}

	/**
	 * The shop's currency symbol (plain text), its position setting and its decimal and thousand marks.
	 *
	 * @return array{symbol:string,position:string,decimal:string,thousand:string}
	 */
	public static function shop_currency(): array {
		$symbol = \function_exists( 'get_woocommerce_currency_symbol' ) ? (string) \get_woocommerce_currency_symbol() : '£';
		$pos    = \function_exists( 'get_option' ) ? (string) \get_option( 'woocommerce_currency_pos', 'left' ) : 'left';
		return array(
			'symbol'   => \html_entity_decode( $symbol, ENT_QUOTES, 'UTF-8' ),
			'position' => \in_array( $pos, array( 'left', 'right', 'left_space', 'right_space' ), true ) ? $pos : 'left',
			'decimal'  => \function_exists( 'wc_get_price_decimal_separator' ) ? \wc_get_price_decimal_separator() : '.',
			'thousand' => \function_exists( 'wc_get_price_thousand_separator' ) ? \wc_get_price_thousand_separator() : ',',
		);
	}

	/**
	 * A non-negative amount with the shop's thousand and decimal marks, as wc_price() writes it.
	 *
	 * @param int  $pence     Amount in pence.
	 * @param bool $with_pence Whether to write the pence.
	 * @return string
	 */
	private static function shop_number( int $pence, bool $with_pence ): string {
		$shop  = self::shop_currency();
		$whole = \number_format( \intdiv( $pence, 100 ), 0, '', $shop['thousand'] );
		return $with_pence ? $whole . $shop['decimal'] . \str_pad( (string) ( $pence % 100 ), 2, '0', STR_PAD_LEFT ) : $whole;
	}

	/**
	 * Put the currency symbol on the shop's side of a number.
	 *
	 * @param string      $number   Digits.
	 * @param string|null $symbol   Symbol, or null for the shop's.
	 * @param string|null $position Position, or null for the shop's.
	 * @return string
	 */
	private static function place_symbol( string $number, ?string $symbol, ?string $position ): string {
		if ( null === $symbol || null === $position ) {
			$shop     = self::shop_currency();
			$symbol   = $symbol ?? $shop['symbol'];
			$position = $position ?? $shop['position'];
		}
		switch ( $position ) {
			case 'right':
				return $number . $symbol;
			case 'left_space':
				return $symbol . ' ' . $number;
			case 'right_space':
				return $number . ' ' . $symbol;
			default:
				return $symbol . $number;
		}
	}

	/**
	 * Format pence as a plain decimal ("25.00") for feeds and CSV.
	 *
	 * @param int $pence Amount in pence.
	 * @return string
	 */
	public static function decimal( int $pence ): string {
		return self::format( $pence, '' );
	}

	/**
	 * Share a payable amount across cards in the given order.
	 *
	 * Each card pays up to its limit until the payable amount is covered.
	 *
	 * @param array<int,int> $limits  Card id => most that card can pay now (pence).
	 * @param int            $payable Amount to cover (pence).
	 * @return array<int,int> Card id => pence applied (zero entries omitted).
	 */
	public static function allocate( array $limits, int $payable ): array {
		$out       = array();
		$remaining = \max( 0, $payable );
		foreach ( $limits as $card_id => $limit ) {
			if ( $remaining <= 0 ) {
				break;
			}
			$take = \min( \max( 0, (int) $limit ), $remaining );
			if ( $take > 0 ) {
				$out[ (int) $card_id ] = $take;
				$remaining            -= $take;
			}
		}
		return $out;
	}

	/**
	 * The net (ex-tax) amount whose tax-inclusive value equals a gross amount.
	 *
	 * Used by the single-purpose VAT mode, where a redemption is entered as a
	 * taxable negative fee and WooCommerce adds the tax back.
	 *
	 * @param int   $gross_pence  Wanted reduction including tax.
	 * @param float $rate_percent Combined tax rate (20.0 for 20%).
	 * @return int
	 */
	public static function net_for_gross( int $gross_pence, float $rate_percent ): int {
		if ( $rate_percent <= 0.0 ) {
			return $gross_pence;
		}
		return (int) \round( $gross_pence / ( 1 + ( $rate_percent / 100 ) ) );
	}
}
