<?php
/**
 * Colour-variant emitters — the PHP half of the five-variant colour family.
 *
 * File: helpers-colour-variants.php
 *
 * WHY THIS EXISTS. Hand-written per-block colour CSS cannot carry a gradient: most
 * blocks emit colour into a colour-valued CSS custom property (`--sgs-mm-card`), and a
 * gradient cannot live in one — a gradient is `background-image`, a different CSS
 * property entirely. A shared emitter owns the paint,
 * so gradient + hover come free at every adoption site.
 *
 * ⛔ FAÇADE OVER PROVEN PRIMITIVES, NOT NEW PAINT CODE. Everything below delegates:
 *   sgs_background_paint_decl()  — resolves colour-or-gradient to ONE declaration,
 *                                  emitting background-image for a gradient and
 *                                  background-color otherwise, '' when neither is set.
 *   sgs_emit_state_colour_css()  — wraps declarations into `{sel}{…}` plus
 *                                  `{sel}:hover,{sel}:focus-visible{…}`.
 * Both are already load-bearing across the tree. This file adds a uniform contract,
 * not a second paint implementation.
 *
 * ATTRIBUTE NAMES ARE THE CALLER'S: the map is passed in,
 * so sgs/nav-bar-menu keeps `navBg` and sgs/media keeps `boxShadowColour`. No renames, no
 * stored-content migration.
 *
 * @package SGS\Blocks
 */

declare( strict_types = 1 );

require_once __DIR__ . '/helpers-border-style.php'; // sgs_border_states_css() reads border colours with its readers.

/**
 * Build the FILL (background) DECLARATIONS for a block, per state.
 *
 * ⛔ RETURNS DECLARATIONS, NOT FINISHED CSS. A block such as sgs/info-box collects
 * FILL, TEXT and BORDER into one `$sgs_hover_decls` array and emits them in a SINGLE
 * rule. A helper that owned its own `{sel}{…}` rule would split fill into a separate
 * rule block — computed-equivalent, but more CSS on every page. Real blocks compose
 * variants into shared rules, so the helper hands back parts, not a finished rule.
 *
 * @param array $attributes The block's attributes.
 * @param array $map        The block's OWN attribute names (helpers
 *                          adapt to existing names, nothing is renamed):
 *                          [ 'base' => 'navBg', 'hover' => 'navBgHover',
 *                            'gradient' => 'navBgGradient', 'hover_gradient' => '…',
 *                            'current' => '…', 'current_gradient' => '…' ]
 *                          Only 'base' is required; the rest are optional. 'current'
 *                          (Spec 36 §14 FR-41-3(b)) is the Current/`[aria-current="page"]`
 *                          state — populated only when the caller's map carries it.
 * @return array{normal: string[], hover: string[], current: string[]} Declarations
 *                          per state. All three arrays empty when nothing is set, so
 *                          a caller can merge unconditionally and an unset block
 *                          emits no rule at all.
 */
function sgs_fill_decls( array $attributes, array $map ): array {
	$empty = array(
		'normal'  => array(),
		'hover'   => array(),
		'current' => array(),
	);

	if ( empty( $map['base'] ) ) {
		return $empty;
	}

	$read = static function ( ?string $key ) use ( $attributes ): string {
		if ( ! $key ) {
			return '';
		}
		return isset( $attributes[ $key ] ) ? (string) $attributes[ $key ] : '';
	};

	$out = $empty;

	$decl_normal = sgs_background_paint_decl(
		$read( $map['base'] ),
		$read( $map['gradient'] ?? null )
	);
	if ( '' !== $decl_normal ) {
		$out['normal'][] = $decl_normal;
	}

	$decl_hover = sgs_background_paint_decl(
		$read( $map['hover'] ?? null ),
		$read( $map['hover_gradient'] ?? null )
	);
	if ( '' !== $decl_hover ) {
		$out['hover'][] = $decl_hover;
	}

	// Current state (Spec 36 §14 FR-41-3(b)) — populated ONLY when the caller's
	// $map carries a 'current' key, so an unmigrated caller's returned array
	// keeps an empty 'current' bucket and behaves exactly as today.
	if ( isset( $map['current'] ) ) {
		$decl_current = sgs_background_paint_decl(
			$read( $map['current'] ?? null ),
			$read( $map['current_gradient'] ?? null )
		);
		if ( '' !== $decl_current ) {
			$out['current'][] = $decl_current;
		}
	}

	return $out;
}

/**
 * Convenience wrapper for a block that DOES own its own rule for this variant alone.
 *
 * Most blocks should call sgs_fill_decls() and compose — see the note above. This
 * exists so the single-variant case is not forced to hand-roll the emit call.
 *
 * @param string $selector   The block's OWN scoped selector.
 * @param array  $attributes The block's attributes.
 * @param array  $map        The block's own attribute names (see sgs_fill_decls).
 * @return string CSS, or '' when nothing is set.
 */
function sgs_fill_states_css( string $selector, array $attributes, array $map ): string {
	if ( '' === $selector ) {
		return '';
	}

	$decls = sgs_fill_decls( $attributes, $map );

	if ( ! $decls['normal'] && ! $decls['hover'] && ! $decls['current'] ) {
		return '';
	}

	$extra_states = array();
	if ( $decls['current'] ) {
		$extra_states['current'] = array(
			'suffix'  => '[aria-current="page"]',
			'decls'   => $decls['current'],
			'guarded' => false,
		);
	}

	return sgs_emit_state_colour_css( $selector, $decls['normal'], $decls['hover'], $extra_states );
}

/**
 * Build the TEXT DECLARATIONS for a block, per state.
 *
 * ⛔ TEXT IS NOT FILL WITH A DIFFERENT PROPERTY. A text GRADIENT needs
 * `background-clip:text`, a different CSS mechanism from painting a background, so this
 * cannot delegate to sgs_background_paint_decl(). It uses
 * sgs_resolve_text_colour_or_gradient(), which returns the GRADIENT when one is set and
 * valid and the flat colour otherwise, and sgs_text_colour_decl() to turn that resolved
 * value into the correct declaration set for either case (a bare `color:` for a flat
 * value, or the full background-image/background-clip/color:transparent set for a
 * gradient). Building `'color:' . sgs_colour_value(...)`
 * directly is only correct for a flat value; fed a resolved gradient string it
 * produces invalid CSS (`color:linear-gradient(...)`) that the browser silently drops,
 * and the MANDATORY companion rule below cannot fix a wrong primary declaration.
 *
 * ⚠ THE GRADIENT CASE STILL NEEDS A COMPANION RULE THE CALLER MUST EMIT — this is a
 * structural limitation of the return shape (per-state declaration ARRAYS for one
 * `{sel}{…}` rule), not something the fix above can close: a resolved gradient's
 * `@supports not (background-clip:text)` fallback is a SEPARATE standalone rule, which
 * cannot live inside a declaration array. A caller that supports text gradients must
 * also call sgs_text_colour_gradient_fallback_rule( $selector, $value ) — or, for the
 * common case of a block that owns its own standalone rule for this row, prefer
 * sgs_text_states_css() below instead, which handles the whole sequence (both states,
 * both fallback rules) for you.
 *
 * @param array $attributes The block's attributes.
 * @param array $map        The block's OWN attribute names:
 *                          [ 'base' => 'titleColour', 'hover' => 'titleColourHover',
 *                            'gradient' => '…', 'hover_gradient' => '…',
 *                            'current' => '…', 'current_gradient' => '…' ].
 *                          'current' (Spec 36 §14 FR-41-3(b)) is the Current/
 *                          `[aria-current="page"]` state — populated only when the
 *                          caller's map carries it.
 * @return array{normal: string[], hover: string[], current: string[]} Declarations
 *                          per state; all three empty when nothing is set.
 */
function sgs_text_decls( array $attributes, array $map ): array {
	$out = array(
		'normal'  => array(),
		'hover'   => array(),
		'current' => array(),
	);

	if ( empty( $map['base'] ) ) {
		return $out;
	}

	$read = static function ( ?string $key ) use ( $attributes ): string {
		if ( ! $key ) {
			return '';
		}
		return isset( $attributes[ $key ] ) ? (string) $attributes[ $key ] : '';
	};

	$normal      = sgs_resolve_text_colour_or_gradient(
		$read( $map['base'] ),
		$read( $map['gradient'] ?? null )
	);
	$normal_decl = sgs_text_colour_decl( $normal );
	if ( '' !== $normal_decl ) {
		$out['normal'][] = $normal_decl;
	}

	$hover      = sgs_resolve_text_colour_or_gradient(
		$read( $map['hover'] ?? null ),
		$read( $map['hover_gradient'] ?? null )
	);
	$hover_decl = sgs_text_colour_decl( $hover );
	if ( '' !== $hover_decl ) {
		$out['hover'][] = $hover_decl;
	}

	// Current state (Spec 36 §14 FR-41-3(b)) — populated ONLY when the caller's
	// $map carries a 'current' key, so an unmigrated caller's returned array
	// keeps an empty 'current' bucket and behaves exactly as today.
	if ( isset( $map['current'] ) ) {
		$current      = sgs_resolve_text_colour_or_gradient(
			$read( $map['current'] ?? null ),
			$read( $map['current_gradient'] ?? null )
		);
		$current_decl = sgs_text_colour_decl( $current );
		if ( '' !== $current_decl ) {
			$out['current'][] = $current_decl;
		}
	}

	return $out;
}

/**
 * Convenience wrapper for a block that DOES own its own rule for this text-colour row
 * alone — the sgs_fill_states_css() sibling for text. Resolves both states, emits the
 * `{sel}{…}` / touch-guarded `:hover`,`:focus-visible` pair via sgs_emit_state_colour_css(),
 * AND emits both mandatory gradient fallback rules — the step every hand-rolled caller of
 * sgs_text_decls() had to remember separately (see sgs_text_decls()'s own docblock
 * above). Prefer this over hand-rolling
 * the sequence for a new adoption; sgs_text_decls() + sgs_text_colour_gradient_fallback_rule()
 * stay available directly only for a block that must compose text declarations into a
 * shared rule with fill/border (the same reason sgs_fill_decls() returns declarations, not
 * finished CSS — see that function's own docblock).
 *
 * @param string $selector   The block's OWN scoped selector.
 * @param array  $attributes The block's attributes.
 * @param array  $map        The block's own attribute names (see sgs_text_decls).
 * @return string CSS, or '' when nothing is set.
 */
function sgs_text_states_css( string $selector, array $attributes, array $map ): string {
	if ( '' === $selector || empty( $map['base'] ) ) {
		return '';
	}

	$read = static function ( ?string $key ) use ( $attributes ): string {
		if ( ! $key ) {
			return '';
		}
		return isset( $attributes[ $key ] ) ? (string) $attributes[ $key ] : '';
	};

	$normal_resolved = sgs_resolve_text_colour_or_gradient(
		$read( $map['base'] ),
		$read( $map['gradient'] ?? null )
	);
	$hover_resolved  = sgs_resolve_text_colour_or_gradient(
		$read( $map['hover'] ?? null ),
		$read( $map['hover_gradient'] ?? null )
	);

	$decls = sgs_text_decls( $attributes, $map );

	$extra_states = array();
	if ( $decls['current'] ) {
		$extra_states['current'] = array(
			'suffix'  => '[aria-current="page"]',
			'decls'   => $decls['current'],
			'guarded' => false,
		);
	}

	$css = '';
	if ( $decls['normal'] || $decls['hover'] || $decls['current'] ) {
		$css .= sgs_emit_state_colour_css( $selector, $decls['normal'], $decls['hover'], $extra_states );
	}

	if ( $decls['hover'] ) {
		$css .= sgs_hover_link_inherit_css( $selector );
	}

	$css .= sgs_text_colour_gradient_fallback_rule( $selector, $normal_resolved );
	if ( '' !== $hover_resolved && $hover_resolved !== $normal_resolved ) {
		$css .= sgs_hover_media_wrap(
			sgs_text_colour_gradient_fallback_rule( SGS_HOVER_NOT_TOUCH . ' ' . $selector . ':hover', $hover_resolved )
		) . ( sgs_focus_rests_active() ? '' : sgs_text_colour_gradient_fallback_rule( $selector . ':focus-visible', $hover_resolved ) );
	}

	return $css;
}

/**
 * Emit the BORDER-colour CSS for a block, both states, at one selector.
 *
 * ⛔ THE ONLY VARIANT THAT RETURNS FINISHED CSS RATHER THAN DECLARATIONS, and it is not
 * an inconsistency for convenience. Its primitive,
 * sgs_border_gradient_css( $selector, $normal_paint, $hover_paint, $width ), takes BOTH
 * STATES IN ONE CALL: a border gradient is painted with a border-image/background
 * technique that has to know both states together, so there is no honest way to hand
 * back a per-state declaration list. The shape follows the underlying mechanism.
 *
 * @param string $selector   The block's OWN scoped selector. Never derived here —
 *                           `derived_selector` in the DB is not a CSS selector (verified:
 *                           none of its values exist as classes in the tree).
 * @param array  $attributes The block's attributes.
 * @param array  $map        The block's OWN attribute names, plus optional 'width' and
 *                           'current' (Spec 36 §14 FR-41-3(c) — the Current/
 *                           `[aria-current="page"]` state, FLAT-PATH ONLY: it is
 *                           gradient-exempt at the ring level, because
 *                           sgs_border_gradient_css() composes exactly two paints and
 *                           has no slot for a third), 'current_aria' (optional,
 *                           `'page'` default or `'true'`: which `aria-current` value
 *                           marks the Current element, `true` for the selected item
 *                           of a set such as sgs/buybox's gallery thumbnails), and
 *                           'suppress_edges' (Spec 36 §14
 *                           FR-41-8, v0.4.7 — a box object
 *                           `[ 'top' => bool, 'right' => bool, 'bottom' => bool,
 *                           'left' => bool ]`, absent key/edge = false). FLAT-PATH
 *                           ONLY, same gradient exemption as 'current': the masked
 *                           `::before` ring `sgs_border_gradient_css()` builds has no
 *                           per-edge concept, so 'suppress_edges' is silently ignored
 *                           on that path. On the flat path it affects ONLY the
 *                           non-resting rules (hover, Current) — the resting rule
 *                           always keeps the plain `border-color` shorthand. When any
 *                           edge is suppressed, a non-resting rule emits per-edge
 *                           `border-<edge>-color` longhands for the unsuppressed
 *                           edges only (top/right/bottom/left order); when every edge
 *                           is suppressed, no non-resting rule is emitted at all.
 *                           Every colour may be a string, a `{top,right,bottom,left}`
 *                           box or a `{desktop,tablet,mobile}` object of either, and
 *                           every gradient a string or a device object of strings.
 * @return string CSS, or '' when nothing is set.
 */
function sgs_border_states_css( string $selector, array $attributes, array $map ): string {
	if ( '' === $selector || empty( $map['base'] ) ) {
		return '';
	}

	$stored = static fn( string $part ) => empty( $map[ $part ] ) ? null : ( $attributes[ $map[ $part ] ] ?? null );
	// A setting that holds one value for every side and device, as that value ('' when unset); null when it varies.
	$single = static function ( $raw ): ?string {
		$tiers = sgs_border_value_tiers( $raw );
		return is_array( $tiers['desktop'] ) || null !== $tiers['tablet'] || null !== $tiers['mobile'] ? null : (string) $tiers['desktop'];
	};

	// ── FLAT COLOUR vs GRADIENT ────────────────────────────────────────────
	// A gradient CANNOT be a `border-color` value in CSS, so painting one needs
	// the masked ::before ring below — which necessarily sets
	// `border-color:transparent` on the element itself. That is correct FOR A
	// GRADIENT.
	//
	// It is wrong for a FLAT colour: running the ring unconditionally would leave
	// a client's flat border colour unreadable as `border-color`, with the
	// transparent border it leaves behind as the only thing painted.
	//
	// So: ring ONLY when a gradient is actually set. A flat colour emits
	// `border-color` directly, which is also cheaper — no pseudo-element, no
	// position:relative, no background-clip — and leaves `border-color`
	// readable by anything that inspects it.
	if ( '' === $single( $stored( 'gradient' ) ) && '' === $single( $stored( 'hover_gradient' ) ) ) {
		return sgs_border_states_flat_css( $selector, $stored( 'base' ), $stored( 'hover' ), $stored( 'current' ), $map );
	}

	// Current is gradient-exempt at the ring level: sgs_border_gradient_css()
	// composes exactly two paints into one masked ::before construction, and a
	// border gradient has no single hex to add a third paint alongside. Silently
	// omitted here rather than attempted (Spec 36 §14 FR-41-3(c)).
	//
	// suppress_edges is ALSO silently ignored here, for the same structural
	// reason: the masked ::before ring paints one uniform ring, with no
	// per-edge concept to suppress — a per-edge request on this path is
	// unexpressible, not merely unimplemented (Spec 36 §14 FR-41-8, v0.4.7).
	$width = ! empty( $map['width'] ) ? (string) $map['width'] : '2px';
	$parts = array();
	foreach ( array( 'base', 'gradient', 'hover', 'hover_gradient' ) as $part ) {
		$parts[ $part ] = $single( $stored( $part ) );
	}

	// A paint that differs by device or side is the shared assembler's: it prints the ring per device, and the flat colour on
	// a device that has no gradient.
	if ( in_array( null, $parts, true ) ) {
		$names  = array_filter( array_intersect_key( $map, $parts ) );
		$border = sgs_border_element_decls(
			array_intersect_key( $attributes, array_flip( $names ) ), // The colours alone: the width and style are the caller's.
			'',
			$selector,
			array(
				'colour'     => $names,
				'ring_width' => $width,
				'radius'     => false,
			)
		);
		return sgs_emit_tier_decls(
			$selector,
			array(
				'desktop' => $border['base'],
				'tablet'  => $border['tablet'],
				'mobile'  => $border['mobile'],
			)
		) . implode( '', $border['rules'] ) . sgs_hover_state_rules( $selector, implode( ';', $border['hover'] ), ':focus-within' );
	}

	// ⚠ `sgs_resolve_text_colour_or_gradient()` returns the FLAT value VERBATIM
	// when no gradient is set -- its docblock says so, because its other callers
	// (`sgs_text_colour_decl()`) resolve tokens themselves. This helper does not:
	// it feeds the value straight into `background:` inside the masked ::before
	// ring, where a palette SLUG is invalid CSS the browser silently drops --
	// and the ring also sets `border-color:transparent`, so the border vanishes
	// entirely. `borderColour: "primary"` would emit `background:primary` and
	// paint nothing; a raw hex works, so the failure only shows with a palette token.
	//
	// So: when the resolver fell through to the flat value, run it through
	// `sgs_colour_value()` (slug -> var(--wp--preset--color--…), raw colour
	// passes through unchanged). A gradient is already a paintable value and is
	// left untouched.
	$paint = static function ( string $flat, string $gradient ): string {
		$resolved = sgs_resolve_text_colour_or_gradient( $flat, $gradient );
		return '' !== $resolved && $resolved === $flat ? sgs_colour_value( $resolved ) : $resolved;
	};
	$hover = $paint( $parts['hover'], $parts['hover_gradient'] );

	return sgs_border_gradient_css( $selector, $paint( $parts['base'], $parts['gradient'] ), '' !== $hover ? $hover : null, $width );
}

/**
 * The flat border colours of sgs_border_states_css(): resting, Current and hover, per device.
 *
 * Each colour is a string (every side, every device), a `{top,right,bottom,left}` box or a `{desktop,tablet,mobile}` object of
 * either. A device that sets nothing inherits the one above.
 *
 * @param string $selector The block's own scoped selector.
 * @param mixed  $base     Stored resting colour.
 * @param mixed  $hover    Stored hover colour.
 * @param mixed  $current  Stored Current colour.
 * @param array  $map      sgs_border_states_css()'s map: 'current_aria' and 'suppress_edges' are read.
 * @return string CSS, or '' when nothing is set.
 */
function sgs_border_states_flat_css( string $selector, $base, $hover, $current, array $map ): string {
	// suppress_edges (Spec 36 §14 FR-41-8, v0.4.7): the edges the non-resting
	// rules leave alone. Absent key/edge behaves as false. With every edge
	// suppressed a non-resting rule is not emitted at all; with some, it emits
	// the unsuppressed edges' longhands; with none, the plain shorthand.
	$suppressed  = array_keys( array_filter( ! empty( $map['suppress_edges'] ) && is_array( $map['suppress_edges'] ) ? $map['suppress_edges'] : array() ) );
	$suppressed  = array_intersect( sgs_border_sides(), $suppressed );
	$resting     = static fn( $value ): string => implode( '', array_map( static fn( string $d ): string => $d . ';', sgs_border_colour_decls( $value ) ) );
	$non_resting = static function ( $value ) use ( $suppressed, $resting ): string {
		if ( null === $value || ! $suppressed ) {
			return $resting( $value );
		}
		$sides = is_array( $value ) ? $value : array_fill_keys( sgs_border_sides(), $value );
		return $resting( array_diff_key( $sides, array_flip( $suppressed ) ) );
	};

	// The Current marker is `aria-current="page"` unless the caller names
	// the other value an element legitimately carries (`true`, a selected
	// item in a set); anything else falls back to `page`.
	$current_sel = $selector . '[aria-current="' . ( 'true' === ( $map['current_aria'] ?? '' ) ? 'true' : 'page' ) . '"]';
	$base        = sgs_border_value_tiers( $base );
	$hover       = sgs_border_value_tiers( $hover );
	$current     = sgs_border_value_tiers( $current );
	// A hover colour equal to the resting one prints nothing, unless a smaller device moves the resting colour away from it.
	if ( $hover['desktop'] === $base['desktop'] && null === $base['tablet'] && null === $base['mobile'] ) {
		$hover['desktop'] = null;
	}

	$css        = '';
	$hover_decl = '';
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		$rules     = '';
		$base_decl = $resting( $base[ $tier ] );
		if ( '' !== $base_decl ) {
			$rules .= $selector . '{' . $base_decl . '}';
		}
		// Current is emitted BEFORE the hover pair (Spec 36 §14 FR-41-3, binding
		// rule 3) and is never guarded — it is not pointer-dependent. A device that
		// sets its own Current prints the hover pair again after it, for the same order.
		$current_decl = $non_resting( $current[ $tier ] );
		if ( '' !== $current_decl ) {
			$rules .= $current_sel . '{' . $current_decl . '}';
		}
		$own_hover   = $non_resting( $hover[ $tier ] );
		$hover_decl .= $own_hover;
		if ( '' !== $own_hover || '' !== $current_decl ) {
			// :focus-within paired with :hover so keyboard users reach the
			// same state as mouse users — the same reasoning
			// sgs_border_gradient_css() applies.
			$rules .= sgs_hover_state_rules( $selector, $hover_decl, ':focus-within' );
		}
		if ( '' !== $rules ) {
			$css .= 'desktop' === $tier ? $rules : SGS_Breakpoints::media( $tier ) . '{' . $rules . '}';
		}
	}
	return $css;
}

/**
 * Build the OVERLAY DECLARATIONS for a block, per state.
 *
 * ⛔ WHY THIS EXISTS WHEN sgs_overlay_decls() ALREADY DOES. That one takes VALUES
 * ( $colour, $gradient, $opacity, $blend_mode ) — it is a PRIMITIVE, so every installing
 * block hand-reads four attributes and passes them positionally. This is the FAÇADE:
 * the block passes its own attribute NAMES once, matching sgs_fill_decls/sgs_text_decls,
 * so installing overlay somewhere new is one call rather than four reads plus a call.
 *
 * The JS half needs no equivalent: GradientOverlayControl already takes an `attrNames`
 * map.
 *
 * @param array $attributes The block's attributes.
 * @param array $map        The block's OWN attribute names. Keys mirror
 *                          GradientOverlayControl's attrNames so one map can drive both
 *                          halves: [ 'solid', 'gradient', 'solid_hover',
 *                          'gradient_hover', 'opacity', 'blend_mode' ].
 * @return array{normal: string[], hover: string[]} Declarations per state; both empty
 *                          when nothing is set.
 */
function sgs_overlay_decls_for( array $attributes, array $map ): array {
	$out = array(
		'normal' => array(),
		'hover'  => array(),
	);

	$read = static function ( ?string $key ) use ( $attributes ) {
		if ( ! $key ) {
			return null;
		}
		return $attributes[ $key ] ?? null;
	};

	// Opacity and blend mode belong to the RESTING overlay only. They are not
	// per-state: there is one opacity attribute, and duplicating it per state would be
	// two attributes owning one value. A hover overlay changes its PAINT, not its
	// transparency.
	$normal = sgs_overlay_decls(
		$read( $map['solid'] ?? null ),
		$read( $map['gradient'] ?? null ),
		$read( $map['opacity'] ?? null ),
		$read( $map['blend_mode'] ?? null )
	);
	if ( '' !== $normal ) {
		$out['normal'][] = $normal;
	}

	$hover = sgs_overlay_decls(
		$read( $map['solid_hover'] ?? null ),
		$read( $map['gradient_hover'] ?? null ),
		null,
		null
	);
	if ( '' !== $hover ) {
		$out['hover'][] = $hover;
	}

	return $out;
}

/**
 * Derive ONE of a shadow family's attribute names from its base name.
 *
 * The standard helper pair for `ShadowControl`, mirroring the shape
 * `sgs_typography_attr()` has had all along — see
 * `check-control-helper-parity.py` for why every shared control owes one.
 *
 * ⭐ THE RULES ARE ENUMERATED, NOT GENERALISED — generalising gets one WRONG.
 * Every `attrNames` map in the tree was listed and each rule tested
 * against every row carrying the key:
 *   • `colour`       = `<base>Colour`      — holds **22/22**
 *   • `hover_colour` = `<base>ColourHover` — holds **10/10**
 *   • `hover`        = `<base>Hover`       — **0 editor mounts use it.**
 *     `sgs_shadow_decls()` accepts a hover SHAPE (full symmetry: a hover shadow
 *     can LIFT, GROW and SOFTEN) but nothing passes one yet; available, not proven.
 * ⛔ The colour rule is NOT `<base>HoverColour`: `sgs/button`'s
 * `boxShadowHoverColour` belongs to a SEPARATE family whose base IS
 * `boxShadowHover`, so it is `<base>Colour` there too. The guessed rule scores
 * **0/10** against the real corpus. This is why FP-1 wants an enumeration
 * before a rule replaces a list.
 *
 * @param string $base Base attribute name, e.g. 'boxShadow' or 'cardShadow'.
 * @param string $part One of 'base' | 'colour' | 'hover' | 'hover_colour'.
 * @return string The attribute key, or '' for an unknown part.
 */
function sgs_shadow_attr( string $base, string $part = 'base' ): string {
	if ( '' === $base ) {
		return '';
	}
	switch ( $part ) {
		case 'base':
			return $base;
		case 'colour':
			return $base . 'Colour';
		case 'hover':
			return $base . 'Hover';
		case 'hover_colour':
			return $base . 'ColourHover';
	}
	return '';
}

/**
 * The full attribute-name map for a shadow family, ready for sgs_shadow_decls().
 *
 * Replaces a hand-written array literal at each call site. Hand-writing it is
 * how a caller pairs the wrong colour attr with a shape attr — the shape of
 * mistake where a PHP roster and a JS roster of the same names drift apart.
 *
 * The JS twin is `shadowAttrKeys()` in `src/components/ShadowControl.js`;
 * both derive from the same rule, so a block declares its base name ONCE.
 *
 * ⛔ THE HOVER PAIR IS OPT-IN, and the survey is why. Blocks mounting this
 * control carry THREE family shapes, not one: resting-only (`boxShadow` +
 * `boxShadowColour`), resting+hover (`sgs/button`, `sgs/quote`), and HOVER-ONLY
 * (`shadowHover` + `shadowColourHover` — `sgs/info-box`, `sgs/testimonial`,
 * `sgs/card-grid`'s second family). On that third shape an unconditional map
 * derives `shadowHoverHover`. Harmless HERE, because `sgs_shadow_decls()` reads
 * a missing attribute as '' — but the JS twin BINDS every key it is handed, so
 * the same unconditional map renders an editor control wired to an attribute the
 * block never declares, and WordPress silently discards writes to those.
 * The two sides must carry the SAME opt-in or the pair stops being one rule.
 *
 * @param string $base       Base attribute name, e.g. 'boxShadow'.
 * @param bool   $with_hover_shape  Include the hover SHAPE key. Default false.
 * @param bool   $with_hover_colour Include the hover COLOUR key. Default false.
 * @return array{base:string, colour:string, hover?:string, hover_colour?:string}
 */
function sgs_shadow_attr_map( string $base, bool $with_hover_shape = false, bool $with_hover_colour = false ): array {
	$map = array(
		'base'   => sgs_shadow_attr( $base, 'base' ),
		'colour' => sgs_shadow_attr( $base, 'colour' ),
	);
	// INDEPENDENT flags — the corpus has them independently: 10 editor mounts
	// carry a hover COLOUR and zero carry a hover SHAPE. Folding them into one
	// flag would name an attribute the block never declares.
	if ( $with_hover_shape ) {
		$map['hover'] = sgs_shadow_attr( $base, 'hover' );
	}
	if ( $with_hover_colour ) {
		$map['hover_colour'] = sgs_shadow_attr( $base, 'hover_colour' );
	}
	return $map;
}

/**
 * Build the SHADOW DECLARATIONS for a block, per state.
 *
 * Façade over sgs_shadow_value_composed( $shape, $colour ), which takes VALUES. Same
 * reason as the overlay façade above: installing shadow somewhere new should be one
 * call with the block's own attribute names, not four reads and two compositions.
 *
 * ⛔ SHADOW IS GRADIENT-EXEMPT BY MECHANISM, and there is deliberately no gradient key
 * in the map. `box-shadow` takes a colour; a gradient there is invalid CSS the browser
 * drops. rule 31 already encodes this exemption centrally so it is never declared
 * per block.
 *
 * ⭐ THE HOVER SHAPE IS A REAL KEY, not a copy of the resting one. A hover shadow
 * can LIFT, GROW and SOFTEN, not merely recolour — so 'hover' names the hover SHAPE
 * attribute and 'hover_colour' its colour. A caller supplying only 'hover_colour'
 * still gets a hover rule, composed against the RESTING shape.
 *
 * ⭐ AUTOMATIC LIFT (design `.claude/reports/2026-09-23-shadow-hover-lift-design.md`, H4).
 * When the block sets NEITHER a hover shape NOR a hover colour, the resting shape's automatic
 * lift (`sgs_shadow_hover_value()`) fills `$out['hover']` instead — so every one of this
 * function's existing callers gets a hover shadow through the exact same path they already
 * pass `$out['hover']` through (their own `sgs_hover_state_rules()` call), with zero change on
 * their side. An explicit hover shape/colour always wins outright — the automatic branch is
 * the `else`. The lift itself is gated by `sgs_shadow_lift_enabled()` (the block-level
 * `shadowLiftOnHover` switch and `supports.sgs.shadowLift`), so a caller that cannot yet pass
 * `$block_name` still gets the switch (attribute-only gate), just not the type-level one.
 *
 * @param array  $attributes The block's attributes.
 * @param array  $map        The block's OWN attribute names:
 *                          [ 'base' => 'boxShadow', 'colour' => 'boxShadowColour',
 *                            'hover' => 'boxShadowHover', 'hover_colour' => '…' ].
 *                          An optional 'lift_prefix' (e.g. 'submit') makes the automatic-lift
 *                          switch read `submitShadowLiftOnHover` (sgs_shadow_lift_attr_names()).
 *                          Omitted = the block-root name.
 *                          An optional 'follow_shape' => true prints `filter:drop-shadow()`
 *                          instead of `box-shadow` (no forced-colours fallback), for a surface a
 *                          mask or clip cuts into a shape; the caller applies the declarations to
 *                          a node outside the clipped one (sgs_shadow_decl_map()).
 * @param string $block_name Registered block name (e.g. 'sgs/button'), for the
 *                          `supports.sgs.shadowLift` gate on the automatic lift. '' skips
 *                          that gate (the attribute-level switch still applies).
 * @return array{normal: string[], hover: string[]} Declarations per state; both empty
 *                          when nothing is set.
 */
function sgs_shadow_decls( array $attributes, array $map, string $block_name = '' ): array {
	$out = array(
		'normal' => array(),
		'hover'  => array(),
	);

	if ( empty( $map['base'] ) ) {
		return $out;
	}

	$lift_prefix = isset( $map['lift_prefix'] ) ? (string) $map['lift_prefix'] : '';

	$read = static function ( ?string $key ) use ( $attributes ): string {
		if ( ! $key ) {
			return '';
		}
		return isset( $attributes[ $key ] ) ? (string) $attributes[ $key ] : '';
	};

	$base_shape = $read( $map['base'] );

	// The resting declaration carries the forced-colours outline fallback (it applies in every
	// state, so the hover array does not repeat it).
	$follow = ! empty( $map['follow_shape'] );
	if ( $follow ) {
		$out['normal'] = sgs_shadow_follow_decls( sgs_shadow_layers( $base_shape, $read( $map['colour'] ?? null ) ) );
	} else {
		$out['normal'] = sgs_shadow_box_decls( $base_shape, $read( $map['colour'] ?? null ) );
	}

	// Fall back to the resting SHAPE when only a hover colour is wired — see the
	// note above. Without this a caller that has not yet adopted the hover shape
	// would silently lose its existing hover-colour behaviour.
	$hover_shape  = $read( $map['hover'] ?? null );
	$hover_colour = $read( $map['hover_colour'] ?? null );
	if ( '' !== $hover_shape || '' !== $hover_colour ) {
		$hover = sgs_shadow_value_composed(
			'' !== $hover_shape ? $hover_shape : $base_shape,
			'' !== $hover_colour ? $hover_colour : $read( $map['colour'] ?? null )
		);
		if ( '' !== $hover ) {
			if ( $follow ) {
				$out['hover'] = sgs_shadow_follow_decls( $hover );
			} else {
				// sgs-shadow-fallback: hover state only; the resting rule carries the forced-colours fallback.
				$out['hover'][] = 'box-shadow:' . $hover;
			}
		}
	} elseif ( '' !== $base_shape && sgs_shadow_lift_enabled( $attributes, $block_name, $lift_prefix ) ) {
		// Automatic lift (design H4) — only when NOTHING explicit is wired at all; an explicit
		// hover shape or colour above always wins and this branch is never reached for it.
		$lift = sgs_shadow_hover_value( $base_shape, $read( $map['colour'] ?? null ) );
		if ( '' !== $lift ) {
			if ( $follow ) {
				$out['hover'] = sgs_shadow_follow_decls( $lift );
			} else {
				// sgs-shadow-fallback: hover state only; the resting rule carries the forced-colours fallback.
				$out['hover'][] = 'box-shadow:' . $lift;
			}
		}
	}

	return $out;
}
