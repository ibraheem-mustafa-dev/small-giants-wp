<?php
/**
 * The nav drawer's close icon line thickness (`closeIconStrokeWidth`, one CSS length): printed as `stroke-width` on the
 * close button's glyph and nothing at all when unset, so an existing drawer renders as before. The theme's shop filter
 * drawer offers the same thickness (`sgs_shop_filter_close_stroke`).
 *
 * Renders the real src/blocks/nav-drawer/render.php through the QA harness.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavDrawerCloseIconThicknessTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavDrawerCloseIconThicknessTest extends TestCase {

	/**
	 * The drawer's rendered CSS for these attributes.
	 *
	 * @param array<string, mixed> $attrs Extra attributes.
	 */
	private function css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgsnd' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/nav-drawer --attrs-file ' . escapeshellarg( $file )
				. ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = strpos( $out, '{"ok"' ); // The render may print PHP warnings ahead of the JSON.
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed' );
		return (string) $decoded['css'];
	}

	public function test_a_thickness_prints_stroke_width_on_the_close_glyph(): void {
		$css = $this->css( array( 'closeIconStrokeWidth' => '3px' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__close svg\{[^}]*stroke-width:3px;[^}]*\}/', $css );
	}

	public function test_a_decimal_pixel_length_and_a_font_relative_length_are_kept(): void {
		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__close svg\{[^}]*stroke-width:1\.5px;/', $this->css( array( 'closeIconStrokeWidth' => '1.5px' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__close svg\{[^}]*stroke-width:0\.1em;/', $this->css( array( 'closeIconStrokeWidth' => '0.1em' ) ) );
	}

	public function test_the_thickness_sits_beside_the_size_without_changing_it(): void {
		$css = $this->css(
			array(
				'closeIconSize'        => array( 'desktop' => '30px' ),
				'closeIconStrokeWidth' => '3px',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__close svg\{[^}]*width:30px;/', $css, 'the size still prints' );
		$this->assertMatchesRegularExpression( '/\.sgs-nav-drawer__close svg\{[^}]*stroke-width:3px;/', $css, 'and the thickness beside it' );
	}

	public function test_unset_or_unsafe_prints_nothing(): void {
		$this->assertStringNotContainsString( 'stroke-width', $this->css( array() ), 'control: unset prints nothing' );
		$this->assertStringNotContainsString( 'stroke-width', $this->css( array( 'closeIconStrokeWidth' => '' ) ), 'control: an empty string prints nothing' );
		$this->assertStringNotContainsString( 'stroke-width', $this->css( array( 'closeIconStrokeWidth' => '2px;}body{color:red' ) ), 'a CSS break-out prints nothing' );
	}

	public function test_the_block_declares_the_thickness_as_one_length_on_the_close_icon_element(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/nav-drawer/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$this->assertSame( 'string', $json['attributes']['closeIconStrokeWidth']['type'] ?? null );
		$this->assertSame( '', $json['attributes']['closeIconStrokeWidth']['default'] ?? null, 'blank by default: an existing drawer renders as before' );
		$this->assertSame( 'closeIconStrokeWidth', $json['supports']['sgs']['elements']['closeIcon']['attrMap']['css:stroke-width'] ?? null );
	}
}
