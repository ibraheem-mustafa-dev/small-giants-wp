<?php
/**
 * One shared close-offset shape for every block that draws a close part (R114): `closeOffset` is a {desktop,tablet,mobile}
 * tier object of {x,y} in px, clamped to -40..40, printed as translate() on the close part. sgs/nav-drawer (its template) and
 * sgs/modal read it through the same helper (includes/helpers-close-offset.php), and a block with the offset unset prints
 * nothing, so no existing site changes.
 *
 * Run: php vendor/bin/phpunit --filter CloseOffsetSharedShapeTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class CloseOffsetSharedShapeTest extends TestCase {
	use BlockHarnessRenderTrait;

	/** All the CSS a render prints: the harness's collected style plus any inline style tag. */
	private function css_of( string $slug, array $attrs ): string {
		$out = $this->render_block( $slug, $attrs );
		return $out['css'] . ( preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $out['html'], $m ) ? implode( '', $m[1] ) : '' );
	}

	/** The nav drawer's rendered CSS (it prints PHP warnings ahead of the JSON when no default attribute is applied, as its other tests allow). */
	private function drawer_css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = tempnam( sys_get_temp_dir(), 'sgsnd' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/nav-drawer --attrs-file ' . escapeshellarg( $file ) . ' --context-file ' . escapeshellarg( $file ) . ' --global-settings-file ' . escapeshellarg( $file ) . ' 2>&1' );
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = json_decode( false === $start ? $out : substr( $out, $start ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		return (string) $decoded['css'];
	}

	/** The rules whose selector names the modal's close button. */
	private function modal_close_rules( array $attrs ): string {
		preg_match_all( '/[^{}]*__close(?![-_a-z])[^{}]*\{[^}]*\}/', $this->css_of( 'sgs/modal', array( 'triggerText' => 'Size guide' ) + $attrs ), $r );
		return implode( "\n", $r[0] );
	}

	public function test_helper_resolves_a_tier_clamped_and_inheriting_downwards(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/render-helpers.php';
		$raw = array(
			'desktop' => array( 'x' => 8, 'y' => 4 ),
			'mobile'  => array( 'x' => 100, 'y' => -100 ),
		);
		$this->assertSame( array( 'x' => 8.0, 'y' => 4.0 ), sgs_close_offset_resolve( $raw, 'desktop' ) );
		$this->assertSame( array( 'x' => 8.0, 'y' => 4.0 ), sgs_close_offset_resolve( $raw, 'tablet' ), 'a tier left blank takes the tier above' );
		$this->assertSame( array( 'x' => 40.0, 'y' => -40.0 ), sgs_close_offset_resolve( $raw, 'mobile' ), 'clamped to -40..40' );
		$this->assertSame( array( 'x' => 0.0, 'y' => 0.0 ), sgs_close_offset_resolve( array( 'desktop' => array( 'x' => 'wide', 'y' => null ) ), 'desktop' ), 'a non-number is 0' );
		$this->assertSame( array( 'x' => 0.0, 'y' => 0.0 ), sgs_close_offset_resolve( 'junk', 'desktop' ) );
	}

	public function test_helper_prints_nothing_when_unset_or_all_zero_and_a_media_rule_only_where_a_tier_differs(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/render-helpers.php';
		$this->assertSame( '', sgs_close_offset_css( array(), '.x .close' ) );
		$this->assertSame( '', sgs_close_offset_css( array( 'desktop' => array( 'x' => 0, 'y' => 0 ) ), '.x .close' ) );
		$one = sgs_close_offset_css( array( 'desktop' => array( 'x' => 8, 'y' => 4 ) ), '.x .close' );
		$this->assertSame( '.x .close{transform:translate(8px,4px);}', $one, 'tablet and mobile take desktop, so no media rule' );
		$two = sgs_close_offset_css( array( 'desktop' => array( 'x' => 8, 'y' => 4 ), 'mobile' => array( 'x' => -6, 'y' => 0 ) ), '.x .close' );
		$this->assertStringContainsString( '.x .close{transform:translate(8px,4px);}', $two );
		$this->assertStringContainsString( '{.x .close{transform:translate(-6px,0px);}}', $two, 'the mobile tier that differs gets its own media rule' );
		$this->assertSame( 1, substr_count( $two, '@media' ), 'tablet equals desktop, so only the mobile media rule is printed' );
	}

	public function test_modal_close_offset_moves_the_close_button(): void {
		$off = $this->modal_close_rules( array() );
		$on  = $this->modal_close_rules( array( 'closeOffset' => array( 'desktop' => array( 'x' => 8, 'y' => 4 ) ) ) );
		$this->assertStringContainsString( 'translate(8px,4px)', $on, 'the modal close rules: [' . $on . ']' );
		$this->assertStringNotContainsString( 'translate(', $off, 'unset prints no offset: [' . $off . ']' );
	}

	public function test_modal_without_an_offset_prints_the_same_close_rules_as_before(): void {
		$none  = $this->modal_close_rules( array() );
		$empty = $this->modal_close_rules( array( 'closeOffset' => array() ) );
		$zero  = $this->modal_close_rules( array( 'closeOffset' => array( 'desktop' => array( 'x' => 0, 'y' => 0 ) ) ) );
		$this->assertSame( $none, $empty );
		$this->assertSame( $none, $zero, 'an offset of 0,0 is today\'s corner' );
	}

	public function test_modal_offset_follows_the_tiers(): void {
		$on = $this->modal_close_rules( array( 'closeOffset' => array( 'desktop' => array( 'x' => 8, 'y' => 4 ), 'mobile' => array( 'x' => -6, 'y' => 2 ) ) ) );
		$this->assertStringContainsString( 'translate(8px,4px)', $on );
		$this->assertStringContainsString( 'translate(-6px,2px)', $on );
	}

	public function test_nav_drawer_still_prints_the_same_offset_through_the_helper(): void {
		$css = $this->drawer_css( array( 'closeOffset' => array( 'desktop' => array( 'x' => 8, 'y' => 4 ), 'tablet' => array( 'x' => 100, 'y' => -3 ) ) ) );
		$this->assertStringContainsString( 'translate(8px,4px)', $css );
		$this->assertStringContainsString( 'translate(40px,-3px)', $css, 'the drawer clamps to 40 as before' );
		$this->assertStringNotContainsString( '.sgs-nav-drawer__close{position:relative', $this->drawer_css( array() ), 'an unset offset at the default placement prints no close rule' );
	}
}
