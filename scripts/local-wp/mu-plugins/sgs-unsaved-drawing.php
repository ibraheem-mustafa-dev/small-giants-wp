<?php
/**
 * Plugin Name: SGS unsaved drawing (local mirror only)
 * Description: Draws one request with trial block settings, nothing saved, so Solve can judge a setting before it is written
 * (scripts/computed-route/lib/solve-drawing.mjs). A request asks with the headers X-SGS-Drawing-1, -2, ...: together,
 * base64 of the gzip of { "writes": [ { "post": <id> or { "type", "slug" }, "ref", "attr", "value" } ] } (a null value removes
 * the setting). For that request alone the posts table is a temporary copy holding the changed content, so every way WordPress
 * reads a post sees it (pages, headers, footers, drawers, menus, templates) and no other request does. Every other database
 * write is dropped and the collected CSS is printed in the page, so the request leaves the database and the files as they were.
 * The answer carries X-SGS-Drawing (the writes applied) and X-SGS-Drawing-Missed (refs no block carries). Installed on the WSL
 * mirrors by scripts/local-wp/sync-build.sh; never deployed to a hosted site.
 *
 * @package SGS\LocalWP
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * The drawing the request asks for, or null. Front-end page requests on a local site only.
 *
 * @return array<int, array<string, mixed>>|null The writes.
 */
function sgs_drawing_request(): ?array {
	if ( 'local' !== wp_get_environment_type() || is_admin() || wp_doing_ajax() || wp_doing_cron() || ( defined( 'WP_CLI' ) && WP_CLI ) ) {
		return null;
	}
	$uri = (string) ( $_SERVER['REQUEST_URI'] ?? '' ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- only searched.
	if ( false !== strpos( $uri, '/wp-json/' ) || false !== strpos( $uri, 'rest_route=' ) ) {
		return null;
	}
	$packed = '';
	for ( $i = 1; isset( $_SERVER[ "HTTP_X_SGS_DRAWING_$i" ] ); $i++ ) {
		$packed .= (string) $_SERVER[ "HTTP_X_SGS_DRAWING_$i" ]; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- decoded below.
	}
	if ( '' === $packed ) {
		return null;
	}
	$spec = json_decode( (string) gzdecode( (string) base64_decode( $packed, true ) ), true );
	return is_array( $spec['writes'] ?? null ) ? $spec['writes'] : null;
}

/**
 * The blocks with each write applied to the block whose className carries the write's ref.
 *
 * @param array $blocks Parsed blocks.
 * @param array $by_ref Writes keyed by ref.
 * @param array $seen   Refs found (filled).
 * @return array
 */
function sgs_drawing_apply( array $blocks, array $by_ref, array &$seen ): array {
	foreach ( $blocks as &$block ) {
		foreach ( preg_split( '/\s+/', (string) ( $block['attrs']['className'] ?? '' ) ) as $class ) {
			foreach ( $by_ref[ $class ] ?? array() as $write ) {
				$seen[ $class ] = true;
				if ( null === ( $write['value'] ?? null ) ) {
					unset( $block['attrs'][ $write['attr'] ] );
				} else {
					$block['attrs'][ $write['attr'] ] = $write['value'];
				}
			}
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			$block['innerBlocks'] = sgs_drawing_apply( $block['innerBlocks'], $by_ref, $seen );
		}
	}
	return $blocks;
}

/**
 * The id of the post a write names: an id, or a template or template part by slug in the active theme.
 *
 * @param mixed $post An id, or array( 'type' => ..., 'slug' => ... ).
 */
function sgs_drawing_post_id( $post ): int {
	global $wpdb;
	if ( ! is_array( $post ) ) {
		return (int) $post;
	}
	return (int) $wpdb->get_var(
		$wpdb->prepare(
			"SELECT p.ID FROM {$wpdb->posts} p
			JOIN {$wpdb->term_relationships} r ON r.object_id = p.ID
			JOIN {$wpdb->term_taxonomy} x ON x.term_taxonomy_id = r.term_taxonomy_id AND x.taxonomy = 'wp_theme'
			JOIN {$wpdb->terms} t ON t.term_id = x.term_id
			WHERE p.post_type = %s AND p.post_name = %s AND p.post_status = 'publish' AND t.name = %s LIMIT 1",
			(string) ( $post['type'] ?? '' ),
			(string) ( $post['slug'] ?? '' ),
			(string) get_option( 'stylesheet' )
		)
	);
}

/**
 * Points this request at a temporary copy of the posts table holding the drawn content, and drops every other write.
 *
 * @param array $writes The request's writes.
 */
function sgs_drawing_start( array $writes ): void {
	global $wpdb;
	$saved = $wpdb->posts;
	$drawn = $wpdb->prefix . 'sgs_drawing_posts';
	// The temporary table is this connection's own and ends with the request.
	// phpcs:disable WordPress.DB
	if ( false === $wpdb->query( "CREATE TEMPORARY TABLE `$drawn` LIKE `$saved`" ) || false === $wpdb->query( "INSERT INTO `$drawn` SELECT * FROM `$saved` WHERE post_type <> 'revision'" ) ) {
		status_header( 500 );
		exit( 'sgs drawing: the copy of the posts table could not be made' );
	}
	$by_post = array();
	foreach ( $writes as $write ) {
		$by_post[ sgs_drawing_post_id( $write['post'] ?? 0 ) ][ (string) $write['ref'] ][] = $write;
	}
	$applied = 0;
	$missed  = array();
	foreach ( $by_post as $post_id => $by_ref ) {
		$content = $wpdb->get_var( $wpdb->prepare( "SELECT post_content FROM `$drawn` WHERE ID = %d", $post_id ) );
		$seen    = array();
		if ( null !== $content ) {
			$wpdb->update( $drawn, array( 'post_content' => serialize_blocks( sgs_drawing_apply( parse_blocks( $content ), $by_ref, $seen ) ) ), array( 'ID' => $post_id ) );
		}
		foreach ( $by_ref as $ref => $list ) {
			isset( $seen[ $ref ] ) ? $applied += count( $list ) : $missed[] = preg_replace( '/[^A-Za-z0-9_-]/', '', $ref );
		}
	}
	// phpcs:enable WordPress.DB
	$wpdb->posts = $drawn;
	add_filter(
		'query',
		static function ( $query ) use ( $drawn ) {
			$write = preg_match( '#^(?:\s|/\*.*?\*/)*(?:INSERT|UPDATE|DELETE|REPLACE|ALTER|CREATE|DROP|TRUNCATE|RENAME)\b#is', (string) $query );
			return $write && false === strpos( $query, $drawn ) ? 'DO 0' : $query;
		},
		PHP_INT_MAX
	);
	// A saved CSS file or a kept page would outlive the request.
	add_filter(
		'sgs_css_output_mode',
		static function () {
			return 'head';
		},
		PHP_INT_MAX
	);
	add_filter(
		'sgs_css_shared_delivery',
		static function ( $mode ) {
			return 'bundle' === $mode ? 'inline' : $mode;
		},
		PHP_INT_MAX
	);
	defined( 'DONOTCACHEPAGE' ) || define( 'DONOTCACHEPAGE', true );
	header( 'Cache-Control: no-store' );
	header( "X-SGS-Drawing: $applied" );
	$missed && header( 'X-SGS-Drawing-Missed: ' . implode( ' ', $missed ) );
}

$sgs_drawing_writes = sgs_drawing_request();
if ( null !== $sgs_drawing_writes ) {
	sgs_drawing_start( $sgs_drawing_writes );
}
unset( $sgs_drawing_writes );
