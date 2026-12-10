<?php
/**
 * Standalone runner for `SGS\Blocks\Trustpilot\Trustpilot_Sync::sanitise_settings()` when the
 * sync records its own result.
 *
 * The settings page registers sanitise_settings() as the Settings API sanitiser of
 * `sgs_trustpilot_sync_settings`, and WordPress runs that sanitiser inside every update_option()
 * of the option in an admin request. The sync's own write (last-sync time, status, message) must
 * pass through it unchanged: run as a form submission it puts back the old last-sync fields and
 * encrypts the stored token a second time. The stubbed update_option() below runs the registered
 * sanitiser the way WordPress does. Covers:
 *   - a form save stores the token encrypted once;
 *   - a recorded sync failure keeps its status and message, and the token still decrypts;
 *   - NEGATIVE CONTROL: the same write made without the sync's flag (the old code path) loses
 *     the status and double-encrypts the token, proving the checks can go red.
 *
 * Plain PHP, no PHPUnit. Exits non-zero on any failure.
 *   php plugins/sgs-blocks/tests/php/run-trustpilot-settings-sanitiser-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// CLI test harness (not shipped code).
// phpcs:disable

namespace {

	if ( ! defined( 'ABSPATH' ) ) {
		define( 'ABSPATH', __DIR__ . '/' );
	}
	if ( ! defined( 'HOUR_IN_SECONDS' ) ) {
		define( 'HOUR_IN_SECONDS', 3600 );
	}

	$GLOBALS['tp_options']    = array();
	$GLOBALS['tp_sanitisers'] = array();

	function get_option( $key, $fallback = false ) {
		return array_key_exists( $key, $GLOBALS['tp_options'] ) ? $GLOBALS['tp_options'][ $key ] : $fallback;
	}
	function update_option( $key, $value, $autoload = null ): bool {
		if ( isset( $GLOBALS['tp_sanitisers'][ $key ] ) ) {
			$value = call_user_func( $GLOBALS['tp_sanitisers'][ $key ], $value );
		}
		$GLOBALS['tp_options'][ $key ] = $value;
		return true;
	}
	function wp_salt( $scheme = 'auth' ): string {
		return 'test-salt';
	}
	function esc_url_raw( $url, $protocols = null ): string {
		return (string) $url;
	}
	function sanitize_text_field( $value ): string {
		return trim( strip_tags( (string) $value ) );
	}
	function add_settings_error( ...$args ): void {}
	function __( $text, $domain = '' ) {
		return $text;
	}
	function wp_next_scheduled( $hook ) {
		return false;
	}
	function wp_unschedule_event( ...$args ): void {}
	function wp_schedule_event( ...$args ): void {}

	class WP_Error {
		public function __construct( public string $code = '', public string $message = '' ) {}
	}
}

namespace SGS\Blocks\Trustpilot {

	require_once __DIR__ . '/../../includes/trustpilot/class-trustpilot-cron.php';
	require_once __DIR__ . '/../../includes/trustpilot/class-trustpilot-sync.php';

	$failures = 0;
	$check    = static function ( bool $ok, string $label ) use ( &$failures ): void {
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . PHP_EOL;
		if ( ! $ok ) {
			++$failures;
		}
	};

	$key = Trustpilot_Sync::OPTION_KEY;
	// What register_setting() wires in an admin request.
	$GLOBALS['tp_sanitisers'][ $key ] = array( Trustpilot_Sync::class, 'sanitise_settings' );

	// 1. A form save stores the token encrypted once.
	\update_option(
		$key,
		array(
			'business_url'     => 'https://uk.trustpilot.com/review/example.com',
			'auto_sync'        => 'off',
			'browser_provider' => 'custom',
			'custom_endpoint'  => 'https://browser.example.com',
			'custom_token'     => 'secret-token',
		)
	);
	$check( 'secret-token' === Trustpilot_Sync::decrypt( Trustpilot_Sync::get_settings()['custom_token'] ), 'form save stores the token encrypted once' );

	// 2. A recorded sync failure, with the sanitiser still registered.
	$record = new \ReflectionMethod( Trustpilot_Sync::class, 'record_failure' );
	$record->invoke( null, 'fetch_failed', 'Could not reach Trustpilot.' );
	$after = Trustpilot_Sync::get_settings();
	$check( 'error' === $after['last_sync_status'], 'recorded sync keeps its status' );
	$check( 'Could not reach Trustpilot.' === $after['last_sync_message'], 'recorded sync keeps its message' );
	$check( $after['last_sync_time'] > 0, 'recorded sync keeps its time' );
	$check( 'secret-token' === Trustpilot_Sync::decrypt( $after['custom_token'] ), 'token still decrypts after a recorded sync' );
	$check( 'https://uk.trustpilot.com/review/example.com' === $after['business_url'], 'business URL unchanged by a recorded sync' );

	// 3. NEGATIVE CONTROL: the same write without the sync's flag (the old update_last_sync()).
	$settings                      = Trustpilot_Sync::get_settings();
	$settings['last_sync_status']  = 'success';
	$settings['last_sync_message'] = 'Synced.';
	\update_option( $key, $settings );
	$naive = Trustpilot_Sync::get_settings();
	$check( 'success' !== $naive['last_sync_status'], 'negative control: an unflagged write loses the status' );
	$check( 'secret-token' !== Trustpilot_Sync::decrypt( $naive['custom_token'] ), 'negative control: an unflagged write double-encrypts the token' );

	echo PHP_EOL . ( 0 === $failures ? 'All checks passed.' : "{$failures} check(s) failed." ) . PHP_EOL;
	exit( 0 === $failures ? 0 : 1 );
}
