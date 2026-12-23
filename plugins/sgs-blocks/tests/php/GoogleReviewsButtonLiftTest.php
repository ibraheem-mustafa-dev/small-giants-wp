<?php
/**
 * Tests: the two sgs/google-reviews header buttons follow the site's button movement unless the block sets its own.
 *
 * Unset, `buttonHoverLift` prints no rule, so the stylesheet's default applies: it reads the site-wide button preset's
 * hover lift, scale and rotate parts. A number replaces that movement with a lift of that many pixels, and 0 holds the
 * buttons still.
 *
 * Renders the real block in a child process and reads its scoped CSS; reads the block's stylesheet for the default.
 *
 * Run with:
 *   vendor/bin/phpunit --filter GoogleReviewsButtonLiftTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The hover movement of "See all reviews" and "Write a review".
 */
final class GoogleReviewsButtonLiftTest extends TestCase {

	/**
	 * Render the real block and return the generated CSS.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return string The block's scoped CSS.
	 */
	private function css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$prepend = __DIR__ . '/stubs/google-reviews-render-prepend.php';
		$attrs  += array(
			'placeId'    => 'ChIJtestplace',
			'dataSource' => 'inline',
			'reviews'    => array(
				array(
					'author' => 'A',
					'text'   => 'Body.',
					'rating' => 5,
				),
			),
		);
		$file    = tempnam( sys_get_temp_dir(), 'sgsbl' );
		file_put_contents( $file, json_encode( $attrs, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_GR_TEST_MODE=live' );
		putenv( 'SGS_GR_TEST_SETTINGS_PLACE=' );
		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' -d auto_prepend_file=' . escapeshellarg( $prepend )
				. ' ' . escapeshellarg( $harness )
				. ' --slug sgs/google-reviews --attrs-file ' . escapeshellarg( $file ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			putenv( 'SGS_GR_TEST_MODE' );
			putenv( 'SGS_GR_TEST_SETTINGS_PLACE' );
			unlink( $file );
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'the harness must print one JSON object, got: ' . substr( $out, 0, 400 ) );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php must not fatal: ' . ( $decoded['error'] ?? $out ) );
		return (string) ( $decoded['css'] ?? '' );
	}

	/**
	 * The transform declarations written in rules whose selector names either header button.
	 *
	 * @param string $css Scoped CSS.
	 * @return string[]
	 */
	private function button_transforms( string $css ): array {
		preg_match_all( '/([^{}]*sgs-google-reviews__(?:see-all|write-review)[^{}]*)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$found = array();
		foreach ( $rules as $rule ) {
			if ( preg_match( '/(?<![\w-])transform:([^;}]+)/', $rule[2], $m ) ) {
				$found[] = trim( $m[1] );
			}
		}
		return $found;
	}

	public function test_unset_prints_no_rule_so_the_stylesheet_default_applies(): void {
		$this->assertSame( array(), $this->button_transforms( $this->css( array() ) ) );
	}

	public function test_a_number_lifts_both_buttons_by_that_many_pixels(): void {
		$transforms = $this->button_transforms( $this->css( array( 'buttonHoverLift' => 3 ) ) );
		$this->assertNotSame( array(), $transforms );
		$this->assertSame( array( 'translateY(-3px)' ), array_values( array_unique( $transforms ) ) );
	}

	public function test_zero_holds_the_buttons_still(): void {
		$css        = $this->css( array( 'buttonHoverLift' => 0 ) );
		$transforms = $this->button_transforms( $css );
		$this->assertNotSame( array(), $transforms, 'an explicit 0 must print a rule that cancels the site movement' );
		$this->assertSame( array( 'none' ), array_values( array_unique( $transforms ) ) );
		$this->assertMatchesRegularExpression( '/sgs-google-reviews__see-all:hover[^{]*\{[^}]*transform:none/', $css );
		$this->assertMatchesRegularExpression( '/sgs-google-reviews__write-review:hover[^{]*\{[^}]*transform:none/', $css );
	}

	public function test_the_stylesheet_default_reads_the_site_wide_button_preset(): void {
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/google-reviews/style.css' );
		foreach ( array( 'see-all', 'write-review' ) as $button ) {
			$this->assertSame(
				1,
				preg_match( '/:where\(\s*\.sgs-google-reviews__' . $button . ':hover\s*,\s*\.sgs-google-reviews__' . $button . ':focus-visible:where\(:not\([^)]*\)\)\s*\)(?::where\(:not\([^)]*\)\))?\s*\{\s*transform:([^;]+);/', $sheet, $m ),
				"the default hover rule of {$button} sits at zero specificity, so a rule the block prints wins"
			);
			foreach ( array( 'lift', 'scale', 'rotate' ) as $part ) {
				$this->assertStringContainsString( "--wp--custom--button-presets--default--hover-{$part}, )", $m[1], 'no preset part leaves the var() empty, so the button stays still' );
			}
			$this->assertSame( 0, preg_match( '/button-presets--(primary|secondary|outline)--/', $m[1] ), 'the default reads the site-wide preset only, never a named one' );
		}
		$this->assertSame( 0, preg_match( '/"buttonHoverLift":\s*\{[^}]*"default"/', (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/google-reviews/block.json' ) ), 'no default: unset means follow the site' );
	}
}
