<?php
/**
 * Public form submission REST handler.
 *
 * Owns the POST /sgs-forms/v1/submit callback chain: honeypot,
 * payload validation, login requirement, rate limiting, and dispatch
 * to Form_Processor.
 *
 * Validation runs BEFORE the login check so anonymous callers always
 * see a 401 for login-gated forms regardless of payload shape — a 400
 * leak would otherwise let attackers enumerate which forms require
 * authentication.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * Public form submission REST handler.
 */
class Form_REST_Submission {

	/**
	 * Handle form submission request.
	 *
	 * Guard order (do not reorder without security review):
	 *   1. Honeypot trap     — return fake 200.
	 *   2. Form-config fetch — CPT-linked forms (Spec 42 Phase 1) read requireLogin,
	 *                          rateLimit and storeSubmissions straight from the published `sgs_form` post's
	 *                          own first `sgs/form` block at any depth (durable,
	 *                          cache-independent);
	 *                          unlinked forms fall through to the existing transient
	 *                          lookup. Both sources refuse 503 if unresolvable (FR-42-0
	 *                          — never guess requireLogin true or false when the config
	 *                          is missing).
	 *   3. validate_fields() — 400/413 on malformed payload; 400 for a file without its own token.
	 *   4. Require-login     — 401 when form is login-gated.
	 *   5. check_rate_limit  — 429 when IP quota exceeded.
	 *   6. Form_Processor::process().
	 *
	 * @param \WP_REST_Request $request REST API request.
	 * @return \WP_REST_Response|\WP_Error Response with submission ID or error.
	 */
	public static function handle_submit( \WP_REST_Request $request ) {
		$form_id           = $request->get_param( 'formId' );
		$fields            = $request->get_param( 'fields' );
		$file_ids          = $request->get_param( 'fileIds' );
		$file_tokens       = (array) $request->get_param( 'fileTokens' );
		$honeypot          = $request->get_param( 'honeypot' );

		// 1. Honeypot (bot trap) — return fake success, never reveal the trap.
		if ( ! empty( $honeypot ) ) {
			return new \WP_REST_Response(
				[
					'success' => true,
					'message' => __( 'Form submitted successfully.', 'sgs-blocks' ),
				],
				200
			);
		}

		// 2. Resolve form configuration.
		//
		// 2a. CPT-linked forms (Spec 42 Phase 1): `formId` is a `sgs_form` post
		// slug. When it resolves to a published post, requireLogin/rateLimit are
		// read directly from that post's `sgs/form` block attrs — a durable
		// source that does not depend on render.php having run or any transient
		// still being warm. If the post's content no longer contains an
		// `sgs/form` block of its own at any depth (e.g. hand-edited into
		// something else), refuse the submission outright using the same
		// FR-42-0 discipline as the legacy path below — never guess requireLogin
		// true or false.
		$cpt_form_post = null;

		if ( class_exists( '\SGS\Blocks\Sgs_Block_CPTs' ) ) {
			$cpt_form_post = \SGS\Blocks\Sgs_Block_CPTs::resolve_form( (string) $form_id );
		}

		if ( null === $cpt_form_post ) {
			// 2b. Legacy / unlinked forms — retrieve cached form configuration
			// (set by render.php, lives 24 hours).
			// FR-42-0: a page-cache layer (e.g. LiteSpeed on the canary) can serve a page
			// without re-running render.php, so this transient can be cold even for a
			// real, valid form. Refuse the submission outright rather than guessing
			// requireLogin true or false — a silent default-false here was a live
			// fail-open security defect (a login-gated form became anonymously
			// submittable with no error, no log line, nothing).
			$form_config = get_transient( 'sgs_form_config_' . sanitize_key( $form_id ) );

			if ( ! is_array( $form_config ) ) {
				return new \WP_Error(
					'form_config_unavailable',
					__( 'This form could not be submitted right now. Please try again shortly.', 'sgs-blocks' ),
					[ 'status' => 503 ]
				);
			}

			$require_login     = (bool) ( $form_config['requireLogin'] ?? false );
			$store_submissions = (bool) ( $form_config['storeSubmissions'] ?? true );
			$rate_limit_max    = absint( $form_config['rateLimit'] ?? 5 );
			$resolved_name     = (string) ( $form_config['formName'] ?? '' );
			$email_settings    = Form_Mailer::settings_from( $form_config );
		} else {
			// The post's own first form: the same block render.php names with the post's slug.
			$form_block = self::find_own_form( \parse_blocks( $cpt_form_post->post_content ), (string) $cpt_form_post->post_name );

			if ( null === $form_block ) {
				return new \WP_Error(
					'form_config_unavailable',
					__( 'This form could not be submitted right now. Please try again shortly.', 'sgs-blocks' ),
					[ 'status' => 503 ]
				);
			}

			$require_login     = (bool) ( $form_block['attrs']['requireLogin'] ?? false );
			$store_submissions = (bool) ( $form_block['attrs']['storeSubmissions'] ?? true );
			$rate_limit_max    = absint( $form_block['attrs']['rateLimit'] ?? 5 );
			$resolved_name     = (string) ( $form_block['attrs']['formName'] ?? '' );
			$email_settings    = Form_Mailer::settings_from( (array) ( $form_block['attrs'] ?? array() ) );
		}

		// 3. Schema-level payload validation runs BEFORE the login check so a
		// 400 response cannot be used to probe whether a form requires login.
		// Cheap structural checks; no DB / cache hits.
		$fields_check = self::validate_fields( $fields );

		if ( is_wp_error( $fields_check ) ) {
			return $fields_check;
		}

		// A file that is not proved to be this visitor's own is refused out loud, never dropped quietly: they would
		// believe it had been sent.
		if ( ! Form_Upload::tokens_match( (array) $file_ids, $file_tokens ) ) {
			return new \WP_Error(
				'file_not_recognised',
				__( 'Your file could not be attached. Please refresh the page, choose it again and send the form.', 'sgs-blocks' ),
				[ 'status' => 400 ]
			);
		}

		// 4. Enforce login requirement when the form editor has enabled it.
		if ( $require_login && ! is_user_logged_in() ) {
			return new \WP_Error(
				'login_required',
				__( 'You must be logged in to submit this form.', 'sgs-blocks' ),
				[ 'status' => 401 ]
			);
		}

		// 5. Rate limiting: configurable per-form, defaulting to 5 per IP per hour.
		$rate_limit_check = self::check_rate_limit( $form_id, $rate_limit_max );

		if ( is_wp_error( $rate_limit_check ) ) {
			return $rate_limit_check;
		}

		// 6. Process the submission.
		$result = Form_Processor::process( $form_id, $fields, $file_ids, $store_submissions, $email_settings, $resolved_name );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return new \WP_REST_Response(
			[
				'success'      => true,
				'message'      => __( 'Form submitted successfully.', 'sgs-blocks' ),
				'submissionId' => $result['submission_id'],
			],
			200
		);
	}

	/**
	 * Validate submitted field payload shape before processing.
	 *
	 * Schema-level guard run BEFORE Form_Processor::sanitise_fields().
	 * Rejects payloads that are structurally malformed (non-array, oversized,
	 * unsafe field keys) so the processor only ever sees a well-formed array.
	 *
	 * Per-field type coercion and trimming continue to live in
	 * Form_Processor::sanitise_fields(); this method is the boundary check.
	 *
	 * @param mixed $fields Raw fields parameter from the REST request.
	 * @return true|\WP_Error True if the payload passes shape validation, WP_Error otherwise.
	 */
	public static function validate_fields( $fields ) {
		if ( ! is_array( $fields ) ) {
			return new \WP_Error(
				'invalid_fields',
				__( 'Submitted fields must be an array.', 'sgs-blocks' ),
				[ 'status' => 400 ]
			);
		}

		// Cap total field count to prevent payload-bloat denial-of-service.
		if ( count( $fields ) > 100 ) {
			return new \WP_Error(
				'too_many_fields',
				__( 'Too many fields submitted.', 'sgs-blocks' ),
				[ 'status' => 413 ]
			);
		}

		foreach ( $fields as $key => $value ) {
			// Field keys must be non-empty strings matching the safe-key pattern.
			if ( ! is_string( $key ) || '' === $key || ! preg_match( '/^[A-Za-z0-9_\-]{1,64}$/', $key ) ) {
				return new \WP_Error(
					'invalid_field_key',
					__( 'One or more field names are invalid.', 'sgs-blocks' ),
					[ 'status' => 400 ]
				);
			}

			// Reject deeply nested structures — fields are flat strings, arrays of strings, or scalars.
			if ( is_array( $value ) ) {
				foreach ( $value as $sub ) {
					if ( is_array( $sub ) || is_object( $sub ) ) {
						return new \WP_Error(
							'invalid_field_value',
							__( 'Field values must be flat scalars or arrays of scalars.', 'sgs-blocks' ),
							[ 'status' => 400 ]
						);
					}
				}
			} elseif ( is_object( $value ) ) {
				return new \WP_Error(
					'invalid_field_value',
					__( 'Field values must be scalars or arrays of scalars.', 'sgs-blocks' ),
					[ 'status' => 400 ]
				);
			}
		}

		return true;
	}

	/**
	 * Check rate limit for form actions.
	 *
	 * Submissions: 5 per IP per form per hour (or per-form override).
	 * Uploads:     10 per IP per hour (caller passes 'upload').
	 *
	 * @param string $form_id Form identifier (or 'upload' for file uploads).
	 * @param int    $max     Maximum allowed actions (default 5).
	 * @return true|\WP_Error True if allowed, WP_Error if rate limit exceeded.
	 */
	public static function check_rate_limit( string $form_id, int $max = 5 ) {
		$ip = self::get_client_ip();

		// Upload endpoint uses a higher limit.
		if ( 'upload' === $form_id ) {
			$max = 10;
		}

		// Generate transient key (MD5 to avoid special chars).
		$transient_key = 'sgs_form_rate_' . md5( $ip . $form_id );

		// Get current action count.
		$count = get_transient( $transient_key );

		if ( false === $count ) {
			// First action in this hour.
			set_transient( $transient_key, 1, HOUR_IN_SECONDS );
			return true;
		}

		if ( $count >= $max ) {
			return new \WP_Error(
				'rate_limit_exceeded',
				__( 'Too many submissions. Please try again later.', 'sgs-blocks' ),
				[ 'status' => 429 ]
			);
		}

		// Increment counter.
		set_transient( $transient_key, $count + 1, HOUR_IN_SECONDS );

		return true;
	}

	/**
	 * Get client IP address.
	 *
	 * Uses REMOTE_ADDR only — X-Forwarded-For is trivially spoofable and
	 * would let an attacker bypass rate limiting by rotating header values.
	 *
	 * @return string Validated client IP address, or 0.0.0.0 if unavailable.
	 */
	public static function get_client_ip(): string {
		$ip = ! empty( $_SERVER['REMOTE_ADDR'] )
			? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) )
			: '';

		$ip = filter_var( $ip, FILTER_VALIDATE_IP );

		return $ip ?: '0.0.0.0';
	}

	/**
	 * The first sgs/form block, however deeply a box holds it, that is not a link to a different saved form: the block
	 * render.php names with the saved form's slug (src/blocks/form/render.php).
	 *
	 * @param array  $blocks Parsed blocks.
	 * @param string $slug   The saved form's slug.
	 * @return array|null The block, or null when the post holds no form of its own.
	 */
	public static function find_own_form( array $blocks, string $slug ): ?array {
		foreach ( $blocks as $block ) {
			if ( 'sgs/form' === $block['blockName'] ) {
				$target = (string) ( $block['attrs']['formId'] ?? '' );
				if ( empty( $block['attrs']['formIsLinked'] ) || '' === $target || $slug === $target ) {
					return $block;
				}
			}
			$found = self::find_own_form( $block['innerBlocks'] ?? array(), $slug );
			if ( null !== $found ) {
				return $found;
			}
		}
		return null;
	}
}
