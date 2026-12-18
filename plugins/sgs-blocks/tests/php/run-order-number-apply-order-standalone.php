<?php
/**
 * Standalone test: `wp sgs order-number-migrate --apply` sets the site prefix only after its lock check passed and its backup is
 * on disk. A run that stops at the lock check or at the backup directory leaves `sgs_order_numbering` as it was.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-order-number-apply-order-standalone.php
 *
 * @package SGS\Blocks
 */

// phpcs:disable
$tmp = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'sgs-on-apply-' . getmypid();
mkdir( $tmp . DIRECTORY_SEPARATOR . 'wp', 0777, true );
define( 'ABSPATH', $tmp . DIRECTORY_SEPARATOR . 'wp' . DIRECTORY_SEPARATOR );

define( 'ARRAY_A', 'ARRAY_A' );
$GLOBALS['options'] = array();
$GLOBALS['events']  = array();
$GLOBALS['lock']    = false;

class WP_CLI {
	public static function error( $m ) { $GLOBALS['events'][] = 'error:' . $m; throw new RuntimeException( $m ); }
	public static function log( $m ) { $GLOBALS['events'][] = 'log:' . $m; }
	public static function warning( $m ) { $GLOBALS['events'][] = 'warning:' . $m; }
	public static function success( $m ) { $GLOBALS['events'][] = 'success:' . $m; }
}
function get_option( $n, $d = false ) { return $GLOBALS['options'][ $n ] ?? $d; }
function update_option( $n, $v ) {
	$GLOBALS['events'][] = 'option:' . ( glob( $GLOBALS['backup_glob'] ) ? 'backup-on-disk' : 'no-backup' );
	$GLOBALS['options'][ $n ] = $v;
	return true;
}
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function home_url() { return 'http://example.test'; }
function wp_json_encode( $d, $f = 0, $depth = 512 ) { return json_encode( $d, $f, $depth ); }
function clean_post_cache( $id ) {}
function has_action( $h ) { return false; }
function wp_check_post_lock( $id ) { return $GLOBALS['lock'] ? 5 : 0; }
function wp_mkdir_p( $d ) { return is_dir( $d ) || mkdir( $d, 0777, true ); }
function trailingslashit( $s ) { return rtrim( $s, '/\\' ) . '/'; }
function wp_generate_password( $n = 12, $a = true, $b = true ) { return substr( md5( (string) mt_rand() ), 0, $n ); }
function wp_hash( $s ) { return md5( $s ); }
function current_time( $t ) { return gmdate( 'Y-m-d H:i:s' ); }
function get_current_user_id() { return 1; }

/** A posts table of one row, enough for the write and its read-back. */
class FakeWpdb {
	public $posts = 'posts';
	public $store = array( 7 => array( 'post_content' => 'old', 'post_status' => 'publish' ) );
	public function prepare( $q, ...$a ) { return $q; }
	public function get_results( $q, $o = null ) { return array( array( 'post_type' => 'page', 'total' => 1 ) ); }
	public function update( $t, $data, $where, $f = null, $wf = null ) { $this->store[ $where['ID'] ]['post_content'] = $data['post_content']; return 1; }
	public function get_row( $q, $o = null ) { return $this->store[7]; }
}
$wpdb = new FakeWpdb();

require dirname( __DIR__, 2 ) . '/includes/class-sgs-order-number-migrate-command.php';

use SGS\Blocks\Sgs_Order_Number_Migrate_Command;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
function apply_rows( array $rows, string $prefix ): ?string {
	$GLOBALS['events'] = array();
	$m = new ReflectionMethod( Sgs_Order_Number_Migrate_Command::class, 'apply' );
	$m->setAccessible( true );
	try {
		$m->invoke( new Sgs_Order_Number_Migrate_Command(), $rows, $prefix );
	} catch ( RuntimeException $e ) {
		return $e->getMessage();
	}
	return null;
}
$row = array( 'ID' => 7, 'post_type' => 'page', 'post_status' => 'publish', 'post_content' => 'old', 'result' => array( 'content' => 'new' ) );

// The backups go beside the WordPress folder or in the system temp folder; this test's own temp folder is outside both.
$GLOBALS['backup_glob'] = $tmp . DIRECTORY_SEPARATOR . 'sgs-motion-backups' . DIRECTORY_SEPARATOR . '*';

// 1. MUST FAIL on the old order: no writable backup directory outside the web root stops the run before the option is set.
$_SERVER['DOCUMENT_ROOT'] = preg_match( '~^[A-Za-z]:~', $tmp ) ? substr( $tmp, 0, 3 ) : '/';
$msg = apply_rows( array( $row ), 'MM-' );
ok( null !== $msg && false !== strpos( $msg, 'No writable backup directory' ), 'no backup directory: the run stops with the backup message' );
ok( array() === $GLOBALS['options'], 'no backup directory: the site prefix was not set' );
ok( 'old' === $wpdb->store[7]['post_content'], 'no backup directory: no post was written' );
unset( $_SERVER['DOCUMENT_ROOT'] );

// 2. The lock check: a post that is locked skips; with every post skipped the prefix is still set (nothing to back up) and the run reports the skip.
$GLOBALS['lock'] = true;
$msg = apply_rows( array( $row ), 'MM-' );
ok( null !== $msg && false !== strpos( $msg, 'skipped (locked)' ), 'a locked post is reported' );
ok( 'old' === $wpdb->store[7]['post_content'], 'a locked post is not written' );
$GLOBALS['options'] = array();
$GLOBALS['lock']    = false;

// 3. The run that gets through: the backup is on disk before the option is set, then the post is written.
$before_files = glob( $GLOBALS['backup_glob'] ) ?: array();
$msg = apply_rows( array( $row ), 'MM-' );
ok( null === $msg, 'a free post with a backup directory completes' );
ok( in_array( 'option:backup-on-disk', $GLOBALS['events'], true ), 'the prefix is set after the backup is written' );
ok( array( 'prefix' => 'MM-' ) === ( $GLOBALS['options']['sgs_order_numbering'] ?? null ), 'the site prefix holds MM-' );
ok( 'new' === $wpdb->store[7]['post_content'], 'the post is written' );
foreach ( array_diff( glob( $GLOBALS['backup_glob'] ) ?: array(), $before_files ) as $f ) {
	@unlink( $f );
}

echo $failures ? "\nFAILED: $failures\n" : "\nALL PASSED\n";
exit( $failures ? 1 : 0 );
