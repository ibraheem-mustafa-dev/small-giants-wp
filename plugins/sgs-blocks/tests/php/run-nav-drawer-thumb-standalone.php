<?php
/**
 * Standalone runner for the sgs/nav-drawer scrollbar thumb: the drawer's text colour is the thumb
 * only while it stands out from the drawer's ground.
 *
 * It evaluates the tone and thumb sections cut out of the shipped render.php, so a change to the
 * shipped code is a change to what is tested.
 *
 *   php plugins/sgs-blocks/tests/php/run-nav-drawer-thumb-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// CLI test harness (not shipped code).
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing
// phpcs:disable Squiz.PHP.Eval.Discouraged

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}

function esc_attr( $text ): string {
	return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
}

function wp_get_global_settings( array $path ) {
	if ( array( 'color', 'gradients' ) === $path ) {
		return array();
	}
	return array(
		'theme' => array(
			array(
				'slug'  => 'ink',
				'color' => '#1E2A3C',
			),
		),
	);
}

require_once dirname( __DIR__, 2 ) . '/includes/helpers-tokens.php';
require_once dirname( __DIR__, 2 ) . '/includes/helpers-surface-tone.php';

$source = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/nav-drawer/render.php' );
$start  = strpos( $source, '$sgs_nd_tone_opacity = ' );
$end    = strpos( $source, 'Close-button SIZE' );
if ( false === $start || false === $end ) {
	fwrite( STDERR, "FAIL the tone and thumb sections are not in render.php\n" );
	exit( 1 );
}
$section = substr( $source, $start, $end - $start );
$section = substr( $section, 0, (int) strrpos( $section, "\n//" ) );

function thumb_css( string $code, string $text, string $bg, string $gradient ): string {
	$css                   = '';
	$root_sel              = '.d';
	$drawer_text_effective = $text;
	$drawer_bg_raw         = $bg;
	$drawer_bg_paint       = sgs_colour_value( $bg );
	$attributes            = array( 'drawerBgGradient' => $gradient );
	eval( $code );
	return $css;
}

$glow_ramp = 'radial-gradient(80% 50% at 100% 0%, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 60%), linear-gradient(165deg, #0E8BB8 0%, #075E80 100%)';
$cases     = array(
	array( 'dark ink on a stacked dark ground: the site token', 'ink', '#00000000', $glow_ramp, false ),
	array( 'dark ink on a dark flat ground: the site token', 'ink', '#075E80', '', false ),
	array( 'white text on a dark ground: the text colour', '#ffffff', '#075E80', '', true ),
	array( 'dark ink on a light ground: the text colour', 'ink', '#ffffff', '', true ),
	array( 'a ground of no readable tone: the text colour', 'ink', '', '', true ),
	array( 'a gradient text colour: the site token', 'linear-gradient(#000, #fff)', '#ffffff', '', false ),
);
$fail      = 0;
foreach ( $cases as $case ) {
	$got = false !== strpos( thumb_css( $section, $case[1], $case[2], $case[3] ), '--sgs-scrollbar-thumb:' );
	if ( $got !== $case[4] ) {
		++$fail;
	}
	echo ( $got === $case[4] ? 'PASS  ' : 'FAIL  ' ) . $case[0] . "\n";
}
echo "\n==== " . ( count( $cases ) - $fail ) . " passed, $fail failed ====\n";
exit( $fail > 0 ? 1 : 0 );
