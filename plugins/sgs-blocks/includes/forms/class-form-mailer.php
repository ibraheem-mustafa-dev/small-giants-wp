<?php
/**
 * Form_Mailer — sends the owner notification and optional submitter
 * confirmation for a stored form submission (Spec 04, unified-email plan
 * phase 4; Spec 43 FR-43-4 for the choice-flow email-capture terminal).
 *
 * The one place `Form_Processor::process()` and `Choice_Flow_Submit::handle()`
 * reach for email — both already store the submission and (optionally) fire
 * the N8N automation webhook; this class is the `wp_mail()` notification path
 * itself, routed entirely through `SGS\Blocks\Mail\Sgs_Mailer::send()` so
 * header-injection defences and the shared template live in one place.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

use SGS\Blocks\Mail\Sgs_Mailer;

/**
 * Class Form_Mailer
 */
final class Form_Mailer {

	/**
	 * Field keys never shown in the owner notification table or on the
	 * submissions screen, and never considered when looking for the submitter's own email address.
	 */
	public const INTERNAL_KEYS = array( 'sgs_hp', 'honeypot', 'nonce', 'flowref', 'tags' );

	/**
	 * Most bytes of files one notification carries. Email encoding adds about a third, and common mailboxes refuse a
	 * message over 25 MB; larger files stay on the site and the email says so.
	 */
	private const MAX_ATTACHED_BYTES = 15 * MB_IN_BYTES;

	/**
	 * Send the owner notification and, when enabled, the submitter's
	 * confirmation email, for one stored submission.
	 *
	 * @param string $form_id        Form identifier (used in the owner subject
	 *                               when $form_name is blank).
	 * @param string $form_name      Human-readable form name, or ''.
	 * @param array  $fields         Already-sanitised submitted field data
	 *                               (the same array Form_Processor stores).
	 * @param array  $email_settings 'notifyEmail', 'confirmationEmail',
	 *                               'confirmationSubject', 'confirmationMessage'.
	 * @param array  $submission     Optional. 'labels' (Form_Submission_Labels::for_form()), 'files' (the files that
	 *                               arrived, each with 'id', 'name' and 'size') and 'submission_id' (0 when the form
	 *                               does not store its submissions).
	 */
	public static function send_notifications( string $form_id, string $form_name, array $fields, array $email_settings, array $submission = array() ): void {
		$submitter_email = self::extract_submitter_email( $fields );

		self::send_owner_notification( $form_id, $form_name, $fields, $email_settings, $submitter_email, $submission );

		if ( ! empty( $email_settings['confirmationEmail'] ) && '' !== $submitter_email ) {
			self::send_confirmation( $submitter_email, $email_settings );
		}
	}

	/**
	 * Email the site owner every submitted field, with the files attached and a link to the submission on the site.
	 *
	 * If the message with files is refused, it is sent again without them: the enquiry itself must never be lost to an
	 * oversized or blocked attachment.
	 *
	 * @param string $form_id         Form identifier.
	 * @param string $form_name       Human-readable form name, or ''.
	 * @param array  $fields          Sanitised submitted field data.
	 * @param array  $email_settings  Reads 'notifyEmail'.
	 * @param string $submitter_email A valid submitter email, or '' — used as Reply-To.
	 * @param array  $submission      See send_notifications().
	 */
	private static function send_owner_notification( string $form_id, string $form_name, array $fields, array $email_settings, string $submitter_email, array $submission ): void {
		$to = Sgs_Mailer::owner_recipient( (string) ( $email_settings['notifyEmail'] ?? '' ) );

		if ( '' === $to ) {
			return;
		}

		$label = '' !== trim( $form_name ) ? $form_name : $form_id;
		/* translators: %s: form name or identifier. */
		$subject = sprintf( __( 'New form submission: %s', 'sgs-blocks' ), $label );

		list( $html_rows, $text_lines ) = self::render_fields( $fields, (array) ( $submission['labels'] ?? array() ) );

		$table = '<table role="presentation" style="width:100%;border-collapse:collapse;">' . $html_rows . '</table>';
		$text  = implode( "\n", $text_lines );
		$files = self::files_to_attach( (array) ( $submission['files'] ?? array() ) );

		$args = array();
		if ( '' !== $submitter_email ) {
			$args['reply_to'] = $submitter_email;
		}

		$send = static function ( array $files ) use ( $to, $subject, $table, $text, $args, $submission ): bool {
			list( $extra_html, $extra_text ) = self::render_files_and_link( $files, (int) ( $submission['submission_id'] ?? 0 ) );
			if ( array() !== $files['attached'] ) {
				$args['attachments'] = $files['attached'];
			}
			return Sgs_Mailer::send( $to, $subject, $subject, $table . $extra_html, $text . $extra_text, $args );
		};

		if ( ! $send( $files ) && array() !== $files['attached'] ) {
			$send(
				array(
					'attached' => array(),
					'left'     => array_merge( array_keys( $files['attached'] ), $files['left'] ),
				)
			);
		}
	}

	/**
	 * Split the submitted files into those the email carries and those left on the site.
	 *
	 * @param array $files Files, each with 'id' and 'name'.
	 * @return array{attached: array<string, string>, left: string[]} Paths keyed by the visitor's own file name (the
	 *                     stored name is random), and the names of the files too large to send or missing.
	 */
	private static function files_to_attach( array $files ): array {
		$attached = array();
		$left     = array();
		$total    = 0;

		foreach ( $files as $file ) {
			$name = (string) $file['name'];
			$path = (string) get_attached_file( (int) $file['id'] );
			$size = '' !== $path && is_readable( $path ) ? (int) filesize( $path ) : 0;

			if ( 0 === $size || $total + $size > self::MAX_ATTACHED_BYTES ) {
				$left[] = $name;
				continue;
			}

			// Two files of one name: the second becomes "2-cv.pdf", so neither replaces the other.
			$unique = $name;
			for ( $n = 2; isset( $attached[ $unique ] ); $n++ ) {
				$unique = $n . '-' . $name;
			}
			$attached[ $unique ] = $path;
			$total              += $size;
		}

		return array(
			'attached' => $attached,
			'left'     => $left,
		);
	}

	/**
	 * The lines under the answers: which files are attached, which are not, and where to open the submission.
	 *
	 * @param array $files         files_to_attach() result.
	 * @param int   $submission_id Submission ID, or 0 when it is not stored.
	 * @return array{0: string, 1: string} [html, text].
	 */
	private static function render_files_and_link( array $files, int $submission_id ): array {
		$lines = array();
		if ( array() !== $files['attached'] ) {
			/* translators: %s: file names. */
			$lines[] = sprintf( __( 'Attached: %s', 'sgs-blocks' ), implode( ', ', array_keys( $files['attached'] ) ) );
		}
		if ( array() !== $files['left'] ) {
			$lines[] = $submission_id
				/* translators: %s: file names. */
				? sprintf( __( 'Not attached, open it on the website: %s', 'sgs-blocks' ), implode( ', ', $files['left'] ) )
				/* translators: %s: file names. */
				: sprintf( __( 'Could not be attached: %s', 'sgs-blocks' ), implode( ', ', $files['left'] ) );
		}

		$html = '';
		$text = '';
		foreach ( $lines as $line ) {
			$html .= '<p>' . esc_html( $line ) . '</p>';
			$text .= "\n\n" . $line;
		}

		if ( $submission_id ) {
			$url   = Form_Submissions_Admin::entry_url( $submission_id );
			$link  = __( 'Open this submission on the website', 'sgs-blocks' );
			$html .= '<p><a href="' . esc_url( $url ) . '">' . esc_html( $link ) . '</a></p>';
			$text .= "\n\n" . $link . ': ' . $url;
		}

		return array( $html, $text );
	}

	/**
	 * Email the submitter a confirmation of their submission.
	 *
	 * @param string $to             The submitter's own (already-validated) email.
	 * @param array  $email_settings Reads 'confirmationSubject', 'confirmationMessage'.
	 */
	private static function send_confirmation( string $to, array $email_settings ): void {
		$subject = trim( (string) ( $email_settings['confirmationSubject'] ?? '' ) );
		if ( '' === $subject ) {
			$subject = __( 'Thanks for your submission', 'sgs-blocks' );
		}

		$message = trim( (string) ( $email_settings['confirmationMessage'] ?? '' ) );
		if ( '' === $message ) {
			$message = __( "Thank you — we've received your submission and will be in touch shortly.", 'sgs-blocks' );
		}

		$html_body = wpautop( esc_html( $message ) );
		$text_body = $message;

		Sgs_Mailer::send( $to, $subject, $subject, $html_body, $text_body, array() );
	}

	/**
	 * The first field whose key contains 'email' and whose value survives
	 * `is_email()` — never the raw value. `$fields` has already been through
	 * `Form_Processor::sanitise_fields()`, which blanks any email-named value
	 * holding a line break (sanitize_email() alone would rebuild
	 * "a@b.com\nBcc: x@y.com" as the valid-looking "a@b.comBccxy.com"); this
	 * method re-validates instead of trusting that upstream pass.
	 *
	 * @param array $fields Sanitised submitted field data.
	 * @return string A validated email address, or ''.
	 */
	public static function extract_submitter_email( array $fields ): string {
		foreach ( $fields as $key => $value ) {
			if ( ! is_string( $key ) || false === strpos( $key, 'email' ) || ! is_scalar( $value ) ) {
				continue;
			}

			$candidate = (string) $value;
			if ( 1 === preg_match( '/[\r\n]/', $candidate ) ) {
				continue;
			}

			$candidate = sanitize_email( $candidate );
			if ( '' !== $candidate && is_email( $candidate ) ) {
				return $candidate;
			}
		}

		return '';
	}

	/**
	 * Build the owner notification's HTML table rows and plain-text lines —
	 * every submitted field except `INTERNAL_KEYS`, each value escaped.
	 *
	 * @param array $fields Sanitised submitted field data.
	 * @param array $labels The form's own labels (Form_Submission_Labels::for_form()).
	 * @return array{0:string,1:string[]} [html_rows, text_lines].
	 */
	private static function render_fields( array $fields, array $labels ): array {
		$html_rows  = '';
		$text_lines = array();

		foreach ( $fields as $key => $value ) {
			if ( ! is_string( $key ) || in_array( $key, self::INTERNAL_KEYS, true ) ) {
				continue;
			}

			$label      = Form_Submission_Labels::label( $key, $labels );
			$value_text = Form_Submission_Labels::value_text( $key, $value, $labels );

			if ( '' === $value_text ) {
				continue;
			}

			$html_rows .= '<tr>'
				. '<td style="padding:6px 12px;border-bottom:1px solid #e5e5e5;font-weight:bold;vertical-align:top;">' . esc_html( $label ) . '</td>'
				. '<td style="padding:6px 12px;border-bottom:1px solid #e5e5e5;white-space:pre-wrap;">' . esc_html( $value_text ) . '</td>'
				. '</tr>';

			$text_lines[] = $label . ': ' . $value_text;
		}

		return array( $html_rows, $text_lines );
	}
}
