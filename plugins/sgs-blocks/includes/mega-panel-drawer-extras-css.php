<?php
/**
 * The mega panel's drawer copy (Spec 36 FR-36-6, "Mega items in the drawer"):
 * the opt-in rules `mega-panel/render.php` adds inside its `$sgs_mm_in_drawer`
 * block.
 *
 * - The card shell (`drawerShell*`): corner radius, padding and shadow on the
 *   panel itself in the drawer, where it otherwise draws no shell.
 * - The link-row fill (`drawerLinkBg*` at rest, `drawerLinkHoverBg*` while the
 *   row is hovered or holds keyboard focus, touch-guarded) and the row's
 *   corner radius (`drawerLinkRadius`).
 * - The aside card's radius and padding outside compact mode
 *   (`drawerCardRadius`, `drawerCardPadding`), which compact mode prints itself.
 * - `drawerCardLayout` `stacked-overlay`: the aside card at full width, its
 *   media frame on top with the tag laid over the image's top-left corner,
 *   the title and description below it, and the link drawn as a 40px circle
 *   holding only its icon (the label stays as the link's accessible name),
 *   from the mega-aside's five-slot order (media frame, tag, title,
 *   description, link).
 * - The aside card's link in every layout: its colours (`drawerCardLinkBg`,
 *   `drawerCardLinkColour`) and their hover pair (`drawerCardLinkBgHover`, `drawerCardLinkColourHover`).
 * - `drawerCardWholeLink`: the aside's own link button is stretched over the whole card, so the card is one link
 *   (the same stretched-link idea as `includes/hover-effects/block-link.php`, drawn here with the link's own
 *   `::after` because the drawer copy is the only place it applies; the desktop aside keeps just its button).
 * - The aside card's description colour (`drawerCardDescColour`) in every
 *   layout that shows the description (stacked and the default card).
 * - The card tag's typography (the `drawerCardTag` family), colours (`drawerCardTagBg`, `drawerCardTagBgGradient`, `drawerCardTagColour`) and the card title's (the `drawerCardTitle` family, stacked layout),
 *   each printed by sgs_typography_css_rule().
 *
 * - The border colour of an sgs/gallery's tiles in the drawer copy
 *   (`drawerTileBorderColour`, `drawerTileBorderColourHover`).
 *
 * - The drawer's own hover (`drawerLinkTextShiftHover`, `drawerLinkTrailingColourHover`,
 *   `drawerCardHoverLift`, `drawerCardHoverRotate`, `drawerCardLinkShiftHover`,
 *   timed by `drawerHoverDuration` / `drawerHoverEasing`): in the drawer the
 *   link row's text slides while its number stays, the trailing arrow
 *   changes colour, and the aside card lifts and tilts, separately from the
 *   desktop panel's hover.
 *
 * Every unset attribute emits nothing. Rules are rooted on the panel's own
 * uid class, as the rest of the drawer copy's rules are.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-typography.php';
require_once __DIR__ . '/helpers-colour-variants.php';
require_once __DIR__ . '/helpers-box.php';
require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/helpers-hover-state.php';
require_once __DIR__ . '/helpers-css-safety.php';
require_once __DIR__ . '/helpers-motion-easing.php';

if ( ! function_exists( 'sgs_mega_panel_drawer_len' ) ) {
	/**
	 * One single-length attribute, validated.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $key        Attribute name.
	 * @return string A CSS length, or ''.
	 */
	function sgs_mega_panel_drawer_len( array $attributes, string $key ): string {
		return sgs_css_single_length_value( isset( $attributes[ $key ] ) && is_string( $attributes[ $key ] ) ? trim( $attributes[ $key ] ) : '' );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_shell_css' ) ) {
	/**
	 * The drawer copy's card shell and its link-row hover.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root_sel   The panel's scoped root selector.
	 * @param string $row_sel    The link-row selector.
	 * @return string CSS.
	 */
	function sgs_mega_panel_drawer_shell_css( array $attributes, string $root_sel, string $row_sel ): string {
		$css    = '';
		$decls  = array();
		// The card's corner radius: the shared assembler, so a corner box or a per-device radius paints like every other SGS border.
		$shell_border = sgs_border_element_decls( $attributes, 'drawerShell', $root_sel, array( 'radius' => 'drawerShellRadius' ) );
		$decls        = $shell_border['base'];
		$decls  = array_merge( $decls, sgs_box_object_longhand_list( $attributes['drawerShellPadding'] ?? null, 'padding' ) );
		$shadow = sgs_shadow_decls( $attributes, array( 'base' => 'drawerShellShadow', 'colour' => 'drawerShellShadowColour' ), 'sgs/mega-panel' );
		$decls  = array_merge( $decls, $shadow['normal'] );
		if ( $decls ) {
			$css .= $root_sel . '{' . implode( ';', $decls ) . ';}';
		}
		$css .= sgs_emit_tier_decls( $root_sel, array( 'tablet' => $shell_border['tablet'], 'mobile' => $shell_border['mobile'] ) );

		$link_border = sgs_border_element_decls( $attributes, 'drawerLink', $row_sel, array( 'radius' => 'drawerLinkRadius' ) );
		$row_decls   = $link_border['base'];
		$fill      = sgs_fill_decls(
			$attributes,
			array(
				'base'           => 'drawerLinkBg',
				'gradient'       => 'drawerLinkBgGradient',
				'hover'          => 'drawerLinkHoverBg',
				'hover_gradient' => 'drawerLinkHoverBgGradient',
			)
		);
		$row_decls = array_merge( $row_decls, $fill['normal'] );
		if ( $row_decls ) {
			$css .= $row_sel . '{' . implode( ';', $row_decls ) . ';}';
		}
		$css .= sgs_emit_tier_decls( $row_sel, array( 'tablet' => $link_border['tablet'], 'mobile' => $link_border['mobile'] ) );
		if ( $fill['hover'] ) {
			$css .= sgs_hover_state_rules( $row_sel, implode( ';', $fill['hover'] ), ':focus-within' );
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_border' ) ) {
	/**
	 * The aside card's corner radius and (when `$with_colour`) its 1px border colour, assembled by the shared border
	 * assembler: a corner box or a per-device radius paints like every other SGS border; a gradient colour is a masked ring.
	 *
	 * @param array  $attributes  Block attributes.
	 * @param string $aside_sel   The in-drawer aside selector.
	 * @param bool   $with_colour Whether the colour is painted (compact and stacked cards; the plain card has none).
	 * @return array{radius: string[], colour: string[], hover: string[], rules: string[], tablet: string[], mobile: string[]}
	 */
	function sgs_mega_panel_drawer_card_border( array $attributes, string $aside_sel, bool $with_colour = true ): array {
		$border = sgs_border_element_decls(
			$attributes,
			'drawerCard',
			$aside_sel,
			array(
				'colour' => array(
					'base'           => 'drawerCardBorderColour',
					'hover'          => 'drawerCardBorderColourHover',
					'gradient'       => 'drawerCardBorderColourGradient',
					'hover_gradient' => 'drawerCardBorderColourHoverGradient',
				),
				'radius' => 'drawerCardRadius',
			)
		);
		$out    = array(
			'radius' => array(),
			'colour' => array(),
			'hover'  => $with_colour ? $border['hover'] : array(),
			'rules'  => $with_colour ? $border['rules'] : array(),
			'tablet' => $with_colour ? $border['tablet'] : array_filter( $border['tablet'], static fn( string $d ): bool => false !== strpos( $d, 'radius' ) ),
			'mobile' => $with_colour ? $border['mobile'] : array_filter( $border['mobile'], static fn( string $d ): bool => false !== strpos( $d, 'radius' ) ),
		);
		foreach ( $border['base'] as $decl ) {
			if ( false !== strpos( $decl, 'radius' ) ) {
				$out['radius'][] = $decl;
			} elseif ( $with_colour ) {
				$out['colour'][] = $decl;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_border_tail_css' ) ) {
	/**
	 * What follows the card's own rule: the gradient ring or flat colour rules, then the tablet and mobile radius.
	 *
	 * @param array  $border    sgs_mega_panel_drawer_card_border().
	 * @param string $aside_sel The in-drawer aside selector.
	 * @return string CSS.
	 */
	function sgs_mega_panel_drawer_card_border_tail_css( array $border, string $aside_sel ): string {
		$css = '';
		if ( $border['colour'] ) {
			$css .= $aside_sel . '{' . implode( ';', $border['colour'] ) . ';}';
		}
		$css .= implode( '', $border['rules'] );
		if ( $border['hover'] ) {
			$css .= sgs_hover_state_rules( $aside_sel, implode( ';', $border['hover'] ), ':focus-within' );
		}
		return $css . sgs_emit_tier_decls( $aside_sel, array( 'tablet' => $border['tablet'], 'mobile' => $border['mobile'] ) );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_compact_card_css' ) ) {
	/**
	 * The compact aside card: a thumbnail column beside the text, a 1px border when a colour is set.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @param string $card_decls The card's ground and spacing declarations.
	 * @return string CSS.
	 */
	function sgs_mega_panel_drawer_compact_card_css( array $attributes, string $aside_sel, string $card_decls ): string {
		$thumb  = sgs_mega_panel_drawer_len( $attributes, 'drawerCardThumbSize' );
		$thumb  = '' !== $thumb ? $thumb : '64px';
		$gap    = sgs_mega_panel_drawer_len( $attributes, 'drawerCardGap' );
		$pad    = sgs_mega_panel_drawer_len( $attributes, 'drawerCardPadding' );
		$border = sgs_mega_panel_drawer_card_border( $attributes, $aside_sel );
		$has    = (bool) $border['colour'] || (bool) $border['rules'];

		return $aside_sel . '{display:grid;grid-template-columns:' . $thumb . ' minmax(0,1fr);column-gap:' . ( '' !== $gap ? $gap : '14px' ) . ';align-items:center;align-content:center;flex:none;width:100%;'
			. 'border-style:solid;border-width:' . ( $has ? '1px' : '0' ) . ';'
			. ( $border['radius'] ? implode( ';', $border['radius'] ) : 'border-radius:0' ) . ';'
			. 'padding:' . ( '' !== $pad ? $pad : '0' ) . ';'
			. $card_decls . '}'
			. sgs_mega_panel_drawer_card_border_tail_css( $border, $aside_sel );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_plain_card_css' ) ) {
	/**
	 * The aside card outside compact and stacked mode: its ground, radius and padding (no border colour).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @param string $card_decls The card's ground and spacing declarations.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_plain_card_css( array $attributes, string $aside_sel, string $card_decls ): string {
		$border = sgs_mega_panel_drawer_card_border( $attributes, $aside_sel, false );
		$pad    = sgs_mega_panel_drawer_len( $attributes, 'drawerCardPadding' );
		$decls  = $card_decls . ( $border['radius'] ? implode( ';', $border['radius'] ) . ';' : '' ) . ( '' !== $pad ? 'padding:' . $pad . ';' : '' );
		$css    = '' !== $decls ? $aside_sel . '{' . $decls . '}' : '';
		return $css . sgs_emit_tier_decls( $aside_sel, array( 'tablet' => $border['tablet'], 'mobile' => $border['mobile'] ) );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_slot_sel' ) ) {
	/**
	 * The selector for slot N of the stacked or default aside card: the aside's
	 * own Nth child, or, when the clone wraps the slots after the media frame,
	 * the matching child of the wrapper's content band. The slot can be the
	 * element itself; `$tail` reaches into it or onto it.
	 *
	 * @param string $aside_sel The in-drawer aside selector.
	 * @param int    $n         Slot number (1 = media frame ... 5 = link).
	 * @param string $tail      Appended to each selector.
	 * @return string Selector list.
	 */
	function sgs_mega_panel_drawer_card_slot_sel( string $aside_sel, int $n, string $tail = '' ): string {
		if ( 1 === $n ) {
			return $aside_sel . ' > :nth-child(1)' . $tail;
		}
		// The wrapped layout is the media frame plus one wrapper, the aside's 2nd
		// and last child; only slot 2 could be mistaken for that wrapper. The card's
		// link overlay (.sgs-block-link-overlay, appended last) is never a slot and
		// does not count as the last child, so it keeps covering the whole card.
		$last  = ':nth-last-child(1 of :not(.sgs-block-link-overlay))';
		$guard = 2 === $n ? ':not(.wp-block-sgs-container' . $last . ')' : '';
		return $aside_sel . ' > :nth-child(' . $n . '):not(.sgs-block-link-overlay)' . $guard . $tail
			. ',' . $aside_sel . ' > .wp-block-sgs-container:nth-child(2)' . $last . ' > .sgs-container__inner > :nth-child(' . ( $n - 1 ) . ')' . $tail;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_tag_css' ) ) {
	/**
	 * The aside card's tag typography (the `drawerCardTag` family), box (`drawerCardTagPadding`, `drawerCardTagRadius`) and
	 * colours (`drawerCardTagBg` with `drawerCardTagBgGradient`, `drawerCardTagColour`), in every card layout.
	 *
	 * The tag is the aside's label, found by its class wherever it sits (an aside with no picture has the label first, not
	 * second). A label at slot 2 also keeps the slot form of the selector: the layout rules above print on that selector,
	 * and the tag's margin must keep out-ranking their `margin:0`.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_card_tag_css( array $attributes, string $aside_sel ): string {
		$tag_pad = sgs_box_object_longhand_list( $attributes['drawerCardTagPadding'] ?? null, 'padding' );
		$slot    = sgs_mega_panel_drawer_card_tag_sel( $aside_sel );
		// The tag's corner radius: the shared assembler (a corner box or a per-device radius paints like every other SGS border).
		$tag_border = sgs_border_element_decls( $attributes, 'drawerCardTag', $slot, array( 'radius' => 'drawerCardTagRadius' ) );
		$tag_rad    = implode( ';', $tag_border['base'] );
		$tiers_css  = sgs_emit_tier_decls( $slot, array( 'tablet' => $tag_border['tablet'], 'mobile' => $tag_border['mobile'] ) );
		// A tag that has a size keeps its own 1.5 line height unless the line height setting says otherwise (the typography rule below follows this one).
		$tag_line = ! empty( $attributes['drawerCardTagFontSize'] ) ? 'line-height:1.5;' : '';
		$box      = '';
		if ( '' !== $tag_line || $tag_pad || '' !== $tag_rad ) {
			$box = $slot . '{'
				. $tag_line
				. ( '' !== $tag_rad ? $tag_rad . ';' : '' )
				. ( $tag_pad ? implode( ';', $tag_pad ) . ';' : '' ) . '}';
		}
		return $box
			. sgs_typography_css_rule( $attributes, 'drawerCardTag', $slot )
			. sgs_mega_panel_drawer_card_tag_paint_css( $attributes, $slot )
			. $tiers_css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_tag_sel' ) ) {
	/**
	 * The aside card's tag: its label, by class, wherever it sits in the card (the slot 2 forms stay in the list so a
	 * tag at slot 2 keeps the specificity the layout rules compete with).
	 *
	 * @param string $aside_sel The in-drawer aside selector.
	 * @return string Selector list.
	 */
	function sgs_mega_panel_drawer_card_tag_sel( string $aside_sel ): string {
		return implode(
			',',
			array(
				sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 2, '.wp-block-sgs-label' ),
				sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 2, ' .wp-block-sgs-label' ),
				$aside_sel . ' .wp-block-sgs-label',
			)
		);
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_tag_paint_css' ) ) {
	/**
	 * The aside card's tag colours in the drawer: its text colour (`drawerCardTagColour`) and its ground
	 * (`drawerCardTagBg`, or `drawerCardTagBgGradient`, which wins), painted on the label's `::after` layer as every SGS
	 * block ground is (sgs_block_background_layer_css(): the layer sits behind the text and takes the label's corner radius).
	 * The label's own position and isolation come first at no specificity, so a tag laid over the picture keeps its
	 * `position:absolute` and a tag with no ground of its own gets the positioned box the layer needs.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $tag_sel    The tag selector list (sgs_mega_panel_drawer_card_tag_sel()).
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_card_tag_paint_css( array $attributes, string $tag_sel ): string {
		$colour = sgs_colour_value( (string) ( $attributes['drawerCardTagColour'] ?? '' ) );
		$paint  = sgs_background_paint_decl( (string) ( $attributes['drawerCardTagBg'] ?? '' ), (string) ( $attributes['drawerCardTagBgGradient'] ?? '' ) );
		$css    = '' !== $colour ? $tag_sel . '{color:' . $colour . ';}' : '';
		if ( '' !== $paint ) {
			$branches = array_map( 'trim', explode( ',', $tag_sel ) );
			$css     .= ':where(' . $tag_sel . '){position:relative;isolation:isolate;}'
				. implode( ',', array_map( static fn( string $b ): string => $b . '::after', $branches ) )
				. '{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;' . $paint . ';}';
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_stacked_css' ) ) {
	/**
	 * The `stacked-overlay` aside card.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @param string $card_decls The card's ground and spacing declarations.
	 * @return string CSS.
	 */
	function sgs_mega_panel_drawer_stacked_css( array $attributes, string $aside_sel, string $card_decls ): string {
		$pad    = sgs_mega_panel_drawer_len( $attributes, 'drawerCardPadding' );
		$pad    = '' !== $pad ? $pad : '14px';
		$gap    = sgs_mega_panel_drawer_len( $attributes, 'drawerCardGap' );
		$gap    = '' !== $gap ? $gap : '12px';
		$border = sgs_mega_panel_drawer_card_border( $attributes, $aside_sel );

		$css  = $aside_sel . '{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:' . $gap . ';align-items:center;position:relative;overflow:hidden;flex:none;width:100%;padding:0;'
			. ( $border['radius'] ? implode( ';', $border['radius'] ) . ';' : '' )
			. $card_decls . '}';
		$css .= sgs_mega_panel_drawer_card_border_tail_css( $border, $aside_sel );
		// The aside's slots are its five children (media, tag, title, description,
		// link), or, when the clone wraps them, an image wrapper followed by one
		// wrapper holding the tag, title, description and link. The wrapper
		// dissolves (display:contents) so those four sit in the card's grid.
		$wrap = $aside_sel . ' > .wp-block-sgs-container:nth-child(n+2)';
		$css .= $wrap . ',' . $wrap . ' > .sgs-container__inner{display:contents;}';
		$slot = static function ( int $n, string $tail = '' ) use ( $aside_sel ): string {
			return sgs_mega_panel_drawer_card_slot_sel( $aside_sel, $n, $tail );
		};
		// Slot 1, the media frame, spans the card's full width at the top.
		$css .= $slot( 1 ) . '{grid-column:1 / -1;grid-row:1;width:100%;margin:0;}';
		// Slot 2, the tag, sits over the image's top-left corner.
		$css .= $slot( 2 ) . '{position:absolute;inset-block-start:12px;inset-inline-start:12px;z-index:1;margin:0;pointer-events:none;}';
		// Slots 3 and 4, the title and description, fill the first column below the image.
		$css .= $slot( 3 ) . '{grid-column:1;grid-row:2;margin:0;padding-block-start:' . $pad . ';padding-inline-start:' . $pad . ';}';
		$css .= $slot( 4 ) . '{grid-column:1;grid-row:3;margin:4px 0 0;padding-block-end:' . $pad . ';padding-inline-start:' . $pad . ';}';
		// Slot 5, the link, is a 40px circle beside them holding only its icon.
		$css .= $slot( 5 ) . '{grid-column:2;grid-row:2 / span 2;margin:0;padding-inline-end:' . $pad . ';}';
		// The slot is the button itself, or a wrapper holding it.
		$css .= $slot( 5, '.sgs-button' ) . ',' . $slot( 5, ' .sgs-button' ) . '{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:40px;height:40px;min-width:40px;padding:0;border-radius:50%;}';
		// When the slot is the round button itself its own padding is 0 (above), so the inset from the card's edge is a margin.
		$css .= $slot( 5, '.sgs-button' ) . '{margin-inline-end:' . $pad . ';}';
		$css .= $slot( 5, ' .sgs-button__label' ) . '{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}';

		$css .= sgs_typography_css_rule( $attributes, 'drawerCardTitle', sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 3 ) );
		return $css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_desc_css' ) ) {
	/**
	 * The aside card's description colour (`drawerCardDescColour`): slot 4, the
	 * text under the title, as the element itself or inside the clone's wrapper.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_card_desc_css( array $attributes, string $aside_sel ): string {
		$colour = sgs_colour_value( (string) ( $attributes['drawerCardDescColour'] ?? '' ) );
		return '' !== $colour ? sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 4 ) . '{color:' . $colour . ';}' : '';
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_media_css' ) ) {
	/**
	 * Gives a fill media box in the drawer's aside card a height. A fill box is
	 * `height:100%` of its parent, which is 0 when the parent's own height is
	 * only auto (the drawer stacks the aside as a column), so the box takes its
	 * width and `drawerCardMediaRatio` instead, never taller than the aside image's 170px cap.
	 * A tier set in `drawerCardMediaHeight` ({desktop,tablet,mobile}) swaps that ratio rule for a fixed
	 * height at that tier (ratio auto, cap lifted), and the photo crops to it; an unset tier keeps the ratio rule.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS.
	 */
	function sgs_mega_panel_drawer_media_css( array $attributes, string $aside_sel ): string {
		$ratio = isset( $attributes['drawerCardMediaRatio'] ) && is_string( $attributes['drawerCardMediaRatio'] ) ? trim( $attributes['drawerCardMediaRatio'] ) : '';
		if ( 1 !== preg_match( '/^\d+(\.\d+)?\s*\/\s*\d+(\.\d+)?$/', $ratio ) ) {
			$ratio = '2 / 1';
		}
		// Capped like the aside's image (mega-panel render.php caps it at 170px), so the box never leaves a gap below it.
		$sel = $aside_sel . ' .sgs-media-box--fill';
		$css = $sel . '{width:100%;height:auto;aspect-ratio:' . $ratio . ';max-height:170px;}';
		$obj = $attributes['drawerCardMediaHeight'] ?? null;
		if ( is_array( $obj ) && $obj ) {
			$valid = static fn( $raw ): string => ( is_numeric( $raw ) || '' !== sgs_responsive_sanitise_css_value( (string) $raw ) ) ? 'set' : '';
			$css  .= sgs_emit_responsive_css(
				$sel,
				array(
					array(
						'value'        => $obj,
						'css'          => 'height',
						'unit_default' => 'px',
					),
					array(
						'value'     => $obj,
						'css'       => 'aspect-ratio',
						'transform' => static fn( $raw ): string => '' !== $valid( $raw ) ? 'auto' : '',
					),
					array(
						'value'     => $obj,
						'css'       => 'max-height',
						'transform' => static fn( $raw ): string => '' !== $valid( $raw ) ? 'none' : '',
					),
				)
			);
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_link_css' ) ) {
	/**
	 * The aside card's link button in the drawer (the card's last slot only, never
	 * another button in the aside), wherever it sits in the card
	 * (its own slot, inside a wrapper, or among fewer slots), in every card
	 * layout: its own background and text/icon colour (`drawerCardLinkBg`,
	 * `drawerCardLinkColour`) and the same two while the button is hovered or keyboard-focused
	 * (`drawerCardLinkBgHover`, `drawerCardLinkColourHover`).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_card_link_css( array $attributes, string $aside_sel ): string {
		$css = '';

		$bg     = sgs_colour_value( (string) ( $attributes['drawerCardLinkBg'] ?? '' ) );
		$colour = sgs_colour_value( (string) ( $attributes['drawerCardLinkColour'] ?? '' ) );
		$paint  = ( '' !== $bg ? 'background-color:' . $bg . ';' : '' ) . ( '' !== $colour ? 'color:' . $colour . ';' : '' );

		$bg_hover     = sgs_colour_value( (string) ( $attributes['drawerCardLinkBgHover'] ?? '' ) );
		$colour_hover = sgs_colour_value( (string) ( $attributes['drawerCardLinkColourHover'] ?? '' ) );
		$paint_hover  = ( '' !== $bg_hover ? 'background-color:' . $bg_hover . ';' : '' ) . ( '' !== $colour_hover ? 'color:' . $colour_hover . ';' : '' );
		if ( '' !== $paint || '' !== $paint_hover ) {
			$last = $aside_sel . ' > :last-child:not(.wp-block-sgs-container:nth-child(2))';
			$wrap = $aside_sel . ' > .wp-block-sgs-container:nth-child(2):last-child > .sgs-container__inner > :last-child';
			$sel  = implode(
				',',
				array(
					sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 5, '.sgs-button' ),
					sgs_mega_panel_drawer_card_slot_sel( $aside_sel, 5, ' .sgs-button' ),
					$aside_sel . ' > .sgs-button:last-child',
					$last . ' .sgs-button',
					$wrap . '.sgs-button',
					$wrap . ' .sgs-button',
				)
			);
			$css .= '' !== $paint ? $sel . '{' . $paint . '}' : '';
			$css .= sgs_hover_state_rules( $sel, $paint_hover, ':focus-visible' );
		}

		return $css;
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_whole_link_css' ) ) {
	/**
	 * The whole aside card is one link (`drawerCardWholeLink`): the card's own link button (a real `<a class="sgs-button">`
	 * with a destination) grows an empty `::after` that covers the card, so a tap anywhere on it follows the one link and
	 * the card carries no second link. Only the wrappers that hold the button stop being positioned, so the cover reaches
	 * out to the card itself; the media frame keeps its own positioning. While the card is hovered the link takes no
	 * transform of its own (a transform would turn the link into the cover's containing block and shrink it), because the
	 * card's lift, tilt and shadow carry the hover.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS, or '' when the switch is off.
	 */
	function sgs_mega_panel_drawer_card_whole_link_css( array $attributes, string $aside_sel ): string {
		if ( empty( $attributes['drawerCardWholeLink'] ) ) {
			return '';
		}
		$link = $aside_sel . ' a.sgs-button';
		return $aside_sel . '{position:relative;}'
			. $aside_sel . ' :is(.sgs-container,.sgs-container__inner):has(a.sgs-button){position:static;}'
			. $link . '::after{content:"";position:absolute;inset:0;z-index:2;}'
			. sgs_hover_state_rules( $link, 'transform:none', ':focus-visible' );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_trailing_css' ) ) {
	/**
	 * The link rows' trailing arrow (`drawerLinkTrailingIcon` = arrow): a
	 * masked arrow at the row's inline end, coloured `drawerLinkTrailingColour`
	 * (default: the row's text colour at 60% opacity).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $row_sel    The link-row selector.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_trailing_css( array $attributes, string $row_sel ): string {
		if ( 'arrow' !== ( $attributes['drawerLinkTrailingIcon'] ?? '' ) ) {
			return '';
		}
		$colour = sgs_colour_value( (string) ( $attributes['drawerLinkTrailingColour'] ?? '' ) );
		$mask   = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12h14M13 6l6 6-6 6'/%3E%3C/svg%3E\")";
		return $row_sel . ' > .sgs-container__inner::after{content:"";flex:none;align-self:center;margin-inline-start:auto;width:16px;height:16px;'
			. 'background-color:' . ( '' !== $colour ? $colour : 'currentColor' ) . ';' . ( '' !== $colour ? '' : 'opacity:.6;' )
			. '-webkit-mask:' . $mask . ' center/contain no-repeat;mask:' . $mask . ' center/contain no-repeat;}';
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_tile_css' ) ) {
	/**
	 * The ground of the repeated tiles inside the drawer copy (`drawerTileBg`: an sgs/gallery's
	 * items and an sgs/card-grid's items) and the border colour of an sgs/gallery's tiles
	 * (`drawerTileBorderColour` at rest, `drawerTileBorderColourHover` on hover,
	 * touch-guarded, and on keyboard focus). The rule is rooted on the in-drawer
	 * panel, so it out-specifies the gallery's own scoped tile rule; an unset
	 * attribute emits nothing.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $drawer_sel The panel's scoped in-drawer root selector.
	 * @return string CSS, or ''.
	 */
	function sgs_mega_panel_drawer_tile_css( array $attributes, string $drawer_sel ): string {
		$tile_sel = $drawer_sel . ' .sgs-gallery__item';
		$border   = sgs_border_element_decls(
			$attributes,
			'drawerTile',
			$tile_sel,
			array(
				'colour' => array(
					'base'  => 'drawerTileBorderColour',
					'hover' => 'drawerTileBorderColourHover',
				),
				'radius' => false,
			)
		);
		$css      = '';
		$ground   = sgs_colour_value( (string) ( $attributes['drawerTileBg'] ?? '' ) );
		if ( '' !== $ground ) {
			$css .= $tile_sel . ',' . $drawer_sel . ' .sgs-card-grid__item{background-color:' . $ground . ';}';
		}
		if ( $border['base'] ) {
			$css .= $tile_sel . '{' . implode( ';', $border['base'] ) . ';}';
		}
		$css .= implode( '', $border['rules'] );
		if ( $border['hover'] && $border['hover'] !== $border['base'] ) {
			$css .= sgs_hover_state_rules( $tile_sel, implode( ';', $border['hover'] ) . ';', ':focus-within' );
		}
		return $css . sgs_emit_tier_decls( $tile_sel, array( 'tablet' => $border['tablet'], 'mobile' => $border['mobile'] ) );
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_card_shadow' ) ) {
	/**
	 * The drawer aside card's own shadow, resting and hover (`drawerCardShadow`, `drawerCardShadowColour`,
	 * `drawerCardShadowHover`, `drawerCardShadowColourHover`): the shared shadow assembler, so a preset slug or a layered
	 * shape paints like every other SGS shadow. Unset prints nothing; the shared aside's own shadow is not touched.
	 *
	 * @param array $attributes Block attributes.
	 * @return array{normal: string[], hover: string[]} The declarations for rest and for hover.
	 */
	function sgs_mega_panel_drawer_card_shadow( array $attributes ): array {
		return sgs_shadow_decls(
			$attributes,
			array(
				'base'         => 'drawerCardShadow',
				'colour'       => 'drawerCardShadowColour',
				'hover'        => 'drawerCardShadowHover',
				'hover_colour' => 'drawerCardShadowColourHover',
			),
			'sgs/mega-panel'
		);
	}
}

if ( ! function_exists( 'sgs_mega_panel_drawer_hover_css' ) ) {
	/**
	 * The drawer copy's own hover: the link row's text group slides toward the inline end
	 * (the number, a sibling of the text group, stays put), the trailing arrow takes a hover
	 * colour at full opacity, and the aside card lifts, tilts, takes its hover shadow and nudges its link icon.
	 * Mouse hover is skipped on touch devices; keyboard focus (focus-visible) inside the row or card applies
	 * the same state. Reduced motion shows no movement.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $row_sel    The in-drawer link-row selector.
	 * @param string $aside_sel  The in-drawer aside selector.
	 * @return string CSS, or '' when no drawer hover is set.
	 */
	function sgs_mega_panel_drawer_hover_css( array $attributes, string $row_sel, string $aside_sel ): string {
		$int = static function ( string $key, int $min, int $max ) use ( $attributes ): int {
			return is_numeric( $attributes[ $key ] ?? null ) ? max( $min, min( $max, (int) $attributes[ $key ] ) ) : 0;
		};

		$shift   = $int( 'drawerLinkTextShiftHover', 0, 60 );
		$lift    = $int( 'drawerCardHoverLift', 0, 40 );
		$rotate  = is_numeric( $attributes['drawerCardHoverRotate'] ?? null ) ? max( -15.0, min( 15.0, round( (float) $attributes['drawerCardHoverRotate'], 2 ) ) ) : 0.0;
		$nudge   = $int( 'drawerCardLinkShiftHover', 0, 40 );
		$arrow   = 'arrow' === ( $attributes['drawerLinkTrailingIcon'] ?? '' ) ? sgs_colour_value( (string) ( $attributes['drawerLinkTrailingColourHover'] ?? '' ) ) : '';
		$tilt    = $lift > 0 || 0.0 !== $rotate;
		$glow    = sgs_mega_panel_drawer_card_shadow( $attributes )['hover'];
		if ( 0 === $shift && '' === $arrow && ! $tilt && 0 === $nudge && ! $glow ) {
			return '';
		}

		$time = sgs_flat_duration_ms( $attributes['drawerHoverDuration'] ?? null, 300 ) . 'ms ' . sgs_motion_easing_css(
			(string) ( $attributes['drawerHoverEasing'] ?? '' ),
			(string) ( $attributes['drawerHoverEasingCustom'] ?? '' ),
			'ease'
		);

		$css   = '';
		$calm  = array();
		// One state rule: the owner hovered (mouse, not on touch devices) or holding keyboard focus (:has(:focus-visible)), then each target inside it.
		$state = static function ( string $owner, array $targets, string $decls ) use ( &$css ): void {
			$mouse = array();
			$focus = array();
			foreach ( $targets as $target ) {
				$mouse[] = SGS_HOVER_NOT_TOUCH . ' ' . $owner . ':hover' . $target;
				$focus[] = $owner . ':has(:focus-visible)' . $target;
			}
			$css .= sgs_hover_media_wrap( implode( ',', $mouse ) . '{' . $decls . '}' );
			if ( ! sgs_focus_rests_active() ) {
				$css .= implode( ',', $focus ) . '{' . $decls . '}';
			}
		};

		if ( $shift > 0 ) {
			$text  = $row_sel . ' > .sgs-container__inner > .wp-block-sgs-container,' . $row_sel . ' > .wp-block-sgs-container';
			$css  .= $text . '{transition:transform ' . $time . ';}';
			$state( $row_sel, array( ' > .sgs-container__inner > .wp-block-sgs-container', ' > .wp-block-sgs-container' ), 'transform:translateX(' . $shift . 'px)' );
			$calm[] = $text;
		}
		if ( '' !== $arrow ) {
			$css .= $row_sel . ' > .sgs-container__inner::after{transition:background-color ' . $time . ',opacity ' . $time . ';}';
			$state( $row_sel, array( ' > .sgs-container__inner::after' ), 'background-color:' . $arrow . ';opacity:1' );
			$calm[] = $row_sel . ' > .sgs-container__inner::after';
		}
		if ( $tilt || $glow ) {
			// One rule per state, so the lift, the tilt and the shadow share one transition list.
			$moves = array_merge( $tilt ? array( 'transform', 'rotate' ) : array(), $glow ? array( 'box-shadow' ) : array() );
			$css  .= $aside_sel . '{transition:' . implode( ',', array_map( static fn( string $p ): string => $p . ' ' . $time, $moves ) ) . ';}';
			$state(
				$aside_sel,
				array( '' ),
				( $lift > 0 ? 'transform:translateY(-' . $lift . 'px);' : '' ) . ( 0.0 !== $rotate ? 'rotate:' . $rotate . 'deg;' : '' ) . ( $glow ? implode( ';', $glow ) . ';' : '' )
			);
			$calm[] = $aside_sel;
		}
		if ( $nudge > 0 ) {
			// A link button that is the card's last slot (or the last item of its wrapper slot) moves as a whole; any other
			// last slot moves the icon of the button it holds. "Last" skips the whole-card link overlay, which the card
			// appends after its slots. The transition rides on exactly the elements the hover moves.
			$last  = ':nth-last-child(1 of :not(.sgs-block-link-overlay))';
			// With the whole card as one link (`drawerCardWholeLink`) the link keeps no transform of its own, so its icon moves.
			$whole = ! empty( $attributes['drawerCardWholeLink'] ) ? ' .sgs-button__icon' : '';
			$icons = array(
				' > .sgs-button' . $last . $whole,
				' > ' . $last . ':not(.sgs-button):not(.wp-block-sgs-container) .sgs-button__icon',
				' > .wp-block-sgs-container:nth-child(2)' . $last . ' > .sgs-container__inner > .sgs-button:last-child' . $whole,
				' > .wp-block-sgs-container:nth-child(2)' . $last . ' > .sgs-container__inner > :last-child:not(.sgs-button) .sgs-button__icon',
			);
			$icon_sel = implode( ',', array_map( static fn( string $t ): string => $aside_sel . $t, $icons ) );
			$css     .= $icon_sel . '{transition:transform ' . $time . ';}';
			$state( $aside_sel, $icons, 'transform:translateX(' . $nudge . 'px)' );
			$calm[] = $icon_sel;
		}
		$css .= '@media (prefers-reduced-motion: reduce){' . implode( ',', $calm ) . '{transition:none;}}';
		return $css;
	}
}
