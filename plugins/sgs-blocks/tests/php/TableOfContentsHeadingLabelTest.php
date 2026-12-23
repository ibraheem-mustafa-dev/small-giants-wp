<?php
/**
 * Tests: the table of contents lists an sgs/heading's `tocLabel` and keeps its link on the heading's own text.
 *
 * Runs the REAL src/blocks/table-of-contents/render.php through the QA harness
 * (scripts/qa/lib/render-css-harness.php --post-content-file) in a child PHP process, so
 * sgs_toc_extract_headings reads parsed post content exactly as on a page.
 *
 * Run with: vendor/bin/phpunit --filter TableOfContentsHeadingLabelTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The tocLabel setting on sgs/heading.
 */
final class TableOfContentsHeadingLabelTest extends TestCase {

	/**
	 * Render the table of contents for a post holding the given serialised content.
	 *
	 * @param string $post_content Serialised block markup of the post.
	 * @return string The rendered table-of-contents HTML.
	 */
	private function render_toc( string $post_content ): string {
		$harness   = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f   = tempnam( sys_get_temp_dir(), 'sgstocA' );
		$content_f = tempnam( sys_get_temp_dir(), 'sgstocC' );
		file_put_contents( $attrs_f, '{}' );
		file_put_contents( $content_f, $post_content );

		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' ' . escapeshellarg( $harness )
				. ' --slug ' . escapeshellarg( 'sgs/table-of-contents' )
				. ' --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --post-content-file ' . escapeshellarg( $content_f ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $content_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}

		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	public function test_label_is_listed_and_the_link_keeps_the_heading_text_slug(): void {
		$html = $this->render_toc(
			'<!-- wp:sgs/heading {"level":"h2","content":"How we work with charities across the UK","tocLabel":"How we work"} /-->'
		);

		$this->assertStringContainsString( '>How we work</a>', $html, 'The table of contents lists the label.' );
		$this->assertStringNotContainsString( 'across the UK</a>', $html, 'The full heading text is not listed when a label is set.' );
		$this->assertStringContainsString( 'href="#how-we-work-with-charities-across-the-uk"', $html, 'The link still comes from the heading text, not the label.' );
	}

	public function test_without_a_label_the_heading_text_is_listed_unchanged(): void {
		$html = $this->render_toc(
			'<!-- wp:sgs/heading {"level":"h2","content":"Pricing and packages"} /-->'
		);

		$this->assertStringContainsString( '>Pricing and packages</a>', $html );
		$this->assertStringContainsString( 'href="#pricing-and-packages"', $html );
	}

	public function test_a_blank_or_tag_only_label_falls_back_to_the_heading_text(): void {
		$html = $this->render_toc(
			'<!-- wp:sgs/heading {"level":"h2","content":"Our story","tocLabel":"  <b></b> "} /-->'
		);

		$this->assertStringContainsString( '>Our story</a>', $html );
	}

	public function test_label_tags_are_stripped_and_an_explicit_anchor_is_kept(): void {
		$html = $this->render_toc(
			'<!-- wp:sgs/heading {"level":"h2","content":"Contact us today","anchor":"get-in-touch","tocLabel":"<em>Contact</em>"} /-->'
		);

		$this->assertStringContainsString( '>Contact</a>', $html );
		$this->assertStringContainsString( 'href="#get-in-touch"', $html );
	}
}
