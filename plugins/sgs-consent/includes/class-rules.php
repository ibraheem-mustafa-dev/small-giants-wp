<?php
/**
 * The owner's decision for each outside service: its category, and whether it waits for the visitor's yes.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * One option, `key => array( 'category' => …, 'hold' => … )`. A key with no entry has had no decision and is never held.
 * A `cookie:<name>` key only says which category deletes that cookie.
 */
class Rules {

	const OPTION = 'sgs_consent_rules';

	/**
	 * Every saved decision.
	 *
	 * @return array<string,array{category:string,hold:bool}>
	 */
	public static function all(): array {
		$saved = get_option( self::OPTION, array() );
		return is_array( $saved ) ? self::sanitise( $saved ) : array();
	}

	/**
	 * The services held back, each with the category that releases it.
	 *
	 * @return array<string,string>
	 */
	public static function held(): array {
		$held = array();
		foreach ( self::all() as $key => $rule ) {
			if ( $rule['hold'] ) {
				$held[ $key ] = $rule['category'];
			}
		}
		return $held;
	}

	/**
	 * Keeps only well-formed decisions. A needed service, or a cookie, cannot be held back.
	 *
	 * @param mixed $input Submitted or stored decisions.
	 * @return array<string,array{category:string,hold:bool}>
	 */
	public static function sanitise( $input ): array {
		$clean   = array();
		$allowed = array_merge( array( Services::NEEDED ), Services::ASKABLE );
		foreach ( is_array( $input ) ? $input : array() as $key => $rule ) {
			$key      = (string) $key;
			$category = is_array( $rule ) ? (string) ( $rule['category'] ?? '' ) : '';
			if ( ! preg_match( '/^(host:|cookie:)?[A-Za-z0-9_.\-]{1,120}$/', $key ) || ! in_array( $category, $allowed, true ) ) {
				continue;
			}
			$clean[ $key ] = array(
				'category' => $category,
				'hold'     => ! empty( $rule['hold'] ) && Services::NEEDED !== $category && 0 !== strpos( $key, 'cookie:' ),
			);
		}
		return $clean;
	}

	/**
	 * The cookie names to delete when a category is refused: those of its held services, and those the owner filed there.
	 *
	 * @return array<string,string[]>
	 */
	public static function cookie_names(): array {
		$names = array();
		foreach ( self::all() as $key => $rule ) {
			if ( Services::NEEDED === $rule['category'] ) {
				continue;
			}
			$cookies = array();
			if ( 0 === strpos( $key, 'cookie:' ) ) {
				$cookies = array( substr( $key, 7 ) );
			} elseif ( $rule['hold'] ) {
				$cookies = (array) ( Services::known()[ $key ]['cookies'] ?? array() );
			}
			if ( $cookies ) {
				$names[ $rule['category'] ] = array_merge( $names[ $rule['category'] ] ?? array(), $cookies );
			}
		}
		return $names;
	}
}
