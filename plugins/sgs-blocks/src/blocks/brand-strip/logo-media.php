<?php
/**
 * Brand strip logos through the shared media renderer (Spec 49 §8.3, §10.4).
 *
 * An item is `{source, alt, decorative, fit, focal, name, link*, _key}`. The `logo` slot reads its settings from `logo*`
 * attributes, so each item's own fields are laid over the block's (`logoFit` and the rest) and the renderer prints the
 * picture, its per-item rules under `{uid}-i{index}` and the block-level rules once, with the first item. The block's
 * Shape is the tile's shape (circle, none or square), not a mask on the picture, so it is read here and never handed on.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/media/render-item-slot.php';

if ( ! function_exists( 'sgs_brand_strip_item_file' ) ) {
	/**
	 * The file an item shows first (desktop, else tablet, else mobile): `{url}`, or null when it has none.
	 *
	 * @param array $item One `logos` entry.
	 * @return array{url:string}|null
	 */
	function sgs_brand_strip_item_file( array $item ): ?array {
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
			$entry = sgs_logo_device_entry( $item['source'] ?? null, $device );
			if ( null !== $entry ) {
				return array( 'url' => sgs_logo_entry_url( $entry ) );
			}
		}
		return null;
	}
}

if ( ! function_exists( 'sgs_brand_strip_item_key' ) ) {
	/**
	 * The key an item's `data-logo-key` carries and a scoped rule selects it by: its stable `_key` reduced to letters, digits,
	 * hyphen and underscore (so it is safe inside an attribute selector), else `idx-<position>`. Render and CSS call this one
	 * function, so a key with other characters (`brand.1`) is still matched.
	 *
	 * @param array      $logo     One `logos` entry.
	 * @param int|string $position The item's position among the entries.
	 * @return string
	 */
	function sgs_brand_strip_item_key( array $logo, $position ): string {
		$key = ! empty( $logo['_key'] ) ? (string) preg_replace( '/[^A-Za-z0-9_\-]/', '', (string) $logo['_key'] ) : '';
		return '' !== $key ? $key : 'idx-' . absint( $position );
	}
}

if ( ! function_exists( 'sgs_brand_strip_item_attrs' ) ) {
	/**
	 * The attributes the renderer reads for one item: the block's, with the item's own source, alt, decorative flag, focal
	 * point and fit laid over them (`sgs_media_item_fit()`; a logo with no fit anywhere is contained, never cropped). The block's Shape is the tile's, so it stays out.
	 *
	 * @param array $item       One `logos` entry.
	 * @param array $attributes Block attributes.
	 * @param bool  $decorative Whether the picture is hidden from assistive technology (decorative, or named by a caption).
	 * @return array
	 */
	function sgs_brand_strip_item_attrs( array $item, array $attributes, bool $decorative ): array {
		$attrs                   = sgs_media_item_slot_attrs( 'logo', $item, $attributes, 'contain' );
		$attrs['logoDecorative'] = $decorative;
		unset( $attrs['logoShape'] );
		return $attrs;
	}
}

if ( ! function_exists( 'sgs_brand_strip_item_cap' ) ) {
	/**
	 * The widest a logo draws in px, for the picture's `sizes` (0 = no cap). A tile's logo box is square, so its Max height
	 * is the width cap; a row's logo is only height-capped, so its box is as wide as Logo max width and `sizes` must not
	 * shrink it to the height.
	 *
	 * @param array $attributes Block attributes.
	 * @return int
	 */
	function sgs_brand_strip_item_cap( array $attributes ): int {
		if ( 'row' === ( $attributes['logoLayout'] ?? 'tiles' ) ) {
			return absint( $attributes['logoMaxWidth'] ?? 0 );
		}
		return absint( $attributes['maxHeight'] ?? 180 );
	}
}

if ( ! function_exists( 'sgs_brand_strip_render_logo' ) ) {
	/**
	 * Render one logo through the shared renderer.
	 *
	 * @param array  $item        One `logos` entry.
	 * @param int    $index       The item's position among the printed logos.
	 * @param array  $attributes  Block attributes.
	 * @param array  $slot        The `logo` slot.
	 * @param string $uid         Scope class the renderer's block-level rules use.
	 * @param bool   $decorative  Whether the picture is hidden from assistive technology.
	 * @param array  $columns     Columns per device, for `sizes`.
	 * @param int    $item_cap    The widest the logo draws in px, 0 for no cap (the tile layout's Max height; the row layout's Logo max width).
	 * @return array{html:string,css:string}
	 */
	function sgs_brand_strip_render_logo( array $item, int $index, array $attributes, array $slot, string $uid, bool $decorative, array $columns = array(), int $item_cap = 0 ): array {
		if ( ! class_exists( 'SGS_Media_Element' ) ) {
			return array(
				'html' => '',
				'css'  => '',
			);
		}
		$out = SGS_Media_Element::render(
			$slot,
			sgs_brand_strip_item_attrs( $item, $attributes, $decorative ),
			array(
				'uid'       => $uid,
				'block'     => 'sgs/brand-strip',
				'role'      => 'brand-strip',
				'in_editor' => defined( 'REST_REQUEST' ) && REST_REQUEST,
				'item_set'  => array(
					'index'       => $index,
					'columns'     => array() === $columns ? 0 : $columns,
					'item_cap'    => $item_cap,
					'block_rules' => 0 === $index,
				),
			)
		);
		return array(
			'html' => (string) $out['html'],
			'css'  => (string) $out['css'],
		);
	}
}

if ( ! function_exists( 'sgs_brand_strip_tile_shapes' ) ) {
	/**
	 * The tile's shape per device: `circle`, `none` (no card) or `square` (the rounded card). The block's Shape setting
	 * says it; a device with no value of its own takes the wider device's, and no value at all is `square`.
	 *
	 * @param array $attributes Block attributes.
	 * @return array<string,string>
	 */
	function sgs_brand_strip_tile_shapes( array $attributes ): array {
		$out = array();
		foreach ( sgs_media_device_values( $attributes['logoShape'] ?? null ) as $device => $value ) {
			$shape          = is_array( $value ) ? (string) ( $value['shape'] ?? '' ) : (string) $value;
			$out[ $device ] = in_array( $shape, array( 'circle', 'none' ), true ) ? $shape : 'square';
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_brand_strip_tile_border_attrs' ) ) {
	/**
	 * The attributes the tile's border assembler call reads, with the saved forms a strip carries from before the tile's
	 * border moved onto SgsBorderControl.
	 *
	 * - `tileRadius` was a bare number of pixels, 16 when never set, and `tileBorderWidth` one as well; the assembler reads a bare digit string as a spacing
	 *   preset slug and reads no scalar width at all, so a number becomes a pixel length and a one-length width becomes a
	 *   box of four sides (0 is no width).
	 * - The tile's hover colour and gradient were `itemBorderColourHover` and `itemBorderColourHoverGradient`; they stand in
	 *   until the tile's own `tileBorderColourHover` and `tileBorderColourHoverGradient` are set.
	 *
	 * @param array $attributes The block's attributes.
	 * @return array The attributes with those values in the assembler's shapes.
	 */
	function sgs_brand_strip_tile_border_attrs( array $attributes ): array {
		$out = $attributes;
		if ( ! isset( $attributes['tileRadius'] ) ) {
			$out['tileRadius'] = '16px';
		} elseif ( is_numeric( $attributes['tileRadius'] ) ) {
			$out['tileRadius'] = absint( $attributes['tileRadius'] ) . 'px';
		}
		if ( is_numeric( $attributes['tileBorderWidth'] ?? null ) ) {
			$px                     = absint( $attributes['tileBorderWidth'] );
			$out['tileBorderWidth'] = $px > 0 ? array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $px . 'px' ) : array();
		}
		foreach ( array(
			'tileBorderColourHover'         => 'itemBorderColourHover',
			'tileBorderColourHoverGradient' => 'itemBorderColourHoverGradient',
		) as $own => $legacy ) {
			if ( ! array_filter( sgs_border_value_tiers( $attributes[ $own ] ?? null ) ) && isset( $attributes[ $legacy ] ) ) {
				$out[ $own ] = $attributes[ $legacy ];
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_brand_strip_tile_shape_css' ) ) {
	/**
	 * The tile shape's rules for the tablet and mobile devices where it differs from the wider device (desktop's is the
	 * root modifier class `sgs-brand-strip--tile-{shape}`).
	 *
	 * A device that returns to a square tile prints the tile's own corner radius for that device, so `$square_radius` holds
	 * the radius declarations the border assembler resolved for each device (a device with none takes the one above).
	 *
	 * @param array  $shapes        From sgs_brand_strip_tile_shapes().
	 * @param string $root_sel      The block's scoped root selector.
	 * @param array  $square_radius Radius declarations per device: `array{desktop: string[], tablet: string[], mobile: string[]}`.
	 * @return string
	 */
	function sgs_brand_strip_tile_shape_css( array $shapes, string $root_sel, array $square_radius = array() ): string {
		$decls   = array(
			'circle' => array( 'border-radius:50%' ),
			'none'   => array( 'background-color:transparent', 'border-color:transparent', 'border-radius:0' ),
		);
		$css     = '';
		$prev    = $shapes['desktop'] ?? 'square';
		$inherit = $square_radius['desktop'] ?? array();
		foreach ( array( 'tablet', 'mobile' ) as $device ) {
			if ( ! empty( $square_radius[ $device ] ) ) {
				$inherit = $square_radius[ $device ];
			}
			$now = $shapes[ $device ] ?? $prev;
			if ( $now !== $prev ) {
				$device_decls = 'square' === $now ? $inherit : $decls[ $now ];
				if ( $device_decls ) {
					// The block's own class too: the stylesheet's circle and none rules (three classes) set a device's shape from
					// the root modifier, so a device that differs from desktop has to outrank them.
					$css .= sgs_emit_tier_decls( $root_sel . '.sgs-brand-strip .sgs-brand-strip__item', array( $device => $device_decls ) );
				}
			}
			$prev = $now;
		}
		return $css;
	}
}
