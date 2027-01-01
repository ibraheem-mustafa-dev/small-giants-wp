<?php
/**
 * The Related Products collection with neither "Categories" nor "Tags" ticked lists every other product.
 * Inputs: the block's collection name and `relatedBy`, on the page and in the editor preview request.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ProductCollectionRelatedAllTest extends TestCase {

	private const RELATED = 'woocommerce/product-collection/related';

	/**
	 * What `force_display` answers while the include's own hooks run around it, in a child process (it registers on load).
	 * `$surface` is 'front' (the block's context) or 'preview' (the REST request's parameters).
	 * The answer is "during|after": inside WooCommerce's query build, and once it is over.
	 *
	 * @param string     $surface    'front' or 'preview'.
	 * @param string     $collection The collection's name.
	 * @param array|null $related_by The query's `relatedBy`, or null when it has none.
	 * @param bool       $already    Whether another filter has already said yes.
	 */
	private function answers( string $surface, string $collection, $related_by, bool $already = false ): string {
		$script = tempnam( sys_get_temp_dir(), 'sgsrel' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( dirname( __DIR__, 2 ) . '/', true ) . " );\n"
			. "\$GLOBALS['hooks'] = array();\n"
			. "function add_filter( \$name, \$fn, \$priority = 10 ) { \$GLOBALS['hooks'][ \$name ][ \$priority ] = \$fn; }\n"
			. "function rest_sanitize_boolean( \$v ) { return is_string( \$v ) ? ! in_array( strtolower( \$v ), array( 'false', '0', '' ), true ) : (bool) \$v; }\n"
			. "require ABSPATH . 'includes/product-collection-related-all.php';\n"
			. '$collection = ' . var_export( $collection, true ) . ";\n"
			. '$related = ' . var_export( $related_by, true ) . ";\n"
			. "class Request { public function __construct( private array \$params ) {} public function get_param( \$name ) { return \$this->params[ \$name ] ?? null; } }\n"
			. ( 'front' === $surface
				? "\$hook = 'query_loop_block_query_vars'; \$second = (object) array( 'context' => array( 'collection' => \$collection, 'query' => null === \$related ? array() : array( 'relatedBy' => \$related ) ) );\n"
				: "\$hook = 'rest_product_query'; \$second = new Request( array( 'productCollectionQueryContext' => array( 'collection' => \$collection ), 'relatedBy' => \$related ) );\n" )
			. "\$ask = \$GLOBALS['hooks']['woocommerce_product_related_posts_force_display'][10];\n"
			. "\$GLOBALS['hooks'][ \$hook ][9]( array(), \$second );\n"
			. 'echo $ask( ' . var_export( $already, true ) . " ) ? 'all' : 'shared';\n"
			. "\$GLOBALS['hooks'][ \$hook ][11]( array() );\n"
			. "echo '|', \$ask( false ) ? 'all' : 'shared';\n"
		);
		try {
			return trim( (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' ) );
		} finally {
			unlink( $script );
		}
	}

	private const BOTH_OFF = array(
		'categories' => false,
		'tags'       => false,
	);

	public function test_both_toggles_off_lists_every_other_product_on_the_page_and_in_the_preview(): void {
		$this->assertSame( 'all|shared', $this->answers( 'front', self::RELATED, self::BOTH_OFF ) );
		$this->assertSame( 'all|shared', $this->answers( 'preview', self::RELATED, self::BOTH_OFF ) );
		$this->assertSame(
			'all|shared',
			$this->answers(
				'preview',
				self::RELATED,
				array(
					'categories' => 'false',
					'tags'       => 'false',
				)
			),
			'a preview request sends strings'
		);
	}

	public function test_a_ticked_toggle_or_no_setting_keeps_the_shared_term_rule(): void {
		foreach ( array( 'front', 'preview' ) as $surface ) {
			$this->assertSame( 'shared|shared', $this->answers( $surface, self::RELATED, null ), 'WooCommerce\'s defaults' );
			$this->assertSame( 'shared|shared', $this->answers( $surface, self::RELATED, array( 'tags' => true ) ), 'tags only' );
			$this->assertSame( 'shared|shared', $this->answers( $surface, self::RELATED, array( 'categories' => true ) ), 'categories only' );
		}
	}

	public function test_another_collection_is_not_touched(): void {
		$this->assertSame( 'shared|shared', $this->answers( 'front', 'woocommerce/product-collection/by-category', self::BOTH_OFF ) );
		$this->assertSame( 'shared|shared', $this->answers( 'preview', '', self::BOTH_OFF ) );
	}

	public function test_another_filters_yes_is_kept(): void {
		$this->assertSame( 'all|shared', $this->answers( 'front', self::RELATED, null, true ) );
	}
}
