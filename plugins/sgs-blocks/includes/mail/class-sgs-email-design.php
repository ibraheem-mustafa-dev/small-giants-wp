<?php
/**
 * SGS Email Design — the look of every email SGS sends from a site without WooCommerce (Spec 04, FR-4-19).
 *
 * Starts from the site's own colours, fonts, button and logo ({@see Sgs_Email_Site_Tokens}) and lets an admin change
 * each one on SGS > Emails. Every value returned by {@see self::current()} is a validated literal, and every text
 * colour reads at 4.5:1 or better on what it sits on, in the light version and in the dark one. A site with
 * WooCommerce keeps WooCommerce's own email frame, so its shop and form emails match.
 *
 * @package SGS\Blocks\Mail
 */

namespace SGS\Blocks\Mail;

defined( 'ABSPATH' ) || exit;

/** Resolves the email design from the site's tokens and the admin's choices. */
final class Sgs_Email_Design {

	/** Option holding the admin's choices. A choice left empty follows the site. */
	const OPTION = 'sgs_email_design';

	/** Attachment meta holding the PNG copy made of a logo email apps cannot show. */
	const LOGO_COPY_META = '_sgs_email_logo_copy';

	/** Image types every email app shows. */
	const SAFE_LOGO_TYPES = array( 'image/png', 'image/jpeg', 'image/gif' );

	/**
	 * The choices an admin can make, with the value each has until they do.
	 *
	 * @return array<string, mixed>
	 */
	public static function defaults(): array {
		return array(
			'logo'             => 0,
			'logoWidth'        => 180,
			'headerBackground' => '',
			'pageBackground'   => '',
			'cardBackground'   => '',
			'textColour'       => '',
			'headingColour'    => '',
			'buttonColour'     => '',
			'radius'           => '',
			'font'             => 'site',
			'headingAlign'     => 'left',
			'footerText'       => '',
			'showContact'      => 'yes',
			'showSocial'       => 'yes',
		);
	}

	/**
	 * Clean a set of choices. Anything invalid goes back to its default.
	 *
	 * @param  mixed $raw Submitted or stored choices.
	 * @return array<string, mixed>
	 */
	public static function sanitise( $raw ): array {
		$raw = \is_array( $raw ) ? $raw : array();
		$out = self::defaults();

		$out['logo']      = \max( 0, (int) ( \is_scalar( $raw['logo'] ?? null ) ? $raw['logo'] : 0 ) );
		$width            = (int) ( \is_scalar( $raw['logoWidth'] ?? null ) ? $raw['logoWidth'] : 0 );
		$out['logoWidth'] = $width > 0 ? \min( 320, \max( 60, $width ) ) : 180;

		foreach ( array( 'headerBackground', 'pageBackground', 'cardBackground', 'textColour', 'headingColour', 'buttonColour' ) as $key ) {
			$out[ $key ] = (string) Sgs_Email_Site_Tokens::colour( \is_string( $raw[ $key ] ?? null ) ? $raw[ $key ] : '', array() );
		}

		$radius = $raw['radius'] ?? '';
		if ( \is_scalar( $radius ) && 1 === \preg_match( '/^\d{1,2}$/', (string) $radius ) ) {
			$out['radius'] = (string) \min( 40, (int) $radius );
		}

		$out['font']         = 'plain' === ( $raw['font'] ?? '' ) ? 'plain' : 'site';
		$out['headingAlign'] = 'center' === ( $raw['headingAlign'] ?? '' ) ? 'center' : 'left';
		$out['footerText']   = \is_string( $raw['footerText'] ?? null ) ? \trim( \sanitize_textarea_field( $raw['footerText'] ) ) : '';
		foreach ( array( 'showContact', 'showSocial' ) as $key ) {
			$out[ $key ] = 'no' === ( $raw[ $key ] ?? 'yes' ) ? 'no' : 'yes';
		}

		return $out;
	}

	/**
	 * The saved choices.
	 *
	 * @return array<string, mixed>
	 */
	public static function saved(): array {
		return self::sanitise( \get_option( self::OPTION, array() ) );
	}

	/**
	 * The finished design.
	 *
	 * @param  array<string, mixed>|null $choices Choices to use in place of the saved ones (the preview's).
	 * @return array<string, mixed> See {@see self::resolve()}, plus `logo_url`.
	 */
	public static function current( ?array $choices = null ): array {
		$choices            = null === $choices ? self::saved() : self::sanitise( $choices );
		$design             = self::resolve( $choices, Sgs_Email_Site_Tokens::current() );
		$design['logo_url'] = self::logo_url( (int) $choices['logo'] );
		return $design;
	}

	/**
	 * Combine the admin's choices with the site's tokens. Pure: data in, design out.
	 *
	 * @param  array<string, mixed> $choices From {@see self::sanitise()}.
	 * @param  array<string, mixed> $tokens  From {@see Sgs_Email_Site_Tokens::from_sources()}.
	 * @return array<string, mixed>
	 */
	public static function resolve( array $choices, array $tokens ): array {
		$button = \is_array( $tokens['button'] ?? null ) ? $tokens['button'] : array();
		$pick   = static function ( string $key, string $fallback ) use ( $choices ): string {
			return '' !== (string) ( $choices[ $key ] ?? '' ) ? (string) $choices[ $key ] : $fallback;
		};

		$accent  = $pick( 'buttonColour', (string) ( $button['bg'] ?? '#1a1a1a' ) );
		$card    = $pick( 'cardBackground', '#ffffff' );
		$page    = $pick( 'pageBackground', Sgs_Email_Site_Tokens::mix( $accent, '#ffffff', 0.07 ) );
		$text    = self::readable( $pick( 'textColour', (string) ( $tokens['text'] ?? '#1a1a1a' ) ), $card );
		$heading = self::readable( $pick( 'headingColour', (string) ( $tokens['heading'] ?? $text ) ), $card );
		$header  = $pick( 'headerBackground', $card );

		// The site's own button text, unless the admin changed the fill under it.
		$on_accent = '' === (string) $choices['buttonColour'] && isset( $button['text'] ) ? (string) $button['text'] : Sgs_Email_Site_Tokens::readable_on( $accent );

		$dark_card   = Sgs_Email_Site_Tokens::mix( $accent, '#1c1c1e', 0.06 );
		$dark_accent = self::lighten_to( $accent, $dark_card, 4.5 );
		$dark_button = Sgs_Email_Site_Tokens::contrast_ratio( $accent, $dark_card ) >= 3 ? $accent : $dark_accent;
		$plain_font  = 'Arial, Helvetica, sans-serif';
		$site_fonts  = 'plain' !== $choices['font'];

		return array(
			'logo_width'      => (int) $choices['logoWidth'],
			'page'            => $page,
			'on_page'         => self::readable( Sgs_Email_Site_Tokens::mix( $text, $page, 0.8 ), $page ),
			'card'            => $card,
			'header'          => $header,
			'on_header'       => self::readable( $heading, $header ),
			'header_is_light' => Sgs_Email_Site_Tokens::contrast_ratio( '#000000', $header ) >= 10,
			'accent'          => $accent,
			'on_accent'       => $on_accent,
			'text'            => $text,
			'heading'         => $heading,
			'muted'           => self::readable( Sgs_Email_Site_Tokens::mix( $text, $card, 0.8 ), $card ),
			'link'            => Sgs_Email_Site_Tokens::contrast_ratio( $accent, $card ) >= Sgs_Email_Site_Tokens::MIN_CONTRAST ? $accent : $heading,
			'line'            => Sgs_Email_Site_Tokens::mix( $text, $card, 0.18 ),
			'radius'          => '' !== (string) $choices['radius'] ? $choices['radius'] . 'px' : (string) ( $tokens['card_radius'] ?? '8px' ),
			'button_radius'   => (string) ( $button['radius'] ?? '4px' ),
			'button_weight'   => (string) ( $button['weight'] ?? '700' ),
			'body_font'       => $site_fonts ? (string) ( $tokens['body_font'] ?? $plain_font ) : $plain_font,
			'heading_font'    => $site_fonts ? (string) ( $tokens['heading_font'] ?? $plain_font ) : $plain_font,
			'heading_weight'  => (string) ( $tokens['heading_weight'] ?? '700' ),
			'faces'           => $site_fonts ? (array) ( $tokens['faces'] ?? array() ) : array(),
			'align'           => (string) $choices['headingAlign'],
			'footer_text'     => (string) $choices['footerText'],
			'show_contact'    => 'yes' === $choices['showContact'],
			'show_social'     => 'yes' === $choices['showSocial'],
			'dark'            => array(
				'page'      => Sgs_Email_Site_Tokens::mix( $accent, '#111112', 0.05 ),
				'card'      => $dark_card,
				'text'      => '#e9e9ea',
				'heading'   => '#ffffff',
				'muted'     => '#c3c3c6',
				'line'      => Sgs_Email_Site_Tokens::mix( '#ffffff', $dark_card, 0.2 ),
				'link'      => $dark_accent,
				'button'    => $dark_button,
				'on_button' => $dark_button === $accent ? $on_accent : Sgs_Email_Site_Tokens::readable_on( $dark_button ),
			),
		);
	}

	/**
	 * A colour when it reads on its background, else dark or white.
	 *
	 * @param  string $colour     Text colour `#rrggbb`.
	 * @param  string $background Background `#rrggbb`.
	 * @return string
	 */
	private static function readable( string $colour, string $background ): string {
		return Sgs_Email_Site_Tokens::contrast_ratio( $colour, $background ) >= Sgs_Email_Site_Tokens::MIN_CONTRAST
			? $colour
			: Sgs_Email_Site_Tokens::readable_on( $background );
	}

	/**
	 * The nearest lighter shade of a colour that reaches a contrast ratio on a dark background.
	 *
	 * @param  string $colour     Colour `#rrggbb`.
	 * @param  string $background Dark background `#rrggbb`.
	 * @param  float  $ratio      Contrast wanted.
	 * @return string
	 */
	private static function lighten_to( string $colour, string $background, float $ratio ): string {
		for ( $white = 0; $white <= 20; $white++ ) {
			$shade = Sgs_Email_Site_Tokens::mix( '#ffffff', $colour, $white / 20 );
			if ( Sgs_Email_Site_Tokens::contrast_ratio( $shade, $background ) >= $ratio ) {
				return $shade;
			}
		}
		return '#ffffff';
	}

	/**
	 * The address of a logo email apps can show: the one chosen for emails, else the site's own.
	 *
	 * @param  int $chosen Attachment ID chosen on SGS > Emails, or 0.
	 * @return string '' when there is none, or none that can be shown.
	 */
	public static function logo_url( int $chosen ): string {
		$ids = array( $chosen );
		if ( \class_exists( '\SGS\Blocks\Sgs_Site_Info_Logo' ) ) {
			$ids[] = (int) \SGS\Blocks\Sgs_Site_Info_Logo::get_id();
		}
		if ( \function_exists( 'get_theme_mod' ) ) {
			$ids[] = (int) \get_theme_mod( 'custom_logo' );
		}
		foreach ( $ids as $id ) {
			$url = $id > 0 ? self::safe_image_url( $id ) : '';
			if ( '' !== $url ) {
				return $url;
			}
		}
		return '';
	}

	/**
	 * An image as PNG, JPEG or GIF. A WebP or AVIF gets a PNG copy made once beside it: Outlook shows neither.
	 *
	 * @param  int $id Attachment ID.
	 * @return string '' when the image cannot be shown in an email (an SVG, or a copy that could not be made).
	 */
	private static function safe_image_url( int $id ): string {
		$type = (string) \get_post_mime_type( $id );
		if ( \in_array( $type, self::SAFE_LOGO_TYPES, true ) ) {
			$url = \wp_get_attachment_image_url( $id, 'medium_large' );
			return \is_string( $url ) ? $url : '';
		}
		if ( ! \in_array( $type, array( 'image/webp', 'image/avif' ), true ) ) {
			return '';
		}

		$uploads = \wp_get_upload_dir();
		$copy    = (string) \get_post_meta( $id, self::LOGO_COPY_META, true );
		if ( '' === $copy || ! \file_exists( \trailingslashit( $uploads['basedir'] ) . $copy ) ) {
			$copy = self::make_png_copy( $id, (string) $uploads['basedir'] );
		}
		return '' === $copy ? '' : \trailingslashit( $uploads['baseurl'] ) . $copy;
	}

	/**
	 * Save a PNG copy of an image beside the original.
	 *
	 * @param  int    $id      Attachment ID.
	 * @param  string $basedir Uploads folder.
	 * @return string Path relative to the uploads folder, or ''.
	 */
	private static function make_png_copy( int $id, string $basedir ): string {
		$source = (string) \get_attached_file( $id );
		if ( '' === $source || ! \file_exists( $source ) ) {
			return '';
		}
		$editor = \wp_get_image_editor( $source );
		if ( \is_wp_error( $editor ) ) {
			return '';
		}
		$editor->resize( 640, 400, false );
		$saved = $editor->save( \preg_replace( '/\.\w+$/', '', $source ) . '-email.png', 'image/png' );
		if ( \is_wp_error( $saved ) || 0 !== \strpos( \wp_normalize_path( $saved['path'] ), \trailingslashit( \wp_normalize_path( $basedir ) ) ) ) {
			return '';
		}
		$relative = \substr( \wp_normalize_path( $saved['path'] ), \strlen( \trailingslashit( \wp_normalize_path( $basedir ) ) ) );
		\update_post_meta( $id, self::LOGO_COPY_META, $relative );
		return $relative;
	}
}
