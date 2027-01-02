<?php
/**
 * The outside services the plugin knows by name, and how an address or a piece of script is matched to one.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * The one list both the scan and the holding back read.
 *
 * A key is a known service's id, or `host:<name>` for anything else.
 */
class Services {

	const NEEDED = 'needed';

	/**
	 * The categories a visitor can be asked about, in the banner's order.
	 */
	const ASKABLE = array( 'statistics', 'marketing', 'embedded' );

	/**
	 * Every known service, most specific first.
	 *
	 * `urls` are `host` or `host/path-start`; a host also covers its subdomains, and `.*` stands for any country ending.
	 * `code` is text that marks an inline script as the service's. A cookie name ending in * covers every name that starts
	 * with it. `kind` picks the placeholder's words; `usual` is the category most sites would give it.
	 *
	 * @return array<string,array<string,mixed>>
	 */
	public static function known(): array {
		static $known = null;
		if ( null !== $known ) {
			return $known;
		}
		$rows  = array(
			// id                  => name, kind, usual category, addresses, inline marks, cookies.
			'google-maps'        => array( 'Google Maps', 'map', 'embedded', array( 'maps.google.*', 'google.*/maps', 'maps.googleapis.com', 'maps.gstatic.com' ), array( 'google.maps.', 'maps.googleapis.com/maps/api/js' ), array( 'NID' ) ),
			'youtube'            => array( 'YouTube', 'video', 'embedded', array( 'youtube.com', 'youtube-nocookie.com', 'youtu.be', 'ytimg.com' ), array( 'youtube.com/iframe_api' ), array( 'YSC', 'VISITOR_INFO1_LIVE' ) ),
			'vimeo'              => array( 'Vimeo', 'video', 'embedded', array( 'vimeo.com', 'vimeocdn.com' ), array(), array( 'vuid' ) ),
			'openstreetmap'      => array( 'OpenStreetMap', 'map', 'embedded', array( 'openstreetmap.org', 'tile.openstreetmap.org' ), array(), array() ),
			'recaptcha'          => array( 'Google reCAPTCHA', 'other', 'needed', array( 'google.*/recaptcha', 'gstatic.com/recaptcha', 'recaptcha.net' ), array( 'grecaptcha.' ), array( '_GRECAPTCHA' ) ),
			'google-fonts'       => array( 'Google Fonts', 'other', 'embedded', array( 'fonts.googleapis.com', 'fonts.gstatic.com' ), array(), array() ),
			'google-tag-manager' => array( 'Google Tag Manager', 'other', 'statistics', array( 'googletagmanager.com/gtm.js', 'googletagmanager.com/ns.html' ), array( 'gtm.start' ), array() ),
			'google-analytics'   => array( 'Google Analytics', 'other', 'statistics', array( 'google-analytics.com', 'googletagmanager.com/gtag', 'analytics.google.com' ), array( 'GoogleAnalyticsObject' ), array( '_ga', '_ga_*', '_gid', '_gat*' ) ),
			'google-ads'         => array( 'Google Ads', 'other', 'marketing', array( 'doubleclick.net', 'googleadservices.com', 'googlesyndication.com', 'google.*/pagead', 'google.*/ads' ), array( 'adsbygoogle' ), array( '_gcl*', '_gac*', 'IDE' ) ),
			'meta-pixel'         => array( 'Meta Pixel (Facebook adverts)', 'other', 'marketing', array( 'connect.facebook.net', 'facebook.com/tr' ), array( 'fbq(' ), array( '_fbp', '_fbc' ) ),
			'facebook'           => array( 'Facebook', 'other', 'embedded', array( 'facebook.com', 'fbcdn.net' ), array(), array() ),
			'instagram'          => array( 'Instagram', 'other', 'embedded', array( 'instagram.com', 'cdninstagram.com' ), array(), array() ),
			'x-twitter'          => array( 'X (Twitter)', 'other', 'embedded', array( 'twitter.com', 'twimg.com', 'x.com' ), array( 'twttr.' ), array() ),
			'tiktok-pixel'       => array( 'TikTok Pixel', 'other', 'marketing', array( 'analytics.tiktok.com' ), array( 'ttq.load', 'TiktokAnalyticsObject' ), array( '_ttp' ) ),
			'tiktok'             => array( 'TikTok', 'video', 'embedded', array( 'tiktok.com', 'tiktokcdn.com' ), array(), array() ),
			'linkedin-insight'   => array( 'LinkedIn Insight Tag', 'other', 'marketing', array( 'snap.licdn.com', 'px.ads.linkedin.com' ), array( '_linkedin_partner_id' ), array( 'li_fat_id' ) ),
			'linkedin'           => array( 'LinkedIn', 'other', 'embedded', array( 'linkedin.com', 'licdn.com' ), array(), array() ),
			'pinterest'          => array( 'Pinterest', 'other', 'marketing', array( 'pinterest.com', 'pinimg.com' ), array( 'pintrk(' ), array( '_pin_unauth', '_pinterest*' ) ),
			'hotjar'             => array( 'Hotjar', 'other', 'statistics', array( 'hotjar.com', 'hotjar.io' ), array( 'static.hotjar.com', '_hjSettings' ), array( '_hj*' ) ),
			'clarity'            => array( 'Microsoft Clarity', 'other', 'statistics', array( 'clarity.ms' ), array( 'clarity.ms/tag' ), array( '_clck', '_clsk' ) ),
			'cloudflare-stats'   => array( 'Cloudflare Web Analytics', 'other', 'statistics', array( 'static.cloudflareinsights.com', 'cloudflareinsights.com' ), array(), array() ),
			'jetpack-stats'      => array( 'Jetpack Stats', 'other', 'statistics', array( 'stats.wp.com', 'pixel.wp.com' ), array(), array() ),
			'turnstile'          => array( 'Cloudflare Turnstile', 'other', 'needed', array( 'challenges.cloudflare.com' ), array(), array( 'cf_clearance' ) ),
			'hcaptcha'           => array( 'hCaptcha', 'other', 'needed', array( 'hcaptcha.com' ), array(), array() ),
			'stripe'             => array( 'Stripe (payments)', 'other', 'needed', array( 'stripe.com', 'stripe.network' ), array(), array( '__stripe_mid', '__stripe_sid' ) ),
			'paypal'             => array( 'PayPal (payments)', 'other', 'needed', array( 'paypal.com', 'paypalobjects.com' ), array(), array() ),
			'trustpilot'         => array( 'Trustpilot', 'other', 'embedded', array( 'trustpilot.com' ), array(), array() ),
			'calendly'           => array( 'Calendly', 'other', 'embedded', array( 'calendly.com' ), array( 'Calendly.init' ), array() ),
			'spotify'            => array( 'Spotify', 'other', 'embedded', array( 'spotify.com', 'scdn.co' ), array(), array() ),
			'soundcloud'         => array( 'SoundCloud', 'other', 'embedded', array( 'soundcloud.com', 'sndcdn.com' ), array(), array() ),
			'tawk'               => array( 'Tawk.to chat', 'other', 'embedded', array( 'tawk.to' ), array( 'Tawk_API' ), array( 'twk_*', 'TawkConnectionTime' ) ),
			'intercom'           => array( 'Intercom chat', 'other', 'embedded', array( 'intercom.io', 'intercomcdn.com' ), array( 'intercomSettings' ), array( 'intercom-*' ) ),
			'gravatar'           => array( 'Gravatar pictures', 'other', 'needed', array( 'gravatar.com' ), array(), array() ),
			'wordpress-emoji'    => array( 'WordPress.org emoji', 'other', 'needed', array( 's.w.org' ), array(), array() ),
			'public-cdn'         => array( 'Public code library (CDN)', 'other', 'needed', array( 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'ajax.googleapis.com', 'code.jquery.com' ), array(), array() ),
		);
		$known = array();
		foreach ( $rows as $id => $row ) {
			list( $name, $kind, $usual, $urls, $code, $cookies ) = $row;
			$entry = compact( 'name', 'kind', 'usual', 'urls', 'code', 'cookies' );

			$known[ $id ] = $entry;
		}
		/**
		 * Filters the services known by name.
		 *
		 * @param array<string,array<string,mixed>> $known Services by id.
		 */
		$known = (array) apply_filters( 'sgs_consent_services', $known );
		return $known;
	}

	/**
	 * A service's name as a person reads it.
	 *
	 * @param string $key Service key.
	 * @return string
	 */
	public static function name( string $key ): string {
		if ( 0 === strpos( $key, 'host:' ) ) {
			return substr( $key, 5 );
		}
		return (string) ( self::known()[ $key ]['name'] ?? $key );
	}

	/**
	 * A host without `www.`, in lower case.
	 *
	 * @param string $host Host.
	 * @return string
	 */
	private static function bare( string $host ): string {
		return (string) preg_replace( '/^www\./', '', strtolower( rtrim( $host, '.' ) ) );
	}

	/**
	 * Which service an address belongs to, or '' for the site's own addresses and anything that is not fetched over the web.
	 *
	 * @param string $url Address as written on the page.
	 * @return string Service key.
	 */
	public static function for_url( string $url ): string {
		$url = trim( $url );
		if ( ! preg_match( '#^(https?:)?//#i', $url ) ) {
			return '';
		}
		$parts = wp_parse_url( 0 === strpos( $url, '//' ) ? 'https:' . $url : $url );
		if ( empty( $parts['host'] ) ) {
			return '';
		}
		$host = self::bare( $parts['host'] );
		if ( self::bare( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) === $host ) {
			return '';
		}
		$path = (string) ( $parts['path'] ?? '/' );
		foreach ( self::known() as $id => $service ) {
			foreach ( $service['urls'] as $pattern ) {
				list( $wanted, $start ) = array_pad( explode( '/', $pattern, 2 ), 2, '' );
				$regex                  = '.*' === substr( $wanted, -2 )
					? preg_quote( substr( $wanted, 0, -2 ), '#' ) . '\.[a-z]{2,3}(\.[a-z]{2})?'
					: preg_quote( $wanted, '#' );
				if ( preg_match( '#(^|\.)' . $regex . '$#', $host ) && ( '' === $start || 0 === strpos( $path, '/' . $start ) ) ) {
					return (string) $id;
				}
			}
		}
		return preg_match( '/^[a-z0-9.\-]+$/', $host ) ? 'host:' . $host : '';
	}

	/**
	 * Which of some known services an inline script belongs to, or ''.
	 *
	 * @param string                   $code  The script's text.
	 * @param array<string,string|int> $among Only these services, by key.
	 * @return string Service key.
	 */
	public static function for_code( string $code, array $among ): string {
		foreach ( array_intersect_key( self::known(), $among ) as $id => $service ) {
			foreach ( $service['code'] as $mark ) {
				if ( false !== strpos( $code, $mark ) ) {
					return (string) $id;
				}
			}
		}
		return '';
	}

	/**
	 * Which known service sets a cookie, or ''.
	 *
	 * @param string $cookie Cookie name.
	 * @return string Service key.
	 */
	public static function for_cookie( string $cookie ): string {
		foreach ( self::known() as $id => $service ) {
			foreach ( $service['cookies'] as $entry ) {
				if ( '*' === substr( $entry, -1 ) ? 0 === strpos( $cookie, substr( $entry, 0, -1 ) ) : $cookie === $entry ) {
					return (string) $id;
				}
			}
		}
		return '';
	}
}
