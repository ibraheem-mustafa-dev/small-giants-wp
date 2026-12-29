<?php
/**
 * The highest price of a gift card, for WooCommerce's price filter (Spec 27, FR-27-GC1).
 *
 * WooCommerce matches a price filter against the lowest and highest price in `wc_product_meta_lookup`, and fills
 * those from the product's `_price` rows: on every save through the data store, and with MIN and MAX in its
 * regenerate tool. A gift card therefore holds two `_price` rows when a buyer can pay more than its price, the way
 * a grouped product does: the price first, the highest amount second. The first row stays the product's price
 * everywhere (shop, basket, structured data), and "price, high to low" sorts a gift card by that price.
 *
 * @package SGS\Blocks\Gift_Card
 */

namespace SGS\Blocks\Gift_Card;

defined( 'ABSPATH' ) || exit;

/**
 * Keeps a gift card's `_price` rows and lookup row covering every amount a buyer can pay.
 */
final class Gift_Card_Price_Range {

	/** Option set once the cards already on the site have their rows. */
	const DONE_OPTION = 'sgs_gift_card_price_rows';

	/** The order WooCommerce sorts "price, high to low" by, in the catalogue, the collection block and the Store API. */
	const SORT_BY = 'wc_product_meta_lookup.max_price DESC';

	/**
	 * Wire hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'woocommerce_new_product', array( __CLASS__, 'sync' ), 20, 2 );
		\add_action( 'woocommerce_update_product', array( __CLASS__, 'sync' ), 20, 2 );
		\add_action( 'added_post_meta', array( __CLASS__, 'on_meta' ), 10, 3 );
		\add_action( 'updated_post_meta', array( __CLASS__, 'on_meta' ), 10, 3 );
		// After WooCommerce registers its product types.
		\add_action( 'init', array( __CLASS__, 'backfill' ), 20 );
		// After WooCommerce's own price ordering (priority 10).
		\add_filter( 'posts_clauses', array( __CLASS__, 'keep_price_sort' ), 20 );
	}

	/**
	 * The most a buyer can pay: the highest fixed amount, or the custom maximum when that is on and higher.
	 *
	 * @param array{amounts:array<int,int>,custom_enabled:bool,custom_min:int,custom_max:int} $config {@see Gift_Card_Amounts::config()}.
	 * @return int Pence.
	 */
	public static function highest( array $config ): int {
		$fixed = array() !== $config['amounts'] ? (int) \max( $config['amounts'] ) : 0;
		return $config['custom_enabled'] ? \max( $fixed, (int) $config['custom_max'] ) : $fixed;
	}

	/**
	 * The `_price` rows a card should hold.
	 *
	 * @param string $price   The card's price as stored.
	 * @param int    $highest The most a buyer can pay, in pence.
	 * @return array<int,string> The price, then the highest amount when it is more than the price.
	 */
	public static function price_rows( string $price, int $highest ): array {
		return $highest > (int) \round( (float) $price * 100 ) ? array( $price, Gift_Card_Money::decimal( $highest ) ) : array( $price );
	}

	/**
	 * Bring one product's rows into line with its saved amounts. Anything but a gift card is left alone.
	 *
	 * @param int|string $product_id Product id.
	 * @param mixed      $product    The product object, when the hook hands it over.
	 * @return void
	 */
	public static function sync( $product_id, $product = null ): void {
		$product_id = (int) $product_id;
		if ( ! Gift_Card_Product_Type::is_gift_card( $product ?? $product_id ) ) {
			return;
		}
		$rows = \array_map( 'strval', (array) \get_post_meta( $product_id, '_price', false ) );
		if ( '' === ( $rows[0] ?? '' ) ) {
			return;
		}
		$config = Gift_Card_Amounts::config(
			(array) \get_post_meta( $product_id, Gift_Card_Amounts::META_AMOUNTS, true ),
			'yes' === \get_post_meta( $product_id, Gift_Card_Amounts::META_CUSTOM, true ),
			(int) \get_post_meta( $product_id, Gift_Card_Amounts::META_CUSTOM_MIN, true ),
			(int) \get_post_meta( $product_id, Gift_Card_Amounts::META_CUSTOM_MAX, true )
		);
		$want   = self::price_rows( $rows[0], self::highest( $config ) );
		if ( $rows === $want ) {
			return;
		}
		\delete_post_meta( $product_id, '_price' );
		foreach ( $want as $value ) {
			\add_post_meta( $product_id, '_price', $value );
		}
		global $wpdb;
		$wpdb->update( $wpdb->wc_product_meta_lookup, array( 'max_price' => \end( $want ) ), array( 'product_id' => $product_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- WooCommerce has no setter for its lookup table; its cached row is cleared below.
		\wp_cache_delete( 'lookup_table', 'object_' . $product_id );
		if ( \function_exists( 'wc_delete_product_transients' ) ) {
			\wc_delete_product_transients( $product_id );
		}
	}

	/**
	 * A card's amounts written straight to meta (an import or a script) count like a save.
	 *
	 * @param int|array<int,int> $meta_id    Meta row id.
	 * @param int                $product_id Post id.
	 * @param string             $key        Meta key.
	 * @return void
	 */
	public static function on_meta( $meta_id, $product_id, $key ): void {
		if ( \in_array( $key, array( Gift_Card_Amounts::META_AMOUNTS, Gift_Card_Amounts::META_CUSTOM, Gift_Card_Amounts::META_CUSTOM_MAX ), true ) ) {
			self::sync( $product_id );
		}
	}

	/**
	 * Give the cards already on the site their rows, once.
	 *
	 * @return void
	 */
	public static function backfill(): void {
		if ( \get_option( self::DONE_OPTION ) || ! \function_exists( 'wc_get_product' ) ) {
			return;
		}
		$ids = \get_posts(
			array(
				'post_type'   => 'product',
				'post_status' => 'any',
				'meta_key'    => Gift_Card_Amounts::META_AMOUNTS, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- runs once.
				'fields'      => 'ids',
				'numberposts' => -1,
			)
		);
		foreach ( $ids as $id ) {
			self::sync( $id );
		}
		\update_option( self::DONE_OPTION, '1' );
	}

	/**
	 * Sort a gift card by its price under "price, high to low", not by the highest amount a buyer can pay.
	 *
	 * @param mixed $clauses Query clauses.
	 * @return mixed
	 */
	public static function keep_price_sort( $clauses ) {
		if ( ! \is_array( $clauses ) || false === \strpos( (string) ( $clauses['orderby'] ?? '' ), self::SORT_BY ) ) {
			return $clauses;
		}
		$term = \get_term_by( 'slug', Gift_Card_Product_Type::TYPE, 'product_type' );
		if ( ! $term ) {
			return $clauses;
		}
		global $wpdb;
		$by                 = $wpdb->prepare( "IF(wc_product_meta_lookup.product_id IN (SELECT object_id FROM {$wpdb->term_relationships} WHERE term_taxonomy_id = %d), wc_product_meta_lookup.min_price, wc_product_meta_lookup.max_price) DESC", (int) $term->term_taxonomy_id );
		$clauses['orderby'] = \str_replace( self::SORT_BY, $by, $clauses['orderby'] );
		return $clauses;
	}
}
