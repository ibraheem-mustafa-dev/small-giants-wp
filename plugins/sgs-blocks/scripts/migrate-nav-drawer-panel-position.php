<?php
/**
 * Live-content sweep: `sgs/nav-drawer` saves where its panel sits under `panelPosition`, not `anchor` (FP-14).
 *
 * WordPress prints a block's `anchor` as text in the editor's List View, so an object there crashes the editor. This renames
 * the key in every stored `<!-- wp:sgs/nav-drawer {...} -->` block comment. Each build reads only its own name, so between the
 * sweep and the deploy a drawer opens full screen: deploy straight after. The deploy's old-shape audit
 * (`audit-post-content-blocks.py`, `reserved-name`) refuses a site that has not been swept.
 *
 * Only the top-level key's own characters change; the value and every other byte stay as stored. A text `anchor` is left
 * alone, and a drawer that holds both names is refused and nothing is written. It covers every post type and status except
 * revisions and auto-drafts. A second run finds nothing to change.
 *
 * The scripts folder is not in the deploy payload: copy this file to the server's home folder, back up the database
 * (`bash scripts/local-wp/backup-remote-db.sh <target> <label>`), then from the site's WordPress root:
 *
 *   wp eval-file ~/migrate-nav-drawer-panel-position.php self-test
 *   wp eval-file ~/migrate-nav-drawer-panel-position.php dry-run
 *   wp eval-file ~/migrate-nav-drawer-panel-position.php apply ~/drawer-panel-position-undo.json
 *
 * `apply` with a file name first saves the old content of every post it will change (`{ "<post id>": "<content>" }`), and
 * fails unless no old name is left afterwards. Content is written with `$wpdb->update()`, so no filter, revision or save hook
 * rewrites anything else. Purge the page cache after it.
 *
 * @package SGS\Blocks
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit( 1 );
}

global $wpdb;

$mode = isset( $args[0] ) ? (string) $args[0] : '';
if ( ! in_array( $mode, array( 'dry-run', 'apply', 'self-test' ), true ) ) {
	WP_CLI::error( 'Say what to do: `dry-run`, `apply [backup.json]` or `self-test`. Take a database backup before `apply`.' );
}
$backup_file = isset( $args[1] ) ? (string) $args[1] : '';

/**
 * The byte offset of a top-level key in an attribute JSON, or null.
 *
 * @param string $json The attribute JSON (an object).
 * @param string $key  The key.
 * @return int|null Offset of the key's opening quote.
 */
$sgs_key_offset = static function ( string $json, string $key ): ?int {
	$len   = strlen( $json );
	$depth = 0;
	for ( $i = 0; $i < $len; $i++ ) {
		$ch = $json[ $i ];
		if ( '{' === $ch || '[' === $ch ) {
			++$depth;
		} elseif ( '}' === $ch || ']' === $ch ) {
			--$depth;
		} elseif ( '"' === $ch ) {
			$start = $i;
			for ( ++$i; $i < $len && '"' !== $json[ $i ]; $i++ ) {
				if ( '\\' === $json[ $i ] ) {
					++$i;
				}
			}
			if ( 1 === $depth && '"' . $key . '"' === substr( $json, $start, $i - $start + 1 ) && ':' === substr( ltrim( substr( $json, $i + 1 ) ), 0, 1 ) ) {
				return $start;
			}
		}
	}
	return null;
};

/**
 * Rename the key in every drawer comment of one content string.
 *
 * @param string $content Post content.
 * @param int    $found   Drawers holding the old name (by reference).
 * @param int    $refused Drawers holding both names (by reference).
 * @return string The content with each old name renamed.
 */
$sgs_rewrite = static function ( string $content, int &$found, int &$refused ) use ( $sgs_key_offset ): string {
	$new = preg_replace_callback(
		'/(<!--\s+wp:sgs\/nav-drawer\s+)(\{.*?\})(\s+\/?-->)/s',
		static function ( array $m ) use ( &$found, &$refused, $sgs_key_offset ): string {
			$attrs = json_decode( $m[2], true );
			if ( ! is_array( $attrs ) || ! is_array( $attrs['anchor'] ?? null ) ) {
				return $m[0];
			}
			$at = $sgs_key_offset( $m[2], 'anchor' );
			if ( null === $at || array_key_exists( 'panelPosition', $attrs ) ) {
				++$refused;
				return $m[0];
			}
			++$found;
			return $m[1] . substr( $m[2], 0, $at ) . '"panelPosition"' . substr( $m[2], $at + strlen( '"anchor"' ) ) . $m[3];
		},
		$content
	);
	if ( null === $new ) {
		++$refused;
		return $content;
	}
	return $new;
};

if ( 'self-test' === $mode ) {
	$cases = array(
		'renames the key and nothing else'          => array( '<!-- wp:sgs/nav-drawer {"drawerRef":"a","anchor":{"desktop":"side-start"},"panelSize":{}} -->x<!-- /wp:sgs/nav-drawer -->', '<!-- wp:sgs/nav-drawer {"drawerRef":"a","panelPosition":{"desktop":"side-start"},"panelSize":{}} -->x<!-- /wp:sgs/nav-drawer -->', 1, 0 ),
		'an empty object is renamed'                => array( '<!-- wp:sgs/nav-drawer {"anchor":{}} /-->', '<!-- wp:sgs/nav-drawer {"panelPosition":{}} /-->', 1, 0 ),
		'a nested anchor is left'                   => array( '<!-- wp:sgs/nav-drawer {"x":{"anchor":{"a":1}}} /-->', null, 0, 0 ),
		'a text anchor is left'                     => array( '<!-- wp:sgs/nav-drawer {"anchor":"menu"} /-->', null, 0, 0 ),
		'the word as a value is left'               => array( '<!-- wp:sgs/nav-drawer {"ariaLabel":"anchor","anchor":{"mobile":"header"}} /-->', '<!-- wp:sgs/nav-drawer {"ariaLabel":"anchor","panelPosition":{"mobile":"header"}} /-->', 1, 0 ),
		'another block is left'                     => array( '<!-- wp:sgs/nav-drawer-menu {"anchor":{"a":1}} /-->', null, 0, 0 ),
		'a drawer with no settings is left'         => array( '<!-- wp:sgs/nav-drawer --><!-- /wp:sgs/nav-drawer -->', null, 0, 0 ),
		'both names are refused'                    => array( '<!-- wp:sgs/nav-drawer {"anchor":{"desktop":"header"},"panelPosition":{"desktop":"centred"}} /-->', null, 0, 1 ),
		'a renamed drawer is not changed again'     => array( '<!-- wp:sgs/nav-drawer {"panelPosition":{"desktop":"header"}} /-->', null, 0, 0 ),
	);
	$failed = 0;
	foreach ( $cases as $label => $case ) {
		$found   = 0;
		$refused = 0;
		$got     = $sgs_rewrite( $case[0], $found, $refused );
		if ( ( $case[1] ?? $case[0] ) !== $got || $case[2] !== $found || $case[3] !== $refused ) {
			++$failed;
			WP_CLI::warning( $label . ': ' . $got );
		}
	}
	if ( $failed > 0 ) {
		WP_CLI::error( $failed . ' of ' . count( $cases ) . ' cases failed.' );
	}
	WP_CLI::success( count( $cases ) . ' of ' . count( $cases ) . ' cases pass.' );
	return;
}

/**
 * Every stored post that holds a drawer.
 *
 * @return object[] Rows of ID, post_type, post_content.
 */
$sgs_rows = static function () use ( $wpdb ): array {
	return (array) $wpdb->get_results( "SELECT ID, post_type, post_content FROM {$wpdb->posts} WHERE post_content LIKE '%wp:sgs/nav-drawer %' AND post_status <> 'auto-draft' AND post_type <> 'revision'" ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- a one-off maintenance sweep; no API lists posts by content across every type and status.
};

$changes = array();
$backup  = array();
$refused = 0;
foreach ( $sgs_rows() as $row ) {
	$found = 0;
	$new   = $sgs_rewrite( (string) $row->post_content, $found, $refused );
	if ( $found > 0 ) {
		$changes[ (int) $row->ID ] = $new;
		$backup[ (string) $row->ID ] = $row->post_content;
		WP_CLI::log( sprintf( '  %s %d: %d drawer(s)', $row->post_type, $row->ID, $found ) );
	}
}
if ( $refused > 0 ) {
	WP_CLI::error( $refused . ' drawer(s) hold both names or cannot be read. Nothing was written.' );
}
WP_CLI::log( ( 'apply' === $mode ? 'Changing ' : 'Would change ' ) . count( $changes ) . ' post(s).' );
if ( 'dry-run' === $mode ) {
	WP_CLI::success( 'Dry run: nothing written.' );
	return;
}

if ( '' !== $backup_file && array() !== $backup && false === file_put_contents( $backup_file, wp_json_encode( $backup ) ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_file_put_contents -- a CLI backup file the operator names.
	WP_CLI::error( 'The backup file could not be written, so nothing was changed: ' . $backup_file );
}
foreach ( $changes as $id => $content ) {
	if ( false === $wpdb->update( $wpdb->posts, array( 'post_content' => $content ), array( 'ID' => $id ) ) ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery -- see the file header.
		WP_CLI::error( 'Post ' . $id . ' could not be written.' );
	}
	clean_post_cache( $id );
}
$left = 0;
foreach ( $sgs_rows() as $row ) {
	$sgs_rewrite( (string) $row->post_content, $left, $refused );
}
if ( $left > 0 || $refused > 0 ) {
	WP_CLI::error( $left . ' drawer(s) still hold the old name.' );
}
WP_CLI::success( 'No drawer holds the old name. Purge the page cache.' );
