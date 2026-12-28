<?php
/**
 * Standalone runner: the cursor-field `image-reveal` layer colour (Spec 38A FR-38A-34) reaches the page's `<style>` rule as
 * `--sgs-cursor-field-layer-colour`, a colour the motion document accepts only, and an unset value prints nothing.
 * The wash's two strengths are the two ends of one veil: both ride the resting rule, and hovering changes neither.
 *
 *   php plugins/sgs-blocks/tests/php/run-fx-cursor-field-layer-colour-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// CLI test harness (not shipped code).
// phpcs:disable

namespace {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
	define( 'SGS_BLOCKS_PATH', dirname( __DIR__, 2 ) . '/' );
	define( 'SGS_BLOCKS_URL', 'https://example.test/wp-content/plugins/sgs-blocks/' );
	define( 'SGS_BLOCKS_VERSION', 'test' );

	function wp_get_global_settings( $path = array() ) {
		$theme  = json_decode( (string) file_get_contents( dirname( __DIR__, 4 ) . '/theme/sgs-theme/theme.json' ), true );
		$custom = $theme['settings']['custom'] ?? array();
		return array( 'custom' ) === $path ? $custom : array( 'custom' => $custom );
	}

	/** The attachment's URL: a plain upload, and one carrying every character the helper must encode. */
	function wp_get_attachment_image_url( int $id, string $size = 'large' ) {
		if ( 7 === $id ) {
			return 'https://example.test/wp-content/uploads/a"b\'c(d)e<f>g.jpg';
		}
		return 3457 === $id ? 'https://example.test/wp-content/uploads/2026/09/photo-576x1024.jpeg' : false;
	}

	require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-motion-registry.php';
	require_once __DIR__ . '/stubs/motion-render-stubs.php';
	require_once dirname( __DIR__, 2 ) . '/includes/helpers-global-settings.php';

	if ( ! function_exists( 'esc_html' ) ) {
		function esc_html( $value ): string {
			return htmlspecialchars( (string) $value, ENT_QUOTES, 'UTF-8' );
		}
	}
	if ( ! function_exists( 'esc_url_raw' ) ) {
		function esc_url_raw( $value ): string {
			return str_replace( ' ', '%20', (string) $value );
		}
	}

	$GLOBALS['ci_fail']  = 0;
	$GLOBALS['ci_count'] = 0;
	function ci_check( bool $ok, string $label ): void {
		++$GLOBALS['ci_count'];
		$GLOBALS['ci_fail'] += $ok ? 0 : 1;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . PHP_EOL;
	}

	\SGS\Blocks\Motion\Sgs_Motion_Renderer::register();
	foreach ( array( 'fx-token-match', 'fx-root-offset', 'fx-cursor-field' ) as $file ) {
		require_once dirname( __DIR__, 2 ) . "/includes/$file.php";
	}

	function ci_render( $colour, array $extra = array() ): string {
		\SGS\Blocks\Motion\Sgs_Motion_Renderer::reset();
		$GLOBALS['sgs_collected_css'] = array();
		$layer = array(
			'id'     => 'cf1',
			'effect' => 'cursor-field',
			'values' => array_filter( array( 'field' => 'image-reveal', 'radius' => 0, 'hoverRadius' => 90, 'layerColour' => $colour ), static fn( $v ) => null !== $v ) + $extra,
		);
		$block = array( 'blockName' => 'sgs/container', 'attrs' => array( 'sgsMotion' => array( 'v' => 1, 'elements' => array( 'root' => array( 'effects' => array( $layer ) ) ) ) ) );
		$block = \SGS\Blocks\Motion\Sgs_Motion_Renderer::open_frame( $block, $block, null );
		return (string) apply_filters( 'render_block', '<div class="wp-block-sgs-container sgs-container"><div class="sgs-container__inner">Card</div></div>', $block );
	}

	/** The block's CSS text: the collector's rules (the collector hoists the block's `<style>`), else the `<style>` still in the markup. */
	function ci_style( string $html ): string {
		$collected = implode( '', array_map( 'strval', $GLOBALS['sgs_collected_css'] ?? array() ) );
		if ( '' !== $collected ) {
			return $collected;
		}
		return 1 === preg_match( '#<style>(.*?)</style>#s', $html, $hit ) ? $hit[1] : '';
	}

	$set = ci_style( ci_render( '#eaf4f7' ) );
	ci_check( false !== strpos( $set, '--sgs-cursor-field-layer-colour:#eaf4f7' ), 'a hex layer colour prints --sgs-cursor-field-layer-colour: ' . substr( $set, 0, 200 ) );

	$short = ci_style( ci_render( '#fff' ) );
	ci_check( false !== strpos( $short, '--sgs-cursor-field-layer-colour:#fff' ), 'a short hex layer colour prints as written' );

	// Negative controls: unset prints nothing, and a value that is neither a hex literal nor a slug cannot reach the rule.
	$unset = ci_style( ci_render( null ) );
	ci_check( '' !== $unset && false === strpos( $unset, '--sgs-cursor-field-layer-colour' ), 'an unset layer colour prints no declaration (the rule still rendered)' );
	$hostile = ci_style( ci_render( 'red;}</style><script>x' ) );
	ci_check( false === strpos( $hostile, '--sgs-cursor-field-layer-colour' ) && false === strpos( $hostile, '<script' ), 'a hostile value is dropped' );

	// The veil fades from its first strength to its second: both rest, neither is a hover look.
	$veil = ci_style( ci_render( null, array( 'washOpacityStart' => 0.6, 'washOpacityEnd' => 0.2, 'touchMode' => 'circle' ) ) );
	preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $veil, $rules, PREG_SET_ORDER );
	$rest  = '';
	$hover = '';
	foreach ( $rules as $rule ) {
		if ( false !== strpos( $rule[1], ':hover' ) ) {
			$hover .= $rule[2];
		} else {
			$rest .= $rule[2];
		}
	}
	ci_check( false !== strpos( $rest, '--sgs-cursor-field-wash:0.6' ) && false !== strpos( $rest, '--sgs-cursor-field-wash-end:0.2' ), 'both wash strengths rest on the paint slot: ' . substr( $veil, 0, 400 ) );
	ci_check( false === strpos( $hover, '--sgs-cursor-field-wash' ) && false === strpos( $veil, '--sgs-cursor-field-tap-wash' ), 'hover and tap change no wash strength' );
	$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/assets/css/fx-cursor-field.css' );
	ci_check( 1 === preg_match( '/linear-gradient\(\s*180deg,[^;]*var\(--sgs-cursor-field-wash\)[^;]*var\(--sgs-cursor-field-wash-end\)/', $sheet ), 'the stylesheet paints the veil from the first strength down to the second' );

	echo PHP_EOL . ( $GLOBALS['ci_fail'] ? 'FAILED' : 'OK' ) . ': ' . ( $GLOBALS['ci_count'] - $GLOBALS['ci_fail'] ) . ' of ' . $GLOBALS['ci_count'] . ' checks' . PHP_EOL;
	exit( $GLOBALS['ci_fail'] ? 1 : 0 );
}
