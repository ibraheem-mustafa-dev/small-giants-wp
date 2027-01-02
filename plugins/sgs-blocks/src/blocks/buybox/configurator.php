<?php
/**
 * sgs/buybox "Pick a set" mode: the pick-several groups, the live preview, the summary and the no-JS fallback.
 *
 * The groups are real checkbox inputs inside a container the view module (configurator-view.js) enhances, so the same
 * markup works without JavaScript: the inputs are tied to the add-to-cart form with the `form` attribute, and the
 * standard add-to-cart POST carries `sgs_picks[attrKey][]` through Configurator_Picks::add_cart_item_data(). Groups come
 * from Configurator_Groups::for_product(), the same resolver the server validation uses.
 *
 * Variation pickers (the pack size, base, chips) stay the standard sgs/option-picker blocks that render.php prints; this
 * file only adds what is new. Colours reach the page as scoped CSS rules on data attributes, never inline styles.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/configurator-look.php';

if ( ! defined( 'SGS_BUYBOX_SIDE_CART_MARKER' ) ) {
	/** Placeholder for the add-to-basket form while the side column is printed ahead of it (`pickSideButton`). */
	define( 'SGS_BUYBOX_SIDE_CART_MARKER', '<!--sgs-buybox-side-cart-->' );
}

if ( ! function_exists( 'sgs_buybox_configurator_styles' ) ) {
	/**
	 * The picker looks a group may wear, mapped onto the option picker's own `pickerStyle` enum.
	 *
	 * @return string[]
	 */
	function sgs_buybox_configurator_styles(): array {
		return array( 'filled', 'outlined', 'ghost', 'tile' );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_state' ) ) {
	/**
	 * Resolve everything the Pick a set markup needs for a product.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param int                 $product_id Product ID.
	 * @return array{groups:array,pack:array,all:array} Active pick groups (key => group), the pack read and every group.
	 */
	function sgs_buybox_configurator_state( array $attributes, int $product_id ): array {
		unset( $attributes );
		$all    = \SGS\Blocks\Configurator_Groups::for_product( $product_id );
		$active = \SGS\Blocks\sgs_picks_active_groups( $all );
		$pack   = \SGS\Blocks\Configurator_Groups::pack( $product_id, $all );
		foreach ( $active as $key => $group ) {
			$mode = \SGS\Blocks\sgs_picks_share_mode( $group['flags']['share'] ?? 'none' );
			// No readable pack number (no pack option and no fixed piece count): a share mode cannot run, so the group is a plain list.
			if ( 'none' !== $mode && ! \SGS\Blocks\sgs_picks_pack_readable( $pack ) ) {
				$mode = 'none';
			}
			$active[ $key ]['flags']['share'] = $mode;
			if ( 'none' !== $mode ) {
				$active[ $key ]['flags']['most'] = min( (int) $group['flags']['most'], max( \SGS\Blocks\sgs_picks_pack_sizes( $pack ) ) );
			}
		}
		$product = function_exists( 'wc_get_product' ) ? wc_get_product( $product_id ) : null;
		return array(
			'groups' => $active,
			'pack'   => $pack,
			'all'    => $all,
			'name'   => $product ? (string) $product->get_name() : '',
		);
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_css' ) ) {
	/**
	 * Scoped CSS: each option's colour dot or image (attribute selectors, so no inline style), the preview base and the picker box.
	 *
	 * @param array<string,mixed> $state      From sgs_buybox_configurator_state().
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The block's scoped root selector.
	 * @param string[]            $tiered_keys Attribute keys declared as per-device objects.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_configurator_css( array $state, array $attributes, string $root_sel, array $tiered_keys = array() ): array {
		$css = array();
		// The second tick colour, used on a dot the tick colour (white unless set) can hardly be seen on.
		$pale = sgs_colour_value( (string) ( $attributes['pickerDotTickPaleColour'] ?? '' ) );
		$tick = '';
		if ( '' !== $pale && function_exists( 'sgs_colour_hex_for_contrast' ) && function_exists( 'sgs_wcag_contrast_ratio' ) ) {
			$tick = sgs_colour_hex_for_contrast( (string) ( $attributes['pickerDotTickColour'] ?? '' ) );
			$tick = '' === $tick ? '#ffffff' : $tick;
		}
		foreach ( $state['all'] as $group ) {
			foreach ( $group['terms'] as $term ) {
				$sel = $root_sel . ' [data-sgs-swatch="' . esc_attr( $group['key'] . ':' . $term['slug'] ) . '"]';
				if ( '' !== $term['colour'] ) {
					$css[] = $sel . '{background-color:' . $term['colour'] . ';}';
					$dot   = '' === $tick ? '' : sgs_colour_hex_for_contrast( (string) $term['colour'] );
					if ( '' !== $dot && sgs_wcag_contrast_ratio( $tick, $dot ) < 1.5 ) {
						$css[] = $sel . '{--sgs-pick-dot-tick:' . $pale . ';}';
					}
				}
				if ( $term['image'] > 0 ) {
					$url = wp_get_attachment_image_url( (int) $term['image'], 'thumbnail' );
					if ( $url ) {
						$css[] = $sel . '{background-image:url("' . esc_url_raw( $url ) . '");background-size:cover;}';
					}
				}
			}
		}
		$box      = array();
		$box_fill = sgs_colour_value( (string) ( $attributes['pickerBoxBackgroundColour'] ?? '' ) );
		if ( '' !== $box_fill ) {
			$box[] = 'background-color:' . $box_fill;
		}
		// The box's border (width as one length or a box, colour with its Hover, corners) is the assembler's; its base declarations share the box's rule.
		$box_sel    = $root_sel . ' .sgs-buybox__pick-box';
		$box_border = sgs_buybox_picker_box_border( $attributes, $box_sel );
		$box        = array_merge( $box, $box_border['base'] );
		$css        = array_merge( $css, sgs_buybox_configurator_look_css( $attributes, $root_sel ) );
		if ( $box ) {
			$css[] = $box_sel . '{' . implode( ';', $box ) . ';padding:var(--wp--preset--spacing--30,1rem);}';
		}
		$css = array_merge( $css, sgs_buybox_border_tail( $box_border, $box_sel ) );
		return array_merge( $css, sgs_buybox_configurator_extra_css( $attributes, $root_sel, $tiered_keys ) );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_tier_css' ) ) {
	/**
	 * A per-device setting (`{desktop, tablet, mobile}`) as scoped rules for one property: a top/right/bottom/left box
	 * (padding by default) or, with `$box` false, a single length (font-size, gap).
	 *
	 * @param mixed  $value    The attribute value.
	 * @param string $selector Scoped selector.
	 * @param string $property CSS property.
	 * @param bool   $box      True when the value is a four-side box per device.
	 * @return string[] CSS rules (desktop, then the tablet and mobile media rules).
	 */
	function sgs_buybox_configurator_tier_css( $value, string $selector, string $property = 'padding', bool $box = true ): array {
		$css = sgs_emit_responsive_css(
			$selector,
			array(
				array(
					'value'        => is_array( $value ) ? $value : array(),
					'css'          => $property,
					'box'          => $box,
					'unit_default' => 'px',
				),
			)
		);
		return '' === $css ? array() : array( $css );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_selected_text' ) ) {
	/**
	 * The text colour of a selected option: the author's own colour, else black or white, whichever reads best (4.5:1)
	 * on the selected fill, so a light fill never carries the option picker's white default.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return string A CSS colour, or '' when neither a text colour nor a readable fill exists.
	 */
	function sgs_buybox_configurator_selected_text( array $attributes ): string {
		$own = sgs_colour_value( (string) ( $attributes['pickSelectedTextColour'] ?? '' ) );
		if ( '' !== $own ) {
			return $own;
		}
		if ( ! function_exists( 'sgs_colour_hex_for_contrast' ) || ! function_exists( 'sgs_wcag_text_colour_for_bg' ) ) {
			return '';
		}
		$hex = sgs_colour_hex_for_contrast( (string) ( $attributes['pickSelectedBackgroundColour'] ?? '' ) );
		return '' === $hex ? '' : sgs_wcag_text_colour_for_bg( $hex );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_look_css' ) ) {
	/**
	 * The Pick a set look settings as scoped rules: the preview box, the selected colours (every group), the pick-several
	 * pills and the priced tiles. Each attribute is read by name so the wiring check sees it reach a declaration.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The block's scoped root selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_configurator_look_css( array $attributes, string $root_sel ): array {
		$css     = array();
		$preview = array();
		$fill    = sgs_colour_value( (string) ( $attributes['previewBackgroundColour'] ?? '' ) );
		if ( '' !== $fill ) {
			$preview[] = 'background:' . $fill;
		}
		if ( $preview ) {
			$css[] = $root_sel . ' .sgs-buybox__pick-preview{' . implode( ';', $preview ) . ';}';
		}
		// The `preview` slot's border and corners print on the preview box (it also holds the colour dots and the clip), which
		// carries `{uid}-preview`; the block's scope class is the first class of its scoped root selector.
		$css[] = sgs_pcm_chrome_css( $attributes, 'preview', explode( '.', ltrim( $root_sel, '.' ) )[0] . '-preview' );
		$css = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['previewPadding'] ?? null, $root_sel . ' .sgs-buybox__pick-preview' ) );

		// Selected options: one pair of custom properties read by the pick-several pills and by every option picker.
		$sel_fill   = sgs_colour_value( (string) ( $attributes['pickSelectedBackgroundColour'] ?? '' ) );
		$sel_border = sgs_colour_value( (string) ( $attributes['pickSelectedBorderColour'] ?? '' ) );
		$vars       = array();
		if ( '' !== $sel_fill ) {
			$vars[] = '--sgs-pick-sel-bg:' . $sel_fill;
			$vars[] = '--sgs-op-sel-bg:' . $sel_fill;
		}
		if ( '' !== $sel_border ) {
			$vars[] = '--sgs-pick-sel-border:' . $sel_border;
			$vars[] = '--sgs-op-sel-border:' . $sel_border;
		}
		$sel_text = sgs_buybox_configurator_selected_text( $attributes );
		if ( '' !== $sel_text ) {
			$vars[] = '--sgs-pick-sel-text:' . $sel_text;
			$vars[] = '--sgs-op-sel-text:' . $sel_text;
		}
		if ( $vars ) {
			$css[] = $root_sel . '{' . implode( ';', $vars ) . ';}';
		}

		$css    = array_merge( $css, sgs_buybox_pick_option_border_css( $attributes, $root_sel . ' .sgs-buybox__pick-option' ) );
		$css    = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickOptionPadding'] ?? null, $root_sel . ' .sgs-buybox__pick-option' ) );
		$css    = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickOptionMargin'] ?? null, $root_sel . ' .sgs-buybox__pick-option', 'margin' ) );
		// Pick-several option text.
		$css    = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickOptionFontSize'] ?? null, $root_sel . ' .sgs-buybox__pick-option', 'font-size', false ) );
		$css[]  = sgs_typography_css_rule( $attributes, 'pickOption', $root_sel . ' .sgs-buybox__pick-option', '', false, false, sgs_object_attr_keys( 'sgs/buybox' ), array(), array( 'FontFamily', 'FontWeight', 'LineHeight', 'LetterSpacing', 'TextTransform' ) );
		$o_gap  = sgs_css_length_value( (string) ( $attributes['pickOptionGap'] ?? '' ) );
		if ( '' !== $o_gap ) {
			$css[] = $root_sel . ' .sgs-buybox-pick__options{gap:' . $o_gap . ';}';
		}

		// The tile settings reach the groups drawn as tiles only.
		$tile_box = $root_sel . ' .sgs-buybox__pick-box .sgs-option-picker--tile';
		$css      = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickTilePadding'] ?? null, $tile_box . ' .sgs-option-picker__pill--tile' ) );
		$t_gap    = sgs_css_length_value( (string) ( $attributes['pickTileGap'] ?? '' ) );
		if ( '' !== $t_gap ) {
			$css[] = $tile_box . ' .sgs-option-picker__options{gap:' . $t_gap . ';}';
		}

		// Pack tile text: the number, the price line and the each-line size independently.
		$tile = $root_sel . ' .sgs-buybox__pick-box .sgs-option-picker--tile';
		$css  = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickTileNumberSize'] ?? null, $tile . ' .sgs-option-picker__pill-label', 'font-size', false ) );
		$css  = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickTilePriceSize'] ?? null, $tile . ' .sgs-option-picker__sub-label', 'font-size', false ) );
		$css  = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickTileEachSize'] ?? null, $tile . ' .sgs-option-picker__term-description', 'font-size', false ) );

		$css[] = sgs_typography_css_rule( $attributes, 'pickTileNumber', $tile . ' .sgs-option-picker__pill-label', '', false, false, sgs_object_attr_keys( 'sgs/buybox' ), array(), array( 'FontFamily', 'LineHeight' ) );

		// Pill-style priced groups (base, chips): their own radius, padding, gap and text size.
		$pill  = $root_sel . ' .sgs-buybox__pick-box .sgs-option-picker:not(.sgs-option-picker--tile)';
		$p_gap = sgs_css_length_value( (string) ( $attributes['pickPricedGap'] ?? '' ) );
		// The selected pill reads the custom property (per device); the resting pill takes the assembler's declarations.
		$css = array_merge( $css, sgs_op_pill_radius_var_rules( $attributes['pickPricedRadius'] ?? null, $pill ) );
		$css = array_merge( $css, sgs_buybox_pick_priced_border_css( $attributes, $pill . ' .sgs-option-picker__pill' ) );
		if ( '' !== $p_gap ) {
			$css[] = $pill . ' .sgs-option-picker__options{gap:' . $p_gap . ';}';
		}
		$css = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickPricedPadding'] ?? null, $pill . ' .sgs-option-picker__pill' ) );
		// A priced pill that carries a colour dot: its own padding, where it differs from a plain pill's.
		$css = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickPricedDotPadding'] ?? null, $pill . ' .sgs-option-picker__pill:has(.sgs-option-picker__swatch)' ) );
		$css = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickPricedFontSize'] ?? null, $pill . ' .sgs-option-picker__pill', 'font-size', false ) );
		$css[] = sgs_typography_css_rule( $attributes, 'pickPriced', $pill . ' .sgs-option-picker__pill', '', false, false, sgs_object_attr_keys( 'sgs/buybox' ), array(), array( 'FontFamily', 'FontWeight', 'LineHeight', 'LetterSpacing', 'TextTransform' ) );
		$css = array_merge( $css, sgs_buybox_configurator_tier_css( $attributes['pickPricedMinHeight'] ?? null, $pill . ' .sgs-option-picker__pill', 'min-height', false ) );
		if ( 'auto' === ( $attributes['pickPricedLayout'] ?? '' ) ) {
			// Auto width: the options row wraps as a flex row and each pill sizes to its own text.
			$css[] = $pill . ' .sgs-option-picker__options{display:flex;flex-wrap:wrap;align-items:center;}';
			$css[] = $pill . ' .sgs-option-picker__option{width:auto;}';
			$css[] = $pill . ' .sgs-option-picker__pill{width:auto;}';
		}
		if ( '' !== (string) ( $attributes['pickSideAxis'] ?? '' ) ) {
			// The moved picker keeps the look rules above (they read `.sgs-buybox__pick-box`) but not a second box.
			$css[] = $root_sel . ' .sgs-buybox-pick__side-picker.sgs-buybox__pick-box{background:none;border:0;border-radius:0;padding:0;}';
		}
		return array_merge( $css, sgs_buybox_configurator_badge_css( $attributes, $root_sel ) );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_badge_css' ) ) {
	/**
	 * The term badge ("Most popular") colours: the author's own fill and text, else a text colour that reads 4.5:1 on the
	 * fill. Nothing prints when the stylesheet's own pair (the primary fill with the inverse text) already reads 4.5:1.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The block's scoped root selector.
	 * @return string[] CSS rules.
	 */
	function sgs_buybox_configurator_badge_css( array $attributes, string $root_sel ): array {
		$fill = sgs_colour_value( (string) ( $attributes['pickBadgeBackgroundColour'] ?? '' ) );
		$text = sgs_colour_value( (string) ( $attributes['pickBadgeTextColour'] ?? '' ) );
		if ( '' === $text && function_exists( 'sgs_resolve_palette_hex' ) && function_exists( 'sgs_wcag_preferred_text_colour_for_bg' ) ) {
			$fill_hex = sgs_colour_hex_for_contrast( '' !== $fill ? (string) $attributes['pickBadgeBackgroundColour'] : sgs_resolve_palette_hex( 'primary' ) );
			$base     = sgs_colour_hex_for_contrast( sgs_resolve_palette_hex( 'text-inverse', sgs_resolve_palette_hex( 'surface' ) ) );
			if ( '' !== $fill_hex && ( '' !== $fill || '' === $base || sgs_wcag_contrast_ratio( $base, $fill_hex ) < 4.5 ) ) {
				$text = sgs_wcag_preferred_text_colour_for_bg( $fill_hex, $base );
			}
		}
		$decl = array();
		if ( '' !== $fill ) {
			$decl[] = 'background-color:' . $fill;
		}
		if ( '' !== $text ) {
			$decl[] = 'color:' . $text;
		}
		if ( ! $decl ) {
			return array();
		}
		$box = $root_sel . ' .sgs-buybox__pick-box';
		return array( $box . ' .sgs-option-picker__term-badge,' . $box . ' .sgs-buybox-pick__option-badge{' . implode( ';', $decl ) . ';}' );
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_group_html' ) ) {
	/**
	 * One pick-several group: a heading with its limit, then one real checkbox per option.
	 *
	 * @param array<string,mixed>  $group    Group from the resolver.
	 * @param string               $style    filled|outlined|ghost|tile.
	 * @param string               $form_id  The add-to-cart form's id (inputs are tied to it with `form`).
	 * @param string               $uid      Block uid (makes the heading id unique per box).
	 * @param int                  $pack_max Largest pack, for the counts steppers (0 when none).
	 * @param array<string,string> $heading  Heading text and hint from sgs_buybox_configurator_heading_parts(); empty keeps the default heading.
	 * @param bool                 $swatches Whether the options draw their colour dot or image (`pickNoSwatchGroups` names the groups that do not).
	 * @param bool                 $ticks    Whether a chosen option's dot carries the tick (`pickNoTickGroups` names the groups that do not).
	 * @return string Escaped markup.
	 */
	function sgs_buybox_configurator_group_html( array $group, string $style, string $form_id, string $uid, int $pack_max, array $heading = array(), bool $swatches = true, bool $ticks = true ): string {
		$flags   = $group['flags'];
		$key     = (string) $group['key'];
		$label   = (string) $group['label'];
		$least   = (int) $flags['least'];
		$most    = (int) $flags['most'];
		$mode    = (string) $flags['share'];
		$title   = $least === $most
			/* translators: 1: option group name, 2: number to choose. */
			? sprintf( __( '%1$s, choose %2$d', 'sgs-blocks' ), $label, $most )
			/* translators: 1: option group name, 2: most that can be chosen. */
			: sprintf( __( '%1$s, choose up to %2$d', 'sgs-blocks' ), $label, $most );
		$head_id = $uid . '-' . sanitize_html_class( $key ) . '-title';
		$err_id  = $uid . '-' . sanitize_html_class( $key ) . '-err';

		$out  = '<div class="sgs-buybox-pick__group" role="group" aria-labelledby="' . esc_attr( $head_id ) . '"';
		$out .= ' data-sgs-pick-group="' . esc_attr( $key ) . '"';
		$out .= $ticks ? '' : ' data-tick="none"';
		$out .= ' data-least="' . esc_attr( (string) $least ) . '" data-most="' . esc_attr( (string) $most ) . '"';
		$out .= ' data-overflow="' . esc_attr( (string) $flags['overflow'] ) . '" data-share="' . esc_attr( $mode ) . '"';
		$out .= ' data-label="' . esc_attr( $label ) . '"';
		/* translators: %1$d: most picks, %2$s: option group name. */
		$out .= ' data-limit-message="' . esc_attr( sprintf( __( 'You can choose up to %1$d for %2$s. Remove one to add another.', 'sgs-blocks' ), $most, $label ) ) . '"';
		/* translators: %1$d: fewest picks, %2$s: option group name. */
		$out .= ' data-least-message="' . esc_attr( sprintf( __( 'Please choose at least %1$d for %2$s.', 'sgs-blocks' ), $least, $label ) ) . '"';
		$out .= ' data-err-id="' . esc_attr( $err_id ) . '">';
		if ( array() === $heading ) {
			$out .= '<p class="sgs-buybox-pick__group-title" id="' . esc_attr( $head_id ) . '">' . esc_html( $title ) . '</p>';
		} else {
			// The author's heading; the limit stays in the accessible name through a screen-reader-only tail.
			$out .= '<p class="sgs-buybox-pick__group-title" id="' . esc_attr( $head_id ) . '">' . esc_html( $heading['text'] );
			// A single-choice group (most 1) has nothing to count or share between picks, so the author's pick-several hint is left out.
			if ( '' !== $heading['hint'] && $most > 1 ) {
				if ( sgs_buybox_configurator_hint_counts( $heading['hint'] ) ) {
					// A hint with a placeholder is a polite live region: the view script re-fills it from the template on every
					// change, and writes only when the text differs, so it is announced once per change.
					$picked = 0;
					foreach ( $group['terms'] as $term ) {
						$picked += (string) $term['slug'] === (string) $flags['startWith'] ? 1 : 0;
					}
					$out .= ' <span class="sgs-buybox-pick__hint" data-sgs-hint-template="' . esc_attr( $heading['hint'] ) . '" aria-live="polite">' . esc_html( sgs_buybox_configurator_hint_fill( $heading['hint'], $picked, $most ) ) . '</span>';
				} else {
					$out .= ' <span class="sgs-buybox-pick__hint">' . esc_html( $heading['hint'] ) . '</span>';
				}
			}
			$out .= '<span class="sgs-sr-only">' . esc_html( substr( $title, strlen( $label ) ) ) . '</span></p>';
		}
		$out .= '<div class="sgs-buybox-pick__options sgs-buybox-pick__options--' . esc_attr( $style ) . '">';
		foreach ( $group['terms'] as $term ) {
			$slug    = (string) $term['slug'];
			$checked = $slug === (string) $flags['startWith'];
			$has_dot = '' !== $term['colour'] || $term['image'] > 0;
			$out    .= '<label class="sgs-buybox-pick__option sgs-buybox__pick-option sgs-focus-card">';
			$out    .= '<input class="sgs-buybox-pick__input sgs-focus-source" type="checkbox" form="' . esc_attr( $form_id ) . '" name="sgs_picks[' . esc_attr( $key ) . '][]" value="' . esc_attr( $slug ) . '" data-label="' . esc_attr( (string) $term['label'] ) . '" data-colour="' . esc_attr( (string) $term['colour'] ) . '"' . ( $term['image'] > 0 ? ' data-has-image="1"' : '' ) . ( $checked ? ' checked' : '' ) . ' />';
			$out    .= '<span class="sgs-buybox-pick__option-body">';
			if ( $swatches && ( $has_dot || 'tile' === $style ) ) {
				$out .= '<span class="sgs-buybox-pick__swatch' . ( '' !== $term['colour'] && '#ffffff' === strtolower( $term['colour'] ) ? ' sgs-buybox-pick__swatch--light' : '' ) . '" data-sgs-swatch="' . esc_attr( $key . ':' . $slug ) . '" aria-hidden="true"></span>';
			}
			$out .= '<span class="sgs-buybox-pick__option-name">' . esc_html( (string) $term['label'] ) . '</span>';
			if ( '' !== $term['description'] && 'tile' === $style ) {
				$out .= '<span class="sgs-buybox-pick__option-desc">' . esc_html( $term['description'] ) . '</span>';
			}
			if ( '' !== $term['badge'] ) {
				$out .= '<span class="sgs-buybox-pick__option-badge">' . esc_html( $term['badge'] ) . '</span>';
			}
			$out .= '</span>';
			if ( 'counts' === $mode ) {
				$out .= '<span class="sgs-buybox-pick__stepper" data-sgs-stepper hidden>';
				/* translators: %s: option name. */
				$out .= '<button type="button" class="sgs-buybox-pick__step" data-step="-1" aria-label="' . esc_attr( sprintf( __( 'Fewer %s', 'sgs-blocks' ), $term['label'] ) ) . '">&minus;</button>';
				$out .= '<output class="sgs-buybox-pick__count" aria-live="off">0</output>';
				/* translators: %s: option name. */
				$out .= '<button type="button" class="sgs-buybox-pick__step" data-step="1" aria-label="' . esc_attr( sprintf( __( 'More %s', 'sgs-blocks' ), $term['label'] ) ) . '">+</button>';
				$out .= '<input type="hidden" form="' . esc_attr( $form_id ) . '" name="sgs_pick_counts[' . esc_attr( $key ) . '][' . esc_attr( $slug ) . ']" value="0" data-sgs-count disabled />';
				$out .= '</span>';
			}
			$out .= '</label>';
		}
		$out .= '</div>';
		$out .= '<p class="sgs-buybox-pick__group-error" id="' . esc_attr( $err_id ) . '" role="alert" hidden></p>';
		$out .= '</div>';
		return $out;
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_open' ) ) {
	/**
	 * Opening markup of the Pick a set shell: the root with its data and the first column that holds every picker.
	 *
	 * @param array<string,mixed> $state      From sgs_buybox_configurator_state().
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return string Escaped markup.
	 */
	function sgs_buybox_configurator_open( array $state, array $attributes ): string {
		$template = trim( (string) ( $attributes['summaryText'] ?? '' ) );
		$template = '' !== $template ? $template : 'Your {pack}: {split}';
		$one      = trim( (string) ( $attributes['summaryTextOne'] ?? '' ) );
		$pack     = $state['pack'];
		$layer    = sanitize_key( (string) ( $attributes['previewLayerAxis'] ?? '' ) );
		$layer_c  = array();
		$pack_l   = array();
		foreach ( $state['all'] as $group ) {
			foreach ( $group['terms'] as $term ) {
				if ( '' !== $layer && $group['key'] === $layer && '' !== $term['colour'] ) {
					$layer_c[ $term['slug'] ] = $term['colour'];
				}
				if ( '' !== $pack['key'] && $group['key'] === $pack['key'] ) {
					$pack_l[ $term['slug'] ] = $term['label'];
				}
			}
		}
		$out  = '<div class="sgs-buybox-pick' . ( ! empty( $attributes['pickHidePreview'] ) ? ' sgs-buybox-pick--no-preview' : '' ) . ( ! empty( $attributes['pickerDotTickInside'] ) ? ' sgs-buybox-pick--dot-tick' : '' ) . ( ! empty( $attributes['pickSideButton'] ) ? ' sgs-buybox-pick--side-cart' : '' ) . '" data-sgs-pick';
		$out .= ' data-summary="' . esc_attr( $template ) . '"';
		if ( '' !== $one ) {
			$out .= ' data-summary-one="' . esc_attr( $one ) . '"';
		}
		if ( 'lowercase' === ( $attributes['pickSummaryNameCase'] ?? '' ) ) {
			$out .= ' data-summary-case="lowercase"';
		}
		$bar_line = trim( (string) ( $attributes['stickyBarSummaryText'] ?? '' ) );
		if ( '' !== $bar_line ) {
			$out .= ' data-summary-bar="' . esc_attr( $bar_line ) . '"';
		}
		if ( str_contains( $template . $one . $bar_line, '{product}' ) ) {
			$out .= ' data-product-name="' . esc_attr( (string) ( $state['name'] ?? '' ) ) . '"';
		}
		$out .= ' data-pack-axis="' . esc_attr( $pack['key'] ) . '"';
		$out .= ' data-pack-units="' . esc_attr( (string) wp_json_encode( (object) $pack['units'] ) ) . '"';
		if ( $pack['fixed'] > 0 ) {
			$out .= ' data-pack-fixed="' . esc_attr( (string) $pack['fixed'] ) . '"';
		}
		$out .= ' data-pack-labels="' . esc_attr( (string) wp_json_encode( (object) $pack_l ) ) . '"';
		$out .= ' data-layer-axis="' . esc_attr( $layer ) . '"';
		$out .= ' data-layer-colours="' . esc_attr( (string) wp_json_encode( (object) $layer_c ) ) . '">';
		$out .= '<div class="sgs-buybox-pick__groups sgs-buybox__pick-box">';
		return $out;
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_close' ) ) {
	/**
	 * Everything after the pickers: the pick groups, then the side column (preview, caption; the preview box is left out when `pickHidePreview` is on) and the shared messages.
	 *
	 * @param array<string,mixed> $state      From sgs_buybox_configurator_state().
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $form_id    The add-to-cart form's id.
	 * @param string              $uid        Block uid.
	 * @param int                 $heading_offset Groups numbered before these (the variation pickers), for the auto number.
	 * @param string              $side_picker The rendered picker of the `pickSideAxis` attribute ('' when none), printed under the preview.
	 * @param string[]            $order       Every group's key in draw order when `pickGroupOrder` changes it (sgs_buybox_configurator_group_order()), else empty.
	 * @param array<string,string> $axis_html  The rendered variation pickers by attribute key, held back for that order; empty when render.php printed them.
	 * @return string Escaped markup.
	 */
	function sgs_buybox_configurator_close( array $state, array $attributes, string $form_id, string $uid, int $heading_offset = 0, string $side_picker = '', array $order = array(), array $axis_html = array() ): string {
		$styles    = sgs_buybox_configurator_styles();
		$by_key    = is_array( $attributes['groupStyles'] ?? null ) ? $attributes['groupStyles'] : array();
		$fallback  = sanitize_key( (string) ( $attributes['pickerStyle'] ?? '' ) );
		$sizes     = \SGS\Blocks\sgs_picks_pack_sizes( $state['pack'] );
		$pack_max  = array() !== $sizes ? max( $sizes ) : 0;
		$out       = '';
		$position  = $heading_offset;
		$groups    = array();
		foreach ( $state['groups'] as $key => $group ) {
			++$position;
			// A group's auto number is its place in the draw order.
			$place          = array() !== $order && in_array( (string) $key, $order, true ) ? (int) array_search( (string) $key, $order, true ) + 1 : $position;
			$style          = sanitize_key( (string) ( $by_key[ $key ] ?? '' ) );
			$style          = in_array( $style, $styles, true ) ? $style : ( in_array( $fallback, $styles, true ) ? $fallback : 'outlined' );
			$groups[ $key ] = sgs_buybox_configurator_group_html( $group, $style, $form_id, $uid, $pack_max, sgs_buybox_configurator_heading_parts( $attributes, (string) $key, (string) $group['label'], $place ), ! in_array( (string) $key, (array) ( $attributes['pickNoSwatchGroups'] ?? array() ), true ), ! in_array( (string) $key, (array) ( $attributes['pickNoTickGroups'] ?? array() ), true ) );
		}
		// The choice summary stands under the preview, or at the foot of the picker box (pickCaptionPosition 'box'): inside the last
		// pick group where one is drawn last, else after the last picker.
		$boxed   = 'box' === ( $attributes['pickCaptionPosition'] ?? '' );
		$caption = '<p class="sgs-buybox-pick__caption sgs-buybox__pick-summary" data-sgs-caption></p>';
		$drawn   = array();
		if ( array() === $order ) {
			$drawn = array_values( $groups );
		} else {
			// The variation pickers and the pick groups interleaved in the draw order (pickGroupOrder); the side picker is printed below.
			foreach ( $order as $key ) {
				$drawn[] = $axis_html[ $key ] ?? ( $groups[ $key ] ?? '' );
			}
		}
		$drawn = array_values( array_filter( $drawn ) );
		if ( $boxed ) {
			$last = count( $drawn ) - 1;
			if ( $last >= 0 && 0 === strpos( $drawn[ $last ], '<div class="sgs-buybox-pick__group"' ) ) {
				$drawn[ $last ] = substr( $drawn[ $last ], 0, -6 ) . $caption . '</div>';
			} else {
				$drawn[] = $caption;
			}
		}
		$out .= implode( '', $drawn );
		$out .= '</div>'; // End .sgs-buybox-pick__groups.

		// The preview picture is the `preview` slot: decorative (the box's label is the live summary), without the box
		// settings, which print on the box itself.
		$preview = sgs_pcm_render(
			'preview',
			sgs_pcm_picture_attrs( $attributes, 'preview' ),
			$uid . '-preview-image',
			array(
				'alt'        => '',
				'decorative' => true,
				'block'      => 'sgs/buybox',
				'class'      => 'sgs-buybox-pick__preview-image',
			)
		);
		$image    = $preview['html'] . sgs_pcm_style( $preview['css'] );
		$side_at  = strlen( $out );
		$out     .= '<div class="sgs-buybox-pick__side">';
		$out     .= '<figure class="sgs-buybox-pick__preview">';
		if ( empty( $attributes['pickHidePreview'] ) ) {
			$out .= '<div class="sgs-buybox-pick__preview-box sgs-buybox__pick-preview ' . esc_attr( $uid ) . '-preview' . ( '' === $preview['html'] ? ' sgs-buybox-pick__preview-box--plain' : '' ) . '" role="img" aria-label="" data-sgs-preview>' . $image . '<span class="sgs-buybox-pick__dots" data-sgs-dots aria-hidden="true"></span></div>';
		}
		if ( ! $boxed ) {
			$out .= '<figcaption class="sgs-buybox-pick__caption sgs-buybox__pick-summary" data-sgs-caption></figcaption>';
		}
		$out     .= '</figure>';
		if ( empty( $attributes['pickHidePerUnit'] ) ) {
			$out .= '<p class="sgs-buybox-pick__per-unit" data-sgs-per-unit hidden></p>';
		}
		if ( '' !== $side_picker ) {
			$out .= '<div class="sgs-buybox-pick__side-picker sgs-buybox__pick-box">' . $side_picker . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered by render_block().
		}
		if ( ! empty( $attributes['pickSideButton'] ) ) {
			// render.php swaps this marker for the add-to-basket form once it has built it.
			$out .= '<div class="sgs-buybox-pick__side-cart">' . SGS_BUYBOX_SIDE_CART_MARKER . '</div>';
		}
		$out     .= '</div>';
		// With the summary in the box, a side column with nothing left in it is not printed.
		if ( $boxed && '<div class="sgs-buybox-pick__side"><figure class="sgs-buybox-pick__preview"></figure></div>' === substr( $out, $side_at ) ) {
			$out = substr( $out, 0, $side_at );
		}
		$out     .= '<p class="sgs-buybox-pick__live sgs-sr-only" role="status" aria-live="polite" data-sgs-live></p>';
		$out     .= '<p class="sgs-buybox-pick__undo-row" data-sgs-undo-row hidden><button type="button" class="sgs-buybox-pick__undo" data-sgs-undo>' . esc_html__( 'Undo', 'sgs-blocks' ) . '</button></p>';
		$out     .= '</div>'; // End .sgs-buybox-pick.
		return $out;
	}
}

if ( ! function_exists( 'sgs_buybox_configurator_hidden_inputs' ) ) {
	/**
	 * Hidden inputs that turn the add-to-cart form into WooCommerce's standard add-to-cart POST, for a shopper without
	 * JavaScript: the product, the default variation and its attribute values. With JavaScript the store handles the add.
	 *
	 * @param int                 $product_id   Parent product ID.
	 * @param int                 $variation_id Default variation ID.
	 * @param array<string,mixed> $axes         Default axes: attribute => term slug.
	 * @return string Escaped markup.
	 */
	function sgs_buybox_configurator_hidden_inputs( int $product_id, int $variation_id, array $axes ): string {
		$out = '<input type="hidden" name="add-to-cart" value="' . esc_attr( (string) $product_id ) . '" />'
			. '<input type="hidden" name="product_id" value="' . esc_attr( (string) $product_id ) . '" />'
			. '<input type="hidden" name="variation_id" value="' . esc_attr( (string) $variation_id ) . '" />';
		foreach ( $axes as $taxonomy => $slug ) {
			$out .= '<input type="hidden" name="attribute_' . esc_attr( (string) $taxonomy ) . '" value="' . esc_attr( (string) $slug ) . '" />';
		}
		return $out;
	}
}
