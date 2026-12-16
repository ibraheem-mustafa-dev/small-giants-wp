<?php
/**
 * The term a block sits in (core's Terms Query gives each copy `termId` and `taxonomy` context): the `sgs/term`
 * binding reads its name, count or description, and sgs/button's `current-term` link source links to its archive,
 * marked aria-current="page" on that archive only. Outside a term list both keep what the author typed.
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
class TermBindingLinkSourceTest extends TestCase {

	protected function setUp(): void {
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', __DIR__ . '/' );
		}
		// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound -- WP stubs.
		if ( ! class_exists( 'WP_Term' ) ) {
			eval( 'class WP_Term { public $term_id = 0; public $name = ""; public $slug = ""; public $count = 0; public $description = ""; public $taxonomy = "category"; }' ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- a test double for core's final class.
		}
		$GLOBALS['sgs_test_shown'] = null;
		if ( ! function_exists( 'add_action' ) ) {
			function add_action() {}
		}
		if ( ! function_exists( 'sanitize_key' ) ) {
			function sanitize_key( $k ) {
				return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) );
			}
		}
		if ( ! function_exists( 'sanitize_text_field' ) ) {
			function sanitize_text_field( $t ) {
				return trim( (string) $t );
			}
		}
		if ( ! function_exists( 'wp_strip_all_tags' ) ) {
			function wp_strip_all_tags( $t ) {
				return strip_tags( (string) $t );
			}
		}
		if ( ! function_exists( 'esc_html' ) ) {
			function esc_html( $t ) {
				return htmlspecialchars( (string) $t, ENT_QUOTES );
			}
		}
		if ( ! function_exists( 'get_term' ) ) {
			function get_term( $id, $taxonomy = '' ) {
				$terms = array(
					87 => array( 'Ingredients', 'ingredients', 1, '<p>What goes in</p>' ),
					84 => array( 'Breastfeeding', 'breastfeeding', 2, '' ),
				);
				if ( ! isset( $terms[ $id ] ) || ( '' !== $taxonomy && 'category' !== $taxonomy ) ) {
					return null;
				}
				$t              = new WP_Term();
				$t->term_id     = $id;
				$t->name        = $terms[ $id ][0];
				$t->slug        = $terms[ $id ][1];
				$t->count       = $terms[ $id ][2];
				$t->description = $terms[ $id ][3];
				return $t;
			}
		}
		if ( ! function_exists( 'get_term_link' ) ) {
			function get_term_link( $term ) {
				return 'https://example.test/blog/category/' . $term->slug . '/';
			}
		}
		if ( ! function_exists( 'is_category' ) ) {
			function is_category() {
				return null !== $GLOBALS['sgs_test_shown'];
			}
		}
		if ( ! function_exists( 'is_tag' ) ) {
			function is_tag() {
				return false;
			}
		}
		if ( ! function_exists( 'is_tax' ) ) {
			function is_tax() {
				return false;
			}
		}
		if ( ! function_exists( 'get_queried_object' ) ) {
			function get_queried_object() {
				return null === $GLOBALS['sgs_test_shown'] ? null : get_term( $GLOBALS['sgs_test_shown'] );
			}
		}
		// phpcs:enable
		$dir = dirname( __DIR__, 2 ) . '/includes/';
		require_once $dir . 'class-term-binding.php';
		require_once $dir . 'helpers-link-source.php';
	}

	/**
	 * A block instance carrying a term's context.
	 *
	 * @param int $term_id Term ID, 0 for none.
	 * @return object
	 */
	private function block( int $term_id ): object {
		return (object) array( 'context' => $term_id ? array( 'termId' => $term_id, 'taxonomy' => 'category' ) : array() );
	}

	public function test_the_binding_reads_the_term_the_block_sits_in(): void {
		$this->assertSame( 'Ingredients', \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'name' ), $this->block( 87 ) ) );
		$this->assertSame( '2', \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'count' ), $this->block( 84 ) ) );
		$this->assertSame( 'What goes in', \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'description' ), $this->block( 87 ) ) );
		$this->assertSame( '1 post in Ingredients', \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'count', 'format' => '%s post in Ingredients' ), $this->block( 87 ) ) );
	}

	public function test_the_binding_keeps_the_typed_text_outside_a_term_list(): void {
		$this->assertNull( \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'name' ), $this->block( 0 ) ) );
		$this->assertNull( \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'description' ), $this->block( 84 ) ), 'an empty description keeps the typed text' );
		$this->assertNull( \SGS\Blocks\Term_Binding::get_value( array( 'key' => 'slug' ), $this->block( 87 ) ), 'an unknown key resolves nothing' );
	}

	public function test_the_link_goes_to_the_term_archive(): void {
		$link = sgs_resolve_link_source( 'current-term', '/blog/', array( 'termId' => 84, 'taxonomy' => 'category' ) );
		$this->assertSame( 'https://example.test/blog/category/breastfeeding/', $link['url'] );
		$this->assertSame( array(), $link['attrs'], 'not the page being shown, so not marked current' );
	}

	public function test_the_link_to_the_archive_being_shown_is_marked_current(): void {
		$GLOBALS['sgs_test_shown'] = 87;
		$here  = sgs_resolve_link_source( 'current-term', '/blog/', array( 'termId' => 87, 'taxonomy' => 'category' ) );
		$other = sgs_resolve_link_source( 'current-term', '/blog/', array( 'termId' => 84, 'taxonomy' => 'category' ) );
		$this->assertSame( array( 'aria-current' => 'page' ), $here['attrs'] );
		$this->assertSame( array(), $other['attrs'] );
	}

	public function test_outside_a_term_list_the_typed_url_stays(): void {
		$this->assertSame( '/blog/', sgs_resolve_link_source( 'current-term', '/blog/' )['url'] );
		$this->assertSame( '/blog/', sgs_resolve_link_source( 'current-term', '/blog/', array( 'termId' => 999 ) )['url'] );
	}
}
