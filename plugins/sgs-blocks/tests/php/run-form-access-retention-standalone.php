<?php
/**
 * Standalone runner for who may read form submissions (Form_Access) and how long they are kept (Form_Retention):
 * Spec 04 FR-4-20 and FR-4-21. Exercises the real classes against small WordPress stubs.
 *
 * Plain PHP, no PHPUnit. Exits non-zero on any failure.
 *   php plugins/sgs-blocks/tests/php/run-form-access-retention-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);
// phpcs:disable

namespace SGS\Blocks\Forms {
	/** Records what the run asks the store to delete. */
	final class Form_Submission_Store {
		public static $asked = array();
		public static $rows  = array();
		public static $loose = 0;
		public static function table_exists() { return true; }
		public static function forms() { return array_map( static fn() => 'Form', self::$rows ); }
		public static function form_name( $slug ) { return $slug; }
		public static function ids_before( $form, $before, $limit ) { self::$asked[ $form ] = $before; return array_slice( self::$rows[ $form ], 0, $limit ); }
		public static function delete( $ids ) { return array( 'submissions' => count( $ids ), 'files' => 0 ); }
		public static function delete_loose_files( $days, $limit ) { ++self::$loose; return 3; }
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'HOUR_IN_SECONDS', 3600 );
	$options = array();
	$events  = array();
	$now     = '2027-03-31 10:00:00';
	function get_option( $k, $d = false ) { global $options; return $options[ $k ] ?? $d; }
	function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
	function absint( $v ) { return abs( (int) $v ); }
	function current_datetime() { global $now; return new DateTimeImmutable( $now ); }
	function wp_next_scheduled( $e ) { global $events; return $events[ $e ] ?? false; }
	function wp_schedule_event( $t, $r, $e ) { global $events; $events[ $e ] = $t; }
	function wp_clear_scheduled_hook( $e ) { global $events; unset( $events[ $e ] ); }
	class WP_User { public $ID; public $roles; public function __construct( $id, $roles ) { $this->ID = $id; $this->roles = $roles; } }
	require dirname( __DIR__, 2 ) . '/includes/forms/class-form-access.php';
	require dirname( __DIR__, 2 ) . '/includes/forms/class-form-retention.php';
	use SGS\Blocks\Forms\Form_Access;
	use SGS\Blocks\Forms\Form_Retention;
	use SGS\Blocks\Forms\Form_Submission_Store as Store;

	$failed = 0;
	function check( string $label, bool $ok ): void { global $failed; echo ( $ok ? 'ok   ' : 'FAIL ' ) . $label . "\n"; $failed += $ok ? 0 : 1; }
	function may( WP_User $user, array $caps = array(), string $asked = Form_Access::CAP ): bool {
		return ! empty( Form_Access::grant( $caps, array( $asked ), array(), $user )[ Form_Access::CAP ] );
	}

	$admin  = new WP_User( 1, array( 'administrator' ) );
	$editor = new WP_User( 5, array( 'editor' ) );
	$other  = new WP_User( 6, array( 'author' ) );
	check( 'an administrator may read submissions', may( $admin, array( 'manage_options' => true ) ) );
	check( 'nobody else may until they are named', ! may( $editor ) && ! may( $other ) );
	$options['sgs_form_access'] = array( 'roles' => array( 'editor' ), 'users' => array( '6' ) );
	check( 'a named role may', may( $editor ) );
	check( 'a named person may, whatever their role', may( $other ) );
	check( 'a person of another role may not', ! may( new WP_User( 7, array( 'author' ) ) ) );
	check( 'a visitor may not', ! may( new WP_User( 0, array() ) ) );
	check( 'a role holding the capability by itself gets nothing once it is not named', ! may( new WP_User( 8, array( 'shop_manager' ) ), array( Form_Access::CAP => true ) ) );
	check( 'no other capability is touched', array( 'read' => true ) === Form_Access::grant( array( 'read' => true ), array( 'manage_options' ), array(), $editor ) );
	$options['sgs_form_access'] = array();
	check( 'unticking takes it away at once', ! may( $editor ) && ! may( $other ) );
	check( 'a broken choice is cleaned to nothing', array( 'roles' => array(), 'users' => array() ) === Form_Access::sanitise( array( 'roles' => array( array( 'x' ), '' ), 'users' => 'abc' ) ) );

	Store::$rows = array( 'enquiry' => array( 1, 2 ), 'careers' => array( 3 ) );
	check( 'off by default: a run deletes nothing', array( 'submissions' => 0, 'files' => 0, 'loose' => 0 ) === Form_Retention::run() && array() === Store::$asked );
	Form_Retention::schedule();
	check( 'off by default: no daily event', array() === $events );
	$options['sgs_form_retention'] = array( 'default' => '1', 'forms' => array( 'careers' => '0' ) );
	$gone = Form_Retention::run();
	check( 'one month before 31 March is 28 February, never 3 March', '2027-02-28 10:00:00' === ( Store::$asked['enquiry'] ?? '' ) );
	check( 'a form set to keep for ever is left alone', 2 === $gone['submissions'] && ! isset( Store::$asked['careers'] ) );
	check( 'unclaimed files are left alone until that is ticked', 0 === Store::$loose );
	Form_Retention::schedule();
	check( 'the daily event starts with the first period', isset( $events['sgs_form_retention_daily'] ) );
	$options['sgs_form_retention'] = array( 'default' => '0', 'forms' => array( 'careers' => '6' ), 'loose' => 'yes' );
	Store::$asked = array();
	$gone         = Form_Retention::run();
	check( "a form's own period works with the rest kept", 1 === $gone['submissions'] && array( 'careers' => '2026-09-30 10:00:00' ) === Store::$asked );
	check( 'unclaimed files are cleared once ticked', 3 === $gone['loose'] );
	$options['sgs_form_retention'] = array( 'default' => '5', 'forms' => array( 'careers' => '-3', 'enquiry' => '' ) );
	check( 'a period that is not offered is refused', array( 'default' => 0, 'forms' => array(), 'loose' => 'no' ) === Form_Retention::saved() );
	Form_Retention::schedule();
	check( 'the daily event stops when nothing is left to delete', array() === $events );
	$options['sgs_form_retention'] = array( 'default' => '12' );
	Store::$rows = array( 'busy' => range( 1, 500 ), 'quiet' => array( 501 ) );
	check( 'one run deletes at most its batch', Form_Retention::BATCH === Form_Retention::run()['submissions'] );

	echo $failed ? "\n{$failed} failed\n" : "\nall passed\n";
	exit( $failed ? 1 : 0 );
}
