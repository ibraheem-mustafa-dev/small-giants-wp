<?php
/**
 * Process form submissions and store in database.
 *
 * Handles sanitisation, database storage, the owner/confirmation emails (via
 * {@see Form_Mailer}) and the optional N8N automation webhook, for all SGS
 * form submissions.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

class Form_Processor {

	/**
	 * Process a form submission.
	 *
	 * @param string $form_id        Unique form identifier.
	 * @param array  $fields         Form field data (unsanitised).
	 * @param array  $file_ids       Attachment IDs from uploads (default empty).
	 * @param bool   $store          Whether to store in the database (default true).
	 * @param array  $email_settings Optional. 'notifyEmail', 'confirmationEmail',
	 *                               'confirmationSubject', 'confirmationMessage' —
	 *                               read from the submitting form's own block attrs
	 *                               (Spec 04, unified-email plan phase 4). Empty
	 *                               array sends the owner notification with every
	 *                               default and no confirmation.
	 * @param string $form_name      Optional. Human-readable form name for the
	 *                               owner notification subject; falls back to
	 *                               $form_id when blank.
	 * @return array|WP_Error   Success array with submission_id, or WP_Error on failure.
	 */
	public static function process( string $form_id, array $fields, array $file_ids = [], bool $store = true, array $email_settings = [], string $form_name = '' ) {
		global $wpdb;

		// Sanitise all field data.
		$sanitised_fields = self::sanitise_fields( $fields );

		// Prepare file data.
		$files_data = self::prepare_files_data( $file_ids );

		$submission_id = 0;

		// Only store in database if the form owner enabled it.
		if ( $store ) {
			// Collect request metadata.
			$ip_address = self::get_client_ip();
			$user_agent = self::get_user_agent();
			$user_id    = get_current_user_id() ?: null;

			$table_name = $wpdb->prefix . 'sgs_form_submissions';

			$inserted = $wpdb->insert(
				$table_name,
				[
					'form_id'        => sanitize_key( $form_id ),
					'data'           => wp_json_encode( $sanitised_fields ),
					'files'          => $files_data ? wp_json_encode( $files_data ) : null,
					'payment_status' => 'none',
					'ip_address'     => $ip_address,
					'user_agent'     => $user_agent,
					'user_id'        => $user_id,
					'status'         => 'new',
					'created_at'     => current_time( 'mysql' ),
				],
				[
					'%s', // form_id
					'%s', // data
					'%s', // files
					'%s', // payment_status
					'%s', // ip_address
					'%s', // user_agent
					'%d', // user_id
					'%s', // status
					'%s', // created_at
				]
			);

			if ( false === $inserted ) {
				return new \WP_Error( 'db_insert_failed', __( 'Failed to save form submission.', 'sgs-blocks' ) );
			}

			$submission_id = $wpdb->insert_id;
		}

		Form_Submission_Store::claim_files( wp_list_pluck( (array) $files_data, 'id' ), (int) $submission_id );

		// Fire N8N webhook (optional automation event — never the notification
		// path; see send_webhook()'s own docblock) — always, regardless of
		// storage setting.
		self::send_webhook( $form_id, $submission_id, $sanitised_fields, $files_data );

		// The owner notification (and, when enabled, the submitter's
		// confirmation) — the one wp_mail() notification path (Spec 04,
		// unified-email plan phase 4).
		Form_Mailer::send_notifications(
			$form_id,
			$form_name,
			$sanitised_fields,
			$email_settings,
			[
				'labels'        => Form_Submission_Labels::for_form( $form_id ),
				'files'         => (array) $files_data,
				'submission_id' => (int) $submission_id,
			]
		);

		return [
			'success'       => true,
			'submission_id' => $submission_id,
		];
	}

	/**
	 * Sanitise form field data.
	 *
	 * @param array $fields Raw field data.
	 * @return array Sanitised fields.
	 */
	private static function sanitise_fields( array $fields ): array {
		$sanitised = [];

		foreach ( $fields as $key => $value ) {
			$sanitised_key = sanitize_key( $key );

			if ( is_array( $value ) ) {
				$sanitised[ $sanitised_key ] = array_map( 'sanitize_text_field', $value );
			} elseif ( false !== strpos( $key, 'email' ) ) {
				// A line break means a tampered address: sanitize_email() would delete the
				// break and rebuild a different valid-looking address (a@b.comBccxy.com),
				// which the confirmation email would then be sent to.
				$sanitised[ $sanitised_key ] = 1 === preg_match( '/[\r\n]/', (string) $value ) ? '' : sanitize_email( $value );
			} elseif ( false !== strpos( $key, 'url' ) || false !== strpos( $key, 'website' ) ) {
				$sanitised[ $sanitised_key ] = esc_url_raw( $value );
			} else {
				$sanitised[ $sanitised_key ] = sanitize_text_field( $value );
			}
		}

		return $sanitised;
	}

	/**
	 * Prepare file data for JSON storage.
	 *
	 * Deliberately never includes a URL. Uploads are stored in a private,
	 * non-web-servable directory (`Form_Upload::resolve_private_dir()`) —
	 * the only way to reach one is `Form_Download`'s capability + nonce
	 * gated handler, which needs only the attachment `id`. Baking a public
	 * `url` in here would (a) be dead/404 once storage moved private, and
	 * (b) leak into the N8N webhook payload sent to a third party by
	 * `send_webhook()` below.
	 *
	 * @param array $file_ids Attachment post IDs.
	 * @return array|null File data with id, name, size — or null.
	 */
	private static function prepare_files_data( array $file_ids ): ?array {
		if ( empty( $file_ids ) ) {
			return null;
		}

		$files = [];

		foreach ( array_unique( array_map( 'absint', $file_ids ) ) as $file_id ) {

			// Only accept attachments that Form_Upload itself created —
			// this is user-supplied input (fileIds from the REST request),
			// so without this check a submission could reference any
			// attachment ID on the site and have it treated as one of its
			// own files (and later be offered for admin download).
			// A file already taken by another submission or an order is
			// refused too: deleting this submission would delete it.
			if ( ! Form_Submission_Store::file_is_free( $file_id ) ) {
				continue;
			}

			$file_path  = get_attached_file( $file_id );
			$file_name  = Form_Upload::original_name( $file_id );
			$file_size  = $file_path && file_exists( $file_path ) ? filesize( $file_path ) : 0;

			$files[] = [
				'id'   => $file_id,
				'name' => $file_name,
				'size' => $file_size,
			];
		}

		return ! empty( $files ) ? $files : null;
	}

	/**
	 * Get client IP address.
	 *
	 * Uses REMOTE_ADDR only — X-Forwarded-For is trivially spoofable.
	 *
	 * @return string Validated client IP address, or 0.0.0.0 if unavailable.
	 */
	private static function get_client_ip(): string {
		$ip = ! empty( $_SERVER['REMOTE_ADDR'] )
			? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) )
			: '';

		$ip = filter_var( $ip, FILTER_VALIDATE_IP );

		return $ip ?: '0.0.0.0';
	}

	/**
	 * Get user agent string.
	 *
	 * @return string User agent (max 500 chars).
	 */
	private static function get_user_agent(): string {
		$user_agent = ! empty( $_SERVER['HTTP_USER_AGENT'] )
			? sanitize_text_field( wp_unslash( $_SERVER['HTTP_USER_AGENT'] ) )
			: '';

		return substr( $user_agent, 0, 500 );
	}

	/**
	 * Send submission data to N8N webhook.
	 *
	 * This is now an OPTIONAL automation event only (CRM rows, Slack, custom
	 * follow-ups) — never the notification path. The owner notification and
	 * the submitter's confirmation email go through {@see Form_Mailer::send_notifications()}
	 * (Spec 04, unified-email plan phase 4), which every SGS email now uses.
	 * A site with no `sgs_n8n_webhook_url` set simply never fires this method's
	 * request; the mail path above always runs regardless.
	 *
	 * Reads the webhook URL from the `sgs_n8n_webhook_url` option (server-side
	 * only — never exposed in block attributes or the REST API).
	 *
	 * Uses wp_safe_remote_post() to prevent SSRF attacks against internal networks.
	 * Fire-and-forget: uses blocking => false so it doesn't delay the response.
	 *
	 * @param string $form_id       Form identifier.
	 * @param int    $submission_id Database submission ID.
	 * @param array  $fields        Sanitised field data.
	 * @param array  $files         File data (or null).
	 */
	private static function send_webhook( string $form_id, int $submission_id, array $fields, ?array $files ): void {
		$webhook_url = get_option( 'sgs_n8n_webhook_url', '' );

		/**
		 * Filter the N8N webhook URL for a specific form.
		 *
		 * @param string $url     Webhook URL from options.
		 * @param string $form_id Form identifier.
		 */
		$webhook_url = apply_filters( 'sgs_form_webhook_url', $webhook_url, $form_id );

		if ( empty( $webhook_url ) ) {
			return;
		}

		// Validate URL scheme — only HTTPS allowed.
		if ( 'https' !== wp_parse_url( $webhook_url, PHP_URL_SCHEME ) ) {
			return;
		}

		$payload = [
			'form_id'       => $form_id,
			'submission_id' => $submission_id,
			'submitted_at'  => gmdate( 'c' ), // ISO 8601 format.
			'site_url'      => get_site_url(),
			'fields'        => $fields,
			'files'         => $files,
		];

		// wp_safe_remote_post blocks requests to internal/private IP ranges.
		wp_safe_remote_post(
			$webhook_url,
			[
				'body'     => wp_json_encode( $payload ),
				'headers'  => [ 'Content-Type' => 'application/json' ],
				'blocking' => false,
				'timeout'  => 0.01,
			]
		);
	}
}
