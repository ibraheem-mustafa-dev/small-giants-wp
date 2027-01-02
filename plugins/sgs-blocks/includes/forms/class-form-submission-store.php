<?php
/**
 * Every read and write of stored form submissions that the admin side makes.
 *
 * The submissions screen, the admin REST routes and the privacy eraser all go through this class, so a deleted
 * submission always takes its uploaded files with it and every CSV is written the same way.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * Stored form submissions.
 */
final class Form_Submission_Store {

	/** Post meta on an uploaded file naming the submission it arrived with. */
	const FILE_SUBMISSION_META = '_sgs_form_submission_id';

	/** Statuses left out of the "All" view: dealt with, or junk. */
	const HIDDEN_FROM_ALL = [ 'archived', 'spam' ];

	/**
	 * The submissions table's name.
	 *
	 * @return string
	 */
	public static function table(): string {
		global $wpdb;
		return $wpdb->prefix . 'sgs_form_submissions';
	}

	/**
	 * Whether the submissions table exists on this site.
	 *
	 * @return bool
	 */
	public static function table_exists(): bool {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return self::table() === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( self::table() ) ) );
	}

	/**
	 * The statuses a submission can have, with their labels.
	 *
	 * @return array<string, string>
	 */
	public static function statuses(): array {
		return [
			'new'      => __( 'New', 'sgs-blocks' ),
			'read'     => __( 'Read', 'sgs-blocks' ),
			'replied'  => __( 'Replied', 'sgs-blocks' ),
			'archived' => __( 'Archived', 'sgs-blocks' ),
			'spam'     => __( 'Spam', 'sgs-blocks' ),
		];
	}

	/**
	 * Build the WHERE clause for a set of filters.
	 *
	 * @param array $filters 'form_id', 'status' ('' means every status except HIDDEN_FROM_ALL), 'from' and 'to'
	 *                       (YYYY-MM-DD, both days included), 'search' (matched inside the submitted values),
	 *                       'every_status' (true to leave HIDDEN_FROM_ALL in).
	 * @return array{0: string, 1: array} SQL with placeholders, and its values.
	 */
	private static function where( array $filters ): array {
		global $wpdb;

		$sql  = 'WHERE 1=1';
		$args = [];

		if ( '' !== ( $filters['form_id'] ?? '' ) ) {
			$sql   .= ' AND form_id = %s';
			$args[] = $filters['form_id'];
		}
		if ( '' !== ( $filters['status'] ?? '' ) ) {
			$sql   .= ' AND status = %s';
			$args[] = $filters['status'];
		} elseif ( empty( $filters['every_status'] ) ) {
			$sql .= ' AND status NOT IN (' . implode( ', ', array_fill( 0, count( self::HIDDEN_FROM_ALL ), '%s' ) ) . ')';
			$args = array_merge( $args, self::HIDDEN_FROM_ALL );
		}
		if ( self::is_date( $filters['from'] ?? '' ) ) {
			$sql   .= ' AND created_at >= %s';
			$args[] = $filters['from'] . ' 00:00:00';
		}
		if ( self::is_date( $filters['to'] ?? '' ) ) {
			$sql   .= ' AND created_at <= %s';
			$args[] = $filters['to'] . ' 23:59:59';
		}
		if ( '' !== ( $filters['search'] ?? '' ) ) {
			// The answers only, never the field names beside them. The column is JSON text: MariaDB keeps it as written
			// ("\u00a3", "\/"), MySQL rewrites it in plain UTF-8 ("£", "/").
			$answers = "LOWER( CAST( JSON_EXTRACT( data, '$.*' ) AS CHAR ) )";
			$sql    .= " AND ( {$answers} LIKE %s OR {$answers} LIKE %s )";
			foreach ( [ 0, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ] as $flags ) {
				$needle = mb_strtolower( mb_substr( (string) wp_json_encode( $filters['search'], $flags ), 1, -1 ) );
				$args[] = '%' . $wpdb->esc_like( $needle ) . '%';
			}
		}

		return [ $sql, $args ];
	}

	/**
	 * Whether a value is a real YYYY-MM-DD date.
	 *
	 * @param mixed $value Value to check.
	 * @return bool
	 */
	public static function is_date( $value ): bool {
		return is_string( $value )
			&& 1 === preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m )
			&& checkdate( (int) $m[2], (int) $m[3], (int) $m[1] );
	}

	/**
	 * Submissions matching the filters, newest first.
	 *
	 * @param array $filters See where().
	 * @param int   $limit   Most rows to return.
	 * @param int   $offset  Rows to skip.
	 * @param bool  $oldest  Oldest first instead.
	 * @return object[]
	 */
	public static function find( array $filters, int $limit = 20, int $offset = 0, bool $oldest = false ): array {
		global $wpdb;
		list( $where, $args ) = self::where( $filters );
		$order                = $oldest ? 'ASC' : 'DESC';
		$table                = self::table();

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return (array) $wpdb->get_results(
			// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- table name, fixed order, placeholders built above.
			$wpdb->prepare( "SELECT * FROM {$table} {$where} ORDER BY created_at {$order}, id {$order} LIMIT %d OFFSET %d", ...array_merge( $args, [ $limit, $offset ] ) )
		);
	}

	/**
	 * How many submissions match the filters.
	 *
	 * @param array $filters See where().
	 * @return int
	 */
	public static function count( array $filters ): int {
		global $wpdb;
		list( $where, $args ) = self::where( $filters );
		$table                = self::table();

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare -- as find().
		return (int) $wpdb->get_var( $args ? $wpdb->prepare( "SELECT COUNT(*) FROM {$table} {$where}", ...$args ) : "SELECT COUNT(*) FROM {$table} {$where}" );
	}

	/**
	 * One submission.
	 *
	 * @param int $id Submission ID.
	 * @return object|null
	 */
	public static function get( int $id ): ?object {
		global $wpdb;
		$table = self::table();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", $id ) );
		return $row ? $row : null;
	}

	/**
	 * Every form that has submissions: its identifier and the name to show for it.
	 *
	 * @return array<string, string>
	 */
	public static function forms(): array {
		global $wpdb;
		$table = self::table();
		$names = [];
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared,PluginCheck.Security.DirectDB.UnescapedDBParameter -- fixed table name, no input.
		foreach ( (array) $wpdb->get_col( "SELECT DISTINCT form_id FROM {$table}" ) as $form_id ) {
			$names[ $form_id ] = self::form_name( (string) $form_id );
		}
		asort( $names, SORT_NATURAL | SORT_FLAG_CASE );
		return $names;
	}

	/**
	 * The name to show for a form: its saved post's title, whatever that post's status, else its humanised identifier.
	 *
	 * @param string $form_id Form identifier.
	 * @return string
	 */
	public static function form_name( string $form_id ): string {
		$post = get_page_by_path( $form_id, OBJECT, 'sgs_form' );
		if ( $post instanceof \WP_Post && '' !== trim( $post->post_title ) ) {
			return $post->post_title;
		}
		return ucfirst( str_replace( [ '-', '_' ], ' ', $form_id ) );
	}

	/**
	 * Set the status of one or more submissions.
	 *
	 * @param int[]  $ids    Submission IDs.
	 * @param string $status A key of statuses().
	 * @return int Rows changed.
	 */
	public static function set_status( array $ids, string $status ): int {
		global $wpdb;
		if ( ! isset( self::statuses()[ $status ] ) ) {
			return 0;
		}
		$changed = 0;
		foreach ( array_unique( array_filter( array_map( 'absint', $ids ) ) ) as $id ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$changed += (int) $wpdb->update( self::table(), [ 'status' => $status ], [ 'id' => $id ], [ '%s' ], [ '%d' ] );
		}
		return $changed;
	}

	/**
	 * Save the admin's notes on a submission.
	 *
	 * @param int    $id    Submission ID.
	 * @param string $notes Notes, already sanitised.
	 * @return bool
	 */
	public static function set_notes( int $id, string $notes ): bool {
		global $wpdb;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
		return false !== $wpdb->update( self::table(), [ 'notes' => $notes ], [ 'id' => $id ], [ '%s' ], [ '%d' ] );
	}

	/**
	 * Delete submissions and the files that arrived with them.
	 *
	 * @param int[] $ids Submission IDs.
	 * @return array{submissions: int, files: int} How many of each were deleted.
	 */
	public static function delete( array $ids ): array {
		global $wpdb;
		$deleted = [
			'submissions' => 0,
			'files'       => 0,
		];

		foreach ( array_unique( array_filter( array_map( 'absint', $ids ) ) ) as $id ) {
			$row = self::get( $id );
			if ( null === $row ) {
				continue;
			}
			// Files first: once the row is gone nothing else records which files were its.
			$deleted['files'] += self::delete_files( $row );
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching
			$deleted['submissions'] += (int) $wpdb->delete( self::table(), [ 'id' => $id ], [ '%d' ] );
		}

		return $deleted;
	}

	/**
	 * The submissions of one form received before a moment, oldest first.
	 *
	 * @param string $form_id Form identifier.
	 * @param string $before  `Y-m-d H:i:s` in the site's time.
	 * @param int    $limit   Most to return.
	 * @return int[]
	 */
	public static function ids_before( string $form_id, string $before, int $limit ): array {
		global $wpdb;
		$table = self::table();
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return array_map( 'intval', (array) $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE form_id = %s AND created_at < %s ORDER BY created_at ASC LIMIT %d", $form_id, $before, $limit ) ) );
	}

	/**
	 * Delete uploads that no submission and no shop order holds.
	 *
	 * @param int $days  Age a file must reach first.
	 * @param int $limit Most to delete.
	 * @return int Files deleted.
	 */
	public static function delete_loose_files( int $days, int $limit ): int {
		$ids = get_posts(
			[
				'post_type'   => 'attachment',
				'post_status' => 'any',
				'numberposts' => $limit,
				'fields'      => 'ids',
				'orderby'     => 'ID',
				'order'       => 'ASC',
				'date_query'  => [ [ 'before' => $days . ' days ago' ] ],
				'meta_query'  => [ // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- once a day, in the background.
					'relation' => 'AND',
					[
						'key'     => Form_Upload::UPLOAD_META_KEY,
						'compare' => 'EXISTS',
					],
					[
						'key'     => '_sgs_flow_upload_owner', // SGS_FLOW_FILE_OWNER_META: an order's file.
						'compare' => 'NOT EXISTS',
					],
					[
						'relation' => 'OR',
						[
							'key'     => self::FILE_SUBMISSION_META,
							'compare' => 'NOT EXISTS',
						],
						[
							'key'   => self::FILE_SUBMISSION_META,
							'value' => '0',
						],
					],
				],
			]
		);

		$deleted = 0;
		foreach ( $ids as $id ) {
			if ( ! self::is_listed( (int) $id ) && wp_delete_attachment( (int) $id, true ) ) {
				++$deleted;
			}
		}
		return $deleted;
	}

	/**
	 * Whether any submission's own file list names a file. Files stored before they were marked with their submission
	 * are known only from there.
	 *
	 * @param int $file_id Attachment ID.
	 * @return bool
	 */
	private static function is_listed( int $file_id ): bool {
		global $wpdb;
		$table = self::table();
		// The ID is followed by a comma or a brace, with or without a space before it (MySQL rewrites JSON with spaces).
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery,WordPress.DB.DirectDatabaseQuery.NoCaching,WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT 1 FROM {$table} WHERE CAST( files AS CHAR ) REGEXP %s LIMIT 1", '"id": ?"?' . $file_id . '"? ?[,}]' ) );
	}

	/**
	 * Delete a submission's uploaded files. Only ever touches an attachment Form_Upload made which no other
	 * submission or order owns: the stored file list is otherwise untrusted.
	 *
	 * @param object $row Submission row.
	 * @return int Files removed from disk.
	 */
	private static function delete_files( object $row ): int {
		$removed = 0;
		foreach ( self::files( $row ) as $file ) {
			if ( ! $file['available'] || ! self::owns_file( (int) $row->id, $file['id'] ) ) {
				continue;
			}
			$path = get_attached_file( $file['id'] );
			// Deleting the attachment also deletes its private file (Form_Upload::delete_private_file()).
			wp_delete_attachment( $file['id'], true );
			if ( ! $path || ! file_exists( $path ) ) {
				++$removed;
			}
		}
		return $removed;
	}

	/**
	 * Whether a file belongs to a submission. A file stored before files were marked with their submission has no mark
	 * and belongs to the submission that lists it.
	 *
	 * @param int $submission_id Submission ID.
	 * @param int $file_id       Attachment ID.
	 * @return bool
	 */
	private static function owns_file( int $submission_id, int $file_id ): bool {
		$owner = get_post_meta( $file_id, self::FILE_SUBMISSION_META, true );
		return '' === $owner || (int) $owner === $submission_id;
	}

	/**
	 * Whether a newly submitted file may be taken by a submission: made by Form_Upload, and not already taken by
	 * another submission or a shop order. The ID comes from the visitor's request.
	 *
	 * @param int $file_id Attachment ID.
	 * @return bool
	 */
	public static function file_is_free( int $file_id ): bool {
		return $file_id > 0
			&& (bool) get_post_meta( $file_id, Form_Upload::UPLOAD_META_KEY, true )
			&& '' === get_post_meta( $file_id, self::FILE_SUBMISSION_META, true )
			&& '' === get_post_meta( $file_id, '_sgs_flow_upload_owner', true ) // SGS_FLOW_FILE_OWNER_META: an order's file.
			&& ! self::is_listed( $file_id );
	}

	/**
	 * Mark files as belonging to a submission.
	 *
	 * @param int[] $file_ids      Attachment IDs.
	 * @param int   $submission_id Submission ID, or 0 when the form does not store its submissions.
	 */
	public static function claim_files( array $file_ids, int $submission_id ): void {
		foreach ( $file_ids as $file_id ) {
			update_post_meta( (int) $file_id, self::FILE_SUBMISSION_META, $submission_id );
		}
	}

	/**
	 * The files that arrived with a submission.
	 *
	 * @param object $row Submission row.
	 * @return array<int, array{id: int, name: string, size: int, available: bool}> `available` is false when the file
	 *                                                                              can no longer be downloaded.
	 */
	public static function files( object $row ): array {
		$stored = $row->files ? json_decode( (string) $row->files, true ) : [];
		$files  = [];
		foreach ( is_array( $stored ) ? $stored : [] as $file ) {
			$id = absint( $file['id'] ?? 0 );
			if ( ! $id ) {
				continue;
			}
			$path    = get_attached_file( $id );
			$files[] = [
				'id'        => $id,
				'name'      => Form_Upload::original_name( $id, (string) ( $file['name'] ?? '' ) ),
				'size'      => (int) ( $file['size'] ?? 0 ),
				'available' => (bool) get_post_meta( $id, Form_Upload::UPLOAD_META_KEY, true ) && $path && file_exists( $path ),
			];
		}
		return $files;
	}

	/**
	 * A submission's values, decoded.
	 *
	 * @param object $row Submission row.
	 * @return array<string, mixed>
	 */
	public static function values( object $row ): array {
		$values = json_decode( (string) $row->data, true );
		return is_array( $values ) ? $values : [];
	}

	/**
	 * Write submissions as CSV: details first, then one column per submitted field.
	 *
	 * @param resource $handle  Open stream.
	 * @param array    $filters See where().
	 */
	public static function write_csv( $handle, array $filters ): void {
		$meta_cols  = [ 'id', 'form_id', 'status', 'created_at', 'ip_address', 'user_id', 'notes' ];
		$field_keys = [];
		$found      = 0;
		$batch      = 200;

		// Two passes in batches, so a large export never holds every row in memory.
		for ( $offset = 0; $rows = self::find( $filters, $batch, $offset, true ); $offset += $batch ) { // phpcs:ignore Generic.CodeAnalysis.AssignmentInCondition.Found
			foreach ( $rows as $row ) {
				++$found;
				$field_keys += array_fill_keys( array_keys( self::values( $row ) ), true );
			}
		}
		$field_keys = array_map( 'strval', array_keys( $field_keys ) );

		if ( ! $found ) {
			fputcsv( $handle, [ __( 'No submissions found.', 'sgs-blocks' ) ], ',', '"', '' );
			return;
		}

		fputcsv( $handle, array_merge( $meta_cols, $field_keys, [ 'files' ] ), ',', '"', '' );

		for ( $offset = 0; $rows = self::find( $filters, $batch, $offset, true ); $offset += $batch ) { // phpcs:ignore Generic.CodeAnalysis.AssignmentInCondition.Found
			foreach ( $rows as $row ) {
				$values = self::values( $row );
				$line   = [];
				foreach ( $meta_cols as $col ) {
					$line[] = self::csv_cell( $row->$col ?? '' );
				}
				foreach ( $field_keys as $key ) {
					$line[] = self::csv_cell( $values[ $key ] ?? '' );
				}
				$line[] = self::csv_cell( wp_list_pluck( self::files( $row ), 'name' ) );
				fputcsv( $handle, $line, ',', '"', '' );
			}
		}
	}

	/**
	 * One CSV cell. Text a spreadsheet would run as a formula gets a leading apostrophe; a phone number or a plain
	 * negative number is left alone.
	 *
	 * @param mixed $value Scalar or list of scalars.
	 * @return string
	 */
	public static function csv_cell( $value ): string {
		$text = is_array( $value ) ? implode( ', ', array_filter( $value, 'is_scalar' ) ) : (string) $value;
		if ( 1 === preg_match( '/^[=+\-@\t\r]/', $text ) && 1 !== preg_match( '/^[+\-][\d\s().]+$/', $text ) ) {
			return "'" . $text;
		}
		return $text;
	}
}
