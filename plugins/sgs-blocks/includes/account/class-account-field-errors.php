<?php
/**
 * Errors under the fields of sgs/account's forms (`fieldErrorsInline`): sign in, create account, lost password, a new
 * password, account details and addresses.
 *
 * The block's script checks the boxes before the form is sent and writes each message under its box. This class does the
 * same for what only the server can say (a wrong password, an address already registered) and for a visitor without the
 * script: a message WooCommerce queued about one box leaves the message bar and prints under that box. A message about no
 * single box stays in the bar. The line carries the class of the reset form's error line, so one set of look settings
 * (`resetErrorLine…`) draws both.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/** Puts WooCommerce's queued form errors under the fields they are about. */
final class Account_Field_Errors {

	/**
	 * The failed sign-in's message, and the field it is about.
	 *
	 * @var array{text:string,field:string}|null
	 */
	private static $sign_in = null;

	/**
	 * Field id => message (allowed notice HTML) taken from the message bar for the render in progress.
	 *
	 * @var array<string,string>
	 */
	private static $lines = array();

	/** Wire WordPress hooks. Called once from sgs-blocks.php. */
	public static function register(): void {
		\add_action( 'wp_login_failed', array( __CLASS__, 'remember_sign_in' ), 10, 2 );
	}

	/**
	 * Keep which field a failed sign-in is about: WooCommerce queues the words without WordPress's error code.
	 *
	 * @param mixed $username Name tried (unused).
	 * @param mixed $error    WP_Error.
	 */
	public static function remember_sign_in( $username, $error = null ): void {
		if ( ! $error instanceof \WP_Error ) {
			return;
		}
		$fields = array(
			'incorrect_password' => 'password',
			'empty_password'     => 'password',
			'invalid_username'   => 'username',
			'invalid_email'      => 'username',
			'empty_username'     => 'username',
		);
		$code   = (string) $error->get_error_code();
		if ( isset( $fields[ $code ] ) ) {
			self::$sign_in = array(
				'text'  => self::plain( (string) $error->get_error_message() ),
				'field' => $fields[ $code ],
			);
		}
	}

	/**
	 * Whether the block prints its errors under the fields.
	 *
	 * @param array $attributes Block attributes.
	 */
	public static function on( array $attributes ): bool {
		return ! empty( $attributes['fieldErrorsInline'] );
	}

	/**
	 * The words the script writes, as the root's `data-sgs-field-errors`. Reads the client's wording, so it is called
	 * between Account_Strings::begin() and end().
	 *
	 * @param array $attributes Block attributes.
	 * @return string JSON, or '' while the setting is off.
	 */
	public static function words_json( array $attributes ): string {
		if ( ! self::on( $attributes ) ) {
			return '';
		}
		return (string) \wp_json_encode(
			array(
				'email'    => self::email_words(),
				'required' => self::required_words( '{field}' ),
				'short'    => Account_Strings::text( 'errorPasswordShort', '' ),
				'mismatch' => Account_Strings::text( 'passwordMismatch', \__( 'Passwords do not match.', 'woocommerce' ) ), // phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- WooCommerce's own text.
				'details'  => Account_Strings::text( 'errorDetails', '' ),
				'address'  => Account_Strings::text( 'errorAddress', '' ),
				'names'    => self::names(),
				// The new-password form prints its errors as one list above the button.
				'resetList' => ! empty( $attributes['resetErrorsInline'] ),
			)
		);
	}

	/**
	 * Take the queued errors that are about one field out of the message bar, before WooCommerce prints it.
	 *
	 * @param array $attributes Block attributes.
	 * @param bool  $reset_form Whether the reset form prints its own errors (`resetErrorsInline`) on this view.
	 */
	public static function take( array $attributes, bool $reset_form = false ): void {
		self::$lines = array();
		if ( ! self::on( $attributes ) || $reset_form || ! function_exists( 'wc_get_notices' ) || ! function_exists( 'wc_set_notices' ) ) {
			return;
		}
		$all = \wc_get_notices();
		if ( empty( $all['error'] ) || ! is_array( $all['error'] ) ) {
			return;
		}
		$kept = array();
		foreach ( $all['error'] as $notice ) {
			$text = (string) ( $notice['notice'] ?? '' );
			list( $field, $words ) = self::place( $text, is_array( $notice['data'] ?? null ) ? $notice['data'] : array() );
			if ( '' === $field ) {
				// WooCommerce can queue one message twice.
				$kept[ $text ] = $notice;
			} elseif ( ! isset( self::$lines[ $field ] ) ) {
				self::$lines[ $field ] = $words;
			}
		}
		$all['error'] = array_values( $kept );
		if ( array() === $all['error'] ) {
			unset( $all['error'] );
		}
		\wc_set_notices( $all );
	}

	/**
	 * Print the taken messages under their fields. One whose field this view does not print goes back to a message bar
	 * above the forms, so nothing is ever lost. The line is no `role="alert"`: WooCommerce's account script moves focus onto
	 * the first one, which draws the focus ring round the words; the block's script takes the visitor to the field instead.
	 *
	 * @param string $html WooCommerce's rendered output.
	 * @return string
	 */
	public static function apply( string $html ): string {
		$lost = '';
		foreach ( self::$lines as $field => $words ) {
			$id    = $field . '-error';
			$line  = '<span class="sgs-account__reset-error sgs-account__reset-error--field" id="' . \esc_attr( $id ) . '">' . \wc_kses_notice( $words ) . '</span>';
			$count = 0;
			$quoted = preg_quote( $field, '#' );
			$out   = preg_replace_callback(
				'#<input\b[^>]*\bid="' . $quoted . '"[^>]*>|<(select|textarea)\b[^>]*\bid="' . $quoted . '"[^>]*>.*?</\1>#s',
				static function ( array $m ) use ( $line, $id ): string {
					$tag = strtok( $m[0], '>' ) . '>';
					return self::point( $tag, $id ) . substr( $m[0], strlen( $tag ) ) . $line;
				},
				$html,
				1,
				$count
			);
			if ( is_string( $out ) && 1 === $count ) {
				$html = $out;
			} elseif ( function_exists( 'wc_print_notice' ) ) {
				$lost .= \wc_print_notice( $words, 'error', array(), true );
			}
		}
		self::$lines = array();
		return $lost . $html;
	}

	/**
	 * Mark a field's opening tag as wrong and described by its line.
	 *
	 * @param string $tag Opening tag.
	 * @param string $id  The line's id.
	 */
	private static function point( string $tag, string $id ): string {
		return (string) preg_replace_callback( '#\s*/?>$#', static fn( array $m ): string => ' aria-invalid="true"' . $m[0], \sgs_account_add_describedby( $tag, $id ), 1 );
	}

	/**
	 * Which field a queued error is about, and the words to print there.
	 *
	 * @param string $text The notice.
	 * @param array  $data The notice's data (WooCommerce names the field of a required one).
	 * @return array{0:string,1:string} Field id ('' = about no single field) and words.
	 */
	private static function place( string $text, array $data ): array {
		// phpcs:disable WordPress.WP.I18n.TextDomainMismatch, WordPress.WP.I18n.MissingArgDomain, WordPress.WP.I18n.MissingTranslatorsComment -- WooCommerce's and WordPress's own texts, matched as they print.
		$plain = self::plain( $text );
		$id    = \sanitize_text_field( (string) ( $data['id'] ?? '' ) );
		if ( '' !== $id ) {
			$required = preg_match( self::pattern( \__( '%s is a required field.', 'woocommerce' ) ), $plain, $m ) ? $m[1] : '';
			return array( $id, '' !== $required ? self::required_words( self::lower( $required ) ) : self::trim_prefix( $text ) );
		}
		if ( null !== self::$sign_in && self::$sign_in['text'] === $plain ) {
			$empty = self::plain( \__( '<strong>Error:</strong> The password field is empty.' ) );
			return array( self::$sign_in['field'], $empty === $plain ? self::required_words( self::names()['password'] ) : self::trim_prefix( $text ) );
		}
		$names = self::names();
		$type  = 'shipping' === (string) \get_query_var( 'edit-address' ) ? 'shipping' : 'billing';
		$email = \is_user_logged_in() ? 'account_email' : 'reg_email';
		// WooCommerce's text => field, and the block's own words for it (null keeps WooCommerce's).
		$table = array(
			array( \__( 'Username is required.', 'woocommerce' ), 'username', self::email_words() ),
			array( \__( '<strong>Error:</strong> The password field is empty.' ), 'password', self::required_words( $names['password'] ) ),
			array( \__( 'Enter a username or email address.', 'woocommerce' ), 'user_login', self::email_words() ),
			array( \__( 'Invalid username or email.', 'woocommerce' ), 'user_login', null ),
			array( \__( 'Please provide a valid email address.', 'woocommerce' ), $email, self::email_words() ),
			array( \__( 'This email address is already registered.', 'woocommerce' ), 'account_email', null ),
			array( \__( 'An account is already registered with that username. Please choose another.', 'woocommerce' ), 'reg_username', null ),
			array( \__( 'An account is already registered with %s. Please log in or use a different email address.', 'woocommerce' ), 'reg_email', null ),
			array( \__( 'Please provide a valid account username.', 'woocommerce' ), 'reg_username', null ),
			array( \__( 'Please create a password for your account.', 'woocommerce' ), 'reg_password', self::required_words( $names['reg_password'] ) ),
			array( \__( 'Please fill out all password fields.', 'woocommerce' ), 'password_current', self::required_words( $names['password_current'] ) ),
			array( \__( 'Please enter your current password.', 'woocommerce' ), 'password_current', self::required_words( $names['password_current'] ) ),
			array( \__( 'Your current password is incorrect.', 'woocommerce' ), 'password_current', null ),
			array( \__( 'Please enter your password.', 'woocommerce' ), 'password_1', self::required_words( $names['password_1'] ) ),
			array( \__( 'Please re-enter your password.', 'woocommerce' ), 'password_2', self::required_words( $names['password_2'] ) ),
			array( \__( 'New passwords do not match.', 'woocommerce' ), 'password_2', Account_Strings::text( 'passwordMismatch', \__( 'New passwords do not match.', 'woocommerce' ) ) ),
			array( \__( 'Passwords do not match.', 'woocommerce' ), 'password_2', Account_Strings::text( 'passwordMismatch', \__( 'Passwords do not match.', 'woocommerce' ) ) ),
			array( \__( 'Please enter a valid postcode / ZIP.', 'woocommerce' ), $type . '_postcode', null ),
			array( \__( 'Please enter a valid Eircode.', 'woocommerce' ), $type . '_postcode', null ),
			array( \__( '%s is not a valid phone number.', 'woocommerce' ), $type . '_phone', null ),
			array( \__( '%s is not a valid email address.', 'woocommerce' ), $type . '_email', null ),
		);
		// phpcs:enable WordPress.WP.I18n.TextDomainMismatch, WordPress.WP.I18n.MissingArgDomain, WordPress.WP.I18n.MissingTranslatorsComment
		foreach ( $table as list( $original, $field, $words ) ) {
			if ( preg_match( self::pattern( $original ), $plain ) ) {
				return array( $field, $words ?? self::trim_prefix( $text ) );
			}
		}
		return array( '', '' );
	}

	/**
	 * A whole-text pattern of a message, its %s standing for any words.
	 *
	 * @param string $original Message template.
	 */
	private static function pattern( string $original ): string {
		return '#^' . str_replace( '%s', '(.+?)', preg_quote( self::plain( $original ), '#' ) ) . '$#u';
	}

	/**
	 * A notice as words alone, without the "Error:" that starts some.
	 *
	 * @param string $text Notice HTML.
	 */
	private static function plain( string $text ): string {
		return trim( (string) preg_replace( '/\s+/u', ' ', html_entity_decode( \wp_strip_all_tags( self::trim_prefix( $text ) ), ENT_QUOTES, 'UTF-8' ) ) );
	}

	/**
	 * Drop the bold "Error:" some messages start with: the line's place and colour say it.
	 *
	 * @param string $text Notice HTML.
	 */
	private static function trim_prefix( string $text ): string {
		return (string) preg_replace( '#^\s*<strong>[^<]*:\s*</strong>\s*#u', '', $text );
	}

	/**
	 * First letter small, for a label inside a sentence.
	 *
	 * @param string $label Field label.
	 */
	private static function lower( string $label ): string {
		return function_exists( 'mb_strtolower' ) ? mb_strtolower( mb_substr( $label, 0, 1 ) ) . mb_substr( $label, 1 ) : lcfirst( $label );
	}

	/** The words under an email box that is empty or holds no address. */
	private static function email_words(): string {
		return Account_Strings::text( 'errorEmail', \__( 'Enter an email address like name@example.com', 'sgs-blocks' ) );
	}

	/**
	 * The words under an empty box.
	 *
	 * @param string $field The field's name in a sentence.
	 */
	private static function required_words( string $field ): string {
		/* translators: {field} is the name of a form field, such as "first name". */
		return str_replace( '{field}', $field, Account_Strings::text( 'errorRequired', \__( 'Enter your {field}', 'sgs-blocks' ) ) );
	}

	/**
	 * The password boxes' names in a sentence: their labels can be whole phrases ("Type it again").
	 *
	 * @return array<string,string>
	 */
	private static function names(): array {
		return array(
			'password'         => \__( 'password', 'sgs-blocks' ),
			'reg_password'     => \__( 'password', 'sgs-blocks' ),
			'password_current' => \__( 'current password', 'sgs-blocks' ),
			'password_1'       => \__( 'new password', 'sgs-blocks' ),
			'password_2'       => \__( 'new password again', 'sgs-blocks' ),
		);
	}
}
