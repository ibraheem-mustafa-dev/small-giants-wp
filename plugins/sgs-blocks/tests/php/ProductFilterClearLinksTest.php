<?php
/**
 * Tests: the clear links in a product list's "nothing matches" message.
 *
 * Run with: vendor/bin/phpunit --filter ProductFilterClearLinksTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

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
	if ( ! function_exists( __NAMESPACE__ . '\taxonomy_exists' ) ) {
		/**
		 * The shop's taxonomies.
		 *
		 * @param string $name Taxonomy.
		 * @return bool
		 */
		function taxonomy_exists( $name ): bool {
			return in_array( $name, array( 'product_cat', 'pa_moment' ), true );
		}
	}
}

namespace SGS\Blocks\Tests {

	use PHPUnit\Framework\TestCase;
	use function SGS\Blocks\sgs_clear_filter_links;
	use function SGS\Blocks\sgs_clear_filter_params;

	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-look.php';
	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-clear-links.php';

	/**
	 * Which filters each address drops.
	 */
	final class ProductFilterClearLinksTest extends TestCase {

		/**
		 * One name drops its own parameters and no other filter's.
		 */
		public function test_a_named_filter_drops_its_own_parameters(): void {
			$this->assertSame( array( 'min_price', 'max_price' ), sgs_clear_filter_params( 'price', array( 'min_price', 'filter_moment' ) ) );
			$this->assertSame( array( 'filter_moment', 'query_type_moment' ), sgs_clear_filter_params( 'moment', array() ) );
			$this->assertSame( array( 'min_price', 'max_price', 'categories' ), sgs_clear_filter_params( 'price,product_cat', array() ) );
		}

		/**
		 * `filters` drops every filter on the address and keeps what is not one.
		 */
		public function test_filters_drops_every_filter_and_keeps_the_rest(): void {
			$this->assertSame(
				array( 'max_price', 'categories', 'filter_moment', 'query_type_moment' ),
				sgs_clear_filter_params( 'filters', array( 'max_price', 'categories', 'filter_moment', 'query_type_moment', 'orderby', 's' ) )
			);
		}

		/**
		 * A name that is no filter drops nothing, and a message with no clear link is left as it was.
		 */
		public function test_nothing_else_is_touched(): void {
			$this->assertSame( array(), sgs_clear_filter_params( 'nonsense', array( 'min_price' ) ) );
			$this->assertSame( '<a href="#clear">x</a>', sgs_clear_filter_links( '<a href="#clear">x</a>' ) );
		}
	}
}
