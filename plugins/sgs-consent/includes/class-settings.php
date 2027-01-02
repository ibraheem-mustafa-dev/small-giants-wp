<?php
/**
 * The banner's settings: their defaults, their validation and the wording a visitor sees.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * One option holds every setting. Blank wording uses the default, so a site can be set up by ticking one box.
 */
class Settings {

	const OPTION = 'sgs_consent_settings';

	/**
	 * Default values. Both categories start off, so no banner shows until a site says what it asks about.
	 *
	 * @return array<string,mixed>
	 */
	public static function defaults(): array {
		return array(
			'statistics'        => false,
			'marketing'         => false,
			'tag_id'            => '',
			'heading'           => '',
			'statistics_text'   => '',
			'marketing_text'    => '',
			'embedded_text'     => '',
			'privacy_url'       => '',
			'colour_background' => '',
			'colour_text'       => '',
		);
	}

	/**
	 * The default wording, used wherever a wording setting is blank.
	 *
	 * @return array<string,string>
	 */
	public static function default_wording(): array {
		$held = array();
		foreach ( Rules::held() as $key => $category ) {
			if ( 'embedded' === $category ) {
				$held[] = Services::name( $key );
			}
		}
		$from = $held ? wp_sprintf( '%l', $held ) : __( 'other companies', 'sgs-consent' );
		return array(
			'heading'         => __( 'Can we use cookies?', 'sgs-consent' ),
			'statistics_text' => __( 'Google Analytics cookies show us which pages are useful.', 'sgs-consent' ),
			'marketing_text'  => __( 'Google Ads cookies show us which adverts work.', 'sgs-consent' ),
			/* translators: %s: the companies or services, such as "Google Maps and YouTube". */
			'embedded_text'   => sprintf( __( 'Maps, videos and other content from %s may set cookies.', 'sgs-consent' ), $from ),
		);
	}

	/**
	 * Every setting, with defaults filled in.
	 *
	 * @return array<string,mixed>
	 */
	public static function all(): array {
		$saved = get_option( self::OPTION, array() );
		return array_merge( self::defaults(), is_array( $saved ) ? array_intersect_key( $saved, self::defaults() ) : array() );
	}

	/**
	 * The categories this site asks about, in the order the banner lists them: those ticked, and those that release
	 * something held back.
	 *
	 * @return string[]
	 */
	public static function categories(): array {
		$settings = self::all();
		$held     = Rules::held();
		return array_values(
			array_filter(
				Services::ASKABLE,
				static function ( $category ) use ( $settings, $held ) {
					return ! empty( $settings[ $category ] ) || in_array( $category, $held, true );
				}
			)
		);
	}

	/**
	 * The categories in use that count visits or serve adverts. Only with one of these does the plugin tell Google and
	 * other plugins anything: a site that only holds back a map leaves its tracking plugins as they were.
	 *
	 * @return string[]
	 */
	public static function tracking_categories(): array {
		return array_values( array_intersect( self::categories(), array( 'statistics', 'marketing' ) ) );
	}

	/**
	 * The wording shown for the categories in use.
	 *
	 * @return array{heading:string,texts:array<string,string>,promise:string}
	 */
	public static function wording(): array {
		$settings = self::all();
		$defaults = self::default_wording();
		$texts    = array();
		foreach ( self::categories() as $category ) {
			$key                = $category . '_text';
			$texts[ $category ] = '' !== $settings[ $key ] ? $settings[ $key ] : $defaults[ $key ];
		}
		return array(
			'heading' => '' !== $settings['heading'] ? $settings['heading'] : $defaults['heading'],
			'texts'   => $texts,
			'promise' => __( 'They stay off unless you say yes.', 'sgs-consent' ),
		);
	}

	/**
	 * The privacy policy address: the setting, else WordPress's own published privacy page, else ''.
	 *
	 * @return string
	 */
	public static function privacy_url(): string {
		$settings = self::all();
		return '' !== $settings['privacy_url'] ? $settings['privacy_url'] : (string) get_privacy_policy_url();
	}

	/**
	 * Validates a saved form. A value that fails keeps the previous one and says why.
	 *
	 * @param mixed $input Submitted values.
	 * @return array<string,mixed>
	 */
	public static function sanitise( $input ): array {
		$input = is_array( $input ) ? $input : array();
		$old   = self::all();
		$clean = self::defaults();

		$clean['statistics'] = ! empty( $input['statistics'] );
		$clean['marketing']  = ! empty( $input['marketing'] );

		foreach ( array( 'heading', 'statistics_text', 'marketing_text', 'embedded_text' ) as $key ) {
			$clean[ $key ] = sanitize_text_field( (string) ( $input[ $key ] ?? '' ) );
		}
		$clean['privacy_url'] = esc_url_raw( trim( (string) ( $input['privacy_url'] ?? '' ) ), array( 'http', 'https' ) );

		$tag = strtoupper( trim( (string) ( $input['tag_id'] ?? '' ) ) );
		if ( '' === $tag || preg_match( '/^(GTM|G)-[A-Z0-9]{4,20}$/', $tag ) ) {
			$clean['tag_id'] = $tag;
		} else {
			$clean['tag_id'] = $old['tag_id'];
			self::error( 'tag_id', __( 'The Google tag was not saved: it should look like GTM-ABC1234 or G-ABC1234567.', 'sgs-consent' ) );
		}

		$background = (string) sanitize_hex_color( trim( (string) ( $input['colour_background'] ?? '' ) ) );
		$text       = (string) sanitize_hex_color( trim( (string) ( $input['colour_text'] ?? '' ) ) );
		if ( ( '' === $background ) !== ( '' === $text ) ) {
			self::error( 'colours', __( 'The colours were not saved: set both, or leave both blank to follow the theme.', 'sgs-consent' ) );
		} elseif ( '' !== $background && Colours::contrast( $background, $text ) < Colours::MIN_CONTRAST ) {
			self::error( 'colours', __( 'The colours were not saved: the text would be too hard to read on that background.', 'sgs-consent' ) );
		} else {
			$clean['colour_background'] = $background;
			$clean['colour_text']       = $text;
			return $clean;
		}
		$clean['colour_background'] = $old['colour_background'];
		$clean['colour_text']       = $old['colour_text'];
		return $clean;
	}

	/**
	 * Reports a refused value on the settings page; saves made outside it (WP-CLI) have nowhere to show it.
	 *
	 * @param string $code    Which setting.
	 * @param string $message What went wrong and what to do.
	 * @return void
	 */
	private static function error( string $code, string $message ): void {
		if ( function_exists( 'add_settings_error' ) ) {
			add_settings_error( self::OPTION, $code, $message );
		}
	}
}
