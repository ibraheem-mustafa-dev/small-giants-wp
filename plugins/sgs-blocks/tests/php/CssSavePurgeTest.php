<?php
/**
 * Saving content empties the page cache only when the public can see it now or could before the save.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class CssSavePurgeTest extends TestCase {

	protected function setUp(): void {
		require_once __DIR__ . '/support/post-save-hooks.php';
	}

	/**
	 * @return array<string,array{string,string,string,int}> Old status, new status, post type, purges.
	 */
	public static function saves(): array {
		return array(
			'a published page edited'    => array( 'publish', 'publish', 'page', 1 ),
			'a draft published'          => array( 'draft', 'publish', 'post', 1 ),
			'a scheduled post goes live' => array( 'future', 'publish', 'post', 1 ),
			'a live product binned'      => array( 'publish', 'trash', 'product', 1 ),
			'a live page unpublished'    => array( 'publish', 'draft', 'page', 1 ),
			'a template part saved'      => array( 'publish', 'publish', 'wp_template_part', 1 ),
			'a draft saved'              => array( 'draft', 'draft', 'page', 0 ),
			'a new auto-draft'           => array( 'new', 'auto-draft', 'post', 0 ),
			'a revision written'         => array( 'new', 'inherit', 'revision', 0 ),
			'a private note edited'      => array( 'private', 'private', 'page', 0 ),
			'an order moving on'         => array( 'wc-pending', 'wc-processing', 'shop_order', 0 ),
			'a draft binned'             => array( 'draft', 'trash', 'page', 0 ),
		);
	}

	#[DataProvider( 'saves' )]
	public function test_purge_on_save( string $old, string $new_status, string $type, int $purges ): void {
		sgs_test_save_post( $old, $new_status, $type );
		$this->assertSame( $purges, $GLOBALS['sgs_test_purges'] );
	}
}
