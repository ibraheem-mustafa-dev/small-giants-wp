<?php
/**
 * Table of contents: the words a heading is listed under.
 *
 * Shared by sgs/table-of-contents' render.php (sgs_toc_extract_headings). Kept in its own file, guarded by
 * `function_exists()`, because render.php must never declare a top-level function.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_toc_heading_label' ) ) {
	/**
	 * The words the table of contents lists for a parsed heading block: an sgs/heading's `tocLabel` (the shorter
	 * words set under "Label in table of contents"), tags stripped and trimmed, when that is not empty; otherwise
	 * the heading's own text. A core heading has no label and always lists its own text.
	 *
	 * @param array  $block Parsed block (blockName, attrs).
	 * @param string $text  The heading's own plain text.
	 * @return string The listed words.
	 */
	function sgs_toc_heading_label( array $block, string $text ): string {
		if ( 'sgs/heading' !== ( $block['blockName'] ?? '' ) ) {
			return $text;
		}
		$label = trim( wp_strip_all_tags( (string) ( $block['attrs']['tocLabel'] ?? '' ) ) );
		return '' !== $label ? $label : $text;
	}
}
