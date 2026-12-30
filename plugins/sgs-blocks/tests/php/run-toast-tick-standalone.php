<?php
/**
 * The toast's success glyph: a plain tick on a site that draws a disc behind the icon, the circled tick on one that does not.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-toast-tick-standalone.php
 */

define( 'ABSPATH', __DIR__ );
$GLOBALS['sgs_custom'] = array();

function add_action() {}
function is_admin() {
	return false;
}
function plugins_url( $path ) {
	return $path;
}
function wp_enqueue_style() {}
function home_url( $path ) {
	return $path;
}
function esc_url( $url ) {
	return $url;
}
function esc_html_e( $text ) {
	echo $text;
}
function esc_attr_e( $text ) {
	echo $text;
}
function sgs_get_lucide_icon( $name ) {
	return '<svg data-icon="' . $name . '"></svg>';
}
function wp_get_global_settings( $path = array() ) {
	// The shared reader asks for the whole tree and indexes `custom` itself.
	return array() === $path ? array( 'custom' => $GLOBALS['sgs_custom'] ) : array();
}

require dirname( __DIR__, 2 ) . '/includes/helpers-global-settings.php';
require dirname( __DIR__, 2 ) . '/includes/class-sgs-toast.php';

\SGS\Blocks\Sgs_Toast::request();

$failures = 0;
$cases    = array(
	'no toast tokens'        => array( array(), 'circle-check' ),
	'tokens with no disc'    => array( array( 'toast' => array( 'background' => '#111' ) ), 'circle-check' ),
	'a transparent disc'     => array( array( 'toast' => array( 'iconBackground' => 'transparent' ) ), 'circle-check' ),
	'a disc behind the icon' => array( array( 'toast' => array( 'iconBackground' => 'var(--wp--preset--color--accent)' ) ), 'check' ),
);
foreach ( $cases as $name => list( $custom, $want ) ) {
	$GLOBALS['sgs_custom'] = $custom;
	ob_start();
	\SGS\Blocks\Sgs_Toast::render();
	$html = ob_get_clean();
	$ok   = false !== strpos( $html, 'data-icon="' . $want . '"' ) && false !== strpos( $html, 'data-icon="circle-x"' );
	echo ( $ok ? 'PASS ' : 'FAIL ' ) . $name . ': success glyph ' . $want . PHP_EOL;
	$failures += $ok ? 0 : 1;
}
echo ( $failures ? $failures . ' failed' : 'All passed' ) . PHP_EOL;
exit( $failures ? 1 : 0 );
