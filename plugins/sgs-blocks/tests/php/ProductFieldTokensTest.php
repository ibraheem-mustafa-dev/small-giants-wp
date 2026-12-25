<?php
/**
 * Tests: words that name product fields (`{product:<field>}`) show each product's own values: an sgs/icon-list item and
 * a sentence in a text block. Two products that differ, one that has none, and a page that is no product.
 * The list renders through the QA harness; the block filter runs in a child PHP process on the same stubs.
 *
 * Run with: vendor/bin/phpunit --filter ProductFieldTokensTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ProductFieldTokensTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const AVIATOR = array( 'id' => 11, 'name' => 'Aviator', 'meta' => array( '_sgs_pt_1' => 'Pilot shape in Gold', '_sgs_pt_2' => '58 14 135', '_sgs_pt_3' => '43' ) );
	private const ROUND   = array( 'id' => 12, 'name' => 'Round', 'meta' => array( '_sgs_pt_1' => 'Round shape in Black', '_sgs_pt_2' => '49 21 140', '_sgs_pt_3' => '39' ) );
	private const BARE    = array( 'id' => 13, 'name' => 'Bare' );

	private const ITEMS = array( array( 'text' => '{product:meta._sgs_pt_1}' ), array( 'text' => 'Free delivery' ) );

	private function list_for( array $product, string $post_type = 'product' ): string {
		return $this->render_block(
			'sgs/icon-list',
			array( 'items' => self::ITEMS ),
			array(),
			array(),
			'',
			false,
			array(
				'product-file' => $product,
				'queried-file' => array( 'id' => $product['id'], 'post_type' => $post_type ),
			)
		)['html'];
	}

	private function sentence_for( array $product, string $block = 'sgs/text' ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgstk' );
		$html   = '<p class="sgs-text">Written as <strong>{product:meta._sgs_pt_2}</strong>, lens height ({product:meta._sgs_pt_3} mm).</p>';
		file_put_contents(
			$script,
			'<?php define( "ABSPATH", __DIR__ . "/" );'
			. 'require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. 'require ' . var_export( $root . '/scripts/qa/lib/wc-product-stub.php', true ) . ';'
			. 'require ' . var_export( $root . '/includes/class-product-bindings.php', true ) . ';'
			. '$GLOBALS["sgs_qa_product"] = ' . var_export( $product, true ) . ';'
			. '$GLOBALS["sgs_qa_queried"] = array( "id" => ' . (int) $product['id'] . ', "post_type" => "product" );'
			. 'echo \SGS\Blocks\Product_Bindings::fill_block_tokens( ' . var_export( $html, true ) . ', array( "blockName" => ' . var_export( $block, true ) . ' ), null );'
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	public function test_each_product_lists_its_own_bullet(): void {
		$aviator = $this->list_for( self::AVIATOR );
		$this->assertStringContainsString( 'Pilot shape in Gold', $aviator );
		$this->assertStringContainsString( 'Free delivery', $aviator );
		$round = $this->list_for( self::ROUND );
		$this->assertStringContainsString( 'Round shape in Black', $round );
		$this->assertStringNotContainsString( 'Pilot', $round );
	}

	public function test_a_product_with_no_value_leaves_the_item_out(): void {
		$html = $this->list_for( self::BARE );
		$this->assertSame( 1, substr_count( $html, '<li' ) );
		$this->assertStringContainsString( 'Free delivery', $html );
		$this->assertStringNotContainsString( '{product:', $html );
	}

	public function test_a_page_that_is_no_product_keeps_the_words_as_typed(): void {
		$html = $this->list_for( self::AVIATOR, 'page' );
		$this->assertStringContainsString( '{product:meta._sgs_pt_1}', $html );
	}

	public function test_a_sentence_takes_each_products_numbers_and_keeps_its_markup(): void {
		$this->assertSame( '<p class="sgs-text">Written as <strong>58 14 135</strong>, lens height (43 mm).</p>', $this->sentence_for( self::AVIATOR ) );
		$this->assertSame( '<p class="sgs-text">Written as <strong>49 21 140</strong>, lens height (39 mm).</p>', $this->sentence_for( self::ROUND ) );
		$this->assertSame( '', $this->sentence_for( self::BARE ) );
	}

	public function test_a_block_that_is_not_a_text_block_is_left_alone(): void {
		$this->assertStringContainsString( '{product:meta._sgs_pt_2}', $this->sentence_for( self::AVIATOR, 'core/comment-content' ) );
	}
}
