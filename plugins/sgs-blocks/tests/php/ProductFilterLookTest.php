<?php
/**
 * Tests: the "look" extension on woocommerce/product-filter-chips, woocommerce/catalog-sorting and
 * woocommerce/product-results-count.
 *
 * Set values print scoped rules on the chip buttons, the count and the sort select; an unset block is
 * returned byte for byte; the chips' stored colours reach the buttons only when sgsChipPaintButtons is on;
 * other blocks are ignored.
 *
 * Run with: vendor/bin/phpunit --filter ProductFilterLookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

namespace SGS\Blocks {
	if ( ! function_exists( __NAMESPACE__ . '\add_filter' ) ) {
		/**
		 * No-op add_filter(): the extension file registers its render_block filter at load.
		 *
		 * @return bool
		 */
		function add_filter(): bool {
			return true;
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\wp_enqueue_script_module' ) ) {
		/**
		 * No-op wp_enqueue_script_module(): the chips actions module is loaded by the markup filter.
		 *
		 * @return void
		 */
		function wp_enqueue_script_module(): void {}
	}
	if ( ! function_exists( __NAMESPACE__ . '\wp_style_engine_get_styles' ) ) {
		/**
		 * Minimal wp_style_engine_get_styles(): the chips' padding as CSS.
		 *
		 * @param array<string, mixed> $block_styles Style data.
		 * @return array<string, string>
		 */
		function wp_style_engine_get_styles( $block_styles ) {
			return array( 'css' => isset( $block_styles['spacing']['padding'] ) ? 'padding-top:0;padding-left:18px' : '' );
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\remove_query_arg' ) ) {
		/**
		 * Minimal remove_query_arg(): returns the page path.
		 *
		 * @return string
		 */
		function remove_query_arg(): string {
			return '/gifts/';
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\add_query_arg' ) ) {
		/**
		 * Minimal add_query_arg() for one key and value.
		 *
		 * @param string $key   Key.
		 * @param string $value Value.
		 * @param string $url   URL.
		 * @return string
		 */
		function add_query_arg( $key, $value, $url ) {
			return $url . '?' . $key . '=' . $value;
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\sanitize_title' ) ) {
		/**
		 * Minimal sanitize_title().
		 *
		 * @param string $title Title.
		 * @return string
		 */
		function sanitize_title( $title ) {
			return strtolower( preg_replace( '/[^a-z0-9-]+/i', '-', trim( (string) $title ) ) );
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

	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-look.php';

	/**
	 * Chips and sort look rules.
	 */
	final class ProductFilterLookTest extends TestCase {

		private const CHIPS = '<div data-block-name="woocommerce/product-filter-chips" class="sgs-look-1a2b3c4d wp-block-woocommerce-product-filter-chips"><fieldset><div class="wc-block-product-filter-chips__items"></div></fieldset></div>';
		private const SORT  = '<div data-block-name="woocommerce/catalog-sorting" class="sgs-look-5e6f7a8b woocommerce wc-block-catalog-sorting"><form><select class="orderby"></select></form></div>';

		public function test_chip_weight_and_border_width_print_on_the_buttons(): void {
			$css = \SGS\Blocks\sgs_filter_look_chips_css(
				array(
					'sgsChipFontWeight'  => '700',
					'sgsChipBorderWidth' => '2px',
				),
				'sgs-look-1a2b3c4d'
			);
			// The width prints through the shared border assembler: all four sides, on the solid style a width paints.
			$this->assertStringContainsString( '.sgs-filter-look.sgs-look-1a2b3c4d .wc-block-product-filter-chips__item{font-weight:700;border-style:solid;border-width:2px 2px 2px 2px;}', $css );
		}

		public function test_stored_colours_reach_the_buttons_only_when_painting_is_on(): void {
			$attrs = array(
				'customChipBackground'         => '#FFFAF0',
				'customChipBorder'             => '#3A2A22',
				'customChipText'               => '#3A2A22',
				'customSelectedChipBackground' => '#F9CF6E',
			);
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( $attrs, 'sgs-look-1a2b3c4d' ) );
			$css = \SGS\Blocks\sgs_filter_look_chips_css( $attrs + array( 'sgsChipPaintButtons' => true ), 'sgs-look-1a2b3c4d' );
			$this->assertStringContainsString( '__item{background:#FFFAF0;border-color:#3A2A22;color:#3A2A22;}', $css );
			$this->assertStringContainsString( '__item[aria-checked="true"]{background:#F9CF6E;}', $css );
		}

		public function test_count_pill_prints_on_the_count(): void {
			$css = \SGS\Blocks\sgs_filter_look_chips_css(
				array(
					'sgsChipCountPill'       => true,
					'sgsChipCountBackground' => '#F9CF6E',
					'sgsChipCountColour'     => '#3A2A22',
				),
				'sgs-look-1a2b3c4d'
			);
			$this->assertStringContainsString( '.wc-block-product-filter-chips__count{display:inline-flex;align-items:center;justify-content:center;padding-inline:0.5em;min-width:1.5em;border-radius:999px;background-color:#F9CF6E;color:#3A2A22;}', $css );
		}

		public function test_count_gap_spaces_the_name_from_the_count(): void {
		$css = \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipCountGap' => '8px' ), 'sgs-look-1a2b3c4d' );
		$this->assertSame( '.sgs-filter-look.sgs-look-1a2b3c4d .wc-block-product-filter-chips__label{column-gap:8px;}', $css );
		$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipCountGap' => '8px}body{color:red' ), 'sgs-look-1a2b3c4d' ) );
	}

	public function test_sort_select_look(): void {
			$css = \SGS\Blocks\sgs_filter_look_sort_css(
				array(
					'sgsSortBackground'   => '#FFFAF0',
					'sgsSortBorderColour' => '#3A2A22',
					'sgsSortBorderWidth'  => '2px',
					'sgsSortBorderRadius' => '999px',
					'sgsSortFontWeight'   => '700',
				),
				'sgs-look-5e6f7a8b'
			);
			// The border prints through the shared assembler (all four sides); the corner is checked by CommerceLookBorderPartsTest, whose
			// child process loads the style-engine stub the assembler reads.
			$this->assertStringContainsString( '{background-color:#FFFAF0;border-style:solid;border-width:2px 2px 2px 2px;border-color:#3A2A22;', $css );
			$this->assertStringContainsString( 'font-weight:700;}', $css );
		}

		public function test_sort_select_extras(): void {
			$css = \SGS\Blocks\sgs_filter_look_sort_css(
				array(
					'sgsSortFontFamily'    => 'Georgia, serif',
					'sgsSortHeight'        => '44px',
					'sgsSortPaddingInline' => '14px',
					'sgsSortShadow'        => '3px 3px 0 0',
					'sgsSortShadowColour'  => '#3A2A22',
				),
				'sgs-look-5e6f7a8b'
			);
			$select = '.sgs-filter-look.sgs-look-5e6f7a8b select.orderby';
			$this->assertStringContainsString( $select . '{font-family:Georgia, serif;height:44px;min-height:44px;padding-inline:14px;box-shadow:', $css );
			$this->assertStringContainsString( '#3A2A22', $css, 'the shadow takes its colour' );
		}

		public function test_sort_select_hover_and_focus(): void {
			$css    = \SGS\Blocks\sgs_filter_look_sort_css(
				array(
					'sgsSortHoverBackground'   => '#F9CF6E',
					'sgsSortHoverBorderColour' => '#3A2A22',
					'sgsSortFocusBorderColour' => '#B0306A',
				),
				'sgs-look-5e6f7a8b'
			);
			$select = '.sgs-filter-look.sgs-look-5e6f7a8b select.orderby';
			$this->assertStringContainsString( $select . ':hover{background-color:#F9CF6E;border-color:#3A2A22;}', $css );
			$this->assertStringContainsString( $select . ':focus-visible{border-color:#B0306A;}', $css );
			$this->assertGreaterThan( strpos( $css, ':hover{' ), strrpos( $css, ':focus-visible{border-color:#B0306A;}' ), 'the focus colour prints after the hover pair' );
			// Negative control: no setting, no rule; an unsafe height prints nothing.
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_sort_css( array( 'sgsSortHeight' => '44px;}x{y:z' ), 'sgs-look-5e6f7a8b' ) );
		}

		public function test_unsafe_values_print_nothing(): void {
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipBorderWidth' => '2px;}body{x:y', 'sgsChipFontWeight' => 'bold;' ), 'sgs-look-1a2b3c4d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_sort_css( array( 'sgsSortBorderRadius' => '9px;}x{y:z' ), 'sgs-look-5e6f7a8b' ) );
		}

		public function test_render_filter_scopes_the_block_and_appends_the_rule(): void {
			$out = \SGS\Blocks\sgs_inject_filter_look( self::SORT, array( 'blockName' => 'woocommerce/catalog-sorting', 'attrs' => array( 'sgsSortBorderWidth' => '2px' ) ) );
			$this->assertMatchesRegularExpression( '/class="sgs-filter-look sgs-look-5e6f7a8b woocommerce/', $out );
			$this->assertStringContainsString( '<style>.sgs-filter-look.sgs-look-5e6f7a8b select.orderby{border-style:solid;border-width:2px 2px 2px 2px;}</style>', $out );
			$this->assertStringNotContainsString( 'style="', $out );
		}

		public function test_unset_blocks_and_other_blocks_are_returned_untouched(): void {
			$this->assertSame( self::CHIPS, \SGS\Blocks\sgs_inject_filter_look( self::CHIPS, array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array() ) ) );
			$this->assertSame( self::SORT, \SGS\Blocks\sgs_inject_filter_look( self::SORT, array( 'blockName' => 'woocommerce/catalog-sorting', 'attrs' => array( 'sgsSortFontWeight' => '' ) ) ) );
			$this->assertSame( self::SORT, \SGS\Blocks\sgs_inject_filter_look( self::SORT, array( 'blockName' => 'core/group', 'attrs' => array( 'sgsSortBorderRadius' => '999px' ) ) ) );
		}

		public function test_chip_text_size_corner_and_padding_print_on_the_buttons(): void {
			$css = \SGS\Blocks\sgs_filter_look_chips_css(
				array(
					'sgsChipFontSize' => '15px',
					'sgsChipPadding'  => array(
						'top'    => '0px',
						'right'  => '18px',
						'bottom' => '0px',
						'left'   => '18px',
					),
				),
				'sgs-look-1a2b3c4d'
			);
			$this->assertStringContainsString( '.sgs-filter-look.sgs-look-1a2b3c4d .wc-block-product-filter-chips__item{font-size:15px;padding-top:0px;padding-right:18px;padding-bottom:0px;padding-left:18px;}', $css );
			// One side set prints that side alone; an unsafe or empty value prints nothing.
			$this->assertStringContainsString( '__item{padding-left:12px;}', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipPadding' => array( 'left' => '12px' ) ), 'sgs-look-1a2b3c4d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipFontSize' => '', 'sgsChipRadius' => '', 'sgsChipPadding' => array() ), 'sgs-look-1a2b3c4d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipRadius' => '9px;}x{y:z', 'sgsChipFontSize' => '1em}' ), 'sgs-look-1a2b3c4d' ) );
		}

		public function test_results_count_size_and_weight_print_on_the_line_and_nothing_when_unset(): void {
			$css = \SGS\Blocks\sgs_filter_look_count_css( array( 'sgsCountFontSize' => '15px', 'sgsCountFontWeight' => '700' ), 'sgs-look-9c8b7a6d' );
			// The line alone takes the size: a relative size set on the block too would compound (1.25em of 1.25em).
			$this->assertSame( '.sgs-filter-look.sgs-look-9c8b7a6d .woocommerce-result-count{font-size:15px;font-weight:700;}', $css );
			$this->assertStringNotContainsString( '9c8b7a6d,', \SGS\Blocks\sgs_filter_look_count_css( array( 'sgsCountFontSize' => '1.25em' ), 'sgs-look-9c8b7a6d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_count_css( array(), 'sgs-look-9c8b7a6d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_count_css( array( 'sgsCountFontSize' => '15px;}x{y:z' ), 'sgs-look-9c8b7a6d' ) );
			$block = '<div class="sgs-look-9c8b7a6d wp-block-woocommerce-product-results-count"><p class="woocommerce-result-count">Showing all 5 results</p></div>';
			$out   = \SGS\Blocks\sgs_inject_filter_look( $block, array( 'blockName' => 'woocommerce/product-results-count', 'attrs' => array( 'sgsCountFontWeight' => '700' ) ) );
			$this->assertStringContainsString( '<style>.sgs-filter-look.sgs-look-9c8b7a6d .woocommerce-result-count{font-weight:700;}</style>', $out );
			$this->assertStringNotContainsString( 'style="', $out );
			$this->assertSame( $block, \SGS\Blocks\sgs_inject_filter_look( $block, array( 'blockName' => 'woocommerce/product-results-count', 'attrs' => array() ) ) );
		}

		public function test_results_count_margin_prints_each_set_side_on_the_line(): void {
			$css = \SGS\Blocks\sgs_filter_look_count_css( array( 'sgsCountMargin' => array( 'top' => '0px', 'bottom' => '18px' ) ), 'sgs-look-9c8b7a6d' );
			$this->assertSame( '.sgs-filter-look.sgs-look-9c8b7a6d .woocommerce-result-count{margin-top:0px;margin-bottom:18px;}', $css );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_count_css( array( 'sgsCountMargin' => array() ), 'sgs-look-9c8b7a6d' ) );
		}

		public function test_chip_least_height_prints_on_the_buttons_and_nothing_when_unset(): void {
			$css = \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipMinHeight' => '46px' ), 'sgs-look-1a2b3c4d' );
			$this->assertStringContainsString( '.wc-block-product-filter-chips__item{min-height:46px;}', $css );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipMinHeight' => '' ), 'sgs-look-1a2b3c4d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipMinHeight' => '46px;}x{y:z' ), 'sgs-look-1a2b3c4d' ) );
		}

		public function test_count_pill_size_and_text_size_print_only_with_the_pill(): void {
			$attrs = array(
				'sgsChipCountSize'     => '22px',
				'sgsChipCountFontSize' => '12px',
			);
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( $attrs, 'sgs-look-1a2b3c4d' ) );
			$css = \SGS\Blocks\sgs_filter_look_chips_css( $attrs + array( 'sgsChipCountPill' => true ), 'sgs-look-1a2b3c4d' );
			$this->assertStringContainsString( 'min-width:22px;height:22px;font-size:12px;border-radius:999px;', $css );
		}

		private const COUNTED = '<div class="wc-block-product-filter-chips__items"><button><span class="wc-block-product-filter-chips__count">
			(<span data-wp-text="context.item.count">3</span>)
		</span></button><template><span class="wc-block-product-filter-chips__count">(<span data-wp-text="context.item.count"></span>)</span></template></div>';

		public function test_pill_drops_the_brackets_around_the_count_but_keeps_the_store_span(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipCountPill' => true ) );
			$out   = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block );
			$this->assertStringNotContainsString( '(<span', $out );
			$this->assertStringNotContainsString( '</span>)', $out );
			$this->assertSame( 2, substr_count( $out, '<span data-wp-text="context.item.count">' ) );
		}

		public function test_without_the_pill_or_the_all_label_the_markup_is_returned_untouched(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array() );
			$this->assertSame( self::COUNTED, \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block ) );
			$this->assertSame( self::COUNTED, \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, array( 'blockName' => 'core/group', 'attrs' => array( 'sgsChipAllLabel' => 'All' ) ) ) );
		}

		public function test_all_chip_is_first_and_current_only_while_nothing_is_chosen(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipAllLabel' => 'All' ) );
			$make  = static fn( bool $selected ): object => (object) array(
				'context' => array(
					'woocommerce/selectableItems' => array( 'items' => array( array( 'type' => 'taxonomy/product_cat', 'selected' => $selected ) ) ),
				),
			);
			$none   = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block, $make( false ) );
			$chosen = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block, $make( true ) );
			$this->assertStringContainsString( '<div class="wc-block-product-filter-chips__items"><a class="wc-block-product-filter-chips__item sgs-filter-look__all" href="', $none );
			$this->assertStringContainsString( 'aria-current="true"', $none );
			$this->assertStringNotContainsString( 'aria-current', $chosen );
			$this->assertStringContainsString( '>All</span>', $chosen );
		}

		private const WC_BUTTONS = '<div role="group" class="wp-block-woocommerce-product-filter-chips"><div class="wc-block-product-filter-chips__items"><button role="checkbox" data-wp-on--click="actions.toggle">A</button><template><button role="checkbox" data-wp-on--click="actions.toggle">B</button></template></div></div>';

		public function test_single_choice_routes_the_chips_to_the_one_at_a_time_action_and_marks_them_as_radios(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipSingle' => true ) );
			$out   = \SGS\Blocks\sgs_filter_look_chips_markup( self::WC_BUTTONS, $block );
			$this->assertSame( 2, substr_count( $out, 'data-wp-on--click="sgs/product-filter-chips::actions.toggleSingle"' ) );
			$this->assertStringNotContainsString( '"actions.toggle"', $out );
			$this->assertStringNotContainsString( 'role="checkbox"', $out );
			$this->assertSame( 2, substr_count( $out, 'role="radio"' ) );
			$this->assertStringContainsString( 'role="radiogroup"', $out );
		}

		public function test_single_choice_is_off_by_default_and_leaves_the_markup_untouched(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array() );
			$this->assertSame( self::WC_BUTTONS, \SGS\Blocks\sgs_filter_look_chips_markup( self::WC_BUTTONS, $block ) );
			$off = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipSingle' => false ) );
			$this->assertSame( self::WC_BUTTONS, \SGS\Blocks\sgs_filter_look_chips_markup( self::WC_BUTTONS, $off ) );
		}

		public function test_all_chip_clears_in_place_through_the_interactivity_action(): void {
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipAllLabel' => 'All' ) );
			$inst  = (object) array(
				'context' => array(
					'woocommerce/selectableItems' => array( 'items' => array( array( 'type' => 'taxonomy/product_cat', 'selected' => false ) ) ),
				),
			);
			$out = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block, $inst );
			$this->assertStringContainsString( 'data-wp-interactive="sgs/product-filter-chips"', $out );
			$this->assertStringContainsString( 'data-wp-on--click="actions.clearAll"', $out );
			$this->assertStringContainsString( 'data-sgs-all-type="taxonomy/product_cat"', $out );
			$this->assertStringContainsString( 'href="', $out );
		}

		public function test_all_chip_takes_the_chips_padding(): void {
			$css = \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipAllLabel' => 'All', 'style' => array( 'spacing' => array( 'padding' => array( 'left' => '18px' ) ) ) ), 'sgs-look-1a2b3c4d' );
			$this->assertStringContainsString( '.sgs-filter-look__all{display:inline-flex;align-items:center;text-decoration:none;padding-top:0;padding-left:18px;}', $css );
		}

		public function test_all_chip_css_prints_only_with_a_label(): void {
			$this->assertStringNotContainsString( 'sgs-filter-look__all', \SGS\Blocks\sgs_filter_look_chips_css( array(), 'sgs-look-1a2b3c4d' ) );
			$this->assertStringContainsString( '.sgs-filter-look__all[aria-current="true"]{', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipAllLabel' => 'All' ), 'sgs-look-1a2b3c4d' ) );
		}

		public function test_chosen_chip_shadow_and_shift_print_on_the_chosen_chip_and_the_current_all_chip(): void {
			$set = array(
				'sgsChipAllLabel'             => 'All',
				'sgsChipSelectedShadow'       => '3px 3px 0 0',
				'sgsChipSelectedShadowColour' => '#3A2A22',
				'sgsChipSelectedOffsetX'      => '-2px',
				'sgsChipSelectedOffsetY'      => '-2px',
			);
			$css = \SGS\Blocks\sgs_filter_look_chips_css( $set, 'sgs-look-1a2b3c4d' );
			$this->assertMatchesRegularExpression( '~__item\[aria-checked="true"\]\{box-shadow:3px 3px 0px 0px \#3A2A22;.*?translate:-2px -2px;\}~s', $css );
			$this->assertMatchesRegularExpression( '~__all\[aria-current="true"\]\{[^}]*box-shadow:3px 3px 0px 0px \#3A2A22;.*?translate:-2px -2px;\}~s', $css );
			$this->assertStringContainsString( 'translate:-2px 0;}', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipSelectedOffsetX' => '-2px' ), 'sgs-look-1a2b3c4d' ) );
			$this->assertSame( '', \SGS\Blocks\sgs_filter_look_chips_css( array( 'sgsChipSelectedShadow' => '', 'sgsChipSelectedOffsetX' => '' ), 'sgs-look-1a2b3c4d' ), 'unset prints nothing' );
		}

		public function test_all_count_markup_follows_the_pill_setting(): void {
			$this->assertSame( '<span class="wc-block-product-filter-chips__count">(5)</span>', \SGS\Blocks\sgs_filter_look_all_count_markup( 5, false ) );
			$this->assertSame( '<span class="wc-block-product-filter-chips__count">5</span>', \SGS\Blocks\sgs_filter_look_all_count_markup( 5, true ) );
			$block = array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => array( 'sgsChipAllLabel' => 'All' ) );
			$inst  = (object) array( 'context' => array( 'woocommerce/selectableItems' => array( 'items' => array( array( 'type' => 'taxonomy/product_cat', 'selected' => false ) ) ) ) );
			$off   = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, $block, $inst );
			$this->assertSame( 2, substr_count( $off, 'wc-block-product-filter-chips__count' ), 'no count on the All chip without sgsChipAllCount' );
			$on = \SGS\Blocks\sgs_filter_look_chips_markup( self::COUNTED, array( 'blockName' => $block['blockName'], 'attrs' => $block['attrs'] + array( 'sgsChipAllCount' => true ) ), $inst );
			$this->assertSame( 3, substr_count( $on, 'wc-block-product-filter-chips__count' ), 'the All chip gains its count span' );
		}

		public function test_group_parameters_follow_the_filter_kind(): void {
			$this->assertSame( array( 'tags' ), \SGS\Blocks\sgs_chip_group_param_keys( 'taxonomy/product_tag' ) );
			$this->assertSame( array( 'filter_pa_x' ), \SGS\Blocks\sgs_chip_group_param_keys( 'taxonomy/pa_x' ) );
			$this->assertSame( array( 'filter_colour', 'query_type_colour' ), \SGS\Blocks\sgs_chip_group_param_keys( 'attribute/colour' ) );
			$this->assertSame( array(), \SGS\Blocks\sgs_chip_group_param_keys( 'rating' ) );
		}

		public function test_start_terms_are_found_inside_their_filter_block_only(): void {
			$chips  = static fn( array $attrs ): array => array( 'blockName' => 'woocommerce/product-filter-chips', 'attrs' => $attrs, 'innerBlocks' => array() );
			$blocks = array(
				array( 'blockName' => 'woocommerce/product-filter-taxonomy', 'attrs' => array( 'taxonomy' => 'product_tag' ), 'innerBlocks' => array( $chips( array( 'sgsChipStartTerm' => 'just-had-a-baby' ) ) ) ),
				array( 'blockName' => 'woocommerce/product-filter-taxonomy', 'attrs' => array(), 'innerBlocks' => array( $chips( array() ) ) ),
				$chips( array( 'sgsChipStartTerm' => 'orphan' ) ),
			);
			$this->assertSame(
				array( array( 'type' => 'taxonomy/product_tag', 'term' => 'just-had-a-baby' ) ),
				\SGS\Blocks\sgs_chip_start_collect( $blocks )
			);
		}

		public function test_start_term_applies_only_to_a_page_with_no_filter_parameter(): void {
			$starts = array( array( 'type' => 'taxonomy/product_tag', 'term' => 'just-had-a-baby' ) );
			$keys   = array( 'tags', 'categories', 'filter_colour' );
			$this->assertSame( array( 'tags' => 'just-had-a-baby' ), \SGS\Blocks\sgs_chip_start_args( $starts, array( 'utm_source' => 'x' ), $keys ) );
			$this->assertSame( array(), \SGS\Blocks\sgs_chip_start_args( $starts, array( 'tags' => '' ), $keys ), 'an empty parameter (the All chip) is a choice' );
			$this->assertSame( array(), \SGS\Blocks\sgs_chip_start_args( $starts, array( 'categories' => 'gifts' ), $keys ) );
			$this->assertSame( array(), \SGS\Blocks\sgs_chip_start_args( array(), array(), $keys ) );
		}
	}
}
