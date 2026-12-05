<?php
/**
 * Product FAQ Item — server-side render.
 *
 * Accessible disclosure pattern: native <details>/<summary> — works without
 * JavaScript. aria-expanded on <summary> aids legacy screen readers that do
 * not announce the native open state. The visible question/answer is real
 * on-page content; the parent block reads the same attributes/inner blocks
 * to build the FAQPage JSON-LD, so structured data always mirrors what the
 * visitor sees (anti-cloaking). UNCHANGED by this migration.
 *
 * BLOCK-PRIVATE, NO-WRAPPER: this block never used SGS_Container_Wrapper —
 * it already called get_block_wrapper_attributes() directly on the
 * <details> root.
 *
 * NO-INLINE: this block emits zero inline style property declarations.
 * Contract + mechanism: Spec 32. Enforced by scripts/audit-inline-styling.js
 * --check. Border is passed WHOLESALE (radius/width/colour/style — this
 * block declares full native border support, not just radius), so no
 * sub-property is silently dropped by the skip-serialisation flip.
 *
 * Dead `contentWidth`/`maxWidth` attrs REMOVED from block.json (2026-07-10):
 * neither was ever read here or in edit.js — no editor control existed for
 * them either.
 *
 * @since 2026-07-10  No-inline migration: WP color/border supports
 *                    skip-serialised + scoped output; dead contentWidth/
 *                    maxWidth attrs removed.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered inner blocks (the answer).
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';

$question = $attributes['question'] ?? '';
$is_open  = ! empty( $attributes['isOpen'] );
$icon_pos = $block->context['sgs/productFaqIconPosition'] ?? 'right';

// Skip empty items entirely — no question means nothing to disclose.
if ( '' === trim( wp_strip_all_tags( $question ) ) && '' === trim( $content ) ) {
	return;
}

// ---------------------------------------------------------------------------
// 1. WP-native style groups (skip-serialised in block.json → NOT auto-inlined
// by get_block_wrapper_attributes()). Border is passed wholesale (matches
// sgs/brand-strip — full native width/style/color/radius support).
// ---------------------------------------------------------------------------

// D635-pattern migration: text now reads from the flat textColour attr
// (SgsColourPanel), not native style.color.text (supports.color.text is now
// false). Background (colour + gradient, resting + hover) is owned by the
// shared fill emitter below, NOT by the style engine and NOT by
// supports.color.gradients.
//
// supports.color.gradients was `true` here, so CORE rendered its own gradient
// panel in the Styles tab, competing with the SGS colour panel — the client
// saw two and could not tell which won. Switching the flag off alone would
// have REMOVED the only gradient control this block had, because the sole
// gradient read was $attributes['style']['color']['gradient'] (core's own
// storage). The flag flip is therefore PAIRED with a block-private
// backgroundColourGradient exposed through fillRow(), so capability is moved
// rather than lost.
$style_color_text = isset( $attributes['textColour'] ) ? (string) $attributes['textColour'] : '';
$preset_text_slug = isset( $attributes['textColor'] ) ? sanitize_html_class( $attributes['textColor'] ) : '';
$preset_bg_slug   = isset( $attributes['backgroundColor'] ) ? sanitize_html_class( $attributes['backgroundColor'] ) : '';

// ---------------------------------------------------------------------------
// 2. Resolve scope id. Uid is a CLASS — this block declares no anchor
// support, but a class uid keeps the pattern consistent with every other
// migrated block (contract §B3).
// ---------------------------------------------------------------------------

$uid      = 'sgs-product-faq-item-' . substr( md5( wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.sgs-product-faq-item';

$scoped_css = array();

// Precondition check (colour-conformance pass, 2026-09-07): the `item`
// manifest element shares BOTH css:color (textColour) and
// css:background-color (backgroundColour) on this SAME $root_sel, so a
// hover text-GRADIENT here (background-clip:text) would clip/overwrite the
// wrapper's background paint if both were left on the same selector. Only
// swap the background onto its own ::after layer when the hover text value
// actually resolves to a gradient — the flat-colour hover case is
// unaffected by background-clip:text and needs no change to the existing
// fill emission.
$style_color_text_hover          = isset( $attributes['textColourHover'] ) ? (string) $attributes['textColourHover'] : '';
$style_color_text_hover_gradient = isset( $attributes['textColourHoverGradient'] ) ? (string) $attributes['textColourHoverGradient'] : '';
$text_colour_hover_effective     = sgs_resolve_text_colour_or_gradient( $style_color_text_hover, $style_color_text_hover_gradient );
$sgs_pfi_hover_is_gradient       = str_contains( $text_colour_hover_effective, 'gradient(' );

if ( $sgs_pfi_hover_is_gradient ) {
	$sgs_pfi_fill_decls   = sgs_fill_decls(
		$attributes,
		array(
			'base'           => 'backgroundColour',
			'hover'          => 'backgroundColourHover',
			'gradient'       => 'backgroundColourGradient',
			'hover_gradient' => 'backgroundColourHoverGradient',
		)
	);
	$sgs_pfi_bg_layer_css = sgs_block_background_layer_css(
		$root_sel,
		implode( ';', $sgs_pfi_fill_decls['normal'] ),
		implode( ';', $sgs_pfi_fill_decls['hover'] )
	);
	if ( '' !== $sgs_pfi_bg_layer_css ) {
		$scoped_css[] = $sgs_pfi_bg_layer_css;
	}
} else {
	$sgs_pfi_fill_css = sgs_fill_states_css(
		$root_sel,
		$attributes,
		array(
			'base'           => 'backgroundColour',
			'hover'          => 'backgroundColourHover',
			'gradient'       => 'backgroundColourGradient',
			'hover_gradient' => 'backgroundColourHoverGradient',
		)
	);
	if ( '' !== $sgs_pfi_fill_css ) {
		$scoped_css[] = $sgs_pfi_fill_css;
	}
}

// D636 gap-closure — textColour gains a gradient-capable paint path
// (sibling attribute, matches sgs/counter's labelColour/labelColourGradient).
// Emitted as its own scoped rule rather than via wp_style_engine_get_styles'
// color.text (which would write an invalid `color:` declaration for a
// gradient string) — sgs_text_colour_decl() picks flat colour vs
// background-clip:text automatically, and the fallback rule is mandatory
// alongside it (self-no-ops on a flat colour).
$style_color_text_gradient = isset( $attributes['textColourGradient'] ) ? (string) $attributes['textColourGradient'] : '';
$text_colour_effective     = sgs_resolve_text_colour_or_gradient( $style_color_text, $style_color_text_gradient );
if ( '' !== $text_colour_effective ) {
	$text_colour_decl = sgs_text_colour_decl( $text_colour_effective );
	if ( '' !== $text_colour_decl ) {
		$scoped_css[] = "{$root_sel}{{$text_colour_decl};}";
	}
	$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $root_sel, $text_colour_effective );
}

// Hover — $text_colour_hover_effective/$sgs_pfi_hover_is_gradient already
// resolved above (needed before the fill emission to decide the
// background-layer precondition).
if ( '' !== $text_colour_hover_effective ) {
	$text_colour_hover_decl = sgs_text_colour_decl( $text_colour_hover_effective );
	if ( '' !== $text_colour_hover_decl ) {
		$scoped_css[] = sgs_hover_state_rules( $root_sel, $text_colour_hover_decl . ';' );
		$scoped_css[] = sgs_text_colour_gradient_fallback_rule( $root_sel . ':hover', $text_colour_hover_effective );
	}
}

// ---------------------------------------------------------------------------
// 3. Build HTML. UNCHANGED disclosure markup.
// ---------------------------------------------------------------------------

$chevron_svg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

$icon_html = sprintf(
	'<span class="sgs-product-faq-item__chevron" aria-hidden="true">%s</span>',
	$chevron_svg
);

$aria_expanded = $is_open ? 'true' : 'false';

// ---------------------------------------------------------------------------
// 4. Build the root element's classes + attributes. NO 'style' key is
// passed — the root carries ZERO inline property declarations (contract §A);
// everything is in the scoped <style> above. Preset colour classes re-added
// manually (skip-serialisation suppresses WP's automatic class addition too,
// not just the inline style).
// ---------------------------------------------------------------------------

$root_classes = array( 'sgs-product-faq-item', $uid );
if ( '' !== $preset_text_slug ) {
	$root_classes[] = 'has-text-color';
	$root_classes[] = 'has-' . $preset_text_slug . '-color';
}
if ( '' !== $preset_bg_slug ) {
	$root_classes[] = 'has-background';
	$root_classes[] = 'has-' . $preset_bg_slug . '-background-color';
}

$wrapper_attributes = get_block_wrapper_attributes(
	array(
		'class' => implode( ' ', $root_classes ),
	)
);

?>
<?php
// Border (width, style, colour, gradient ring, radius at three tiers) through
// the shared assembler.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
// The base border rule comes before the tier rules so a tablet or mobile
// radius (same specificity) wins inside its media query.
if ( $border['base'] ) {
	$scoped_css[] = "{$root_sel}{" . implode( ';', $border['base'] ) . ';}';
}
if ( $border['hover'] ) {
	$scoped_css[] = sgs_hover_state_rules( $root_sel, implode( ';', $border['hover'] ), ':focus-within' );
}
if ( $border['tablet'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'tablet' => $border['tablet'] ) );
}
if ( $border['mobile'] ) {
	$scoped_css[] = sgs_emit_tier_decls( $root_sel, array( 'mobile' => $border['mobile'] ) );
}
// ── Border rules: the gradient ring and the explicit `none` override. ──
$scoped_css = array_merge( $scoped_css, $border['rules'] );
?>
<?php if ( $scoped_css ) : ?>
<style>
	<?php echo wp_strip_all_tags( implode( '', $scoped_css ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</style>
<?php endif; ?>
<?php $sgs_faq_panel_id = wp_unique_id( 'sgs-product-faq-panel-' ); ?>
<details <?php echo $wrapper_attributes; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- get_block_wrapper_attributes() is pre-escaped. ?><?php echo $is_open ? ' open' : ''; ?>>
	<summary class="sgs-product-faq-item__question" aria-expanded="<?php echo esc_attr( $aria_expanded ); ?>" aria-controls="<?php echo esc_attr( $sgs_faq_panel_id ); ?>">
		<?php if ( 'left' === $icon_pos ) : ?>
			<?php echo $icon_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG built above. ?>
		<?php endif; ?>
		<span class="sgs-product-faq-item__question-text"><?php echo sgs_rich_text_kses( $question, false ); ?></span>
		<?php if ( 'right' === $icon_pos ) : ?>
			<?php echo $icon_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static SVG built above. ?>
		<?php endif; ?>
	</summary>
	<div class="sgs-product-faq-item__answer" id="<?php echo esc_attr( $sgs_faq_panel_id ); ?>">
		<?php echo $content; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Inner blocks are already escaped. ?>
	</div>
</details>
