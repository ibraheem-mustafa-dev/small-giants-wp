<?php
/**
 * A product page stops waiting for jQuery before it paints, when nothing on that page can tell the difference.
 *
 * WordPress prints jQuery and jQuery Migrate in the head, where they block the parser. Deferring them is safe only when every script that
 * could use jQuery runs after them, so the rule reads the finished page rather than a list of plugins, and adds `defer`
 * to the two tags only when all of these hold for every script printed after jQuery:
 *
 * - a script that depends on jQuery (by the script registry) is itself deferred, or held back to run later
 *   (`express-defer.php` prints the payment plugin's scripts as `text/plain`);
 * - no inline script, and no `on…` attribute, mentions jQuery;
 * - no inline script adds a script of its own, and no tag manager is on the page: either can run any code at any time;
 * - a script that still runs during parsing, or `async`, comes from WordPress, WooCommerce or SGS, none of which uses
 *   jQuery without declaring it.
 *
 * One miss leaves the page exactly as it was. `add_filter( 'sgs_defer_product_jquery', '__return_false' )` switches it
 * off.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Whether a registered script depends on jQuery, directly or through another script.
 *
 * @param string   $handle Script handle.
 * @param string[] $seen   Handles already walked.
 * @return bool
 */
function sgs_script_depends_on_jquery( string $handle, array &$seen = array() ): bool {
	$registered = wp_scripts()->registered[ $handle ] ?? null;
	if ( ! $registered || isset( $seen[ $handle ] ) ) {
		return false;
	}
	$seen[ $handle ] = true;
	foreach ( (array) $registered->deps as $dependency ) {
		if ( in_array( $dependency, array( 'jquery', 'jquery-core', 'jquery-migrate' ), true )
			|| sgs_script_depends_on_jquery( (string) $dependency, $seen ) ) {
			return true;
		}
	}
	return false;
}

/**
 * The value of one attribute of a script tag, or null when the tag does not carry it (a bare attribute gives '').
 *
 * @param string $attributes The tag's attribute text.
 * @param string $name       Attribute name.
 * @return string|null
 */
function sgs_script_attribute( string $attributes, string $name ): ?string {
	// Quoted values are consumed whole, so a word inside one (`data-wp-strategy="defer"`) never reads as an attribute.
	preg_match_all( '/([^\s=\/>"\']+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'>]+)))?/', $attributes, $found, PREG_SET_ORDER );
	foreach ( $found as $attribute ) {
		if ( 0 === strcasecmp( $attribute[1], $name ) ) {
			return ( $attribute[2] ?? '' ) . ( $attribute[3] ?? '' ) . ( $attribute[4] ?? '' );
		}
	}
	return null;
}

/**
 * Add `defer` to the page's jQuery tags when the rule in this file's header holds; otherwise return the page unchanged.
 *
 * @param string   $html      The finished page.
 * @param callable $depends   Given a handle, whether it depends on jQuery.
 * @param string[] $own_paths URL path fragments of code known not to use jQuery undeclared.
 * @return string
 */
function sgs_defer_jquery_in_page( string $html, callable $depends, array $own_paths ): string {
	$jquery = '/<script\b[^>]*\bid=(["\'])jquery-core-js\1[^>]*>/';
	if ( ! preg_match( $jquery, $html, $match, PREG_OFFSET_CAPTURE ) ) {
		return $html;
	}
	$from = $match[0][1];

	if ( preg_match( '/<[a-z][^>]*\son[a-z]+\s*=\s*("[^"]*jQuery[^"]*"|\'[^\']*jQuery[^\']*\')/i', $html ) ) {
		return $html;
	}

	if ( false === preg_match_all( '/<script\b((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>(.*?)<\/script>/is', $html, $scripts, PREG_SET_ORDER | PREG_OFFSET_CAPTURE ) ) {
		return $html;
	}

	foreach ( $scripts as $script ) {
		if ( $script[0][1] <= $from ) {
			continue;
		}
		$attributes = $script[1][0];
		$body       = $script[2][0];
		$type       = strtolower( (string) sgs_script_attribute( $attributes, 'type' ) );
		if ( ! in_array( $type, array( '', 'text/javascript', 'application/javascript', 'module' ), true ) ) {
			continue; // Data, rules, or a script held back to run later.
		}
		$src = sgs_script_attribute( $attributes, 'src' );

		if ( null === $src ) {
			// An inline module runs in order with the deferred scripts, after jQuery.
			if ( 'module' === $type ) {
				continue;
			}
			if ( preg_match( '/\bjQuery\b|(?<![\w$.])\$\s*[(.]|createElement\s*\(\s*["\']script["\']|googletagmanager|\bgtag\s*\(/', $body ) ) {
				return $html;
			}
			continue;
		}

		if ( false !== strpos( $src, 'googletagmanager' ) ) {
			return $html;
		}
		$handle = preg_replace( '/-js$/', '', (string) sgs_script_attribute( $attributes, 'id' ) );
		if ( 'jquery-migrate' === $handle ) {
			continue;
		}
		$async    = null !== sgs_script_attribute( $attributes, 'async' );
		$deferred = ! $async && ( 'module' === $type || null !== sgs_script_attribute( $attributes, 'defer' ) );
		if ( $deferred ) {
			continue;
		}
		if ( '' !== $handle && $depends( $handle ) ) {
			return $html;
		}
		$own = false;
		foreach ( $own_paths as $path ) {
			$own = $own || false !== strpos( $src, $path );
		}
		if ( ! $own ) {
			return $html;
		}
	}

	return (string) preg_replace_callback(
		'/<script\b(?=[^>]*\bid=(["\'])jquery-(?:core|migrate)-js\1)(?![^>]*\s(?:defer|async)[\s=>])/',
		static function ( array $tag ): string {
			return $tag[0] . ' defer';
		},
		$html
	);
}

/**
 * The output buffer's callback.
 *
 * @param string $html The finished page.
 * @return string
 */
function sgs_defer_product_jquery_buffer( string $html ): string {
	$own_paths = array();
	foreach ( array( includes_url(), plugins_url( '', WC_PLUGIN_FILE ) . '/', defined( 'SGS_BLOCKS_URL' ) ? SGS_BLOCKS_URL : '', get_template_directory_uri() . '/' ) as $url ) {
		$path = (string) wp_parse_url( $url, PHP_URL_PATH );
		if ( '' !== $path && '/' !== $path ) {
			$own_paths[] = $path;
		}
	}
	return sgs_defer_jquery_in_page(
		$html,
		static function ( string $handle ): bool {
			$seen = array();
			return sgs_script_depends_on_jquery( $handle, $seen );
		},
		$own_paths
	);
}

/**
 * Buffer single product pages only.
 *
 * @return void
 */
function sgs_defer_product_jquery_start(): void {
	if ( ! function_exists( 'is_product' ) || ! is_product() || ! defined( 'WC_PLUGIN_FILE' ) ) {
		return;
	}
	if ( ! apply_filters( 'sgs_defer_product_jquery', true ) ) {
		return;
	}
	ob_start( __NAMESPACE__ . '\\sgs_defer_product_jquery_buffer' );
}
add_action( 'template_redirect', __NAMESPACE__ . '\\sgs_defer_product_jquery_start', 1 );
