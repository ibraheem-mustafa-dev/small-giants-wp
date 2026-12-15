<?php
/**
 * The post's own picture for a media slot: `sgs/media`'s `imageFromPost` setting.
 *
 * With the setting on, the block shows the featured image of the post it sits in (each card's own post inside a post
 * list, else the post a single-post page shows; `Post_Binding::current_post()`), in place of its chosen picture and
 * with that picture's alt text when the attachment has one. A post with no featured image, and any page that shows no
 * post, keep the chosen picture, so the setting is safe to leave on in a design used for many posts. Off by default.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_media_source_from_post' ) ) {
	/**
	 * The block's attributes with the post's featured image as the picture, or unchanged.
	 *
	 * @param array $attributes Block attributes.
	 * @param mixed $post       The post the block sits in (a WP_Post), or null.
	 * @return array
	 */
	function sgs_media_source_from_post( array $attributes, $post ): array {
		if ( empty( $attributes['imageFromPost'] ) || ! is_object( $post ) || empty( $post->ID ) ) {
			return $attributes;
		}
		$image_id = (int) get_post_thumbnail_id( $post );
		if ( $image_id <= 0 ) {
			return $attributes;
		}
		$image = wp_get_attachment_image_src( $image_id, 'full' );
		if ( ! is_array( $image ) || empty( $image[0] ) ) {
			return $attributes;
		}
		// One picture for every screen size: the chosen picture's per-size swaps belong to that picture.
		$attributes['source'] = array(
			'desktop' => array(
				'kind'   => 'image',
				'url'    => (string) $image[0],
				'mime'   => (string) get_post_mime_type( $image_id ),
				'width'  => (int) ( $image[1] ?? 0 ),
				'height' => (int) ( $image[2] ?? 0 ),
				'id'     => $image_id,
			),
		);
		$alt = trim( (string) get_post_meta( $image_id, '_wp_attachment_image_alt', true ) );
		if ( '' !== $alt ) {
			$attributes['alt'] = $alt;
		}
		return $attributes;
	}
}
