<?php
/**
 * The consent record: proof that a visitor said yes, and to which wording.
 *
 * A row holds a random reference, the choice, the wording's version and the time: never a name, an email or an IP address. The
 * reference also sits in the visitor's own browser, so a withdrawal joins up with its consent. Someone who only
 * ever rejects is not recorded.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * The table, the public endpoint that writes to it, and its clean-up.
 */
class Log {

	const DB_VERSION      = '2';
	const DB_OPTION       = 'sgs_consent_db_version';
	const WORDINGS_OPTION = 'sgs_consent_wordings';
	const CRON            = 'sgs_consent_purge_log';
	const KEEP_MONTHS     = 12;
	const PER_NETWORK     = 250;
	const PER_DAY         = 5000;

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_action( 'init', array( __CLASS__, 'maybe_install' ) );
		add_action( 'rest_api_init', array( __CLASS__, 'routes' ) );
		add_action( self::CRON, array( __CLASS__, 'purge' ) );
	}

	/**
	 * The table name.
	 *
	 * @return string
	 */
	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . 'sgs_consent_log';
	}

	/**
	 * Creates the table when this version's is missing (a deploy replaces files without an activation).
	 *
	 * @return void
	 */
	public static function maybe_install(): void {
		if ( self::DB_VERSION !== get_option( self::DB_OPTION ) ) {
			self::install();
		}
	}

	/**
	 * Creates or updates the table and schedules the daily clean-up.
	 *
	 * @return void
	 */
	public static function install(): void {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';
		$table = self::table();
		dbDelta(
			"CREATE TABLE {$table} (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			reference char(36) NOT NULL,
			statistics tinyint(1) NOT NULL DEFAULT 0,
			marketing tinyint(1) NOT NULL DEFAULT 0,
			embedded tinyint(1) NOT NULL DEFAULT 0,
			wording char(12) NOT NULL,
			created_gmt datetime NOT NULL,
			PRIMARY KEY  (id),
			KEY reference (reference),
			KEY created_gmt (created_gmt)
			) {$wpdb->get_charset_collate()};"
		);
		update_option( self::DB_OPTION, self::DB_VERSION );
		if ( ! wp_next_scheduled( self::CRON ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', self::CRON );
		}
	}

	/**
	 * Stops the clean-up when the plugin is switched off; the next install() puts it back.
	 *
	 * @return void
	 */
	public static function unschedule(): void {
		wp_clear_scheduled_hook( self::CRON );
		delete_option( self::DB_OPTION );
	}

	/**
	 * Deletes records older than the keeping time. A choice lasts six months, so its record outlives it by six more.
	 *
	 * @return void
	 */
	public static function purge(): void {
		global $wpdb;
		$before = gmdate( 'Y-m-d H:i:s', strtotime( '-' . self::KEEP_MONTHS . ' months' ) );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- The plugin's own table.
		$wpdb->query( $wpdb->prepare( 'DELETE FROM %i WHERE created_gmt < %s', self::table(), $before ) );
	}

	/**
	 * The short version of the wording shown now, keeping a copy of each wording ever shown so a record can be matched
	 * to the words the visitor read.
	 *
	 * @return string Twelve hex characters.
	 */
	public static function wording_version(): string {
		$wording  = Settings::wording();
		$version  = substr( md5( (string) wp_json_encode( $wording ) ), 0, 12 );
		$wordings = self::wordings();
		if ( ! isset( $wordings[ $version ] ) ) {
			$wordings[ $version ] = array(
				'first_shown' => gmdate( 'Y-m-d H:i:s' ),
				'words'       => trim( $wording['heading'] . ' ' . implode( ' ', $wording['texts'] ) . ' ' . $wording['promise'] ),
			);
			update_option( self::WORDINGS_OPTION, $wordings, false );
		}
		return $version;
	}

	/**
	 * Every wording shown so far, by version.
	 *
	 * @return array<string,array{first_shown:string,words:string}>
	 */
	public static function wordings(): array {
		$wordings = get_option( self::WORDINGS_OPTION, array() );
		return is_array( $wordings ) ? $wordings : array();
	}

	/**
	 * The endpoint the banner posts to. It is public and carries no nonce, because a page cache would serve an expired
	 * one; the checks in `write()` stand in for it, and it can only ever add a row.
	 *
	 * @return void
	 */
	public static function routes(): void {
		register_rest_route(
			'sgs-consent/v1',
			'/log',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'write' ),
				'permission_callback' => array( __CLASS__, 'is_same_site' ),
				'args'                => array(
					'reference'  => array(
						'required' => true,
						'type'     => 'string',
						'pattern'  => '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
					),
					'wording'    => array(
						'required' => true,
						'type'     => 'string',
						'pattern'  => '^[0-9a-f]{12}$',
					),
					'statistics' => array(
						'required' => true,
						'type'     => 'boolean',
					),
					'marketing'  => array(
						'required' => true,
						'type'     => 'boolean',
					),
					// Not required: a cached page's older script does not send it.
					'embedded'   => array(
						'type'    => 'boolean',
						'default' => false,
					),
				),
			)
		);
	}

	/**
	 * Refuses a post that another website's page sent.
	 *
	 * @return bool
	 */
	public static function is_same_site(): bool {
		$origin = isset( $_SERVER['HTTP_ORIGIN'] ) ? esc_url_raw( wp_unslash( $_SERVER['HTTP_ORIGIN'] ) ) : '';
		return '' !== $origin && wp_parse_url( $origin, PHP_URL_HOST ) === wp_parse_url( home_url(), PHP_URL_HOST );
	}

	/**
	 * Adds one record.
	 *
	 * @param \WP_REST_Request $request The banner's post.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function write( \WP_REST_Request $request ) {
		global $wpdb;
		if ( ! isset( self::wordings()[ $request['wording'] ] ) ) {
			return new \WP_Error( 'sgs_consent_wording', __( 'Unknown wording.', 'sgs-consent' ), array( 'status' => 400 ) );
		}
		if ( self::is_flooded() ) {
			return new \WP_Error( 'sgs_consent_busy', __( 'Too many requests.', 'sgs-consent' ), array( 'status' => 429 ) );
		}
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery -- The plugin's own table.
		$saved = $wpdb->insert(
			self::table(),
			array(
				'reference'   => $request['reference'],
				'statistics'  => (int) $request['statistics'],
				'marketing'   => (int) $request['marketing'],
				'embedded'    => (int) $request['embedded'],
				'wording'     => $request['wording'],
				'created_gmt' => gmdate( 'Y-m-d H:i:s' ),
			),
			array( '%s', '%d', '%d', '%d', '%s', '%s' )
		);
		if ( ! $saved ) {
			return new \WP_Error( 'sgs_consent_save', __( 'The choice could not be recorded.', 'sgs-consent' ), array( 'status' => 500 ) );
		}
		return new \WP_REST_Response( array( 'saved' => true ), 201 );
	}

	/**
	 * Whether the whole site, or one visitor's network, has sent more in a day than real visitors would. A refused post
	 * counts towards neither limit, so one sender cannot use up the day for everyone else. The network (an address
	 * without its last part) is only ever held as a salted hash that expires within a day.
	 *
	 * @return bool
	 */
	private static function is_flooded(): bool {
		$address = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';
		$today   = gmdate( 'Ymd' );
		$limits  = array(
			'sgs_consent_d_' . $today => self::PER_DAY,
			'sgs_consent_a_' . substr( wp_hash( wp_privacy_anonymize_ip( $address ) . $today ), 0, 20 ) => self::PER_NETWORK,
		);
		$counts  = array();
		foreach ( $limits as $key => $most ) {
			$counts[ $key ] = (int) get_transient( $key );
			if ( $counts[ $key ] >= $most ) {
				return true;
			}
		}
		foreach ( $counts as $key => $count ) {
			set_transient( $key, $count + 1, DAY_IN_SECONDS );
		}
		return false;
	}

	/**
	 * How many records there are and when the newest was made.
	 *
	 * @return array{total:int,latest:string}
	 */
	public static function summary(): array {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- The plugin's own table, read on its settings page.
		$row = $wpdb->get_row( $wpdb->prepare( 'SELECT COUNT(*) AS total, MAX(created_gmt) AS latest FROM %i', self::table() ) );
		return array(
			'total'  => (int) ( $row->total ?? 0 ),
			'latest' => (string) ( $row->latest ?? '' ),
		);
	}

	/**
	 * A page of records, oldest first, for the download.
	 *
	 * @param int $after Last id already read.
	 * @param int $limit Page size.
	 * @return array<int,object>
	 */
	public static function rows( int $after, int $limit ): array {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- The plugin's own table, read for a download.
		return (array) $wpdb->get_results( $wpdb->prepare( 'SELECT * FROM %i WHERE id > %d ORDER BY id LIMIT %d', self::table(), $after, $limit ) );
	}
}
