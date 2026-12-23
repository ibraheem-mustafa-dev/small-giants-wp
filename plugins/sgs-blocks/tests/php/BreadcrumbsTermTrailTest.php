<?php
/**
 * sgs/breadcrumbs lists every level above the page: the shop or posts page, then the categories above, on category pages
 * and on single products and posts.
 *
 * Run with: vendor/bin/phpunit --filter BreadcrumbsTermTrailTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class BreadcrumbsTermTrailTest extends TestCase {

	protected function tearDown(): void {
		putenv( 'SGS_QA_TERM_CASE' );
		putenv( 'SGS_QA_OPTIONS' );
	}

	/**
	 * The trail's visible labels in order, each with `>` and its address when it is a link.
	 */
	private function trail( array $shop, array $attrs = array() ): array {
		putenv( 'SGS_QA_TERM_CASE=' . json_encode( $shop ) );
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'page_for_posts' => 8 ) ) );
		$file = tempnam( sys_get_temp_dir(), 'sgsat' );
		file_put_contents( $file, json_encode( (object) $attrs ) );
		$output = array();
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/fixtures/breadcrumbs-term-child.php' ) . ' --slug sgs/breadcrumbs --attrs-file ' . escapeshellarg( $file ) . ' 2>&1', $output );
		unlink( $file );
		$result = json_decode( implode( "\n", $output ), true );
		$this->assertTrue( $result['ok'] ?? false, implode( "\n", $output ) );
		preg_match_all( '/<li class="sgs-breadcrumbs__item[^"]*"[^>]*>(.*?)<\/li>/s', $result['html'], $items );
		return array_map(
			static function ( string $item ): string {
				preg_match( '/href="https:\/\/shop\.test\/([^"]*)"/', $item, $href );
				$label = trim( strip_tags( (string) preg_replace( '/<span class="sgs-breadcrumbs__separator".*?<\/span>/s', '', $item ) ) );
				return $label . ( $href ? '>' . $href[1] : '' );
			},
			$items[1]
		);
	}

	public function test_a_product_category_page_has_the_shop_and_the_parent_category(): void {
		$trail = $this->trail( array( 'view' => 'term', 'term' => 11 ), array( 'showHome' => false ) );
		$this->assertSame( array( 'Shop>page/6/', 'Frames>term/10/', 'Round frames' ), $trail );
	}

	public function test_a_brand_page_has_the_shop(): void {
		$this->assertSame( array( 'Shop>page/6/', 'Acme' ), $this->trail( array( 'view' => 'term', 'term' => 30 ), array( 'showHome' => false ) ) );
	}

	public function test_a_blog_category_page_has_the_posts_page_and_the_parent(): void {
		$trail = $this->trail( array( 'view' => 'term', 'term' => 21 ), array( 'showHome' => false ) );
		$this->assertSame( array( 'Journal>page/8/', 'News>term/20/', 'Company news' ), $trail );
	}

	public function test_the_blocks_switches_still_leave_layers_out(): void {
		$case = array( 'view' => 'term', 'term' => 11 );
		$this->assertSame( array( 'Round frames' ), $this->trail( $case, array( 'showHome' => false, 'showArchiveCrumb' => false, 'showTermCrumb' => false ) ) );
		// The current page left out: the trail ends at the parent, as a link.
		$this->assertSame( array( 'Shop>page/6/', 'Frames>term/10/' ), $this->trail( $case, array( 'showHome' => false, 'hideListPageCrumb' => true ) ) );
		// A named middle crumb stands in for the shop.
		$this->assertSame( array( 'Store', 'Frames>term/10/', 'Round frames' ), $this->trail( $case, array( 'showHome' => false, 'middleCrumbLabel' => 'Store' ) ) );
	}

	public function test_a_product_has_its_whole_category_path_under_the_shop_pages_own_name(): void {
		$trail = $this->trail(
			array( 'view' => 'singular', 'post' => 'product', 'assigned' => array( 'product_cat' => array( 10, 11 ), 'product_brand' => array( 30 ) ) ),
			array( 'showHome' => false, 'productPageCrumbs' => 'both' )
		);
		$this->assertSame( array( 'Shop>page/6/', 'Frames>term/10/', 'Round frames>term/11/', 'Acme>term/30/', 'The thing' ), $trail );
	}

	public function test_a_post_has_its_categorys_parent(): void {
		$trail = $this->trail( array( 'view' => 'singular', 'post' => 'post', 'assigned' => array( 'category' => array( 21 ) ) ), array( 'showHome' => false ) );
		$this->assertSame( array( 'Journal>page/8/', 'News>term/20/', 'Company news>term/21/', 'The thing' ), $trail );
	}
}
