<?php
/**
 * `wp sgs mega-panel-drawer-type-migrate`: moves sgs/mega-panel's stored drawer type settings onto the shared typography group
 * shape (`Sgs_Mega_Panel_Drawer_Type_Folder`, table in `includes/data/mega-panel-drawer-type-map.json`).
 *
 * The same sweep as `wp sgs icon-list-gap-migrate`: a dry run by default, `--apply` backs every changed post up outside the web
 * root first, skips posts open in the editor, writes with `$wpdb->update`, reads each write back and compares published counts;
 * `--rollback=<file>` restores a backup. Registered in `sgs-blocks.php`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-close-standard-migrate-command.php';
require_once __DIR__ . '/class-sgs-mega-panel-drawer-type-folder.php';

/**
 * Rename sgs/mega-panel's `drawer*Size`, `drawerLinkNumWeight`, `drawerCardTagLetterSpacing` and `drawerCardTitleLineHeight` to the typography group names, in saved content.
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
 *     wp sgs mega-panel-drawer-type-migrate
 *     wp sgs mega-panel-drawer-type-migrate --post_type=sgs_mega_panel,wp_template_part
 *     wp sgs mega-panel-drawer-type-migrate --apply
 */
class Sgs_Mega_Panel_Drawer_Type_Migrate_Command extends Sgs_Close_Standard_Migrate_Command {

	/**
	 * The WP-CLI command name, for the rollback hints.
	 */
	protected function command(): string {
		return 'mega-panel-drawer-type-migrate';
	}

	/**
	 * The folder that rewrites one post's block content.
	 *
	 * @return object
	 */
	protected function folder() {
		return new Sgs_Mega_Panel_Drawer_Type_Folder();
	}

	/**
	 * The words the report uses.
	 *
	 * @return array{noun:string,dropped:string,refused:string}
	 */
	protected function words(): array {
		return array(
			'noun'    => 'drawer type setting',
			'dropped' => 'drawer type',
			'refused' => 'not a number with a unit',
		);
	}
}
