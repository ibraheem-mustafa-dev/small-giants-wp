<?php
/**
 * The saved shop template is fetched from the database once a request, and again after a template changes.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;
use function SGS\Blocks\sgs_shop_template_content;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class ShopTemplateFetchTest extends TestCase {

	protected function setUp(): void {
		require_once __DIR__ . '/support/shop-template-fetch.php';
		require_once dirname( __DIR__, 2 ) . '/includes/woocommerce/shop-settings/read.php';
	}

	public function test_repeated_reads_fetch_the_template_once(): void {
		$GLOBALS['sgs_test_template'] = 'saved';

		$this->assertSame( 'saved', sgs_shop_template_content() );
		$this->assertSame( 'saved', sgs_shop_template_content() );
		$this->assertSame( 'saved', sgs_shop_template_content() );
		$this->assertSame( 1, $GLOBALS['sgs_test_fetches'] );
	}

	public function test_a_changed_template_is_fetched_again(): void {
		$GLOBALS['sgs_test_template'] = 'before';
		sgs_shop_template_content();
		$GLOBALS['sgs_test_template'] = 'after';
		sgs_test_clean_post_cache( 'wp_template' );

		$this->assertSame( 'after', sgs_shop_template_content() );
		$this->assertSame( 2, $GLOBALS['sgs_test_fetches'] );
	}

	public function test_saving_a_page_keeps_the_fetched_template(): void {
		$GLOBALS['sgs_test_template'] = 'saved';
		sgs_shop_template_content();
		sgs_test_clean_post_cache( 'page' );
		sgs_shop_template_content();

		$this->assertSame( 1, $GLOBALS['sgs_test_fetches'] );
	}

	public function test_the_rendering_shop_template_wins_over_the_kept_one(): void {
		$GLOBALS['sgs_test_template'] = 'saved';
		sgs_shop_template_content();
		$GLOBALS['_wp_current_template_content'] = '<!-- wp:woocommerce/product-collection /-->';

		$this->assertSame( '<!-- wp:woocommerce/product-collection /-->', sgs_shop_template_content() );
	}

	public function test_a_template_not_found_yet_is_looked_for_again(): void {
		$GLOBALS['sgs_test_template'] = null;
		$this->assertSame( '', sgs_shop_template_content() );
		$GLOBALS['sgs_test_template'] = 'registered later';

		$this->assertSame( 'registered later', sgs_shop_template_content() );
	}

	public function test_another_theme_gets_its_own_template(): void {
		$GLOBALS['sgs_test_template'] = 'first theme';
		sgs_shop_template_content();
		$GLOBALS['sgs_test_stylesheet'] = 'child';
		$GLOBALS['sgs_test_template']   = 'child theme';

		$this->assertSame( 'child theme', sgs_shop_template_content() );
	}
}
