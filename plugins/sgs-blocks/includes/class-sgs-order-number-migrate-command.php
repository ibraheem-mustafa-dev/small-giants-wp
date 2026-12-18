<?php
/**
 * `wp sgs order-number-migrate`: moves a saved `sgs/account` `ordersNumberPrefix` into the site-wide order number prefix
 * (`Order_Number::OPTION`), so the thank-you page, the account, the emails and the admin print one number.
 *
 * Default is a dry run that prints the diff and the prefix it would set and writes nothing. `--apply` skips posts open in the editor,
 * backs up every post it will change to a file outside the web root, sets the site prefix, then writes with `$wpdb->update` and
 * `clean_post_cache` (never `wp_update_post`: its save hooks run the WooCommerce product preflight and create revisions). After each
 * write it re-reads the row and compares content and status; after each post type it compares the published counts with the counts
 * taken before the run. Any mismatch aborts. `--rollback=<file>` writes a backup back (the site prefix stays: clear it in the block
 * editor or with `wp option update sgs_order_numbering '{"prefix":""}' --format=json`).
 *
 * The block's render carries no fallback for the old attribute (FP-14), so this MUST run with the plugin update on every site that
 * saved a prefix on an account block: until it has, that site's account prints the plain WooCommerce number.
 *
 * Blocks on one site that hold different prefixes cannot become one site prefix: the run stops and names them unless `--prefix=<text>`
 * says which one the site uses. A site whose setting already holds another prefix stops the run the same way.
 *
 * Registered in `sgs-blocks.php` inside the WP-CLI block:
 *
 *   \WP_CLI::add_command( 'sgs order-number-migrate', Sgs_Order_Number_Migrate_Command::class );
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

use SGS\Blocks\Motion\Sgs_Motion_Migrate_Backup;
use SGS\Blocks\Motion\Sgs_Motion_Migrate_Lock;
use SGS\Blocks\Motion\Sgs_Motion_Migrate_Runner;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-order-number.php';
require_once __DIR__ . '/class-sgs-order-number-folder.php';
require_once __DIR__ . '/motion/migrate/interface-sgs-motion-mapper.php';
require_once __DIR__ . '/motion/migrate/class-sgs-motion-migrate-runner.php';
require_once __DIR__ . '/motion/migrate/class-sgs-motion-migrate-backup.php';
require_once __DIR__ . '/motion/migrate/class-sgs-motion-migrate-lock.php';

/**
 * Move a saved `ordersNumberPrefix` on `sgs/account` blocks into the site-wide order number prefix (`Sgs_Order_Number_Folder`).
 *
 * Run this with the plugin update on any site that saved a prefix on an account block, or the prefix vanishes (the block no longer
 * reads it). Safe to run again: a block with no `ordersNumberPrefix` is left as it is.
 *
 * ## OPTIONS
 *
 * [--dry-run]
 * : Print the diff and write nothing. This is the default.
 *
 * [--apply]
 * : Back up, set the site prefix, then write the migrated content.
 *
 * [--prefix=<text>]
 * : The site prefix to set when blocks hold different ones.
 *
 * [--rollback=<file>]
 * : Restore the posts in a backup file written by --apply.
 *
 * [--post=<id>]
 * : Only this post.
 *
 * [--post_type=<list>]
 * : Comma-separated post types. Default: every registered type except those that cannot hold blocks.
 *
 * ## EXAMPLES
 *
 *     wp sgs order-number-migrate
 *     wp sgs order-number-migrate --apply
 *     wp sgs order-number-migrate --apply --prefix=EC-
 *     wp sgs order-number-migrate --rollback=/path/outside/web/root/motion-migrate-20261022-ab12.json
 */
final class Sgs_Order_Number_Migrate_Command {

	const BATCH = 200;

	/**
	 * Posts holding an `ordersNumberPrefix` the sweep could not move, one line each.
	 *
	 * @var string[]
	 */
	private $skipped = array();

	/**
	 * Entry point.
	 *
	 * @param string[]             $args       Positional arguments (unused).
	 * @param array<string,string> $assoc_args Named arguments.
	 */
	public function __invoke( array $args, array $assoc_args ): void {
		unset( $args );
		if ( isset( $assoc_args['rollback'] ) ) {
			if ( isset( $assoc_args['dry-run'] ) || isset( $assoc_args['apply'] ) ) {
				\WP_CLI::error( '--rollback cannot be combined with --dry-run or --apply.' );
			}
			$this->rollback( (string) $assoc_args['rollback'] );
			return;
		}
		if ( isset( $assoc_args['apply'] ) && isset( $assoc_args['dry-run'] ) ) {
			\WP_CLI::error( '--apply and --dry-run cannot be used together.' );
		}
		$types   = $this->resolve_types( isset( $assoc_args['post_type'] ) ? (string) $assoc_args['post_type'] : '' );
		$post_id = isset( $assoc_args['post'] ) ? absint( $assoc_args['post'] ) : 0;
		$rows    = $this->collect( new Sgs_Order_Number_Folder(), $types, $post_id );
		$prefix  = $this->site_prefix( $rows, isset( $assoc_args['prefix'] ) ? trim( (string) $assoc_args['prefix'] ) : '' );
		$this->print_diff( $rows, $prefix );
		if ( ! isset( $assoc_args['apply'] ) ) {
			\WP_CLI::success( 'Dry run: nothing was written. Re-run with --apply to write.' );
			return;
		}
		$this->apply( $rows, $prefix );
	}

	/**
	 * The site prefix the sweep sets: the one prefix the blocks hold (or `--prefix`), or '' when there is nothing to set. Stops the run
	 * when the blocks hold different prefixes and `--prefix` does not choose, or the site setting already holds another prefix.
	 *
	 * @param array<int,array<string,mixed>> $rows     Rows from `collect()`.
	 * @param string                         $explicit The `--prefix` value, or ''.
	 * @return string
	 */
	private function site_prefix( array $rows, string $explicit ): string {
		$found = array();
		foreach ( $rows as $row ) {
			$found = array_merge( $found, $row['result']['prefixes'] );
		}
		$found = array_values( array_unique( $found ) );
		if ( '' !== $explicit ) {
			$wanted = Order_Number::sanitize( array( 'prefix' => $explicit ) )['prefix'];
		} elseif ( count( $found ) > 1 ) {
			\WP_CLI::error( 'Account blocks hold different order number prefixes (' . implode( ', ', $found ) . '); the site has one. Re-run with --prefix=<the one to use>.' );
		} else {
			$wanted = array() === $found ? '' : Order_Number::sanitize( array( 'prefix' => $found[0] ) )['prefix'];
		}
		$held = Order_Number::prefix();
		if ( '' !== $wanted && '' !== $held && $held !== $wanted ) {
			\WP_CLI::error( sprintf( 'The site order number prefix is already "%s", the blocks hold "%s". Nothing was written; change one so they agree, or pass --prefix=%s to keep the site\'s.', $held, $wanted, $held ) );
		}
		return $wanted;
	}

	/**
	 * The post types to sweep.
	 *
	 * @param string $requested Comma-separated list, or empty for all.
	 * @return string[]
	 */
	private function resolve_types( string $requested ): array {
		$covered = Sgs_Motion_Migrate_Runner::post_types( array_values( get_post_types() ) );
		if ( '' === $requested ) {
			return $covered;
		}
		$types = array_values( array_filter( array_map( 'sanitize_key', explode( ',', $requested ) ) ) );
		$bad   = array_diff( $types, $covered );
		if ( array() !== $bad || array() === $types ) {
			\WP_CLI::error( 'Unknown or non-block post type(s): ' . implode( ', ', $bad ) . '. Covered: ' . implode( ', ', $covered ) );
		}
		return $types;
	}

	/**
	 * Rewrite every matching post.
	 *
	 * @param Sgs_Order_Number_Folder $folder  Folder.
	 * @param string[]              $types   Post types.
	 * @param int                   $post_id One post, or 0 for all.
	 * @return array<int,array<string,mixed>> One row per post that has a change.
	 */
	private function collect( Sgs_Order_Number_Folder $folder, array $types, int $post_id ): array {
		global $wpdb;
		$rows    = array();
		$last_id = 0;
		$fetched = 0;
		$marks   = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		$one     = $post_id > 0 ? ' AND ID = %d' : '';
		do {
			$params = array_merge( $types, array( '%wp:sgs/account%', $last_id ), $post_id > 0 ? array( $post_id ) : array(), array( self::BATCH ) );
			$posts  = $wpdb->get_results( // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- placeholders are generated; a one-off sweep.
				$wpdb->prepare( "SELECT ID, post_type, post_status, post_title, post_modified_gmt, post_content FROM {$wpdb->posts} WHERE post_type IN ({$marks}) AND post_status NOT IN ('auto-draft','trash') AND post_content LIKE %s AND ID > %d{$one} ORDER BY ID ASC LIMIT %d", $params ), // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared, WordPress.DB.PreparedSQLPlaceholders.ReplacementsWrongNumber
				ARRAY_A
			);
			foreach ( is_array( $posts ) ? $posts : array() as $post ) {
				$last_id = (int) $post['ID'];
				$result  = $folder->migrate_content( (string) $post['post_content'] );
				foreach ( $result['skipped'] as $why ) {
					$this->skipped[] = sprintf( 'Skipped in post %d (%s) "%s": %s.', $last_id, $post['post_type'], $post['post_title'], $why );
				}
				if ( ! $result['changed'] ) {
					continue;
				}
				$rows[] = array(
					'ID'                => $last_id,
					'post_type'         => (string) $post['post_type'],
					'post_status'       => (string) $post['post_status'],
					'post_title'        => (string) $post['post_title'],
					'post_modified_gmt' => (string) $post['post_modified_gmt'],
					'post_content'      => (string) $post['post_content'],
					'result'            => $result,
				);
			}
			$fetched = is_array( $posts ) ? count( $posts ) : 0;
		} while ( self::BATCH === $fetched );
		return $rows;
	}

	/**
	 * Print the per-post diff and a summary.
	 *
	 * @param array<int,array<string,mixed>> $rows   Rows from `collect()`.
	 * @param string                         $prefix The site prefix the sweep sets, or ''.
	 */
	private function print_diff( array $rows, string $prefix ): void {
		$blocks = 0;
		foreach ( $rows as $row ) {
			\WP_CLI::log( sprintf( 'Post %d (%s) "%s"', $row['ID'], $row['post_type'], $row['post_title'] ) );
			foreach ( $row['result']['changes'] as $change ) {
				++$blocks;
				\WP_CLI::log( sprintf( '  account %d: ordersNumberPrefix %s leaves the block', $change['block'], wp_json_encode( $change['from'] ) ) );
			}
		}
		foreach ( $this->skipped as $line ) {
			\WP_CLI::warning( $line );
		}
		\WP_CLI::log( '' === $prefix ? 'The site order number prefix stays as it is.' : sprintf( 'The site order number prefix becomes "%s" (it prints before every order number on the site).', $prefix ) );
		\WP_CLI::log( sprintf( '%d post(s) with changes, %d account block(s) cleared of their own prefix, %d left as stored.', count( $rows ), $blocks, count( $this->skipped ) ) );
	}

	/**
	 * Back up, then write.
	 *
	 * @param array<int,array<string,mixed>> $rows   Rows from `collect()`.
	 * @param string                         $prefix The site prefix to set, or ''.
	 */
	private function apply( array $rows, string $prefix ): void {
		if ( ! Sgs_Motion_Migrate_Lock::available() ) {
			\WP_CLI::error( 'wp_check_post_lock() is not available, so editor locks cannot be checked. Nothing was written.' );
		}
		$locked = 0;
		$split  = Sgs_Motion_Migrate_Lock::partition( $rows );
		foreach ( $split['locked'] as $id => $user ) {
			++$locked;
			\WP_CLI::warning( sprintf( 'Skipped post %d: user %d has it open in the editor.', $id, $user ) );
		}
		$todo = $split['free'];
		if ( array() === $todo ) {
			// No post changes, so there is nothing to back up: the prefix alone is set.
			$this->set_site_prefix( $prefix );
			$this->finish( 0, $locked, '' );
			return;
		}
		$dir = Sgs_Motion_Migrate_Backup::resolve_directory( ABSPATH, Sgs_Motion_Migrate_Backup::default_candidates(), isset( $_SERVER['DOCUMENT_ROOT'] ) ? (string) $_SERVER['DOCUMENT_ROOT'] : null ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput -- CLI, compared as a path only.
		if ( null === $dir ) {
			\WP_CLI::error( 'No writable backup directory outside the web root. Nothing was written.' );
		}
		$backup = Sgs_Motion_Migrate_Backup::write(
			array_map(
				static function ( array $row ): array {
					return array(
						'ID'           => $row['ID'],
						'post_type'    => $row['post_type'],
						'post_content' => $row['post_content'],
					);
				},
				$todo
			),
			$dir,
			home_url()
		);
		if ( null === $backup ) {
			\WP_CLI::error( 'The backup could not be written and verified. Nothing was written.' );
		}
		\WP_CLI::log( 'Backup: ' . $backup );
		// The prefix is set only once the lock check passed and the backup is on disk: a refused run writes nothing.
		$this->set_site_prefix( $prefix );
		$before  = $this->published_counts();
		$written = 0;
		foreach ( $todo as $row ) {
			$user = Sgs_Motion_Migrate_Lock::owner( $row['ID'] );
			if ( $user > 0 ) {
				++$locked;
				\WP_CLI::warning( sprintf( 'Skipped post %d: user %d opened it in the editor during the run.', $row['ID'], $user ) );
				continue;
			}
			$this->write_post( $row, $backup );
			++$written;
		}
		$after = $this->published_counts();
		if ( $after !== $before ) {
			\WP_CLI::error( sprintf( 'Published counts changed (before %s, after %s). Stopped. Roll back with: wp sgs order-number-migrate --rollback=%s', wp_json_encode( $before ), wp_json_encode( $after ), $backup ) );
		}
		$this->finish( $written, $locked, $backup );
	}

	/**
	 * Set the site order number prefix when one is given and differs from the saved one.
	 *
	 * @param string $prefix The prefix the rows hold (or `--prefix`), '' when none.
	 */
	private function set_site_prefix( string $prefix ): void {
		if ( '' !== $prefix && Order_Number::prefix() !== $prefix ) {
			update_option( Order_Number::OPTION, array( 'prefix' => $prefix ) );
			\WP_CLI::log( sprintf( 'Site order number prefix set to "%s".', $prefix ) );
		}
	}

	/**
	 * Write one post, then re-read it and check the write.
	 *
	 * @param array<string,mixed> $row    Post row.
	 * @param string              $backup Backup path, for the rollback hint.
	 */
	private function write_post( array $row, string $backup ): void {
		global $wpdb;
		$hint = sprintf( 'Roll back with: wp sgs order-number-migrate --rollback=%s', $backup );
		$done = $wpdb->update( $wpdb->posts, array( 'post_content' => $row['result']['content'] ), array( 'ID' => $row['ID'] ), array( '%s' ), array( '%d' ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- no save hooks on purpose.
		if ( false === $done ) {
			\WP_CLI::error( sprintf( 'Writing post %d failed. %s', $row['ID'], $hint ) );
		}
		clean_post_cache( $row['ID'] );
		$back = $wpdb->get_row( $wpdb->prepare( "SELECT post_content, post_status FROM {$wpdb->posts} WHERE ID = %d", $row['ID'] ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the write must be read back uncached.
		if ( ! is_array( $back ) || $back['post_content'] !== $row['result']['content'] || $back['post_status'] !== $row['post_status'] ) {
			\WP_CLI::error( sprintf( 'Post %d does not read back as written (content or status differs). Stopped. %s', $row['ID'], $hint ) );
		}
		if ( has_action( 'litespeed_purge_post' ) ) {
			do_action( 'litespeed_purge_post', $row['ID'] ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals -- LiteSpeed Cache's own action.
		}
	}

	/**
	 * Report the run; exit non-zero when posts were skipped as locked.
	 *
	 * @param int    $written Posts written.
	 * @param int    $locked  Posts skipped as locked.
	 * @param string $backup  Backup path, or empty.
	 */
	private function finish( int $written, int $locked, string $backup ): void {
		$summary = sprintf( 'Wrote %d post(s); published counts unchanged.%s', $written, '' === $backup ? '' : ' Roll back with: wp sgs order-number-migrate --rollback=' . $backup );
		if ( $locked > 0 ) {
			\WP_CLI::log( $summary );
			\WP_CLI::error( sprintf( '%d post(s) skipped (locked), re-run when they are closed.', $locked ) );
		}
		\WP_CLI::success( 0 === $written ? 'Nothing to write.' : $summary );
	}

	/**
	 * Published post counts per post type.
	 *
	 * @return array<string,int>
	 */
	private function published_counts(): array {
		global $wpdb;
		$rows   = $wpdb->get_results( $wpdb->prepare( "SELECT post_type, COUNT(*) AS total FROM {$wpdb->posts} WHERE post_status = %s GROUP BY post_type", 'publish' ), ARRAY_A ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- a count must not be cached.
		$counts = array();
		foreach ( is_array( $rows ) ? $rows : array() as $row ) {
			$counts[ (string) $row['post_type'] ] = (int) $row['total'];
		}
		ksort( $counts );
		return $counts;
	}

	/**
	 * Restore a backup file.
	 *
	 * @param string $file Backup path.
	 */
	private function rollback( string $file ): void {
		$result = Sgs_Motion_Migrate_Backup::restore( $file );
		if ( null === $result ) {
			\WP_CLI::error( 'Cannot read a backup at ' . $file );
		}
		if ( array() !== $result['failed'] ) {
			\WP_CLI::error( sprintf( 'Restored %d post(s); failed on: %s', $result['restored'], implode( ', ', $result['failed'] ) ) );
		}
		\WP_CLI::success( sprintf( 'Restored %d post(s).', $result['restored'] ) );
	}
}
