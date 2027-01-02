<?php
/**
 * The picture a shared link shows (og:image).
 *
 * Order: the page's featured image, the first suitable photo in the page's content, the site-wide sharing picture
 * (SGS > Site Info), the site icon.
 *
 * Sharing services read JPEG, PNG and GIF (WebP mostly), never SVG and not reliably AVIF, and SGS resized copies are
 * AVIF, so the uploaded file is what gets offered. WhatsApp shows no picture over 600 KB and Facebook refuses one over
 * 8 MB, so a smaller uncropped copy in a safe format stands in when one exists.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

const SHARE_MIMES         = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp' );
const SHARE_LIGHT_BYTES   = 614400;  // WhatsApp's limit.
const SHARE_MAX_BYTES     = 8388608; // Facebook's limit.
const SHARE_CONTENT_LIMIT = 30;      // Content pictures looked at before giving up.

/**
 * The address and size to offer for one attachment.
 *
 * @param int $id Attachment ID.
 * @return array{id:int,url:string,width:int,height:int,light:bool}|null Null when no copy can be offered.
 */
function share_image( int $id ): ?array {
	if ( $id <= 0 || ! wp_attachment_is_image( $id ) ) {
		return null;
	}
	$full = wp_get_attachment_image_src( $id, 'full' );
	if ( ! $full || empty( $full[0] ) ) {
		return null;
	}
	$meta  = wp_get_attachment_metadata( $id );
	$meta  = is_array( $meta ) ? $meta : array();
	$safe  = in_array( (string) get_post_mime_type( $id ), SHARE_MIMES, true );
	$bytes = (int) ( $meta['filesize'] ?? 0 );
	if ( $safe && $bytes <= 0 ) {
		$file  = get_attached_file( $id );
		$bytes = is_string( $file ) && is_readable( $file ) ? (int) filesize( $file ) : 0;
	}
	$picked = array(
		'id'     => $id,
		'url'    => (string) $full[0],
		'width'  => (int) $full[1],
		'height' => (int) $full[2],
		'light'  => $bytes <= SHARE_LIGHT_BYTES,
	);
	if ( $safe && $picked['light'] ) {
		return $picked;
	}

	$copy = share_resized_copy( $id, $meta, $picked['width'], $picked['height'] );
	if ( $copy ) {
		return $copy;
	}
	return $safe && $bytes <= SHARE_MAX_BYTES ? $picked : null;
}

/**
 * The widest uncropped resized copy in a safe format, at least 600px wide and within WhatsApp's limit.
 *
 * @param int                  $id     Attachment ID.
 * @param array<string, mixed> $meta   Attachment metadata.
 * @param int                  $width  Full width.
 * @param int                  $height Full height.
 * @return array{id:int,url:string,width:int,height:int,light:bool}|null
 */
function share_resized_copy( int $id, array $meta, int $width, int $height ): ?array {
	if ( $width <= 0 || $height <= 0 ) {
		return null;
	}
	$best = null;
	foreach ( (array) ( $meta['sizes'] ?? array() ) as $name => $size ) {
		$w     = (int) ( $size['width'] ?? 0 );
		$h     = (int) ( $size['height'] ?? 0 );
		$bytes = (int) ( $size['filesize'] ?? 0 );
		if ( $w < 600 || $h <= 0 || $bytes <= 0 || $bytes > SHARE_LIGHT_BYTES || ( $best && $w <= $best['width'] ) ) {
			continue;
		}
		if ( ! in_array( (string) ( $size['mime-type'] ?? '' ), SHARE_MIMES, true ) || abs( $w / $h - $width / $height ) > 0.02 * $width / $height ) {
			continue;
		}
		$src = wp_get_attachment_image_src( $id, (string) $name );
		if ( $src && ! empty( $src[0] ) ) {
			$best = array(
				'id'     => $id,
				'url'    => (string) $src[0],
				'width'  => $w,
				'height' => $h,
				'light'  => true,
			);
		}
	}
	return $best;
}

/**
 * Attachment IDs of the pictures placed in a page's content, in page order. Logos, icons and avatars are left out.
 *
 * SGS blocks keep a picture in a setting (`{"kind":"image","id":…}`), core blocks in `id` or `mediaId`, and classic
 * content in the `wp-image-N` class.
 *
 * @param array $blocks Parsed blocks.
 * @param int   $depth  Synced-pattern nesting so far.
 * @return int[]
 */
function share_content_image_ids( array $blocks, int $depth = 0 ): array {
	$ids = array();
	foreach ( $blocks as $block ) {
		$name  = (string) ( $block['blockName'] ?? '' );
		$attrs = (array) ( $block['attrs'] ?? array() );

		if ( false !== strpos( $name, 'logo' ) || 'sgs/brand-strip' === $name ) {
			continue;
		}
		if ( 'core/block' === $name && $depth < 3 ) {
			$pattern = get_post( (int) ( $attrs['ref'] ?? 0 ) );
			if ( $pattern && 'publish' === $pattern->post_status ) {
				$ids = array_merge( $ids, share_content_image_ids( parse_blocks( $pattern->post_content ), $depth + 1 ) );
			}
		}
		if ( 'core/image' === $name || 'core/cover' === $name ) {
			$ids[] = (int) ( $attrs['id'] ?? 0 );
		} elseif ( 'core/media-text' === $name ) {
			$ids[] = (int) ( $attrs['mediaId'] ?? 0 );
		} else {
			share_setting_image_ids( $attrs, $ids );
		}
		if ( preg_match_all( '/\bwp-image-(\d+)\b/', (string) ( $block['innerHTML'] ?? '' ), $found ) ) {
			$ids = array_merge( $ids, array_map( 'intval', $found[1] ) );
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			$ids = array_merge( $ids, share_content_image_ids( $block['innerBlocks'], $depth ) );
		}
	}
	return array_values( array_unique( array_filter( $ids ) ) );
}

/**
 * Picture IDs held anywhere inside a block's settings. A link value also has `id` and `url`, but its `kind` is not
 * "image".
 *
 * @param array $value A settings value.
 * @param int[] $ids   Accumulator.
 */
function share_setting_image_ids( array $value, array &$ids ): void {
	$id = $value['id'] ?? 0;
	if ( is_numeric( $id ) && (int) $id > 0 && ( isset( $value['kind'] ) ? 'image' === $value['kind'] : isset( $value['url'] ) ) ) {
		$ids[] = (int) $id;
	}
	foreach ( $value as $key => $child ) {
		if ( is_array( $child ) && ! preg_match( '/logo|icon|avatar/i', (string) $key ) ) {
			share_setting_image_ids( $child, $ids );
		}
	}
}

/**
 * The first suitable photo in the content: a JPEG, PNG or WebP at least 600 x 315 that is not a strip or a logo.
 * A landscape photo light enough for WhatsApp is preferred over an earlier one that is not.
 *
 * @param string $content Post content.
 * @return array{id:int,url:string,width:int,height:int,light:bool}|null
 */
function share_content_image( string $content ): ?array {
	if ( '' === $content ) {
		return null;
	}
	$logos = array_filter(
		array(
			(int) get_theme_mod( 'custom_logo', 0 ),
			(int) get_option( 'site_icon', 0 ),
			class_exists( '\SGS\Blocks\Sgs_Site_Info_Logo' ) ? \SGS\Blocks\Sgs_Site_Info_Logo::get_id() : 0,
		)
	);
	$first = null;
	foreach ( array_slice( share_content_image_ids( parse_blocks( $content ) ), 0, SHARE_CONTENT_LIMIT ) as $id ) {
		if ( in_array( $id, $logos, true ) || ! in_array( (string) get_post_mime_type( $id ), array( 'image/jpeg', 'image/png', 'image/webp' ), true ) ) {
			continue;
		}
		$names = wp_basename( (string) get_attached_file( $id ) ) . ' ' . get_the_title( $id ) . ' ' . get_post_meta( $id, '_wp_attachment_image_alt', true );
		if ( preg_match( '/logo|favicon/i', $names ) ) {
			continue;
		}
		$image = share_image( $id );
		if ( ! $image || $image['width'] < 600 || $image['height'] < 315 || $image['width'] > 3 * $image['height'] || $image['height'] > 2 * $image['width'] ) {
			continue;
		}
		if ( $image['light'] && $image['width'] >= $image['height'] ) {
			return $image;
		}
		$first = $first ?? $image;
	}
	return $first;
}

/**
 * The picture for the page being shown.
 *
 * @param object|null $page The page or post being shown, or null (an archive, the latest-posts front page).
 * @return array{id:int,url:string,width:int,height:int,light:bool,source:string}|null
 */
function share_picture( ?object $page ): ?array {
	$sources = array(
		'featured' => static function () use ( $page ): ?array {
			return $page ? share_image( (int) get_post_thumbnail_id( $page->ID ) ) : null;
		},
		'content'  => static function () use ( $page ): ?array {
			// A password-protected page's pictures stay behind the password.
			return $page && ! post_password_required( $page ) ? share_content_image( (string) $page->post_content ) : null;
		},
		'site'     => static function (): ?array {
			return class_exists( '\SGS\Blocks\Sgs_Site_Info' ) ? share_image( (int) \SGS\Blocks\Sgs_Site_Info::get( 'share_image', 0 ) ) : null;
		},
		'icon'     => static function (): ?array {
			return share_image( (int) get_option( 'site_icon', 0 ) );
		},
	);
	foreach ( $sources as $source => $find ) {
		$image = $find();
		if ( $image ) {
			return $image + array( 'source' => $source );
		}
	}
	return null;
}
