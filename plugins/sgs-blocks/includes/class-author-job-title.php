<?php
/**
 * An author's job title, set on the user profile screen (Users > Profile, "Job title").
 *
 * The blog's structured data prints it as the author's `jobTitle` on posts and on the author page
 * ({@see Blog_Schema}, Spec 27 FR-27-E5). An empty field prints nothing.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * The "Job title" field on a user's profile.
 */
final class Author_Job_Title {

	/** User meta key. */
	public const META_KEY = 'sgs_job_title';

	/** Nonce action and field name. */
	private const NONCE = 'sgs_job_title_save';

	/** Longest title kept. */
	private const MAX_LENGTH = 100;

	/**
	 * Hooks the field into the profile screens.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'show_user_profile', array( __CLASS__, 'render' ) );
		\add_action( 'edit_user_profile', array( __CLASS__, 'render' ) );
		\add_action( 'personal_options_update', array( __CLASS__, 'save' ) );
		\add_action( 'edit_user_profile_update', array( __CLASS__, 'save' ) );
	}

	/**
	 * Prints the field under the profile's "About" section.
	 *
	 * @param \WP_User $user The user being edited.
	 * @return void
	 */
	public static function render( $user ): void {
		if ( ! $user instanceof \WP_User || ! \current_user_can( 'edit_user', $user->ID ) ) {
			return;
		}
		$value = (string) \get_user_meta( $user->ID, self::META_KEY, true );
		?>
		<h2><?php \esc_html_e( 'Author details', 'sgs-blocks' ); ?></h2>
		<table class="form-table" role="presentation">
			<tr>
				<th><label for="sgs-job-title"><?php \esc_html_e( 'Job title', 'sgs-blocks' ); ?></label></th>
				<td>
					<input type="text" name="sgs_job_title" id="sgs-job-title" class="regular-text" maxlength="<?php echo \esc_attr( (string) self::MAX_LENGTH ); ?>" value="<?php echo \esc_attr( $value ); ?>" />
					<p class="description"><?php \esc_html_e( 'Shown to search engines as this author\'s role on their posts and author page, e.g. "Founder and baker".', 'sgs-blocks' ); ?></p>
					<?php \wp_nonce_field( self::NONCE, self::NONCE ); ?>
				</td>
			</tr>
		</table>
		<?php
	}

	/**
	 * Saves the field; an empty value removes it.
	 *
	 * @param int $user_id The user being saved.
	 * @return void
	 */
	public static function save( $user_id ): void {
		$user_id = (int) $user_id;
		if ( ! \current_user_can( 'edit_user', $user_id ) ) {
			return;
		}
		$nonce = isset( $_POST[ self::NONCE ] ) ? \sanitize_text_field( \wp_unslash( $_POST[ self::NONCE ] ) ) : '';
		if ( ! \wp_verify_nonce( $nonce, self::NONCE ) || ! isset( $_POST['sgs_job_title'] ) ) {
			return;
		}
		$title = self::clean( \wp_unslash( $_POST['sgs_job_title'] ) ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- cleaned by self::clean().
		if ( '' === $title ) {
			\delete_user_meta( $user_id, self::META_KEY );
			return;
		}
		\update_user_meta( $user_id, self::META_KEY, $title );
	}

	/**
	 * A submitted title as plain text, at most MAX_LENGTH characters.
	 *
	 * @param mixed $value Submitted value.
	 * @return string
	 */
	public static function clean( $value ): string {
		if ( ! \is_scalar( $value ) ) {
			return '';
		}
		return \mb_substr( \sanitize_text_field( (string) $value ), 0, self::MAX_LENGTH );
	}
}
