<?php
/**
 * One FAQPage per page: every FAQ accordion (`faqSchema` on) and every sgs/product-faq block hands its questions to the
 * page collector (includes/product-faq-schema.php::sgs_faq_collect_item), and the wp_footer emitter prints a single
 * FAQPage holding all of them, a question repeated on the page once.
 *
 * Each block renders from its real render.php through the QA harness (scripts/qa/lib/render-css-harness.php); the blocks
 * above the one under test go in `--earlier-blocks-file`, so all of them share one process, as the blocks of a page do,
 * and `--print-footer` fires wp_footer after the last block.
 *
 * Run with: vendor/bin/phpunit --filter FaqPageSchemaTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FaqPageSchemaTest extends TestCase {

	/**
	 * An FAQ accordion row: an item per [question, answer] pair, each answer one paragraph.
	 *
	 * @param array $pairs   [ [ question, answer ], ... ].
	 * @param bool  $faq_on  The accordion's `faqSchema` setting.
	 * @return array Block spec for the harness.
	 */
	private static function accordion( array $pairs, bool $faq_on = true ): array {
		$items = array();
		foreach ( $pairs as $pair ) {
			$items[] = array(
				'name'        => 'sgs/accordion-item',
				'attributes'  => array( 'title' => $pair[0] ),
				'innerBlocks' => array(
					array(
						'name'       => 'core/paragraph',
						'attributes' => array(),
						'html'       => '<p>' . $pair[1] . '</p>',
					),
				),
			);
		}
		return array(
			'slug'        => 'sgs/accordion',
			'attributes'  => array( 'faqSchema' => $faq_on ),
			'innerBlocks' => $items,
		);
	}

	/**
	 * A product FAQ row, same pair shape.
	 *
	 * @param array $pairs [ [ question, answer ], ... ].
	 * @return array Block spec for the harness.
	 */
	private static function product_faq( array $pairs ): array {
		$items = array();
		foreach ( $pairs as $pair ) {
			$items[] = array(
				'name'        => 'sgs/product-faq-item',
				'attributes'  => array( 'question' => $pair[0] ),
				'innerBlocks' => array(
					array(
						'name'       => 'core/paragraph',
						'attributes' => array(),
						'html'       => '<p>' . $pair[1] . '</p>',
					),
				),
			);
		}
		return array(
			'slug'        => 'sgs/product-faq',
			'attributes'  => array(),
			'innerBlocks' => $items,
		);
	}

	/**
	 * Render a page: the earlier blocks, then the last one, then wp_footer, all in one process.
	 *
	 * @param array $earlier Block specs rendered first.
	 * @param array $last    Block spec rendered last (its own markup is returned).
	 * @return array{html: string, footer: string} The last block's markup with the footer, and the footer alone.
	 */
	private function render_page( array $earlier, array $last ): array {
		$root  = dirname( __DIR__, 2 );
		$files = array(
			'earlier' => tempnam( sys_get_temp_dir(), 'sgsfq' ),
			'attrs'   => tempnam( sys_get_temp_dir(), 'sgsfq' ),
			'inner'   => tempnam( sys_get_temp_dir(), 'sgsfq' ),
		);
		file_put_contents( $files['earlier'], json_encode( $earlier, JSON_THROW_ON_ERROR ) );
		file_put_contents( $files['attrs'], json_encode( (object) $last['attributes'], JSON_THROW_ON_ERROR ) );
		file_put_contents( $files['inner'], json_encode( $last['innerBlocks'], JSON_THROW_ON_ERROR ) );
		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' )
				. ' --slug ' . escapeshellarg( $last['slug'] )
				. ' --motion-targets --print-footer'
				. ' --earlier-blocks-file ' . escapeshellarg( $files['earlier'] )
				. ' --attrs-file ' . escapeshellarg( $files['attrs'] )
				. ' --inner-blocks-file ' . escapeshellarg( $files['inner'] ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			foreach ( $files as $file ) {
				@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return array(
			'html'   => (string) $decoded['html'],
			'footer' => (string) ( $decoded['footerHtml'] ?? '' ),
		);
	}

	/**
	 * The JSON-LD objects in a rendered page, in print order.
	 *
	 * @param string $html Rendered HTML.
	 * @return array<int, array> Decoded objects.
	 */
	private static function json_ld( string $html ): array {
		preg_match_all( '#<script type="application/ld\+json">(.*?)</script>#s', $html, $m );
		return array_map( static fn ( string $json ): array => json_decode( $json, true, 512, JSON_THROW_ON_ERROR ), $m[1] );
	}

	/**
	 * Question => answer text of a FAQPage, in order.
	 *
	 * @param array $page A FAQPage object.
	 * @return array<string, string>
	 */
	private static function answers( array $page ): array {
		$out = array();
		foreach ( $page['mainEntity'] as $question ) {
			$out[ $question['name'] ] = $question['acceptedAnswer']['text'];
		}
		return $out;
	}

	public function test_two_faq_accordions_and_a_product_faq_print_one_faq_page_with_a_repeated_question_once(): void {
		$page = $this->render_page(
			array(
				self::accordion( array( array( 'What is a?', 'A one.' ), array( 'What is b?', 'B one.' ) ) ),
				self::product_faq( array( array( 'What is c?', 'C one.' ), array( 'What is b?', 'B from the product FAQ.' ) ) ),
			),
			self::accordion( array( array( 'What is d?', 'D one.' ), array( 'What is a?', 'A from the last accordion.' ) ) )
		);
		$this->assertStringNotContainsString( 'application/ld+json', str_replace( $page['footer'], '', $page['html'] ), 'no block prints JSON-LD inline' );
		$found = self::json_ld( $page['footer'] );
		$this->assertCount( 1, $found, 'exactly one JSON-LD object on the page' );
		$this->assertSame( 'FAQPage', $found[0]['@type'] );
		$this->assertSame(
			array(
				'What is a?' => 'A from the last accordion.',
				'What is b?' => 'B from the product FAQ.',
				'What is c?' => 'C one.',
				'What is d?' => 'D one.',
			),
			self::answers( $found[0] ),
			'every question once, the later answer for a repeated one'
		);
	}

	public function test_an_accordion_with_faq_schema_off_adds_nothing_and_alone_leaves_no_faq_page(): void {
		$page  = $this->render_page(
			array( self::accordion( array( array( 'What is a?', 'A one.' ) ) ) ),
			self::accordion( array( array( 'What is z?', 'Z one.' ) ), false )
		);
		$found = self::json_ld( $page['footer'] );
		$this->assertCount( 1, $found );
		$this->assertSame( array( 'What is a?' => 'A one.' ), self::answers( $found[0] ), 'only the accordion with faqSchema on' );

		$alone = $this->render_page( array(), self::accordion( array( array( 'What is z?', 'Z one.' ) ), false ) );
		$this->assertSame( array(), self::json_ld( $alone['html'] ), 'no FAQ block feeding the page, no FAQPage' );
	}

	public function test_the_extraction_skips_an_empty_question_or_answer_and_strips_tags(): void {
		$page  = $this->render_page(
			array(),
			self::accordion(
				array(
					array( '', 'No question.' ),
					array( 'No answer?', '' ),
					array( '<strong>Bold</strong> question?', 'An <a href="/x">answer</a>.' ),
				)
			)
		);
		$found = self::json_ld( $page['footer'] );
		$this->assertCount( 1, $found );
		$this->assertSame( array( 'Bold question?' => 'An answer.' ), self::answers( $found[0] ) );
	}

	public function test_a_product_faq_on_its_own_still_prints_its_one_faq_page(): void {
		$page  = $this->render_page( array(), self::product_faq( array( array( 'Fits?', 'Yes.' ), array( 'Washable?', 'Cold only.' ) ) ) );
		$found = self::json_ld( $page['footer'] );
		$this->assertCount( 1, $found );
		$this->assertSame(
			array(
				'Fits?'     => 'Yes.',
				'Washable?' => 'Cold only.',
			),
			self::answers( $found[0] )
		);
	}

	public function test_the_footer_emitter_is_registered_once_however_many_blocks_collect(): void {
		$source = (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/product-faq-schema.php' );
		$this->assertSame( 1, substr_count( $source, "add_action( 'wp_footer', 'sgs_emit_faq_page_jsonld', 90 )" ) );
		$this->assertStringContainsString( "has_action( 'wp_footer', 'sgs_emit_faq_page_jsonld' )", $source );
		foreach ( array( 'accordion', 'product-faq' ) as $block ) {
			$render = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/' . $block . '/render.php' );
			$this->assertStringContainsString( 'sgs_faq_collect_item(', $render, $block . ' feeds the shared collector' );
			$this->assertStringNotContainsString( 'application/ld+json', $render, $block . ' prints no JSON-LD of its own' );
		}
	}
}
