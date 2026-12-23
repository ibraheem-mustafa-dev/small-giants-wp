<?php
/**
 * Replacing one basket line with the same product carrying new choices (Spec 43 FR-43-31): the bag's "add options" link leads
 * to the product's choice flow, and finishing it swaps that line instead of adding a second one.
 *
 * The order keeps the customer's line safe whatever happens: one unit is taken off the line in memory only (no hooks, nothing
 * stored), the new line is added through `WC_Cart::add_to_cart()` so every add-time check and price runs, and only when that is
 * accepted is the old line removed (or reduced) through the cart's own calls, so other plugins hear it. A refused add puts the
 * basket back exactly as it was. The new line takes the old one's place in the basket.
 *
 * Only the visitor's own basket is reachable: the line key is looked up in `WC()->cart`, which is this session's.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Class Cart_Line_Replace
 */
final class Cart_Line_Replace {

	/** What a WooCommerce cart line key looks like (`WC_Cart::generate_cart_id()` is an MD5). */
	const KEY_PATTERN = '/^[a-f0-9]{32}$/';

	/**
	 * The line's own fields. Everything else on a line is data an add put there (answers, add-ons, another plugin's), which
	 * the replacement carries over.
	 */
	const CORE_KEYS = array( 'key', 'product_id', 'variation_id', 'variation', 'quantity', 'data', 'data_hash', 'line_tax_data', 'line_subtotal', 'line_subtotal_tax', 'line_total', 'line_tax' );

	/**
	 * `sanitize_callback` for the line key: the key, or '' for anything that is not one.
	 *
	 * @param mixed $value Submitted value.
	 * @return string
	 */
	public static function sanitise_key( $value ): string {
		return \is_string( $value ) && 1 === \preg_match( self::KEY_PATTERN, $value ) ? $value : '';
	}

	/**
	 * The line this visitor's basket holds under the key, or null (no key, or the line has gone).
	 *
	 * @param string $key Cart item key.
	 * @return array<string,mixed>|null
	 */
	public static function line( string $key ): ?array {
		if ( '' === $key || ! \function_exists( 'WC' ) ) {
			return null;
		}
		if ( \function_exists( 'wc_load_cart' ) && ! isset( \WC()->cart ) ) {
			\wc_load_cart();
		}
		if ( ! isset( \WC()->cart ) ) {
			return null;
		}
		// get_cart() is what loads the saved basket into the object (see Cart_Proxy::handle()).
		$contents = \WC()->cart->get_cart();
		return isset( $contents[ $key ] ) ? $contents[ $key ] : null;
	}

	/**
	 * Whether a request brings anything a line does not already hold. A frame-only finish ("no add-ons") brings nothing, and
	 * a replacement that brings nothing leaves the basket as it is.
	 *
	 * @param array<string,mixed> $new_data The cart item data built from the request.
	 * @return bool
	 */
	public static function brings_choices( array $new_data ): bool {
		return array() !== \array_filter( $new_data );
	}

	/**
	 * Swap one unit of the line for a new line carrying the request's choices.
	 *
	 * @param string               $key          The line's key, as found by {@see self::line()}.
	 * @param int                  $product_id   The new line's parent (or simple) product.
	 * @param int                  $variation_id The new line's variation, 0 for none.
	 * @param array<string,string> $variation    Its `attribute_*` values.
	 * @param array<string,mixed>  $new_data     Cart item data built from the request.
	 * @return true|\WP_Error True once the basket holds the replacement; an error leaves the basket as it was.
	 */
	public static function replace( string $key, int $product_id, int $variation_id, array $variation, array $new_data ) {
		$cart   = \WC()->cart;
		$before = $cart->get_cart_contents();
		if ( ! isset( $before[ $key ] ) ) {
			return new \WP_Error( 'sgs_line_gone', \__( 'That item is no longer in your basket.', 'sgs-blocks' ), array( 'status' => 409 ) );
		}
		$line     = $before[ $key ];
		$quantity = (int) $line['quantity'];

		$working = $before;
		if ( $quantity > 1 ) {
			$working[ $key ]['quantity'] = $quantity - 1;
		} else {
			unset( $working[ $key ] );
		}
		$cart->set_cart_contents( $working );

		$carried = self::carried( $line );
		$data    = self::with_carried( $new_data, $carried );
		$answers = self::keep_answers( (array) ( $carried[ Flow_Fields_Cart::KEY ] ?? array() ) );
		\add_filter( 'woocommerce_add_cart_item_data', $answers, 13 );

		$new_key = false;
		try {
			$new_key = $cart->add_to_cart( $product_id, 1, $variation_id, $variation, $data );
		} finally {
			\remove_filter( 'woocommerce_add_cart_item_data', $answers, 13 );
			if ( false === $new_key ) {
				$cart->set_cart_contents( $before );
				$cart->set_session();
			}
		}

		if ( false === $new_key ) {
			$notices = \wc_get_notices( 'error' );
			$message = ! empty( $notices ) ? \wp_strip_all_tags( $notices[0]['notice'] ) : \__( 'Could not add this item to the cart. Please try again.', 'sgs-blocks' );
			\wc_clear_notices();
			return new \WP_Error( 'sgs_add_to_cart_failed', $message, array( 'status' => 409 ) );
		}

		// The same choices as the line already holds: WooCommerce has put the unit back on it.
		if ( $new_key !== $key ) {
			$contents         = $cart->get_cart_contents();
			$contents[ $key ] = $line;
			$cart->set_cart_contents( $contents );
			if ( $quantity > 1 ) {
				$cart->set_quantity( $key, $quantity - 1 );
			} else {
				$cart->remove_cart_item( $key );
			}
		}

		self::keep_place( $key, (string) $new_key, $before );
		\wc_clear_notices();
		return true;
	}

	/**
	 * The data a line carries over to its replacement: everything an add put on it, except what is made again for the new line
	 * (its own-line key, and a "needs choosing again" mark).
	 *
	 * @param array<string,mixed> $line The cart line.
	 * @return array<string,mixed>
	 */
	public static function carried( array $line ): array {
		$carried = \array_diff_key( $line, \array_flip( self::CORE_KEYS ) );
		unset( $carried['sgs_picks_stale'] );
		if ( \class_exists( Shop_Settings_Admin::class ) ) {
			unset( $carried[ Shop_Settings_Admin::LINE_KEY ] );
		}
		return $carried;
	}

	/**
	 * The new add's data: the request's choices first (the order a normal add builds them in, so an identical later add still
	 * matches the line), then what the old line carried. "Pick a set" choices the request does not send go back in the
	 * submitted shape, so they are checked against the product again.
	 *
	 * @param array<string,mixed> $new_data Data built from the request.
	 * @param array<string,mixed> $carried  The old line's data.
	 * @return array<string,mixed>
	 */
	private static function with_carried( array $new_data, array $carried ): array {
		if ( \class_exists( Configurator_Picks::class ) && ! isset( $new_data[ Configurator_Picks::RAW_KEY ] ) && ! empty( $carried[ Configurator_Picks::KEY ] ) ) {
			$submitted = array();
			foreach ( (array) $carried[ Configurator_Picks::KEY ] as $group => $counts ) {
				foreach ( (array) $counts as $slug => $count ) {
					$submitted[ $group ][] = array(
						'slug'  => (string) $slug,
						'count' => (int) $count,
					);
				}
			}
			$new_data[ Configurator_Picks::RAW_KEY ] = $submitted;
		}
		if ( \class_exists( Configurator_Picks::class ) ) {
			unset( $carried[ Configurator_Picks::KEY ] );
		}
		return $new_data + $carried;
	}

	/**
	 * A cart-item-data filter that puts back the old line's answers the request did not answer again (a gift note or engraving
	 * given before), matched by their label. Runs after the answers are accepted (11) and the picks written (12).
	 *
	 * @param array<int,array<string,mixed>> $old The old line's accepted answers.
	 * @return \Closure
	 */
	private static function keep_answers( array $old ): \Closure {
		return static function ( $data ) use ( $old ) {
			if ( array() === $old ) {
				return $data;
			}
			$now    = (array) ( $data[ Flow_Fields_Cart::KEY ] ?? array() );
			$labels = \array_map( static fn( $row ): string => (string) ( $row['label'] ?? '' ), $now );
			foreach ( $old as $row ) {
				if ( \is_array( $row ) && ! \in_array( (string) ( $row['label'] ?? '' ), $labels, true ) ) {
					$now[] = $row;
				}
			}
			$data[ Flow_Fields_Cart::KEY ] = $now;
			return $data;
		};
	}

	/**
	 * Put the new line where the old one was (after it when some of the old line remains), and store the basket. A new line that
	 * joined one already there stays where that line is.
	 *
	 * @param string              $old_key The replaced line's key.
	 * @param string              $new_key The replacement's key.
	 * @param array<string,mixed> $before  The basket before the swap.
	 */
	private static function keep_place( string $old_key, string $new_key, array $before ): void {
		$cart  = \WC()->cart;
		$after = $cart->get_cart_contents();
		if ( isset( $after[ $new_key ] ) && ! isset( $before[ $new_key ] ) ) {
			$order = array();
			foreach ( \array_keys( $before ) as $key ) {
				if ( isset( $after[ $key ] ) ) {
					$order[ $key ] = $after[ $key ];
				}
				if ( $key === $old_key ) {
					$order[ $new_key ] = $after[ $new_key ];
				}
			}
			$cart->set_cart_contents( $order + $after );
		}
		$cart->set_session();
	}
}
