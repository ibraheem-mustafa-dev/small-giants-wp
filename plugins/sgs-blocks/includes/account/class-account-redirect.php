<?php
/**
 * SGS Account Redirect: sends a signed-in visitor away from a page whose sgs/account block has
 * `signedInRedirectUrl` set (the block's "when the visitor is signed in, send them to" setting).
 *
 * A mirror serves the signed-out visitor: on a page whose card-view sgs/account block has a sign-in address
 * (`signedOutSignInUrl`), a signed-out visitor is sent to that sign-in page, carrying `redirect_to` back to the page.
 *
 * With `lostPasswordOnSignInPage` on that card-view block, the lost-password screens show the sign-in page's content at
 * their own address (`show_sign_in_layout`), so WooCommerce's links, emails and reset cookie stay as they are.
 *
 * Three hooks use one decision:
 * - `template_redirect`: a signed-in visitor who requests such a page is redirected before any output.
 * - `woocommerce_registration_redirect` and `woocommerce_login_redirect`: when WooCommerce would return the visitor to
 *   the page they came from and that page holds the setting, they go to the destination in one hop.
 *
 * Limit: only the block markup of the page itself is searched, plus synced patterns (`core/block`) it embeds up to
 * three levels deep. A block placed in a template part or the page template is not found.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/helpers-link-source.php';

/** Signed-in redirect for sgs/account. */
final class Account_Redirect {

	/**
	 * The account endpoints a signed-out visitor is sent to the sign-in page from (orders, addresses and account details only
	 * show a signed-in customer's own data). Lost-password, reset-password, view-order and every other endpoint stay as
	 * WooCommerce shows them.
	 */
	private const SIGNED_OUT_REDIRECT_ENDPOINTS = array( 'orders', 'edit-address', 'edit-account' );

	/** Wire WordPress hooks. Called once from sgs-blocks.php. */
	public static function register(): void {
		\add_action( 'wp', array( __CLASS__, 'show_sign_in_layout' ) );
		\add_action( 'template_redirect', array( __CLASS__, 'maybe_redirect' ), 5 );
		\add_filter( 'woocommerce_registration_redirect', array( __CLASS__, 'after_auth' ), 20, 1 );
		\add_filter( 'woocommerce_login_redirect', array( __CLASS__, 'after_auth' ), 20, 1 );
	}

	/**
	 * Path (and query, only when the address carries one) of an address, for comparing two addresses on this site.
	 *
	 * @param string $url Absolute or site-relative address.
	 * @return string Lower-cased path without trailing slash, plus `?query` when present.
	 */
	public static function normalise( string $url ): string {
		$path  = (string) \wp_parse_url( $url, PHP_URL_PATH );
		$query = (string) \wp_parse_url( $url, PHP_URL_QUERY );
		$path  = strtolower( '/' . trim( $path, '/' ) );
		return '' !== $query ? $path . '?' . $query : $path;
	}

	/**
	 * Whether a request is on a destination's page: the same path, carrying every query parameter the destination names
	 * with the same value. Further parameters (tracking, a tab, the ones the redirect itself adds) are still that page, so
	 * following a redirect to a destination always ends there. `redirect_to` and `password-reset` are never compared:
	 * the signed-out redirect writes them.
	 *
	 * @param string $request     The address that was requested or came from.
	 * @param string $destination The address it is compared with.
	 * @return bool
	 */
	public static function same_page( string $request, string $destination ): bool {
		if ( ! self::same_path( $request, $destination ) ) {
			return false;
		}
		$wanted = array();
		$got    = array();
		parse_str( (string) \wp_parse_url( $destination, PHP_URL_QUERY ), $wanted );
		parse_str( (string) \wp_parse_url( $request, PHP_URL_QUERY ), $got );
		unset( $wanted['redirect_to'], $wanted['password-reset'] );
		foreach ( $wanted as $name => $value ) {
			if ( ! array_key_exists( $name, $got ) || $got[ $name ] !== $value ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * The decision, as a pure function: the address to redirect to, or null for no redirect.
	 *
	 * Keys of `$c`: logged_in, method, request_url, destination (the block's resolved address), is_rest, is_ajax,
	 * is_cron, is_admin, is_preview (preview or customiser), has_endpoint (a WooCommerce account endpoint or a
	 * reset-password key link is requested).
	 *
	 * @param array $c Request facts.
	 * @return string|null
	 */
	public static function decide( array $c ): ?string {
		$destination = trim( (string) ( $c['destination'] ?? '' ) );
		if ( '' === $destination || empty( $c['logged_in'] ) ) {
			return null;
		}
		if ( ! in_array( strtoupper( (string) ( $c['method'] ?? 'GET' ) ), array( 'GET', 'HEAD' ), true ) ) {
			return null;
		}
		foreach ( array( 'is_rest', 'is_ajax', 'is_cron', 'is_admin', 'is_preview', 'has_endpoint' ) as $flag ) {
			if ( ! empty( $c[ $flag ] ) ) {
				return null;
			}
		}
		if ( self::same_page( (string) ( $c['request_url'] ?? '' ), $destination ) ) {
			return null;
		}
		return $destination;
	}

	/**
	 * Whether two addresses are the same page by path alone, whatever their queries (a return address that points back at
	 * the sign-in page is dropped even when the block's sign-in address carries a query such as `?sgs-login=1`).
	 *
	 * @param string $a First address.
	 * @param string $b Second address.
	 * @return bool
	 */
	public static function same_path( string $a, string $b ): bool {
		return (string) strtok( self::normalise( $a ), '?' ) === (string) strtok( self::normalise( $b ), '?' );
	}

	/**
	 * The signed-out decision, as a pure function: the sign-in page address carrying `redirect_to`, or null.
	 *
	 * Keys of `$c`: logged_in, method, request_url, sign_in_url (the block's resolved sign-in page), is_rest, is_ajax,
	 * is_cron, is_admin, is_preview, has_endpoint (a WooCommerce account endpoint is being shown), endpoint (its name, for example
	 * `orders` or `lost-password`; only the names in SIGNED_OUT_REDIRECT_ENDPOINTS still redirect) and has_key (an
	 * email-verification or reset key in the address, which always stops the redirect) and redirect_to (the `redirect_to`
	 * the visitor arrived with, already through `wp_validate_redirect`; a same-site address wins over the request address,
	 * so a link that already says where the visitor is heading, such as checkout's "sign in", keeps its target) and
	 * password_reset (WooCommerce's `password-reset` flag: the visitor has just set a new password).
	 *
	 * @param array $c Request facts.
	 * @return string|null
	 */
	public static function decide_signed_out( array $c ): ?string {
		$sign_in = trim( (string) ( $c['sign_in_url'] ?? '' ) );
		if ( '' === $sign_in || ! empty( $c['logged_in'] ) ) {
			return null;
		}
		if ( ! in_array( strtoupper( (string) ( $c['method'] ?? 'GET' ) ), array( 'GET', 'HEAD' ), true ) ) {
			return null;
		}
		foreach ( array( 'is_rest', 'is_ajax', 'is_cron', 'is_admin', 'is_preview', 'has_key' ) as $flag ) {
			if ( ! empty( $c[ $flag ] ) ) {
				return null;
			}
		}
		// An endpoint page stays as WooCommerce shows it (lost password, reset, verification) unless it is one of the
		// signed-in-only pages named in SIGNED_OUT_REDIRECT_ENDPOINTS.
		if ( ! empty( $c['has_endpoint'] ) && ! in_array( (string) ( $c['endpoint'] ?? '' ), self::SIGNED_OUT_REDIRECT_ENDPOINTS, true ) ) {
			return null;
		}
		$request = (string) ( $c['request_url'] ?? '' );
		if ( self::same_page( $request, $sign_in ) ) {
			return null;
		}
		// A visitor who has just set a new password goes on to the sign-in page with WooCommerce's own flag, so the "your
		// password has been reset" notice prints there and not again after signing in.
		if ( ! empty( $c['password_reset'] ) ) {
			return $sign_in . ( false === strpos( $sign_in, '?' ) ? '?' : '&' ) . 'password-reset=true';
		}
		$back     = $request;
		$incoming = self::same_site_target( (string) ( $c['redirect_to'] ?? '' ) );
		if ( '' !== $incoming && ! self::same_path( $incoming, $sign_in ) ) {
			$back = $incoming;
		}
		if ( 0 === strpos( $back, '/' ) && 0 !== strpos( $back, '//' ) ) {
			// The request path starts at the host's root, so it already holds the folder of a site installed in a
			// subdirectory: it joins the site's origin, where home_url() would repeat the folder.
			$home   = (array) \wp_parse_url( \home_url() );
			$origin = ( $home['scheme'] ?? 'https' ) . '://' . ( $home['host'] ?? '' ) . ( isset( $home['port'] ) ? ':' . $home['port'] : '' );
			$back   = $origin . $back;
		}
		return $sign_in . ( false === strpos( $sign_in, '?' ) ? '?' : '&' ) . 'redirect_to=' . rawurlencode( $back );
	}

	/**
	 * A return address that stays on this site, or '' (the shape check behind the incoming `redirect_to`, on top of
	 * the caller's `wp_validate_redirect`): a root-relative path, or an http(s) address on the home host with no user
	 * info, backslash or control character.
	 *
	 * @param string $candidate The address the visitor arrived with.
	 * @return string
	 */
	public static function same_site_target( string $candidate ): string {
		$candidate = trim( $candidate );
		// A backslash or control character, written out or percent-encoded, never belongs in a return address.
		if ( '' === $candidate || preg_match( '/[\\\\\x00-\x1f\x7f]|%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i', $candidate ) ) {
			return '';
		}
		if ( 0 === strpos( $candidate, '/' ) ) {
			// A root-relative path; `//host` and an encoded slash straight after the first one can read as another host.
			return 0 === strpos( $candidate, '//' ) || preg_match( '#^/%2f#i', $candidate ) ? '' : $candidate;
		}
		$parts  = (array) \wp_parse_url( $candidate );
		$home   = (array) \wp_parse_url( \home_url() );
		$host   = strtolower( (string) ( $parts['host'] ?? '' ) );
		$scheme = strtolower( (string) ( $parts['scheme'] ?? '' ) );
		$home_s = strtolower( (string) ( $home['scheme'] ?? 'https' ) );
		if ( '' === $host || ! in_array( $scheme, array( 'http', 'https' ), true ) || isset( $parts['user'] ) || isset( $parts['pass'] ) ) {
			return '';
		}
		// The scheme is the site's own (an http address on an https site is another origin), and an explicit default port
		// counts as no port.
		$port      = static fn( array $u, string $s ): int => (int) ( $u['port'] ?? ( 'https' === $s ? 443 : 80 ) );
		$same_port = $port( $parts, $scheme ) === $port( $home, $home_s );
		if ( $scheme !== $home_s || $host !== strtolower( (string) ( $home['host'] ?? '' ) ) || ! $same_port ) {
			return '';
		}
		return $candidate;
	}

	/**
	 * The redirect after registration or login, as a pure function: WooCommerce's own `$redirect` unless it is the
	 * page the visitor came from and that page holds the setting.
	 *
	 * @param string $redirect    WooCommerce's chosen address.
	 * @param string $referer     The page the form was posted from.
	 * @param string $destination The referring page's setting, resolved ('' when it holds none).
	 * @return string
	 */
	public static function after_auth_target( string $redirect, string $referer, string $destination ): string {
		$destination = trim( $destination );
		if ( '' === $destination || '' === $referer || ! self::same_page( $redirect, $referer ) || self::same_page( $referer, $destination ) ) {
			return $redirect;
		}
		return $destination;
	}

	/**
	 * The resolved destination of the first sgs/account block with the setting in a parsed block tree.
	 *
	 * @param array $blocks Parsed blocks.
	 * @param int   $depth  Levels of synced patterns still to follow.
	 * @return string '' when none.
	 */
	public static function destination_in_blocks( array $blocks, int $depth = 3 ): string {
		return self::find_in_blocks( $blocks, array( __CLASS__, 'resolve' ), $depth );
	}

	/**
	 * The resolved sign-in page address of the first card-view sgs/account block that has one, in a parsed block tree.
	 *
	 * @param array $blocks Parsed blocks.
	 * @param int   $depth  Levels of synced patterns still to follow.
	 * @return string '' when none.
	 */
	public static function sign_in_url_in_blocks( array $blocks, int $depth = 3 ): string {
		return self::find_in_blocks( $blocks, array( __CLASS__, 'resolve_sign_in' ), $depth );
	}

	/**
	 * The first non-empty value of one attribute over the sgs/account blocks of a parsed tree (a request that is not
	 * the account page itself reads the account page's saved settings this way).
	 *
	 * @param array  $blocks Parsed blocks.
	 * @param string $attr   Attribute name.
	 * @return string '' when no account block sets it.
	 */
	public static function attr_in_blocks( array $blocks, string $attr ): string {
		return self::find_in_blocks(
			$blocks,
			static function ( array $attrs ) use ( $attr ): string {
				return is_scalar( $attrs[ $attr ] ?? null ) ? (string) $attrs[ $attr ] : '';
			},
			3
		);
	}

	/**
	 * The first non-empty result of `$resolver` over the sgs/account blocks of a parsed tree.
	 *
	 * @param array    $blocks   Parsed blocks.
	 * @param callable $resolver Takes a block's attributes, returns an address or ''.
	 * @param int      $depth    Levels of synced patterns still to follow.
	 * @return string '' when none.
	 */
	private static function find_in_blocks( array $blocks, callable $resolver, int $depth ): string {
		foreach ( $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}
			$name  = (string) ( $block['blockName'] ?? '' );
			$attrs = (array) ( $block['attrs'] ?? array() );
			if ( 'sgs/account' === $name ) {
				$url = (string) $resolver( $attrs );
				if ( '' !== $url ) {
					return $url;
				}
			} elseif ( 'core/block' === $name && $depth > 0 && ! empty( $attrs['ref'] ) && function_exists( 'get_post' ) ) {
				$pattern = \get_post( (int) $attrs['ref'] );
				if ( $pattern && 'wp_block' === $pattern->post_type && 'publish' === $pattern->post_status ) {
					$url = self::find_in_blocks( \parse_blocks( (string) $pattern->post_content ), $resolver, $depth - 1 );
					if ( '' !== $url ) {
						return $url;
					}
				}
			}
			$url = self::find_in_blocks( (array) ( $block['innerBlocks'] ?? array() ), $resolver, $depth );
			if ( '' !== $url ) {
				return $url;
			}
		}
		return '';
	}

	/**
	 * One block's sign-in page address: set only for the card view (the in-between view that links on to sign in).
	 *
	 * @param array $attrs Block attributes.
	 * @return string '' when the block is not the card view or has no address.
	 */
	public static function resolve_sign_in( array $attrs ): string {
		if ( 'card' !== (string) ( $attrs['signedOutView'] ?? '' ) ) {
			return '';
		}
		$url = trim( sgs_link_source_href( (string) ( $attrs['signedOutSignInUrlSource'] ?? '' ), trim( (string) ( $attrs['signedOutSignInUrl'] ?? '' ) ) ) );
		if ( '' !== $url && '/' === $url[0] && 0 !== strpos( $url, '//' ) ) {
			$url = \home_url( $url );
		}
		return $url;
	}

	/**
	 * One block's destination from its attributes.
	 *
	 * @param array $attrs Block attributes.
	 * @return string '' when the setting is empty.
	 */
	public static function resolve( array $attrs ): string {
		$typed  = trim( (string) ( $attrs['signedInRedirectUrl'] ?? '' ) );
		$source = (string) ( $attrs['signedInRedirectUrlSource'] ?? '' );
		if ( '' === $typed && 'account' !== $source ) {
			return '';
		}
		$url = trim( sgs_link_source_href( $source, $typed ) );
		if ( '' !== $url && '/' === $url[0] && 0 !== strpos( $url, '//' ) ) {
			$url = \home_url( $url );
		}
		return $url;
	}

	/**
	 * The setting on one post's content.
	 *
	 * @param int $post_id Post id.
	 * @return string
	 */
	private static function destination_for_post( int $post_id ): string {
		$post = $post_id > 0 ? \get_post( $post_id ) : null;
		if ( ! $post ) {
			return '';
		}
		$content = (string) $post->post_content;
		if ( false === strpos( $content, 'wp:sgs/account' ) && false === strpos( $content, 'wp:block' ) ) {
			return '';
		}
		return self::destination_in_blocks( \parse_blocks( $content ) );
	}

	/**
	 * The card-view sign-in page address on one post's content.
	 *
	 * @param int $post_id Post id.
	 * @return string
	 */
	private static function sign_in_url_for_post( int $post_id ): string {
		$post = $post_id > 0 ? \get_post( $post_id ) : null;
		if ( ! $post ) {
			return '';
		}
		$content = (string) $post->post_content;
		if ( false === strpos( $content, 'wp:sgs/account' ) && false === strpos( $content, 'wp:block' ) ) {
			return '';
		}
		return self::sign_in_url_in_blocks( \parse_blocks( $content ) );
	}

	/**
	 * The `redirect_to` the visitor arrived with, or '' when it is missing, not a plain string (an array in the query) or
	 * off this site (`wp_validate_redirect`).
	 *
	 * @param mixed $raw The request's `redirect_to` value, as PHP read it.
	 * @return string
	 */
	public static function incoming_redirect_to( $raw ): string {
		if ( ! is_string( $raw ) ) {
			return '';
		}
		$url = \esc_url_raw( \wp_unslash( $raw ) );
		return '' === $url ? '' : (string) \wp_validate_redirect( $url, '' );
	}

	/**
	 * Request facts shared by both decisions.
	 *
	 * @return array
	 */
	private static function request_facts(): array {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- reads request facts only; nothing is saved.
		$endpoint = ( function_exists( 'is_wc_endpoint_url' ) && \is_wc_endpoint_url() ) || isset( $_GET['key'], $_GET['id'] ) || isset( $_GET['show-reset-form'] );
		$has_key  = isset( $_GET['key'] ) || isset( $_GET['id'] ) || isset( $_GET['show-reset-form'] ) || isset( $_GET['verify'] ) || isset( $_GET['verify_email'] ) || isset( $_GET['token'] );
		$preview  = \is_preview() || \is_customize_preview() || isset( $_GET['preview'] );
		$back     = self::incoming_redirect_to( $_GET['redirect_to'] ?? null );
		$reset    = ! empty( $_GET['password-reset'] );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$current = function_exists( 'WC' ) && \WC()->query ? (string) \WC()->query->get_current_endpoint() : '';
		return array(
			'endpoint'     => $current,
			'method'       => isset( $_SERVER['REQUEST_METHOD'] ) ? \sanitize_text_field( \wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) : 'GET',
			'request_url'  => isset( $_SERVER['REQUEST_URI'] ) ? \esc_url_raw( \wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '',
			'is_rest'      => defined( 'REST_REQUEST' ) && REST_REQUEST,
			'is_ajax'      => \wp_doing_ajax(),
			'is_cron'      => \wp_doing_cron(),
			'is_admin'     => \is_admin(),
			'is_preview'   => $preview,
			'has_endpoint' => $endpoint,
			'has_key'      => $has_key,
			'redirect_to'  => $back,
			'password_reset' => $reset,
		);
	}

	/**
	 * `wp`: on a lost-password screen of the account page whose card-view block has `lostPasswordOnSignInPage` on, the page
	 * shows the content of the sign-in page that block links to. Only a published page of this site that holds an sgs/account
	 * block stands in; anything else leaves the account page as it is.
	 */
	public static function show_sign_in_layout(): void {
		if ( \is_admin() || ! \is_singular() || ! function_exists( 'is_wc_endpoint_url' ) || ! \is_wc_endpoint_url( 'lost-password' ) ) {
			return;
		}
		$post = \get_queried_object();
		if ( ! $post instanceof \WP_Post ) {
			return;
		}
		$content = self::sign_in_layout_content( $post );
		if ( '' === $content ) {
			return;
		}
		Account_Lost_Password::$on_sign_in_page = true;
		// The queried post object is the one the loop and the Post Content block read; nothing is saved.
		$post->post_content = $content;
		if ( isset( $GLOBALS['wp_query']->posts[0] ) && $GLOBALS['wp_query']->posts[0] instanceof \WP_Post && (int) $GLOBALS['wp_query']->posts[0]->ID === (int) $post->ID ) {
			$GLOBALS['wp_query']->posts[0]->post_content = $content;
		}
		if ( isset( $GLOBALS['post'] ) && $GLOBALS['post'] instanceof \WP_Post && (int) $GLOBALS['post']->ID === (int) $post->ID ) {
			$GLOBALS['post']->post_content = $content;
		}
	}

	/**
	 * The content of the sign-in page that stands in on an account page's lost-password screens, or ''.
	 *
	 * @param \WP_Post $account The account page.
	 * @return string
	 */
	public static function sign_in_layout_content( \WP_Post $account ): string {
		$blocks = \parse_blocks( (string) $account->post_content );
		$url    = self::find_in_blocks(
			$blocks,
			static fn( array $attrs ): string => empty( $attrs['lostPasswordOnSignInPage'] ) ? '' : self::resolve_sign_in( $attrs ),
			3
		);
		$id   = '' === $url ? 0 : (int) \url_to_postid( (string) strtok( $url, '?' ) );
		$page = $id > 0 && (int) $account->ID !== $id ? \get_post( $id ) : null;
		if ( ! $page instanceof \WP_Post || 'publish' !== $page->post_status || '' !== (string) $page->post_password || false === strpos( (string) $page->post_content, 'wp:sgs/account' ) ) {
			return '';
		}
		return (string) $page->post_content;
	}

	/** `template_redirect`: a signed-in visitor on a page that holds the setting goes to its destination; a signed-out visitor on the card-view account page goes to the sign-in page. */
	public static function maybe_redirect(): void {
		if ( ! \is_singular() ) {
			return;
		}
		$post = \get_queried_object();
		if ( ! $post instanceof \WP_Post ) {
			return;
		}
		$signed_in = \is_user_logged_in();
		if ( $signed_in ) {
			$address = self::destination_for_post( (int) $post->ID );
			$key     = 'destination';
		} else {
			$address = self::sign_in_url_for_post( (int) $post->ID );
			$key     = 'sign_in_url';
		}
		if ( '' === $address ) {
			return;
		}
		$facts  = self::request_facts() + array(
			'logged_in' => $signed_in,
			$key        => $address,
		);
		$target = $signed_in ? self::decide( $facts ) : self::decide_signed_out( $facts );
		if ( null !== $target ) {
			\wp_safe_redirect( $target, 302 );
			exit;
		}
	}

	/**
	 * `woocommerce_registration_redirect` / `woocommerce_login_redirect`: the destination in one hop when WooCommerce
	 * would return the visitor to a referring page that holds the setting.
	 *
	 * @param mixed $redirect WooCommerce's chosen address.
	 * @return mixed
	 */
	public static function after_auth( $redirect ) {
		if ( ! is_string( $redirect ) ) {
			return $redirect;
		}
		$referer = (string) \wp_get_referer();
		if ( '' === $referer ) {
			return $redirect;
		}
		$post_id = (int) \url_to_postid( $referer );
		return self::after_auth_target( $redirect, $referer, self::destination_for_post( $post_id ) );
	}
}
