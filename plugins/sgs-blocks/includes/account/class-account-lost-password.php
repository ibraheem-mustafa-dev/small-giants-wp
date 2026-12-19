<?php
/**
 * The lost-password views of sgs/account: the address a visitor has just asked a reset link for (the `{email}` token of the
 * "check your email" intro), and the card those views sit in while they stand on the sign-in page's layout.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/** The lost-password views' state for one request. */
final class Account_Lost_Password {

	/** WooCommerce session key of the address a reset link was asked for. */
	const SESSION_KEY = 'sgs_reset_link_email';

	/**
	 * Whether this request shows the sign-in page's content on a lost-password screen (Account_Redirect::show_sign_in_layout).
	 *
	 * @var bool
	 */
	public static $on_sign_in_page = false;

	/** Wire WordPress hooks. Called once from sgs-blocks.php. */
	public static function register(): void {
		// Before WooCommerce's own handler (priority 20), which redirects and exits.
		\add_action( 'wp_loaded', array( __CLASS__, 'remember_email' ), 19 );
	}

	/**
	 * Keep the typed address in the visitor's own WooCommerce session. Nothing says whether an account exists: the address is
	 * the one this visitor typed, shown back to this visitor only.
	 */
	public static function remember_email(): void {
		if ( ! isset( $_POST['wc_reset_password'], $_POST['user_login'], $_POST['woocommerce-lost-password-nonce'] ) ) {
			return;
		}
		if ( ! \wp_verify_nonce( \sanitize_text_field( \wp_unslash( $_POST['woocommerce-lost-password-nonce'] ) ), 'lost_password' ) ) {
			return;
		}
		$session = self::session();
		if ( null === $session ) {
			return;
		}
		$typed = \sanitize_email( \wp_unslash( $_POST['user_login'] ) );
		if ( \is_email( $typed ) && method_exists( $session, 'has_session' ) && ! $session->has_session() ) {
			$session->set_customer_session_cookie( true );
		}
		// A username typed in place of an address clears an earlier one.
		$session->set( self::SESSION_KEY, \is_email( $typed ) ? $typed : null );
	}

	/** The address this visitor asked a reset link for, or ''. */
	public static function requested_email(): string {
		$session = self::session();
		return null === $session ? '' : (string) $session->get( self::SESSION_KEY, '' );
	}

	/**
	 * Whether a view sits in the sign-in card: a lost-password view on the sign-in page's layout, where that page's block
	 * draws its forms in one card (the tabs layout).
	 *
	 * @param string $view        Value of sgs_account_current_view().
	 * @param string $auth_layout The block's sign-in layout.
	 * @return bool
	 */
	public static function in_card( string $view, string $auth_layout ): bool {
		return self::$on_sign_in_page && 'tabs' === $auth_layout && 0 === strpos( $view, 'lost' );
	}

	/** WooCommerce's session, or null. */
	private static function session() {
		return function_exists( 'WC' ) && \WC() && isset( \WC()->session ) && is_object( \WC()->session ) ? \WC()->session : null;
	}
}
