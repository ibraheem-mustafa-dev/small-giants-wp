<?php
/**
 * SGS WhatsApp CTA — "card" + "floating" variant render helpers.
 *
 * Extracted out of render.php (already over the 300-line PHP budget — see
 * that file's own note) so this task's new variant logic doesn't grow it
 * further. Required via require_once from render.php, so — unlike render.php
 * itself, which WordPress `include`s fresh per block instance — declaring
 * top-level functions here is safe (mirrors includes/render-helpers.php).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

/**
 * Scoped CSS for the card variant: title/sub-line colour + typography, and
 * the border override (the CSS default border in style.css applies
 * when the border attributes are unset).
 *
 * @param array  $attributes Block attributes.
 * @param string $uid        Content-addressed scope id.
 * @param string $root_sel   The block's own scoped root selector.
 * @return string[] Non-empty CSS fragments to append to the block's scoped <style>.
 */
function sgs_whatsapp_cta_card_css( array $attributes, string $uid, string $root_sel ): array {
	$css = array(
		sgs_text_states_css(
			'.' . $uid . ' .sgs-whatsapp-cta__card-title',
			$attributes,
			array( 'base' => 'cardTitleColour' )
		),
		sgs_text_states_css(
			'.' . $uid . ' .sgs-whatsapp-cta__card-subline',
			$attributes,
			array( 'base' => 'cardSublineColour' )
		),
		sgs_typography_css_rule( $attributes, 'cardTitle', '.' . $uid . ' .sgs-whatsapp-cta__card-title', '', false, false, sgs_object_attr_keys( 'sgs/whatsapp-cta' ) ),
		sgs_typography_css_rule( $attributes, 'cardSubline', '.' . $uid . ' .sgs-whatsapp-cta__card-subline', '', false, false, sgs_object_attr_keys( 'sgs/whatsapp-cta' ) ),
	);

	// Card border (width, style, colour). The card has no radius attribute of its
	// own; the block root's `borderRadius` is printed by render.php. The base
	// rule is a separate rule from the radius so declaration order stays free.
	$border = sgs_border_element_decls(
		$attributes,
		'card',
		$root_sel,
		array(
			'colour' => array(
				'base'  => 'cardBorderColour',
				'hover' => 'cardBorderColourHover',
			),
			'radius' => false,
		)
	);
	if ( $border['base'] ) {
		$css[] = $root_sel . '{' . implode( ';', $border['base'] ) . ';}';
	}
	$css = array_merge( $css, $border['rules'] );
	if ( $border['tablet'] ) {
		$css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
	}
	if ( $border['mobile'] ) {
		$css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
	}
	if ( $border['hover'] ) {
		$css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
	}

	return array_filter(
		$css,
		static function ( $rule ) {
			return '' !== $rule;
		}
	);
}

/**
 * Card variant markup — icon badge + editable title/sub-line, rendered
 * INSIDE the block root (contract §B3: the <a> IS the root, no wrapper div).
 * Title/subline are RichText content, sanitised with wp_kses_post() (the
 * established convention for stored RichText — see e.g.
 * blocks/collapsible-text/render.php).
 *
 * @param array  $attributes   Block attributes.
 * @param string $whatsapp_svg Pre-built icon SVG markup (hardcoded constant, no user input).
 * @return string Markup.
 */
function sgs_whatsapp_cta_card_markup( array $attributes, string $whatsapp_svg ): string {
	$title   = $attributes['cardTitle'] ?? '';
	$subline = $attributes['cardSubline'] ?? '';

	$out  = '<span class="sgs-whatsapp-cta__icon-badge">' . $whatsapp_svg . '</span>';
	$out .= '<span class="sgs-whatsapp-cta__card-text">';
	if ( $title ) {
		$out .= '<span class="sgs-whatsapp-cta__card-title">' . sgs_rich_text_kses( $title, true, 'body' ) . '</span>';
	}
	if ( $subline ) {
		$out .= '<span class="sgs-whatsapp-cta__card-subline">' . sgs_rich_text_kses( $subline, true, 'body' ) . '</span>';
	}
	$out .= '</span>';

	return $out;
}

/**
 * Floating variant's "hide label below" scoped @media rule — hides the
 * visible label below the given viewport width; the button keeps its pill
 * radius and minimum height and evens its side padding, so it stays the same shape around the
 * icon alone, centred (its aria-label names it). Emitted only when a visible label exists AND a threshold > 0 is
 * set (0 = never hide — the default, matching the block's off-by-default
 * contract: an existing floating button with no label renders unchanged).
 *
 * @param string $root_sel          The block's own scoped root selector.
 * @param int    $hide_below        Viewport width in px; 0 = never.
 * @param bool   $has_visible_label Whether this instance has a visible floating label.
 * @return string CSS, or '' when nothing to emit.
 */
function sgs_whatsapp_cta_floating_hide_label_css( string $root_sel, int $hide_below, bool $has_visible_label ): string {
	if ( $hide_below <= 0 || ! $has_visible_label ) {
		return '';
	}

	// "Below N" stops just under N, like every other below-N setting.
	return SGS_Breakpoints::media_width( 'max', ( $hide_below - 1 ) ) . '{'
		. "{$root_sel} .sgs-whatsapp-cta__label--floating{display:none}"
		. "{$root_sel}{--sgs-wa-pill-pad-left:16px;--sgs-wa-pill-pad-right:16px}"
		. '}';
}


/**
 * Floating variant's scoped offset from the viewport edges (`floatingOffset`: { right, bottom }).
 * A side that is unset keeps style.css's 24px; the bottom offset still rides above a showing
 * add-to-basket bar through --sgs-sticky-bar-h.
 *
 * @param array $attributes Block attributes.
 * @return string[] Declarations (no trailing semicolons) for the block's scoped root rule.
 */
function sgs_whatsapp_cta_floating_offset_decls( array $attributes ): array {
	$offset = is_array( $attributes['floatingOffset'] ?? null ) ? $attributes['floatingOffset'] : array();
	$decls  = array();

	$right = sgs_css_length_value( is_scalar( $offset['right'] ?? null ) ? (string) $offset['right'] : '' );
	if ( '' !== $right ) {
		$decls[] = 'right:' . $right;
	}
	$bottom = sgs_css_length_value( is_scalar( $offset['bottom'] ?? null ) ? (string) $offset['bottom'] : '' );
	if ( '' !== $bottom ) {
		$decls[] = 'bottom:calc(var(--sgs-sticky-bar-h,0px) + ' . $bottom . ')';
	}

	return $decls;
}
