<?php
/**
 * Standalone test: sgs/media's "Use the post's featured image" setting (sgs_media_source_from_post): off by default,
 * the post's featured image and its alt text when on, the chosen picture kept when there is no post or no image.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-media-from-post-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
$GLOBALS['m'] = array( 'thumb' => array(), 'alt' => array() );
function get_post_thumbnail_id( $post ) { return $GLOBALS['m']['thumb'][ $post->ID ] ?? 0; }
function wp_get_attachment_image_src( $id, $size ) { return 0 === $id % 2 ? array( "https://example.test/uploads/img-$id.jpg", 1200, 800, false ) : false; }
function get_post_mime_type( $id ) { return 'image/jpeg'; }
function get_post_meta( $id, $key, $single ) { return $GLOBALS['m']['alt'][ $id ] ?? ''; }
require dirname( __DIR__, 2 ) . '/includes/helpers-media-from-post.php';

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
$chosen = array(
	'source' => array(
		'desktop' => array( 'kind' => 'image', 'url' => 'https://example.test/chosen.jpg', 'id' => 95 ),
		'mobile'  => array( 'kind' => 'image', 'url' => 'https://example.test/chosen-m.jpg', 'id' => 96 ),
	),
	'alt'    => 'The chosen picture',
);
$post = (object) array( 'ID' => 10 );
$GLOBALS['m']['thumb'][10] = 6016;
$GLOBALS['m']['alt'][6016] = 'A mug beside cookies';

ok( $chosen === sgs_media_source_from_post( $chosen, $post ), 'off by default: the chosen picture, unchanged' );
$on = $chosen + array( 'imageFromPost' => true );
$got = sgs_media_source_from_post( $on, $post );
ok( 'https://example.test/uploads/img-6016.jpg' === $got['source']['desktop']['url'] && 6016 === $got['source']['desktop']['id'], 'on: the post\'s featured image' );
ok( 1200 === $got['source']['desktop']['width'] && 800 === $got['source']['desktop']['height'] && 'image/jpeg' === $got['source']['desktop']['mime'] && 'image' === $got['source']['desktop']['kind'], 'its size, type and kind' );
ok( ! isset( $got['source']['mobile'] ), 'the chosen picture\'s phone swap does not survive (it belongs to that picture)' );
ok( 'A mug beside cookies' === $got['alt'], 'the attachment\'s alt text' );
$GLOBALS['m']['alt'][6016] = '';
ok( 'The chosen picture' === sgs_media_source_from_post( $on, $post )['alt'], 'an image with no alt text keeps the block\'s alt' );
ok( $on === sgs_media_source_from_post( $on, null ), 'no post here: the chosen picture' );
ok( $on === sgs_media_source_from_post( $on, (object) array( 'ID' => 11 ) ), 'a post with no featured image: the chosen picture' );
$GLOBALS['m']['thumb'][12] = 6015;
ok( $on === sgs_media_source_from_post( $on, (object) array( 'ID' => 12 ) ), 'an attachment whose file cannot be found: the chosen picture' );

echo $failures ? "\n{$failures} FAILED\n" : "\nall passed\n";
exit( $failures ? 1 : 0 );
