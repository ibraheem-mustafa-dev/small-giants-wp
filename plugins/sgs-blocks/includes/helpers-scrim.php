<?php
/**
 * Shared viewport scrim: the see-through layer that dims the page behind an
 * open drawer, dialog or panel (Wave 3C U-2, family M-14).
 * Every block that dims the viewport declares `supports.sgs.scrim` plus four
 * attributes and calls sgs_scrim_render(); `scripts/scrim/check-scrim.py`
 * fails the build on a block that paints a dimmer any other way.
 *
 *   scrimColour          string  token slug or CSS colour
 *   scrimColourGradient  string  CSS gradient; non-empty wins over the colour
 *   scrimOpacity         object  per-device tint strength, 0 to 1
 *   scrimBlur            object  per-device blur of the page behind (a length)
 *
 * How it paints (one path for every adopter):
 *   - the tint sits on the scrim's `::before` with its own opacity, the blur on
 *     the scrim itself, so a strong blur is never faded by a light tint and a
 *     gradient takes the same strength control as a flat colour;
 *   - the scrim's own opacity is only the open/close fade: the scrim carries its
 *     owner's open selector (`data-sgs-scrim-open`) and the shared
 *     `assets/js/scrim-state.js` sets `data-sgs-scrim-on` while it matches, so
 *     no block wires its own scrim; an owner carrying `.is-closing` (a drawer
 *     the drawer controller is closing, its `[open]` kept until the exit
 *     animations end) counts as closed, so the fade runs with the close. Every owner opens through script (a
 *     `<dialog>` `showModal()`, or a disclosure's `aria-expanded`). The open
 *     state is never a CSS `:root:has()`: a `:has()` on the document root
 *     makes the browser re-check the whole page on every style pass;
 *   - the HTML is printed at `wp_footer` as a direct child of `<body>`, so no
 *     transformed or filtered ancestor (a blurred header, an animated
 *     container) can capture its `position:fixed`;
 *   - a `<dialog>` owner opened over another modal dialog (a pop-up over the
 *     menu drawer) takes the dim on its own `::backdrop` instead: both dialogs
 *     are in the browser's top layer, above every ordinary element, so this
 *     layer would sit behind the dialog underneath and leave it undimmed.
 *     `assets/js/scrim-state.js` marks such a dialog with
 *     `data-sgs-scrim-backdrop` and leaves the layer off, so the dim is never
 *     doubled.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/helpers-css-safety.php';

if ( ! function_exists( 'sgs_scrim_opacity_value' ) ) {
	/**
	 * Clamp one tier's tint strength to 0..1; anything non-numeric is unset.
	 *
	 * @param mixed $raw Raw tier value.
	 * @return string|null CSS number, or null for "not set".
	 */
	function sgs_scrim_opacity_value( $raw ) {
		if ( ! is_numeric( $raw ) ) {
			return null;
		}
		$n   = max( 0.0, min( 1.0, (float) $raw ) );
		$out = rtrim( rtrim( number_format( $n, 3, '.', '' ), '0' ), '.' );
		return '' === $out ? '0' : $out;
	}
}

if ( ! function_exists( 'sgs_scrim_blur_value' ) ) {
	/**
	 * Sanitise one tier's blur radius. A bare number is pixels.
	 *
	 * @param mixed $raw Raw tier value.
	 * @return string|null CSS length, or null for "not set".
	 */
	function sgs_scrim_blur_value( $raw ) {
		if ( null === $raw || '' === $raw ) {
			return null;
		}
		if ( is_numeric( $raw ) ) {
			return max( 0.0, (float) $raw ) . 'px';
		}
		$clean = sgs_css_length_value( (string) $raw );
		return '' === $clean ? null : $clean;
	}
}

if ( ! function_exists( 'sgs_scrim_tiers' ) ) {
	/**
	 * Normalise a tier attribute and apply a per-tier formatter.
	 *
	 * @param mixed    $raw       Tier object (or a flat legacy value, read as desktop).
	 * @param callable $formatter sgs_scrim_opacity_value / sgs_scrim_blur_value.
	 * @return array{desktop:?string,tablet:?string,mobile:?string}
	 */
	function sgs_scrim_tiers( $raw, callable $formatter ) {
		$obj = sgs_responsive_normalise_object( $raw );
		$out = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$out[ $tier ] = $formatter( $obj[ $tier ] ?? null );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_scrim_is_visible' ) ) {
	/**
	 * Whether the scrim paints anything at any device tier.
	 *
	 * @param array $opacity Formatted opacity tiers.
	 * @param array $blur    Formatted blur tiers.
	 * @return bool
	 */
	function sgs_scrim_is_visible( array $opacity, array $blur ) {
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			if ( null !== $opacity[ $tier ] && (float) $opacity[ $tier ] > 0 ) {
				return true;
			}
			if ( null !== $blur[ $tier ] && ! preg_match( '/^0(\.0+)?[a-z%]*$/i', $blur[ $tier ] ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_scrim_render' ) ) {
	/**
	 * Build a block's scrim: its scoped CSS, and queue its HTML for `wp_footer`.
	 *
	 * @param array  $attributes Block attributes (the four scrim attributes).
	 * @param string $uid        The block instance's scoping class (no dot).
	 * @param array  $args       Options: `open` (REQUIRED) the selector that matches while
	 *                           the owner is open, e.g. `.{uid}:modal`, `.{uid}[open]` or
	 *                           `.{uid} [data-sgs-mega-trigger][aria-expanded="true"]`;
	 *                           `z_index` a CSS z-index expression (default 9990);
	 *                           `data` extra `data-*` attributes (name without `data-`);
	 *                           `enter_ms` / `exit_ms` the fade-in and fade-out time in
	 *                           milliseconds (default 200 each) and `easing` a CSS easing
	 *                           function (default `ease`), so the scrim fades with its owner
	 *                           (Wave 3C U-5).
	 * @return string Scoped CSS for the block's own `<style>`; '' when the scrim
	 *                paints nothing at any tier (and then no HTML is queued).
	 */
	function sgs_scrim_render( array $attributes, string $uid, array $args ) {
		$uid  = sanitize_html_class( $uid );
		$open = isset( $args['open'] ) ? trim( (string) $args['open'] ) : '';
		// The open selector is framework-authored, never client input; still refuse
		// anything that could break out of a selector list.
		if ( '' === $uid || '' === $open || preg_match( '/[{};<>]|\/\*/', $open ) ) {
			return '';
		}

		$opacity = sgs_scrim_tiers( $attributes['scrimOpacity'] ?? array(), 'sgs_scrim_opacity_value' );
		$blur    = sgs_scrim_tiers( $attributes['scrimBlur'] ?? array(), 'sgs_scrim_blur_value' );
		if ( ! sgs_scrim_is_visible( $opacity, $blur ) ) {
			return '';
		}

		$gradient = sgs_css_gradient_value( (string) ( $attributes['scrimColourGradient'] ?? '' ) );
		$colour   = sgs_colour_value( (string) ( $attributes['scrimColour'] ?? '' ) );
		$fill     = '' !== $gradient ? $gradient : ( '' !== $colour ? $colour : '#000' );
		$z_index  = isset( $args['z_index'] ) && ! preg_match( '/[{};<>]/', (string) $args['z_index'] )
			? (string) $args['z_index']
			: '9990';

		$enter_ms = isset( $args['enter_ms'] ) ? max( 0, min( 3000, (int) $args['enter_ms'] ) ) : 200;
		$exit_ms  = isset( $args['exit_ms'] ) ? max( 0, min( 3000, (int) $args['exit_ms'] ) ) : 200;
		$easing   = isset( $args['easing'] ) && ! preg_match( '/[{};<>]/', (string) $args['easing'] ) && '' !== trim( (string) $args['easing'] )
			? trim( (string) $args['easing'] )
			: 'ease';

		$sel = '.' . $uid . '-scrim';
		// The same dim on the owner's own `::backdrop`, for a dialog opened over another modal. A disclosure owner
		// (`aria-expanded`) is never a dialog, so it gets none.
		$back      = false === strpos( $open, 'aria-expanded' ) ? 'dialog[data-sgs-scrim-backdrop="' . $uid . '"]' : '';
		$back_open = $back . ':modal:not(.is-closing)::backdrop';
		$painted   = '' !== $back ? $sel . ',' . $back . '::backdrop' : $sel;
		$has_blur  = false;
		foreach ( $blur as $b ) {
			$has_blur = $has_blur || null !== $b;
		}

		$css  = $sel . '{position:fixed;inset:0;z-index:' . $z_index . ';opacity:0;pointer-events:none;transition:opacity ' . $exit_ms . 'ms ' . $easing . ';--sgs-scrim-fill:' . $fill . '}';
		$css .= $sel . '::before{content:"";position:absolute;inset:0;background:var(--sgs-scrim-fill);opacity:var(--sgs-scrim-opacity,0)}';
		if ( '' !== $back ) {
			// The element's opacity is the open/close fade and the tint strength is the colour's own alpha, so a blur is
			// never faded by a light tint. A gradient cannot be colour-mixed, so its strength is the open opacity.
			$is_gradient = '' !== $gradient;
			$paint       = $is_gradient
				? 'var(--sgs-scrim-fill)'
				: 'color-mix(in srgb,var(--sgs-scrim-fill) calc(var(--sgs-scrim-opacity,0) * 100%),transparent)';
			$css        .= $back . '::backdrop{--sgs-scrim-fill:' . $fill . ';background:' . $paint . ';opacity:0;transition:opacity ' . $exit_ms . 'ms ' . $easing . '}';
			// A keyframe entry: the dialog's styles are computed by its own focus step before the mark is set.
			$css .= $back_open . '{opacity:' . ( $is_gradient ? 'var(--sgs-scrim-opacity,0)' : '1' ) . ';transition-duration:' . $enter_ms . 'ms;animation:sgs-scrim-in ' . $enter_ms . 'ms ' . $easing . '}';
			$css .= '@keyframes sgs-scrim-in{from{opacity:0}}';
		}
		$css .= sgs_emit_responsive_css(
			$painted,
			array(
				array(
					'css'       => '--sgs-scrim-opacity',
					'value'     => $opacity,
					'transform' => 'sgs_scrim_opacity_value',
				),
			)
		);
		if ( $has_blur ) {
			$css .= $painted . '{-webkit-backdrop-filter:blur(var(--sgs-scrim-blur,0px));backdrop-filter:blur(var(--sgs-scrim-blur,0px))}';
			$css .= sgs_emit_responsive_css(
				$painted,
				array(
					array(
						'css'       => '--sgs-scrim-blur',
						'value'     => $blur,
						'transform' => 'sgs_scrim_blur_value',
					),
				)
			);
		}
		// Open state: assets/js/scrim-state.js sets data-sgs-scrim-on while `$open` matches (see sgs_scrim_print_footer).
		$css .= $sel . '[data-sgs-scrim-on]{opacity:1;pointer-events:auto;transition-duration:' . $enter_ms . 'ms}';
		// The open selectors are listed too: their own durations out-specify the closed ones.
		$still = $sel . ',' . $sel . '[data-sgs-scrim-on]{transition-duration:.01ms}';
		if ( '' !== $back ) {
			$still .= $back . '::backdrop,' . $back_open . '{transition-duration:.01ms;animation-duration:.01ms}';
		}
		$css .= '@media (prefers-reduced-motion:reduce){' . $still . '}';
		$css .= '@media (forced-colors:active){' . $sel . '{display:none}}';
		if ( '' !== $back ) {
			$css .= '@media (forced-colors:active){' . $back . '::backdrop{background:transparent' . ( $has_blur ? ';-webkit-backdrop-filter:none;backdrop-filter:none' : '' ) . '}}';
		}

		$data = '';
		foreach ( (array) ( $args['data'] ?? array() ) as $name => $value ) {
			$name = preg_replace( '/[^a-z0-9-]/', '', strtolower( (string) $name ) );
			if ( '' !== $name ) {
				$data .= sprintf( ' data-%s="%s"', $name, esc_attr( (string) $value ) );
			}
		}
		sgs_scrim_queue(
			$uid,
			sprintf( '<div class="sgs-scrim %s" aria-hidden="true" data-sgs-scrim-open="%s" data-sgs-scrim-id="%s"%s></div>', esc_attr( $uid . '-scrim' ), esc_attr( $open ), esc_attr( $uid ), $data )
		);

		return $css;
	}
}

if ( ! function_exists( 'sgs_scrim_queue' ) ) {
	/**
	 * Queue (or, with no argument, read) the scrim HTML printed at `wp_footer`.
	 * Keyed by uid, so a block rendered twice queues one scrim.
	 *
	 * @param string|null $uid  Instance uid.
	 * @param string|null $html Pre-escaped scrim markup.
	 * @return array<string,string> The queue.
	 */
	function sgs_scrim_queue( $uid = null, $html = null ) {
		static $queue = array();
		if ( null !== $uid && null !== $html ) {
			$queue[ $uid ] = $html;
		}
		return $queue;
	}
}

if ( ! function_exists( 'sgs_scrim_print_footer' ) ) {
	/**
	 * Print every queued scrim as a direct child of `<body>`, and the script that shows each one while its owner is open
	 * (enqueued here, at `wp_footer` priority 5, so it prints with the footer scripts and only on a page with a scrim).
	 */
	function sgs_scrim_print_footer() {
		$queue = sgs_scrim_queue();
		if ( empty( $queue ) ) {
			return;
		}
		// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- each entry built from esc_attr() values in sgs_scrim_render().
		echo implode( '', $queue );
		if ( defined( 'SGS_BLOCKS_URL' ) && defined( 'SGS_BLOCKS_VERSION' ) ) {
			// The ?ver is replaced by the file's own mtime (includes/asset-cache-busting.php::sgs_filemtime_asset_version).
			wp_enqueue_script(
				'sgs-scrim-state',
				SGS_BLOCKS_URL . 'assets/js/scrim-state.js',
				array(),
				SGS_BLOCKS_VERSION,
				array(
					'in_footer' => true,
					'strategy'  => 'defer',
				)
			);
		}
	}
	if ( function_exists( 'add_action' ) ) {
		add_action( 'wp_footer', 'sgs_scrim_print_footer', 5 );
	}
}
