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

use SGS\Blocks\Mail\Sgs_Email_Design;
use SGS\Blocks\Mail\Sgs_Email_Parts;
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

	/** A form's email settings (`sgs/form` attributes) with the value each has when it was never set. */
	private const SETTINGS = array(
		'notifyEmail'              => '',
		'notifySubject'            => '',
		'notifyIntro'              => '',
		'confirmationEmail'        => false,
		'confirmationSubject'      => '',
		'confirmationHeading'      => '',
		'confirmationMessage'      => '',
		'confirmationAnswers'      => false,
		'confirmationAnswersTitle' => '',
		'confirmationButtonText'   => '',
		'confirmationButtonUrl'    => '',
	);

	/**
	 * The email settings among a form's attributes, each in its own type.
	 *
	 * @param array $attributes `sgs/form` attributes.
	 * @return array<string, string|bool>
	 */
	public static function settings_from( array $attributes ): array {
		$settings = array();
		foreach ( self::SETTINGS as $key => $unset ) {
			$value            = $attributes[ $key ] ?? $unset;
			$settings[ $key ] = is_bool( $unset ) ? (bool) $value : ( is_scalar( $value ) ? (string) $value : '' );
		}
		return $settings;
	}

	/**
	 * Send the owner notification and, when enabled, the submitter's
	 * confirmation email, for one stored submission.
	 *
	 * @param string $form_id        Form identifier.
	 * @param string $form_name      Human-readable form name, or '' for the saved form's title.
	 * @param array  $fields         Already-sanitised submitted field data
	 *                               (the same array Form_Processor stores).
	 * @param array  $email_settings settings_from() result.
	 * @param array  $submission     Optional. 'labels' (Form_Submission_Labels::for_form()), 'files' (the files that
	 *                               arrived, each with 'id', 'name' and 'size') and 'submission_id' (0 when the form
	 *                               does not store its submissions).
	 */
	public static function send_notifications( string $form_id, string $form_name, array $fields, array $email_settings, array $submission = array() ): void {
		$email_settings  = self::settings_from( $email_settings );
		$form_name       = '' !== trim( $form_name ) ? $form_name : Form_Submission_Store::form_name( $form_id );
		$labels          = (array) ( $submission['labels'] ?? array() );
		$submitter_email = self::extract_submitter_email( $fields );
		$owner           = Sgs_Mailer::owner_recipient( $email_settings['notifyEmail'] );

		self::send_owner_notification( $owner, $form_name, $fields, $labels, $email_settings, $submitter_email, $submission );

		if ( $email_settings['confirmationEmail'] && '' !== $submitter_email ) {
			$mail = self::confirmation( $form_name, $fields, $labels, $email_settings );
			// A reply goes to the people who read the form, not to the mailbox that sends the site's email.
			Sgs_Mailer::send( $submitter_email, $mail['subject'], $mail['heading'], $mail['html'], $mail['text'], self::mail_args( $mail, $owner ) );
		}
	}

	/**
	 * Email the site owner every submitted field, with the files attached and a link to the submission on the site.
	 *
	 * If the message with files is refused, it is sent again without them: the enquiry itself must never be lost to an
	 * oversized or blocked attachment.
	 *
	 * @param string $to              Recipient, or '' when the site has none.
	 * @param string $form_name       Human-readable form name.
	 * @param array  $fields          Sanitised submitted field data.
	 * @param array  $labels          The form's own labels.
	 * @param array  $email_settings  settings_from() result.
	 * @param string $submitter_email A valid submitter email, or '', used as Reply-To.
	 * @param array  $submission      See send_notifications().
	 */
	private static function send_owner_notification( string $to, string $form_name, array $fields, array $labels, array $email_settings, string $submitter_email, array $submission ): void {
		if ( '' === $to ) {
			return;
		}

		$files         = self::files_to_attach( (array) ( $submission['files'] ?? array() ) );
		$submission_id = (int) ( $submission['submission_id'] ?? 0 );

		$send = static function ( array $files ) use ( $to, $form_name, $fields, $labels, $email_settings, $submitter_email, $submission_id ): bool {
			$mail = self::owner_notification( $form_name, $fields, $labels, $email_settings, $files, $submission_id );
			$args = self::mail_args( $mail, $submitter_email );
			if ( array() !== $files['attached'] ) {
				$args['attachments'] = $files['attached'];
			}
			return Sgs_Mailer::send( $to, $mail['subject'], $mail['heading'], $mail['html'], $mail['text'], $args );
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
	 * Sgs_Mailer arguments for a built email.
	 *
	 * @param array  $mail     owner_notification() or confirmation() result.
	 * @param string $reply_to Address replies go to, or ''.
	 * @return array
	 */
	private static function mail_args( array $mail, string $reply_to ): array {
		return array_filter(
			array(
				'reply_to'  => $reply_to,
				'preheader' => $mail['preheader'],
			),
			'strlen'
		);
	}

	/**
	 * Build the email the site owner gets. Sends nothing: the preview on SGS > Emails shows the same email.
	 *
	 * @param string     $form_name     Human-readable form name.
	 * @param array      $fields        Sanitised submitted field data.
	 * @param array      $labels        The form's own labels.
	 * @param array      $settings      settings_from() result.
	 * @param array      $files         files_to_attach() result.
	 * @param int        $submission_id Submission ID, or 0 when it is not stored.
	 * @param array|null $design        Email design to use in place of the saved one.
	 * @return array{subject: string, heading: string, html: string, text: string, preheader: string}
	 */
	public static function owner_notification( string $form_name, array $fields, array $labels, array $settings, array $files, int $submission_id, ?array $design = null ): array {
		$design = $design ?? Sgs_Email_Design::current();
		$person = Form_Submissions_Admin::sender( $fields );
		$rows   = self::answer_rows( $fields, $labels );

		/* translators: %s: form name. */
		$subject = '' !== trim( $settings['notifySubject'] ) ? self::fill( $settings['notifySubject'], $form_name, $fields ) : sprintf( __( 'New form submission: %s', 'sgs-blocks' ), $form_name );
		$intro   = self::fill( $settings['notifyIntro'], $form_name, $fields );

		list( $files_html, $files_text, $link, $url ) = self::render_files_and_link( $files, $submission_id );

		$html  = Sgs_Email_Parts::paragraphs( $intro );
		$html .= Sgs_Email_Parts::answers( $rows, $design );
		$html .= $files_html . Sgs_Email_Parts::button( $link, $url, $design );

		$text  = '' !== $intro ? $intro . "\n\n" : '';
		$text .= self::answer_text( $rows ) . $files_text;
		$text .= '' !== $url ? "\n\n" . $link . ': ' . $url : '';

		return array(
			'subject'   => $subject,
			'heading'   => $subject,
			'html'      => $html,
			'text'      => $text,
			/* translators: %s: the person's name or email address. */
			'preheader' => sprintf( __( 'From %s', 'sgs-blocks' ), $person['name'] ),
		);
	}

	/**
	 * Build the email the person who filled in the form gets. Sends nothing.
	 *
	 * @param string     $form_name Human-readable form name.
	 * @param array      $fields    Sanitised submitted field data.
	 * @param array      $labels    The form's own labels.
	 * @param array      $settings  settings_from() result.
	 * @param array|null $design    Email design to use in place of the saved one.
	 * @return array{subject: string, heading: string, html: string, text: string, preheader: string}
	 */
	public static function confirmation( string $form_name, array $fields, array $labels, array $settings, ?array $design = null ): array {
		$design  = $design ?? Sgs_Email_Design::current();
		$subject = self::fill( '' !== trim( $settings['confirmationSubject'] ) ? $settings['confirmationSubject'] : __( 'Thanks for your submission', 'sgs-blocks' ), $form_name, $fields );
		$heading = '' !== trim( $settings['confirmationHeading'] ) ? self::fill( $settings['confirmationHeading'], $form_name, $fields ) : $subject;
		$message = self::fill( '' !== trim( $settings['confirmationMessage'] ) ? $settings['confirmationMessage'] : __( "Thank you. We've received your submission and will be in touch shortly.", 'sgs-blocks' ), $form_name, $fields );

		$html = Sgs_Email_Parts::paragraphs( $message );
		$text = $message;

		if ( $settings['confirmationAnswers'] ) {
			$rows  = self::answer_rows( $fields, $labels );
			$title = '' !== trim( $settings['confirmationAnswersTitle'] ) ? self::fill( $settings['confirmationAnswersTitle'], $form_name, $fields ) : __( 'What you sent us', 'sgs-blocks' );
			$html .= '<p style="margin:0;"><strong>' . esc_html( $title ) . '</strong></p>' . Sgs_Email_Parts::answers( $rows, $design );
			$text .= "\n\n" . $title . "\n\n" . self::answer_text( $rows );
		}

		$url    = trim( $settings['confirmationButtonUrl'] );
		$url    = esc_url_raw( preg_match( '#^/(?!/)#', $url ) ? home_url( $url ) : $url, array( 'https', 'http' ) ); // An email has no site for a path to start from.
		$button = Sgs_Email_Parts::button( $settings['confirmationButtonText'], $url, $design );
		if ( '' !== $button ) {
			$html .= $button;
			$text .= "\n\n" . $settings['confirmationButtonText'] . ': ' . $url;
		}

		return array(
			'subject'   => $subject,
			'heading'   => $heading,
			'html'      => $html,
			'text'      => $text,
			'preheader' => (string) strtok( $message, "\r\n" ),
		);
	}

	/**
	 * Put the submission's own details into a form's email wording.
	 *
	 * `{first_name}` is letters only and short. The confirmation goes to whatever address was typed in, so a longer or
	 * freer value would let a stranger send their own words, or a link, from the site's mailbox.
	 *
	 * @param string $text      Wording with `{first_name}`, `{form_name}` or `{site_name}` in it.
	 * @param string $form_name Human-readable form name.
	 * @param array  $fields    Sanitised submitted field data.
	 * @return string Plain text.
	 */
	private static function fill( string $text, string $form_name, array $fields ): string {
		$person = Form_Submissions_Admin::sender( $fields );
		$first  = false === strpos( $person['name'], '@' ) ? (string) strtok( $person['name'], ' ' ) : '';
		$first  = 1 === preg_match( "/^[\\p{L}\\p{M}'’-]{1,30}$/u", $first ) ? $first : __( 'there', 'sgs-blocks' );
		if ( $person['name'] === __( 'Anonymous', 'sgs-blocks' ) ) {
			$first = __( 'there', 'sgs-blocks' );
		}
		return strtr(
			trim( $text ),
			array(
				'{first_name}' => $first,
				'{form_name}'  => $form_name,
				'{site_name}'  => html_entity_decode( (string) get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' ),
			)
		);
	}

	/**
	 * Whether the owner's email can hold every file that arrived.
	 *
	 * @param array $files Files, each with 'id' and 'name'.
	 * @return bool
	 */
	public static function email_carries_all( array $files ): bool {
		return array() === self::files_to_attach( $files )['left'];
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
	 * @return array{0: string, 1: string, 2: string, 3: string} [html, text, link words, link address].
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

		$text = '';
		foreach ( $lines as $line ) {
			$text .= "\n\n" . $line;
		}

		return array(
			Sgs_Email_Parts::paragraphs( $text ),
			$text,
			$submission_id ? __( 'Open this submission on the website', 'sgs-blocks' ) : '',
			$submission_id ? Form_Submissions_Admin::entry_url( $submission_id ) : '',
		);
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
	 * Every answer as a label and a value, in the form's own words, `INTERNAL_KEYS` and empty answers left out.
	 *
	 * @param array $fields Sanitised submitted field data.
	 * @param array $labels The form's own labels (Form_Submission_Labels::for_form()).
	 * @return array<int, array{0: string, 1: string}> Plain text.
	 */
	private static function answer_rows( array $fields, array $labels ): array {
		$rows = array();
		foreach ( $fields as $key => $value ) {
			if ( ! is_string( $key ) || in_array( $key, self::INTERNAL_KEYS, true ) ) {
				continue;
			}
			$text = Form_Submission_Labels::value_text( $key, $value, $labels );
			if ( '' !== $text ) {
				$rows[] = array( Form_Submission_Labels::label( $key, $labels ), $text );
			}
		}
		return $rows;
	}

	/**
	 * Answers for the plain-text part of an email.
	 *
	 * @param array<int, array{0: string, 1: string}> $rows answer_rows() result.
	 * @return string
	 */
	private static function answer_text( array $rows ): string {
		return implode( "\n", array_map( static fn( array $row ): string => $row[0] . ': ' . $row[1], $rows ) );
	}
}
