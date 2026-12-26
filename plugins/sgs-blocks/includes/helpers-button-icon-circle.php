<?php
/**
 * The circle behind a button's icon.
 *
 * `iconBackground` (resting fill), `iconBackgroundHover` (hover and focus fill) and
 * `iconShapeSize` (the circle's diameter in px, per device) paint a round chip around the icon
 * glyph, which keeps its own size (`iconSize`). All three empty prints nothing. A diameter with no fill
 * draws the round box only, for a circle the button's own border or custom CSS outlines. The circle is 1.8
 * times the icon size until a diameter is set. `iconShapeBorderWidth`, `iconShapeBorderColour` and
 * `iconShapeBorderColourHover` outline the circle itself. A hover slide on the icon moves the glyph inside the circle
 * unless `iconSlideMoves` is `circle`, when the whole circle moves. JS twin for the editor preview (resting look only):
 * src/blocks/button/icon-circle-preview.js.
 *
 * Another block that draws the same circle behind an icon of its own (sgs/form's Submit button) passes `$scope`: its own
 * root and icon selectors, setting names, size variable and default diameter. With no `$scope` the output is the button's.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-border-style.php';
require_once __DIR__ . '/helpers-hover-state.php';
require_once __DIR__ . '/helpers-responsive.php';

const SGS_BUTTON_ICON_CIRCLE_SIZE_VAR     = '--sgs-btn-icon-shape-size';
const SGS_BUTTON_ICON_CIRCLE_DEFAULT_SIZE = 'calc(var(--sgs-btn-icon-size,1em)*1.8)';

if ( ! function_exists( 'sgs_button_icon_circle_css' ) ) {
	/**
	 * The scoped CSS rules for the circle behind a button's icon.
	 *
	 * @param string $uid        The button's content-hash class (no leading dot).
	 * @param array  $attributes Block attributes (verbatim).
	 * @param array  $scope      Another block's values for the same circle; any key left out keeps the button's. `root` (the
	 *                           scoped selector the rules hang off), `icon` (the icon element's selector below it, with its
	 *                           leading space), `fill`, `fill_hover` (the fill colours; an empty `fill_hover` has no hover rule)
	 *                           and `shape` (the per-device diameter), `size_var` and `default_size` (the diameter's custom
	 *                           property and its fallback), `glyph_motion` (false: the icon takes no hover slide, so the two
	 *                           slide rules are left out).
	 * @return string[] CSS rules to append to the block's scoped stylesheet; empty when no
	 *                  fill, diameter or circle border is set.
	 */
	function sgs_button_icon_circle_css( string $uid, array $attributes, array $scope = array() ): array {
		$scope      = array_merge(
			array(
				'root'         => ".{$uid}.sgs-button",
				'icon'         => ' .sgs-button__icon',
				'size_var'     => SGS_BUTTON_ICON_CIRCLE_SIZE_VAR,
				'default_size' => SGS_BUTTON_ICON_CIRCLE_DEFAULT_SIZE,
				'glyph_motion' => true,
			),
			$scope
		);
		$fill       = array_key_exists( 'fill', $scope ) ? (string) $scope['fill'] : ( isset( $attributes['iconBackground'] ) ? (string) $attributes['iconBackground'] : '' );
		$fill_hover = array_key_exists( 'fill_hover', $scope ) ? (string) $scope['fill_hover'] : ( isset( $attributes['iconBackgroundHover'] ) ? (string) $attributes['iconBackgroundHover'] : '' );
		$shape      = array_key_exists( 'shape', $scope ) ? $scope['shape'] : ( $attributes['iconShapeSize'] ?? array() );
		$shape      = is_array( $shape ) ? $shape : array();
		$has_size   = array() !== array_filter(
			$shape,
			static function ( $v ) {
				return is_numeric( $v ) && (int) $v > 0;
			}
		);
		$border     = sgs_border_element_decls(
			$attributes,
			'iconShape',
			$scope['root'] . $scope['icon'],
			array(
				'radius' => false,
				'colour' => array(
					'base'  => 'iconShapeBorderColour',
					'hover' => 'iconShapeBorderColourHover',
				),
			)
		);
		if ( '' === $fill && '' === $fill_hover && ! $has_size && ! array_filter( $border ) ) {
			return array();
		}

		$root = $scope['root'];
		$icon = $scope['icon'];
		$size = 'var(' . $scope['size_var'] . ',' . $scope['default_size'] . ')';
		$rule = array(
			'display:inline-flex',
			'align-items:center',
			'justify-content:center',
			'flex:none',
			'box-sizing:border-box',
			'border-radius:50%',
			'width:' . $size,
			'height:' . $size,
		);
		if ( '' !== $fill ) {
			$rule[] = 'background-color:' . sgs_colour_value( $fill );
		}

		$css   = array();
		$css[] = sgs_emit_responsive_css(
			$root,
			array(
				array(
					'value'        => $shape,
					'css'          => $scope['size_var'],
					'unit_default' => 'px',
					'cast'         => 'int',
				),
			)
		);
		$css[] = $root . $icon . '{' . implode( ';', array_merge( $rule, $border['base'] ) ) . ';}';
		$css[] = sgs_emit_tier_decls( $root . $icon, array_intersect_key( $border, array_flip( array( 'tablet', 'mobile' ) ) ) ) . implode( '', $border['rules'] );
		// A hover slide on the icon (motion's `--sgs-mh-tx` / `--sgs-mh-ty`) moves the glyph inside the circle and
		// leaves the circle where it is: the circle's translate is the shared motion formula (assets/css/motion.css,
		// `[data-sgs-mc~="translate"]`) without the hover channel, and the glyph reads the hover channel through an
		// inheriting copy (the registered channel itself does not inherit).
		if ( $scope['glyph_motion'] && 'circle' !== ( $attributes['iconSlideMoves'] ?? '' ) ) {
			$css[] = $root . $icon . '[data-sgs-mc~="translate"]{'
				. 'translate:calc(var(--sgs-me-tx) + var(--sgs-mag-x) + var(--sgs-plx-x) + var(--sgs-float-x) + var(--sgs-kb-x)) calc(var(--sgs-me-ty) + var(--sgs-mag-y) + var(--sgs-plx-y) + var(--sgs-float-y) + var(--sgs-kb-y));'
				. '--sgs-icon-glyph-x:var(--sgs-mh-tx);--sgs-icon-glyph-y:var(--sgs-mh-ty);}';
			$css[] = $root . $icon . '[data-sgs-mc~="translate"] > svg{translate:var(--sgs-icon-glyph-x, 0px) var(--sgs-icon-glyph-y, 0px);}';
			// The button's typed character (iconCharacter) is the glyph where it draws no svg.
			if ( '' !== trim( (string) ( $attributes['iconCharacter'] ?? '' ) ) ) {
				$css[] = $root . $icon . '[data-sgs-mc~="translate"] > .sgs-button__icon-glyph{translate:var(--sgs-icon-glyph-x, 0px) var(--sgs-icon-glyph-y, 0px);}';
			}
		}
		if ( '' !== $fill_hover ) {
			$css[] = sgs_hover_state_rules( $root, 'background-color:' . sgs_colour_value( $fill_hover ), ':focus-visible', $icon );
		}
		if ( $border['hover'] ) {
			$css[] = sgs_hover_state_rules( $root, implode( ';', $border['hover'] ), ':focus-visible', $icon );
		}
		return array_values( array_filter( $css ) );
	}
}
