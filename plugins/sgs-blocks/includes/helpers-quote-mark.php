<?php
/**
 * The decorative quote mark (quoteMarkGlyph, quoteMarkColour, quoteMarkSize, quoteMarkFontWeight, quoteMarkFontFamily) that
 * sgs/testimonial and sgs/quote print before their text.
 *
 * One reader of the five settings and one writer of the mark's element and its scoped rules, so a block that offers the quote
 * mark group calls this instead of carrying its own copy. The editor side is `src/components/QuoteMarkPanel.js`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_quote_mark' ) ) {
	/**
	 * The quote mark's element and the scoped rules that carry its look.
	 *
	 * Unset (no glyph) prints no element and no rule. The glyph is at most 8 characters, like the trust bar's separator.
	 * The mark's colour, per-device size, weight and font print on its own selector; an unset weight or font prints neither,
	 * so the mark keeps the surrounding text's.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 * @param string               $root_sel   The block's scoped root selector.
	 * @param string               $mark_class The mark element's class (the block's own, e.g. `sgs-testimonial__mark`).
	 * @param \WP_Block|null       $block      Block instance, for the typography rule's tiered keys.
	 * @return array{html: string, css: string[]} The span markup ('' when no glyph is set) and the rules to append, in order.
	 */
	function sgs_quote_mark( array $attributes, string $root_sel, string $mark_class, $block ): array {
		$out   = array(
			'html' => '',
			'css'  => array(),
		);
		$glyph = is_string( $attributes['quoteMarkGlyph'] ?? null ) ? mb_substr( trim( sanitize_text_field( $attributes['quoteMarkGlyph'] ) ), 0, 8 ) : '';
		if ( '' === $glyph ) {
			return $out;
		}

		$selector = $root_sel . ' .' . $mark_class;
		$colour   = sgs_colour_value( is_string( $attributes['quoteMarkColour'] ?? null ) ? $attributes['quoteMarkColour'] : '' );
		if ( '' !== $colour ) {
			$out['css'][] = $selector . '{color:' . $colour . ';}';
		}
		$out['css'][] = sgs_emit_responsive_css(
			$selector,
			array(
				array(
					'value'        => $attributes['quoteMarkSize'] ?? null,
					'css'          => 'font-size',
					'unit_default' => 'px',
				),
			)
		);
		$out['css'][] = sgs_typography_css_rule( $attributes, 'quoteMark', $selector, '', false, false, sgs_object_attr_keys( $block ) );
		$out['html']  = '<span class="' . esc_attr( $mark_class ) . '" aria-hidden="true">' . esc_html( $glyph ) . '</span>';

		return $out;
	}
}
