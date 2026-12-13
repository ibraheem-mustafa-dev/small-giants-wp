<?php
/**
 * `wp sgs icon-list-gap-migrate`: moves sgs/icon-list's stored spacing onto the shared gap setting's shape (`Sgs_Icon_List_Gap_Folder`).
 *
 * The same sweep as `wp sgs close-standard-migrate`: a dry run by default, `--apply` backs every changed post up outside the web
 * root first, skips posts open in the editor, writes with `$wpdb->update`, reads each write back and compares published counts;
 * `--rollback=<file>` restores a backup. Registered in `sgs-blocks.php`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-close-standard-migrate-command.php';
require_once __DIR__ . '/class-sgs-icon-list-gap-folder.php';

/**
 * Fold sgs/icon-list's `gap` string and `rowGap` into the per-device `gap` (a length or a "row column" pair per device).
 *
 * ## OPTIONS
 *
 * [--dry-run]
 * : Print the diff and write nothing. This is the default.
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
 *     wp sgs icon-list-gap-migrate
 *     wp sgs icon-list-gap-migrate --post_type=sgs_footer,page
 *     wp sgs icon-list-gap-migrate --apply
 */
class Sgs_Icon_List_Gap_Migrate_Command extends Sgs_Close_Standard_Migrate_Command {

	/**
	 * The WP-CLI command name, for the rollback hints.
	 */
	protected function command(): string {
		return 'icon-list-gap-migrate';
	}

	/**
	 * The folder that rewrites one post's block content.
	 *
	 * @return object
	 */
	protected function folder() {
		return new Sgs_Icon_List_Gap_Folder();
	}

	/**
	 * The words the report uses.
	 *
	 * @return array{noun:string,dropped:string,refused:string}
	 */
	protected function words(): array {
		return array(
			'noun'    => 'icon list spacing',
			'dropped' => 'row gap',
			'refused' => 'not a length',
		);
	}
}
