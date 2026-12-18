<?php
/**
 * WooCommerce's classic stylesheets trimmed on block-built shop and product pages
 * (`includes/wc-classic-styles-trim.php::sgs_trim_wc_classic_styles_on_block_shop`).
 *
 * @package SGS\Blocks\Tests
 */

namespace SGS\Blocks {
	if ( ! function_exists( __NAMESPACE__ . '\\sgs_wc_classic_markup_rendered' ) ) {
		/** Stand-in for the optimiser's classic-markup flag, driven by the test. */
		function sgs_wc_classic_markup_rendered(): bool {
			return ! empty( $GLOBALS['sgs_test_page']['classic'] );
		}
	}
}

namespace {
	if ( ! defined( 'SGS_BLOCKS_PATH' ) ) {
		define( 'SGS_BLOCKS_PATH', dirname( __DIR__, 2 ) . '/' );
	}
	if ( ! defined( 'SGS_BLOCKS_URL' ) ) {
		define( 'SGS_BLOCKS_URL', 'https://example.test/wp-content/plugins/sgs-blocks/' );
	}
	if ( ! function_exists( 'add_action' ) ) {
		function add_action(): void {} // phpcs:ignore
	}
	if ( ! function_exists( 'apply_filters' ) ) {
		function apply_filters( $hook, $value ) { // phpcs:ignore
			return $GLOBALS['sgs_test_filters'][ $hook ] ?? $value;
		}
	}
	if ( ! function_exists( 'wp_style_is' ) ) {
		function wp_style_is( $handle, $status = 'enqueued' ) { // phpcs:ignore
			return in_array( $handle, $GLOBALS['sgs_test_enqueued_styles'] ?? array(), true );
		}
	}
	if ( ! function_exists( 'wp_dequeue_style' ) ) {
		function wp_dequeue_style( $handle ): void { // phpcs:ignore
			$GLOBALS['sgs_test_dequeued_styles'][] = $handle;
			$GLOBALS['sgs_test_enqueued_styles']   = array_values( array_diff( $GLOBALS['sgs_test_enqueued_styles'] ?? array(), array( $handle ) ) );
		}
	}
	if ( ! function_exists( 'wp_styles' ) ) {
		function wp_styles() { // phpcs:ignore
			return $GLOBALS['sgs_test_wp_styles'];
		}
	}
	if ( ! function_exists( 'wp_is_block_theme' ) ) {
		function wp_is_block_theme() { // phpcs:ignore
			return true;
		}
	}
	if ( ! function_exists( 'is_woocommerce' ) ) {
		function is_woocommerce() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_woocommerce'] );
		}
	}
	if ( ! function_exists( 'is_cart' ) ) {
		function is_cart() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_cart'] );
		}
	}
	if ( ! function_exists( 'is_checkout' ) ) {
		function is_checkout() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_checkout'] );
		}
	}
	if ( ! function_exists( 'is_account_page' ) ) {
		function is_account_page() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_account_page'] );
		}
	}
	if ( ! function_exists( 'is_store_notice_showing' ) ) {
		function is_store_notice_showing() { // phpcs:ignore
			return ! empty( $GLOBALS['sgs_test_page']['is_store_notice_showing'] );
		}
	}

	require_once dirname( __DIR__, 2 ) . '/includes/wc-classic-styles-trim.php';

	/** A style registry stand-in: registered handles with src, ver and extra, and add_data(). */
	class Sgs_Test_Wc_Trim_Styles { // phpcs:ignore
		public $registered = array();
		public function add_data( $handle, $key, $value ) {
			$this->registered[ $handle ]->extra[ $key ] = $value;
			return true;
		}
	}

	class WcClassicStylesTrimTest extends \PHPUnit\Framework\TestCase {

		private const WC = array( 'woocommerce-general', 'woocommerce-layout', 'woocommerce-smallscreen', 'woocommerce-blocktheme' );

		protected function setUp(): void {
			$styles = new Sgs_Test_Wc_Trim_Styles();
			foreach ( self::WC as $handle ) {
				$styles->registered[ $handle ] = (object) array(
					'src'   => 'https://example.test/wp-content/plugins/woocommerce/assets/css/' . $handle . '.css',
					'ver'   => '11.3.2',
					'extra' => array(
						'rtl'  => 'replace',
						'path' => '/srv/wc/' . $handle . '.css',
					),
				);
			}
			$GLOBALS['sgs_test_wp_styles']       = $styles;
			$GLOBALS['sgs_test_enqueued_styles'] = array_merge( self::WC, array( 'sgs-woocommerce', 'wc-blocks-style' ) );
			$GLOBALS['sgs_test_dequeued_styles'] = array();
			$GLOBALS['sgs_test_filters']         = array();
			$GLOBALS['sgs_test_page']            = array( 'is_woocommerce' => true );
			// A product page whose block template holds only SGS blocks: no `woocommerce/*` block rendered.
			$GLOBALS['_wp_current_template_content'] = '<!-- wp:sgs/buybox /-->';
		}

		private function run_trim( array $page, string $template = '<!-- wp:sgs/buybox /-->' ): array {
			$GLOBALS['sgs_test_page']                = $page;
			$GLOBALS['_wp_current_template_content'] = $template;
			$GLOBALS['sgs_test_dequeued_styles']     = array();
			\SGS\Blocks\sgs_trim_wc_classic_styles_on_block_shop();
			return $GLOBALS['sgs_test_dequeued_styles'];
		}

		public function test_a_block_built_product_page_keeps_only_the_matched_rules_in_place(): void {
			\SGS\Blocks\sgs_trim_wc_classic_styles_on_block_shop();
			$reg = $GLOBALS['sgs_test_wp_styles']->registered;

			$this->assertSame( SGS_BLOCKS_URL . 'assets/css/wc-classic-kept.css', $reg['woocommerce-general']->src, 'the general handle prints the kept general and layout rules in its own place' );
			$this->assertSame( SGS_BLOCKS_PATH . 'assets/css/wc-classic-kept.css', $reg['woocommerce-general']->extra['path'], 'inline delivery reads the kept file, not WooCommerce\'s' );
			$this->assertArrayNotHasKey( 'rtl', $reg['woocommerce-general']->extra, 'no right-to-left twin is looked for beside the kept file' );
			$this->assertSame( SGS_BLOCKS_URL . 'assets/css/wc-blocktheme-kept.css', $reg['woocommerce-blocktheme']->src );
			$this->assertSame( array( 'woocommerce-layout', 'woocommerce-smallscreen' ), $GLOBALS['sgs_test_dequeued_styles'] );
			$this->assertContains( 'sgs-woocommerce', $GLOBALS['sgs_test_enqueued_styles'], 'the theme\'s shop stylesheet stays' );
			$this->assertContains( 'wc-blocks-style', $GLOBALS['sgs_test_enqueued_styles'], 'the WooCommerce blocks stylesheet stays' );
		}

		public function test_the_kept_files_hold_every_rule_coverage_matched(): void {
			$kept = (string) file_get_contents( SGS_BLOCKS_PATH . 'assets/css/wc-classic-kept.css' );
			foreach ( array( '.screen-reader-text', '.woocommerce-page .woocommerce-ordering', '.woocommerce .woocommerce-ordering select', '.woocommerce-page img' ) as $selector ) {
				$this->assertStringContainsString( $selector, $kept );
			}
			$theme = (string) file_get_contents( SGS_BLOCKS_PATH . 'assets/css/wc-blocktheme-kept.css' );
			$this->assertStringContainsString( '.woocommerce-page label', $theme );
			$this->assertStringContainsString( '.woocommerce-page select', $theme );
		}

		public function test_pages_that_need_the_classic_sheets_keep_all_four(): void {
			foreach ( array( 'is_cart', 'is_checkout', 'is_account_page', 'is_store_notice_showing', 'classic' ) as $case ) {
				$this->assertSame(
					array(),
					$this->run_trim(
						array(
							'is_woocommerce' => true,
							$case            => true,
						)
					),
					"{$case}: the page keeps all four"
				);
			}
			$this->assertSame( array(), $this->run_trim( array( 'is_woocommerce' => true ), '' ), 'a classic PHP template (no block template rendered) keeps all four' );
			$this->assertSame( array(), $this->run_trim( array() ), 'a page that is not a shop page is left to the off-shop path' );
			$this->assertStringContainsString( '/woocommerce/', $GLOBALS['sgs_test_wp_styles']->registered['woocommerce-general']->src );
			$this->assertSame( array( 'woocommerce-layout', 'woocommerce-smallscreen' ), $this->run_trim( array( 'is_woocommerce' => true ) ), 'control: the same page as a block-built shop page is trimmed' );
		}

		public function test_the_off_switch_and_an_unqueued_handle(): void {
			$GLOBALS['sgs_test_filters']['sgs_trim_wc_classic_styles_on_block_shop'] = false;
			$this->assertSame( array(), $this->run_trim( array( 'is_woocommerce' => true ) ), 'the filter turns the trim off' );

			$GLOBALS['sgs_test_filters']         = array();
			$GLOBALS['sgs_test_enqueued_styles'] = array( 'woocommerce-general' );
			$this->run_trim( array( 'is_woocommerce' => true ) );
			$this->assertStringContainsString( '/woocommerce/', $GLOBALS['sgs_test_wp_styles']->registered['woocommerce-blocktheme']->src, 'an unqueued blocktheme handle stays WooCommerce\'s' );
		}
	}
}
