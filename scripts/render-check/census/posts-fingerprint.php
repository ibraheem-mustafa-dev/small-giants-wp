<?php
/**
 * Read-only freshness check for a site's exported posts: one line, "<count>|<latest modified>|<content length>", over the
 * same posts export-posts.php exports. what-paints.py --site compares it with the line saved beside its cached export.
 *
 * Run: wp eval-file posts-fingerprint.php
 *
 * @package SGS
 */

global $wpdb;

// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- a read-only aggregate over the posts table.
$sgs_fingerprint = $wpdb->get_row(
	"SELECT COUNT(*) AS n, MAX(post_modified_gmt) AS latest, SUM(CHAR_LENGTH(post_content)) AS len
	FROM {$wpdb->posts}
	WHERE post_type NOT IN ('revision','nav_menu_item','attachment')
	AND post_status NOT IN ('auto-draft','trash','inherit')
	AND post_content <> ''",
	ARRAY_A
);
echo $sgs_fingerprint['n'] . '|' . $sgs_fingerprint['latest'] . '|' . $sgs_fingerprint['len'] . "\n";
