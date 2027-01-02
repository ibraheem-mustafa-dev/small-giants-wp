<?php
/**
 * Who may read form submissions (Spec 04, FR-4-20).
 *
 * Administrators always may. Anyone else only when this site's admin names their role or their account on Settings >
 * SGS Forms; the choice is stored on that site alone. They can read, download, export, mark and make notes, and only
 * administrators can delete for good. The permission is worked out on each request and never written into a role, so
 * unticking a box takes it away at once.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * The form submissions permission and its settings.
 */
final class Form_Access {

	/** The capability to read submissions. */
	const CAP = 'view_sgs_form_submissions';

	/** The capability to delete them for good. */
	const DELETE_CAP = 'manage_options';

	/** Option: `roles` (role slugs) and `users` (user IDs). */
	const OPTION = 'sgs_form_access';

	/** Wire WP hooks. */
	public static function register(): void {
		add_filter( 'user_has_cap', [ __CLASS__, 'grant' ], 10, 4 );
		add_action( 'admin_init', [ __CLASS__, 'register_settings' ] );
	}

	/**
	 * Give the capability to administrators and to the roles and people this site names.
	 *
	 * @param array    $allcaps The user's capabilities.
	 * @param array    $caps    Capabilities being checked.
	 * @param array    $args    Unused.
	 * @param \WP_User $user    The user.
	 * @return array
	 */
	public static function grant( $allcaps, $caps, $args, $user ) {
		if ( ! is_array( $allcaps ) || ! in_array( self::CAP, (array) $caps, true ) ) {
			return $allcaps;
		}
		$access  = self::saved();
		$allowed = ! empty( $allcaps['manage_options'] )
			|| ( $user instanceof \WP_User && $user->ID > 0
				&& ( in_array( $user->ID, $access['users'], true ) || array_intersect( $access['roles'], (array) $user->roles ) ) );

		$allcaps[ self::CAP ] = (bool) $allowed;
		return $allcaps;
	}

	/**
	 * The saved choice.
	 *
	 * @return array{roles: string[], users: int[]}
	 */
	public static function saved(): array {
		return self::sanitise( get_option( self::OPTION, [] ) );
	}

	/**
	 * Clean a submitted or stored choice.
	 *
	 * @param mixed $raw Choice.
	 * @return array{roles: string[], users: int[]}
	 */
	public static function sanitise( $raw ): array {
		$raw   = is_array( $raw ) ? $raw : [];
		$clean = static fn( string $key, string $with ): array => array_values( array_unique( array_filter( array_map( $with, array_filter( (array) ( $raw[ $key ] ?? [] ), 'is_scalar' ) ) ) ) );
		return [
			'roles' => $clean( 'roles', 'sanitize_key' ),
			'users' => $clean( 'users', 'absint' ),
		];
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
			'sgs_forms_access',
			__( 'Who can see form submissions', 'sgs-blocks' ),
			static function (): void {
				echo '<p>' . esc_html__( 'Administrators always can. Tick a role to let everyone with it in, or tick one person. They can read submissions, download files, export, set the status and write notes. Only administrators can delete for good.', 'sgs-blocks' ) . '</p>';
			},
			'sgs-forms'
		);
		add_settings_field( 'sgs_form_access_roles', __( 'Roles', 'sgs-blocks' ), [ __CLASS__, 'render_roles' ], 'sgs-forms', 'sgs_forms_access' );
		add_settings_field( 'sgs_form_access_users', __( 'People', 'sgs-blocks' ), [ __CLASS__, 'render_users' ], 'sgs-forms', 'sgs_forms_access' );
	}

	/** Role tick boxes. Customers and subscribers are left out: those accounts belong to the public. */
	public static function render_roles(): void {
		$saved = self::saved()['roles'];
		$boxes = [];
		foreach ( wp_roles()->roles as $slug => $role ) {
			if ( empty( $role['capabilities']['manage_options'] ) && ! in_array( $slug, [ 'subscriber', 'customer' ], true ) ) {
				$boxes[ $slug ] = translate_user_role( $role['name'] );
			}
		}
		self::render_boxes( 'roles', __( 'Roles that can see form submissions', 'sgs-blocks' ), $boxes, $saved );
	}

	/** Tick boxes for the site's own team. */
	public static function render_users(): void {
		$saved = self::saved()['users'];
		$boxes = [];
		$team  = get_users(
			[
				'role__not_in' => [ 'subscriber', 'customer' ],
				'orderby'      => 'display_name',
				'number'       => 200,
			]
		);
		foreach ( $team as $user ) {
			if ( ! user_can( $user, 'manage_options' ) ) {
				$boxes[ $user->ID ] = $user->display_name . ' (' . $user->user_email . ')';
			}
		}
		self::render_boxes( 'users', __( 'People who can see form submissions', 'sgs-blocks' ), $boxes, $saved );
	}

	/**
	 * A group of tick boxes.
	 *
	 * @param string                    $key    'roles' or 'users'.
	 * @param string                    $legend Words naming the group to a screen reader.
	 * @param array<string|int, string> $boxes  Value to label.
	 * @param array                     $saved  Ticked values.
	 */
	private static function render_boxes( string $key, string $legend, array $boxes, array $saved ): void {
		if ( ! $boxes ) {
			echo '<p>' . esc_html__( 'Nobody to add: everyone on this site is an administrator.', 'sgs-blocks' ) . '</p>';
			return;
		}
		echo '<fieldset><legend class="screen-reader-text">' . esc_html( $legend ) . '</legend>';
		foreach ( $boxes as $value => $label ) {
			echo '<label style="display:block;margin:0 0 8px;"><input type="checkbox" name="' . esc_attr( self::OPTION . '[' . $key . '][]' ) . '" value="' . esc_attr( (string) $value ) . '"' . checked( in_array( $value, $saved, true ), true, false ) . ' /> ' . esc_html( $label ) . '</label>';
		}
		echo '</fieldset>';
	}
}
