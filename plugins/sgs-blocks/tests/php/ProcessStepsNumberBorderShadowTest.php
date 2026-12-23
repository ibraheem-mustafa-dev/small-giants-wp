<?php
/**
 * Step number border and shadow of sgs/process-steps: the number's own border (width, style, flat or gradient colour) and
 * shadow print as scoped rules on `.sgs-process-steps__number` through the shared helpers, and a block that sets none
 * prints neither and keeps its scope class.
 *
 * Every case renders the real render.php in a child process (scripts/qa/lib/render-css-harness.php).
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ProcessStepsNumberBorderShadowTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ProcessStepsNumberBorderShadowTest extends TestCase {

	/**
	 * Render the block and return the harness result.
	 *
	 * @param array<string,mixed> $extra Attributes added to a two-step block.
	 * @return array{html:string,css:string}
	 */
	private function render( array $extra ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs   = array_merge(
			array(
				'steps' => array(
					array(
						'title'       => 'One',
						'description' => 'First step',
						'number'      => '1',
					),
					array(
						'title'       => 'Two',
						'description' => 'Second step',
						'number'      => '2',
					),
				),
			),
			$extra
		);
		$file    = (string) tempnam( sys_get_temp_dir(), 'sgsps' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/process-steps --attrs-file ' . escapeshellarg( $file ) . ' 2>&1' );
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) $decoded['css'],
		);
	}

	/**
	 * A border width box with one width on every side.
	 *
	 * @param string $width CSS length.
	 * @return array<string,string>
	 */
	private function box( string $width ): array {
		return array(
			'top'    => $width,
			'right'  => $width,
			'bottom' => $width,
			'left'   => $width,
		);
	}

	/**
	 * The declarations of every rule whose selector is exactly the number (base rules, not hover or per-step ones).
	 *
	 * @param string $css Scoped CSS.
	 * @return string
	 */
	private function number_rules( string $css ): string {
		preg_match_all( '/\.sgs-process-steps \.sgs-process-steps__number\{((?:[^{}]|\{[^{}]*(?:\{[^{}]*\})?[^{}]*\})*)\}/', $css, $m );
		return implode( "\n", $m[1] );
	}

	/** Negative control: a block that sets none of the settings prints no border and no shadow on the number. */
	public function test_unset_prints_no_border_and_no_shadow(): void {
		$out = $this->render( array() );
		$this->assertStringNotContainsString( 'border-width', $out['css'] );
		$this->assertStringNotContainsString( 'border-style', $out['css'] );
		$this->assertStringNotContainsString( 'box-shadow', $out['css'] );
		$this->assertStringNotContainsString( '__number::before', $out['css'] );
	}

	/** Negative control: the settings at their block.json defaults render exactly what a block saved without them renders, scope class included. */
	public function test_defaults_render_the_same_as_unset(): void {
		$unset    = $this->render( array() );
		$defaults = $this->render(
			array(
				'numberBorderWidth'          => array(),
				'numberBorderStyle'          => 'solid',
				'numberBorderColour'         => '',
				'numberBorderColourGradient' => '',
				'numberShadow'               => '',
				'numberShadowColour'         => '',
			)
		);
		$this->assertSame( $unset['html'], $defaults['html'] );
	}

	/** MUST FAIL on a render.php without the setting: the number had no border. */
	public function test_border_prints_width_style_and_resolved_colour_on_the_number(): void {
		$out   = $this->render(
			array(
				'numberSize'         => array( 'desktop' => '56px' ),
				'numberBorderWidth'  => $this->box( '3px' ),
				'numberBorderStyle'  => 'solid',
				'numberBorderColour' => 'primary',
			)
		);
		$rules = $this->number_rules( $out['css'] );
		$this->assertMatchesRegularExpression( '/border-width:3px 3px 3px 3px/', $rules );
		$this->assertMatchesRegularExpression( '/border-style:solid/', $rules );
		$this->assertMatchesRegularExpression( '/border-color:var\(--wp--preset--color--primary\b/', $rules, 'the palette slug resolves through sgs_colour_value()' );
		$this->assertMatchesRegularExpression( '/width:56px;height:56px/', $rules, 'the number keeps its set size' );
		$this->assertStringNotContainsString( 'border-radius', $rules, 'the number has no radius setting' );
		$this->assertStringNotContainsString( 'style="', $out['html'], 'no inline style (Spec 32)' );
	}

	/** The stylesheet keeps the border inside the number's size. */
	public function test_stylesheet_sizes_the_number_border_box(): void {
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/process-steps/style.css' );
		$this->assertMatchesRegularExpression( '/^\.sgs-process-steps__number \{[^}]*box-sizing: border-box;[^}]*width: var\(--sgs-step-number-size\)/m', $sheet );
	}

	/** MUST FAIL on a render.php without the setting: the number had no shadow. */
	public function test_shadow_prints_a_box_shadow_on_the_number(): void {
		$out   = $this->render(
			array(
				'numberShadow'       => '0 10px 20px -12px',
				'numberShadowColour' => 'accent',
			)
		);
		$rules = $this->number_rules( $out['css'] );
		$this->assertMatchesRegularExpression( '/box-shadow:0px 10px 20px -12px var\(--wp--preset--color--accent\b/', $rules );
		$this->assertStringNotContainsString( 'border-width', $out['css'], 'a shadow alone prints no border' );
		$this->assertStringNotContainsString( 'style="', $out['html'], 'no inline style (Spec 32)' );
	}

	/** A gradient border colour paints the shared masked ring on the number, and the style `none` prints the shared override and no colour. */
	public function test_gradient_ring_and_none_override(): void {
		$width    = $this->box( '2px' );
		$gradient = $this->render(
			array(
				'numberBorderWidth'          => $width,
				'numberBorderColourGradient' => 'linear-gradient(90deg,#111111 0%,#eeeeee 100%)',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-process-steps__number::before\{[^}]*padding:2px;background:linear-gradient\(/', $gradient['css'] );
		$none = $this->render(
			array(
				'numberBorderWidth'  => $width,
				'numberBorderStyle'  => 'none',
				'numberBorderColour' => 'primary',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-process-steps__number\{border-style:none;border-width:0;\}/', $none['css'] );
		$this->assertStringNotContainsString( 'border-color', $none['css'] );
	}

	/** The list layout keeps the border and shadow on the number (only the badge fill is dropped there). */
	public function test_list_layout_keeps_the_border_and_shadow(): void {
		$out   = $this->render(
			array(
				'layout'            => 'list',
				'numberBorderWidth' => $this->box( '1px' ),
				'numberShadow'      => '0 2px 4px 0',
			)
		);
		$rules = $this->number_rules( $out['css'] );
		$this->assertMatchesRegularExpression( '/border-width:1px 1px 1px 1px/', $rules );
		$this->assertMatchesRegularExpression( '/box-shadow:0px 2px 4px 0px /', $rules );
	}
}
