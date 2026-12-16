<?php
// The one core function the offline runner's stubs lack that the signed-out card calls: add_query_arg() builds the sign-in and
// create-account links (includes/account/helpers-account-signed-out.php::sgs_account_page_url; without it a render with
// `signedOutView: card` stops on "Call to undefined function add_query_arg()", so the card's buttons and every setting that
// paints them were never tested). It appends the query arguments to a URL or path. Declared only when absent, so a runner that
// gains it wins. No absolute path: the runner's working directory is the plugin folder being rendered.
if ( ! function_exists( 'add_query_arg' ) ) {
	function add_query_arg( $key, $value = null, $url = null ) {
		if ( is_array( $key ) ) {
			$url    = null === $value ? '' : $value;
			$params = $key;
		} else {
			$url    = null === $url ? '' : $url;
			$params = array( $key => $value );
		}
		$url = (string) $url;
		return $url . ( false === strpos( $url, '?' ) ? '?' : '&' ) . http_build_query( $params );
	}
}
require getcwd() . '/src/blocks/account/render.php';
