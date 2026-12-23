<?php
/**
 * sgs-blocks/v1/posts: a visitor lists only post types that have public pages.
 *
 * Run with: vendor/bin/phpunit --filter PostGridRestPostTypeTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use SGS\Blocks\Post_Grid_REST;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
final class PostGridRestPostTypeTest extends TestCase {

	protected function setUp(): void {
		$dir = dirname( __DIR__, 2 );
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', $dir . '/' );
		}
		if ( ! function_exists( 'is_post_type_viewable' ) ) {
			// WordPress's own answer for these types: only a type with public pages is viewable; an unknown one is not.
			eval( 'function is_post_type_viewable( $type ) { return in_array( $type, array( "post", "page", "product" ), true ); }' );
		}
		require_once $dir . '/scripts/qa/lib/wp-stubs.php';
		require_once $dir . '/includes/class-post-grid-rest.php';
	}

	private static function accepts( $type ): bool {
		$args = ( new ReflectionMethod( Post_Grid_REST::class, 'get_args' ) )->invoke( null );
		return true === call_user_func( $args['postType']['validate_callback'], $type, null, 'postType' );
	}

	#[DataProvider( 'types' )]
	public function test_the_route_accepts_only_types_with_public_pages( $type, bool $accepted ): void {
		$this->assertSame( $accepted, self::accepts( $type ) );
	}

	public static function types(): array {
		return array(
			'post'             => array( 'post', true ),
			'product'          => array( 'product', true ),
			'coupon'           => array( 'shop_coupon', false ),
			'navigation menu'  => array( 'wp_navigation', false ),
			'saved block'      => array( 'wp_block', false ),
			'unknown type'     => array( 'no_such_type', false ),
			'several at once'  => array( array( 'post', 'shop_coupon' ), false ),
			'"any"'            => array( 'any', false ),
		);
	}
}
