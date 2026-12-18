<?php
/**
 * Site-wide order number prefix (EC-282).
 *
 * One setting, `sgs_order_numbering['prefix']`, empty by default. When it is set, WooCommerce's own order number carries it
 * everywhere the number is printed from `WC_Order::get_order_number()`: the thank-you page, the account's order list and order page
 * (`sgs/account`), the emails, the admin order list and the `sgs/order` binding's `number` key. The documented
 * `woocommerce_order_number` filter does the work, so the stored order id and every order lookup are unchanged.
 *
 * The setting is a REST-exposed site setting (`/wp/v2/settings`), so the block editor reads and saves it with `useEntityProp( 'root',
 * 'site', 'sgs_order_numbering' )`: the `sgs/account` inspector's "Order number prefix" field is its control. An administrator
 * (`manage_options`) can change it; the cloning route writes it from the draft's order numbers through the site build's site options.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Registers the order number prefix setting and applies it to WooCommerce's order number.
 */
final class Order_Number {

	/** The option that holds the setting: an array with the key `prefix`. */
	const OPTION = 'sgs_order_numbering';

	/** The longest prefix kept (a short code such as `EC-`, never a sentence). */
	const MAX_LENGTH = 12;

	/** Registers the setting and the order number filter. Called once from SGS_Blocks. */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_setting' ) );
		\add_filter( 'woocommerce_order_number', array( __CLASS__, 'filter_number' ), 10, 2 );
	}

	/** Registers the option with a REST schema so the block editor can read and save it. */
	public static function register_setting(): void {
		\register_setting(
			'options',
			self::OPTION,
			array(
				'type'              => 'object',
				'default'           => array( 'prefix' => '' ),
				'sanitize_callback' => array( __CLASS__, 'sanitize' ),
				'show_in_rest'      => array(
					'schema' => array(
						'type'                 => 'object',
						'properties'           => array(
							'prefix' => array(
								'type'      => 'string',
								'maxLength' => self::MAX_LENGTH,
							),
						),
						'additionalProperties' => false,
					),
				),
			)
		);
	}

	/**
	 * The stored value as `array( 'prefix' => string )`: plain text, no tags, no spaces at either end, at most MAX_LENGTH characters.
	 *
	 * @param mixed $value The submitted or stored value.
	 * @return array{prefix: string}
	 */
	public static function sanitize( $value ): array {
		$prefix = \is_array( $value ) && isset( $value['prefix'] ) && \is_scalar( $value['prefix'] ) ? (string) $value['prefix'] : '';
		$prefix = \trim( \sanitize_text_field( $prefix ) );
		return array( 'prefix' => \function_exists( 'mb_substr' ) ? \mb_substr( $prefix, 0, self::MAX_LENGTH ) : \substr( $prefix, 0, self::MAX_LENGTH ) );
	}

	/**
	 * The site's order number prefix ('' when none is set).
	 *
	 * @return string
	 */
	public static function prefix(): string {
		return self::sanitize( \get_option( self::OPTION, array() ) )['prefix'];
	}

	/**
	 * `woocommerce_order_number`: the order number with the site's prefix in front. An empty prefix changes nothing.
	 *
	 * @param mixed $number The order number WooCommerce would print (the order id by default).
	 * @param mixed $order  The order (unused: the prefix is the same for every order).
	 * @return mixed
	 */
	public static function filter_number( $number, $order = null ) {
		unset( $order );
		$prefix = self::prefix();
		return '' === $prefix || ! \is_scalar( $number ) ? $number : $prefix . (string) $number;
	}
}
