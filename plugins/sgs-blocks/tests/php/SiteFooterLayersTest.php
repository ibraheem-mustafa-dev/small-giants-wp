<?php
/**
 * sgs/site-footer: accepts sgs/decorative-image layers beside its rows, positioned against the footer.
 *
 * block.json `allowedBlocks` and edit.js `ALLOWED_BLOCKS` list the layer beside the rows. render.php lifts a section-anchored
 * layer out of the content onto the footer root (as sgs/hero does) and marks a footer that holds a layer directly with
 * `sgs-site-footer--has-layers` (style.css makes that root the positioned ancestor). A footer with no layer prints what it did.
 *
 * Run with: vendor/bin/phpunit --filter SiteFooterLayersTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class SiteFooterLayersTest extends TestCase {

	private const ROW   = '<div class="sgs-site-footer-row">R</div>';
	private const LAYER = '<div class="wp-block-sgs-decorative-image sgs-decorative-image sgs-dec-abc">glow</div>';

	private function root(): string {
		return dirname( __DIR__, 2 );
	}

	/**
	 * Render the real footer render.php through the QA harness.
	 *
	 * @param string $content Rendered inner blocks.
	 * @param array  $inner   Inner block rows ({name, attributes, html}) the footer sees on $block->inner_blocks.
	 * @return string The HTML.
	 */
	private function render( string $content, array $inner = array() ): string {
		$files = array();
		foreach ( array(
			'attrs'   => (object) array(),
			'context' => (object) array(),
			'inner'   => $inner,
		) as $key => $value ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgssf' );
			file_put_contents( $files[ $key ], json_encode( $value, JSON_THROW_ON_ERROR ) );
		}
		$files['content'] = tempnam( sys_get_temp_dir(), 'sgssf' );
		file_put_contents( $files['content'], $content );
		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' ' . escapeshellarg( $this->root() . '/scripts/qa/lib/render-css-harness.php' )
				. ' --slug sgs/site-footer'
				. ' --attrs-file ' . escapeshellarg( $files['attrs'] )
				. ' --context-file ' . escapeshellarg( $files['context'] )
				. ' --inner-blocks-file ' . escapeshellarg( $files['inner'] )
				. ' --content-file ' . escapeshellarg( $files['content'] ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			foreach ( $files as $file ) {
				@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	private function footer_tag( string $html ): string {
		$this->assertSame( 1, preg_match( '/<footer [^>]*>/', $html, $m ), 'one footer element' );
		return $m[0];
	}

	public function test_block_json_and_editor_list_the_layer_beside_the_rows(): void {
		$json = json_decode( (string) file_get_contents( $this->root() . '/src/blocks/site-footer/block.json' ), true );
		$this->assertSame( array( 'sgs/site-footer-row', 'sgs/decorative-image' ), $json['allowedBlocks'] );

		$edit = (string) file_get_contents( $this->root() . '/src/blocks/site-footer/edit.js' );
		$this->assertMatchesRegularExpression( "/const ALLOWED_BLOCKS = \\[\\s*'sgs\\/site-footer-row',\\s*'sgs\\/decorative-image',?\\s*\\];/", $edit );
	}

	public function test_a_footer_with_no_layer_prints_what_it_did(): void {
		$html = $this->render( self::ROW, array( array( 'name' => 'sgs/site-footer-row', 'attributes' => array(), 'html' => self::ROW ) ) );

		$this->assertStringNotContainsString( 'has-layers', $html, 'no marker class' );
		$normal = (string) preg_replace( '/sgs-sf-[0-9a-f]{8}/', 'sgs-sf-X', $html );
		$this->assertStringContainsString( '<footer class="sgs-container sgs-site-footer sgs-sf-X" id="sgs-sf-X"><div class="sgs-site-footer-row">R</div></footer>', $normal, 'exact markup' );
		$this->assertStringNotContainsString( 'sgs-decorative-image', $html, 'the layer width rule is not printed' );
	}

	public function test_a_direct_layer_marks_the_footer_and_stays_in_place(): void {
		$content = self::ROW . self::LAYER;
		$html    = $this->render(
			$content,
			array(
				array( 'name' => 'sgs/site-footer-row', 'attributes' => array(), 'html' => self::ROW ),
				array( 'name' => 'sgs/decorative-image', 'attributes' => array(), 'html' => self::LAYER ),
			)
		);

		$this->assertStringContainsString( 'sgs-site-footer--has-layers', $this->footer_tag( $html ), 'the footer carries the marker class' );
		$this->assertStringContainsString( self::ROW . self::LAYER . '</footer>', $html, 'the layer is not moved' );
	}

	public function test_a_layer_inside_a_row_does_not_mark_the_footer(): void {
		$nested = '<div class="sgs-site-footer-row">' . self::LAYER . '</div>';
		$html   = $this->render(
			$nested,
			array( array( 'name' => 'sgs/site-footer-row', 'attributes' => array(), 'html' => $nested, 'innerBlocks' => array( array( 'name' => 'sgs/decorative-image', 'attributes' => array(), 'html' => self::LAYER ) ) ) )
		);

		$this->assertStringNotContainsString( 'has-layers', $html, 'negative control: only a direct child counts' );
	}

	public function test_a_section_anchored_layer_is_lifted_to_the_footer_root(): void {
		$marked  = '<!-- sgs:section-layer -->' . self::LAYER . '<!-- /sgs:section-layer -->';
		$content = $marked . self::ROW;
		$html    = $this->render(
			$content,
			array(
				array( 'name' => 'sgs/decorative-image', 'attributes' => array( 'anchorTo' => 'section' ), 'html' => $marked ),
				array( 'name' => 'sgs/site-footer-row', 'attributes' => array(), 'html' => self::ROW ),
			)
		);

		$this->assertStringContainsString( 'sgs-site-footer--has-layers', $this->footer_tag( $html ) );
		$this->assertStringContainsString( self::ROW . self::LAYER . '</footer>', $html, 'the layer is the last child of the footer root, after the rows' );
		$this->assertStringNotContainsString( 'sgs:section-layer', $html, 'markers are gone' );
		$this->assertSame( 1, substr_count( $html, 'sgs-dec-abc' ), 'rendered once' );
	}

	public function test_a_layer_keeps_its_own_width(): void {
		$html = $this->render( self::ROW . self::LAYER, array( array( 'name' => 'sgs/decorative-image', 'attributes' => array(), 'html' => self::LAYER ) ) );

		$this->assertMatchesRegularExpression( '/:where\(\.sgs-sf-[0-9a-f]{8}\.sgs-site-footer > \.sgs-decorative-image[^)]*\)\{width:auto;\}/', $html, 'a layer with no width of its own is not stretched by the rows rule' );
	}

	public function test_the_marker_class_makes_the_footer_the_positioned_ancestor(): void {
		$css = (string) file_get_contents( $this->root() . '/src/blocks/site-footer/style.css' );

		$this->assertMatchesRegularExpression( '/\.sgs-site-footer--has-layers\s*\{[^}]*position:\s*relative;/', $css );
	}

	public function test_a_layer_past_the_footer_edge_does_not_widen_the_page(): void {
		$css = (string) file_get_contents( $this->root() . '/src/blocks/site-footer/style.css' );

		$this->assertMatchesRegularExpression( '/\.sgs-site-footer--has-layers\s*\{[^}]*overflow-x:\s*clip;/', $css );
	}
}
