<?php
/**
 * Sgs/buybox: the sticker printed over the main photo.
 *
 * A short phrase ("baked with love") on a corner of the main photo. It prints inside the photo box
 * (`.product-card__media`) in the gallery column, so it stays on the photo while the pinned gallery
 * column scrolls with the page. Off until galleryStickerText is set, or, with galleryStickerSource "product", until the
 * product has its own card badge. One markup builder and one
 * scoped-CSS builder; the look comes from the block's own settings through the shared emitters
 * (colours, border, padding, typography), with the stylesheet holding only layout defaults.
 *
 * A second label of the same kind sits on the photo as the photo tag (settings under the galleryTag prefix, class
 * sgs-buybox__gallery-tag): a draft that draws a pill badge in one corner and a tilted tag in another has a place for each.
 * Both go through the same builders, named by the settings prefix.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/border-parts.php';

if ( ! function_exists( 'sgs_buybox_gallery_sticker_text' ) ) {
	/**
	 * The sticker's text, '' when the sticker is off.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $key        Settings prefix: gallerySticker or galleryTag.
	 * @return string Plain text.
	 */
	function sgs_buybox_gallery_sticker_text( array $attributes, string $key = 'gallerySticker' ): string {
		return sanitize_text_field( (string) ( $attributes[ $key . 'Text' ] ?? '' ) );
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_sticker_from_product' ) ) {
	/**
	 * The render-time attributes with the sticker's words taken from the product when galleryStickerSource is
	 * "product": the product's own card badge, read by the product card's reader
	 * (includes/product-card-per-product.php::sgs_product_card_per_product_read, the `_sgs_card_badge` meta), so one
	 * buy box in the product template shows each product's own badge. A product with none shows no sticker. "typed"
	 * (the default) leaves the attributes as they are.
	 *
	 * @param array $attributes Block attributes.
	 * @param int   $product_id The product the buy box shows.
	 * @return array Attributes.
	 */
	function sgs_buybox_gallery_sticker_from_product( array $attributes, int $product_id ): array {
		if ( 'product' !== ( $attributes['galleryStickerSource'] ?? 'typed' ) ) {
			return $attributes;
		}
		require_once dirname( __DIR__, 3 ) . '/includes/product-card-per-product.php';
		$attributes['galleryStickerText'] = sgs_product_card_per_product_read( $product_id, array() )['badge'];
		return $attributes;
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_sticker_position' ) ) {
	/**
	 * The corner the sticker sits on.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $key        Settings prefix: gallerySticker or galleryTag.
	 * @return string One of top-left, top-right, bottom-left, bottom-right.
	 */
	function sgs_buybox_gallery_sticker_position( array $attributes, string $key = 'gallerySticker' ): string {
		$position = (string) ( $attributes[ $key . 'Position' ] ?? 'bottom-right' );
		return in_array( $position, array( 'top-left', 'top-right', 'bottom-left', 'bottom-right' ), true ) ? $position : 'bottom-right';
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_sticker_class' ) ) {
	/**
	 * The class of a photo label: the sticker's or the photo tag's.
	 *
	 * @param string $key Settings prefix: gallerySticker or galleryTag.
	 * @return string Class name.
	 */
	function sgs_buybox_gallery_sticker_class( string $key ): string {
		return 'galleryTag' === $key ? 'sgs-buybox__gallery-tag' : 'sgs-buybox__gallery-sticker';
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_sticker_html' ) ) {
	/**
	 * The sticker's markup, '' when the sticker is off. Decorative by default (hidden from assistive technology);
	 * galleryStickerDecorative off lets a screen reader read the text.
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $key        Settings prefix: gallerySticker or galleryTag.
	 * @return string HTML.
	 */
	function sgs_buybox_gallery_sticker_html( array $attributes, string $key = 'gallerySticker' ): string {
		$text = sgs_buybox_gallery_sticker_text( $attributes, $key );
		if ( '' === $text ) {
			return '';
		}
		$base    = sgs_buybox_gallery_sticker_class( $key );
		$classes = $base . ' ' . $base . '--' . sgs_buybox_gallery_sticker_position( $attributes, $key );
		$hidden  = ( $attributes[ $key . 'Decorative' ] ?? true ) ? ' aria-hidden="true"' : '';
		return '<span class="' . esc_attr( $classes ) . '"' . $hidden . '>' . esc_html( $text ) . '</span>';
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_sticker_css' ) ) {
	/**
	 * The sticker's scoped CSS: fill, text colour, border, corner shape, rotation, offsets, padding and typography.
	 * Empty when the sticker is off, and every unset setting prints nothing (the stylesheet's defaults stand).
	 *
	 * @param array    $attributes  Block attributes.
	 * @param string   $root_sel    The block's scoped root selector.
	 * @param string[] $object_keys Object-typed attribute keys of the block (sgs_object_attr_keys()).
	 * @return string CSS rules.
	 */
	function sgs_buybox_gallery_sticker_css( array $attributes, string $root_sel, array $object_keys ): string {
		if ( '' === sgs_buybox_gallery_sticker_text( $attributes ) ) {
			return '';
		}
		$sticker_sel = $root_sel . ' .sgs-buybox__gallery-sticker';
		$decls       = array();

		$fill = sgs_colour_value( (string) ( $attributes['galleryStickerBackgroundColour'] ?? '' ) );
		if ( '' !== $fill ) {
			$decls[] = 'background:' . $fill;
		}
		$ink = sgs_colour_value( (string) ( $attributes['galleryStickerTextColour'] ?? '' ) );
		if ( '' !== $ink ) {
			$decls[] = 'color:' . $ink;
		}

		// The pill and tag shapes draw their own outline; only the rounded shape takes the radius setting.
		$shape = (string) ( $attributes['galleryStickerShape'] ?? 'rounded' );
		if ( 'pill' === $shape ) {
			$decls[] = 'border-radius:999px';
		} elseif ( 'tag' === $shape ) {
			$decls[] = 'clip-path:polygon(0 0,100% 0,88% 50%,100% 100%,0 100%)';
		}

		$rotation = (float) ( $attributes['galleryStickerRotation'] ?? 0 );
		if ( 0.0 !== $rotation ) {
			$rotation = max( -180.0, min( 180.0, $rotation ) );
			$decls[]  = 'transform:rotate(' . rtrim( rtrim( number_format( $rotation, 2, '.', '' ), '0' ), '.' ) . 'deg)';
		}

		$position = sgs_buybox_gallery_sticker_position( $attributes );
		$offset_y = sgs_css_length_value( (string) ( $attributes['galleryStickerOffsetY'] ?? '' ) );
		$offset_x = sgs_css_length_value( (string) ( $attributes['galleryStickerOffsetX'] ?? '' ) );
		if ( '' !== $offset_y ) {
			$decls[] = ( str_starts_with( $position, 'top' ) ? 'top:' : 'bottom:' ) . $offset_y;
		}
		if ( '' !== $offset_x ) {
			$decls[] = ( str_ends_with( $position, 'left' ) ? 'left:' : 'right:' ) . $offset_x;
		}

		$border = sgs_border_element_decls(
			$attributes,
			'gallerySticker',
			$sticker_sel,
			array(
				'colour' => array(
					'base'  => 'galleryStickerBorderColour',
					'hover' => 'galleryStickerBorderColourHover',
				),
				'radius' => ( 'pill' === $shape || 'tag' === $shape ) ? false : 'galleryStickerRadius',
			)
		);
		$decls  = array_merge( $border['base'], $decls );
		$css    = '';
		if ( ! empty( $decls ) ) {
			$css .= $sticker_sel . '{' . implode( ';', $decls ) . ';}';
		}
		$css .= implode( '', sgs_buybox_border_tail( array_merge( $border, array( 'base' => array() ) ), $sticker_sel ) );
		$css .= sgs_label_box_css_rule(
			array( 'padding' => is_array( $attributes['galleryStickerPadding'] ?? null ) ? $attributes['galleryStickerPadding'] : array() ),
			$sticker_sel
		);
		$css .= sgs_typography_css_rule( $attributes, 'gallerySticker', $sticker_sel, '', false, false, $object_keys );
		return $css;
	}
}

if ( ! function_exists( 'sgs_buybox_gallery_tag_css' ) ) {
	/**
	 * The photo tag's scoped CSS (the sticker's twin, under the galleryTag prefix): fill, text colour, border, corner shape, rotation, offsets, padding and typography.
	 * Empty when the tag is off, and every unset setting prints nothing (the stylesheet's defaults stand).
	 *
	 * @param array    $attributes  Block attributes.
	 * @param string   $root_sel    The block's scoped root selector.
	 * @param string[] $object_keys Object-typed attribute keys of the block (sgs_object_attr_keys()).
	 * @return string CSS rules.
	 */
	function sgs_buybox_gallery_tag_css( array $attributes, string $root_sel, array $object_keys ): string {
		if ( '' === sgs_buybox_gallery_sticker_text( $attributes, 'galleryTag' ) ) {
			return '';
		}
		$tag_sel = $root_sel . ' .sgs-buybox__gallery-tag';
		$decls   = array();

		$fill = sgs_colour_value( (string) ( $attributes['galleryTagBackgroundColour'] ?? '' ) );
		if ( '' !== $fill ) {
			$decls[] = 'background:' . $fill;
		}
		$ink = sgs_colour_value( (string) ( $attributes['galleryTagTextColour'] ?? '' ) );
		if ( '' !== $ink ) {
			$decls[] = 'color:' . $ink;
		}

		// The pill and tag shapes draw their own outline; only the rounded shape takes the radius setting.
		$shape = (string) ( $attributes['galleryTagShape'] ?? 'rounded' );
		if ( 'pill' === $shape ) {
			$decls[] = 'border-radius:999px';
		} elseif ( 'tag' === $shape ) {
			$decls[] = 'clip-path:polygon(0 0,100% 0,88% 50%,100% 100%,0 100%)';
		}

		$rotation = (float) ( $attributes['galleryTagRotation'] ?? 0 );
		if ( 0.0 !== $rotation ) {
			$rotation = max( -180.0, min( 180.0, $rotation ) );
			$decls[]  = 'transform:rotate(' . rtrim( rtrim( number_format( $rotation, 2, '.', '' ), '0' ), '.' ) . 'deg)';
		}

		$position = sgs_buybox_gallery_sticker_position( $attributes, 'galleryTag' );
		$offset_y = sgs_css_length_value( (string) ( $attributes['galleryTagOffsetY'] ?? '' ) );
		$offset_x = sgs_css_length_value( (string) ( $attributes['galleryTagOffsetX'] ?? '' ) );
		if ( '' !== $offset_y ) {
			$decls[] = ( str_starts_with( $position, 'top' ) ? 'top:' : 'bottom:' ) . $offset_y;
		}
		if ( '' !== $offset_x ) {
			$decls[] = ( str_ends_with( $position, 'left' ) ? 'left:' : 'right:' ) . $offset_x;
		}

		$border = sgs_border_element_decls(
			$attributes,
			'galleryTag',
			$tag_sel,
			array(
				'colour' => array(
					'base'  => 'galleryTagBorderColour',
					'hover' => 'galleryTagBorderColourHover',
				),
				'radius' => ( 'pill' === $shape || 'tag' === $shape ) ? false : 'galleryTagRadius',
			)
		);
		$decls  = array_merge( $border['base'], $decls );
		$css    = '';
		if ( ! empty( $decls ) ) {
			$css .= $tag_sel . '{' . implode( ';', $decls ) . ';}';
		}
		$css .= implode( '', sgs_buybox_border_tail( array_merge( $border, array( 'base' => array() ) ), $tag_sel ) );
		$css .= sgs_label_box_css_rule(
			array( 'padding' => is_array( $attributes['galleryTagPadding'] ?? null ) ? $attributes['galleryTagPadding'] : array() ),
			$tag_sel
		);
		$css .= sgs_typography_css_rule( $attributes, 'galleryTag', $tag_sel, '', false, false, $object_keys );
		return $css;
	}
}
