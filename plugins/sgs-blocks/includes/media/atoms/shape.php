<?php
/**
 * `shape` atom: Shape, Corners and Border (Spec 49 §7.5), PHP twin of `src/components/media/atoms/shape.js`.
 *
 * Circle, ellipse and pill are `border-radius` on the surface and keep ordinary borders. Every other shape in
 * `includes/data/icon-shapes.json` is a mask on `.sgs-media-box__mask`; while a device has one, Corners is not printed
 * there, and a slot that has a mask at any device prints no border.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/media-values.php';
require_once dirname( __DIR__, 2 ) . '/helpers-border-style.php';

if ( ! function_exists( 'sgs_media_atom_shape_entries' ) ) {
	/**
	 * Every shape of the media Shape grid in registry order, read from `includes/data/icon-shapes.json` with the
	 * editor's validation (twin: `MEDIA_SHAPES` in `src/utils/icon-shapes.js`): entries whose `surfaces` include
	 * `media`, radius entries (circle, ellipse, pill) without a path and mask entries with one.
	 *
	 * @return array<int,array{slug:string,label:string,paint:string,d:string,proportions:string,ratio:string}>
	 */
	function sgs_media_atom_shape_entries(): array {
		static $entries = null;
		if ( null !== $entries ) {
			return $entries;
		}
		$entries = array();
		$file    = dirname( __DIR__, 2 ) . '/data/icon-shapes.json';
		$json    = is_readable( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		foreach ( is_array( $json['shapes'] ?? null ) ? $json['shapes'] : array() as $entry ) {
			$slug = is_string( $entry['slug'] ?? null ) ? $entry['slug'] : '';
			if ( 1 !== preg_match( '/^[a-z][a-z0-9-]*$/', $slug ) || ! in_array( 'media', is_array( $entry['surfaces'] ?? null ) ? $entry['surfaces'] : array(), true ) ) {
				continue;
			}
			$paint = 'radius' === ( $entry['paint'] ?? '' ) ? 'radius' : 'mask';
			$path  = is_string( $entry['d'] ?? null ) ? trim( $entry['d'] ) : '';
			if ( 'mask' === $paint && 1 !== preg_match( '/^[MLHVCSQTAZmlhvcsqtaz0-9.,\s-]+$/', $path ) ) {
				continue;
			}
			$entries[] = array(
				'slug'        => $slug,
				'label'       => is_string( $entry['label'] ?? null ) ? $entry['label'] : $slug,
				'paint'       => $paint,
				'd'           => $path,
				'proportions' => 'keep' === ( $entry['proportions'] ?? '' ) ? 'keep' : 'stretch',
				'ratio'       => is_string( $entry['ratio'] ?? null ) ? $entry['ratio'] : '',
			);
		}
		return $entries;
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_registry' ) ) {
	/**
	 * The mask shapes by slug: the media entries painted as a mask.
	 *
	 * @return array<string,array{d:string,proportions:string}>
	 */
	function sgs_media_atom_shape_registry(): array {
		static $registry = null;
		if ( null !== $registry ) {
			return $registry;
		}
		$registry = array();
		foreach ( sgs_media_atom_shape_entries() as $entry ) {
			if ( 'mask' === $entry['paint'] ) {
				$registry[ $entry['slug'] ] = array(
					'd'           => $entry['d'],
					'proportions' => $entry['proportions'],
				);
			}
		}
		return $registry;
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_at' ) ) {
	/**
	 * The shape in force at a device.
	 *
	 * @param array  $attrs  Attributes.
	 * @param array  $slot   Slot.
	 * @param string $device Device.
	 * @return array{kind:string,slug:string,proportions:string} `kind` is `none`, `radius` or `mask`.
	 */
	function sgs_media_atom_shape_at( array $attrs, array $slot, string $device ): array {
		$raw   = sgs_media_resolved( $attrs, $slot, 'Shape', $device );
		$slug  = is_array( $raw ) ? ( is_string( $raw['shape'] ?? null ) ? $raw['shape'] : '' ) : ( is_string( $raw ) ? $raw : '' );
		$props = is_array( $raw ) && is_string( $raw['proportions'] ?? null ) ? $raw['proportions'] : '';
		if ( in_array( $slug, array( 'circle', 'ellipse', 'pill' ), true ) ) {
			return array(
				'kind'        => 'radius',
				'slug'        => $slug,
				'proportions' => 'stretch',
			);
		}
		$registry = sgs_media_atom_shape_registry();
		if ( isset( $registry[ $slug ] ) ) {
			return array(
				'kind'        => 'mask',
				'slug'        => $slug,
				'proportions' => in_array( $props, array( 'keep', 'stretch' ), true ) ? $props : $registry[ $slug ]['proportions'],
			);
		}
		return array(
			'kind'        => 'none',
			'slug'        => '',
			'proportions' => 'stretch',
		);
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_radius' ) ) {
	/**
	 * The corner radius a radius-drawn shape (circle, ellipse, pill) gives one device, or '' for a mask or no shape.
	 *
	 * @param array  $attrs  Attributes.
	 * @param array  $slot   The slot.
	 * @param string $device Device.
	 * @return string
	 */
	function sgs_media_atom_shape_radius( array $attrs, array $slot, string $device ): string {
		$shape = sgs_media_atom_shape_at( $attrs, $slot, $device );
		$radii = array(
			'circle'  => '50%',
			'ellipse' => '50%',
			'pill'    => '9999px',
		);
		return 'radius' === $shape['kind'] ? $radii[ $shape['slug'] ] : '';
	}
}

if ( ! function_exists( 'sgs_media_shape_has_mask' ) ) {
	/**
	 * Whether any device of the slot has a mask shape (so the mask layer is printed).
	 *
	 * @param array $attrs Attributes.
	 * @param array $slot  Slot.
	 * @return bool
	 */
	function sgs_media_shape_has_mask( array $attrs, array $slot ): bool {
		foreach ( sgs_media_devices() as $device ) {
			if ( 'mask' === sgs_media_atom_shape_at( $attrs, $slot, $device )['kind'] ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_mask_css' ) ) {
	/**
	 * The mask declarations of a shape, plain and `-webkit-` prefixed.
	 *
	 * @param array $shape Result of sgs_media_atom_shape_at().
	 * @return array<string,string>
	 */
	function sgs_media_atom_shape_mask_css( array $shape ): array {
		if ( 'mask' !== $shape['kind'] ) {
			return array(
				'mask-image'         => 'none',
				'-webkit-mask-image' => 'none',
			);
		}
		$d    = sgs_media_atom_shape_registry()[ $shape['slug'] ]['d'];
		$keep = 'keep' === $shape['proportions'];
		$svg  = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"' . ( $keep ? '' : ' preserveAspectRatio="none"' ) . '><path d="' . $d . '"/></svg>';
		$url  = 'url("data:image/svg+xml,' . rawurlencode( $svg ) . '")';
		$size = $keep ? 'contain' : '100% 100%';
		return array(
			'mask-image'            => $url,
			'-webkit-mask-image'    => $url,
			'mask-repeat'           => 'no-repeat',
			'-webkit-mask-repeat'   => 'no-repeat',
			'mask-position'         => 'center',
			'-webkit-mask-position' => 'center',
			'mask-size'             => $size,
			'-webkit-mask-size'     => $size,
		);
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_emit' ) ) {
	/**
	 * C3 emitter: radius shapes and corners on the surface, the mask on the mask layer, the border on the surface (through `sgs_border_element_decls()`).
	 *
	 * @param array  $slot   Slot.
	 * @param array  $attrs  Attributes.
	 * @param string $uid    Scope class, without the dot.
	 * @param bool   $helper Whether the helper is printed.
	 * @return string
	 */
	function sgs_media_atom_shape_emit( array $slot, array $attrs, string $uid, bool $helper ): string {
		$has_mask  = sgs_media_shape_has_mask( $attrs, $slot );
		$nodes     = sgs_media_nodes( $slot, $uid, $helper, $has_mask );
		$rules     = array();
		$hover     = array();
		$corners   = array();
		$prev      = '';
		$prev_radius = '';
		foreach ( sgs_media_devices() as $device ) {
			$shape = sgs_media_atom_shape_at( $attrs, $slot, $device );
			$now   = 'mask' === $shape['kind'] ? 'mask:' . $shape['slug'] . ':' . $shape['proportions'] : 'none';
			if ( $now !== $prev && ( 'none' !== $now || '' !== $prev ) ) {
				foreach ( sgs_media_atom_shape_mask_css( $shape ) as $prop => $value ) {
					sgs_media_add( $rules, $nodes['mask'], $device, $prop, $value );
				}
			}
			$prev = $now;
			$radius = sgs_media_atom_shape_radius( $attrs, $slot, $device );
			if ( '' !== $radius ) {
				if ( $radius !== $prev_radius ) {
					sgs_media_add( $rules, $nodes['surface'], $device, 'border-radius', $radius );
				}
			} elseif ( 'none' === $shape['kind'] ) {
				// The corners the slot sets print through the assembler below; leaving a shape resets them first.
				if ( '' !== $prev_radius ) {
					sgs_media_add( $rules, $nodes['surface'], $device, 'border-radius', '0' );
				}
				$own = sgs_media_own( $attrs, $slot, 'Radius', $device );
				if ( is_array( $own ) ) {
					$corners[ $device ] = $own;
				}
			} elseif ( '' !== $prev_radius ) {
				sgs_media_add( $rules, $nodes['surface'], $device, 'border-radius', '0' );
			}
			$prev_radius = $radius;
		}
		$extra = '';
		sgs_media_atom_shape_border( $rules, $hover, $extra, $attrs, $slot, $nodes['surface'], ! $has_mask, $corners );
		return sgs_media_rules_css( $rules, $hover ) . $extra;
	}
}

if ( ! function_exists( 'sgs_media_border_leaves' ) ) {
	/**
	 * A border value (a string, a per-side box or a per-device object of either) with each leaf run through a checker.
	 * A leaf the checker refuses ('') is dropped, so the assembler never sees a refused value.
	 *
	 * @param mixed    $raw   Stored value.
	 * @param callable $check Leaf checker: raw leaf => printed leaf, '' for refused.
	 * @return mixed A string, an array, or null when nothing is left.
	 */
	function sgs_media_border_leaves( $raw, callable $check ) {
		if ( ! is_array( $raw ) ) {
			$leaf = $check( $raw );
			return '' === $leaf ? null : $leaf;
		}
		$out = array();
		foreach ( $raw as $key => $value ) {
			$next = sgs_media_border_leaves( $value, $check );
			if ( null !== $next && array() !== $next ) {
				$out[ $key ] = $next;
			}
		}
		return array() === $out ? null : $out;
	}
}

if ( ! function_exists( 'sgs_media_border_has_width' ) ) {
	/**
	 * Whether a border width (a box, or a per-device object of boxes) holds a side above zero.
	 *
	 * @param mixed $raw Checked width value.
	 * @return bool
	 */
	function sgs_media_border_has_width( $raw ): bool {
		if ( ! is_array( $raw ) ) {
			return is_string( $raw ) && 0.0 !== (float) $raw;
		}
		foreach ( $raw as $value ) {
			if ( sgs_media_border_has_width( $value ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_border' ) ) {
	/**
	 * Add the border and the corners through the shared assembler: widths per side and per device, a style (solid unless set), a
	 * colour with its hover colour and a gradient ring with its hover gradient, and the corners the slot sets at devices that
	 * have no shape. A slot with no width above zero prints no border, except that a colour saved with no width at all
	 * is printed alone; one with a mask prints none.
	 *
	 * @param array  $rules    Rule set, by reference.
	 * @param array  $hover    Hover list, by reference.
	 * @param string $extra    Complete rules the assembler prints on their own (the gradient ring, a style of none), by reference.
	 * @param array  $attrs    Attributes.
	 * @param array  $slot     Slot.
	 * @param string $selector Surface selector.
	 * @param bool   $border   Whether the slot may print a border (it has no mask).
	 * @param array  $corners  Corner box by device, for the devices that have no shape.
	 */
	function sgs_media_atom_shape_border( array &$rules, array &$hover, string &$extra, array $attrs, array $slot, string $selector, bool $border, array $corners ): void {
		$raw = static function ( string $base ) use ( $attrs, $slot ) {
			return $attrs[ sgs_media_key( $slot, $base ) ] ?? null;
		};
		$width = $border ? sgs_media_border_leaves( $raw( 'BorderWidth' ), static fn( $v ): string => sgs_media_px( $v, 40.0 ) ) : null;
		$paint = sgs_media_border_has_width( $width );
		$width = $paint ? $width : null;
		$read  = static function ( string $base, callable $check ) use ( $raw, $paint ) {
			return $paint ? sgs_media_border_leaves( $raw( $base ), $check ) : null;
		};
		// A colour with no width saved at all, not even zero.
		$alone    = $border && in_array( $raw( 'BorderWidth' ), array( null, '', array() ), true );
		$colour   = static fn( $v ): string => sgs_media_colour( $v );
		$gradient = static fn( $v ): string => sgs_media_gradient( $v );
		$radius   = array();
		foreach ( $corners as $device => $box ) {
			$radius[ $device ] = sgs_media_border_leaves( $box, static fn( $v ): string => sgs_media_px( $v ) );
		}
		$border = sgs_border_element_decls(
			array(
				'borderWidth'               => $width,
				'borderStyle'               => $paint ? $raw( 'BorderStyle' ) : null,
				// A colour saved on its own is printed as the colour alone: a line the block draws itself takes it.
				'borderColour'              => $alone || $paint ? sgs_media_border_leaves( $raw( 'BorderColour' ), $colour ) : null,
				'borderColourHover'         => $alone || $paint ? sgs_media_border_leaves( $raw( 'BorderColourHover' ), $colour ) : null,
				'borderColourGradient'      => $read( 'BorderColourGradient', $gradient ),
				'borderColourHoverGradient' => $read( 'BorderColourHoverGradient', $gradient ),
				'borderRadius'              => array_filter( $radius ),
			),
			'',
			$selector,
			array(
				'colour' => array(
					'base'           => 'borderColour',
					'hover'          => 'borderColourHover',
					'gradient'       => 'borderColourGradient',
					'hover_gradient' => 'borderColourHoverGradient',
				),
			)
		);
		$split = static function ( string $decl ): array {
			$at = strpos( $decl, ':' );
			return array( substr( $decl, 0, $at ), substr( $decl, $at + 1 ) );
		};
		foreach ( array(
			'base'   => 'desktop',
			'tablet' => 'tablet',
			'mobile' => 'mobile',
		) as $bucket => $device ) {
			foreach ( $border[ $bucket ] as $decl ) {
				list( $prop, $value ) = $split( $decl );
				sgs_media_add( $rules, $selector, $device, $prop, $value );
			}
		}
		$decls = array();
		foreach ( $border['hover'] as $decl ) {
			list( $prop, $value ) = $split( $decl );
			$decls[ $prop ]       = $value;
		}
		if ( array() !== $decls ) {
			ksort( $decls );
			$hover[] = array( $selector . ':hover', $selector, $decls );
		}
		$extra .= implode( '', $border['rules'] );
	}
}

if ( ! function_exists( 'sgs_media_atom_shape_disclosure' ) ) {
	/**
	 * C4 rule: Corners are omitted with a mask, circle, ellipse or pill; border settings are omitted with a mask, and
	 * style and colour wait for a width.
	 *
	 * @param array  $attrs  Attributes.
	 * @param string $device Device.
	 * @param string $prefix Slot prefix.
	 * @return array<string,array{state:string,hiddenReason:?string}> By base.
	 */
	function sgs_media_atom_shape_disclosure( array $attrs, string $device = 'desktop', string $prefix = '' ): array {
		$slot        = array( 'prefix' => $prefix );
		$shape       = sgs_media_atom_shape_at( $attrs, $slot, $device );
		$mask        = 'mask' === $shape['kind'];
		$shown       = array(
			'state'        => 'shown',
			'hiddenReason' => null,
		);
		$omit_border = array(
			'state'        => 'omitted',
			'hiddenReason' => __( 'Borders are not available on this shape. Choose Circle, Ellipse or Pill to keep a border.', 'sgs-blocks' ),
		);
		$widths      = sgs_media_scalar( $attrs, $slot, 'BorderWidth' );
		$has_width   = false;
		foreach ( is_array( $widths ) ? $widths : array() as $w ) {
			$has_width = $has_width || ( is_numeric( $w ) && (float) $w > 0 );
		}
		$wait  = array(
			'state'        => 'disabled',
			'hiddenReason' => __( 'Set a border width first.', 'sgs-blocks' ),
		);
		$after = $has_width ? $shown : $wait;
		return array(
			'Shape'        => $shown,
			'Radius'       => 'none' === $shape['kind'] ? $shown : array(
				'state'        => 'omitted',
				'hiddenReason' => __( 'Corners follow the shape.', 'sgs-blocks' ),
			),
			'BorderWidth'  => $mask ? $omit_border : $shown,
			'BorderStyle'  => $mask ? $omit_border : $after,
			'BorderColour' => $mask ? $omit_border : $after,
		);
	}
}
