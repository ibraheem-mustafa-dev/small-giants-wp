<?php
/**
 * Product card and buybox media: each picture goes through the shared renderer (Spec 49 §7, §10.4).
 *
 * Both blocks print a main picture, a thumbnail strip and (card) a brand logo or (buybox) a configurator preview. Each
 * is one slot: `image`/`main`, `thumb` and `logo`/`preview`. The slot's settings are the block's `{prefix}*`
 * attributes; this file turns a product's picture into the slot's `{prefix}Source`, calls
 * `SGS_Media_Element::render()` once, and adds what the card's colour swap needs on the picture.
 *
 * A swappable picture (the main one, on a product with options) carries `data-wp-bind--src`, `--alt` and `--srcset`
 * and prints one file for every device: a `<picture>` source would outrank the `src` the swap writes.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-image-dimensions.php';
require_once __DIR__ . '/media/render-chrome.php';

if ( ! function_exists( 'sgs_pcm_slot' ) ) {
	/**
	 * A slot of the product card or buybox: images only. `image`, `logo` and `preview` hold one picture per block
	 * (content context); `main` and `thumb` are item slots whose pictures come from the product.
	 *
	 * @param string $prefix Slot prefix (`image`, `thumb`, `logo`, `main`, `preview`).
	 * @return array{prefix:string,kinds:string[],context:string}
	 */
	function sgs_pcm_slot( string $prefix ): array {
		return array(
			'prefix'  => $prefix,
			'kinds'   => array( 'image' ),
			'context' => in_array( $prefix, array( 'image', 'logo', 'preview' ), true ) ? 'content' : 'item',
		);
	}
}

if ( ! function_exists( 'sgs_pcm_source' ) ) {
	/**
	 * A picture's Source object, one file for every device.
	 *
	 * An attachment id is enough (the renderer reads its size). A file with no id carries its own width and height,
	 * read from the file when the caller has none; a file whose size cannot be read prints nothing (FR-49-16).
	 *
	 * @param string $url    File address.
	 * @param int    $width  Pixel width, 0 when unknown.
	 * @param int    $height Pixel height, 0 when unknown.
	 * @param int    $id     Attachment id, 0 when none.
	 * @param string $size   The registered image size `$url` is (with an id: the attachment prints at that size and its
	 *                       srcset, so a cropped copy keeps its shape); '' prints the full size.
	 * @return array|null `{desktop:{kind,id,url,width,height[,size]}}`, or null when there is no file.
	 */
	function sgs_pcm_source( string $url, int $width = 0, int $height = 0, int $id = 0, string $size = '' ): ?array {
		$url = trim( $url );
		if ( '' === $url && $id <= 0 ) {
			return null;
		}
		if ( $id <= 0 && ( $width <= 0 || $height <= 0 ) ) {
			$size = '' !== $url ? sgs_image_intrinsic_size( $url ) : null;
			if ( null === $size ) {
				return null;
			}
			list( $width, $height ) = $size;
		}
		$file = array(
			'kind'   => 'image',
			'id'     => max( 0, $id ),
			'url'    => $url,
			'width'  => max( 0, $width ),
			'height' => max( 0, $height ),
		);
		if ( $id > 0 && '' !== $size ) {
			$file['size'] = $size;
		}
		return array( 'desktop' => $file );
	}
}

if ( ! function_exists( 'sgs_pcm_has_file' ) ) {
	/**
	 * Whether a Source object holds a file at any device.
	 *
	 * @param mixed $source A stored Source.
	 * @return bool
	 */
	function sgs_pcm_has_file( $source ): bool {
		if ( ! is_array( $source ) ) {
			return false;
		}
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
			$entry = $source[ $device ] ?? null;
			if ( is_array( $entry ) && ( ! empty( $entry['id'] ) || '' !== trim( (string) ( $entry['url'] ?? '' ) ) ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_pcm_first_url' ) ) {
	/**
	 * The address of the file a Source shows on desktop (or the first device that has one); '' when none.
	 *
	 * @param mixed $source A stored Source.
	 * @return string
	 */
	function sgs_pcm_first_url( $source ): string {
		if ( ! is_array( $source ) ) {
			return '';
		}
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
			$entry = $source[ $device ] ?? null;
			if ( ! is_array( $entry ) ) {
				continue;
			}
			$url = trim( (string) ( $entry['url'] ?? '' ) );
			$id  = absint( $entry['id'] ?? 0 );
			if ( '' === $url && $id > 0 && function_exists( 'wp_get_attachment_url' ) ) {
				$url = (string) wp_get_attachment_url( $id );
			}
			if ( '' !== $url ) {
				return $url;
			}
		}
		return '';
	}
}

if ( ! function_exists( 'sgs_pcm_sized' ) ) {
	/**
	 * Whether a slot's Ratio or Height sizes the picture itself (so the card's fixed-height box steps aside).
	 *
	 * A Height of Fill leaves the box as the size: the picture fills it.
	 *
	 * @param array  $attrs  Block attributes.
	 * @param string $prefix Slot prefix.
	 * @return bool
	 */
	function sgs_pcm_sized( array $attrs, string $prefix ): bool {
		$sized = static function ( $value ): bool {
			return is_string( $value ) && '' !== trim( $value ) && ! in_array( trim( $value ), array( 'fill', 'auto', 'natural' ), true );
		};
		foreach ( array( 'Ratio', 'Height' ) as $base ) {
			if ( function_exists( 'sgs_media_any_value' ) && sgs_media_any_value( $attrs[ sgs_media_element_attr( $prefix, $base ) ] ?? null, $sized ) ) {
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'sgs_pcm_srcset' ) ) {
	/**
	 * The `srcset` the renderer printed on the first picture, or '' when it printed none.
	 *
	 * @param string $html The renderer's markup.
	 * @return string
	 */
	function sgs_pcm_srcset( string $html ): string {
		return preg_match( '/<img\b[^>]*\ssrcset="([^"]*)"/i', $html, $m ) ? html_entity_decode( $m[1], ENT_QUOTES ) : '';
	}
}

if ( ! function_exists( 'sgs_pcm_src' ) ) {
	/**
	 * The `src` the renderer printed on the first picture, or '' when it printed none.
	 *
	 * `\ssrc` does not match the `data-wp-bind--src` binding the swap adds, so this reads the real attribute.
	 *
	 * @param string $html The renderer's markup.
	 * @return string
	 */
	function sgs_pcm_src( string $html ): string {
		return preg_match( '/<img\b[^>]*\ssrc="([^"]*)"/i', $html, $m ) ? html_entity_decode( $m[1], ENT_QUOTES ) : '';
	}
}

if ( ! function_exists( 'sgs_pcm_card_images' ) ) {
	/**
	 * The sharp `src` and `srcset` of every photo a card's options can show, keyed by the photo's thumbnail address.
	 *
	 * The manifest's `images` map holds each photo's `src` and `srcset` once, keyed by attachment id. A card's seeded
	 * context carries no id (it would add bytes to a context under a 24 KB cap), so the card's map is keyed by the
	 * thumbnail address the seeded options do carry (`imageUrl`, and a gallery entry's `url`). A photo shared by
	 * several options is stored once. Only photos the swap can write are kept: each option's own photo, the default
	 * gallery, and the gallery of an option that has two or more photos (a shorter gallery is not seeded). A photo
	 * with no file in the map is left out: its option swaps to its thumbnail, as before.
	 *
	 * @param array $combos  The manifest's combos (with `imageId` and gallery ids).
	 * @param array $gallery The default combo's gallery (with ids).
	 * @param array $images  The manifest's `images` map: id => { src, srcset, w, h }.
	 * @return array<string,array{src:string,srcset:string}> thumbnail address => pair; empty when no photo qualifies.
	 */
	function sgs_pcm_card_images( array $combos, array $gallery, array $images ): array {
		$pairs = array(); // [ thumbnail address, attachment id ].
		foreach ( $combos as $combo ) {
			if ( ! is_array( $combo ) ) {
				continue;
			}
			$pairs[] = array( (string) ( $combo['imageUrl'] ?? '' ), (int) ( $combo['imageId'] ?? 0 ) );
			$items   = (array) ( $combo['gallery'] ?? array() );
			if ( count( $items ) >= 2 ) {
				foreach ( $items as $item ) {
					$pairs[] = is_array( $item ) ? array( (string) ( $item['url'] ?? '' ), (int) ( $item['id'] ?? 0 ) ) : array( '', 0 );
				}
			}
		}
		foreach ( $gallery as $item ) {
			$pairs[] = is_array( $item ) ? array( (string) ( $item['url'] ?? '' ), (int) ( $item['id'] ?? 0 ) ) : array( '', 0 );
		}
		$out = array();
		foreach ( $pairs as list( $url, $id ) ) {
			if ( '' !== $url && $id > 0 && ! isset( $out[ $url ] ) && ! empty( $images[ $id ]['src'] ) ) {
				$out[ $url ] = array(
					'src'    => (string) $images[ $id ]['src'],
					'srcset' => (string) ( $images[ $id ]['srcset'] ?? '' ),
				);
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_pcm_images_script' ) ) {
	/**
	 * The card's photo map as an inert JSON script (read by product-card/photo-source.js on a swap).
	 *
	 * It sits beside the seeded context, outside the context's 24 KB cap. Same JSON flags as the buy box's map.
	 *
	 * @param array $images thumbnail address => { src, srcset } from `sgs_pcm_card_images()`.
	 * @return string The script element, '' when the map is empty.
	 */
	function sgs_pcm_images_script( array $images ): string {
		if ( empty( $images ) ) {
			return '';
		}
		$json = wp_json_encode( $images, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_SLASHES );
		return false === $json ? '' : '<script type="application/json" class="sgs-photo-images">' . $json . '</script>';
	}
}

if ( ! function_exists( 'sgs_pcm_bind' ) ) {
	/**
	 * Put the colour swap's bindings on the picture. `srcset` is bound too: the swap writes `src`, and a `srcset` left in
	 * place would outrank it, so the swap empties `context.imageSrcset`.
	 *
	 * @param string $html The renderer's markup.
	 * @return string
	 */
	function sgs_pcm_bind( string $html ): string {
		return (string) preg_replace(
			'/<img\b/i',
			'<img data-wp-bind--src="context.imageSrc" data-wp-bind--alt="context.imageAlt" data-wp-bind--srcset="context.imageSrcset"',
			$html,
			1
		);
	}
}

if ( ! function_exists( 'sgs_pcm_render' ) ) {
	/**
	 * Render one slot's picture.
	 *
	 * `$opts`: `source` (a Source laid over the block's own `{prefix}Source`; null keeps the block's), `alt`,
	 * `decorative`, `class` (on the outermost printed element), `block` (`sgs/product-card` or `sgs/buybox`), `hidden`
	 * (inside a hidden surface: lazy, claims nothing), `role`, `bind` (carry the colour swap's bindings), `desktop_only`, `avail` (per-device width models of the column the picture sits in, when narrower than the block's box), `frame_ratio` (the `w / h` shape of the frame the block's stylesheet draws the picture in, so a cover crop asks for a file wide enough; see sgs_media_render_slot).
	 *
	 * @param string $prefix Slot prefix.
	 * @param array  $attrs  Block attributes.
	 * @param string $uid    Scope class, without the dot.
	 * @param array  $opts   Options.
	 * @return array{html:string,css:string}
	 */
	function sgs_pcm_render( string $prefix, array $attrs, string $uid, array $opts = array() ): array {
		$empty = array(
			'html' => '',
			'css'  => '',
		);
		if ( ! class_exists( 'SGS_Media_Element' ) ) {
			return $empty;
		}
		if ( array_key_exists( 'source', $opts ) && null !== $opts['source'] ) {
			$attrs[ $prefix . 'Source' ] = $opts['source'];
		}
		if ( ! empty( $opts['bind'] ) ) {
			$source = $attrs[ $prefix . 'Source' ] ?? null;
			if ( is_array( $source ) ) {
				$resolved = function_exists( 'sgs_media_device_values' ) ? sgs_media_device_values( $source ) : $source;
				$first    = is_array( $resolved['desktop'] ?? null ) ? $resolved['desktop'] : null;
				$attrs[ $prefix . 'Source' ] = null === $first ? $source : array( 'desktop' => $first );
			}
		}
		if ( isset( $opts['alt'] ) ) {
			$attrs[ $prefix . 'Alt' ] = (string) $opts['alt'];
		}
		if ( isset( $opts['decorative'] ) ) {
			$attrs[ $prefix . 'Decorative' ] = (bool) $opts['decorative'];
		}
		if ( ! sgs_pcm_has_file( $attrs[ $prefix . 'Source' ] ?? null ) ) {
			return $empty;
		}
		$out  = SGS_Media_Element::render(
			sgs_pcm_slot( $prefix ),
			$attrs,
			array(
				'uid'         => $uid,
				'block'       => (string) ( $opts['block'] ?? '' ),
				'in_editor'   => defined( 'REST_REQUEST' ) && REST_REQUEST,
				'extra_class' => (string) ( $opts['class'] ?? '' ),
				'hidden'      => ! empty( $opts['hidden'] ),
				'role'        => (string) ( $opts['role'] ?? '' ),
				'avail'       => $opts['avail'] ?? null,
				'frame_ratio' => (string) ( $opts['frame_ratio'] ?? '' ),
			)
		);
		$html = (string) $out['html'];
		if ( '' !== $html && ! empty( $opts['bind'] ) ) {
			$html = sgs_pcm_bind( $html );
		}
		return array(
			'html' => $html,
			'css'  => (string) $out['css'],
		);
	}
}

if ( ! function_exists( 'sgs_pcm_style' ) ) {
	/**
	 * A renderer's CSS as a `<style>` element, or '' when there is none.
	 *
	 * @param string $css Rules.
	 * @return string
	 */
	function sgs_pcm_style( string $css ): string {
		return '' === trim( $css ) ? '' : '<style>' . wp_strip_all_tags( $css ) . '</style>';
	}
}

if ( ! function_exists( 'sgs_pcm_main_image' ) ) {
	/**
	 * The main picture of a card or buybox: the live product's file, or the block's own Source when it overrides.
	 *
	 * @param string $prefix   Slot prefix (`image` or `main`).
	 * @param array  $attrs    Block attributes.
	 * @param string $uid      Scope class, without the dot.
	 * @param array  $live     The live picture: `url`, `width`, `height`, `id`, `alt`.
	 * @param bool   $override Whether the block's own Source replaces the live file.
	 * @param array  $opts     `block`, `bind`, `class`, `avail`, `frame_ratio` (passed to sgs_pcm_render).
	 * @return array{html:string,css:string,src:string,srcset:string}
	 */
	function sgs_pcm_main_image( string $prefix, array $attrs, string $uid, array $live, bool $override, array $opts = array() ): array {
		$render = array_merge(
			$opts,
			$override
				? array()
				: array(
					'source'     => sgs_pcm_source( (string) ( $live['url'] ?? '' ), (int) ( $live['width'] ?? 0 ), (int) ( $live['height'] ?? 0 ), (int) ( $live['id'] ?? 0 ) ),
					'alt'        => (string) ( $live['alt'] ?? '' ),
					'decorative' => false,
				)
		);
		if ( ! $override && null === $render['source'] ) {
			return array(
				'html'   => '',
				'css'    => '',
				'src'    => '',
				'srcset' => '',
			);
		}
		$out = sgs_pcm_render( $prefix, $attrs, $uid, $render );
		return array(
			'html'   => $out['html'],
			'css'    => $out['css'],
			'src'    => sgs_pcm_src( $out['html'] ),
			'srcset' => sgs_pcm_srcset( $out['html'] ),
		);
	}
}

if ( ! function_exists( 'sgs_pcm_thumb' ) ) {
	/**
	 * One thumbnail of the strip: the manifest's `{id, url, w, h, alt}` through the `thumb` slot.
	 *
	 * Every thumbnail is the same slot, so the slot's rules print once, after the first one. A thumbnail sits in a hidden
	 * or scrolling strip and never claims the page's eager loading. With the manifest's attachment `id` the thumbnail
	 * prints at the `woocommerce_thumbnail` size the manifest's file is, with that size's srcset (its smaller square
	 * copies), so a strip of small thumbnails fetches a small file.
	 *
	 * @param string     $prefix Slot prefix (`thumb`).
	 * @param array      $attrs  Block attributes.
	 * @param string     $uid    Scope class, without the dot.
	 * @param array      $thumb  `{id, url, w, h, alt}` (`id` optional).
	 * @param string     $block  Block name.
	 * @param bool       $first  Whether this is the strip's first thumbnail (it prints the rules).
	 * @param array|null $avail  Per-device width models of one thumbnail (`Sgs_Layout_Width`), for its `sizes`; null keeps
	 *                           the block's box.
	 * @return string Markup, with the rules in a `<style>` for the first.
	 */
	function sgs_pcm_thumb( string $prefix, array $attrs, string $uid, array $thumb, string $block, bool $first, ?array $avail = null ): string {
		$out = sgs_pcm_render(
			$prefix,
			$attrs,
			$uid,
			array(
				'source' => sgs_pcm_source( (string) ( $thumb['url'] ?? '' ), (int) ( $thumb['w'] ?? 0 ), (int) ( $thumb['h'] ?? 0 ), (int) ( $thumb['id'] ?? 0 ), 'woocommerce_thumbnail' ),
				'alt'    => (string) ( $thumb['alt'] ?? '' ),
				'block'  => $block,
				'hidden' => true,
				'avail'  => $avail,
			)
		);
		return $out['html'] . ( $first ? sgs_pcm_style( $out['css'] ) : '' );
	}
}

if ( ! function_exists( 'sgs_pcm_chrome_bases' ) ) {
	/**
	 * The settings of a slot that paint the slot's box rather than the picture: border, corners, shadow and ground.
	 *
	 * The buybox draws these on its own box (the photo frame, the thumbnail button, the preview box), which also carries
	 * the sticker, the selected state and the clip; the picture inside fills it. The renderer therefore prints the
	 * picture without them, and `sgs_pcm_chrome_css()` prints them on the box.
	 *
	 * @return string[]
	 */
	function sgs_pcm_chrome_bases(): array {
		return array(
			'BorderWidth',
			'BorderStyle',
			'BorderColour',
			'BorderColourHover',
			'BorderColourGradient',
			'BorderColourHoverGradient',
			'Radius',
			'BoxShadow',
			'BoxShadowColour',
			'BoxShadowColourHover',
			'Background',
		);
	}
}

if ( ! function_exists( 'sgs_pcm_picture_attrs' ) ) {
	/**
	 * A slot's attributes without the box settings (see `sgs_pcm_chrome_bases()`), for the renderer.
	 *
	 * @param array  $attrs  Block attributes.
	 * @param string $prefix Slot prefix.
	 * @return array
	 */
	function sgs_pcm_picture_attrs( array $attrs, string $prefix ): array {
		foreach ( sgs_pcm_chrome_bases() as $base ) {
			unset( $attrs[ sgs_media_element_attr( $prefix, $base ) ] );
		}
		return $attrs;
	}
}

if ( ! function_exists( 'sgs_pcm_chrome_css' ) ) {
	/**
	 * A slot's box settings as rules on the box that carries the scope class `$uid` (the shape, shadow and ground twins
	 * of the renderer's own emitters, so the box and a picture draw the same way).
	 *
	 * @param array  $attrs  Block attributes.
	 * @param string $prefix Slot prefix.
	 * @param string $uid    The box's scope class, without the dot.
	 * @return string CSS, '' when no setting is set.
	 */
	function sgs_pcm_chrome_css( array $attrs, string $prefix, string $uid ): string {
		foreach ( array( 'shape', 'shadow', 'media-padding' ) as $atom ) {
			require_once __DIR__ . '/media/atoms/' . $atom . '.php';
		}
		$keys = array();
		foreach ( sgs_pcm_chrome_bases() as $base ) {
			$keys[ sgs_media_element_attr( $prefix, $base ) ] = true;
		}
		$own  = array_intersect_key( $attrs, $keys );
		$slot = sgs_pcm_slot( $prefix );
		return sgs_media_atom_shape_emit( $slot, $own, $uid, false )
			. sgs_media_atom_shadow_emit( $slot, $own, $uid, false )
			. sgs_media_atom_media_padding_emit( $slot, $own, $uid, false );
	}
}

if ( ! function_exists( 'sgs_pcm_border_width_props_css' ) ) {
	/**
	 * The border widths a slot's chrome CSS prints, as custom properties on another element, device by device.
	 *
	 * For an element drawn beside the box that has to count from inside its border. It reads the printed rules, so the
	 * widths are the ones drawn (a mask, a style of none and a width of zero are already settled there).
	 *
	 * @param string $chrome_css The output of `sgs_pcm_chrome_css()`.
	 * @param string $uid        The box's scope class it was printed with, without the dot.
	 * @param string $selector   The element that receives the properties.
	 * @param string $prefix     Property name start, such as `--frame-`; the side follows it.
	 * @return string CSS, '' when the chrome prints no width.
	 */
	function sgs_pcm_border_width_props_css( string $chrome_css, string $uid, string $selector, string $prefix ): string {
		$css = '';
		preg_match_all( '/(@media[^{]*\{)?\.' . preg_quote( $uid, '/' ) . '\{([^{}]*)\}/', $chrome_css, $rules, PREG_SET_ORDER );
		foreach ( $rules as $rule ) {
			$widths = array();
			// The shorthand (one to four values) first, then any single side's own width over it.
			if ( preg_match( '/(?:^|;)border-width:([^;]+)/', $rule[2], $box ) ) {
				$box    = preg_split( '/\s+/', trim( $box[1] ) );
				$widths = array(
					'top'    => $box[0],
					'right'  => $box[1] ?? $box[0],
					'bottom' => $box[2] ?? $box[0],
					'left'   => $box[3] ?? $box[1] ?? $box[0],
				);
			}
			preg_match_all( '/(?:^|;)border-(top|right|bottom|left)-width:([^;]+)/', $rule[2], $sides, PREG_SET_ORDER );
			foreach ( $sides as $side ) {
				$widths[ $side[1] ] = $side[2];
			}
			$props = '';
			foreach ( $widths as $name => $width ) {
				// A bare 0 cannot be added to a length inside calc().
				$props .= $prefix . $name . ':' . ( '0' === $width ? '0px' : $width ) . ';';
			}
			if ( '' !== $props ) {
				$css .= $rule[1] . $selector . '{' . $props . '}' . ( '' !== $rule[1] ? '}' : '' );
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_pcm_fill_ratio' ) ) {
	/**
	 * The photo box's Ratio per device where the slot's Height is Fill.
	 *
	 * A photo set to Fill takes the height its box gives and ignores its own Ratio (the sizing rules), so the card's photo
	 * box carries the Ratio instead and the filling picture follows it. A device whose Height is not Fill is absent.
	 *
	 * @param array  $attrs  Block attributes.
	 * @param string $prefix Slot prefix.
	 * @return array<string,string> Device => ratio such as `1 / 1`.
	 */
	function sgs_pcm_fill_ratio( array $attrs, string $prefix ): array {
		$heights = sgs_media_device_values( $attrs[ sgs_media_element_attr( $prefix, 'Height' ) ] ?? null );
		$ratios  = sgs_media_device_values( $attrs[ sgs_media_element_attr( $prefix, 'Ratio' ) ] ?? null );
		$out     = array();
		foreach ( sgs_media_devices() as $device ) {
			$ratio = is_string( $ratios[ $device ] ) ? sgs_media_ratio( $ratios[ $device ] ) : '';
			if ( 'fill' === $heights[ $device ] && '' !== $ratio ) {
				$out[ $device ] = $ratio;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'sgs_pcm_no_photo_css' ) ) {
	/**
	 * The "photo to come" box sized like the photo, per device: the photo slot's px Height when it sets one, else its
	 * Ratio (the photo's own rule); '' when the slot sets neither (the box keeps its fixed height). A Height that is
	 * Fill, Auto or natural, and a Ratio that is natural, size nothing here.
	 *
	 * @param array  $attrs    Block attributes.
	 * @param string $prefix   Slot prefix.
	 * @param string $selector The placeholder's selector (it must outrank `.product-card--live .product-card__no-image`).
	 * @return string
	 */
	function sgs_pcm_no_photo_css( array $attrs, string $prefix, string $selector ): string {
		$heights = sgs_media_device_values( $attrs[ sgs_media_element_attr( $prefix, 'Height' ) ] ?? null );
		$ratios  = sgs_media_device_values( $attrs[ sgs_media_element_attr( $prefix, 'Ratio' ) ] ?? null );
		$css     = '';
		$prev    = '';
		foreach ( sgs_media_devices() as $device ) {
			$height = is_string( $heights[ $device ] ) && ! in_array( trim( $heights[ $device ] ), array( 'fill', 'auto', 'natural' ), true ) ? sgs_media_length( trim( $heights[ $device ] ) ) : '';
			$ratio  = is_string( $ratios[ $device ] ) ? sgs_media_ratio( $ratios[ $device ] ) : '';
			if ( '' !== $height ) {
				$body = 'height:' . $height . ';aspect-ratio:auto;';
			} elseif ( '' !== $ratio ) {
				$body = 'aspect-ratio:' . $ratio . ';height:auto;';
			} else {
				$body = '';
			}
			if ( $body === $prev ) {
				continue;
			}
			// A device with neither setting after one with a setting goes back to the box's fixed height.
			$rule = $selector . '{' . ( '' !== $body ? $body : 'aspect-ratio:auto;height:var(--sgs-product-card-image-height,220px);' ) . '}';
			$css .= 'desktop' === $device ? $rule : '@media ' . sgs_media_device_query( $device ) . '{' . $rule . '}';
			$prev = $body;
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_pcm_fill_ratio_css' ) ) {
	/**
	 * The photo box's Ratio as rules on `$selector`, per device (see `sgs_pcm_fill_ratio()`); '' when none.
	 *
	 * @param array  $attrs    Block attributes.
	 * @param string $prefix   Slot prefix.
	 * @param string $selector The photo box selector.
	 * @return string
	 */
	function sgs_pcm_fill_ratio_css( array $attrs, string $prefix, string $selector ): string {
		$ratios = sgs_pcm_fill_ratio( $attrs, $prefix );
		$css    = '';
		$prev   = '';
		foreach ( sgs_media_devices() as $device ) {
			$now = $ratios[ $device ] ?? '';
			if ( $now === $prev ) {
				continue;
			}
			$body = '' !== $now ? 'aspect-ratio:' . $now . ';height:auto;' : 'aspect-ratio:auto;height:var(--sgs-product-card-image-height,220px);';
			$rule = $selector . '{' . $body . '}';
			$css .= 'desktop' === $device ? $rule : '@media ' . sgs_media_device_query( $device ) . '{' . $rule . '}';
			$prev = $now;
		}
		return $css;
	}
}

