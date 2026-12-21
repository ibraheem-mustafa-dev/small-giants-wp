<?php
/**
 * Standalone test: `wp sgs counter-number-type-migrate` on a one-post fixture. The dry run lists the change and writes nothing, `--apply`
 * backs the post up and writes the folded content, a second run finds nothing to change, and `--rollback` puts the old content back.
 * A fake posts table and a recording WP_CLI stand in for WordPress: no site, mirror or database is touched.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-counter-number-type-command-standalone.php
 *
 * @package SGS\Blocks
 */

// phpcs:disable
$tmp = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'sgs-cnt-cmd-' . getmypid();
mkdir( $tmp . DIRECTORY_SEPARATOR . 'wp', 0777, true );
define( 'ABSPATH', $tmp . DIRECTORY_SEPARATOR . 'wp' . DIRECTORY_SEPARATOR );
define( 'ARRAY_A', 'ARRAY_A' );
$GLOBALS['events'] = array();

class WP_CLI {
	public static function error( $m ) { $GLOBALS['events'][] = 'error:' . $m; throw new RuntimeException( $m ); }
	public static function log( $m ) { $GLOBALS['events'][] = 'log:' . $m; }
	public static function warning( $m ) { $GLOBALS['events'][] = 'warning:' . $m; }
	public static function success( $m ) { $GLOBALS['events'][] = 'success:' . $m; }
}
function get_post_types() { return array( 'post' => 'post', 'page' => 'page', 'revision' => 'revision' ); }
function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
function absint( $n ) { return abs( (int) $n ); }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function home_url() { return 'http://example.test'; }
function wp_json_encode( $d, $f = 0, $depth = 512 ) { return json_encode( $d, $f, $depth ); }
function clean_post_cache( $id ) {}
function has_action( $h ) { return false; }
function wp_check_post_lock( $id ) { return 0; }
function wp_mkdir_p( $d ) { return is_dir( $d ) || mkdir( $d, 0777, true ); }
function trailingslashit( $s ) { return rtrim( $s, '/\\' ) . '/'; }
function wp_generate_password( $n = 12, $a = true, $b = true ) { return substr( md5( (string) mt_rand() ), 0, $n ); }
function wp_hash( $s ) { return md5( $s ); }
function current_time( $t ) { return gmdate( 'Y-m-d H:i:s' ); }
function get_current_user_id() { return 1; }
function parse_blocks( $content ) {
	preg_match_all( '/<!--\s+wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)(\s+\{.*?\})?(\s*\/)?\s*-->/s', $content, $m, PREG_SET_ORDER );
	$out = array();
	foreach ( $m as $one ) {
		$out[] = array( 'blockName' => $one[1], 'attrs' => isset( $one[2] ) && '' !== $one[2] ? json_decode( trim( $one[2] ), true ) : array(), 'innerBlocks' => array() );
	}
	return $out;
}
function serialize_block_attributes( $attrs ) { return json_encode( $attrs, JSON_UNESCAPED_SLASHES ); }

const OLD = '<!-- wp:sgs/counter {"number":1962,"style":{"typography":{"fontSize":"clamp(38px, 4.6vw, 62px)","lineHeight":"1"}}} /-->';

/** A posts table of one row, enough for the sweep, the write and its read-back. */
class FakeWpdb {
	public $posts = 'posts';
	public $store = array( 7 => array( 'ID' => 7, 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'About', 'post_modified_gmt' => '2026-12-21 00:00:00', 'post_content' => OLD ) );
	public function prepare( $q, ...$a ) { return $q; }
	public function get_results( $q, $o = null ) {
		return false !== strpos( $q, 'COUNT' ) ? array( array( 'post_type' => 'page', 'total' => 1 ) ) : array_values( $this->store );
	}
	public function update( $t, $data, $where, $f = null, $wf = null ) { $this->store[ $where['ID'] ]['post_content'] = $data['post_content']; return 1; }
	public function get_row( $q, $o = null ) { return $this->store[7]; }
}
$wpdb = new FakeWpdb();

require dirname( __DIR__, 2 ) . '/includes/class-sgs-counter-number-type-migrate-command.php';

use SGS\Blocks\Sgs_Counter_Number_Type_Migrate_Command;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
function run( array $assoc ): array {
	$GLOBALS['events'] = array();
	try {
		( new Sgs_Counter_Number_Type_Migrate_Command() )->__invoke( array(), $assoc );
	} catch ( RuntimeException $e ) {
		// WP_CLI::error() stops the command.
	}
	return $GLOBALS['events'];
}
$has = static function ( array $events, string $needle ): bool {
	foreach ( $events as $line ) {
		if ( false !== strpos( $line, $needle ) ) {
			return true;
		}
	}
	return false;
};
$backups = $tmp . DIRECTORY_SEPARATOR . 'sgs-motion-backups' . DIRECTORY_SEPARATOR . '*';

// 1. The dry run (the default) lists the change and writes nothing.
$events = run( array() );
ok( $has( $events, 'style.typography.fontSize' ) && $has( $events, 'numberFontSize' ), 'the dry run lists the size move' );
ok( $has( $events, 'style.typography.lineHeight' ) && $has( $events, 'numberLineHeight' ), 'the dry run lists the line height move' );
ok( $has( $events, '1 post(s) with changes' ), 'the dry run counts one post' );
ok( $has( $events, 'Dry run: nothing was written' ), 'the dry run says it wrote nothing' );
ok( OLD === $wpdb->store[7]['post_content'], 'the dry run left the post as it was' );

// 2. --apply backs up, then writes the folded content.
$events = run( array( 'apply' => true ) );
$new    = '<!-- wp:sgs/counter {"number":1962,"numberFontSize":{"desktop":"clamp(38px, 4.6vw, 62px)"},"numberLineHeight":{"desktop":1}} /-->';
ok( $new === $wpdb->store[7]['post_content'], '--apply writes the moved settings' );
ok( $has( $events, 'Backup: ' ) && array() !== ( glob( $backups ) ?: array() ), '--apply wrote a backup first' );
$backup_line = '';
foreach ( $events as $line ) {
	if ( 0 === strpos( $line, 'log:Backup: ' ) ) {
		$backup_line = substr( $line, strlen( 'log:Backup: ' ) );
	}
}

// 3. A second run finds nothing to change.
$events = run( array() );
ok( $has( $events, '0 post(s) with changes' ), 'a second run lists no change' );
$events = run( array( 'apply' => true ) );
ok( $new === $wpdb->store[7]['post_content'], 'a second --apply leaves the post as it is' );
ok( $has( $events, 'Nothing to write' ), 'a second --apply writes nothing' );

// 4. --rollback restores the old content.
run( array( 'rollback' => $backup_line ) );
ok( OLD === $wpdb->store[7]['post_content'], '--rollback puts the old content back' );

// The test's own temp folder holds the fake WordPress folder and the backup; remove it all.
$rm = static function ( string $dir ) use ( &$rm ): void {
	foreach ( scandir( $dir ) ?: array() as $name ) {
		if ( '.' === $name || '..' === $name ) {
			continue;
		}
		$path = $dir . DIRECTORY_SEPARATOR . $name;
		is_dir( $path ) ? $rm( $path ) : unlink( $path );
	}
	rmdir( $dir );
};
$rm( $tmp );
echo $failures ? "\nFAILED: $failures\n" : "\nALL PASSED\n";
exit( $failures ? 1 : 0 );
