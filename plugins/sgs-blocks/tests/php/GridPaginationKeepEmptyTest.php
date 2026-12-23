<?php
/**
 * A filtered grid keeps its pagination controls, hidden, when the first page is the only one: a filter can have more.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;
use SGS\Blocks\Grid_Pagination;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class GridPaginationKeepEmptyTest extends TestCase {

	protected function setUp(): void {
		require_once __DIR__ . '/support/grid-pagination-stubs.php';
	}

	/**
	 * @return array<string,array{string,string}>
	 */
	public static function types(): array {
		return array(
			'load more' => array( 'load-more', 'class="g__load-more-wrap" hidden>' ),
			'numbered'  => array( 'standard', 'class="g__pagination" aria-label="Pagination" hidden><button type="button" class="g__page-btn g__page-btn--current" data-page="1"' ),
			'infinite'  => array( 'infinite', ' hidden></div>' ),
		);
	}

	#[DataProvider( 'types' )]
	public function test_one_page_is_printed_hidden_when_asked( string $type, string $expected ): void {
		$args = array( 'base_class' => 'g', 'type' => $type, 'total_pages' => 1 );
		$this->assertSame( '', Grid_Pagination::render( $args ), 'unasked, one page still prints nothing' );
		$this->assertStringContainsString( $expected, Grid_Pagination::render( $args + array( 'keep_empty' => true ) ) );
	}

	public function test_several_pages_are_never_hidden_and_no_type_stays_empty(): void {
		$this->assertStringNotContainsString( ' hidden>', Grid_Pagination::render( array( 'base_class' => 'g', 'type' => 'load-more', 'total_pages' => 3, 'keep_empty' => true ) ) );
		$this->assertSame( '', Grid_Pagination::render( array( 'base_class' => 'g', 'type' => 'none', 'total_pages' => 1, 'keep_empty' => true ) ) );
	}
}
