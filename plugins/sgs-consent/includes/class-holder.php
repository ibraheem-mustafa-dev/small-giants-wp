<?php
/**
 * Holds back what the owner chose, by rewriting the finished page: a held script is made inert, a held address is moved
 * out of the way, and a held map or video shows a placeholder in its own frame. `assets/consent.js` puts each one back
 * once the visitor agrees.
 *
 * The page is rewritten the same way for every visitor, so a page cache can keep it. Only what is in the HTML can be
 * held: an address that another script or a stylesheet asks for is out of reach here.
 *
 * @package SGS\Consent
 */

namespace SGS\Consent;

defined( 'ABSPATH' ) || exit;

/**
 * The output buffer and the rewrite.
 */
class Holder {

	/**
	 * A transparent picture, standing in for a held one.
	 */
	const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

	/**
	 * Held services and the category that releases each.
	 *
	 * @var array<string,string>
	 */
	private static $held = array();

	/**
	 * The placeholder's two colours, read before the buffer starts.
	 *
	 * @var array{background:string,text:string}
	 */
	private static $colours = array(
		'background' => '#ffffff',
		'text'       => '#1d1d1f',
	);

	/**
	 * Hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_action( 'template_redirect', array( __CLASS__, 'start' ), 1 );
		add_filter( 'show_admin_bar', array( __CLASS__, 'admin_bar' ), 99 );
	}

	/**
	 * A page the scan opens goes without the admin bar, whose own pictures and scripts visitors never see.
	 *
	 * @param bool $show Whether the bar shows.
	 * @return bool
	 */
	public static function admin_bar( $show ): bool {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- It only hides the bar.
		return isset( $_GET['sgs_consent_scan'] ) ? false : (bool) $show;
	}

	/**
	 * Starts the buffer on a page of the site, when anything is held.
	 *
	 * @return void
	 */
	public static function start(): void {
		if ( is_feed() || is_robots() || is_trackback() || ! Rules::held() ) {
			return;
		}
		// The theme's colours cannot be read from inside a buffer's callback.
		self::$colours = Colours::hex_pair();
		ob_start( array( __CLASS__, 'rewrite' ) );
	}

	/**
	 * Rewrites one page.
	 *
	 * @param string $html The finished page.
	 * @return string
	 */
	public static function rewrite( string $html ): string {
		self::$held = Rules::held();
		if ( ! self::$held || false === stripos( $html, '<html' ) ) {
			return $html;
		}
		$tags    = new \WP_HTML_Tag_Processor( $html );
		$handles = array(); // Held script handles, whose "after" code has to wait with them.
		while ( $tags->next_tag() ) {
			switch ( $tags->get_tag() ) {
				case 'SCRIPT':
					self::script( $tags, $handles );
					break;
				case 'IFRAME':
					self::frame( $tags );
					break;
				case 'LINK':
					self::link( $tags );
					break;
				case 'IMG':
				case 'SOURCE':
					self::media( $tags, array( 'src', 'srcset', 'data-src', 'data-srcset', 'data-lazy-src', 'data-lazy-srcset' ) );
					break;
				case 'VIDEO':
				case 'AUDIO':
					self::media( $tags, array( 'src', 'poster' ) );
					break;
				case 'EMBED':
					self::media( $tags, array( 'src' ) );
					break;
				case 'OBJECT':
					self::media( $tags, array( 'data' ) );
					break;
			}
		}
		return $tags->get_updated_html();
	}

	/**
	 * One attribute's text, or ''.
	 *
	 * @param \WP_HTML_Tag_Processor $tags Tag.
	 * @param string                 $name Attribute.
	 * @return string
	 */
	private static function read( \WP_HTML_Tag_Processor $tags, string $name ): string {
		$value = $tags->get_attribute( $name );
		return is_string( $value ) ? $value : '';
	}

	/**
	 * Marks a tag with the service that holds it.
	 *
	 * @param \WP_HTML_Tag_Processor $tags Tag.
	 * @param string                 $key  Service.
	 * @return void
	 */
	private static function mark( \WP_HTML_Tag_Processor $tags, string $key ): void {
		$tags->set_attribute( 'data-sgs-hold', $key );
		$tags->set_attribute( 'data-sgs-category', self::$held[ $key ] );
	}

	/**
	 * Makes a held script inert.
	 *
	 * @param \WP_HTML_Tag_Processor $tags    Tag.
	 * @param array<string,string>   $handles Held script handles so far.
	 * @return void
	 */
	private static function script( \WP_HTML_Tag_Processor $tags, array &$handles ): void {
		$type = strtolower( trim( self::read( $tags, 'type' ) ) );
		$id   = self::read( $tags, 'id' );
		if ( ! in_array( $type, array( '', 'text/javascript', 'application/javascript', 'module' ), true ) || 0 === strpos( $id, 'sgs-consent' ) ) {
			return;
		}
		$source = self::read( $tags, 'src' );
		if ( '' !== $source ) {
			$key = Services::for_url( $source );
		} elseif ( '-js-after' === substr( $id, -9 ) && isset( $handles[ substr( $id, 0, -9 ) ] ) ) {
			$key = $handles[ substr( $id, 0, -9 ) ];
		} else {
			$key = Services::for_code( $tags->get_modifiable_text(), self::$held );
		}
		if ( ! isset( self::$held[ $key ] ) ) {
			return;
		}
		if ( '' !== $source && '-js' === substr( $id, -3 ) ) {
			$handles[ substr( $id, 0, -3 ) ] = $key;
		}
		self::mark( $tags, $key );
		if ( '' !== $type ) {
			$tags->set_attribute( 'data-sgs-type', $type );
		}
		$tags->set_attribute( 'type', 'text/plain' );
		if ( '' !== $source ) {
			$tags->set_attribute( 'data-sgs-src', $source );
			$tags->remove_attribute( 'src' );
		}
	}

	/**
	 * Takes a held frame's address away and, when the frame is one a person sees, fills it with the placeholder. The
	 * frame itself stays, so every style that sizes it still does and nothing on the page moves.
	 *
	 * @param \WP_HTML_Tag_Processor $tags Tag.
	 * @return void
	 */
	private static function frame( \WP_HTML_Tag_Processor $tags ): void {
		// A lazy-loading plugin keeps the address in one of the others.
		$names  = array( 'src', 'data-src', 'data-lazy-src', 'data-litespeed-src' );
		$source = '';
		$key    = '';
		foreach ( $names as $name ) {
			$value = self::read( $tags, $name );
			$found = Services::for_url( $value );
			if ( isset( self::$held[ $found ] ) ) {
				$source = $value;
				$key    = $found;
				break;
			}
		}
		if ( '' === $key ) {
			return;
		}
		foreach ( $names as $name ) {
			$tags->remove_attribute( $name );
		}
		foreach ( array( 'sandbox', 'loading' ) as $name ) {
			$value = $tags->get_attribute( $name );
			if ( null !== $value ) {
				$tags->set_attribute( 'data-sgs-' . $name, true === $value ? '' : $value );
				$tags->remove_attribute( $name );
			}
		}
		self::mark( $tags, $key );
		$tags->set_attribute( 'data-sgs-src', $source );
		$unseen = in_array( self::read( $tags, 'width' ), array( '0', '1' ), true )
			|| in_array( self::read( $tags, 'height' ), array( '0', '1' ), true )
			|| preg_match( '/display\s*:\s*none|visibility\s*:\s*hidden/i', self::read( $tags, 'style' ) );
		if ( $unseen ) {
			$tags->remove_attribute( 'srcdoc' );
			return;
		}
		$tags->set_attribute( 'srcdoc', self::placeholder( $key, $source ) );
		if ( '' === self::read( $tags, 'title' ) ) {
			$tags->set_attribute( 'title', Services::name( $key ) );
		}
	}

	/**
	 * Holds a stylesheet, and drops the early connection a browser would otherwise make to a held service.
	 *
	 * @param \WP_HTML_Tag_Processor $tags Tag.
	 * @return void
	 */
	private static function link( \WP_HTML_Tag_Processor $tags ): void {
		$rel  = strtolower( self::read( $tags, 'rel' ) );
		$href = self::read( $tags, 'href' );
		$key  = Services::for_url( $href );
		if ( ! isset( self::$held[ $key ] ) || ! preg_match( '/stylesheet|preload|prefetch|preconnect|prerender/', $rel ) ) {
			return;
		}
		self::mark( $tags, $key );
		$tags->set_attribute( 'data-sgs-href', $href );
		$tags->set_attribute( 'data-sgs-rel', $rel );
		$tags->set_attribute( 'rel', 'sgs-held' );
		$tags->remove_attribute( 'href' );
	}

	/**
	 * Moves a held picture's, video's or plug-in's address aside.
	 *
	 * @param \WP_HTML_Tag_Processor $tags  Tag.
	 * @param string[]               $names Attributes that hold addresses.
	 * @return void
	 */
	private static function media( \WP_HTML_Tag_Processor $tags, array $names ): void {
		foreach ( $names as $name ) {
			$value = self::read( $tags, $name );
			if ( '' === $value ) {
				continue;
			}
			// A list of sizes is held when any of its addresses is.
			$key = '';
			foreach ( 'srcset' === substr( $name, -6 ) ? explode( ',', $value ) : array( $value ) as $candidate ) {
				$found = Services::for_url( (string) strtok( trim( $candidate ), " \t\n" ) );
				if ( isset( self::$held[ $found ] ) ) {
					$key = $found;
				}
			}
			if ( '' === $key ) {
				continue;
			}
			self::mark( $tags, $key );
			$tags->set_attribute( 'data-sgs-' . preg_replace( '/^data-(lazy-)?/', '', $name ), $value );
			$tags->remove_attribute( $name );
			if ( 'IMG' === $tags->get_tag() && 'src' === $name ) {
				$tags->set_attribute( 'src', self::BLANK );
			}
		}
	}

	/**
	 * Where a held map or video can be opened as a plain link, and what the map was looking for.
	 *
	 * @param string $key    Service.
	 * @param string $source The frame's address.
	 * @return array{address:string,url:string,label:string}
	 */
	public static function plain_link( string $key, string $source ): array {
		$none  = array(
			'address' => '',
			'url'     => '',
			'label'   => '',
		);
		$path  = (string) wp_parse_url( $source, PHP_URL_PATH );
		$query = array();
		wp_parse_str( (string) wp_parse_url( $source, PHP_URL_QUERY ), $query );
		$text = static function ( string $name ) use ( $query ): string {
			return isset( $query[ $name ] ) && is_string( $query[ $name ] ) ? trim( $query[ $name ] ) : '';
		};

		if ( 'google-maps' === $key ) {
			$address = '' !== $text( 'q' ) ? $text( 'q' ) : ( '' !== $text( 'destination' ) ? $text( 'destination' ) : $text( 'query' ) );
			$to      = $address;
			// A "share, embed a map" address keeps the place's name and position inside `pb`.
			$pb = $text( 'pb' );
			if ( '' === $to && preg_match( '/!2s([^!]+)/', $pb, $match ) && strlen( $match[1] ) > 2 ) {
				$address = str_replace( '+', ' ', rawurldecode( $match[1] ) );
				$to      = $address;
			}
			if ( '' === $to && preg_match( '/!3d(-?[0-9.]+)/', $pb, $lat ) && preg_match( '/!2d(-?[0-9.]+)/', $pb, $lng ) ) {
				$to = $lat[1] . ',' . $lng[1];
			}
			// An address stored line by line can arrive with a comma at a line's end and another from the break.
			$address = trim( (string) preg_replace( '/(\s*,)+/', ',', $address ), ' ,' );
			$to      = trim( (string) preg_replace( '/(\s*,)+/', ',', $to ), ' ,' );
			return array(
				'address' => $address,
				'url'     => '' === $to ? 'https://www.google.com/maps' : 'https://www.google.com/maps/dir/?api=1&destination=' . rawurlencode( $to ),
				'label'   => '' === $to ? __( 'Open Google Maps', 'sgs-consent' ) : __( 'Directions in Google Maps', 'sgs-consent' ),
			);
		}
		if ( 'youtube' === $key && preg_match( '#/embed/([A-Za-z0-9_-]{11})#', $path, $match ) ) {
			return array(
				'address' => '',
				'url'     => 'https://www.youtube.com/watch?v=' . $match[1],
				'label'   => __( 'Watch on YouTube', 'sgs-consent' ),
			);
		}
		if ( 'vimeo' === $key && preg_match( '#/video/([0-9]+)#', $path, $match ) ) {
			return array(
				'address' => '',
				'url'     => 'https://vimeo.com/' . $match[1],
				'label'   => __( 'Watch on Vimeo', 'sgs-consent' ),
			);
		}
		return $none;
	}

	/**
	 * The page shown inside a held frame. It asks for nothing from anywhere. Its button works once `consent.js` has
	 * connected to it, and is not shown where scripts are off.
	 *
	 * @param string $key    Service.
	 * @param string $source The frame's address.
	 * @return string A whole HTML page.
	 */
	public static function placeholder( string $key, string $source ): string {
		$name   = Services::name( $key );
		$kind   = (string) ( Services::known()[ $key ]['kind'] ?? 'other' );
		$labels = array(
			'map'   => __( 'Load map', 'sgs-consent' ),
			'video' => __( 'Load video', 'sgs-consent' ),
		);
		$button = $labels[ $kind ] ?? __( 'Load content', 'sgs-consent' );
		$link   = self::plain_link( $key, $source );
		/* translators: %s: a company or service, such as Google Maps. */
		$note  = sprintf( __( '%s may set cookies. Loading it is remembered on this device.', 'sgs-consent' ), $name );
		$back  = self::$colours['background'];
		$ink   = self::$colours['text'];
		$style = 'html,body{height:100%;margin:0}'
			. "body{display:flex;overflow:auto;background:{$back};color:{$ink};font:16px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center}"
			. 'main{margin:auto;padding:8px 12px;max-width:34em;box-sizing:border-box;border:0}p{margin:0 0 4px}.address{font-size:15px;font-weight:700}.note{font-size:13px}'
			. "button{min-width:44px;min-height:44px;padding:8px 28px;border:2px solid {$ink};border-radius:999px;background:{$ink};color:{$back};font:inherit;font-weight:700;cursor:pointer}"
			. "a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;color:{$ink};font-weight:700;text-decoration:underline}"
			. "button:focus-visible,a:focus-visible{outline:3px solid {$ink};outline-offset:3px}"
			. '@media (max-height:199px){.note{display:none}}@media (max-height:130px){.address,.link{display:none}main{padding:4px}p{margin:0}}';

		$html = '<!doctype html><html lang="' . esc_attr( get_bloginfo( 'language' ) ) . '"><head><meta charset="utf-8">'
			. '<meta name="viewport" content="width=device-width, initial-scale=1"><title>' . esc_html( $name ) . '</title>'
			. '<style>' . $style . '</style><noscript><style>.load,.note{display:none}</style></noscript></head><body><main>';
		if ( '' !== $link['address'] ) {
			$html .= '<p class="address">' . esc_html( $link['address'] ) . '</p>';
		}
		$html .= '<p class="note" id="note">' . esc_html( $note ) . '</p>'
			. '<p class="load"><button type="button" aria-describedby="note">' . esc_html( $button ) . '</button></p>';
		if ( '' !== $link['url'] ) {
			$html .= '<p class="link"><a href="' . esc_url( $link['url'] ) . '" target="_top" rel="noopener">' . esc_html( $link['label'] ) . '</a></p>';
		}
		return $html . '</main></body></html>';
	}
}
