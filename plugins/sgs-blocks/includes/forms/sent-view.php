<?php
/**
 * The sent view of a form: what takes the form's place after a successful send (`successDisplay: replace`), the
 * typed-value tokens of its words, and its scoped looks.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_form_sent_tokens' ) ) {
	/**
	 * Turns `{field:name}`, `{field:name:lower}` and `{field:name|fallback}` in the text of kses'd HTML into empty
	 * holders that view.js fills with what the visitor entered, and `{reference:PREFIX}` into one it fills with the
	 * prefix and the sent message's own id. Text inside a tag is left as it is.
	 *
	 * @param string $html Sanitised HTML.
	 * @return string The HTML with a holder per token.
	 */
	function sgs_form_sent_tokens( string $html ): string {
		$parts = preg_split( '/(<[^>]*>)/', $html, -1, PREG_SPLIT_DELIM_CAPTURE );
		foreach ( $parts as $index => $part ) {
			if ( '' === $part || '<' === $part[0] ) {
				continue;
			}
			$parts[ $index ] = preg_replace_callback(
				'/\{field:([a-z0-9_-]+)(:lower)?(?:\|([^{}<>]*))?\}/',
				static function ( array $found ): string {
					$fallback = $found[3] ?? '';
					return '<span class="sgs-form__sent-value" data-sgs-field="' . $found[1] . '"'
						. ( empty( $found[2] ) ? '' : ' data-sgs-case="lower"' )
						. ' data-sgs-fallback="' . esc_attr( html_entity_decode( $fallback, ENT_QUOTES, 'UTF-8' ) ) . '">' . $fallback . '</span>';
				},
				$part
			);
			$parts[ $index ] = preg_replace_callback(
				'/\{reference:([A-Za-z0-9#_.\/ -]*)\}/',
				static fn( array $found ): string => '<span class="sgs-form__sent-reference" data-sgs-prefix="' . esc_attr( $found[1] ) . '"></span>',
				$parts[ $index ]
			);
		}
		return implode( '', $parts );
	}
}

if ( ! function_exists( 'sgs_form_sent_view' ) ) {
	/**
	 * The sent view's markup: icon, heading, message, the blocks shown once sent and the reset button, each only when
	 * it has a value (the message always).
	 *
	 * @param array  $attributes Form block attributes.
	 * @param string $message    Sanitised message HTML, tokens already turned into holders.
	 * @param string $blocks     The rendered sgs/form-sent blocks; '' for none.
	 * @return string HTML.
	 */
	function sgs_form_sent_view( array $attributes, string $message, string $blocks = '' ): string {
		$icon = (string) ( $attributes['successIconSvg'] ?? '' );
		if ( '' !== $icon ) {
			$icon = wp_kses( $icon, sgs_svg_kses_allowed_tags() );
		} elseif ( ! empty( $attributes['successIcon'] ) ) {
			$icon = sgs_get_lucide_icon( (string) $attributes['successIcon'] );
		}
		$heading = trim( (string) ( $attributes['successHeading'] ?? '' ) );
		$reset   = trim( (string) ( $attributes['successResetLabel'] ?? '' ) );

		$html = '<div class="sgs-form__sent" tabindex="-1" data-wp-bind--hidden="!context.submitted">';
		if ( '' !== $icon ) {
			$html .= '<span class="sgs-form__sent-icon" aria-hidden="true">' . $icon . '</span>';
		}
		if ( '' !== $heading ) {
			$html .= '<h3 class="sgs-form__sent-heading">' . sgs_form_sent_tokens( sgs_rich_text_kses( $heading, false ) ) . '</h3>';
		}
		$html .= '<div class="sgs-form__message sgs-form__message--success" role="alert" aria-live="polite">' . $message . '</div>' . $blocks;
		if ( '' !== $reset ) {
			// It wears the Previous button's look: the form's own secondary button.
			$html .= '<button type="button" class="sgs-form__button sgs-form__button--prev sgs-form__button--reset" data-wp-on--click="actions.resetForm">'
				. sgs_rich_text_kses( $reset, false ) . '</button>';
		}
		return $html . '</div>';
	}
}

if ( ! function_exists( 'sgs_form_sent_frame_css' ) ) {
	/**
	 * The border, corners and shadow of one box of the sent view: the panel or the icon's circle. Unset prints
	 * nothing.
	 *
	 * @param array  $border   The box's sgs_border_element_decls() result.
	 * @param array  $shadow   The box's shadow declarations.
	 * @param string $selector The box.
	 * @return string CSS.
	 */
	function sgs_form_sent_frame_css( array $border, array $shadow, string $selector ): string {
		$base = array_merge( $border['base'], $shadow );
		$css  = $base ? $selector . '{box-sizing:border-box;' . implode( ';', $base ) . ';}' : '';
		$css   .= sgs_emit_tier_decls(
			$selector,
			array(
				'tablet' => $border['tablet'],
				'mobile' => $border['mobile'],
			)
		);
		if ( $border['hover'] ) {
			$css .= sgs_hover_guarded_rule( $selector . ':hover', implode( ';', $border['hover'] ) . ';' );
		}
		return $css . implode( '', $border['rules'] );
	}
}

if ( ! function_exists( 'sgs_form_sent_css' ) ) {
	/**
	 * The scoped rules of the sent view's colours, icon size, padding and type. Each is opt-in: unset prints nothing.
	 *
	 * @param array  $attributes Form block attributes.
	 * @param string $scope      The form's scope selector, `.uid`.
	 * @param array  $keys       The block's object attribute keys, for the typography helper.
	 * @return string CSS.
	 */
	function sgs_form_sent_css( array $attributes, string $scope, array $keys ): string {
		$css = '';
		foreach ( array(
			'successHeadingColour'  => array( ' .sgs-form__sent-heading', 'color' ),
			'successTextColour'     => array( ' .sgs-form__message--success', 'color' ),
			'successIconColour'     => array( ' .sgs-form__sent-icon', 'color' ),
			'successIconBackground' => array( ' .sgs-form__sent-icon', 'background-color' ),
		) as $attribute => $rule ) {
			$colour = sgs_colour_value( (string) ( $attributes[ $attribute ] ?? '' ) );
			if ( '' !== $colour ) {
				$css .= $scope . $rule[0] . '{' . $rule[1] . ':' . $colour . ';}';
			}
		}
		$sizes = sgs_responsive_normalise_object( $attributes['successIconSize'] ?? null );
		$tiers = array();
		foreach ( $sizes as $tier => $value ) {
			$size = is_numeric( $value ) ? (float) $value . 'px' : sgs_css_single_length_value( $value );
			if ( '' !== $size ) {
				$tiers[ $tier ] = array( 'width:' . $size, 'height:' . $size );
			}
		}
		$css .= sgs_emit_tier_decls( $scope . ' .sgs-form__sent-icon', $tiers );
		$icon_box = $scope . ' .sgs-form__sent-icon';
		$css     .= sgs_form_sent_frame_css(
			sgs_border_element_decls( $attributes, 'successIcon', $icon_box, array(
					'colour' => array(
						'base'  => 'successIconBorderColour',
						'hover' => 'successIconBorderColourHover',
					),
				) ),
			sgs_shadow_decls(
				$attributes,
				array(
					'base'   => 'successIconShadow',
					'colour' => 'successIconShadowColour',
				)
			)['normal'],
			$icon_box
		);
		// The panel's fill, frame and padding go to the sent view; with the form kept in place, to the message box.
		$panel_box = $scope . ( 'replace' === ( $attributes['successDisplay'] ?? '' ) ? ' .sgs-form__sent' : ' .sgs-form__message--success' );
		$css      .= sgs_form_sent_frame_css(
			sgs_border_element_decls( $attributes, 'success', $panel_box, array(
					'colour' => array(
						'base'  => 'successBorderColour',
						'hover' => 'successBorderColourHover',
					),
				) ),
			sgs_shadow_decls(
				$attributes,
				array(
					'base'   => 'successShadow',
					'colour' => 'successShadowColour',
				)
			)['normal'],
			$panel_box
		);
		$turn      = (float) ( $attributes['successIconRotate'] ?? 0 );
		if ( 0.0 !== $turn ) {
			$css .= $scope . ' .sgs-form__sent-icon{rotate:' . max( -360.0, min( 360.0, $turn ) ) . 'deg;}';
		}
		$ground = sgs_colour_value( (string) ( $attributes['successBackground'] ?? '' ) );
		if ( '' !== $ground ) {
			$css .= $panel_box . '{background-color:' . $ground . ';}';
		}
		$cap = sgs_css_single_length_value( (string) ( $attributes['successMaxWidth'] ?? '' ) );
		if ( '' !== $cap ) {
			$css .= $scope . ' .sgs-form__sent{max-width:' . $cap . ';margin-inline:auto;}';
		}
		// The message is capped at 460px by the stylesheet; `none` lifts the cap.
		$text_cap = (string) ( $attributes['successTextMaxWidth'] ?? '' );
		$text_cap = 'none' === $text_cap ? 'none' : sgs_css_single_length_value( $text_cap );
		if ( '' !== $text_cap ) {
			$css .= $scope . ' .sgs-form__message--success{max-width:' . $text_cap . ';}';
		}
		$height = absint( $attributes['successResetMinHeight'] ?? 0 );
		if ( 0 !== $height ) {
			$css .= $scope . ' .sgs-form__button--reset{min-height:' . $height . 'px;}';
		}
		foreach ( array(
			'successHeadingMarginTop' => ' .sgs-form__sent-heading',
			'successTextMarginTop'    => ' .sgs-form__message--success',
			'successResetMarginTop'   => ' .sgs-form__button--reset',
		) as $attribute => $part ) {
			$css .= sgs_emit_responsive_css(
				$scope . $part,
				array(
					array(
						'value'        => $attributes[ $attribute ] ?? null,
						'css'          => 'margin-top',
						'unit_default' => 'px',
					),
				)
			);
		}
		$css .= sgs_emit_responsive_css(
			$panel_box,
			array(
				array(
					'value'        => $attributes['successPadding'] ?? null,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
		$css .= sgs_typography_css_rule( $attributes, 'successHeading', $scope . ' .sgs-form__sent-heading', '', false, false, $keys );
		$css .= sgs_typography_css_rule( $attributes, 'successText', $scope . ' .sgs-form__message--success', '', false, false, $keys );
		// The icon, the message's box and the button follow the heading's alignment.
		$panel = array();
		$boxes = array();
		foreach ( sgs_responsive_normalise_object( $attributes['successHeadingTextAlign'] ?? null ) as $tier => $value ) {
			if ( in_array( $value, array( 'left', 'center', 'right' ), true ) ) {
				$panel[ $tier ] = array( 'text-align:' . $value );
				$boxes[ $tier ] = array( 'margin-left:' . ( 'left' === $value ? '0' : 'auto' ), 'margin-right:' . ( 'right' === $value ? '0' : 'auto' ) );
			}
		}
		$css .= sgs_emit_tier_decls( $scope . ' .sgs-form__sent', $panel );
		$css .= sgs_emit_tier_decls( $scope . ' .sgs-form__sent-icon,' . $scope . ' .sgs-form__message--success', $boxes );
		$css .= sgs_emit_tier_decls( $scope . ' .sgs-form__button--reset', $boxes );
		return $css;
	}
}
