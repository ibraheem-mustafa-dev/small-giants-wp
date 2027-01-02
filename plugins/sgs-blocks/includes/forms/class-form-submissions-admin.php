<?php
/**
 * SGS > Form submissions: the screen where a site's admins read what its forms received (Spec 04, Submissions View).
 *
 * A list with filters, bulk actions and a CSV export, and one page per submission with every answer under the form's
 * own labels, its files to download, a status and private notes. Open to administrators and whoever this site's admin names
 * ({@see Form_Access}), the same gate as the file download and the admin REST routes: submissions hold personal data.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * Form submissions screen.
 */
final class Form_Submissions_Admin {

	/** Who may read submissions. */
	const CAP = Form_Access::CAP;

	/** The screen's own slug. */
	const PAGE_SLUG = 'sgs-form-submissions';

	/** The admin-post.php actions, also their nonce actions (the delete link's is per submission). */
	const SAVE_ACTION   = 'sgs_form_submission_save';
	const DELETE_ACTION = 'sgs_form_submission_delete';
	const EXPORT_ACTION = 'sgs_form_submissions_export';

	/** The nonce action WP_List_Table prints for its bulk form. */
	const BULK_NONCE = 'bulk-submissions';

	/** Wire WP hooks. */
	public static function register(): void {
		add_action( 'admin_post_' . self::SAVE_ACTION, [ __CLASS__, 'handle_save' ] );
		add_action( 'admin_post_' . self::DELETE_ACTION, [ __CLASS__, 'handle_delete' ] );
		add_action( 'admin_post_' . self::EXPORT_ACTION, [ __CLASS__, 'handle_export' ] );
		add_action( 'admin_enqueue_scripts', [ __CLASS__, 'enqueue_assets' ] );
	}

	/**
	 * Add the submenu, with a count of unread submissions. Called by Sgs_Block_CPTs::register_submenus() so it sits
	 * directly below Forms.
	 */
	public static function register_submenu(): void {
		self::mark_opened_read();

		$title = __( 'Form submissions', 'sgs-blocks' );
		$hook  = add_submenu_page(
			\SGS\Blocks\Sgs_Admin_Menu::MENU_SLUG,
			$title,
			$title . self::unread_bubble(),
			self::CAP,
			self::PAGE_SLUG,
			[ __CLASS__, 'render_page' ]
		);
		if ( $hook ) {
			add_action( 'load-' . $hook, [ __CLASS__, 'handle_bulk' ] );
		}
	}

	/** The submission this request opens (`&submission=<id>`), or 0 for the list. */
	private static function opened_id(): int {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- names the entry to show; every caller checks the capability.
		return isset( $_GET['submission'] ) && is_scalar( $_GET['submission'] ) ? absint( wp_unslash( $_GET['submission'] ) ) : 0;
	}

	/** Opening a new submission marks it read, before the menu counts what is unread. */
	private static function mark_opened_read(): void {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- which admin screen is open; the capability is checked here.
		if ( self::PAGE_SLUG !== ( $_GET['page'] ?? '' ) || ! self::opened_id() || ! current_user_can( self::CAP ) || ! Form_Submission_Store::table_exists() ) {
			return;
		}
		$row = Form_Submission_Store::get( self::opened_id() );
		if ( null !== $row && 'new' === $row->status ) {
			Form_Submission_Store::set_status( [ (int) $row->id ], 'read' );
		}
	}

	/**
	 * The menu's count of new submissions.
	 *
	 * @return string Trusted HTML, or '' when there are none.
	 */
	private static function unread_bubble(): string {
		if ( ! current_user_can( self::CAP ) || ! Form_Submission_Store::table_exists() ) {
			return '';
		}
		$count = Form_Submission_Store::count( [ 'status' => 'new' ] );
		if ( ! $count ) {
			return '';
		}
		return sprintf(
			' <span class="awaiting-mod"><span class="pending-count" aria-hidden="true">%1$s</span><span class="screen-reader-text">%2$s</span></span>',
			esc_html( number_format_i18n( $count ) ),
			/* translators: %s: number of new submissions. */
			esc_html( sprintf( _n( '%s new submission', '%s new submissions', $count, 'sgs-blocks' ), number_format_i18n( $count ) ) )
		);
	}

	/**
	 * Styles and the delete confirmation, on this screen only.
	 *
	 * @param string $hook_suffix Current admin page hook suffix.
	 */
	public static function enqueue_assets( string $hook_suffix ): void {
		if ( false === strpos( $hook_suffix, self::PAGE_SLUG ) ) {
			return;
		}
		wp_enqueue_style( 'sgs-form-submissions-admin', SGS_BLOCKS_URL . 'assets/css/form-submissions-admin.css', [], (string) filemtime( SGS_BLOCKS_PATH . 'assets/css/form-submissions-admin.css' ) );
		wp_enqueue_script( 'sgs-form-submissions-admin', SGS_BLOCKS_URL . 'assets/js/form-submissions-admin.js', [], (string) filemtime( SGS_BLOCKS_PATH . 'assets/js/form-submissions-admin.js' ), true );
		wp_add_inline_script(
			'sgs-form-submissions-admin',
			'window.sgsFormSubmissions = ' . wp_json_encode( [ 'confirm' => __( 'Delete permanently, with any files? This cannot be undone.', 'sgs-blocks' ) ] ) . ';',
			'before'
		);
	}

	// -------------------------------------------------------------------------
	// Addresses
	// -------------------------------------------------------------------------

	/**
	 * The list's address with filters in force.
	 *
	 * @param array<string, string> $filters See Form_Submission_Store::find().
	 * @return string
	 */
	public static function list_url( array $filters = [] ): string {
		$args = [
			'page'   => self::PAGE_SLUG,
			'form'   => $filters['form_id'] ?? '',
			'status' => $filters['status'] ?? '',
			'from'   => $filters['from'] ?? '',
			'to'     => $filters['to'] ?? '',
			's'      => $filters['search'] ?? '',
			'paged'  => $filters['paged'] ?? '',
		];
		return add_query_arg( array_map( 'rawurlencode', array_filter( $args, 'strlen' ) ), admin_url( 'admin.php' ) );
	}

	/**
	 * One submission's address. Used in the owner email too: it needs a login, so it is safe to send.
	 *
	 * @param int $id Submission ID.
	 * @return string
	 */
	public static function entry_url( int $id ): string {
		return admin_url( 'admin.php?page=' . self::PAGE_SLUG . '&submission=' . $id );
	}

	/**
	 * The nonced delete link of one submission.
	 *
	 * @param int $id Submission ID.
	 * @return string
	 */
	public static function delete_url( int $id ): string {
		return wp_nonce_url( admin_url( 'admin-post.php?action=' . self::DELETE_ACTION . '&submission=' . $id ), self::DELETE_ACTION . '_' . $id );
	}

	// -------------------------------------------------------------------------
	// Display helpers
	// -------------------------------------------------------------------------

	/**
	 * Who a submission is from: a name field, else first and last name, else the email, else "Anonymous".
	 *
	 * @param array<string, mixed> $values Submitted values.
	 * @return array{name: string, email: string}
	 */
	public static function sender( array $values ): array {
		$text  = static fn( string $key ): string => is_scalar( $values[ $key ] ?? null ) ? trim( (string) $values[ $key ] ) : '';
		$email = Form_Mailer::extract_submitter_email( $values );

		$name = '';
		foreach ( [ 'name', 'full-name', 'full_name', 'fullname', 'your-name', 'your_name', 'yourname' ] as $key ) {
			$name = '' !== $name ? $name : $text( $key );
		}
		foreach ( [ [ 'firstname', 'lastname' ], [ 'first-name', 'last-name' ], [ 'first_name', 'last_name' ] ] as $pair ) {
			$name = '' !== $name ? $name : trim( $text( $pair[0] ) . ' ' . $text( $pair[1] ) );
		}
		if ( '' === $name ) {
			$name = '' !== $email ? $email : __( 'Anonymous', 'sgs-blocks' );
		}

		return [
			'name'  => $name,
			'email' => $email,
		];
	}

	/**
	 * A stored date in the site's own format. Submissions are stored in the site's time zone.
	 *
	 * @param string $mysql_date Stored date.
	 * @return string
	 */
	public static function format_date( string $mysql_date ): string {
		return (string) mysql2date( get_option( 'date_format' ) . ', ' . get_option( 'time_format' ), $mysql_date );
	}

	/**
	 * A status as a small label.
	 *
	 * @param string $status Status key.
	 * @return string Trusted HTML.
	 */
	public static function status_badge( string $status ): string {
		$label = Form_Submission_Store::statuses()[ $status ] ?? ucfirst( $status );
		return '<span class="sgs-submission-status sgs-submission-status--' . esc_attr( sanitize_html_class( $status ) ) . '">' . esc_html( $label ) . '</span>';
	}

	/**
	 * The filters named in the current address.
	 *
	 * @return array<string, string>
	 */
	private static function requested_filters(): array {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- reading filters changes nothing.
		$read = static fn( string $key ): string => isset( $_GET[ $key ] ) && is_string( $_GET[ $key ] ) ? sanitize_text_field( wp_unslash( $_GET[ $key ] ) ) : '';
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$status = sanitize_key( $read( 'status' ) );
		return [
			'form_id' => sanitize_key( $read( 'form' ) ),
			'status'  => isset( Form_Submission_Store::statuses()[ $status ] ) ? $status : '',
			'from'    => Form_Submission_Store::is_date( $read( 'from' ) ) ? $read( 'from' ) : '',
			'to'      => Form_Submission_Store::is_date( $read( 'to' ) ) ? $read( 'to' ) : '',
			'search'  => $read( 's' ),
		];
	}

	/**
	 * The page number asked for, as a list_url() filter. A search or a filter that changed starts again at page one.
	 *
	 * @param array<string, string> $filters Filters now in force.
	 * @return array<string, string> 'paged', or nothing for page one.
	 */
	private static function requested_page( array $filters ): array {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- reading a page number changes nothing.
		$page = isset( $_GET['paged'] ) && is_scalar( $_GET['paged'] ) ? absint( wp_unslash( $_GET['paged'] ) ) : 0;
		$from = isset( $_GET['_wp_http_referer'] ) && is_string( $_GET['_wp_http_referer'] ) ? sanitize_text_field( wp_unslash( $_GET['_wp_http_referer'] ) ) : '';
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$before = [];
		wp_parse_str( (string) wp_parse_url( $from, PHP_URL_QUERY ), $before );
		foreach ( [
			'form_id' => 'form',
			'status'  => 'status',
			'from'    => 'from',
			'to'      => 'to',
			'search'  => 's',
		] as $filter => $name ) {
			if ( $filters[ $filter ] !== (string) ( $before[ $name ] ?? '' ) ) {
				return [];
			}
		}
		return $page > 1 ? [ 'paged' => (string) $page ] : [];
	}

	// -------------------------------------------------------------------------
	// Screens
	// -------------------------------------------------------------------------

	/** Render the list, or one submission when the address names one. */
	public static function render_page(): void {
		self::require_cap();

		echo '<div class="wrap sgs-submissions">';
		self::render_notice();
		if ( ! Form_Submission_Store::table_exists() ) {
			echo '<h1>' . esc_html__( 'Form submissions', 'sgs-blocks' ) . '</h1>';
			echo '<p>' . esc_html__( 'The submissions store is missing. Deactivate and reactivate the SGS Blocks plugin to create it.', 'sgs-blocks' ) . '</p></div>';
			return;
		}

		$id = self::opened_id();
		if ( $id ) {
			self::render_entry( $id );
		} else {
			self::render_list();
		}
		echo '</div>';
	}

	/** The list. */
	private static function render_list(): void {
		require_once __DIR__ . '/class-form-submissions-table.php';

		$filters = self::requested_filters();
		$table   = new Form_Submissions_Table( $filters );
		$table->prepare_items();

		$export = wp_nonce_url( add_query_arg( 'action', self::EXPORT_ACTION, str_replace( admin_url( 'admin.php' ), admin_url( 'admin-post.php' ), self::list_url( $filters ) ) ), self::EXPORT_ACTION );

		echo '<h1 class="wp-heading-inline">' . esc_html__( 'Form submissions', 'sgs-blocks' ) . '</h1> ';
		echo '<a class="page-title-action" href="' . esc_url( $export ) . '">' . esc_html__( 'Export this list (CSV)', 'sgs-blocks' ) . '</a>';
		if ( current_user_can( 'manage_options' ) ) {
			echo ' <a class="page-title-action" href="' . esc_url( admin_url( 'options-general.php?page=sgs-forms' ) ) . '">' . esc_html__( 'Access and deletion', 'sgs-blocks' ) . '</a>';
		}
		echo '<hr class="wp-header-end" />';
		$table->views();
		echo '<form method="get" id="sgs-submissions-form">';
		echo '<input type="hidden" name="page" value="' . esc_attr( self::PAGE_SLUG ) . '" />';
		echo '<input type="hidden" name="status" value="' . esc_attr( $filters['status'] ) . '" />';
		$table->search_box( __( 'Search submissions', 'sgs-blocks' ), 'sgs-submissions' );
		$table->display();
		echo '</form>';
	}

	/**
	 * One submission.
	 *
	 * @param int $id Submission ID.
	 */
	private static function render_entry( int $id ): void {
		$row = Form_Submission_Store::get( $id );

		echo '<p><a href="' . esc_url( self::list_url() ) . '">&larr; ' . esc_html__( 'All submissions', 'sgs-blocks' ) . '</a></p>';
		if ( null === $row ) {
			echo '<h1>' . esc_html__( 'Submission not found', 'sgs-blocks' ) . '</h1>';
			echo '<p>' . esc_html__( 'It may have been deleted.', 'sgs-blocks' ) . '</p>';
			return;
		}

		$values = Form_Submission_Store::values( $row );
		$sender = self::sender( $values );

		echo '<h1>' . esc_html( $sender['name'] ) . '</h1>';
		echo '<p class="sgs-submission-summary">' . esc_html( Form_Submission_Store::form_name( (string) $row->form_id ) ) . ' &middot; ' . esc_html( self::format_date( (string) $row->created_at ) ) . ' ' . wp_kses_post( self::status_badge( (string) $row->status ) ) . '</p>';

		echo '<div class="sgs-submission-layout"><div class="sgs-submission-main">';
		self::render_answers( (string) $row->form_id, $values );
		self::render_files( $row );
		echo '</div><div class="sgs-submission-side">';
		self::render_manage( $row, $sender );
		self::render_details( $row );
		echo '</div></div>';
	}

	/**
	 * Every answer, under the form's own labels.
	 *
	 * @param string               $form_id Form identifier.
	 * @param array<string, mixed> $values  Submitted values.
	 */
	private static function render_answers( string $form_id, array $values ): void {
		$labels = Form_Submission_Labels::for_form( $form_id );

		echo '<h2>' . esc_html__( 'Answers', 'sgs-blocks' ) . '</h2>';
		echo '<table class="widefat striped sgs-submission-answers"><tbody>';
		$shown = 0;
		foreach ( $values as $key => $value ) {
			$key = (string) $key;
			if ( in_array( $key, Form_Mailer::INTERNAL_KEYS, true ) ) {
				continue;
			}
			$text = Form_Submission_Labels::value_text( $key, $value, $labels );
			if ( '' === $text ) {
				continue;
			}
			++$shown;
			echo '<tr><th scope="row">' . esc_html( Form_Submission_Labels::label( $key, $labels ) ) . '</th><td>' . nl2br( esc_html( $text ) ) . '</td></tr>';
		}
		if ( ! $shown ) {
			echo '<tr><td>' . esc_html__( 'Nothing was filled in.', 'sgs-blocks' ) . '</td></tr>';
		}
		echo '</tbody></table>';
	}

	/**
	 * The files that arrived, each with a download link made now (a stored one would expire).
	 *
	 * @param object $row Submission row.
	 */
	private static function render_files( object $row ): void {
		$files = Form_Submission_Store::files( $row );
		if ( ! $files ) {
			return;
		}
		echo '<h2>' . esc_html__( 'Files', 'sgs-blocks' ) . '</h2><ul class="sgs-submission-files">';
		foreach ( $files as $file ) {
			echo '<li>';
			if ( $file['available'] ) {
				echo '<a class="button" href="' . esc_url( Form_Download::download_url( $file['id'] ) ) . '">' . esc_html__( 'Download', 'sgs-blocks' ) . ' <span class="screen-reader-text">' . esc_html( $file['name'] ) . '</span></a> ';
			}
			echo '<span>' . esc_html( $file['name'] );
			if ( $file['size'] ) {
				echo ' (' . esc_html( (string) size_format( $file['size'] ) ) . ')';
			}
			echo '</span>';
			if ( ! $file['available'] ) {
				echo ' <em>' . esc_html__( 'This file is no longer on the site.', 'sgs-blocks' ) . '</em>';
			}
			echo '</li>';
		}
		echo '</ul>';
	}

	/**
	 * Status, notes, reply and delete.
	 *
	 * @param object $row    Submission row.
	 * @param array  $sender sender() result.
	 */
	private static function render_manage( object $row, array $sender ): void {
		$id = (int) $row->id;

		echo '<div class="postbox"><div class="inside">';
		if ( '' !== $sender['email'] ) {
			echo '<p><a class="button button-primary" href="' . esc_url( 'mailto:' . str_replace( '%40', '@', rawurlencode( $sender['email'] ) ) ) . '">' . esc_html__( 'Reply by email', 'sgs-blocks' ) . '</a></p>';
		}
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( self::SAVE_ACTION . '_' . $id );
		echo '<input type="hidden" name="action" value="' . esc_attr( self::SAVE_ACTION ) . '" /><input type="hidden" name="submission" value="' . esc_attr( (string) $id ) . '" />';
		echo '<p><label for="sgs-submission-status">' . esc_html__( 'Status', 'sgs-blocks' ) . '</label><select name="status" id="sgs-submission-status">';
		foreach ( Form_Submission_Store::statuses() as $status => $label ) {
			echo '<option value="' . esc_attr( $status ) . '"' . selected( (string) $row->status, $status, false ) . '>' . esc_html( $label ) . '</option>';
		}
		echo '</select></p>';
		echo '<p><label for="sgs-submission-notes">' . esc_html__( 'Private notes', 'sgs-blocks' ) . '</label><textarea name="notes" id="sgs-submission-notes" rows="5" aria-describedby="sgs-submission-notes-help">' . esc_textarea( (string) $row->notes ) . '</textarea><span class="description" id="sgs-submission-notes-help">' . esc_html__( 'Only people who can see this screen see these.', 'sgs-blocks' ) . '</span></p>';
		echo '<p class="sgs-submission-buttons">';
		submit_button( __( 'Save', 'sgs-blocks' ), '', 'save', false );
		if ( current_user_can( Form_Access::DELETE_CAP ) ) {
			echo '<a class="submitdelete" href="' . esc_url( self::delete_url( $id ) ) . '" data-sgs-confirm>' . esc_html__( 'Delete permanently', 'sgs-blocks' ) . '</a>';
		}
		echo '</p>';
		echo '</form></div></div>';
	}

	/**
	 * Technical details, for spotting spam.
	 *
	 * @param object $row Submission row.
	 */
	private static function render_details( object $row ): void {
		$user = $row->user_id ? get_userdata( (int) $row->user_id ) : false;

		echo '<div class="postbox"><div class="inside"><dl class="sgs-submission-details">';
		echo '<dt>' . esc_html__( 'Number', 'sgs-blocks' ) . '</dt><dd>' . esc_html( (string) $row->id ) . '</dd>';
		echo '<dt>' . esc_html__( 'IP address', 'sgs-blocks' ) . '</dt><dd>' . esc_html( (string) $row->ip_address ) . '</dd>';
		if ( $user ) {
			echo '<dt>' . esc_html__( 'Signed in as', 'sgs-blocks' ) . '</dt><dd>' . esc_html( $user->display_name ) . '</dd>';
		}
		echo '<dt>' . esc_html__( 'Browser', 'sgs-blocks' ) . '</dt><dd>' . esc_html( (string) $row->user_agent ) . '</dd>';
		echo '</dl></div></div>';
	}

	/** The result of the last action, named by the redirect that followed it. */
	private static function render_notice(): void {
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- display only.
		$done  = isset( $_GET['sgs-done'] ) && is_string( $_GET['sgs-done'] ) ? sanitize_key( wp_unslash( $_GET['sgs-done'] ) ) : '';
		$count = isset( $_GET['sgs-count'] ) && is_scalar( $_GET['sgs-count'] ) ? absint( wp_unslash( $_GET['sgs-count'] ) ) : 0;
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$messages = [
			'saved'   => __( 'Saved.', 'sgs-blocks' ),
			/* translators: %s: number of submissions. */
			'updated' => sprintf( _n( '%s submission updated.', '%s submissions updated.', $count, 'sgs-blocks' ), number_format_i18n( $count ) ),
			/* translators: %s: number of submissions. */
			'deleted' => sprintf( _n( '%s submission deleted, with any files it had.', '%s submissions deleted, with any files they had.', $count, 'sgs-blocks' ), number_format_i18n( $count ) ),
		];
		if ( isset( $messages[ $done ] ) ) {
			echo '<div class="notice notice-success is-dismissible"><p>' . esc_html( $messages[ $done ] ) . '</p></div>';
		}
	}

	// -------------------------------------------------------------------------
	// Actions
	// -------------------------------------------------------------------------

	/**
	 * Stop anyone who may not read submissions, or do what they asked.
	 *
	 * @param string $cap Capability needed.
	 */
	private static function require_cap( string $cap = self::CAP ): void {
		if ( ! current_user_can( $cap ) ) {
			wp_die( esc_html__( 'You do not have permission to see form submissions.', 'sgs-blocks' ), '', [ 'response' => 403 ] );
		}
	}

	/** Run a bulk action before the list prints, then return to the same list. */
	public static function handle_bulk(): void {
		self::require_cap();

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- the nonce is checked below, once an action is asked for.
		$action = '';
		foreach ( [ 'action', 'action2' ] as $name ) {
			$value  = isset( $_GET[ $name ] ) && is_string( $_GET[ $name ] ) ? sanitize_key( wp_unslash( $_GET[ $name ] ) ) : '';
			$action = '' !== $action || in_array( $value, [ '', '-1' ], true ) ? $action : $value;
		}
		// Only the Apply button carries this name: Enter in the search, date or page box presses another button while the
		// menu may still say "Delete permanently".
		$applied   = isset( $_GET['bulk_action'] );
		$ids       = isset( $_GET['submission'] ) && is_array( $_GET['submission'] ) ? array_map( 'absint', wp_unslash( $_GET['submission'] ) ) : [];
		$submitted = isset( $_GET['_wp_http_referer'] );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$filters = self::requested_filters();
		$list    = self::list_url( array_merge( $filters, self::requested_page( $filters ) ) );

		if ( '' === $action || ! $applied || ! $ids ) {
			// Drop the form's own leftovers (nonce, referer) from the address once the filters have been read.
			if ( $submitted ) {
				self::redirect( $list );
			}
			return;
		}

		check_admin_referer( self::BULK_NONCE );

		if ( 'delete' === $action ) {
			self::require_cap( Form_Access::DELETE_CAP );
			$args = [
				'sgs-done'  => 'deleted',
				'sgs-count' => Form_Submission_Store::delete( $ids )['submissions'],
			];
		} else {
			$args = [
				'sgs-done'  => 'updated',
				'sgs-count' => Form_Submission_Store::set_status( $ids, (string) preg_replace( '/^mark_/', '', $action ) ),
			];
		}
		self::redirect( add_query_arg( $args, $list ) );
	}

	/** Save one submission's status and notes. */
	public static function handle_save(): void {
		self::require_cap();
		// phpcs:ignore WordPress.Security.NonceVerification.Missing -- the ID names the nonce checked on the next line.
		$id = isset( $_POST['submission'] ) && is_scalar( $_POST['submission'] ) ? absint( wp_unslash( $_POST['submission'] ) ) : 0;
		check_admin_referer( self::SAVE_ACTION . '_' . $id );

		if ( null === Form_Submission_Store::get( $id ) ) {
			self::redirect( self::entry_url( $id ) );
		}
		if ( isset( $_POST['status'] ) && is_string( $_POST['status'] ) ) {
			Form_Submission_Store::set_status( [ $id ], sanitize_key( wp_unslash( $_POST['status'] ) ) );
		}
		if ( isset( $_POST['notes'] ) && is_string( $_POST['notes'] ) ) {
			Form_Submission_Store::set_notes( $id, sanitize_textarea_field( wp_unslash( $_POST['notes'] ) ) );
		}
		// Back to the list when the submission goes back to new, since opening it would mark it read again.
		$row = Form_Submission_Store::get( $id );
		self::redirect( add_query_arg( 'sgs-done', 'saved', null !== $row && 'new' === $row->status ? self::list_url() : self::entry_url( $id ) ) );
	}

	/** Delete one submission from its link. */
	public static function handle_delete(): void {
		self::require_cap( Form_Access::DELETE_CAP );
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- the ID names the nonce checked on the next line.
		$id = isset( $_GET['submission'] ) && is_scalar( $_GET['submission'] ) ? absint( wp_unslash( $_GET['submission'] ) ) : 0;
		check_admin_referer( self::DELETE_ACTION . '_' . $id );

		$deleted = Form_Submission_Store::delete( [ $id ] );
		self::redirect(
			add_query_arg(
				[
					'sgs-done'  => 'deleted',
					'sgs-count' => $deleted['submissions'],
				],
				self::list_url()
			)
		);
	}

	/** Download the current list as CSV. */
	public static function handle_export(): void {
		self::require_cap();
		check_admin_referer( self::EXPORT_ACTION );

		$filters = self::requested_filters();
		self::send_csv( $filters, '' !== $filters['form_id'] ? $filters['form_id'] : 'all' );
	}

	/**
	 * Send submissions as a CSV download and stop.
	 *
	 * @param array<string, string> $filters See Form_Submission_Store::find().
	 * @param string                $name    What the file name says it holds.
	 */
	public static function send_csv( array $filters, string $name ): void {
		while ( ob_get_level() > 0 ) {
			ob_end_clean();
		}
		nocache_headers();
		header( 'Content-Type: text/csv; charset=utf-8' );
		header( 'Content-Disposition: attachment; filename="form-submissions-' . sanitize_file_name( $name ) . '-' . wp_date( 'Y-m-d' ) . '.csv"' );
		header( 'X-Content-Type-Options: nosniff' );

		$output = fopen( 'php://output', 'w' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fopen -- the response body, not a file.
		// The byte order mark makes Excel read the file as UTF-8, so a pound sign survives.
		fwrite( $output, "\xEF\xBB\xBF" ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fwrite
		Form_Submission_Store::write_csv( $output, $filters );
		fclose( $output ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_system_operations_fclose
		exit;
	}

	/**
	 * Redirect within the admin and stop.
	 *
	 * @param string $url Address.
	 */
	private static function redirect( string $url ): void {
		wp_safe_redirect( $url );
		exit;
	}
}
