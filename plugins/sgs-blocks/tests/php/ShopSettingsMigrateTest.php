<?php
/**
 * Tests: the one-time copy of a site's saved shop Customizer values onto the shop template's blocks
 * (includes/woocommerce/shop-settings/migrate.php, run by `wp sgs shop-settings-migrate`).
 *
 * - Each saved theme mod becomes the attribute the table's `ids` name, in the shape the block stores (tier objects, "24px"
 *   lengths, "row column" gap pairs, sort rows, a hide switch for a setting that is on by default).
 * - A value the theme painted nothing for is ignored; a value outside the control's range, an unknown choice or a colour
 *   that is not a hex is refused.
 * - The one-switch filter is placed first or last in the filter block as the saved position said, and not at all when the
 *   switch was off; a template with the filter panel but no filter block cannot take it.
 * - The Filter button replaces the theme's raw-HTML button, or goes before the shop layout wrapper.
 * - An attribute a block already holds is kept; grid settings go only into a template that holds the shop layout wrapper.
 *
 * Run with:
 *   vendor/bin/phpunit --filter ShopSettingsMigrateTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

namespace SGS\Blocks\Tests {
	use PHPUnit\Framework\TestCase;

	if ( ! defined( 'ABSPATH' ) ) {
		define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
	}
	require_once dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/read.php';
	require_once dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/migrate.php';

	/**
	 * Tests for the shop settings copy.
	 */
	final class ShopSettingsMigrateTest extends TestCase {

		/**
		 * The settings table.
		 *
		 * @return array<string, mixed>
		 */
		private function table(): array {
			return \SGS\Blocks\sgs_shop_settings_table();
		}

		/**
		 * The plan for some saved mods.
		 *
		 * @param array<string, mixed> $mods Saved theme mods.
		 * @return array<string, mixed>
		 */
		private function plan( array $mods ): array {
			return \SGS\Blocks\sgs_shop_migrate_plan( $this->table(), $mods );
		}

		/**
		 * The value planned for an attribute, or null.
		 *
		 * @param array<string, mixed> $plan Plan.
		 * @param string               $attr Attribute name.
		 * @return mixed
		 */
		private function value( array $plan, string $attr ) {
			foreach ( $plan['writes'] as $write ) {
				if ( $write['attr'] === $attr ) {
					return $write['value'];
				}
			}
			return null;
		}

		/**
		 * A parsed block as WordPress's parser hands it back.
		 *
		 * @param string               $name     Block name.
		 * @param array<string, mixed> $attrs    Attributes.
		 * @param array<int, array>    $children Inner blocks.
		 * @param string               $html     Own markup when a leaf.
		 * @return array<string, mixed>
		 */
		private function block( string $name, array $attrs = array(), array $children = array(), string $html = '' ): array {
			$content = array();
			foreach ( $children as $i => $child ) {
				unset( $child );
				$content[] = 0 === $i ? "\n\n" : "\n\n";
				$content[] = null;
			}
			$content[] = "\n\n";
			return array(
				'blockName'    => $name,
				'attrs'        => $attrs,
				'innerBlocks'  => $children,
				'innerHTML'    => $html,
				'innerContent' => array() === $children ? ( '' === $html ? array() : array( $html ) ) : $content,
			);
		}

		/**
		 * The names of a block's children, in order.
		 *
		 * @param array<string, mixed> $block Parsed block.
		 * @return string[]
		 */
		private function child_names( array $block ): array {
			return array_map( static fn( $child ) => (string) $child['blockName'], $block['innerBlocks'] );
		}

		/**
		 * The number of placeholders (null chunks) in a block's innerContent.
		 *
		 * @param array<string, mixed> $block Parsed block.
		 * @return int
		 */
		private function placeholders( array $block ): int {
			return count( array_filter( $block['innerContent'], static fn( $chunk ) => null === $chunk ) );
		}

		// ── Theme mod to attribute ──────────────────────────────────────────────────────────────

		/**
		 * Column counts, minimum widths and lengths become tier objects and px strings.
		 */
		public function test_counts_and_lengths_become_tier_objects(): void {
			$plan = $this->plan(
				array(
					'sgs_shop_columns'                => '3',
					'sgs_shop_columns_mobile'         => 2,
					'sgs_shop_card_min_width'         => '240',
					'sgs_shop_card_min_width_tablet'  => 200,
					'sgs_shop_sort_size'              => '16.5',
					'sgs_shop_filter_list_row'        => '4',
				)
			);
			$this->assertSame(
				array(
					'desktop' => 3,
					'mobile'  => 2,
				),
				$this->value( $plan, 'sgsShopGridColumns' )
			);
			$this->assertSame(
				array(
					'desktop' => '240px',
					'tablet'  => '200px',
				),
				$this->value( $plan, 'sgsShopCardMinWidth' )
			);
			$this->assertSame( array( 'desktop' => '16.5px' ), $this->value( $plan, 'sgsShopSortSize' ) );
			$this->assertSame( '4px', $this->value( $plan, 'sgsShopListRowSpacing' ) );
			$this->assertSame( array(), $plan['refused'] );
		}

		/**
		 * The gap pair resolves each device's blank side the way the stylesheet did.
		 */
		public function test_gap_pairs_resolve_blank_sides_like_the_stylesheet(): void {
			$plan = $this->plan(
				array(
					'sgs_shop_col_gap'        => '30',
					'sgs_shop_col_gap_tablet' => '20',
					'sgs_shop_gap_phone'      => '12',
				)
			);
			// Desktop: row keeps the theme's 40px. Tablet: row follows desktop (40px). Mobile: the phone gap on both sides.
			$this->assertSame(
				array(
					'desktop' => '40px 30px',
					'tablet'  => '40px 20px',
					'mobile'  => '12px 12px',
				),
				$this->value( $plan, 'sgsShopGridGap' )
			);
			$phone_row = $this->plan(
				array(
					'sgs_shop_row_gap'        => '10',
					'sgs_shop_row_gap_mobile' => '8',
				)
			);
			// Mobile column keeps the stylesheet's 16px; the desktop column keeps 24px.
			$this->assertSame(
				array(
					'desktop' => '10px 24px',
					'mobile'  => '8px 16px',
				),
				$this->value( $phone_row, 'sgsShopGridGap' )
			);
		}

		/**
		 * The sort menu's lines become rows; a line without a label is dropped.
		 */
		public function test_sort_menu_lines_become_rows(): void {
			$plan = $this->plan( array( 'sgs_shop_sort_menu' => "menu_order|Default\nprice|Price: low to high\nbroken line\nrating|" ) );
			$this->assertSame(
				array(
					array(
						'value' => 'menu_order',
						'label' => 'Default',
					),
					array(
						'value' => 'price',
						'label' => 'Price: low to high',
					),
				),
				$this->value( $plan, 'sgsShopSortOptions' )
			);
			// What read.php turns the rows back into is what the Customizer held, line for line.
			$this->assertSame( "menu_order|Default\nprice|Price: low to high", \SGS\Blocks\sgs_shop_sort_lines( $this->value( $plan, 'sgsShopSortOptions' ) ) );
			$none = $this->plan( array( 'sgs_shop_sort_menu' => "nothing here\n" ) );
			$this->assertNull( $this->value( $none, 'sgsShopSortOptions' ) );
			$this->assertArrayHasKey( 'sgs_shop_sort_menu', $none['ignored'] );
		}

		/**
		 * A setting that was on by default is stored as a hide switch: only an off theme mod writes anything.
		 */
		public function test_default_on_settings_store_a_hide_switch(): void {
			$off = $this->plan(
				array(
					'sgs_shop_sticky_trigger'     => false,
					'sgs_shop_toggle_count'       => '1',
					'sgs_shop_result_count_enabled' => '1',
					'sgs_shop_drawer_caps'        => '',
				)
			);
			$this->assertTrue( $this->value( $off, 'sgsShopHideStickyTrigger' ) );
			$this->assertNull( $this->value( $off, 'sgsShopHideToggleCount' ), 'on by default and still on: nothing to write' );
			$this->assertTrue( $this->value( $off, 'sgsShopDrawerApplyShowsCount' ) );
			$this->assertNull( $this->value( $off, 'sgsShopDrawerCaps' ), 'off by default and still off: nothing to write' );
		}

		/**
		 * A choice the theme called its default writes nothing; a real choice is written; an unknown one is refused.
		 */
		public function test_choices(): void {
			$plan = $this->plan(
				array(
					'sgs_shop_sort_arrow'              => 'joined',
					'sgs_shop_narrow_layout'           => 'rows',
					'sgs_shop_filter_panel_style'      => 'plain',
					'sgs_shop_filter_drawer_breakpoint' => '1024',
					'sgs_shop_toggle_look'             => 'sparkly',
					'sgs_shop_pagination_mode'         => 'load_more',
				)
			);
			$this->assertSame( 'joined', $this->value( $plan, 'sgsShopSortArrow' ) );
			$this->assertNull( $this->value( $plan, 'sgsShopNarrowLayout' ) );
			$this->assertSame( 'plain', $this->value( $plan, 'sgsShopPanelStyle' ) );
			$this->assertSame( '1024', $this->value( $plan, 'sgsShopDrawerBreakpoint' ) );
			$this->assertNull( $this->value( $plan, 'sgsShopPaginationMode' ) );
			$this->assertArrayHasKey( 'sgs_shop_toggle_look', $plan['refused'] );
			$this->assertArrayHasKey( 'sgs_shop_narrow_layout', $plan['ignored'] );
		}

		/**
		 * The drawer breakpoint is a tier or a custom width: a whole number of px inside the control's range is written as it is,
		 * anything else is refused, and the saved tiers write what they always did.
		 */
		public function test_drawer_breakpoint_takes_a_custom_width(): void {
			$id = 'sgs_shop_filter_drawer_breakpoint';
			$this->assertSame( '1060', $this->value( $this->plan( array( $id => '1060' ) ), 'sgsShopDrawerBreakpoint' ), 'a custom width is stored as the draft states it' );
			$this->assertSame( '1060', $this->value( $this->plan( array( $id => 1060 ) ), 'sgsShopDrawerBreakpoint' ), 'a number is stored as the same string' );
			$this->assertSame( '900', $this->value( $this->plan( array( $id => '900' ) ), 'sgsShopDrawerBreakpoint' ) );
			$this->assertSame( '1024', $this->value( $this->plan( array( $id => '1024' ) ), 'sgsShopDrawerBreakpoint' ), 'the tablet tier is unchanged' );
			$this->assertNull( $this->value( $this->plan( array( $id => '768' ) ), 'sgsShopDrawerBreakpoint' ), 'the default tier writes nothing' );
			foreach ( array( '100', '5000', '1060.5', 'wide' ) as $bad ) {
				$this->assertArrayHasKey( $id, $this->plan( array( $id => $bad ) )['refused'], $bad . ' is not a width the drawer can switch at' );
			}
		}

		/**
		 * A number outside the control's range, or text where a number belongs, is refused; a number that painted nothing is ignored.
		 */
		public function test_refusals_and_ignored_values(): void {
			$plan = $this->plan(
				array(
					'sgs_shop_card_min_width'       => '50',
					'sgs_shop_columns'              => '0',
					'sgs_shop_columns_tablet'       => '40',
					'sgs_shop_filter_swatch_hover'  => '100',
					'sgs_shop_sort_size'            => 'big',
					'sgs_shop_filter_list_hover'    => 'rebeccapurple',
					'sgs_shop_filter_count_colour'  => '#a1b2c3',
					'sgs_shop_clear_label'          => '  ',
				)
			);
			$this->assertArrayHasKey( 'sgs_shop_card_min_width', $plan['refused'] );
			$this->assertStringContainsString( '120', $plan['refused']['sgs_shop_card_min_width'] );
			$this->assertArrayHasKey( 'sgs_shop_columns_tablet', $plan['refused'] );
			$this->assertArrayHasKey( 'sgs_shop_sort_size', $plan['refused'] );
			$this->assertArrayHasKey( 'sgs_shop_filter_list_hover', $plan['refused'] );
			$this->assertArrayHasKey( 'sgs_shop_columns', $plan['ignored'] );
			$this->assertArrayHasKey( 'sgs_shop_filter_swatch_hover', $plan['ignored'] );
			$this->assertArrayHasKey( 'sgs_shop_clear_label', $plan['ignored'] );
			$this->assertSame( '#a1b2c3', $this->value( $plan, 'sgsShopListCountColour' ) );
			$this->assertNull( $this->value( $plan, 'sgsShopCardMinWidth' ) );
		}

		/**
		 * The three layout settings sit on the shop layout containers' own attributes.
		 */
		public function test_layout_settings_go_on_the_containers(): void {
			$plan = $this->plan(
				array(
					'sgs_shop_filters_width'     => '300',
					'sgs_shop_layout_gap'        => '48',
					'sgs_shop_filter_sticky_gap' => '24',
				)
			);
			$by_attr = array();
			foreach ( $plan['writes'] as $write ) {
				$by_attr[ $write['attr'] ] = $write;
			}
			$this->assertSame( array( 'desktop' => '300px 1fr' ), $by_attr['gridTemplateColumns']['value'] );
			$this->assertSame( 'sgs-shop-layout', $by_attr['gridTemplateColumns']['match'] );
			$this->assertSame( array( 'desktop' => '48px' ), $by_attr['gap']['value'] );
			$this->assertSame( array( 'desktop' => '24px' ), $by_attr['pinGap']['value'] );
			$this->assertSame( 'sgs-shop-filters', $by_attr['pinGap']['match'] );
		}

		/**
		 * The hide-zero-decimals theme mod becomes the site option.
		 */
		public function test_hide_zero_decimals_becomes_the_site_option(): void {
			$on = $this->plan( array( 'sgs_shop_hide_zero_decimals' => '1' ) );
			$this->assertSame(
				array(
					'id'    => 'sgs_shop_hide_zero_decimals',
					'value' => '1',
				),
				$on['option']['sgs_shop_hide_zero_decimals']
			);
			$off = $this->plan( array( 'sgs_shop_hide_zero_decimals' => '' ) );
			$this->assertSame( '', $off['option']['sgs_shop_hide_zero_decimals']['value'] );
			$none = $this->plan( array() );
			$this->assertSame( array(), $none['option'] );
		}

		// ── The one-switch filter ───────────────────────────────────────────────────────────────

		/**
		 * The saved switch settings become the block's attributes and position; an off switch gets no block.
		 */
		public function test_switch_plan(): void {
			$on = $this->plan(
				array(
					'sgs_shop_filter_boolean_enabled'   => true,
					'sgs_shop_filter_boolean_source'    => 'attribute',
					'sgs_shop_filter_boolean_attribute' => 'Lens Type',
					'sgs_shop_filter_boolean_term'      => 'polarised',
					'sgs_shop_filter_boolean_label'     => 'Polarised only',
					'sgs_shop_filter_boolean_position'  => 'bottom',
				)
			);
			$this->assertSame(
				array(
					'enabled'   => true,
					'attribute' => 'lens-type',
					'term'      => 'polarised',
					'label'     => 'Polarised only',
				),
				$on['switch']['attrs']
			);
			$this->assertSame( 'bottom', $on['switch']['position'] );
			$this->assertCount( 6, $on['switch_ids'] );

			$tag = $this->plan(
				array(
					'sgs_shop_filter_boolean_enabled' => '1',
					'sgs_shop_filter_boolean_source'  => 'tag',
					'sgs_shop_filter_boolean_term'    => 'sale',
				)
			);
			$this->assertSame( 'tag', $tag['switch']['attrs']['source'] );
			$this->assertSame( 'top', $tag['switch']['position'] );
			$this->assertArrayNotHasKey( 'attribute', $tag['switch']['attrs'] );

			$off = $this->plan(
				array(
					'sgs_shop_filter_boolean_enabled'   => false,
					'sgs_shop_filter_boolean_attribute' => 'lens-type',
					'sgs_shop_filter_boolean_term'      => 'polarised',
				)
			);
			$this->assertNull( $off['switch'], 'a switch that was off gets no block' );
			$this->assertCount( 3, $off['switch_ids'], 'its theme mods are still consumed' );
			$empty = $this->plan(
				array(
					'sgs_shop_filter_boolean_enabled' => true,
					'sgs_shop_filter_boolean_term'    => 'polarised',
				)
			);
			$this->assertNull( $empty['switch'], 'an attribute switch with no attribute printed nothing' );
		}

		/**
		 * The switch goes first or last in the filter block, with the block's markup chunks kept in step.
		 */
		public function test_place_switch_top_and_bottom(): void {
			$copy    = $this->table()['copy'];
			$filters = $this->block(
				'woocommerce/product-filters',
				array(),
				array( $this->block( 'woocommerce/product-filter-active' ), $this->block( 'sgs/filter-search' ) )
			);
			$tree    = array( $this->block( 'sgs/container', array(), array( $filters ) ) );
			$attrs   = array(
				'enabled' => true,
				'term'    => 'polarised',
			);

			$top = \SGS\Blocks\sgs_shop_migrate_place_switch(
				$tree,
				array(
					'attrs'    => $attrs,
					'position' => 'top',
				),
				$copy
			);
			$this->assertSame( 'placed', $top['status'] );
			$panel = $top['blocks'][0]['innerBlocks'][0];
			$this->assertSame( array( 'sgs/filter-switch', 'woocommerce/product-filter-active', 'sgs/filter-search' ), $this->child_names( $panel ) );
			$this->assertSame( $attrs, $panel['innerBlocks'][0]['attrs'] );
			$this->assertSame( 3, $this->placeholders( $panel ), 'one markup placeholder per inner block' );
			$this->assertNull( $panel['innerContent'][1], 'the switch is the first placeholder' );

			$bottom = \SGS\Blocks\sgs_shop_migrate_place_switch(
				$tree,
				array(
					'attrs'    => $attrs,
					'position' => 'bottom',
				),
				$copy
			);
			$panel = $bottom['blocks'][0]['innerBlocks'][0];
			$this->assertSame( array( 'woocommerce/product-filter-active', 'sgs/filter-search', 'sgs/filter-switch' ), $this->child_names( $panel ) );
			$this->assertSame( 3, $this->placeholders( $panel ) );
			$this->assertNull( $panel['innerContent'][ count( $panel['innerContent'] ) - 2 ], 'the switch is the last placeholder, before the closing markup' );
		}

		/**
		 * A switch already in the tree is left alone; a template with no filter block cannot take one.
		 */
		public function test_place_switch_present_and_no_filter_block(): void {
			$copy   = $this->table()['copy'];
			$switch = array(
				'attrs'    => array( 'term' => 'x' ),
				'position' => 'top',
			);
			$with   = array( $this->block( 'woocommerce/product-filters', array(), array( $this->block( 'sgs/filter-switch' ) ) ) );
			$result = \SGS\Blocks\sgs_shop_migrate_place_switch( $with, $switch, $copy );
			$this->assertSame( 'present', $result['status'] );
			$this->assertSame( $with, $result['blocks'] );
			$none = \SGS\Blocks\sgs_shop_migrate_place_switch( array( $this->block( 'sgs/container' ) ), $switch, $copy );
			$this->assertSame( 'no-filter-block', $none['status'] );
		}

		// ── The Filter button ───────────────────────────────────────────────────────────────────

		/**
		 * The theme's raw-HTML button is replaced in place by the sgs/button block.
		 */
		public function test_button_replaces_the_html_toggle(): void {
			$copy   = $this->table()['copy'];
			$html   = $this->block( 'core/html', array(), array(), '<button class="sgs-shop-filters__toggle">Filter</button>' );
			$layout = $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ) );
			$tree   = array( $this->block( 'sgs/container', array(), array( $html, $layout ) ) );
			$attrs  = \SGS\Blocks\sgs_shop_migrate_button_attrs( $copy );

			$result = \SGS\Blocks\sgs_shop_migrate_place_button( $tree, $attrs, $copy );
			$this->assertSame( 'replaced', $result['status'] );
			$this->assertSame( array( 'sgs/button', 'sgs/container' ), $this->child_names( $result['blocks'][0] ) );
			$button = $result['blocks'][0]['innerBlocks'][0];
			$this->assertSame( 'sgs-shop-filters__toggle', $button['attrs']['className'] );
			$this->assertSame( 'Filter', $button['attrs']['label'] );
			$this->assertSame( $tree[0]['innerContent'], $result['blocks'][0]['innerContent'], 'a replacement keeps the parent\'s markup chunks' );
		}

		/**
		 * MUST FAIL if the placed button loses the look of the theme's raw-HTML button: the same icon before the label at the
		 * same size, and the drawer stylesheet's minimum height (the button block's own 48px would beat the stylesheet's).
		 */
		public function test_button_keeps_the_theme_buttons_icon_and_height(): void {
			$theme    = dirname( __DIR__, 4 ) . '/theme/sgs-theme/';
			$template = (string) file_get_contents( $theme . 'templates/archive-product.html' );
			$sheet    = (string) file_get_contents( $theme . 'assets/css/shop-filters-drawer.css' );
			$attrs    = \SGS\Blocks\sgs_shop_migrate_button_attrs( $this->table()['copy'] );
			$this->assertSame( 1, preg_match( '/<button[^>]*sgs-shop-filters__toggle.*?<\/button>/s', $template, $button ) );
			$this->assertSame( 1, preg_match( '/<svg[^>]*\swidth="(\d+)"/s', $button[0], $size ) );
			$this->assertSame( 1, preg_match( '/body\.is-enhanced \.sgs-shop-filters__toggle \{[^}]*min-height: ([^;]+);/', $sheet, $height ) );
			$lines = static function ( string $svg ): array {
				preg_match_all( '/<line x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"/', $svg, $found, PREG_SET_ORDER );
				return array_map( static fn( array $line ): array => array_slice( $line, 1 ), $found );
			};
			$this->assertCount( 3, $lines( $button[0] ) );
			$this->assertSame( $lines( $button[0] ), $lines( (string) ( $attrs['iconSvg'] ?? '' ) ) );
			$this->assertSame( 'before', $attrs['iconPosition'] ?? '' );
			$this->assertSame( array( 'desktop' => (int) $size[1] ), $attrs['iconSize'] ?? null );
			$this->assertSame( array( 'desktop' => $height[1] ), $attrs['minHeight'] ?? null );
		}

		/**
		 * With no raw-HTML button the block goes just before the shop layout wrapper; a template that has one is left alone.
		 */
		public function test_button_inserted_before_the_layout_or_left_alone(): void {
			$copy   = $this->table()['copy'];
			$layout = $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ) );
			$tree   = array( $this->block( 'sgs/container', array(), array( $this->block( 'sgs/text' ), $layout ) ) );
			$attrs  = \SGS\Blocks\sgs_shop_migrate_button_attrs( $copy );

			$result = \SGS\Blocks\sgs_shop_migrate_place_button( $tree, $attrs, $copy );
			$this->assertSame( 'inserted', $result['status'] );
			$this->assertSame( array( 'sgs/text', 'sgs/button', 'sgs/container' ), $this->child_names( $result['blocks'][0] ) );
			$this->assertSame( 3, $this->placeholders( $result['blocks'][0] ) );

			$again = \SGS\Blocks\sgs_shop_migrate_place_button( $result['blocks'], $attrs, $copy );
			$this->assertSame( 'present', $again['status'] );
			$this->assertSame( $result['blocks'], $again['blocks'] );

			$bare = \SGS\Blocks\sgs_shop_migrate_place_button( array( $this->block( 'sgs/container' ) ), $attrs, $copy );
			$this->assertSame( 'no-layout', $bare['status'] );
		}

		/**
		 * MUST FAIL before 5 December: a raw-HTML button or layout wrapper at the template's top level is found as inside any
		 * block (the walk looked only at blocks' children, so a top-level layout reported no-layout and every button row was refused).
		 */
		public function test_button_placed_at_the_template_top_level(): void {
			$copy   = $this->table()['copy'];
			$attrs  = \SGS\Blocks\sgs_shop_migrate_button_attrs( $copy );
			$html   = $this->block( 'core/html', array(), array(), '<button class="sgs-shop-filters__toggle">Filter</button>' );
			$layout = $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ) );

			$replaced = \SGS\Blocks\sgs_shop_migrate_place_button( array( $html, $layout ), $attrs, $copy );
			$this->assertSame( 'replaced', $replaced['status'] );
			$this->assertSame( array( 'sgs/button', 'sgs/container' ), array_column( $replaced['blocks'], 'blockName' ) );

			$inserted = \SGS\Blocks\sgs_shop_migrate_place_button( array( $this->block( 'sgs/text' ), $layout ), $attrs, $copy );
			$this->assertSame( 'inserted', $inserted['status'] );
			$this->assertSame( array( 'sgs/text', 'sgs/button', 'sgs/container' ), array_column( $inserted['blocks'], 'blockName' ) );
		}

		// ── Writing onto the template's blocks ──────────────────────────────────────────────────

		/**
		 * An attribute goes on every owner block; a block that already holds it keeps its own value.
		 */
		public function test_attributes_land_on_owner_blocks_and_never_overwrite(): void {
			$copy = $this->table()['copy'];
			$plan = $this->plan(
				array(
					'sgs_shop_sort_arrow' => 'joined',
					'sgs_shop_sort_size'  => '18',
				)
			);
			$tree = array(
				$this->block( 'woocommerce/catalog-sorting' ),
				$this->block( 'woocommerce/catalog-sorting', array( 'sgsShopSortArrow' => 'browser' ) ),
			);
			$done = \SGS\Blocks\sgs_shop_migrate_apply_attrs( $tree, $plan, $copy );
			$this->assertSame( 'joined', $done['blocks'][0]['attrs']['sgsShopSortArrow'] );
			$this->assertSame( 'browser', $done['blocks'][1]['attrs']['sgsShopSortArrow'], 'a person\'s own value stays' );
			$this->assertSame( array( 'desktop' => '18px' ), $done['blocks'][1]['attrs']['sgsShopSortSize'] );
			$this->assertNotEmpty( $done['kept'] );
		}

		/**
		 * Grid settings reach a product-template only in a template that holds the shop layout wrapper.
		 */
		public function test_grid_settings_need_the_layout_wrapper(): void {
			$copy   = $this->table()['copy'];
			$plan   = $this->plan( array( 'sgs_shop_columns' => '4' ) );
			$grid   = $this->block( 'woocommerce/product-template' );
			$search = \SGS\Blocks\sgs_shop_migrate_apply_attrs( array( $grid ), $plan, $copy );
			$this->assertArrayNotHasKey( 'sgsShopGridColumns', $search['blocks'][0]['attrs'], 'a search results template has no shop layout wrapper' );
			$this->assertSame( array(), $search['hits'] );

			$shop = \SGS\Blocks\sgs_shop_migrate_apply_attrs(
				array( $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ), array( $grid ) ) ),
				$plan,
				$copy
			);
			$this->assertSame( array( 'desktop' => 4 ), $shop['blocks'][0]['innerBlocks'][0]['attrs']['sgsShopGridColumns'] );
		}

		/**
		 * The button settings reach only a button that carries the toggle class.
		 */
		public function test_button_settings_need_the_toggle_class(): void {
			$copy = $this->table()['copy'];
			$plan = $this->plan( array( 'sgs_shop_toggle_look' => 'outlined' ) );
			$tree = array(
				$this->block( 'sgs/button', array( 'label' => 'Buy' ) ),
				$this->block( 'sgs/button', array( 'className' => 'sgs-shop-filters__toggle' ) ),
			);
			$done = \SGS\Blocks\sgs_shop_migrate_apply_attrs( $tree, $plan, $copy );
			$this->assertArrayNotHasKey( 'sgsShopToggleLook', $done['blocks'][0]['attrs'] );
			$this->assertSame( 'outlined', $done['blocks'][1]['attrs']['sgsShopToggleLook'] );
		}

		/**
		 * Which templates are the shop listing's.
		 */
		public function test_shop_templates(): void {
			$copy = $this->table()['copy'];
			foreach ( array( 'archive-product', 'product-search-results', 'taxonomy-product_attribute', 'taxonomy-product_cat' ) as $slug ) {
				$this->assertTrue( \SGS\Blocks\sgs_shop_migrate_is_shop_template( $slug, $copy ), $slug );
			}
			foreach ( array( 'single-product', 'page', 'cart', 'front-page' ) as $slug ) {
				$this->assertFalse( \SGS\Blocks\sgs_shop_migrate_is_shop_template( $slug, $copy ), $slug );
			}
			$this->assertTrue( \SGS\Blocks\sgs_shop_migrate_has_panel( '<aside id="sgs-shop-filters">', $copy ) );
			$this->assertFalse( \SGS\Blocks\sgs_shop_migrate_has_panel( '<aside>', $copy ) );
		}

		// ── The whole template run (what the command and the deploy's pre-upload check both call) ──

		/**
		 * Run the planner over one template, with the parser stand-in handing back the given tree.
		 *
		 * @param array<int, array>    $tree Top-level blocks the template parses to.
		 * @param array<string, mixed> $mods Saved theme mods.
		 * @param string               $slug Template slug.
		 * @return array<string, mixed>
		 */
		private function run_one( array $tree, array $mods, string $slug = 'archive-product' ): array {
			\sgs_shop_migrate_test_fakes();
			$GLOBALS['sgs_test_top_blocks'] = $tree;
			$table                          = $this->table();
			return \SGS\Blocks\sgs_shop_migrate_run_templates(
				$table,
				$table['copy'],
				$this->plan( $mods ),
				array(
					array(
						'slug'    => 'single-product',
						'content' => 'not a shop template: never parsed',
					),
					array(
						'slug'    => $slug,
						'content' => \serialize_blocks( $tree ),
					),
				)
			);
		}

		/**
		 * A template with the filter panel gets the button and the switch, every value lands, and every moved theme mod is
		 * deleted; only the shop template is saved, with its slug and its new content.
		 */
		public function test_run_templates_places_and_moves(): void {
			$panel  = $this->block( 'sgs/container', array( 'className' => 'sgs-shop-filters' ), array( $this->block( 'woocommerce/product-filters', array(), array( $this->block( 'woocommerce/product-filter-active' ) ) ) ) );
			$layout = $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ), array( $panel, $this->block( 'woocommerce/catalog-sorting' ) ) );
			$mods   = array(
				'sgs_shop_sort_arrow'             => 'joined',
				'sgs_shop_toggle_look'            => 'outlined',
				'sgs_shop_filter_boolean_enabled' => true,
				'sgs_shop_filter_boolean_source'  => 'tag',
				'sgs_shop_filter_boolean_term'    => 'sale',
				'sgs_shop_hide_zero_decimals'     => '1',
			);
			$result = $this->run_one( array( $this->block( 'sgs/container', array(), array( $layout ) ) ), $mods );

			$this->assertSame( array(), $result['refused'] );
			$this->assertCount( 1, $result['save'] );
			$this->assertSame( 'archive-product', $result['save'][0]['slug'] );
			$this->assertSame( array( 'slug', 'content' ), array_keys( $result['save'][0] ) );
			$saved = $result['save'][0]['content'];
			$this->assertStringContainsString( '"sgsShopSortArrow":"joined"', $saved );
			$this->assertStringContainsString( '"sgsShopToggleLook":"outlined"', $saved, 'the button settings land on the placed Filter button' );
			$this->assertStringContainsString( '<!-- wp:sgs/filter-switch ', $saved );
			$moved = $result['delete'];
			sort( $moved );
			$this->assertSame( array( 'sgs_shop_filter_boolean_enabled', 'sgs_shop_filter_boolean_source', 'sgs_shop_filter_boolean_term', 'sgs_shop_hide_zero_decimals', 'sgs_shop_sort_arrow', 'sgs_shop_toggle_look' ), $moved );
		}

		/**
		 * A value with no block to land on is refused and kept; the button settings on a site whose templates carry no
		 * filter panel are ignored and deleted; a template already holding every value is not saved again.
		 */
		public function test_run_templates_refuses_ignores_and_leaves_alone(): void {
			$bare   = array( $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ), array( $this->block( 'woocommerce/product-template' ) ) ) );
			$result = $this->run_one(
				$bare,
				array(
					'sgs_shop_sort_arrow'  => 'joined',
					'sgs_shop_toggle_look' => 'outlined',
				)
			);
			$this->assertArrayHasKey( 'sgs_shop_sort_arrow', $result['refused'] );
			$this->assertStringContainsString( 'woocommerce/catalog-sorting', $result['refused']['sgs_shop_sort_arrow'] );
			$this->assertNotContains( 'sgs_shop_sort_arrow', $result['delete'], 'a refused theme mod is kept' );
			$this->assertArrayHasKey( 'sgs_shop_toggle_look', $result['ignored'] );
			$this->assertContains( 'sgs_shop_toggle_look', $result['delete'] );
			$this->assertSame( array(), $result['save'] );

			$held  = array( $this->block( 'woocommerce/catalog-sorting', array( 'sgsShopSortArrow' => 'browser' ) ) );
			$again = $this->run_one( $held, array( 'sgs_shop_sort_arrow' => 'joined' ), 'taxonomy-product_cat' );
			$this->assertSame( array(), $again['save'], 'nothing changed, so nothing is written' );
			$this->assertSame( array( 'sgs_shop_sort_arrow' ), $again['delete'], 'the block holds its own value, so the theme mod goes' );
		}

		/**
		 * A switch that was on, in a template with the filter panel but no filter block, is refused with its theme mods kept.
		 */
		public function test_run_templates_refuses_a_switch_with_no_filter_block(): void {
			$tree   = array( $this->block( 'sgs/container', array( 'className' => 'sgs-shop-filters' ), array( $this->block( 'sgs/container', array( 'className' => 'sgs-shop-layout' ) ) ) ) );
			$result = $this->run_one(
				$tree,
				array(
					'sgs_shop_filter_boolean_enabled' => true,
					'sgs_shop_filter_boolean_source'  => 'tag',
					'sgs_shop_filter_boolean_term'    => 'sale',
				)
			);
			$this->assertSame( array( 'sgs_shop_filter_boolean_enabled', 'sgs_shop_filter_boolean_source', 'sgs_shop_filter_boolean_term' ), array_keys( $result['refused'] ) );
			$this->assertStringContainsString( 'no woocommerce/product-filters block', $result['refused']['sgs_shop_filter_boolean_enabled'] );
			$this->assertSame( array(), array_intersect( array_keys( $result['refused'] ), $result['delete'] ) );
		}

		/**
		 * Every Customizer id the table's rows name is something the copy can place: its control is one the converter handles.
		 */
		public function test_every_control_is_handled(): void {
			$handled = array( 'count-tier', 'length-tier', 'gap-tier', 'range', 'select', 'select-width', 'length', 'toggle', 'text', 'number', 'colour', 'options-list' );
			foreach ( $this->table()['settings'] as $row ) {
				if ( ! empty( $row['ids'] ) ) {
					$this->assertContains( $row['control'], $handled, $row['attr'] );
				}
			}
		}
	}
}

namespace {
	/**
	 * WordPress's block serialiser and wp_json_encode, stood in for when no other test has. Two parser stand-ins exist in
	 * this suite, loaded in whichever order PHPUnit picks: the motion tests' hands back $GLOBALS['sgs_test_top_blocks'],
	 * ShopSettingsBlocksTest's reads the block comments. A test here sets both (the tree, and content the serialiser wrote
	 * from it), so either parser returns the same tree and an unchanged tree serialises back to the content it came from.
	 * The parse_blocks() here is used only when neither has loaded.
	 */
	function sgs_shop_migrate_test_fakes(): void {
		if ( ! function_exists( 'parse_blocks' ) ) {
			function parse_blocks( $content ) {
				return $GLOBALS['sgs_test_top_blocks'] ?? array();
			}
		}
		if ( ! function_exists( 'serialize_blocks' ) ) {
			function serialize_blocks( $blocks ) {
				$out = '';
				foreach ( $blocks as $block ) {
					$name  = (string) $block['blockName'];
					$attrs = array() === ( $block['attrs'] ?? array() ) ? '' : ' ' . json_encode( $block['attrs'], JSON_UNESCAPED_SLASHES );
					$inner = $block['innerBlocks'] ?? array();
					$out  .= array() === $inner
						? '<!-- wp:' . $name . $attrs . ' /-->'
						: '<!-- wp:' . $name . $attrs . ' -->' . serialize_blocks( $inner ) . '<!-- /wp:' . $name . ' -->';
				}
				return $out;
			}
		}
		if ( ! function_exists( 'wp_json_encode' ) ) {
			function wp_json_encode( $data ) {
				return json_encode( $data );
			}
		}
	}
}
