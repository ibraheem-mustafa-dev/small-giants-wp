<?php
/**
 * Every AJAX action open to a signed-out visitor has a script in this plugin that calls it. An action with no caller is
 * an open door nobody uses.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class PublicAjaxActionCallerTest extends TestCase {

	/**
	 * @param string $folder Folder under the plugin.
	 * @param string $ext    File extension.
	 * @return iterable<string,string> Path => contents.
	 */
	private static function files( string $folder, string $ext ): iterable {
		$all = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( dirname( __DIR__, 2 ) . '/' . $folder, FilesystemIterator::SKIP_DOTS ) );
		foreach ( $all as $file ) {
			if ( $file->getExtension() === $ext ) {
				yield $file->getPathname() => (string) file_get_contents( $file->getPathname() );
			}
		}
	}

	public function test_each_public_action_has_a_caller(): void {
		$actions = array();
		foreach ( self::files( 'includes', 'php' ) as $source ) {
			// A literal name, or a class constant joined onto the hook name.
			preg_match_all( "/'wp_ajax_nopriv_(\\w+)'|'wp_ajax_nopriv_'\\s*\\.\\s*self::(\\w+)/", $source, $found, PREG_SET_ORDER );
			foreach ( $found as $match ) {
				if ( '' !== $match[1] ) {
					$actions[] = $match[1];
				} elseif ( preg_match( "/const\\s+{$match[2]}\\s*=\\s*'(\\w+)'/", $source, $value ) ) {
					$actions[] = $value[1];
				}
			}
		}
		$this->assertContains( 'sgs_rest_nonce', $actions, 'the scan reads a constant-named action' );

		// One file at a time: every script joined together does not fit in PHP's default memory.
		$uncalled = array_unique( $actions );
		foreach ( array( 'src', 'assets' ) as $folder ) {
			foreach ( self::files( $folder, 'js' ) as $source ) {
				$uncalled = array_filter( $uncalled, static fn( string $action ): bool => false === strpos( $source, $action ) );
			}
		}
		$this->assertSame( array(), array_values( $uncalled ) );
	}
}
