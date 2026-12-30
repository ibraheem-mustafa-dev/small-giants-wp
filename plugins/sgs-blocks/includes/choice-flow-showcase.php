<?php
/**
 * Showcase layout helpers for sgs/choice-flow (Spec 43 FR-43-24, v1.8.0).
 *
 * Holds markup and CSS that `choice-flow/render.php`,
 * `choice-flow-question/render.php` and `choice-flow-summary.php` need but
 * can't build inline — those files sit at or near this codebase's 300-line
 * cap. `function_exists()` guards match every other render helper in this
 * plugin (safe against the file loading more than once per request).
 *
 * NO-INLINE (Spec 32): colours reach the stylesheet as custom-property
 * values in the flow's own scoped `<style>`, never as `style="…"`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_choice_flow_question_intro_html' ) ) {
	/**
	 * The question's optional intro paragraph, shown under the title in both
	 * the `compact` and `showcase` layouts (style.css caps its width only in
	 * `showcase`). Empty attribute renders nothing — no empty `<p>`.
	 *
	 * @param array $attributes This block's own attributes.
	 * @return string Escaped HTML, or '' when unset.
	 */
	function sgs_choice_flow_question_intro_html( array $attributes ): string {
		$intro = isset( $attributes['intro'] ) ? trim( (string) $attributes['intro'] ) : '';
		if ( '' === $intro ) {
			return '';
		}
		// introWidth: a set width in characters as a modifier class (style.css), never an inline style.
		$width = (string) ( $attributes['introWidth'] ?? '' );
		$class = in_array( $width, array( '52', '56', '58', '60', '64', 'none' ), true ) ? ' sgs-choice-flow-question__intro--w' . $width : '';
		return '<p class="sgs-choice-flow-question__intro' . esc_attr( $class ) . '">' . sgs_rich_text_kses( $intro ) . '</p>';
	}
}

if ( ! function_exists( 'sgs_choice_flow_question_intro_css' ) ) {
	/**
	 * The scoped `<style>` element for the intro paragraph's colour.
	 *
	 * @param array  $attributes This block's own attributes.
	 * @param string $uid        The block's uid class (without the dot).
	 * @return string The `<style>` element, or '' when nothing is set.
	 */
	function sgs_choice_flow_question_intro_css( array $attributes, string $uid ): string {
		$css = sgs_text_states_css(
			'.' . $uid . '.' . $uid . '.sgs-choice-flow-question .sgs-choice-flow-question__intro',
			$attributes,
			array( 'base' => 'introColour' )
		);
		return '' === $css ? '' : '<style>' . wp_strip_all_tags( $css ) . '</style>';
	}
}

if ( ! function_exists( 'sgs_choice_flow_question_data_attrs' ) ) {
	/**
	 * The question wrapper's data attributes the flow's scripts read:
	 * `data-eyebrow` (replaces "Question N of M" and leaves this question out
	 * of the count), `data-summary-label` (the stage line's label for an
	 * unpriced answer), `data-bag-line` (`0` when the answer stays off the bag line), `data-price-prefix` (a starting price) and
	 * `data-inline-next` (the chosen option's next step opens underneath).
	 *
	 * @param array $attributes The question block's attributes.
	 * @return array<string,string> Attribute name => raw value (escaped by get_block_wrapper_attributes()).
	 */
	function sgs_choice_flow_question_data_attrs( array $attributes ): array {
		$out = array();
		foreach ( array(
			'eyebrow'      => 'data-eyebrow',
			'summaryLabel' => 'data-summary-label',
		) as $key => $data ) {
			$value = isset( $attributes[ $key ] ) ? trim( (string) $attributes[ $key ] ) : '';
			if ( '' !== $value ) {
				$out[ $data ] = $value;
			}
		}
		// The answer stays on the order but is left off the shopper's bag line (includes/cart-line-summary/functions.php).
		if ( isset( $attributes['showInBagLine'] ) && false === $attributes['showInBagLine'] ) {
			$out['data-bag-line'] = '0';
		}
		// A starting price ('from') reads as a plain amount on the stage line too.
		if ( isset( $attributes['pricePrefix'] ) && 'from' === $attributes['pricePrefix'] ) {
			$out['data-price-prefix'] = 'from';
		}
		// The chosen option's next step opens underneath (src/blocks/choice-flow/flow-inline.js).
		if ( ! empty( $attributes['showNextStepInline'] ) ) {
			$out['data-inline-next'] = '1';
		}
		// FR-43-27: a plain question that takes more than one answer (src/blocks/choice-flow/flow-multi.js).
		$limits = sgs_choice_flow_question_answer_limits( $attributes );
		if ( $limits['max'] > 1 ) {
			$out['data-answers-min'] = (string) $limits['min'];
			$out['data-answers-max'] = (string) $limits['max'];
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_choice_flow_question_answer_limits' ) ) {
	/**
	 * FR-43-27: the least and most answers a question takes. 1 and 1 (one answer, as always) unless the
	 * question is plain: a priced add-on step (`priceGroup`) or a product-option step (`productAttribute`)
	 * resolves one answer. The most is capped at 12 and the least sits between 1 and the most.
	 *
	 * @param array $attributes The question block's attributes.
	 * @return array{min:int,max:int} The limits.
	 */
	function sgs_choice_flow_question_answer_limits( array $attributes ): array {
		$priced = '' !== trim( (string) ( $attributes['priceGroup'] ?? '' ) ) || '' !== trim( (string) ( $attributes['productAttribute'] ?? '' ) );
		$max    = (int) ( $attributes['answersMax'] ?? 1 );
		if ( $priced || $max < 2 ) {
			return array(
				'min' => 1,
				'max' => 1,
			);
		}
		$max = min( $max, 12 );
		return array(
			'min' => max( 1, min( (int) ( $attributes['answersMin'] ?? 1 ), $max ) ),
			'max' => $max,
		);
	}
}

if ( ! function_exists( 'sgs_choice_flow_question_limit_message_html' ) ) {
	/**
	 * FR-43-27: the polite live region that names the limit when a pick past the most is refused.
	 * Empty on a default question.
	 *
	 * @param array $limits From sgs_choice_flow_question_answer_limits().
	 * @return string Escaped markup, or ''.
	 */
	function sgs_choice_flow_question_limit_message_html( array $limits ): string {
		if ( $limits['max'] < 2 ) {
			return '';
		}
		$message = sprintf(
			/* translators: %d: the most answers this question takes */
			_n( 'You can pick up to %d answer. Deselect one to choose another.', 'You can pick up to %d answers. Deselect one to choose another.', $limits['max'], 'sgs-blocks' ),
			$limits['max']
		);
		return '<p class="sgs-choice-flow-question__limit-message" role="status" aria-live="polite" data-message="' . esc_attr( $message ) . '"></p>';
	}
}

if ( ! function_exists( 'sgs_choice_flow_option_data_attrs' ) ) {
	/**
	 * One option button's extra data attributes: `data-summary-text` (the
	 * stage line's wording for this answer, e.g. "Sending it later") and
	 * `data-stage-effect` (a named photo treatment the stage applies while
	 * this option is chosen — see style.css's `--effect-*` rules).
	 *
	 * @param array $option A stored option row.
	 * @return string Escaped attribute markup with a leading space, or ''.
	 */
	function sgs_choice_flow_option_data_attrs( array $option ): string {
		$out     = '';
		$summary = isset( $option['summaryText'] ) ? trim( (string) $option['summaryText'] ) : '';
		if ( '' !== $summary ) {
			$out .= ' data-summary-text="' . esc_attr( $summary ) . '"';
		}
		$effect = isset( $option['stageEffect'] ) ? (string) $option['stageEffect'] : '';
		if ( in_array( $effect, array( 'dim', 'deepen', 'soften', 'brighten' ), true ) ) {
			$out .= ' data-stage-effect="' . esc_attr( $effect ) . '"';
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_choice_flow_showcase_css' ) ) {
	/**
	 * The flow's scoped fill values and logo size, consumed by style.css: the
	 * stage and chosen card's `--sgs-choice-flow-stage`, the help note's
	 * `--sgs-choice-flow-note`, `-note-hover` and `-note-icon`, and
	 * `--sgs-choice-flow-logo-height`. Each fill is a custom property plus a
	 * `-gradient` sibling (`sgs_custom_property_gradient_decls()`), read by the
	 * stylesheet's `background-color` and `background-image:var(...,none)` pair.
	 * The text and border colours are written by
	 * `choice-flow-colour.php::sgs_choice_flow_colour_rules_css()`.
	 *
	 * @param array  $attributes Root block attributes.
	 * @param string $root_sel   The instance's scoped root selector.
	 * @return string One scoped rule, or '' when nothing is set.
	 */
	function sgs_choice_flow_showcase_css( array $attributes, string $root_sel ): string {
		$decls = array_merge(
			sgs_custom_property_gradient_decls(
				'sgs-choice-flow-stage',
				(string) ( $attributes['stageColour'] ?? '' ),
				(string) ( $attributes['stageColourGradient'] ?? '' )
			),
			sgs_custom_property_gradient_decls(
				'sgs-choice-flow-note-icon',
				(string) ( $attributes['stageNoteIconColour'] ?? '' ),
				(string) ( $attributes['stageNoteIconColourGradient'] ?? '' )
			),
			sgs_custom_property_gradient_decls(
				'sgs-choice-flow-note',
				(string) ( $attributes['stageNoteColour'] ?? '' ),
				(string) ( $attributes['stageNoteColourGradient'] ?? '' ),
				(string) ( $attributes['stageNoteHoverColour'] ?? '' ),
				(string) ( $attributes['stageNoteHoverColourGradient'] ?? '' )
			)
		);
		// A flat hover colour covers a resting gradient, which the stylesheet's hover rule keeps otherwise.
		if ( ! empty( $attributes['stageNoteColourGradient'] ) && ! empty( $attributes['stageNoteHoverColour'] ) && empty( $attributes['stageNoteHoverColourGradient'] ) ) {
			$decls[] = '--sgs-choice-flow-note-hover-gradient:none';
		}
		$logo_height = isset( $attributes['headerLogoHeight'] ) ? (int) $attributes['headerLogoHeight'] : 32;
		if ( 32 !== $logo_height && $logo_height >= 12 && $logo_height <= 80 ) {
			$decls[] = "--sgs-choice-flow-logo-height:{$logo_height}px";
		}
		$css = $decls ? $root_sel . '{' . implode( ';', $decls ) . ';}' : '';
		return $css . sgs_choice_flow_media_size_css( $attributes, $root_sel ) . sgs_choice_flow_wide_columns_css( $attributes, $root_sel );
	}
}

if ( ! function_exists( 'sgs_choice_flow_fit_class' ) ) {
	/**
	 * The modifier class that lets a showcase flow share its screen height between the stage photo and the option
	 * pictures (`fitToScreen`, default on; style.css "Height fit"). Compact flows never carry it.
	 *
	 * @param array $attributes Root block attributes.
	 * @return string The class name, or ''.
	 */
	function sgs_choice_flow_fit_class( array $attributes ): string {
		$is_showcase = 'showcase' === ( $attributes['flowLayout'] ?? 'compact' );
		return $is_showcase && false !== ( $attributes['fitToScreen'] ?? true ) ? 'sgs-choice-flow--fit-screen' : '';
	}
}

if ( ! function_exists( 'sgs_choice_flow_wide_columns_css' ) ) {
	/**
	 * `optionColumnsWide` (2 to 4): the pictured option grid's column count once the flow container is 2200px wide.
	 * Two is what the grid already runs, so only 3 and 4 print a rule.
	 *
	 * @param array  $attributes Root block attributes.
	 * @param string $root_sel   The instance's scoped root selector.
	 * @return string Scoped rule, or ''.
	 */
	function sgs_choice_flow_wide_columns_css( array $attributes, string $root_sel ): string {
		$columns = isset( $attributes['optionColumnsWide'] ) ? (int) $attributes['optionColumnsWide'] : 2;
		if ( $columns < 3 || $columns > 4 ) {
			return '';
		}
		return '@container sgs-choice-flow-showcase (min-width: 2200px){' . $root_sel
			. ' .sgs-choice-flow-question__options--grid:has(.sgs-choice-flow-question__option-media){grid-template-columns:repeat(' . $columns . ',minmax(0,1fr));}}';
	}
}

if ( ! function_exists( 'sgs_choice_flow_media_size_css' ) ) {
	/**
	 * `optionMediaSize` ({desktop, tablet, mobile}, % of the picture band's
	 * width) as `--sgs-choice-flow-media-size` per tier, on the viewport tiers
	 * the flow's padding uses, with `--sgs-choice-flow-media-height:auto` so
	 * the picture keeps its own proportions. A tier left empty inherits the
	 * wider one; nothing set keeps the picture filling and cropping to its
	 * band (no rule emitted).
	 *
	 * @param array  $attributes Root block attributes.
	 * @param string $root_sel   The instance's scoped root selector.
	 * @return string Scoped rules, or ''.
	 */
	function sgs_choice_flow_media_size_css( array $attributes, string $root_sel ): string {
		$sizes = isset( $attributes['optionMediaSize'] ) && is_array( $attributes['optionMediaSize'] ) ? $attributes['optionMediaSize'] : array();
		$media = array(
			'desktop' => '',
			'tablet'  => SGS_Breakpoints::media( 'tablet' ) . '{',
			'mobile'  => SGS_Breakpoints::media( 'mobile' ) . '{',
		);
		$css = '';
		foreach ( $media as $tier => $open ) {
			$value = isset( $sizes[ $tier ] ) && is_numeric( $sizes[ $tier ] ) ? (float) $sizes[ $tier ] : 0.0;
			if ( $value < 10 || $value > 300 ) {
				continue;
			}
			$rule = "{$root_sel}{--sgs-choice-flow-media-size:" . round( $value, 2 ) . '%;--sgs-choice-flow-media-height:auto;}';
			$css .= '' === $open ? $rule : $open . $rule . '}';
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_choice_flow_question_media_size_css' ) ) {
	/**
	 * A question's own `optionMediaSize`, scoped to its wrapper so its custom
	 * properties override the flow's for this question's options only.
	 *
	 * @param array  $attributes Question block attributes.
	 * @param string $uid        The question's scoped class (`sgs-cfq-...`).
	 * @return string A `<style>` element, or '' when no size is set.
	 */
	function sgs_choice_flow_question_media_size_css( array $attributes, string $uid ): string {
		$css = sgs_choice_flow_media_size_css( $attributes, '.' . sanitize_html_class( $uid ) . '.sgs-choice-flow-question' );
		return '' === $css ? '' : '<style>' . wp_strip_all_tags( $css ) . '</style>';
	}
}

if ( ! function_exists( 'sgs_choice_flow_product_details' ) ) {
	/**
	 * What the stage names beside the product: its brand (WooCommerce's own
	 * `product_brand` taxonomy) and, per variation-forming attribute, the
	 * attribute's label and each term's display name — so the stage can read
	 * the page buybox's chosen slugs ("ivory", "56-17-140") as "Ivory" and
	 * "Frame size 56".
	 *
	 * @param int $product_id The flow's resolved product (0 = none).
	 * @return array{brand:string,axes:array<string,array{label:string,terms:array<string,string>,banded:bool}>}
	 */
	function sgs_choice_flow_product_details( int $product_id ): array {
		$details = array(
			'brand' => '',
			'axes'  => array(),
		);
		if ( $product_id <= 0 || ! function_exists( 'wc_get_product' ) ) {
			return $details;
		}
		$product = wc_get_product( $product_id );
		if ( ! $product ) {
			return $details;
		}
		if ( taxonomy_exists( 'product_brand' ) ) {
			$brands = wp_get_post_terms( $product_id, 'product_brand', array( 'fields' => 'names' ) );
			if ( is_array( $brands ) && ! empty( $brands ) ) {
				$details['brand'] = html_entity_decode( (string) $brands[0], ENT_QUOTES, 'UTF-8' );
			}
		}
		foreach ( $product->get_attributes() as $taxonomy => $attribute ) {
			if ( ! $attribute instanceof \WC_Product_Attribute || ! $attribute->get_variation() || ! $attribute->is_taxonomy() ) {
				continue;
			}
			$terms = array();
			foreach ( $attribute->get_terms() as $term ) {
				$terms[ $term->slug ] = html_entity_decode( $term->name, ENT_QUOTES, 'UTF-8' );
			}
			// The configured size-band axis reads as the bag does ("M", not "57"):
			// the same band map, so the stage and the bag never disagree.
			$band   = function_exists( 'SGS\Blocks\sgs_cart_line_summary_size_band' ) ? \SGS\Blocks\sgs_cart_line_summary_size_band() : array( 'axis' => '', 'scale' => '' );
			$banded = false;
			if ( '' !== $band['axis'] && $band['axis'] === $taxonomy && '' !== $band['scale'] && function_exists( 'SGS\Blocks\sgs_cart_line_summary_band_map' ) ) {
				foreach ( \SGS\Blocks\sgs_cart_line_summary_band_map( $product_id, $taxonomy, $band['scale'] ) as $slug => $letter ) {
					if ( '' !== $letter && isset( $terms[ $slug ] ) ) {
						$terms[ $slug ] = $letter;
						$banded         = true;
					}
				}
			}
			$details['axes'][ $taxonomy ] = array(
				'label'  => wc_attribute_label( $taxonomy ),
				'terms'  => $terms,
				'banded' => $banded,
			);
		}
		return $details;
	}
}

if ( ! function_exists( 'sgs_choice_flow_stage_note_html' ) ) {
	/**
	 * The stage's optional help note (`stageNote`, `stageNoteLink`: `{url,text,source}`). With a
	 * link the whole note is the link: an optional round icon badge
	 * (`stageNoteIcon`), then the note as a title line and the link text as
	 * the line under it. Rendered twice in showcase — in the stage aside
	 * (wide containers) and at the end of the step pane (narrow ones, where
	 * the aside is a slim row); style.css shows one or the other.
	 *
	 * @param array  $attributes Root block attributes.
	 * @param string $placement  'stage' or 'pane' (a modifier class).
	 * @return string Escaped HTML, or '' when `stageNote` is empty.
	 */
	function sgs_choice_flow_stage_note_html( array $attributes, string $placement = 'stage' ): string {
		$note = isset( $attributes['stageNote'] ) ? trim( (string) $attributes['stageNote'] ) : '';
		if ( '' === $note ) {
			return '';
		}
		$link      = isset( $attributes['stageNoteLink'] ) && is_array( $attributes['stageNoteLink'] ) ? $attributes['stageNoteLink'] : array();
		$url       = isset( $link['url'] ) ? (string) $link['url'] : '';
		$link_text = isset( $link['text'] ) ? (string) $link['text'] : '';
		// A Site Info source (phone, email, WhatsApp) reads the live value, falling back to the typed URL.
		$source = isset( $link['source'] ) ? (string) $link['source'] : 'url';
		if ( 'url' !== $source ) {
			require_once __DIR__ . '/helpers-link-source.php';
			$url = sgs_resolve_link_source( $source, $url )['url'];
		}
		$icon      = isset( $attributes['stageNoteIcon'] ) ? (string) $attributes['stageNoteIcon'] : 'none';
		$class     = 'sgs-choice-flow__summary-note sgs-choice-flow__summary-note--' . ( 'pane' === $placement ? 'pane' : 'stage' );

		$icon_svg = '';
		if ( 'whatsapp' === $icon && function_exists( 'sgs_whatsapp_glyph_svg' ) ) {
			$icon_svg = sgs_whatsapp_glyph_svg( 'sgs-choice-flow__summary-note-glyph', 18 );
		} elseif ( in_array( $icon, array( 'phone', 'email', 'chat' ), true ) && function_exists( 'sgs_get_lucide_icon' ) ) {
			$icon_svg = (string) sgs_get_lucide_icon(
				array(
					'phone' => 'phone',
					'email' => 'mail',
					'chat'  => 'message-circle',
				)[ $icon ]
			);
		}
		$badge = '' !== $icon_svg ? '<span class="sgs-choice-flow__summary-note-icon" aria-hidden="true">' . $icon_svg . '</span>' : '';

		if ( '' === $url ) {
			$class .= '' !== $badge ? ' sgs-choice-flow__summary-note--has-icon' : '';
			return '<p class="' . esc_attr( $class ) . '">' . $badge . '<span class="sgs-choice-flow__summary-note-text">' . sgs_rich_text_kses( $note, false ) . '</span></p>';
		}

		$class      .= ' sgs-choice-flow__summary-note--link' . ( '' !== $badge ? ' sgs-choice-flow__summary-note--has-icon' : '' );
		$is_external = 0 === strpos( $url, 'http' ) && false === strpos( $url, (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		$out         = '<a class="' . esc_attr( $class ) . '" href="' . esc_url( $url ) . '"' . ( $is_external ? ' target="_blank" rel="noopener"' : '' ) . '>';
		$out        .= $badge; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed SVG constants.
		$out        .= '<span class="sgs-choice-flow__summary-note-text">' . sgs_rich_text_kses( $note, false );
		if ( '' !== $link_text ) {
			$out .= '<span class="sgs-choice-flow__summary-note-sub">' . esc_html( $link_text ) . '</span>';
		}
		$out .= '</span></a>';
		return $out;
	}
}
