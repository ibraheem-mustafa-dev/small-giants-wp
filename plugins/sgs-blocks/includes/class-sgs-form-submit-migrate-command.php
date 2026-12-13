<?php
/**
 * `wp sgs form-submit-migrate`: turns the `sgs/button` with `isSubmit` inside an `sgs/form` into the form's own Submit settings
 * (`submitLabel`, `sendingLabel`, the `submit*` look and `navIcon*` icon settings) and removes the button block
 * (`Sgs_Form_Submit_Folder`, which holds the mapping).
 *
 * The same sweep as `wp sgs close-standard-migrate`: a dry run by default; `--apply` backs every changed post up outside the web
 * root first, skips posts open in the editor, writes with `$wpdb->update`, reads each write back and compares published counts;
 * `--rollback=<file>` restores a backup. It covers every post type that holds blocks: pages and posts, `sgs_form` posts and
 * template parts. Registered in `sgs-blocks.php`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-close-standard-migrate-command.php';
require_once __DIR__ . '/class-sgs-form-submit-folder.php';

/**
 * Move a form's hand-placed submit button onto the form's own Submit settings, reporting every setting the form cannot hold.
 *
 * ## OPTIONS
 *
 * [--dry-run]
 * : Print what would change and write nothing. This is the default.
 *
 * [--apply]
 * : Back up, then write the migrated content.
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
 *     wp sgs form-submit-migrate
 *     wp sgs form-submit-migrate --post_type=sgs_form,wp_template_part
 *     wp sgs form-submit-migrate --apply
 *     wp sgs form-submit-migrate --rollback=/path/outside/web/root/motion-migrate-20261022-ab12.json
 */
class Sgs_Form_Submit_Migrate_Command extends Sgs_Close_Standard_Migrate_Command {

	/**
	 * The WP-CLI command name, for the rollback hints.
	 */
	protected function command(): string {
		return 'form-submit-migrate';
	}

	/**
	 * The folder that rewrites one post's block content.
	 *
	 * @return object
	 */
	protected function folder() {
		return new Sgs_Form_Submit_Folder( self::site_look() );
	}

	/**
	 * What an `sgs/button` with no padding, border, radius, type or colour of its own looks like on this site: the plugin's two
	 * stylesheets resolved against the site's own tokens (theme.json custom values and font sizes, as the global styles
	 * hold them), so the converted submit can be given the same values.
	 *
	 * @return Sgs_Button_Effective_Look|null Null (reported) when the plugin's stylesheets or manifests cannot be read.
	 */
	private static function site_look(): ?Sgs_Button_Effective_Look {
		$flatten = static function ( $origins, string $key ): array {
			$out = array();
			foreach ( is_array( $origins ) ? $origins : array() as $list ) {
				foreach ( is_array( $list ) ? $list : array() as $item ) {
					if ( is_array( $item ) && isset( $item['slug'] ) ) {
						$out[ (string) $item['slug'] ] = isset( $item[ $key ] ) && is_scalar( $item[ $key ] ) ? (string) $item[ $key ] : '';
					}
				}
			}
			return $out;
		};
		$settings = wp_get_global_settings();
		$custom   = is_array( $settings ) && isset( $settings['custom'] ) && is_array( $settings['custom'] ) ? $settings['custom'] : array();
		$sizes    = array_filter( $flatten( wp_get_global_settings( array( 'typography', 'fontSizes' ) ), 'size' ), static fn( $size ) => '' !== $size );
		$look     = Sgs_Button_Effective_Look::from_plugin( SGS_BLOCKS_PATH, Sgs_Button_Effective_Look::tokens( $custom, $sizes ) );
		if ( null === $look ) {
			\WP_CLI::warning( 'The button and form stylesheets could not be read: an unset padding, border, size or colour of the button is NOT carried onto the converted submit.' );
		}
		return $look;
	}

	/**
	 * The words the report uses.
	 *
	 * @return array{noun:string,dropped:string,refused:string}
	 */
	protected function words(): array {
		return array(
			'noun'    => 'submit button block',
			'dropped' => 'setting with no home on the form',
			'refused' => 'not a value the form takes',
		);
	}

	/**
	 * Print the per-post report: what moved, what the form already held, and every button setting with no home on the form.
	 *
	 * @param array<int,array<string,mixed>> $rows Rows from `collect()`.
	 */
	protected function print_diff( array $rows ): void {
		$forms    = 0;
		$unmapped = 0;
		$replaced = 0;
		foreach ( $rows as $row ) {
			\WP_CLI::log( sprintf( 'Post %d (%s) "%s"', $row['ID'], $row['post_type'], $row['post_title'] ) );
			foreach ( $row['result']['changes'] as $change ) {
				++$forms;
				\WP_CLI::log( sprintf( '  form %s: submit button block %s removed; %s', $change['path'], $change['button'], implode( '; ', $change['moved'] ) ) );
				foreach ( $change['replaced'] as $line ) {
					++$replaced;
					\WP_CLI::warning( sprintf( '  REPLACED form %s: %s.', $change['path'], $line ) );
				}
				foreach ( $change['look'] ?? array() as $line ) {
					++$unmapped;
					\WP_CLI::warning( sprintf( '  LOOK NOT CARRIED form %s: %s.', $change['path'], $line ) );
				}
				foreach ( $change['dropped'] as $where => $value ) {
					++$unmapped;
					\WP_CLI::warning( sprintf( '  NO HOME ON THE FORM form %s: %s = %s is another device\'s value and is not kept.', $change['path'], $where, $value ) );
				}
				foreach ( $change['unmapped'] as $key => $value ) {
					++$unmapped;
					\WP_CLI::warning( sprintf( '  NO HOME ON THE FORM form %s: %s = %s is dropped with the button.', $change['path'], $key, $value ) );
				}
			}
			foreach ( $row['result']['leftover'] ?? array() as $line ) {
				\WP_CLI::warning( '  ' . $line );
			}
		}
		foreach ( $this->skipped as $line ) {
			\WP_CLI::warning( $line );
		}
		\WP_CLI::log( sprintf( '%d post(s) with changes, %d form(s) changed, %d value(s) with no home on the form dropped, %d value(s) the form held replaced, %d post(s) skipped.', count( $rows ), $forms, $unmapped, $replaced, count( $this->skipped ) ) );
	}
}
