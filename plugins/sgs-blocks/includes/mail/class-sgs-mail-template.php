<?php
/**
 * SGS Mail Template — wraps an email body in the shared visual shell.
 *
 * Uses WooCommerce's own `emails/email-header.php`, `email-footer.php` and
 * `WC_Email::style_inline()` when WooCommerce is active, so every email a
 * client site sends looks alike. Falls back to `templates/email.php` (a
 * self-contained, inline-CSS table layout) when WooCommerce is not active.
 *
 * WC template signature verified against WooCommerce trunk (10.7.0,
 * `plugins/woocommerce/templates/emails/email-header.php` /
 * `email-footer.php`, fetched 2026-09-26): both templates accept an
 * `email_heading` string and an `email` object (nullable — only used for the
 * `woocommerce_email_footer_text` filter's second argument), and both echo
 * their markup rather than returning it, so the call site must buffer with
 * `ob_start()`. `WC_Email::style_inline( $content )` is an instance method
 * that inlines CSS only for `text/html` / `multipart/alternative` content
 * types (verified against `includes/emails/class-wc-email.php`); a bare
 * `new WC_Email()` defaults to `text/html`.
 *
 * TRUST BOUNDARY: `$html` is trusted, pre-escaped caller HTML — this class
 * does not escape it. Every caller of {@see self::wrap()} must escape its own
 * dynamic values before building `$html`.
 *
 * @package SGS\Blocks\Mail
 * @since   1.0.0
 */

namespace SGS\Blocks\Mail;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-email-site-tokens.php';
require_once __DIR__ . '/class-sgs-email-design.php';
require_once __DIR__ . '/class-sgs-email-parts.php';

/**
 * Class Sgs_Mail_Template
 *
 * Public static API for wrapping email bodies in the shared template.
 */
final class Sgs_Mail_Template {

	/**
	 * Wrap a heading and an HTML body in the shared email template.
	 *
	 * @param  string $heading Heading text (already CR/LF-stripped by the caller).
	 * @param  string $html    Trusted, pre-escaped HTML body.
	 * @param  array  $args    Optional. 'preheader' (the grey line an inbox shows after the subject), 'design' (choices
	 *                         to use in place of the saved ones) and 'scheme' ('light' or 'dark', to show one version
	 *                         whatever the reader's device asks for); the last two are for the preview on SGS > Emails.
	 * @return string Complete HTML document.
	 */
	public static function wrap( string $heading, string $html, array $args = array() ): string {
		return self::woocommerce_available()
			? self::wrap_woocommerce( $heading, $html )
			: self::wrap_native( $heading, $html, $args );
	}

	/**
	 * Whether WooCommerce's email classes and templates are available.
	 *
	 * @return bool
	 */
	public static function woocommerce_available(): bool {
		return \function_exists( 'WC' ) && \class_exists( 'WC_Email' );
	}

	/**
	 * Build the wrapped email using WooCommerce's own header/footer templates
	 * and its `style_inline()` CSS inliner.
	 *
	 * @param  string $heading Heading text.
	 * @param  string $html    Trusted HTML body.
	 * @return string Complete, CSS-inlined HTML document.
	 */
	private static function wrap_woocommerce( string $heading, string $html ): string {
		\ob_start();
		\wc_get_template(
			'emails/email-header.php',
			array(
				'email_heading' => $heading,
				'email'         => null,
			)
		);
		echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted, caller-escaped HTML; see class docblock.
		\wc_get_template( 'emails/email-footer.php', array( 'email' => null ) );
		$document = (string) \ob_get_clean();

		$email = new \WC_Email();
		return (string) $email->style_inline( $document );
	}

	/**
	 * Build the wrapped email using the SGS non-WooCommerce template.
	 *
	 * @param  string $heading Heading text.
	 * @param  string $html    Trusted HTML body.
	 * @param  array  $args    See {@see self::wrap()}.
	 * @return string Complete HTML document.
	 */
	private static function wrap_native( string $heading, string $html, array $args ): string { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter -- read by templates/email.php, which inherits this method's local scope.
		$site_name      = \html_entity_decode( (string) \get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' );
		$design         = Sgs_Email_Design::current( $args['design'] ?? null );
		$preheader      = (string) ( $args['preheader'] ?? '' );
		$preview_scheme = (string) ( $args['scheme'] ?? '' );
		$contact        = $design['show_contact'] ? self::contact_lines() : array();
		$social         = $design['show_social'] ? self::social_links() : array();

		\ob_start();
		include __DIR__ . '/templates/email.php';
		return (string) \ob_get_clean();
	}

	/**
	 * The site's contact details for the footer, from SGS > Site Info.
	 *
	 * @return array<int, array{text: string, url: string}>
	 */
	private static function contact_lines(): array {
		$lines = array();
		if ( \class_exists( '\SGS\Blocks\Sgs_Site_Info' ) ) {
			$address = (string) \SGS\Blocks\Sgs_Site_Info::get( 'address', '' );
			$address = \trim( (string) \preg_replace( array( '/<br\s*\/?>\s*/i', '/[\s,]*\R\s*/' ), array( "\n", ', ' ), \trim( $address ) ) );
			if ( '' !== $address ) {
				$lines[] = array(
					'text' => \html_entity_decode( \wp_strip_all_tags( $address ), ENT_QUOTES, 'UTF-8' ),
					'url'  => '',
				);
			}
			$phone = (string) \SGS\Blocks\Sgs_Site_Info::get( 'phone', '' );
			if ( '' !== $phone ) {
				$lines[] = array(
					'text' => $phone,
					'url'  => 'tel:' . \preg_replace( '/[^0-9+]/', '', $phone ),
				);
			}
			$email = \sanitize_email( (string) \SGS\Blocks\Sgs_Site_Info::get( 'email', '' ) );
			if ( '' !== $email ) {
				$lines[] = array(
					'text' => $email,
					'url'  => 'mailto:' . $email,
				);
			}
		}
		$home    = \home_url();
		$lines[] = array(
			'text' => (string) \preg_replace( '#^https?://#', '', $home ),
			'url'  => $home,
		);
		return $lines;
	}

	/**
	 * The site's social profiles for the footer, from SGS > Site Info.
	 *
	 * @return array<int, array{text: string, url: string}>
	 */
	private static function social_links(): array {
		if ( ! \class_exists( '\SGS\Blocks\Sgs_Site_Info' ) ) {
			return array();
		}
		$names = array(
			'facebook'  => 'Facebook',
			'instagram' => 'Instagram',
			'linkedin'  => 'LinkedIn',
			'tiktok'    => 'TikTok',
			'youtube'   => 'YouTube',
			'twitter'   => 'X',
			'whatsapp'  => 'WhatsApp',
		);
		$links = array();
		foreach ( $names as $key => $name ) {
			$url = (string) \SGS\Blocks\Sgs_Site_Info::get( 'socials.' . $key, '' );
			if ( '' !== $url ) {
				$links[] = array(
					'text' => $name,
					'url'  => $url,
				);
			}
		}
		return $links;
	}
}
