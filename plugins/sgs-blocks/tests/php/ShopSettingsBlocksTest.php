<?php
/**
 * Tests: the shop settings on WooCommerce's shop blocks (includes/woocommerce/shop-settings/).
 *
 * - Unset, every owner block prints nothing and its markup is returned byte for byte (the look a block saved before
 *   these settings existed).
 * - A set value paints: the custom property the theme's stylesheet reads, on the block's own scope, in the device
 *   queries the theme used for its Customizer value.
 * - Unsafe values print nothing, and the floors the theme kept (tick box 10px, count 8px) hold.
 * - The settings the theme reads out of the saved shop template answer in the Customizer setting's shape.
 * - Every setting the table marks "S" is read by a builder, and every one marked "R" names an id the theme reads.
 *
 * Run with:
 *   vendor/bin/phpunit --filter ShopSettingsBlocksTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

namespace SGS\Blocks {
	if ( ! function_exists( __NAMESPACE__ . '\add_filter' ) ) {
		/**
		 * No-op add_filter(): the file registers its render_block filter at load.
		 *
		 * @return bool
		 */
		function add_filter(): bool {
			return true;
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\wp_strip_all_tags' ) ) {
		/**
		 * Minimal wp_strip_all_tags().
		 *
		 * @param string $text Text.
		 * @return string
		 */
		function wp_strip_all_tags( $text ) {
			return trim( strip_tags( (string) $text ) );
		}
	}
}

namespace {
	use PHPUnit\Framework\TestCase;

	if ( ! function_exists( 'parse_blocks' ) ) {
		/**
		 * A small parse_blocks() for the markup the tests write: `<!-- wp:name {json} -->`, `<!-- /wp:name -->`, `<!-- wp:name {json} /-->`.
		 *
		 * @param string $content Block markup.
		 * @return array<int, array<string, mixed>>
		 */
		function parse_blocks( string $content ): array {
			preg_match_all( '/<!--\s+(\/)?wp:([a-z0-9\/-]+)\s*(\{.*?\})?\s*(\/)?-->/s', $content, $m, PREG_SET_ORDER );
			$root  = array();
			$stack = array();
			foreach ( $m as $tag ) {
				$closing = '/' === $tag[1];
				if ( $closing ) {
					$done = array_pop( $stack );
					if ( $stack ) {
						$stack[ count( $stack ) - 1 ]['innerBlocks'][] = $done;
					} else {
						$root[] = $done;
					}
					continue;
				}
				$name  = false === strpos( $tag[2], '/' ) ? 'core/' . $tag[2] : $tag[2];
				$block = array(
					'blockName'   => $name,
					'attrs'       => ( isset( $tag[3] ) && '' !== $tag[3] ) ? json_decode( $tag[3], true ) : array(),
					'innerBlocks' => array(),
				);
				if ( ! empty( $tag[4] ) ) {
					if ( $stack ) {
						$stack[ count( $stack ) - 1 ]['innerBlocks'][] = $block;
					} else {
						$root[] = $block;
					}
				} else {
					$stack[] = $block;
				}
			}
			return $root;
		}
	}

	require_once dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/shop-settings.php';

	/**
	 * The shop settings' scoped CSS and the template read.
	 */
	final class ShopSettingsBlocksTest extends TestCase {

		private const SCOPE = 'sgs-shop-set-abc12345';

		private const LIST_MARKUP = '<ul data-block-name="woocommerce/product-template" class="sgs-pt-1a2b3c4d wp-block-woocommerce-product-template wc-block-product-template is-flex-container"><li>x</li></ul>';

		/**
		 * The CSS for a block name and attributes.
		 *
		 * @param string               $block Block name.
		 * @param array<string, mixed> $attrs Attributes.
		 * @return string
		 */
		private function css( string $block, array $attrs ): string {
			return \SGS\Blocks\sgs_shop_set_css( $block, $attrs, self::SCOPE );
		}

		public function test_every_owner_block_prints_nothing_when_unset(): void {
			foreach ( array_keys( \SGS\Blocks\SGS_SHOP_SET_PAINTERS ) as $block ) {
				$this->assertSame( '', $this->css( $block, array() ), $block );
			}
			$this->assertSame( '', $this->css( 'core/group', array( 'sgsShopGridGap' => array( 'desktop' => '8px' ) ) ) );
		}

		public function test_render_filter_returns_unset_markup_byte_for_byte(): void {
			foreach ( array( 'woocommerce/product-template', 'woocommerce/product-filters', 'woocommerce/catalog-sorting', 'woocommerce/product-filter-checkbox-list', 'woocommerce/product-filter-chips', 'sgs/container' ) as $block ) {
				$this->assertSame(
					self::LIST_MARKUP,
					\SGS\Blocks\sgs_inject_shop_settings( self::LIST_MARKUP, array( 'blockName' => $block, 'attrs' => array() ) ),
					$block
				);
			}
			$this->assertSame( self::LIST_MARKUP, \SGS\Blocks\sgs_inject_shop_settings( self::LIST_MARKUP, array( 'blockName' => 'core/group', 'attrs' => array( 'sgsShopGridGap' => array( 'desktop' => '9px' ) ) ) ) );
		}

		public function test_render_filter_scopes_a_set_block_and_appends_the_rule(): void {
			$out = \SGS\Blocks\sgs_inject_shop_settings(
				self::LIST_MARKUP,
				array(
					'blockName' => 'woocommerce/product-template',
					'attrs'     => array( 'sgsShopColumnsWide' => 5 ),
				)
			);
			$this->assertMatchesRegularExpression( '/class="sgs-shop-set sgs-pt-1a2b3c4d wp-block/', $out );
			$this->assertStringContainsString( '--sgs-shop-columns-wide:5', $out );
			$this->assertStringNotContainsString( 'style="', $out );
		}

		public function test_container_that_prepends_style_tags_gets_its_scope_on_the_real_root(): void {
			$markup = '<style>:where(.sgs-container--fit>*){min-width:0}</style><style>.sgs-band-width-88e6daa5>.x{max-width:1px}</style>'
				. '<section class="sgs-container sgs-shop-layout wp-block-sgs-container"><p>x</p></section>';
			$out    = \SGS\Blocks\sgs_inject_shop_settings(
				$markup,
				array(
					'blockName' => 'sgs/container',
					'attrs'     => array(
						'className'           => 'sgs-shop-layout',
						'gridTemplateColumns' => array( 'desktop' => '270px 1fr' ),
					),
				)
			);
			$this->assertMatchesRegularExpression( '/<section class="sgs-shop-set sgs-shop-set-[0-9a-f]{8} sgs-container /', $out );
			$this->assertStringStartsWith( '<style>:where(', $out );
			$this->assertStringNotContainsString( '<style class=', $out );
		}

		public function test_grid_card_minimum_carries_down_and_prints_the_theme_variable(): void {
			$css = $this->css( 'woocommerce/product-template', array( 'sgsShopCardMinWidth' => array( 'desktop' => '260px', 'mobile' => '9rem' ) ) );
			$this->assertStringContainsString( '.sgs-shop-set.' . self::SCOPE . '{--sgs-shop-card-min-setting:260px;}', $css );
			$this->assertStringContainsString( '--sgs-shop-card-min-setting:9rem', $css );
		}

		public function test_grid_gaps_use_the_themes_tier_variables(): void {
			$css = $this->css(
				'woocommerce/product-template',
				array(
					'sgsShopGridGap' => array(
						'desktop' => '40px 24px',
						'tablet'  => '30px',
						'mobile'  => '12px 8px',
					),
				)
			);
			$root = '.sgs-shop-set.' . self::SCOPE;
			$this->assertStringContainsString( $root . '{--sgs-shop-col-gap-setting:24px;--sgs-shop-row-gap-setting:40px;}', $css );
			$this->assertStringContainsString( '@media(min-width:768px) and (max-width:1023.98px){' . $root . '{--sgs-shop-col-gap-setting:30px;--sgs-shop-row-gap-setting:30px;}}', $css );
			$this->assertStringContainsString( '@media(max-width:767.98px){' . $root . '{--sgs-shop-col-gap-mobile-setting:8px;--sgs-shop-row-gap-mobile-setting:12px;}}', $css );
		}

		public function test_grid_a_blank_mobile_gap_prints_no_mobile_variable(): void {
			$css = $this->css( 'woocommerce/product-template', array( 'sgsShopGridGap' => array( 'desktop' => '20px' ) ) );
			$this->assertStringNotContainsString( 'mobile-setting', $css );
			$this->assertStringNotContainsString( '@media', $css );
		}

		public function test_grid_column_counts_carry_down_and_outrank_the_narrow_rules(): void {
			$css = $this->css( 'woocommerce/product-template', array( 'sgsShopGridColumns' => array( 'desktop' => 4, 'mobile' => 2 ) ) );
			$list = ':root body .wc-block-product-template.sgs-shop-set.' . self::SCOPE;
			$this->assertStringContainsString( '@media(min-width:1024px){' . $list . '{grid-template-columns:repeat(4,minmax(0,1fr))}}', $css );
			$this->assertStringContainsString( '@media(min-width:768px) and (max-width:1023.98px){' . $list . '{grid-template-columns:repeat(4,minmax(0,1fr))}}', $css );
			$this->assertStringContainsString( '@media(max-width:767.98px){' . $list . '{grid-template-columns:repeat(2,minmax(0,1fr))}}', $css );
			$this->assertSame( '', $this->css( 'woocommerce/product-template', array( 'sgsShopGridColumns' => array( 'desktop' => 0, 'tablet' => 13, 'mobile' => 'x' ) ) ) );
		}

		public function test_unsafe_lengths_print_nothing(): void {
			$this->assertSame( '', $this->css( 'woocommerce/product-template', array( 'sgsShopCardMinWidth' => array( 'desktop' => '10px;}body{x:y' ) ) ) );
			$this->assertSame( '', $this->css( 'woocommerce/product-template', array( 'sgsShopGridGap' => array( 'desktop' => 'url(x) 1px 2px' ) ) ) );
			$this->assertSame( '', $this->css( 'woocommerce/product-filters', array( 'sgsShopCloseIconSize' => array( 'desktop' => 'expression(1)' ) ) ) );
			$this->assertStringNotContainsString( ';}x{', $this->css( 'woocommerce/product-filter-checkbox-list', array( 'sgsShopListHoverColour' => 'red;}x{' ) ) );
		}

		public function test_filters_set_the_close_icon_and_heading_on_the_page_root(): void {
			$css = $this->css(
				'woocommerce/product-filters',
				array(
					'sgsShopCloseIconSize'        => array( 'desktop' => '24px', 'mobile' => '28px' ),
					'sgsShopCloseIconStrokeWidth' => '3px',
					'sgsShopHeadingSize'          => array( 'desktop' => '1.25rem' ),
				)
			);
			$root = ':root:has(.sgs-shop-set.' . self::SCOPE . ')';
			$this->assertStringContainsString( $root . '{--sgs-filter-close-size:24px;}', $css );
			$this->assertStringContainsString( '--sgs-filter-close-size:28px', $css );
			$this->assertStringContainsString( $root . '{--sgs-filter-heading-size:1.25rem;}', $css );
			$this->assertStringContainsString( $root . '{--sgs-filter-close-stroke:3px;}', $css );
			$this->assertSame( '', $this->css( 'woocommerce/product-filters', array( 'sgsShopCloseIconStrokeWidth' => '9em; x' ) ) );
		}

		public function test_filters_set_the_plain_drawer_header_padding_on_the_page_root(): void {
			$css  = $this->css(
				'woocommerce/product-filters',
				array(
					'sgsShopHeaderPaddingBlock'  => array( 'desktop' => '20px' ),
					'sgsShopHeaderPaddingInline' => array( 'desktop' => '24px', 'mobile' => '1rem' ),
				)
			);
			$root = ':root:has(.sgs-shop-set.' . self::SCOPE . ')';
			$this->assertStringContainsString( $root . '{--sgs-filter-header-pad-y:20px;}', $css );
			$this->assertStringContainsString( $root . '{--sgs-filter-header-pad-x:24px;}', $css );
			$this->assertStringContainsString( $root . '{--sgs-filter-sheet-border-width:0px;}', $this->css( 'woocommerce/product-filters', array( 'sgsShopDrawerFrameWidth' => array( 'desktop' => '0px' ) ) ), 'a frame thickness of 0 prints on the page root' );
			$this->assertMatchesRegularExpression( '/@media[^{]*\{' . preg_quote( $root, '/' ) . '\{--sgs-filter-header-pad-x:1rem;\}\}/', $css, 'the mobile value prints in its own query' );
			$this->assertStringNotContainsString( 'pad-y:20px;}@media', $css, 'a device that sets nothing prints nothing of its own' );
		}

		public function test_control_the_header_padding_prints_nothing_unset_or_unsafe_and_the_other_filter_settings_still_print(): void {
			$this->assertSame( '', $this->css( 'woocommerce/product-filters', array() ), 'unset: the theme keeps 16px 20px' );
			foreach ( array( '10px;}body{x:y', 'expression(1)', '' ) as $bad ) {
				$css = $this->css( 'woocommerce/product-filters', array( 'sgsShopHeaderPaddingBlock' => array( 'desktop' => $bad ), 'sgsShopHeaderPaddingInline' => array( 'desktop' => $bad ) ) );
				$this->assertSame( '', $css, 'value "' . $bad . '" prints nothing' );
			}
			$css = $this->css( 'woocommerce/product-filters', array( 'sgsShopHeadingSize' => array( 'desktop' => '1.25rem' ) ) );
			$this->assertStringContainsString( '--sgs-filter-heading-size:1.25rem', $css );
			$this->assertStringNotContainsString( 'header-pad', $css, 'control: the heading size does not touch the header padding' );
		}

		public function test_checkbox_list_keeps_the_themes_floors(): void {
			$css = $this->css(
				'woocommerce/product-filter-checkbox-list',
				array(
					'sgsShopListFontSize'       => array( 'desktop' => '15px' ),
					'sgsShopListRowSpacing'     => '4px',
					'sgsShopListFontWeight'     => '650',
					'sgsShopListCountSize'      => '0px',
					'sgsShopListBoxSize'        => '2px',
					'sgsShopListBoxBorderWidth' => '1px',
				)
			);
			$this->assertStringContainsString( '--sgs-filter-list-size:15px', $css );
			$this->assertStringContainsString( '--sgs-filter-list-row:4px', $css );
			$this->assertStringContainsString( '--sgs-filter-list-weight:600', $css );
			$this->assertStringContainsString( '--sgs-filter-count-size:max(8px,0px)', $css );
			$this->assertStringContainsString( '--sgs-filter-box-size:max(10px,2px)', $css );
			$this->assertStringContainsString( '--sgs-filter-box-border:1px', $css );
		}

		public function test_chips_and_sort_print_their_variables(): void {
			$this->assertStringContainsString( '--sgs-filter-option-size:14px', $this->css( 'woocommerce/product-filter-chips', array( 'sgsShopOptionSize' => array( 'desktop' => '14px' ) ) ) );
			$this->assertStringContainsString( '--sgs-swatch-hover-scale:1.12', $this->css( 'woocommerce/product-filter-chips', array( 'sgsShopSwatchHoverScale' => 112 ) ) );
			$this->assertSame( '', $this->css( 'woocommerce/product-filter-chips', array( 'sgsShopSwatchHoverScale' => 100 ) ) );
			$this->assertStringContainsString( '--sgs-shop-sort-size:1rem', $this->css( 'woocommerce/catalog-sorting', array( 'sgsShopSortSize' => array( 'desktop' => '1rem' ) ) ) );
		}

		public function test_container_bridges_only_the_shop_layout_and_filter_aside(): void {
			$layout = $this->css(
				'sgs/container',
				array(
					'className'           => 'sgs-shop-layout',
					'gap'                 => array( 'desktop' => '2rem', 'mobile' => '1rem' ),
					'gridTemplateColumns' => array( 'desktop' => '300px 1fr' ),
				)
			);
			$this->assertStringContainsString( '--sgs-shop-layout-gap-setting:2rem', $layout );
			$this->assertStringContainsString( '--sgs-shop-layout-gap-setting:1rem', $layout );
			$this->assertStringContainsString( '--sgs-shop-filters-width-setting:300px', $layout );
			$aside = $this->css( 'sgs/container', array( 'className' => 'sgs-shop-filters', 'pinGap' => array( 'desktop' => '32px' ) ) );
			$this->assertStringContainsString( '--sgs-shop-filter-sticky-gap:32px', $aside );
			$this->assertSame( '', $this->css( 'sgs/container', array( 'className' => 'other', 'gap' => array( 'desktop' => '2rem' ), 'pinGap' => array( 'desktop' => '9px' ) ) ) );
			$this->assertSame( '', $this->css( 'sgs/container', array( 'className' => 'sgs-shop-filters__toggle', 'pinGap' => array( 'desktop' => '9px' ) ) ) );
		}

		private const TEMPLATE = '<!-- wp:sgs/container {"className":"sgs-shop-filters","sgsShopPanelStyle":"plain"} -->'
			. '<!-- wp:woocommerce/product-filters {"sgsShopHideDesktopHeading":true,"sgsShopDrawerBreakpoint":"1024","sgsShopDrawerClearLabel":"Reset","sgsShopDrawerApplyShowsCount":true,"sgsShopDrawerCaps":true} -->'
			. '<!-- wp:woocommerce/product-filter-active {"sgsShopActiveHideGroupName":false,"sgsShopActivePlacement":"bar"} /-->'
			. '<!-- /wp:woocommerce/product-filters -->'
			. '<!-- /wp:sgs/container -->'
			. '<!-- wp:sgs/button {"className":"sgs-shop-filters__toggle","sgsShopToggleLook":"outlined","sgsShopHideToggleCount":true} /-->'
			. '<!-- wp:sgs/button {"className":"other","sgsShopTogglePlace":"toolbar"} /-->'
			. '<!-- wp:woocommerce/product-collection {"sgsShopPaginationMode":"pages","sgsShopBatchSize":30} -->'
			. '<!-- wp:woocommerce/catalog-sorting {"sgsShopSortOptions":[{"value":"price","label":"Cheapest"},{"value":"","label":"x"},{"value":"date","label":"Newest"}],"sgsShopSortBrandAz":true} /-->'
			. '<!-- wp:woocommerce/product-template {"sgsShopGridColumns":{"desktop":3,"mobile":1}} /-->'
			. '<!-- /wp:woocommerce/product-collection -->';

		public function test_the_theme_reads_the_saved_template_in_the_customizer_settings_shape(): void {
			$read = static fn( string $id ) => \SGS\Blocks\sgs_shop_setting( $id, null, self::TEMPLATE );
			$this->assertFalse( $read( 'sgs_shop_filter_desktop_heading' ), 'a hide switch that is on reads as the setting turned off' );
			$this->assertSame( 1024, $read( 'sgs_shop_filter_drawer_breakpoint' ) );
			$this->assertSame( 'Reset', $read( 'sgs_shop_clear_label' ) );
			$this->assertTrue( $read( 'sgs_shop_result_count_enabled' ) );
			$this->assertTrue( $read( 'sgs_shop_drawer_caps' ) );
			$this->assertSame( 'plain', $read( 'sgs_shop_filter_panel_style' ) );
			$this->assertTrue( $read( 'sgs_shop_active_prefix' ), 'a stored false of a hide switch is the setting left on' );
			$this->assertSame( 'bar', $read( 'sgs_shop_active_place' ) );
			$this->assertSame( 'outlined', $read( 'sgs_shop_toggle_look' ) );
			$this->assertFalse( $read( 'sgs_shop_toggle_count' ) );
			$this->assertNull( $read( 'sgs_shop_toggle_place' ), 'a button without the filter button class is not the filter button' );
			$this->assertSame( 'pages', $read( 'sgs_shop_pagination_mode' ) );
			$this->assertSame( 30, $read( 'sgs_shop_batch_size' ) );
			$this->assertSame( "price|Cheapest\ndate|Newest", $read( 'sgs_shop_sort_menu' ), 'a row without both parts is dropped' );
			$this->assertTrue( $read( 'sgs_shop_sort_brand_az_enabled' ) );
		}

		/**
		 * The drawer breakpoint reads as the px width the drawer switches at: a tier or a custom width inside the control's range.
		 */
		public function test_the_drawer_breakpoint_reads_a_custom_width(): void {
			$read = static fn( string $saved ) => \SGS\Blocks\sgs_shop_setting(
				'sgs_shop_filter_drawer_breakpoint',
				null,
				'<!-- wp:woocommerce/product-filters {"sgsShopDrawerBreakpoint":' . $saved . '} /-->'
			);
			$this->assertSame( 1060, $read( '"1060"' ), 'a custom width of 1060 switches the drawer at 1060' );
			$this->assertSame( 1060, $read( '1060' ) );
			$this->assertSame( 1024, $read( '"1024"' ), 'the tablet tier reads as before' );
			$this->assertSame( 768, $read( '"768"' ) );
			$this->assertNull( $read( '""' ), 'blank keeps the theme default' );
			$this->assertNull( $read( '"100"' ), 'a width under the control range is not read' );
			$this->assertNull( $read( '"99999"' ), 'a width over the control range is not read' );
			$this->assertNull( $read( '"wide"' ) );
		}

		public function test_an_unset_template_answers_null_so_the_theme_uses_its_default(): void {
			$bare = '<!-- wp:woocommerce/product-filters /--><!-- wp:woocommerce/catalog-sorting /--><!-- wp:sgs/button {"className":"sgs-shop-filters__toggle"} /-->';
			foreach ( array( 'sgs_shop_filter_desktop_heading', 'sgs_shop_filter_drawer_breakpoint', 'sgs_shop_clear_label', 'sgs_shop_sort_menu', 'sgs_shop_toggle_look', 'sgs_shop_sticky_trigger', 'sgs_shop_not_a_setting' ) as $id ) {
				$this->assertNull( \SGS\Blocks\sgs_shop_setting( $id, null, $bare ), $id );
				$this->assertNull( \SGS\Blocks\sgs_shop_setting( $id, null, '' ), $id );
			}
		}

		public function test_cards_stay_upright_from_two_columns_on_any_device(): void {
			$this->assertTrue( \SGS\Blocks\sgs_shop_columns_upright( '<!-- wp:woocommerce/product-template {"sgsShopGridColumns":{"desktop":4}} /-->' ) );
			$this->assertTrue( \SGS\Blocks\sgs_shop_columns_upright( '<!-- wp:woocommerce/product-template {"sgsShopGridColumns":{"mobile":2}} /-->' ) );
			$this->assertFalse( \SGS\Blocks\sgs_shop_columns_upright( '<!-- wp:woocommerce/product-template {"sgsShopGridColumns":{"desktop":1}} /-->' ) );
			$this->assertFalse( \SGS\Blocks\sgs_shop_columns_upright( '<!-- wp:woocommerce/product-template /-->' ) );
		}

		public function test_the_media_sizing_reads_plain_pixel_values_only(): void {
			$this->assertSame( 250.0, \SGS\Blocks\sgs_shop_attr_px( array( 'sgsShopCardMinWidth' => array( 'desktop' => '250px' ) ), 'sgsShopCardMinWidth' ) );
			$this->assertSame( 18.0, \SGS\Blocks\sgs_shop_attr_px( array( 'sgsShopGridGap' => array( 'desktop' => '30px 18px' ) ), 'sgsShopGridGap', 'column' ) );
			$this->assertNull( \SGS\Blocks\sgs_shop_attr_px( array( 'sgsShopCardMinWidth' => array( 'desktop' => '15rem' ) ), 'sgsShopCardMinWidth' ) );
			$this->assertNull( \SGS\Blocks\sgs_shop_attr_px( array(), 'sgsShopCardMinWidth' ) );
		}

		public function test_every_setting_is_painted_by_a_builder_or_read_by_the_theme(): void {
			$table  = \SGS\Blocks\sgs_shop_settings_table();
			$css    = (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/css.php' );
			$theme  = dirname( __DIR__, 4 ) . '/theme/sgs-theme/inc';
			$theme_src = '';
			$theme_files = array();
			foreach ( glob( $theme . '/shop-*.php' ) ?: array() as $file ) {
				$theme_files[ $file ] = (string) file_get_contents( $file );
				$theme_src           .= $theme_files[ $file ];
			}
			$heading = (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/heading.php' );
			$this->assertNotEmpty( $table['settings'] );
			foreach ( $table['settings'] as $row ) {
				if ( 'S' === $row['read'] ) {
					$this->assertArrayHasKey( $row['blocks'][0], \SGS\Blocks\SGS_SHOP_SET_PAINTERS, $row['attr'] . ': no builder paints this block' );
					$this->assertStringContainsString( "'" . $row['attr'] . "'", $css, $row['attr'] . ' is read by no builder' );
				} elseif ( 'B' === $row['read'] ) {
					$this->assertStringContainsString( "'" . $row['attr'] . "'", $heading, $row['attr'] . ' is read by no block render' );
				} elseif ( is_dir( $theme ) ) {
					foreach ( array_keys( $row['ids'] ) as $id ) {
						$this->assertStringContainsString( "'" . $id . "'", $theme_src, $row['attr'] . ': the theme never reads ' . $id );
						// A setting read before or outside its block's render goes through shop_block_setting(): the id is named in a
						// direct call, or sits in a file that passes an id variable to it (a table walked by a helper).
						$direct = 1 === preg_match( "/shop_block_setting\(\s*'" . preg_quote( $id, '/' ) . "'/", $theme_src );
						$walked = false;
						foreach ( $theme_files as $source ) {
							if ( str_contains( $source, "'" . $id . "'" ) && 1 === preg_match( '/shop_block_setting\(\s*\$/', $source ) ) {
								$walked = true;
							}
						}
						$this->assertTrue( $direct || $walked, $id . ' is read by the theme without going through shop_block_setting()' );
						$this->assertSame( 0, preg_match( "/get_theme_mod\(\s*'" . preg_quote( $id, '/' ) . "'/", $theme_src ), $id . ' is still read straight from the theme mod' );
					}
				}
			}
		}
	}
}
