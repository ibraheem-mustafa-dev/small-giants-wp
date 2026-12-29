<?php
/**
 * Tests: the named price choices on the price filter's chips.
 *
 * Run with: vendor/bin/phpunit --filter ProductFilterPriceChoicesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

namespace {
	if ( ! class_exists( 'WP_Block_Supports' ) ) {
		/** Stand-in for core's record of the block being rendered. */
		class WP_Block_Supports { // phpcs:ignore
			/**
			 * The parsed block.
			 *
			 * @var array<string, mixed>|null
			 */
			public static $block_to_render = null;
		}
	}
}

namespace SGS\Blocks {
	if ( ! function_exists( __NAMESPACE__ . '\add_filter' ) ) {
		/**
		 * No-op add_filter(): the files register their filters at load.
		 *
		 * @return bool
		 */
		function add_filter(): bool {
			return true;
		}
	}
	if ( ! function_exists( __NAMESPACE__ . '\wp_enqueue_script_module' ) ) {
		/**
		 * No-op wp_enqueue_script_module().
		 *
		 * @return void
		 */
		function wp_enqueue_script_module(): void {}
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

namespace SGS\Blocks\Tests {

	use PHPUnit\Framework\TestCase;

	require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/product-filter-look.php';
	require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/product-filter-price-choices.php';

	/**
	 * The chips filter on a chips block that saved these choices.
	 *
	 * @param object            $instance Block instance.
	 * @param array<int, mixed> $rows     Saved choices.
	 * @return string
	 */
	function chips( object $instance, array $rows ): string {
		return \SGS\Blocks\sgs_price_choices_chips(
			'',
			array(
				'blockName' => 'woocommerce/product-filter-chips',
				'attrs'     => array( 'sgsChipPriceChoices' => $rows ),
			),
			$instance
		);
	}

	final class ProductFilterPriceChoicesTest extends TestCase {

		private const ROWS = array(
			array(
				'label' => 'Under 20',
				'from'  => '',
				'to'    => '19.99',
			),
			array(
				'label' => '20 and up',
				'from'  => '20.00',
				'to'    => '',
			),
		);

		public function test_each_row_is_a_price_item_and_the_requested_range_is_chosen(): void {
			$items = \SGS\Blocks\sgs_price_choice_items( self::ROWS, array( 'max_price' => '19.99' ) );
			$this->assertSame( array( '|19.99', '20|' ), array_column( $items, 'value' ) );
			$this->assertSame( array( 'price', 'price' ), array_column( $items, 'type' ) );
			$this->assertSame( array( true, false ), array_column( $items, 'selected' ) );
			$this->assertSame( array( 'price--19_99', 'price-20-' ), array_column( $items, 'id' ) );
			$this->assertArrayNotHasKey( 'count', $items[0] );
		}

		public function test_nothing_saved_or_an_empty_row_draws_nothing(): void {
			$this->assertSame( array(), \SGS\Blocks\sgs_price_choice_items( null, array() ) );
			$this->assertSame( array(), \SGS\Blocks\sgs_price_choice_items( array( array( 'label' => 'Any' ), array( 'from' => '5' ), 'junk' ), array() ) );
		}

		public function test_the_chips_are_drawn_from_the_saved_choices_one_at_a_time(): void {
			$seen                                = array();
			$rendering                           = '';
			$around                              = array( 'blockName' => 'woocommerce/product-filter-price' );
			\WP_Block_Supports::$block_to_render = $around;
			$instance                            = (object) array(
				'context'    => array(),
				'attributes' => array(),
				'block_type' => (object) array(
					'render_callback' => static function ( $attributes, $content, $block ) use ( &$seen, &$rendering ) {
						$seen      = $block->context['woocommerce/selectableItems'];
						$rendering = \WP_Block_Supports::$block_to_render['blockName'] ?? '';
						return '<div role="group"><button role="radio" data-wp-on--click="actions.toggle"></button></div>';
					},
				),
			);
			$html                                = chips( $instance, self::ROWS );
			$this->assertStringContainsString( 'sgs/product-filter-chips::actions.toggleSingle', $html );
			$this->assertStringContainsString( 'role="radiogroup"', $html );
			$this->assertSame( 'single', $seen['selectionMode'] );
			$this->assertSame( 'woocommerce/product-filters', $seen['storeNamespace'] );
			$this->assertCount( 2, $seen['items'] );
			$this->assertSame( 'woocommerce/product-filter-chips', $rendering );
			$this->assertSame( $around, \WP_Block_Supports::$block_to_render );
		}

		public function test_chips_with_their_own_items_or_no_choices_are_left_alone(): void {
			$own = (object) array(
				'context'    => array( 'woocommerce/selectableItems' => array( 'items' => array( 1 ) ) ),
				'attributes' => array(),
				'block_type' => (object) array( 'render_callback' => 'strrev' ),
			);
			$this->assertSame( '', chips( $own, self::ROWS ) );
			$bare = (object) array(
				'context'    => array(),
				'attributes' => array(),
				'block_type' => (object) array( 'render_callback' => 'strrev' ),
			);
			$this->assertSame( '', chips( $bare, array() ) );
			$this->assertSame( array(), $bare->context );
		}

		public function test_the_chosen_filter_keeps_its_pence(): void {
			$items = array(
				array(
					'type'  => 'price',
					'value' => '|19',
				),
				array(
					'type'  => 'taxonomy/pa_occ',
					'value' => 'x',
				),
			);
			$this->assertSame( array( '|19.99', 'x' ), array_column( \SGS\Blocks\sgs_price_choices_selected( $items, array( 'max_price' => '19.99' ) ), 'value' ) );
			$this->assertSame( $items, \SGS\Blocks\sgs_price_choices_selected( $items, array( 'max_price' => '19' ) ) );
		}

		public function test_a_price_group_clears_both_price_parameters(): void {
			$this->assertSame( array( 'min_price', 'max_price' ), \SGS\Blocks\sgs_chip_group_param_keys( 'price' ) );
		}

		public function test_the_price_filter_hands_the_store_the_choices_and_stays_on_screen(): void {
			if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
				$this->markTestSkipped( 'Needs WP_HTML_Tag_Processor.' );
			}
			$html = \SGS\Blocks\sgs_price_choices_wrapper(
				'<div class="wc-block-product-filter--hidden" hidden data-wp-context="{&quot;filterType&quot;:&quot;price&quot;}"></div>',
				array(
					'blockName'   => 'woocommerce/product-filter-price',
					'innerBlocks' => array(
						array(
							'blockName' => 'woocommerce/product-filter-chips',
							'attrs'     => array( 'sgsChipPriceChoices' => self::ROWS ),
						),
					),
				)
			);
			$this->assertStringNotContainsString( 'hidden', $html );
			$this->assertStringContainsString( 'activeLabelTemplate', $html );
		}
	}
}
