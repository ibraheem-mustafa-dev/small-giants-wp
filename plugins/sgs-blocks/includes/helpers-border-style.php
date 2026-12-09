<?php
/**
 * Border assembly: the style rule every SGS border follows, and
 * sgs_border_element_decls(), which builds one element's whole border.
 *
 * Rule: a border the client gave a width paints SOLID unless they chose
 * another style. An explicit style (dashed, dotted, none …) always wins.
 *
 * Why this is the rule: the style picker (`BorderStyleControl`, a copy of
 * WP core's `BorderControlStylePicker`) offers Solid/Dashed/Dotted and writes
 * '' when the active option is clicked again, exactly as core's picker writes
 * `undefined`. Core then paints that border solid through its
 * `:where([style*=border-width]){border-style:solid}` rule. That rule matches
 * inline styles only, and no SGS block renders an inline style (Spec 32), so
 * this helper is its equivalent for every SGS border.
 *
 * A width is still required before any style is emitted (G5, Bean
 * 2026-08-26): a style with no width would fall through to the browser's
 * initial `medium` (~3px) width. sgs_border_box_decls() applies that gate.
 *
 * Editor twin: `src/utils/border-style.js` (same allow-list, same fallback).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-css-safety.php';
require_once __DIR__ . '/helpers-tokens.php';
require_once __DIR__ . '/helpers-hover-state.php';
require_once __DIR__ . '/helpers-typography.php';
require_once __DIR__ . '/helpers-box.php';
require_once __DIR__ . '/helpers-responsive.php';
require_once __DIR__ . '/class-sgs-breakpoints.php';

if ( ! function_exists( 'sgs_border_style_allowed' ) ) {
	/**
	 * Every CSS border-style keyword an SGS border may emit.
	 *
	 * @return string[]
	 */
	function sgs_border_style_allowed(): array {
		return array( 'none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'inset', 'outset' );
	}
}

if ( ! function_exists( 'sgs_border_sides' ) ) {
	/**
	 * The four sides of a border box, in the order CSS shorthands list them.
	 *
	 * @return string[]
	 */
	function sgs_border_sides(): array {
		return array( 'top', 'right', 'bottom', 'left' );
	}
}

if ( ! function_exists( 'sgs_border_value_tiers' ) ) {
	/**
	 * Read a style, colour or hover colour setting in the target shape into one value per device.
	 *
	 * The shape is the width's own: a string (every side, every device), a box `{top,right,bottom,left}` (desktop) or
	 * a tier object `{desktop,tablet,mobile}` whose tiers are each a string or a box. A tier left empty inherits the one
	 * above, so it comes back `null`.
	 *
	 * @param mixed $raw The stored value.
	 * @return array{desktop: string|array<string,string>|null, tablet: string|array<string,string>|null, mobile: string|array<string,string>|null}
	 *         Each tier is `null` (empty), a string, or a box holding only the sides that have a value. A box with the same
	 *         value on all four sides comes back as that string.
	 */
	function sgs_border_value_tiers( $raw ): array {
		$out = array(
			'desktop' => null,
			'tablet'  => null,
			'mobile'  => null,
		);
		$one = static function ( $value ) {
			if ( is_scalar( $value ) ) {
				return '' !== (string) $value ? (string) $value : null;
			}
			if ( ! is_array( $value ) ) {
				return null;
			}
			$box = array();
			foreach ( sgs_border_sides() as $side ) {
				if ( is_scalar( $value[ $side ] ?? null ) && '' !== (string) $value[ $side ] ) {
					$box[ $side ] = (string) $value[ $side ];
				}
			}
			if ( array() === $box ) {
				return null;
			}
			return ( 4 === count( $box ) && 1 === count( array_unique( $box ) ) ) ? reset( $box ) : $box;
		};
		if ( is_array( $raw ) && ( array_key_exists( 'desktop', $raw ) || array_key_exists( 'tablet', $raw ) || array_key_exists( 'mobile', $raw ) ) ) {
			foreach ( array_keys( $out ) as $tier ) {
				$out[ $tier ] = $one( $raw[ $tier ] ?? null );
			}
			return $out;
		}
		$out['desktop'] = $one( $raw );
		return $out;
	}
}

if ( ! function_exists( 'sgs_border_style_keyword' ) ) {
	/**
	 * Resolve a stored border-style value to the keyword a width paints with.
	 *
	 * A style stored per side or per device (a box or a tier object) resolves to its first value: the desktop string, or
	 * the first side that has one. Callers that paint one style for the whole element read that.
	 *
	 * @param mixed $raw Stored style attribute ('' / null when the client never
	 *                   picked one or deselected the active option).
	 * @return string An allow-listed keyword; 'solid' when unset or unknown.
	 */
	function sgs_border_style_keyword( $raw ): string {
		if ( is_array( $raw ) ) {
			foreach ( sgs_border_value_tiers( $raw ) as $value ) {
				if ( is_array( $value ) ) {
					$value = reset( $value );
				}
				if ( is_string( $value ) ) {
					$raw = $value;
					break;
				}
			}
		}
		$style = is_string( $raw ) ? strtolower( trim( $raw ) ) : '';
		return in_array( $style, sgs_border_style_allowed(), true ) ? $style : 'solid';
	}
}

if ( ! function_exists( 'sgs_border_style_none_tiers' ) ) {
	/**
	 * Per device: whether the border style is `none` on every side.
	 *
	 * A side or device with no style inherits the one above (the sides of a smaller device's box layer over the wider
	 * device's), and an unset desktop style is solid, so `{top:'none'}` hides the top edge only and a `none` set for
	 * tablet alone leaves the desktop border.
	 *
	 * @param array $style_tiers Tiers from sgs_border_value_tiers().
	 * @return array{desktop: bool, tablet: bool, mobile: bool}
	 */
	function sgs_border_style_none_tiers( array $style_tiers ): array {
		$sides = array_fill_keys( sgs_border_sides(), null );
		$out   = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			$own = $style_tiers[ $tier ] ?? null;
			if ( is_string( $own ) ) {
				$sides = array_fill_keys( sgs_border_sides(), $own );
			} elseif ( is_array( $own ) ) {
				foreach ( $own as $side => $value ) {
					$sides[ $side ] = $value;
				}
			}
			$all_none = true;
			foreach ( $sides as $value ) {
				if ( null === $value || 'none' !== sgs_border_style_keyword( $value ) ) {
					$all_none = false;
					break;
				}
			}
			$out[ $tier ] = $all_none;
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_border_style_is_none' ) ) {
	/**
	 * Whether a stored style is the explicit `none`: every side is `none` on every device.
	 *
	 * @param mixed $raw Stored style attribute.
	 * @return bool
	 */
	function sgs_border_style_is_none( $raw ): bool {
		return ! in_array( false, sgs_border_style_none_tiers( sgs_border_value_tiers( $raw ) ), true );
	}
}

if ( ! function_exists( 'sgs_border_tier_selector' ) ) {
	/**
	 * Raise a selector's specificity by one class, so a rule for a smaller device beats the caller's own rule for the same
	 * state whichever of the two the caller prints first.
	 *
	 * The class never exists on an element, so the `:not()` matches everything the plain selector does.
	 *
	 * @param string $selector One or more comma-separated selectors.
	 * @return string The selector with `:not(.sgs-b-t)` after each member.
	 */
	function sgs_border_tier_selector( string $selector ): string {
		return implode( ',', array_map( static fn ( string $part ): string => trim( $part ) . ':not(.sgs-b-t)', explode( ',', $selector ) ) );
	}
}

if ( ! function_exists( 'sgs_border_width_box_for_tier' ) ) {
	/**
	 * One device's width box, with every side that device leaves out taken from the nearest wider device.
	 *
	 * The PHP twin of `borderWidthBoxForTier()` in `src/utils/border-style.js`: tablet reads over desktop, mobile over tablet
	 * over desktop, side by side. A device that sets no side of its own returns null (it prints nothing and inherits whole).
	 *
	 * @param array<string,mixed> $boxes `{desktop,tablet,mobile}` width boxes, each a `{top,right,bottom,left}` array or null.
	 * @param string              $tier  `desktop`, `tablet` or `mobile`.
	 * @return array<string,string>|null The merged box, or null when `$tier` sets no side of its own.
	 */
	function sgs_border_width_box_for_tier( array $boxes, string $tier ): ?array {
		$chains = array(
			'desktop' => array( 'desktop' ),
			'tablet'  => array( 'tablet', 'desktop' ),
			'mobile'  => array( 'mobile', 'tablet', 'desktop' ),
		);
		$own    = is_array( $boxes[ $tier ] ?? null ) ? $boxes[ $tier ] : array();
		$set    = static function ( array $box, string $side ): string {
			return is_scalar( $box[ $side ] ?? null ) ? sgs_css_length_value( $box[ $side ] ) : '';
		};
		$has    = false;
		foreach ( sgs_border_sides() as $side ) {
			if ( '' !== $set( $own, $side ) ) {
				$has = true;
			}
		}
		if ( ! $has ) {
			return null;
		}
		$merged = array();
		foreach ( $chains[ $tier ] ?? array( 'desktop' ) as $key ) {
			$box = is_array( $boxes[ $key ] ?? null ) ? $boxes[ $key ] : array();
			foreach ( sgs_border_sides() as $side ) {
				$value = $set( $box, $side );
				if ( ! isset( $merged[ $side ] ) && '' !== $value ) {
					$merged[ $side ] = $value;
				}
			}
		}
		return $merged;
	}
}

if ( ! function_exists( 'sgs_border_width_decl' ) ) {
	/**
	 * The `border-width` declaration for a 4-side width box, or '' when no side has a width.
	 *
	 * Unset sides print `0`, so a border on some sides never picks up the browser's `medium` width on the others.
	 *
	 * @param mixed $width_box `{top,right,bottom,left}` width object (non-array = empty).
	 * @return string The declaration without a trailing semicolon, or ''.
	 */
	function sgs_border_width_decl( $width_box ): string {
		$box       = is_array( $width_box ) ? $width_box : array();
		$sides     = array();
		$has_width = false;
		foreach ( sgs_border_sides() as $side ) {
			$value = is_scalar( $box[ $side ] ?? null ) ? sgs_css_length_value( $box[ $side ] ) : '';
			if ( '' !== $value ) {
				$has_width = true;
			}
			$sides[] = '' !== $value ? $value : '0';
		}
		return $has_width ? 'border-width:' . implode( ' ', $sides ) : '';
	}
}

if ( ! function_exists( 'sgs_border_style_decls' ) ) {
	/**
	 * The style declarations for one tier's value: a string is the `border-style` shorthand, a box is one longhand per side.
	 *
	 * @param string|array<string,string>|null $value A tier value from sgs_border_value_tiers().
	 * @param bool                             $fill  True for the base tier: a box with fewer than four sides gets
	 *                                                `border-style:solid` first, so a side with a width and no chosen style
	 *                                                paints solid. A later tier leaves it to the base.
	 * @return string[] Declarations without trailing semicolons; every keyword is checked by sgs_border_style_keyword().
	 */
	function sgs_border_style_decls( $value, bool $fill ): array {
		if ( is_array( $value ) ) {
			$decls = array();
			foreach ( sgs_border_sides() as $side ) {
				if ( isset( $value[ $side ] ) ) {
					$decls[] = 'border-' . $side . '-style:' . sgs_border_style_keyword( $value[ $side ] );
				}
			}
			if ( $fill && count( $decls ) < 4 ) {
				array_unshift( $decls, 'border-style:solid' );
			}
			return $decls;
		}
		return array( 'border-style:' . sgs_border_style_keyword( $value ) );
	}
}

if ( ! function_exists( 'sgs_border_colour_decls' ) ) {
	/**
	 * The border-colour declarations for one tier's value: a string is the `border-color` shorthand, a box is one longhand per side.
	 *
	 * @param string|array<string,string>|null $value A tier value from sgs_border_value_tiers().
	 * @return string[] Declarations without trailing semicolons; every colour goes through sgs_colour_value().
	 */
	function sgs_border_colour_decls( $value ): array {
		if ( is_array( $value ) ) {
			$decls = array();
			foreach ( sgs_border_sides() as $side ) {
				$colour = isset( $value[ $side ] ) ? sgs_colour_value( $value[ $side ] ) : '';
				if ( '' !== $colour ) {
					$decls[] = 'border-' . $side . '-color:' . $colour;
				}
			}
			return $decls;
		}
		$colour = ( null === $value || '' === trim( (string) $value ) ) ? '' : sgs_colour_value( $value );
		return '' === $colour ? array() : array( 'border-color:' . $colour );
	}
}

if ( ! function_exists( 'sgs_border_colour_values' ) ) {
	/**
	 * A border colour setting as the `border-color` value each device sets, for a stylesheet that reads it from a custom property.
	 *
	 * The setting has the border control's shape (sgs_border_value_tiers()). A box is the four-side value; a side it leaves out
	 * takes the wider device's, then `$unset`.
	 *
	 * @param mixed  $raw   The stored colour: a string, a box, or a `{desktop,tablet,mobile}` object of either.
	 * @param string $unset The CSS colour of a side no device sets.
	 * @return array{desktop:string,tablet:string,mobile:string} A `border-color` value per device, '' where the device sets none.
	 */
	function sgs_border_colour_values( $raw, string $unset = 'currentColor' ): array {
		$out   = array();
		$sides = array_fill_keys( sgs_border_sides(), $unset );
		foreach ( sgs_border_value_tiers( $raw ) as $tier => $value ) {
			$set   = array_filter( array_map( 'sgs_colour_value', is_array( $value ) ? $value : array_fill_keys( sgs_border_sides(), (string) $value ) ), 'strlen' );
			$sides = array_merge( $sides, $set );

			$out[ $tier ] = ! $set ? '' : ( 1 === count( array_unique( $sides ) ) ? reset( $sides ) : implode( ' ', $sides ) );
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_border_box_decls' ) ) {
	/**
	 * Build the border-style + border-width declarations for a 4-side width
	 * box and a stored style.
	 *
	 * Returns an empty array when no side has a width (no border) or when the
	 * client explicitly chose `none`. Unset sides render as `0`, so a border on
	 * some sides never picks up the browser's `medium` width on the others. A style
	 * stored per side prints one longhand per side; a style stored per device
	 * prints its desktop value (sgs_border_element_decls() prints the other tiers).
	 *
	 * @param mixed $width_box `{top,right,bottom,left}` width object (non-array = empty).
	 * @param mixed $style_raw Stored style attribute.
	 * @return string[] Declarations without trailing semicolons.
	 */
	function sgs_border_box_decls( $width_box, $style_raw ): array {
		$width = sgs_border_width_decl( $width_box );
		$style = sgs_border_value_tiers( $style_raw )['desktop'];
		if ( '' !== $width && ! ( is_string( $style ) && 'none' === sgs_border_style_keyword( $style ) ) ) {
			return array_merge( sgs_border_style_decls( $style ?? '', true ), array( $width ) );
		}
		return array();
	}
}

if ( ! function_exists( 'sgs_border_edge_width' ) ) {
	/**
	 * The widest border a block draws, as a CSS length, for an element that rings itself inside its own border.
	 *
	 * focus.css draws an inset focus ring (`.sgs-focus--inset`) from the border box edge inward, which lays it over the
	 * element's own border. An element with a border prints this as `--sgs-focus-edge`, and the ring sits inside the border
	 * instead, so a ring the colour of the border still shows. A width stored per device counts every device's sides;
	 * `''` when no side has a width or the style is `none`.
	 *
	 * @param mixed $width_raw Stored width: a `{top,right,bottom,left}` box, or a `{desktop,tablet,mobile}` object of boxes.
	 * @param mixed $style_raw Stored border style.
	 * @return string A length, `max(...)` of the distinct lengths, or `''`.
	 */
	function sgs_border_edge_width( $width_raw, $style_raw ): string {
		if ( ! is_array( $width_raw ) || sgs_border_style_is_none( $style_raw ) ) {
			return '';
		}
		$is_tiered = isset( $width_raw['desktop'] ) || isset( $width_raw['tablet'] ) || isset( $width_raw['mobile'] );
		$boxes     = $is_tiered ? array_values( array_filter( array( $width_raw['desktop'] ?? null, $width_raw['tablet'] ?? null, $width_raw['mobile'] ?? null ), 'is_array' ) ) : array( $width_raw );
		$lengths   = array();
		foreach ( $boxes as $box ) {
			foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
				$value = is_scalar( $box[ $side ] ?? null ) ? sgs_css_length_value( $box[ $side ] ) : '';
				if ( '' !== $value && 1 !== preg_match( '/^0+(?:\.0+)?(?:[a-z%]+)?$/', $value ) ) {
					$lengths[] = $value;
				}
			}
		}
		$lengths = array_values( array_unique( $lengths ) );
		if ( array() === $lengths ) {
			return '';
		}
		return 1 === count( $lengths ) ? $lengths[0] : 'max(' . implode( ',', $lengths ) . ')';
	}
}

if ( ! function_exists( 'sgs_border_gradient_tiers' ) ) {
	/**
	 * Read a gradient setting in the target shape into one resolved gradient per device.
	 *
	 * A gradient paints one ring around the box, so it has no per-side form: a gradient string (every device) or a tier
	 * object `{desktop,tablet,mobile}` of gradient strings. A tier left empty inherits the one above.
	 *
	 * @param mixed $raw The stored value.
	 * @return array{desktop: string, tablet: string, mobile: string} Each tier as sgs_css_gradient_value() resolves it, '' when empty or unsafe.
	 */
	function sgs_border_gradient_tiers( $raw ): array {
		$read = static function ( $value ): string {
			return is_scalar( $value ) ? sgs_css_gradient_value( (string) $value ) : '';
		};
		$out  = array(
			'desktop' => '',
			'tablet'  => '',
			'mobile'  => '',
		);
		if ( is_array( $raw ) ) {
			foreach ( array_keys( $out ) as $tier ) {
				$out[ $tier ] = $read( $raw[ $tier ] ?? null );
			}
			return $out;
		}
		$out['desktop'] = $read( $raw );
		return $out;
	}
}

if ( ! function_exists( 'sgs_border_ring_width' ) ) {
	/**
	 * The ring width for one device's width box: one length when every side has the same, else one length per side.
	 *
	 * @param mixed                    $width_box `{top,right,bottom,left}` width object (non-array = empty).
	 * @param string|array<mixed>|null $fallback  Returned when no side has a width; `null` marks "inherit the tier above".
	 * @return string|array<string,string>|null A length, a `{top,right,bottom,left}` array (an unset side is `0`), or `$fallback`.
	 */
	function sgs_border_ring_width( $width_box, $fallback ) {
		if ( ! is_array( $width_box ) ) {
			return $fallback;
		}
		$sides = array();
		$any   = false;
		foreach ( sgs_border_sides() as $side ) {
			$length = is_scalar( $width_box[ $side ] ?? null ) ? sgs_css_length_value( $width_box[ $side ] ) : '';
			if ( '' !== $length ) {
				$any = true;
			}
			$sides[ $side ] = '' !== $length ? $length : '0';
		}
		if ( ! $any ) {
			return $fallback;
		}
		return ( 1 === count( array_unique( $sides ) ) && '0' !== $sides['top'] ) ? $sides['top'] : $sides;
	}
}

if ( ! function_exists( 'sgs_border_ring_tiers_css' ) ) {
	/**
	 * The gradient ring of one selector across the three devices: the desktop ring as sgs_border_gradient_css() prints it,
	 * then, for each smaller device, only what that device changes.
	 *
	 * A device that sets nothing of its own inherits the one above, so a ring that does not change prints nothing for it. A
	 * ring that first appears on a smaller device prints whole inside that device's media query. A device that changes the
	 * width prints the new `margin` and `padding`; one that changes the paint prints the new `background`; one that changes
	 * the hover paint prints the guarded hover rules; one whose style is `none` hides the ring. A device that sets a flat
	 * colour and no gradient (`$flat`) cancels the ring there: the pseudo-element is hidden and the flat colour paints on the
	 * border itself, in this rule list so it prints after the ring's own `border-color:transparent`.
	 *
	 * @param string                           $selector The ring's element selector (the hover-only ring passes its `:hover` selector).
	 * @param array<string,string>             $paints   Resolved gradient per device, '' = inherit.
	 * @param array<string,string>             $hovers   Resolved hover paint per device, '' = inherit; may be empty.
	 * @param array<string,mixed>              $widths   Ring width per device as sgs_border_ring_width() returns it; `null` = inherit; desktop is never null.
	 * @param array<string,bool>               $off      Per device: the border style is `none`, so the ring is hidden.
	 * @param callable|null                    $wrap     Applied to each piece of CSS before a device's media query wraps it (the hover-only ring passes sgs_hover_media_wrap()).
	 * @param array<string,string[]>           $flat     Per device that paints a flat border colour after a ring: the colour declarations.
	 * @return string CSS, or '' when no device has a ring.
	 */
	function sgs_border_ring_tiers_css( string $selector, array $paints, array $hovers, array $widths, array $off, ?callable $wrap = null, array $flat = array() ): string {
		$wrap_piece = static function ( string $piece ) use ( $wrap ): string {
			return null === $wrap ? $piece : (string) $wrap( $piece );
		};
		$css        = '';
		$eff_paint  = '';
		$eff_hover  = '';
		$eff_width  = $widths['desktop'] ?? '1px';
		$eff_off    = false;
		$cancelled  = false;
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
			if ( isset( $flat[ $tier ] ) && array() !== $flat[ $tier ] ) {
				// A flat colour here and no gradient: the ring is off on this device.
				$piece = '';
				if ( '' !== $eff_paint ) {
					$cancelled = true;
					$piece    .= $selector . '::before{display:none;}';
					if ( '' !== $eff_hover && $eff_hover !== $eff_paint ) {
						// The ring's hover rule made the border transparent: give it the flat colour back.
						$piece .= sgs_hover_state_rules( sgs_border_tier_selector( $selector ), implode( ';', $flat[ $tier ] ) . ';', ':focus-within' );
					}
				}
				$piece .= $selector . '{' . implode( ';', $flat[ $tier ] ) . ';}';
				$css   .= SGS_Breakpoints::media( $tier ) . '{' . $piece . '}';
				$eff_paint = '';
				$eff_hover = '';
				$eff_off   = (bool) ( $off[ $tier ] ?? false );
				$eff_width = $widths[ $tier ] ?? $eff_width;
				continue;
			}
			$paint  = '' !== ( $paints[ $tier ] ?? '' ) ? $paints[ $tier ] : $eff_paint;
			$hover  = '' !== ( $hovers[ $tier ] ?? '' ) ? $hovers[ $tier ] : $eff_hover;
			$width  = $widths[ $tier ] ?? $eff_width;
			$is_off = (bool) ( $off[ $tier ] ?? false );
			$piece  = '';
			if ( '' === $eff_paint ) {
				if ( '' !== $paint ) {
					$piece = $wrap_piece(
						sgs_border_gradient_css( $selector, $paint, '' !== $hover ? $hover : null, $width )
						. ( $cancelled ? $selector . '::before{display:block;}' : '' )
						. ( $is_off ? $selector . '::before{display:none;}' : '' )
					);
				}
			} else {
				$ring = sgs_border_ring_geometry( $width );
				if ( $is_off !== $eff_off ) {
					$piece .= $selector . '::before{display:' . ( $is_off ? 'none' : 'block' ) . ';}';
				}
				if ( $width !== $eff_width ) {
					$piece .= $selector . '::before{margin:' . $ring['margin'] . ';padding:' . $ring['padding'] . ';}';
				}
				if ( $paint !== $eff_paint ) {
					$piece .= $selector . '::before{background:' . $paint . ';}';
				}
				$had_hover = '' !== $eff_hover && $eff_hover !== $eff_paint;
				$has_hover = '' !== $hover && $hover !== $paint;
				if ( $has_hover && ! $had_hover ) {
					$piece .= sgs_hover_state_rules( $selector, 'border-color:transparent;', ':focus-within' );
				}
				if ( $has_hover && ( ! $had_hover || $hover !== $eff_hover ) ) {
					$piece .= sgs_hover_state_rules( $selector, "background:{$hover};", ':focus-within', '::before' );
				} elseif ( ! $has_hover && $had_hover ) {
					$piece .= sgs_hover_state_rules( $selector, "background:{$paint};", ':focus-within', '::before' );
				}
				$piece = '' === $piece ? '' : $wrap_piece( $piece );
			}
			if ( '' !== $piece ) {
				$css .= 'desktop' === $tier ? $piece : SGS_Breakpoints::media( $tier ) . '{' . $piece . '}';
			}
			$eff_paint = $paint;
			$eff_hover = $hover;
			$eff_width = $width;
			$eff_off   = $is_off;
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_border_attrs_without_box' ) ) {
	/**
	 * The attributes without one prefix's border width, style and corner radius.
	 *
	 * @param array<string,mixed> $attributes The block's attributes.
	 * @param string              $prefix     The group's prefix ('' for borderWidth, 'card' for cardBorderWidth).
	 * @return array<string,mixed> The attributes the colour of that group is read from, without its box.
	 */
	function sgs_border_attrs_without_box( array $attributes, string $prefix ): array {
		foreach ( array( 'BorderWidth', 'BorderStyle', 'BorderRadius' ) as $part ) {
			unset( $attributes[ sgs_typography_attr( $prefix, $part ) ] );
		}
		return $attributes;
	}
}

if ( ! function_exists( 'sgs_border_element_decls' ) ) {
	/**
	 * Every border declaration one element needs: width, style, colour (flat or
	 * gradient, resting and hover) and corner radius at three tiers.
	 *
	 * The one place a block's border is assembled. It composes the existing
	 * helpers (sgs_border_box_decls, sgs_border_gradient_css,
	 * sgs_border_radius_tiers, sgs_corner_object_longhands) and returns
	 * DECLARATIONS rather than rules, because a border shares its element's
	 * rule with padding, shadow, max-width and the rest; the caller places them.
	 *
	 * Shape of each setting (plan 2026-12-04, "Target shape"): width, style, colour and hover colour take a box
	 * `{top,right,bottom,left}` (desktop) or a tier object `{desktop,tablet,mobile}` of boxes; style, colour and hover
	 * colour also take a plain string, which means every side and every device and prints exactly what it printed before
	 * boxes existed; gradient and hover gradient take a string or a tier object of strings (one paint per device). A tier
	 * left empty inherits the one above.
	 *
	 * Rules it applies:
	 * - Width and style print only when a side has a width (G5); unset sides
	 *   print 0 (D-4); a width with no chosen style paints solid. A width stored
	 *   as a tier object ({desktop, tablet, mobile}) prints each tier into its
	 *   own list. A style stored per side prints `border-top-style` and so on, with
	 *   `border-style:solid` first when fewer than four sides are set; a style stored
	 *   per device prints the tablet and mobile values in their lists. Every style
	 *   value is checked by sgs_border_style_allowed() (an unknown one paints solid).
	 * - An explicit `none` style prints no colour, no ring and no hover, and a
	 *   `{border-style:none;border-width:0}` override so a variant's stylesheet
	 *   border stops painting too (G5 corollary, Bean 2026-08-26). `none` on one
	 *   device only prints that override in that device's list and hides its ring.
	 * - A flat colour is a plain `border-color` declaration (`border-top-color` and so on
	 *   for a colour per side; the tablet and mobile values in their lists). A gradient cannot be
	 *   a border-color value, so it paints through the masked ::before ring
	 *   (a standalone rule), which takes the hover paint with it; a device whose gradient differs
	 *   prints its own media rule. A flat resting border with a hover gradient gets a hover-only ring.
	 *   Both rings pair :hover with :focus-within; a caller printing `hover` declarations pairs
	 *   them the way its element's other hover states are paired. A flat hover colour for the
	 *   desktop goes in `hover`; the tablet and mobile values come back in `rules` as guarded hover
	 *   rules inside their media queries. A gradient ring takes one hover paint, so a hover colour per side
	 *   paints it in the first side's colour.
	 * - The ring takes each side's own width, per device: a border on the top edge only paints a ring on the top edge only.
	 *   With no width at all the ring is `ring_width` on every side.
	 *
	 * Attribute names: width, style and radius are `{prefix}BorderWidth`,
	 * `{prefix}BorderStyle` and `{prefix}BorderRadius` (prefix '' gives
	 * `borderWidth`); an element whose radius attribute does not follow the
	 * prefix names it in the `radius` option. Colour names come from the
	 * caller's literal `colour` map; every entry may name its hover attribute. The behavioural analyser cannot derive these
	 * attributes from this body, so every one the call reads is mapped in the
	 * block's supports.sgs.elements manifest (scripts/migrate-border-element.py
	 * --check enforces it).
	 *
	 * @param array  $attributes The block's attributes.
	 * @param string $prefix     Attribute prefix ('' for the block root).
	 * @param string $selector   The element's scoped selector, used for the
	 *                           standalone rules only.
	 * @param array  $options    Behaviour switches: `colour` (map of `base`,
	 *                           `hover`, `gradient`, `hover_gradient` to attribute
	 *                           names, any omitted); `colour_default` (painted when
	 *                           a width is set and no colour is, e.g.
	 *                           'currentColor', default ''); `ring_width` (ring
	 *                           thickness when no width is set, default
	 *                           '1px'); `radius` (true for `{prefix}BorderRadius`,
	 *                           a literal attribute name for another, false for
	 *                           none; default true); `facts` (true adds the `facts`
	 *                           entry to the result, default false);
	 *                           `colour_as_paint` (true keeps the colour out of the
	 *                           border: no border-color, ring or hover, for an
	 *                           element that paints the colour itself from
	 *                           `facts.paint`; default false); `hover_colour` (true
	 *                           adds the `hover_colour` entry to the result, default
	 *                           false).
	 * @return array{base: string[], tablet: string[], mobile: string[], hover: string[], rules: string[], facts?: array{width_top: string, style: string, paint: string, edge: string}, hover_colour?: string}
	 *         Declarations without trailing semicolons; tablet and mobile are for
	 *         the caller's max-width 1023px and 767px queries; hover is for the
	 *         caller's guarded hover rule; rules are complete CSS rules. `facts`
	 *         (only with the `facts` option) is the resolved top width as a CSS
	 *         length or '', the style keyword (the desktop style, or its first side), the widest border as `sgs_border_edge_width()` resolves it (`edge`), and the background-paint
	 *         declaration for the colour map's `base` and `gradient` ('' when
	 *         none or the style is none). `hover_colour` (only with the
	 *         `hover_colour` option) is the flat desktop hover border colour as the
	 *         `hover` declaration paints it (the first side's, for a colour per side), or '' when the hover paints none.
	 */
	function sgs_border_element_decls( array $attributes, string $prefix, string $selector, array $options = array() ): array {
		$out = array(
			'base'   => array(),
			'tablet' => array(),
			'mobile' => array(),
			'hover'  => array(),
			'rules'  => array(),
		);
		// The bucket each device's declarations go in.
		$bucket = array(
			'desktop' => 'base',
			'tablet'  => 'tablet',
			'mobile'  => 'mobile',
		);
		$tiers  = array_keys( $bucket );

		$hover_colour = '';
		$width_raw    = $attributes[ sgs_typography_attr( $prefix, 'BorderWidth' ) ] ?? null;
		// An older save holds the width as one length: it is every side.
		if ( is_string( $width_raw ) || is_int( $width_raw ) || is_float( $width_raw ) ) {
			$width_one = sgs_css_length_value( $width_raw );
			$width_raw = '' !== $width_one ? array_fill_keys( sgs_border_sides(), $width_one ) : null;
		}
		$style_raw    = $attributes[ sgs_typography_attr( $prefix, 'BorderStyle' ) ] ?? '';
		$style_kw     = sgs_border_style_keyword( $style_raw );
		$is_none      = sgs_border_style_is_none( $style_raw );
		$facts        = array(
			'width_top' => '',
			'style'     => $style_kw,
			'paint'     => '',
		);

		// A width box, or a tier object holding one box per device.
		$is_tiered   = is_array( $width_raw ) && ( isset( $width_raw['desktop'] ) || isset( $width_raw['tablet'] ) || isset( $width_raw['mobile'] ) );
		$width_boxes = array(
			'desktop' => $is_tiered ? ( $width_raw['desktop'] ?? null ) : $width_raw,
			'tablet'  => $is_tiered ? ( $width_raw['tablet'] ?? null ) : null,
			'mobile'  => $is_tiered ? ( $width_raw['mobile'] ?? null ) : null,
		);
		// A side a narrower device leaves out takes the nearest wider device's width (the editor does the same).
		$width_merged = array();
		$width_decl   = array();
		foreach ( $tiers as $tier ) {
			$width_merged[ $tier ] = sgs_border_width_box_for_tier( $width_boxes, $tier );
			$width_decl[ $tier ]   = sgs_border_width_decl( $width_merged[ $tier ] );
		}
		$has_width = '' !== $width_decl['desktop'] || '' !== $width_decl['tablet'] || '' !== $width_decl['mobile'];

		// Width and style, tier by tier. A tier that sets no style takes the one above.
		$style_tiers = sgs_border_value_tiers( $style_raw );
		$tier_none   = sgs_border_style_none_tiers( $style_tiers );
		if ( ! $is_none ) {
			$eff            = null;
			$eff_width_decl = '';
			$prev_none      = false;
			foreach ( $tiers as $tier ) {
				$own = $style_tiers[ $tier ];
				if ( null !== $own ) {
					$eff = $own;
				}
				if ( '' !== $width_decl[ $tier ] ) {
					$eff_width_decl = $width_decl[ $tier ];
				}
				$decls = array();
				// A device that leaves `none` prints the width again: the `none` printed `border-width:0`.
				$reprint = $prev_none && ! $tier_none[ $tier ] && '' !== $eff_width_decl;
				if ( '' !== $width_decl[ $tier ] || $reprint ) {
					if ( $tier_none[ $tier ] ) {
						$decls = array( 'border-style:none', 'border-width:0' );
					} elseif ( null !== $own ) {
						$decls   = sgs_border_style_decls( $own, 'desktop' === $tier );
						$decls[] = $eff_width_decl;
					} elseif ( null === $eff || is_string( $eff ) ) {
						$decls = array( 'border-style:' . ( null === $eff ? 'solid' : sgs_border_style_keyword( $eff ) ), $eff_width_decl );
					} else {
						$decls = array( $eff_width_decl );
					}
				} elseif ( 'desktop' !== $tier && null !== $own && '' !== $eff_width_decl ) {
					$decls = $tier_none[ $tier ] ? array( 'border-style:none', 'border-width:0' ) : sgs_border_style_decls( $own, false );
				}
				$out[ $bucket[ $tier ] ] = $decls;
				$prev_none               = $tier_none[ $tier ];
			}
		}
		$facts['has_width'] = $has_width && ! $is_none;
		$facts['edge']      = $is_none ? '' : sgs_border_edge_width( $width_raw, $style_raw );
		$facts['has_ring']  = false;
		$facts_box          = is_array( $width_boxes['desktop'] ) ? $width_boxes['desktop'] : array();
		if ( is_scalar( $facts_box['top'] ?? null ) ) {
			$facts['width_top'] = sgs_css_length_value( $facts_box['top'] );
		}

		if ( $is_none ) {
			$out['rules'][] = $selector . '{border-style:none;border-width:0;}';
		} else {
			$colour_map = is_array( $options['colour'] ?? null ) ? $options['colour'] : array();
			$read       = static function ( string $slot ) use ( $colour_map, $attributes ) {
				$key = $colour_map[ $slot ] ?? '';
				return '' !== $key ? ( $attributes[ $key ] ?? null ) : null;
			};
			// The first colour a tier value holds: itself, or the first side of a box.
			$first = static function ( $value ): string {
				return is_array( $value ) ? (string) reset( $value ) : (string) $value;
			};

			$flat_tiers  = sgs_border_value_tiers( $read( 'base' ) );
			$hover_tiers = sgs_border_value_tiers( $read( 'hover' ) );
			$grad_tiers  = sgs_border_gradient_tiers( $read( 'gradient' ) );
			$hgrad_tiers = sgs_border_gradient_tiers( $read( 'hover_gradient' ) );

			$facts['paint']    = sgs_background_paint_decl( $first( $flat_tiers['desktop'] ), $grad_tiers['desktop'] );
			$facts['has_ring'] = '' !== $grad_tiers['desktop'] || '' !== $grad_tiers['tablet'] || '' !== $grad_tiers['mobile'];

			if ( ! empty( $options['colour_as_paint'] ) ) {
				// The element paints the colour itself; the border carries none.
				$null_tiers  = array_fill_keys( $tiers, null );
				$empty_tiers = array_fill_keys( $tiers, '' );
				$flat_tiers  = $null_tiers;
				$hover_tiers = $null_tiers;
				$grad_tiers  = $empty_tiers;
				$hgrad_tiers = $empty_tiers;
			}

			// The ring each device paints: its own gradient; else, when it sets a flat colour, none (the flat colour cancels
			// the ring there); else the one above.
			$ring_at = array();
			$eff_g   = '';
			foreach ( $tiers as $tier ) {
				if ( '' !== $grad_tiers[ $tier ] ) {
					$eff_g = $grad_tiers[ $tier ];
				} elseif ( null !== $flat_tiers[ $tier ] ) {
					$eff_g = '';
				}
				$ring_at[ $tier ] = '' !== $eff_g;
			}
			$any_ring  = in_array( true, $ring_at, true );
			$any_hgrad = '' !== $hgrad_tiers['desktop'] || '' !== $hgrad_tiers['tablet'] || '' !== $hgrad_tiers['mobile'];

			// Flat resting colour, on each device the ring does not cover. Once a ring has been printed for a larger device the
			// flat colour travels in the ring's rule list (it must print after the ring's `border-color:transparent`).
			$colour_default = (string) ( $options['colour_default'] ?? '' );
			$flat_after     = array();
			$ring_before    = false;
			foreach ( $tiers as $tier ) {
				if ( $ring_at[ $tier ] ) {
					$ring_before = true;
					continue;
				}
				$decls = sgs_border_colour_decls( $flat_tiers[ $tier ] );
				if ( 'desktop' === $tier && $has_width && '' !== $colour_default ) {
					if ( null === $flat_tiers['desktop'] ) {
						$decls = array( 'border-color:' . $colour_default );
					} elseif ( is_array( $flat_tiers['desktop'] ) ) {
						array_unshift( $decls, 'border-color:' . $colour_default );
					}
				}
				if ( $ring_before ) {
					$flat_after[ $tier ] = $decls;
				} else {
					$out[ $bucket[ $tier ] ] = array_merge( $out[ $bucket[ $tier ] ], $decls );
				}
			}

			// Ring width per device: each side's own width; no width at all is `ring_width` on every side.
			$widths = array( 'desktop' => sgs_border_ring_width( $width_boxes['desktop'], (string) ( $options['ring_width'] ?? '1px' ) ) );
			foreach ( array( 'tablet', 'mobile' ) as $tier ) {
				$widths[ $tier ] = sgs_border_ring_width( $width_merged[ $tier ], null );
			}

			if ( $any_ring ) {
				$hover_paints = array();
				foreach ( $tiers as $tier ) {
					$hover_paints[ $tier ] = '' !== $hgrad_tiers[ $tier ] ? $hgrad_tiers[ $tier ] : sgs_colour_value( $first( $hover_tiers[ $tier ] ) );
				}
				$ring = sgs_border_ring_tiers_css( $selector, $grad_tiers, $hover_paints, $widths, $tier_none, null, $flat_after );
				if ( '' !== $ring ) {
					$out['rules'][] = $ring;
				}
			} elseif ( $any_hgrad ) {
				$ring = sgs_border_ring_tiers_css( SGS_HOVER_NOT_TOUCH . ' ' . $selector . ':hover', $hgrad_tiers, array(), $widths, $tier_none, 'sgs_hover_media_wrap' );
				if ( '' !== $ring ) {
					$out['rules'][] = $ring;
				}
				if ( ! sgs_focus_rests_active() ) {
					$ring = sgs_border_ring_tiers_css( $selector . ':has(:focus-visible)', $hgrad_tiers, array(), $widths, $tier_none );
					if ( '' !== $ring ) {
						$out['rules'][] = $ring;
					}
				}
			}
			if ( ! $any_hgrad || $any_ring ) {
				// Flat hover colour, on each device the ring does not cover. Tablet and mobile rules take one more class of
				// specificity than the caller's desktop `hover` rule, so they win at their width whichever prints first.
				foreach ( $tiers as $tier ) {
					if ( $ring_at[ $tier ] ) {
						continue;
					}
					$decls = sgs_border_colour_decls( $hover_tiers[ $tier ] );
					if ( array() === $decls && ! empty( $flat_after[ $tier ] ) ) {
						// A flat colour cancelled the ring here: the hover colour of the nearest wider device carries on.
						$wider = 'mobile' === $tier ? array( $hover_tiers['tablet'], $hover_tiers['desktop'] ) : array( $hover_tiers['desktop'] );
						foreach ( $wider as $inherited ) {
							if ( null !== $inherited ) {
								$decls = sgs_border_colour_decls( $inherited );
								break;
							}
						}
					}
					if ( array() === $decls ) {
						continue;
					}
					if ( 'desktop' === $tier ) {
						$out['hover'] = $decls;
						$hover_colour = sgs_colour_value( $first( $hover_tiers['desktop'] ) );
					} else {
						$out['rules'][] = SGS_Breakpoints::media( $tier ) . '{' . sgs_hover_state_rules( sgs_border_tier_selector( $selector ), implode( ';', $decls ), ':focus-visible' ) . '}';
					}
				}
			}
		}

		$radius_option = $options['radius'] ?? true;
		if ( false !== $radius_option ) {
			$radius_key = is_string( $radius_option ) ? $radius_option : sgs_typography_attr( $prefix, 'BorderRadius' );
			$tiers_r    = sgs_border_radius_tiers( array( 'borderRadius' => $attributes[ $radius_key ] ?? null ) );
			if ( null !== $tiers_r['base'] ) {
				$engine = wp_style_engine_get_styles( array( 'border' => array( 'radius' => $tiers_r['base'] ) ) );
				// WordPress returns `property => value`; the QA harness stub returns
				// `property:value` strings. Both become `property:value`.
				foreach ( (array) ( $engine['declarations'] ?? array() ) as $property => $value ) {
					$out['base'][] = is_string( $property ) ? $property . ':' . $value : (string) $value;
				}
			}
			$tablet = sgs_corner_object_longhands( $tiers_r['tablet'] );
			$mobile = sgs_corner_object_longhands( $tiers_r['mobile'] );
			if ( null !== $tablet ) {
				$out['tablet'][] = $tablet;
			}
			if ( null !== $mobile ) {
				$out['mobile'][] = $mobile;
			}
		}

		if ( ! empty( $options['facts'] ) ) {
			$out['facts'] = $facts;
		}
		if ( ! empty( $options['hover_colour'] ) ) {
			$out['hover_colour'] = $hover_colour;
		}

		return $out;
	}
}
