<?php
/**
 * R110: a hero prints its section-anchored layers as direct children of the hero root, outside the content band, so
 * `inset:0` measures from the whole section whatever its height comes from.
 *
 * The content goes to the harness through --content-file: a command-line argument loses the `!` of the layer markers on Windows.
 *
 * Run: php vendor/bin/phpunit --filter FixR110Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FixR110Test extends TestCase {

	private function hero_html( array $attrs, string $content ): string {
		$harness   = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f   = tempnam( sys_get_temp_dir(), 'sgsa' );
		$context_f = tempnam( sys_get_temp_dir(), 'sgsc' );
		$content_f = tempnam( sys_get_temp_dir(), 'sgsk' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs ) );
		file_put_contents( $context_f, '{}' );
		file_put_contents( $content_f, $content );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/hero --motion-targets --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --context-file ' . escapeshellarg( $context_f ) . ' --content-file ' . escapeshellarg( $content_f ) . ' 2>&1'
			);
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $context_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $content_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertTrue( is_array( $decoded ) && ( $decoded['ok'] ?? false ), 'render failed: ' . $out );
		return (string) preg_replace( '/<style\b.*?<\/style>/s', '', (string) $decoded['html'] );
	}

	public function test_the_lifted_layer_is_a_direct_child_of_the_hero_root_when_a_band_exists(): void {
		$content = '<h1>Title</h1><!-- sgs:section-layer --><span class="fix-tint-layer"></span><!-- /sgs:section-layer -->';
		$html    = $this->hero_html( array( 'contentWidth' => array( 'desktop' => '1200px' ) ), $content );
		$dom     = new DOMDocument();
		@$dom->loadHTML( '<?xml encoding="utf-8"?><body>' . $html . '</body>' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- HTML5 tags.
		$span = ( new DOMXPath( $dom ) )->query( '//span[contains(@class,"fix-tint-layer")]' )->item( 0 );
		$this->assertNotNull( $span, 'the lifted layer is missing from the hero output: ' . $html );
		$classes = (string) $span->parentNode->getAttribute( 'class' );
		$this->assertStringContainsString( 'sgs-hero ', $classes . ' ', "the layer's parent is [{$classes}], not the hero root" );
		$this->assertStringNotContainsString( 'content-band', $classes, "the layer sits inside the content band [{$classes}] (position:relative, only as tall as the text)" );
	}
	public function test_without_a_band_the_layer_is_still_a_root_child_and_the_content_column_keeps_the_copy(): void {
		$content = '<h1>Title</h1><!-- sgs:section-layer --><span class="fix-tint-layer"></span><!-- /sgs:section-layer -->';
		$html    = $this->hero_html( array(), $content );
		$dom     = new DOMDocument();
		@$dom->loadHTML( '<?xml encoding="utf-8"?><body>' . $html . '</body>' ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- HTML5 tags.
		$xp   = new DOMXPath( $dom );
		$span = $xp->query( '//span[contains(@class,"fix-tint-layer")]' )->item( 0 );
		$this->assertNotNull( $span );
		$this->assertStringContainsString( 'sgs-hero ', (string) $span->parentNode->getAttribute( 'class' ) . ' ' );
		$this->assertSame( 1, $xp->query( '//span[contains(@class,"fix-tint-layer")]' )->length, 'the layer prints once' );
		$this->assertSame( 1, $xp->query( '//*[contains(@class,"sgs-hero__content")]//h1' )->length, 'the copy stays in the content column' );
	}

	public function test_a_hero_with_no_layers_prints_nothing_extra_after_the_band(): void {
		$html = $this->hero_html( array( 'contentWidth' => array( 'desktop' => '1200px' ) ), '<h1>Title</h1>' );
		$this->assertStringNotContainsString( 'section-layer', $html );
		$this->assertMatchesRegularExpression( '#</div></div></section>\s*$#', $html, 'the band closes and the root closes with nothing between' );
	}
}
