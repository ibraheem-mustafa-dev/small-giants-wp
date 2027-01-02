<?php
/**
 * Automatic deletion of old form submissions (Spec 04, FR-4-21).
 *
 * Off until an admin sets a period on Settings > SGS Forms, for every form or for one. Once a day, submissions older
 * than their form's period are deleted with their files. A second choice clears files nobody's submission holds: those
 * of a visitor who uploaded and never sent the form, and those of a form that emails its entries without storing them.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * Deletes submissions and files past the period the site keeps them.
 */
final class Form_Retention {

	/** Option: `default` and `forms` (form slug => months, 0 keeps for ever), `loose` ('yes' clears unclaimed files). */
	const OPTION = 'sgs_form_retention';

	/** The daily event. */
	const EVENT = 'sgs_form_retention_daily';

	/** Most submissions, and most files, one run deletes; the next day takes the rest. */
	const BATCH = 200;

	/** Days an unclaimed file is kept. */
	const LOOSE_DAYS = 30;

	/** The periods offered, in months. 0 keeps for ever. */
	const PERIODS = [ 0, 1, 3, 6, 12, 18, 24, 36, 60, 72, 84 ];

	/** Wire WP hooks. */
	public static function register(): void {
		add_action( 'admin_init', [ __CLASS__, 'register_settings' ] );
		add_action( self::EVENT, [ __CLASS__, 'run' ] );
		add_action( 'update_option_' . self::OPTION, [ __CLASS__, 'schedule' ] );
		add_action( 'add_option_' . self::OPTION, [ __CLASS__, 'schedule' ] );
	}

	/** Keep the daily event only while there is something for it to do. */
	public static function schedule(): void {
		if ( ! self::is_on() ) {
			wp_clear_scheduled_hook( self::EVENT );
		} elseif ( ! wp_next_scheduled( self::EVENT ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', self::EVENT );
		}
	}

	/**
	 * Whether any deletion is switched on.
	 *
	 * @return bool
	 */
	public static function is_on(): bool {
		$saved = self::saved();
		return $saved['default'] > 0 || array_filter( $saved['forms'] ) || 'yes' === $saved['loose'];
	}

	/**
	 * The saved choice.
	 *
	 * @return array{default: int, forms: array<string, int>, loose: string}
	 */
	public static function saved(): array {
		return self::sanitise( get_option( self::OPTION, [] ) );
	}

	/**
	 * Clean a submitted or stored choice. A form left on "same as above" is not stored.
	 *
	 * @param mixed $raw Choice.
	 * @return array{default: int, forms: array<string, int>, loose: string}
	 */
	public static function sanitise( $raw ): array {
		$raw    = is_array( $raw ) ? $raw : [];
		$period = static fn( $value ): ?int => is_numeric( $value ) && in_array( (int) $value, self::PERIODS, true ) ? (int) $value : null;
		$forms  = [];
		foreach ( (array) ( $raw['forms'] ?? [] ) as $form_id => $value ) {
			$months = $period( $value );
			if ( null !== $months && '' !== sanitize_key( (string) $form_id ) ) {
				$forms[ sanitize_key( (string) $form_id ) ] = $months;
			}
		}
		return [
			'default' => $period( $raw['default'] ?? 0 ) ?? 0,
			'forms'   => $forms,
			'loose'   => 'yes' === ( $raw['loose'] ?? '' ) ? 'yes' : 'no',
		];
	}

	/**
	 * The daily run.
	 *
	 * @return array{submissions: int, files: int, loose: int} How many of each were deleted.
	 */
	public static function run(): array {
		$deleted = [
			'submissions' => 0,
			'files'       => 0,
			'loose'       => 0,
		];
		if ( ! Form_Submission_Store::table_exists() ) {
			return $deleted;
		}
		$saved = self::saved();

		foreach ( array_keys( Form_Submission_Store::forms() ) as $form_id ) {
			$months = $saved['forms'][ (string) $form_id ] ?? $saved['default'];
			$left   = self::BATCH - $deleted['submissions'];
			if ( $months < 1 || $left < 1 ) {
				continue;
			}
			$ids  = Form_Submission_Store::ids_before( (string) $form_id, self::cut_off( $months ), $left );
			$gone = Form_Submission_Store::delete( $ids );

			$deleted['submissions'] += $gone['submissions'];
			$deleted['files']       += $gone['files'];
		}
		if ( 'yes' === $saved['loose'] ) {
			$deleted['loose'] = Form_Submission_Store::delete_loose_files( self::LOOSE_DAYS, self::BATCH );
		}
		return $deleted;
	}

	/**
	 * The moment before which a submission is too old, in the site's own time, as submissions are stored.
	 *
	 * @param int $months Months kept.
	 * @return string `Y-m-d H:i:s`.
	 */
	private static function cut_off( int $months ): string {
		$now   = current_datetime();
		$first = $now->modify( 'first day of this month' )->modify( '-' . $months . ' months' );
		// The same day of that month, or its last: 31 March less one month is 28 February, not 3 March.
		return $first->setDate( (int) $first->format( 'Y' ), (int) $first->format( 'n' ), min( (int) $now->format( 'j' ), (int) $first->format( 't' ) ) )->format( 'Y-m-d H:i:s' );
	}

	/** Register the setting on Settings > SGS Forms. */
	public static function register_settings(): void {
		register_setting(
			'sgs_forms_settings',
			self::OPTION,
			[
				'type'              => 'array',
				'sanitize_callback' => [ __CLASS__, 'sanitise' ],
				'default'           => [],
			]
		);
		add_settings_section(
			'sgs_forms_retention',
			__( 'Delete old submissions', 'sgs-blocks' ),
			static function (): void {
				echo '<p>' . esc_html__( 'Submissions older than the time you choose are deleted once a day, with any files. This cannot be undone. Use the times your privacy notice gives.', 'sgs-blocks' ) . '</p>';
			},
			'sgs-forms'
		);

		$saved = self::saved();
		self::add_period_field( 'default', __( 'Every form', 'sgs-blocks' ), $saved['default'] );
		foreach ( self::known_forms() as $form_id => $name ) {
			self::add_period_field( $form_id, $name, $saved['forms'][ $form_id ] ?? null );
		}
		add_settings_field(
			'sgs_form_retention_loose',
			__( 'Unsent files', 'sgs-blocks' ),
			static function () use ( $saved ): void {
				echo '<label><input type="checkbox" name="' . esc_attr( self::OPTION ) . '[loose]" value="yes"' . checked( 'yes', $saved['loose'], false ) . ' /> ';
				echo esc_html__( 'After 30 days, delete files that belong to no submission, such as a CV from someone who never sent the form.', 'sgs-blocks' ) . '</label>';
			},
			'sgs-forms',
			'sgs_forms_retention'
		);
	}

	/**
	 * Every form with a name to show: the published ones and any other that has submissions.
	 *
	 * @return array<string, string>
	 */
	private static function known_forms(): array {
		$forms = Form_Submission_Store::table_exists() ? Form_Submission_Store::forms() : [];
		$posts = get_posts(
			[
				'post_type'   => 'sgs_form',
				'post_status' => 'publish',
				'numberposts' => 100,
			]
		);
		foreach ( $posts as $post ) {
			$forms[ $post->post_name ] = Form_Submission_Store::form_name( $post->post_name );
		}
		asort( $forms, SORT_NATURAL | SORT_FLAG_CASE );
		return $forms;
	}

	/**
	 * One period choice.
	 *
	 * @param string|int $form_id Form slug, or 'default'.
	 * @param string     $name    Its label.
	 * @param int|null   $months  The saved period, or null to follow "Every form".
	 */
	private static function add_period_field( $form_id, string $name, ?int $months ): void {
		$is_default = 'default' === $form_id;
		$id         = 'sgs-form-retention-' . $form_id;
		add_settings_field(
			$id,
			$name,
			static function () use ( $is_default, $form_id, $id, $months ): void {
				$field = self::OPTION . ( $is_default ? '[default]' : '[forms][' . $form_id . ']' );
				echo '<select id="' . esc_attr( $id ) . '" name="' . esc_attr( $field ) . '">';
				if ( ! $is_default ) {
					echo '<option value=""' . selected( null === $months, true, false ) . '>' . esc_html__( 'Same as every form', 'sgs-blocks' ) . '</option>';
				}
				foreach ( self::PERIODS as $period ) {
					echo '<option value="' . esc_attr( (string) $period ) . '"' . selected( $months, $period, false ) . '>' . esc_html( self::period_label( $period ) ) . '</option>';
				}
				echo '</select>';
			},
			'sgs-forms',
			'sgs_forms_retention',
			[ 'label_for' => $id ]
		);
	}

	/**
	 * A period in words.
	 *
	 * @param int $months Months.
	 * @return string
	 */
	private static function period_label( int $months ): string {
		if ( 0 === $months ) {
			return __( 'Keep until someone deletes them', 'sgs-blocks' );
		}
		if ( 0 === $months % 12 ) {
			/* translators: %s: number of years. */
			return sprintf( _n( 'Delete after %s year', 'Delete after %s years', intdiv( $months, 12 ), 'sgs-blocks' ), number_format_i18n( intdiv( $months, 12 ) ) );
		}
		/* translators: %s: number of months. */
		return sprintf( _n( 'Delete after %s month', 'Delete after %s months', $months, 'sgs-blocks' ), number_format_i18n( $months ) );
	}
}
