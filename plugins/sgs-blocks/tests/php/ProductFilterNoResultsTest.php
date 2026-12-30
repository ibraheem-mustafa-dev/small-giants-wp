<?php
/**
 * Tests: the filters' choices and the sort menu while the chosen filters leave a shop listing empty.
 *
 * Run with: vendor/bin/phpunit --filter ProductFilterNoResultsTest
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
	if ( ! function_exists( __NAMESPACE__ . '\wc_get_container' ) ) {
		/**
		 * WooCommerce's container: the only service asked for is the filter counts.
		 *
		 * @return object
		 */
		function wc_get_container(): object {
			return new class() {
				/**
				 * The service.
				 *
				 * @param string $name Class name.
				 * @return object
				 */
				public function get( string $name ): object {
					return new $name();
				}
			};
		}
	}
}

namespace Automattic\WooCommerce\Internal\ProductFilters {
	if ( ! class_exists( __NAMESPACE__ . '\QueryClauses' ) ) {
		/** The clauses service, unused by the stand-in below. */
		final class QueryClauses {} // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound
	}
	if ( ! class_exists( __NAMESPACE__ . '\FilterDataProvider' ) ) {
		/** Hands back the query it was asked to count. */
		final class FilterDataProvider { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound
			/**
			 * Itself.
			 *
			 * @return self
			 */
			public function with(): self {
				return $this;
			}
			/**
			 * The query and the taxonomy.
			 *
			 * @param array<string,mixed> $vars     Query.
			 * @param string              $taxonomy Taxonomy.
			 * @return array<int,mixed>
			 */
			public function get_attribute_counts( array $vars, string $taxonomy ): array {
				return array( $vars, $taxonomy );
			}
		}
	}
}

namespace {
	if ( ! class_exists( 'WP_Query' ) ) {
		/** The two parts of a query the code reads. */
		class WP_Query { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound, Generic.Classes.OpeningBraceSameLine.ContentAfterBrace
			/**
			 * Query variables.
			 *
			 * @var array<string,mixed>
			 */
			public $query_vars = array();
			/**
			 * Number of matches.
			 *
			 * @var int
			 */
			public $found_posts = 0;
			/**
			 * One query variable.
			 *
			 * @param string $key Name.
			 * @return mixed
			 */
			public function get( $key ) {
				return $this->query_vars[ $key ] ?? '';
			}
		}
	}
}

namespace SGS\Blocks\Tests {

	use PHPUnit\Framework\TestCase;
	use function SGS\Blocks\sgs_filter_data_without_choices;
	use function SGS\Blocks\sgs_listing_is_filtered_empty;
	use function SGS\Blocks\sgs_query_without_filter_choices;

	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-look.php';
	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-clear-links.php';
	require_once dirname( __DIR__, 2 ) . '/includes/product-filter-no-results.php';

	/**
	 * When a filter's choices are counted without the chosen filters, and which query they are counted from.
	 */
	final class ProductFilterNoResultsTest extends TestCase { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound

		/**
		 * The page's query before the test.
		 *
		 * @var mixed
		 */
		private $page_query;

		/**
		 * Keeps the page's query.
		 */
		protected function setUp(): void {
			$this->page_query = $GLOBALS['wp_query'] ?? null;
		}

		/**
		 * Puts it back.
		 */
		protected function tearDown(): void {
			$GLOBALS['wp_query'] = $this->page_query; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		}

		/**
		 * Makes a listing the page's own.
		 *
		 * @param array<string,mixed> $vars  Its query.
		 * @param int                 $found Products it holds.
		 * @return array<string,mixed> The query.
		 */
		private function listing( array $vars, int $found ): array {
			$query              = ( new \ReflectionClass( 'WP_Query' ) )->newInstanceWithoutConstructor();
			$query->query_vars  = array( 'wc_query' => 'product_query' ) + $vars;
			$query->found_posts = $found;
			$GLOBALS['wp_query'] = $query; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
			return $query->query_vars;
		}

		/**
		 * Every chosen filter goes; the search, the category page and the catalogue's own clause stay.
		 */
		public function test_the_chosen_filters_go_and_the_listing_stays(): void {
			$visible = array( 'taxonomy' => 'product_visibility', 'terms' => array( 7 ) );
			$own     = array( 'taxonomy' => 'pa_size', 'terms' => array( 3 ) );
			$this->assertSame(
				array( 'product_cat' => 'gifts', 's' => 'tea', 'tax_query' => array( 0 => $visible, 3 => $own ) ),
				sgs_query_without_filter_choices(
					array(
						'product_cat'   => 'gifts',
						's'             => 'tea',
						'min_price'     => '9000',
						'filter_moment' => 'eid',
						'tax_query'     => array( $visible, array( 'taxonomy' => 'pa_moment' ), array( 'rating_filter' => true ), $own ),
					)
				)
			);
		}

		/**
		 * An unused filter variable left empty in the query is no choice.
		 */
		public function test_an_empty_filter_variable_is_no_choice(): void {
			$vars = array( 'min_price' => '', 'orderby' => 'price' );
			$this->assertSame( $vars, sgs_query_without_filter_choices( $vars ) );
		}

		/**
		 * Only a listing the chosen filters leave empty counts: not one with products, nor one empty by itself.
		 */
		public function test_only_a_listing_the_filters_empty_counts(): void {
			$this->listing( array( 'min_price' => '9000' ), 0 );
			$this->assertTrue( sgs_listing_is_filtered_empty() );
			$this->listing( array( 'min_price' => '10' ), 4 );
			$this->assertFalse( sgs_listing_is_filtered_empty() );
			$this->listing( array( 's' => 'zzz' ), 0 );
			$this->assertFalse( sgs_listing_is_filtered_empty() );
		}

		/**
		 * The choices are counted without the chosen filters; data another filter supplied, a listing with products
		 * and a product list of its own are left alone.
		 */
		public function test_choices_are_counted_without_the_chosen_filters(): void {
			$extra = array( 'taxonomy' => 'pa_moment' );
			$vars  = $this->listing( array( 'min_price' => '9000' ), 0 );
			$this->assertSame( array( array( 'wc_query' => 'product_query' ), 'pa_moment' ), sgs_filter_data_without_choices( null, 'attribute', $vars, $extra ) );
			$this->assertSame( array( 5 => 1 ), sgs_filter_data_without_choices( array( 5 => 1 ), 'attribute', $vars, $extra ) );
			$this->assertNull( sgs_filter_data_without_choices( null, 'attribute', array( 'min_price' => '9000' ), $extra ) );
			$vars = $this->listing( array( 'min_price' => '10' ), 4 );
			$this->assertNull( sgs_filter_data_without_choices( null, 'attribute', $vars, $extra ) );
		}
	}
}
