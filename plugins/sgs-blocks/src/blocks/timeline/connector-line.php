<?php
/**
 * Timeline partial: the connector line per device and its draw-in.
 *
 * Required by render.php, runs in its scope. Reads `$attributes`, `$orientation`, `$root_sel`; appends to `$scoped_css`
 * and to `$wrapper_args` (the class list and the data attributes). Nothing here prints unless one of these settings is set.
 *
 * `connectorHidden` is the object sgs/process-steps stores under the same name: `{desktop, tablet, mobile}`, each true
 * (hidden) or false (shown), a blank device following the one above it. It hides the line (the root's `::before`), the
 * dots on it and the scroll fill, and keeps the layout where it was (`visibility`, not `display`).
 *
 * `connectorDrawIn` draws the line in once when the timeline scrolls into view. The motion is the framework's Sweep band
 * (includes/sweep-css.php): the same two-stop band and the same two `background-position` endpoints a hover sweep uses, here
 * as a mask on the line so a gradient or a dashed line draws in as it paints. The trigger is the shared scroll reveal
 * (assets/js/motion-reveal.js sets `data-sgs-in` on an element marked `data-sgs-me="scroll"`); style.scss holds the line
 * paused at its first frame only under `.sgs-motion-ready` and only while the root is marked `scroll` and has no `data-sgs-in`
 * (`.sgs-motion-ready` is removed for reduced motion and never added without JavaScript). A root entrance of another trigger
 * replaces the `scroll` mark below (the renderer joins only `data-sgs-mc` and `data-sgs-fx`), and then the draw plays at once.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/sweep-css.php';

// Hidden per device.
$cl_hidden = $attributes['connectorHidden'] ?? null;
if ( is_array( $cl_hidden ) && array() !== $cl_hidden ) {
	$scoped_css[] = sgs_emit_responsive_css(
		$root_sel . '::before,' . $root_sel . ' .sgs-timeline__node,' . $root_sel . ' .sgs-timeline__progress',
		array(
			array(
				'value'     => $cl_hidden,
				'css'       => 'visibility',
				'transform' => static fn( $raw ): string => is_bool( $raw ) || is_numeric( $raw ) ? ( $raw ? 'hidden' : 'visible' ) : '',
			),
		)
	);
}

// Draw in once on entry.
if ( ! empty( $attributes['connectorDrawIn'] ) ) {
	$cl_angle_set = isset( $attributes['connectorDrawAngle'] ) && is_numeric( $attributes['connectorDrawAngle'] );
	// A horizontal row's line runs left to right; a vertical timeline's runs top to bottom.
	$cl_angle = $cl_angle_set ? (float) $attributes['connectorDrawAngle'] : ( 'vertical' === $orientation ? 180.0 : 90.0 );
	// The band: opaque where the line has been drawn, clear where it has not. `rest` is the position before the entry,
	// `hover_position` the one the sweep ends on.
	$cl_band  = sgs_directional_sweep_css( $cl_angle, 'transparent', '#000' );
	$cl_decls = array(
		'--sgs-tl-draw-grad:' . $cl_band['gradient'],
		'--sgs-tl-draw-rest:' . $cl_band['rest_position'],
		'--sgs-tl-draw-end:' . $cl_band['hover_position'],
	);
	foreach ( array(
		'connectorDrawMs'      => '--sgs-tl-draw-dur',
		'connectorDrawDelayMs' => '--sgs-tl-draw-delay',
	) as $cl_attr => $cl_var ) {
		if ( isset( $attributes[ $cl_attr ] ) && is_numeric( $attributes[ $cl_attr ] ) && (float) $attributes[ $cl_attr ] > 0 ) {
			$cl_decls[] = $cl_var . ':' . (float) $attributes[ $cl_attr ] . 'ms';
		}
	}
	$scoped_css[]           = $root_sel . '{' . implode( ';', $cl_decls ) . ';}';
	$wrapper_args['class'] .= ' sgs-timeline--line-draw' . ( $cl_angle_set ? ' sgs-timeline--draw-angled' : '' );
	// Without a root entrance this is the only trigger. A root entrance sets its own `data-sgs-me` over this one: `scroll` is the
	// same trigger, any other plays the draw at once (style.scss).
	$wrapper_args['data-sgs-me'] = 'scroll';
	if ( function_exists( 'wp_enqueue_script' ) && class_exists( '\\SGS\\Blocks\\Motion\\Sgs_Motion_Renderer', false ) && class_exists( '\\SGS\\Blocks\\Motion\\Sgs_Motion_Assets', false ) ) {
		\SGS\Blocks\Motion\Sgs_Motion_Renderer::note_used( array( 'data-sgs-me' => 'scroll' ) );
	}
}
