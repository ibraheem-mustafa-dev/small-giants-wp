<?php
/**
 * The options fetched together at the start of a request are ones the plugin reads, and they are fetched in one call.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class OptionPrimingTest extends TestCase {

	protected function setUp(): void {
		require_once __DIR__ . '/support/option-priming.php';
		require_once dirname( __DIR__, 2 ) . '/includes/option-priming.php';
	}

	public function test_one_call_at_plugins_loaded_fetches_them_all(): void {
		$this->assertSame( 0, $GLOBALS['sgs_test_hooks']['plugins_loaded']['priority'] );
		call_user_func( $GLOBALS['sgs_test_hooks']['plugins_loaded']['callback'] );

		$this->assertSame( array( \SGS\Blocks\sgs_page_view_options() ), $GLOBALS['sgs_test_primed'] );
	}

	/** A renamed or removed setting must leave the list too. */
	public function test_every_name_is_an_option_the_plugin_still_names(): void {
		$source = '';
		$files  = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( dirname( __DIR__, 2 ) . '/includes', FilesystemIterator::SKIP_DOTS ) );
		foreach ( $files as $file ) {
			if ( 'php' === $file->getExtension() && 'option-priming.php' !== $file->getFilename() ) {
				$source .= file_get_contents( $file->getPathname() ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
			}
		}
		foreach ( \SGS\Blocks\sgs_page_view_options() as $name ) {
			$this->assertStringContainsString( "'$name'", $source, "$name is fetched but nothing in includes/ names it" );
		}
	}
}
