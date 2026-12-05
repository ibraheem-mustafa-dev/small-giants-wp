<?php
/**
 * `wp sgs shop-settings-migrate`: copies a site's saved shop Customizer values onto the shop template's blocks, once.
 *
 * Every shop setting that used to live in the Customizer is an attribute of the block that draws it (includes/woocommerce/
 * shop-settings/settings.json). This command moves a site's saved values across so the site renders as it did, then
 * deletes the theme mods it moved:
 *
 * - each value is written onto its owner block in every shop listing template the site renders (the saved template if the
 *   site customised it, else a new saved copy of the theme's file, as the Site Editor does on first save);
 * - the saved hide-zero-decimals theme mod becomes the site option of the same name (SGS > Shop settings);
 * - the one-switch filter is placed as an `sgs/filter-switch` block in the filter panel, first or last as the saved
 *   position said, and only when the switch was on;
 * - the Filter button is placed as an `sgs/button` carrying the toggle class, in place of the theme's raw-HTML button,
 *   with the saved button settings as its attributes.
 *
 * A value it cannot place is refused and its theme mod is kept; a value the theme painted nothing for is reported and its
 * theme mod deleted. All the logic is in includes/woocommerce/shop-settings/migrate.php; this class reads and writes.
 *
 * Registered in `sgs-blocks.php` inside the WP-CLI block:
 *
 *   \WP_CLI::add_command( 'sgs shop-settings-migrate', Sgs_Shop_Settings_Migrate_Command::class );
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/woocommerce/shop-settings/shop-settings.php';
require_once __DIR__ . '/woocommerce/shop-settings/migrate.php';

/**
 * Copy the shop's saved Customizer values onto the shop template's blocks, then delete the theme mods that moved.
 *
 * ## OPTIONS
 *
 * [--dry-run]
 * : Print what would move, what would be refused and what would be written, and write nothing.
 *
 * ## EXAMPLES
 *
 *     wp sgs shop-settings-migrate --dry-run
 *     wp sgs shop-settings-migrate --user=1
 */
final class Sgs_Shop_Settings_Migrate_Command {

	/**
	 * Entry point.
	 *
	 * @param string[]             $args       Positional arguments (unused).
	 * @param array<string,string> $assoc_args Named arguments.
	 */
	public function __invoke( array $args, array $assoc_args ): void {
		unset( $args );
		$dry = isset( $assoc_args['dry-run'] );
		if ( ! $dry && ! current_user_can( 'edit_theme_options' ) ) {
			\WP_CLI::error( 'This command writes templates and theme mods: pass --user=<id> of an administrator, or use --dry-run.' );
		}
		$table = sgs_shop_settings_table();
		$copy  = is_array( $table['copy'] ?? null ) ? $table['copy'] : array();
		if ( array() === $copy ) {
			\WP_CLI::error( 'settings.json has no "copy" section.' );
		}
		$mods = get_theme_mods();
		$mods = is_array( $mods ) ? $mods : array();
		$plan = sgs_shop_migrate_plan( $table, $mods );

		$result = $this->run_templates( $table, $copy, $plan );
		$this->report( $plan, $result, $dry );

		if ( $dry ) {
			\WP_CLI::success( 'Dry run: nothing was written.' );
			return;
		}
		$this->write( $plan, $result );
		if ( array() !== $result['refused'] ) {
			\WP_CLI::error( sprintf( '%d value(s) refused and kept as theme mods; everything else moved.', count( $result['refused'] ) ) );
		}
		\WP_CLI::success( sprintf( 'Moved %d theme mod(s); %d template(s) written.', count( $result['delete'] ), count( $result['save'] ) ) );
	}

	/**
	 * Work out every template's new content and each theme mod's fate, without writing.
	 *
	 * @param array<string,mixed> $table Settings table.
	 * @param array<string,mixed> $copy  Its `copy` section.
	 * @param array<string,mixed> $plan  From sgs_shop_migrate_plan().
	 * @return array{save:array<int,array<string,mixed>>,delete:string[],refused:array<string,string>,lines:string[]}
	 */
	private function run_templates( array $table, array $copy, array $plan ): array {
		$lines   = array();
		$save    = array();
		$hit     = array();
		$refused = $plan['refused'];
		$ignored = $plan['ignored'];
		$panels  = 0;
		$switch  = array(
			'ok'   => false,
			'fail' => '',
		);
		$button  = sgs_shop_migrate_button_attrs( $copy );

		foreach ( get_block_templates( array(), 'wp_template' ) as $template ) {
			$slug = (string) $template->slug;
			if ( ! sgs_shop_migrate_is_shop_template( $slug, $copy ) ) {
				continue;
			}
			$content = (string) $template->content;
			$blocks  = parse_blocks( $content );
			$panel   = sgs_shop_migrate_has_panel( $content, $copy );

			if ( $panel ) {
				++$panels;
				$placed  = sgs_shop_migrate_place_button( $blocks, $button, $copy );
				$blocks  = $placed['blocks'];
				$lines[] = sprintf( '  %s: Filter button %s', $slug, $placed['status'] );
				if ( null !== $plan['switch'] ) {
					$placed  = sgs_shop_migrate_place_switch( $blocks, $plan['switch'], $copy );
					$blocks  = $placed['blocks'];
					$lines[] = sprintf( '  %s: one-switch filter %s (%s)', $slug, $placed['status'], $plan['switch']['position'] );
					if ( 'no-filter-block' === $placed['status'] ) {
						$switch['fail'] = sprintf( 'template %s has the filter panel but no %s block to place the switch in', $slug, $copy['switch']['into'] ?? 'filter' );
					} else {
						$switch['ok'] = true;
					}
				}
			}
			$applied = sgs_shop_migrate_apply_attrs( $blocks, $plan, $copy );
			foreach ( array_keys( $applied['hits'] + $applied['kept'] ) as $n ) {
				$hit[ $n ] = true;
			}
			foreach ( $applied['hits'] as $n => $count ) {
				$lines[] = sprintf( '  %s: %s on %d %s block(s) = %s', $slug, $plan['writes'][ $n ]['attr'], $count, $plan['writes'][ $n ]['block'], wp_json_encode( $plan['writes'][ $n ]['value'] ) );
			}
			foreach ( $applied['kept'] as $n => $count ) {
				$lines[] = sprintf( '  %s: %s already set on %d %s block(s), kept as the block holds it', $slug, $plan['writes'][ $n ]['attr'], $count, $plan['writes'][ $n ]['block'] );
			}
			$new = serialize_blocks( $applied['blocks'] );
			if ( $new !== $content ) {
				$save[] = array(
					'slug'     => $slug,
					'template' => $template,
					'content'  => $new,
				);
			}
		}

		$delete = array_keys( $ignored );
		foreach ( $plan['writes'] as $n => $write ) {
			foreach ( $write['ids'] as $id ) {
				if ( isset( $hit[ $n ] ) ) {
					$delete[] = $id;
				} elseif ( ( $copy['button']['block'] ?? 'sgs/button' ) === $write['block'] && 0 === $panels ) {
					$ignored[ $id ] = 'no shop template carries the filter panel, so the theme never drew the Filter button';
					$delete[]       = $id;
				} else {
					$refused[ $id ] = sprintf( 'no %s block%s in any shop template', $write['block'], '' === $write['match'] ? '' : ' with the class ' . $write['match'] );
				}
			}
		}
		if ( array() !== $plan['switch_ids'] ) {
			if ( null !== $plan['switch'] && 0 === $panels ) {
				foreach ( $plan['switch_ids'] as $id ) {
					$ignored[ $id ] = 'no shop template carries the filter panel, so the theme never drew the switch';
					$delete[]       = $id;
				}
			} elseif ( null !== $plan['switch'] && '' !== $switch['fail'] && ! $switch['ok'] ) {
				foreach ( $plan['switch_ids'] as $id ) {
					$refused[ $id ] = $switch['fail'];
				}
			} else {
				foreach ( $plan['switch_ids'] as $id ) {
					if ( null === $plan['switch'] ) {
						$ignored[ $id ] = 'the switch was off or had no term, so the theme printed none';
					}
					$delete[] = $id;
				}
			}
		}
		foreach ( $plan['option'] as $spec ) {
			$delete[] = $spec['id'];
		}
		return array(
			'save'    => $save,
			'delete'  => array_values( array_unique( array_diff( $delete, array_keys( $refused ) ) ) ),
			'refused' => $refused,
			'ignored' => $ignored,
			'lines'   => $lines,
		);
	}

	/**
	 * Print what moved, what was ignored and what was refused.
	 *
	 * @param array<string,mixed> $plan   The plan.
	 * @param array<string,mixed> $result From run_templates().
	 * @param bool                $dry    Whether this is a dry run.
	 */
	private function report( array $plan, array $result, bool $dry ): void {
		\WP_CLI::log( $dry ? 'Shop settings copy (dry run):' : 'Shop settings copy:' );
		foreach ( $result['lines'] as $line ) {
			\WP_CLI::log( $line );
		}
		foreach ( $plan['option'] as $option => $spec ) {
			\WP_CLI::log( sprintf( '  option %s = %s (from theme mod %s)', $option, '' === $spec['value'] ? '(off)' : $spec['value'], $spec['id'] ) );
		}
		foreach ( $result['save'] as $item ) {
			\WP_CLI::log( sprintf( '  will save template %s (%s)', $item['slug'], $item['template']->wp_id ? 'saved copy #' . $item['template']->wp_id : 'new saved copy of the theme file' ) );
		}
		foreach ( $result['ignored'] as $id => $why ) {
			\WP_CLI::log( sprintf( '  ignored %s: %s', $id, $why ) );
		}
		foreach ( $result['refused'] as $id => $why ) {
			\WP_CLI::warning( sprintf( 'REFUSED %s: %s; the theme mod is kept.', $id, $why ) );
		}
		\WP_CLI::log( sprintf( '%d theme mod(s) to delete, %d refused, %d template(s) to write.', count( $result['delete'] ), count( $result['refused'] ), count( $result['save'] ) ) );
	}

	/**
	 * Write the templates, the site option, then delete the moved theme mods.
	 *
	 * @param array<string,mixed> $plan   The plan.
	 * @param array<string,mixed> $result From run_templates().
	 */
	private function write( array $plan, array $result ): void {
		foreach ( $result['save'] as $item ) {
			$this->save_template( $item['template'], (string) $item['content'] );
		}
		foreach ( $plan['option'] as $option => $spec ) {
			if ( '' !== $spec['value'] && '' === (string) get_option( $option, '' ) ) {
				update_option( $option, $spec['value'] );
			}
		}
		foreach ( $result['delete'] as $id ) {
			remove_theme_mod( $id );
		}
	}

	/**
	 * Save a template's content: update the saved copy, or make one from the theme's file as the Site Editor does on first save.
	 *
	 * @param \WP_Block_Template $template Template as get_block_templates() returned it.
	 * @param string             $content  New content.
	 */
	private function save_template( $template, string $content ): void {
		if ( ! empty( $template->wp_id ) ) {
			$id = wp_update_post(
				wp_slash(
					array(
						'ID'           => (int) $template->wp_id,
						'post_content' => $content,
					)
				),
				true
			);
		} else {
			$id = wp_insert_post(
				wp_slash(
					array(
						'post_type'    => 'wp_template',
						'post_status'  => 'publish',
						'post_name'    => (string) $template->slug,
						'post_title'   => (string) $template->title,
						'post_excerpt' => (string) $template->description,
						'post_content' => $content,
					)
				),
				true
			);
			if ( ! is_wp_error( $id ) ) {
				wp_set_post_terms( (int) $id, (string) get_stylesheet(), 'wp_theme' );
			}
		}
		if ( is_wp_error( $id ) || ! $id ) {
			\WP_CLI::error( sprintf( 'Saving template %s failed: %s', $template->slug, is_wp_error( $id ) ? $id->get_error_message() : 'no id' ) );
		}
		clean_post_cache( (int) $id );
		$back = get_post( (int) $id );
		if ( ! $back || $back->post_content !== $content ) {
			\WP_CLI::error( sprintf( 'Template %s does not read back as written. Stopped.', $template->slug ) );
		}
	}
}
