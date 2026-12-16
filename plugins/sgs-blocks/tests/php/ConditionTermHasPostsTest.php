<?php
/**
 * Visibility condition 11 (`sgsConditionTermHasPosts`): a block shows only while the term it names holds published
 * content. A category slug, or `taxonomy:slug`; a missing term or taxonomy hides the block, an empty value is off.
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
class ConditionTermHasPostsTest extends TestCase {

	protected function setUp(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound -- WP stubs.
		if ( ! class_exists( 'WP_Term' ) ) {
			eval( 'class WP_Term { public $count = 0; public $slug = ""; }' ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- a test double for core's final class.
		}
		if ( ! function_exists( 'add_filter' ) ) {
			function add_filter() {}
		}
		if ( ! function_exists( 'add_action' ) ) {
			function add_action() {}
		}
		if ( ! function_exists( 'is_admin' ) ) {
			function is_admin() {
				return false;
			}
		}
		if ( ! function_exists( 'sanitize_key' ) ) {
			function sanitize_key( $k ) {
				return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) );
			}
		}
		if ( ! function_exists( 'sanitize_title' ) ) {
			function sanitize_title( $t ) {
				return trim( preg_replace( '/[^a-z0-9\-]+/', '-', strtolower( (string) $t ) ), '-' );
			}
		}
		if ( ! function_exists( 'taxonomy_exists' ) ) {
			function taxonomy_exists( $t ) {
				return in_array( $t, array( 'category', 'post_tag' ), true );
			}
		}
		if ( ! function_exists( 'get_term_by' ) ) {
			function get_term_by( $field, $value, $taxonomy ) {
				$counts = array(
					'category' => array( 'ingredients' => 1, 'gifting' => 0 ),
					'post_tag' => array( 'recipes' => 3 ),
				);
				if ( 'slug' !== $field || ! isset( $counts[ $taxonomy ][ $value ] ) ) {
					return false;
				}
				$term        = new WP_Term();
				$term->slug  = $value;
				$term->count = $counts[ $taxonomy ][ $value ];
				return $term;
			}
		}
		// phpcs:enable
		require_once dirname( __DIR__, 2 ) . '/includes/conditional-visibility.php';
	}

	/**
	 * Render a block's content through the visibility filter with one condition value.
	 *
	 * @param string $rule The sgsConditionTermHasPosts value.
	 * @return string What the filter lets through.
	 */
	private function render_with( string $rule ): string {
		return \SGS\Blocks\check_conditional_visibility( '<a class="chip">Topic</a>', array( 'blockName' => 'sgs/button', 'attrs' => array( 'sgsConditionTermHasPosts' => $rule ) ) );
	}

	public function test_a_category_with_posts_shows_the_block(): void {
		$this->assertSame( '<a class="chip">Topic</a>', $this->render_with( 'ingredients' ) );
	}

	public function test_an_empty_category_hides_the_block(): void {
		$this->assertSame( '', $this->render_with( 'gifting' ) );
	}

	public function test_a_missing_term_hides_the_block(): void {
		$this->assertSame( '', $this->render_with( 'no-such-topic' ) );
	}

	public function test_another_taxonomy_is_named_before_a_colon(): void {
		$this->assertSame( '<a class="chip">Topic</a>', $this->render_with( 'post_tag:recipes' ) );
		$this->assertSame( '', $this->render_with( 'no_such_tax:recipes' ) );
	}

	public function test_an_empty_value_is_off(): void {
		$this->assertSame( '<a class="chip">Topic</a>', $this->render_with( '' ) );
	}
}
