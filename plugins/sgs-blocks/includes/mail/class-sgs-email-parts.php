<?php
/**
 * SGS Email Parts — the pieces an email's body is built from: paragraphs, a button, a list of answers.
 *
 * Styles are inline, because several email apps drop a `<style>` block; the class names let the frame
 * (templates/email.php) recolour the same pieces for dark mode where an app allows it.
 *
 * @package SGS\Blocks\Mail
 */

namespace SGS\Blocks\Mail;

defined( 'ABSPATH' ) || exit;

/** Builds email body HTML. Every value passed in is escaped here. */
final class Sgs_Email_Parts {

	/**
	 * Plain text as paragraphs: a blank line starts a new one, a single break stays a break.
	 *
	 * @param  string $text Plain text.
	 * @return string
	 */
	public static function paragraphs( string $text ): string {
		$html = '';
		foreach ( (array) \preg_split( '/\R\s*\R/', \trim( $text ) ) as $paragraph ) {
			if ( '' !== \trim( (string) $paragraph ) ) {
				$html .= '<p style="margin:0 0 16px;">' . \nl2br( \esc_html( \trim( (string) $paragraph ) ), false ) . '</p>';
			}
		}
		return $html;
	}

	/**
	 * A button. Built on a table cell, which Outlook on Windows draws as a button too.
	 *
	 * @param  string $label  Button text.
	 * @param  string $url    Address.
	 * @param  array  $design {@see Sgs_Email_Design::current()}.
	 * @return string '' when the label or the address is missing.
	 */
	public static function button( string $label, string $url, array $design ): string {
		$url = \esc_url( $url );
		if ( '' === \trim( $label ) || '' === $url ) {
			return '';
		}
		$cell = "background-color:{$design['accent']};border-radius:{$design['button_radius']};";
		$link = "display:inline-block;padding:13px 26px;font-family:{$design['body_font']};font-size:16px;line-height:20px;font-weight:{$design['button_weight']};color:{$design['on_accent']};text-decoration:none;border-radius:{$design['button_radius']};";
		return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td class="sgs-e-button" bgcolor="' . \esc_attr( $design['accent'] ) . '" style="' . \esc_attr( $cell ) . '">'
			. '<a class="sgs-e-button-link" href="' . $url . '" style="' . \esc_attr( $link ) . '">' . \esc_html( $label ) . '</a></td></tr></table>';
	}

	/**
	 * Questions with their answers under them, so a long one never squeezes into a narrow column on a phone.
	 *
	 * @param  array<int, array{0: string, 1: string}> $rows   Label and value pairs.
	 * @param  array                                   $design {@see Sgs_Email_Design::current()}.
	 * @return string '' when there are none.
	 */
	public static function answers( array $rows, array $design ): string {
		$html = '';
		foreach ( $rows as $row ) {
			$html .= '<tr><td class="sgs-e-line" style="' . \esc_attr( "padding:12px 0;border-bottom:1px solid {$design['line']};" ) . '">'
				. '<span class="sgs-e-muted" style="' . \esc_attr( "display:block;font-size:13px;line-height:1.4;color:{$design['muted']};" ) . '">' . \esc_html( $row[0] ) . '</span>'
				. '<span class="sgs-e-text" style="' . \esc_attr( "display:block;font-size:16px;line-height:1.5;color:{$design['text']};word-break:break-word;" ) . '">' . \nl2br( \esc_html( $row[1] ), false ) . '</span>'
				. '</td></tr>';
		}
		return '' === $html ? '' : '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 24px;border-collapse:collapse;">' . $html . '</table>';
	}
}
