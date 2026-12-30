<?php
/**
 * Standalone runner for Sgs_Motion_Background_Lottie (Spec 38A FR-38A-52): when a background block's `background`
 * part holds a `lottie` layer, the wrapper prints a holder the player can mount in, with the image inside as poster.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-motion-background-lottie-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped

// phpcs:disable WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents

use SGS\Blocks\Motion\Sgs_Motion_Background_Lottie as Holder;

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}
require_once dirname( __DIR__, 2 ) . '/includes/motion/class-sgs-motion-background-lottie.php';

$pass = 0;
$fail = 0;
$ok   = static function ( bool $cond, string $label ) use ( &$pass, &$fail ): void {
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	$cond ? ++$pass : ++$fail;
};

$layer = static fn( string $part, string $effect ): array => array(
	'sgsMotion' => array(
		'v'        => 1,
		'elements' => array(
			$part => array(
				'effects' => array(
					array(
						'id'     => 'x',
						'effect' => $effect,
						'values' => array( 'file' => 4079 ),
					),
				),
			),
		),
	),
);
$ok( Holder::has_layer( $layer( 'background', 'lottie' ) ), 'a lottie layer on the background part needs the holder' );
$ok( ! Holder::has_layer( $layer( 'background', 'ken-burns' ) ), 'a ken-burns layer on the background part keeps the plain image' );
$ok( ! Holder::has_layer( $layer( 'wrapper', 'lottie' ) ), 'a lottie layer on another part prints no holder' );
$ok( ! Holder::has_layer( array() ) && ! Holder::has_layer( array( 'sgsMotion' => array( 'elements' => array( 'background' => array( 'effects' => 'bad' ) ) ) ) ), 'no motion, or an effects value that is not a list: no holder' );

$poster = '<img class="' . Holder::POSTER_CLASS . '" src="a.jpg" alt="" aria-hidden="true" />';
$html   = Holder::holder( $poster );
$ok( 1 === preg_match( '/^<div class="sgs-container__image-bg sgs-container__lottie-bg" aria-hidden="true"><img /', $html ) && str_ends_with( $html, '</div>' ), 'the holder carries the background part class and the old holder class, hidden from assistive technology, around the poster' );
$ok( 1 === substr_count( $html, 'sgs-container__image-bg' ), 'only the holder carries the part class, so the motion renderer stamps the layer on it alone' );
$ok( '<div class="sgs-container__image-bg sgs-container__lottie-bg" aria-hidden="true"></div>' === Holder::holder( '' ), 'with no image the holder is still printed, empty, so the layer has an element' );

// The shared background element is itself the holder (SGS_Background_Media): render the real blocks and read it.
$render = static function ( string $slug, array $attrs ): string {
	$file = tempnam( sys_get_temp_dir(), 'sgslt' );
	file_put_contents( $file, json_encode( (object) $attrs ) );
	$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
	$out     = (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug ' . escapeshellarg( $slug ) . ' --attrs-file ' . escapeshellarg( $file ) );
	unlink( $file );
	$decoded = json_decode( $out, true );
	return is_array( $decoded ) && ! empty( $decoded['ok'] ) ? (string) $decoded['html'] : '';
};
$picture = array(
	'backgroundSource' => array(
		'desktop' => array( 'kind' => 'image', 'id' => 0, 'url' => 'https://example.com/bg.jpg', 'width' => 1600, 'height' => 900 ),
	),
);
$holder_open = '<div class="sgs-bg-media sgs-container__lottie-bg" aria-hidden="true">';
foreach ( array( 'sgs/container', 'sgs/hero' ) as $slug ) {
	$with = $render( $slug, $picture + $layer( 'background', 'lottie' ) );
	$ok( 1 === substr_count( $with, 'sgs-container__lottie-bg' ) && 1 === preg_match( '/' . preg_quote( $holder_open, '/' ) . '<picture\b[^>]*><img src="https:\/\/example\.com\/bg\.jpg"/', $with ), "$slug: one holder, the background element itself, with the image inside as poster" );
	$without = $render( $slug, $picture );
	$ok( false !== strpos( $without, 'sgs-bg-media' ) && false === strpos( $without, 'sgs-container__lottie-bg' ), "$slug: with no lottie layer the background is not a holder" );
}
$ok( false !== strpos( $render( 'sgs/container', $layer( 'background', 'lottie' ) ), $holder_open . '</div>' ), 'sgs/container: with no image the holder is still printed, empty, so the layer has an element' );

$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/fx-lottie.css' );
$ok( 1 === preg_match( '/\.sgs-container__lottie-bg > \.sgs-container__lottie-poster \{[^}]*object-position: inherit;/', $css ), 'fx-lottie.css fills the poster and passes it the holder\'s focal point' );

echo "\n$pass passed, $fail failed\n";
exit( $fail > 0 ? 1 : 0 );
