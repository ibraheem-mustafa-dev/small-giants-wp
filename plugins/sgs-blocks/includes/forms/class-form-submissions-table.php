<?php
/**
 * The list of form submissions shown on SGS > Form submissions.
 *
 * Loaded by Form_Submissions_Admin on its own screen only: WP_List_Table is an admin class.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( '\WP_List_Table' ) ) {
	require_once ABSPATH . 'wp-admin/includes/class-wp-list-table.php';
}

/**
 * Submissions list table.
 */
final class Form_Submissions_Table extends \WP_List_Table {

	/** Rows per page. */
	const PER_PAGE = 20;

	/**
	 * The filters in force, as Form_Submission_Store::find() takes them.
	 *
	 * @var array<string, string>
	 */
	private array $filters;

	/**
	 * Names of the forms that have submissions, keyed by identifier.
	 *
	 * @var array<string, string>
	 */
	private array $forms;

	/**
	 * Set up the table.
	 *
	 * @param array<string, string> $filters Filters in force.
	 */
	public function __construct( array $filters ) {
		parent::__construct(
			[
				'singular' => 'submission',
				'plural'   => 'submissions',
				'ajax'     => false,
			]
		);
		$this->filters = $filters;
		$this->forms   = Form_Submission_Store::forms();
	}

	/**
	 * Columns.
	 *
	 * @return array<string, string>
	 */
	public function get_columns(): array {
		return [
			'cb'      => '<input type="checkbox" />',
			'sender'  => __( 'From', 'sgs-blocks' ),
			'form'    => __( 'Form', 'sgs-blocks' ),
			'files'   => __( 'Files', 'sgs-blocks' ),
			'status'  => __( 'Status', 'sgs-blocks' ),
			'created' => __( 'Date', 'sgs-blocks' ),
		];
	}

	/**
	 * The column that stays visible on a phone.
	 *
	 * @return string
	 */
	protected function get_default_primary_column_name(): string {
		return 'sender';
	}

	/** Load the current page of rows. */
	public function prepare_items(): void {
		$this->_column_headers = [ $this->get_columns(), [], [], 'sender' ];

		$total = Form_Submission_Store::count( $this->filters );
		// A page past the end shows the last one: deleting its final rows would otherwise leave an empty list.
		$page        = min( $this->get_pagenum(), max( 1, (int) ceil( $total / self::PER_PAGE ) ) );
		$this->items = Form_Submission_Store::find( $this->filters, self::PER_PAGE, ( $page - 1 ) * self::PER_PAGE );
		$this->set_pagination_args(
			[
				'total_items' => $total,
				'per_page'    => self::PER_PAGE,
			]
		);
	}

	/** Text shown when nothing matches. */
	public function no_items(): void {
		esc_html_e( 'No submissions here.', 'sgs-blocks' );
	}

	/**
	 * Status links above the table, each with its count for the other filters in force.
	 *
	 * @return array<string, string>
	 */
	protected function get_views(): array {
		$views = [];
		foreach ( [ '' => __( 'All', 'sgs-blocks' ) ] + Form_Submission_Store::statuses() as $status => $label ) {
			$count   = Form_Submission_Store::count( array_merge( $this->filters, [ 'status' => $status ] ) );
			$current = $status === $this->filters['status'];

			$views[ '' === $status ? 'all' : $status ] = sprintf(
				'<a href="%1$s"%2$s>%3$s <span class="count">(%4$s)</span></a>',
				esc_url( Form_Submissions_Admin::list_url( array_merge( $this->filters, [ 'status' => $status ] ) ) ),
				$current ? ' class="current" aria-current="page"' : '',
				esc_html( $label ),
				esc_html( number_format_i18n( $count ) )
			);
		}
		return $views;
	}

	/**
	 * Bulk actions.
	 *
	 * @return array<string, string>
	 */
	protected function get_bulk_actions(): array {
		$actions = [
			'mark_new'      => __( 'Mark as new', 'sgs-blocks' ),
			'mark_read'     => __( 'Mark as read', 'sgs-blocks' ),
			'mark_replied'  => __( 'Mark as replied', 'sgs-blocks' ),
			'mark_archived' => __( 'Archive', 'sgs-blocks' ),
			'mark_spam'     => __( 'Mark as spam', 'sgs-blocks' ),
		];
		if ( current_user_can( Form_Access::DELETE_CAP ) ) {
			$actions['delete'] = __( 'Delete permanently', 'sgs-blocks' );
		}
		return $actions;
	}

	/**
	 * Form and date filters, beside the bulk actions.
	 *
	 * @param string $which 'top' or 'bottom'.
	 */
	protected function extra_tablenav( $which ): void {
		if ( 'top' !== $which ) {
			return;
		}

		echo '<div class="alignleft actions sgs-submissions-filters">';
		echo '<label class="screen-reader-text" for="sgs-filter-form">' . esc_html__( 'Form', 'sgs-blocks' ) . '</label>';
		echo '<select name="form" id="sgs-filter-form"><option value="">' . esc_html__( 'All forms', 'sgs-blocks' ) . '</option>';
		foreach ( $this->forms as $form_id => $name ) {
			echo '<option value="' . esc_attr( (string) $form_id ) . '"' . selected( $this->filters['form_id'], (string) $form_id, false ) . '>' . esc_html( $name ) . '</option>';
		}
		echo '</select>';
		echo '<span class="sgs-submissions-date"><label for="sgs-filter-from">' . esc_html__( 'From', 'sgs-blocks' ) . '</label>';
		echo '<input type="date" name="from" id="sgs-filter-from" value="' . esc_attr( $this->filters['from'] ) . '" /></span>';
		echo '<span class="sgs-submissions-date"><label for="sgs-filter-to">' . esc_html__( 'To', 'sgs-blocks' ) . '</label>';
		echo '<input type="date" name="to" id="sgs-filter-to" value="' . esc_attr( $this->filters['to'] ) . '" /></span>';
		submit_button( __( 'Filter', 'sgs-blocks' ), '', 'filter_action', false );
		echo '</div>';
	}

	/**
	 * Row checkbox.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_cb( $item ): string {
		return sprintf(
			'<input type="checkbox" name="submission[]" id="cb-select-%1$d" value="%1$d" /><label for="cb-select-%1$d"><span class="screen-reader-text">%2$s</span></label>',
			absint( $item->id ),
			/* translators: %s: who the submission is from. */
			esc_html( sprintf( __( 'Select the submission from %s', 'sgs-blocks' ), $this->sender( $item )['name'] ) )
		);
	}

	/**
	 * Who the submission is from, with the row's actions.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_sender( $item ): string {
		$sender  = $this->sender( $item );
		$url     = Form_Submissions_Admin::entry_url( (int) $item->id );
		$is_new  = 'new' === $item->status;
		$actions = [
			'view' => '<a href="' . esc_url( $url ) . '">' . esc_html__( 'View', 'sgs-blocks' ) . '</a>',
		];
		if ( current_user_can( Form_Access::DELETE_CAP ) ) {
			$actions['delete'] = '<a class="submitdelete" href="' . esc_url( Form_Submissions_Admin::delete_url( (int) $item->id ) ) . '" data-sgs-confirm>' . esc_html__( 'Delete permanently', 'sgs-blocks' ) . '</a>';
		}

		$html = '<a class="row-title" href="' . esc_url( $url ) . '">' . esc_html( $sender['name'] ) . '</a>';
		if ( $is_new ) {
			$html = '<strong>' . $html . '</strong>';
		}
		if ( '' !== $sender['email'] && $sender['email'] !== $sender['name'] ) {
			$html .= '<br /><span class="sgs-submissions-email">' . esc_html( $sender['email'] ) . '</span>';
		}
		return $html . $this->row_actions( $actions );
	}

	/**
	 * Form name.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_form( $item ): string {
		return esc_html( $this->forms[ $item->form_id ] ?? Form_Submission_Store::form_name( (string) $item->form_id ) );
	}

	/**
	 * How many files arrived.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_files( $item ): string {
		$count = count( Form_Submission_Store::files( $item ) );
		return $count
			/* translators: %s: number of files. */
			? esc_html( sprintf( _n( '%s file', '%s files', $count, 'sgs-blocks' ), number_format_i18n( $count ) ) )
			: '<span aria-hidden="true">&#8212;</span><span class="screen-reader-text">' . esc_html__( 'No files', 'sgs-blocks' ) . '</span>';
	}

	/**
	 * Status label.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_status( $item ): string {
		return Form_Submissions_Admin::status_badge( (string) $item->status );
	}

	/**
	 * When it arrived.
	 *
	 * @param object $item Submission row.
	 * @return string
	 */
	protected function column_created( $item ): string {
		return esc_html( Form_Submissions_Admin::format_date( (string) $item->created_at ) );
	}

	/**
	 * The sender's name and email, from the submitted values.
	 *
	 * @param object $item Submission row.
	 * @return array{name: string, email: string}
	 */
	private function sender( object $item ): array {
		return Form_Submissions_Admin::sender( Form_Submission_Store::values( $item ) );
	}
}
