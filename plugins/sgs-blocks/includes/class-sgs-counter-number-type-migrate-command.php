<?php
/**
 * `wp sgs counter-number-type-migrate`: moves sgs/counter's saved native font size and line height onto the number type group
 * (`Sgs_Counter_Number_Type_Folder`, table in `includes/data/counter-number-type-map.json`).
 *
 * The same sweep as `wp sgs mega-panel-drawer-type-migrate`: a dry run by default, `--apply` backs every changed post up outside the
 * web root first, skips posts open in the editor, writes with `$wpdb->update`, reads each write back and compares published counts;
 * `--rollback=<file>` restores a backup. Registered in `sgs-blocks.php`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-close-standard-migrate-command.php';
require_once __DIR__ . '/class-sgs-counter-number-type-folder.php';

/**
 * Move sgs/counter's `style.typography.fontSize`, `fontSize` slug and `style.typography.lineHeight` onto `numberFontSize` and `numberLineHeight`, in saved content.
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
 *     wp sgs counter-number-type-migrate
 *     wp sgs counter-number-type-migrate --post_type=page,wp_template_part
 *     wp sgs counter-number-type-migrate --apply
 */
class Sgs_Counter_Number_Type_Migrate_Command extends Sgs_Close_Standard_Migrate_Command {

	/**
	 * The WP-CLI command name, for the rollback hints.
	 */
	protected function command(): string {
		return 'counter-number-type-migrate';
	}

	/**
	 * The folder that rewrites one post's block content.
	 *
	 * @return object
	 */
	protected function folder() {
		return new Sgs_Counter_Number_Type_Folder();
	}

	/**
	 * The words the report uses.
	 *
	 * @return array{noun:string,dropped:string,refused:string}
	 */
	protected function words(): array {
		return array(
			'noun'    => 'native number size or line height',
			'dropped' => 'native number type',
			'refused' => 'not a size or line height the number type can hold',
		);
	}
}
