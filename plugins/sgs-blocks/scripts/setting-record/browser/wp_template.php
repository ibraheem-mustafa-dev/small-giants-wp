<?php
// Sets the content of block templates of the active theme on a scratch copy: wp eval-file wp_template.php <file.json> where the
// file maps a template slug (`archive-product`) to its block markup. Used by capture_host.py so the shop's own template draws the
// filter blocks (their items come from the archive's query, which a page cannot give them). Prints {slug: post id}.
$spec = json_decode( file_get_contents( $args[0] ), true );
$out  = array();
foreach ( $spec as $slug => $content ) {
	$found = get_posts( array( 'post_type' => 'wp_template', 'name' => $slug, 'post_status' => 'any', 'numberposts' => 1 ) );
	if ( $found ) {
		$id = wp_update_post( wp_slash( array( 'ID' => $found[0]->ID, 'post_content' => $content, 'post_status' => 'publish' ) ), true );
	} else {
		$id = wp_insert_post( wp_slash( array( 'post_type' => 'wp_template', 'post_name' => $slug, 'post_title' => $slug, 'post_status' => 'publish', 'post_content' => $content, 'tax_input' => array( 'wp_theme' => array( get_stylesheet() ) ) ) ), true );
	}
	$out[ $slug ] = is_wp_error( $id ) ? 'ERR ' . $id->get_error_message() : $id;
}
echo json_encode( $out ), "\n";
