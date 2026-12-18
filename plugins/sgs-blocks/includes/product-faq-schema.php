<?php
/**
 * Page FAQ Schema JSON-LD — the one collector and its footer emitter.
 *
 * Every block that publishes FAQ structured data (sgs/product-faq, and sgs/accordion
 * with `faqSchema` on) hands each Question/Answer pair to sgs_faq_collect_item(),
 * which keeps them in the page-scoped global $sgs_faq_jsonld_items (keyed by
 * md5( question ), so a question repeated on one page appears once, the last
 * answer winning) and registers the wp_footer callback once. The callback
 * emits exactly ONE FAQPage JSON-LD script tag per page:
 *   - one FAQPage maximum per page, however many FAQ blocks it holds
 *   - all Q&A pairs are in a single mainEntity array
 *   - the script tag is a sibling of (never nested inside) any Product JSON-LD
 *
 * The callback is registered only when a block collects an item, so it fires
 * on zero non-FAQ pages.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_faq_collect_item' ) ) {
	/**
	 * Add one Question/Answer pair to the page's FAQPage and make sure the footer emitter is hooked.
	 *
	 * @param string $question    The question, tags already stripped. An empty one is ignored.
	 * @param string $answer_text The answer as plain text, tags already stripped. An empty one is ignored.
	 * @return void
	 */
	function sgs_faq_collect_item( string $question, string $answer_text ): void {
		global $sgs_faq_jsonld_items;

		if ( '' === $question || '' === $answer_text ) {
			return;
		}

		if ( ! is_array( $sgs_faq_jsonld_items ) ) {
			$sgs_faq_jsonld_items = array();
		}

		// The same question on one page appears once; the later answer overwrites the earlier.
		$sgs_faq_jsonld_items[ md5( $question ) ] = array(
			'@type'          => 'Question',
			'name'           => $question,
			'acceptedAnswer' => array(
				'@type' => 'Answer',
				'text'  => $answer_text,
			),
		);

		// Register the wp_footer hook exactly once per page load.
		if ( ! has_action( 'wp_footer', 'sgs_emit_faq_page_jsonld' ) ) {
			add_action( 'wp_footer', 'sgs_emit_faq_page_jsonld', 90 );
		}
	}
}

if ( ! function_exists( 'sgs_emit_faq_page_jsonld' ) ) {
	/**
	 * Emit the merged FAQPage JSON-LD in wp_footer.
	 *
	 * Reads $sgs_faq_jsonld_items — a page-scoped global populated through
	 * sgs_faq_collect_item() by every sgs/product-faq block and every
	 * sgs/accordion with faqSchema on, during render — and outputs a single
	 * <script type="application/ld+json"> tag.
	 *
	 * Hooked at priority 90 so it runs after most theme/plugin footer output
	 * but before wp_print_footer_scripts (priority 20) has finished — the
	 * ordering keeps the script in the <body> footer area, not in <head>,
	 * which is where Google recommends placing JSON-LD for page-specific markup.
	 *
	 * @return void
	 */
	function sgs_emit_faq_page_jsonld(): void {
		global $sgs_faq_jsonld_items;

		if ( empty( $sgs_faq_jsonld_items ) || ! is_array( $sgs_faq_jsonld_items ) ) {
			return;
		}

		// array_values() re-indexes after the dedup-by-md5-key pass in sgs_faq_collect_item().
		$schema = array(
			'@context'   => 'https://schema.org',
			'@type'      => 'FAQPage',
			'mainEntity' => array_values( $sgs_faq_jsonld_items ),
		);

		// The one shared encoder: HEX flags (a literal </script> in a value cannot
		// close the inline script tag) and entity decoding.
		require_once __DIR__ . '/class-sgs-schema.php';
		$json_ld = \SGS\Blocks\Sgs_Schema::encode_jsonld( $schema );
		if ( ! $json_ld ) {
			return;
		}

		printf(
			'<script type="application/ld+json">%s</script>' . "\n",
			$json_ld // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- wp_json_encode output is safe; JSON encoding is the escape mechanism for JSON-LD.
		);
	}
}
