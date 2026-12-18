<?php
/**
 * WooCommerce's classic stylesheets trimmed on block-built shop and product pages
 * (`includes/wc-classic-styles-trim.php::sgs_trim_wc_classic_styles_on_block_shop`).
 *
 * Each test runs in its own process, so the stand-ins it loads (`fixtures/wc-classic-trim-stubs.php`) never reach
 * another test file.
 *
 * @package SGS\Blocks\Tests
 */

/**
 * Class WcClassicStylesTrimTest
 *
 * @runTestsInSeparateProcesses
 * @preserveGlobalState disabled
 */
class WcClassicStylesTrimTest extends \PHPUnit\Framework\TestCase {

	private const WC = array( 'woocommerce-general', 'woocommerce-layout', 'woocommerce-smallscreen', 'woocommerce-blocktheme' );

	protected function setUp(): void {
		require_once __DIR__ . '/fixtures/wc-classic-trim-stubs.php';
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
		$GLOBALS['sgs_test_filters']['sgs_trim_wc_classic_styles_on_block_shop'] = static function () {
			return false;
		};
		$this->assertSame( array(), $this->run_trim( array( 'is_woocommerce' => true ) ), 'the filter turns the trim off' );

		$GLOBALS['sgs_test_filters']         = array();
		$GLOBALS['sgs_test_enqueued_styles'] = array( 'woocommerce-general' );
		$this->run_trim( array( 'is_woocommerce' => true ) );
		$this->assertStringContainsString( '/woocommerce/', $GLOBALS['sgs_test_wp_styles']->registered['woocommerce-blocktheme']->src, 'an unqueued blocktheme handle stays WooCommerce\'s' );
	}
}
