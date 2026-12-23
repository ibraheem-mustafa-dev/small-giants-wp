<?php
/**
 * sgs/icon current-page background (`backgroundColourCurrent`): an icon whose link names a page of this site and that has a
 * current background prints the colour as a custom property, the class that switches the rule on and the link's own path
 * (`data-sgs-nav-path`) for view.js to compare with the address; an icon without the setting, or whose link leaves the site,
 * prints none of it.
 *
 * Renders run in a child process (tests/php/fixtures/icon-render-child.php).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter IconCurrentPageTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class IconCurrentPageTest extends TestCase {

	private const BASE = array(
		'iconSource' => 'lucide',
		'iconName'   => 'user',
		'shape'      => 'circle',
	);

	/**
	 * The rendered HTML (style block included) for these attributes.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function icon( array $attributes ): string {
		$file = tempnam( sys_get_temp_dir(), 'sgsic' );
		file_put_contents( $file, json_encode( array( 'attributes' => (object) $attributes, 'site_info' => (object) array() ), JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/fixtures/icon-render-child.php' ) . ' ' . escapeshellarg( $file ) . ' 2>&1' );
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'child did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed' );
		return (string) $decoded['html'];
	}

	public function test_a_linked_icon_with_a_current_background_prints_the_colour_the_class_and_the_path(): void {
		$html = $this->icon( self::BASE + array( 'linkUrl' => '/my-account/', 'backgroundColourCurrent' => '#F9D5D3' ) );
		$this->assertStringContainsString( '--sgs-icon-bg-current:#F9D5D3', $html );
		$this->assertStringContainsString( 'sgs-icon--has-bg-current', $html );
		$this->assertStringContainsString( 'data-sgs-nav-path="/my-account/"', $html );
		$this->assertStringNotContainsString( 'aria-current', $html, 'the page being viewed is told in the browser, never in the HTML' );
	}

	public function test_an_icon_without_the_setting_prints_none_of_it(): void {
		$html = $this->icon( self::BASE + array( 'linkUrl' => '/my-account/' ) );
		$this->assertStringNotContainsString( 'bg-current', $html );
		$this->assertStringNotContainsString( 'data-sgs-nav-path', $html );
	}

	public function test_a_link_that_leaves_the_site_or_is_not_a_page_never_marks_current(): void {
		foreach ( array( 'https://other.example/my-account/', 'tel:01215550123', 'mailto:hello@example.com' ) as $url ) {
			$html = $this->icon( self::BASE + array( 'linkUrl' => $url, 'backgroundColourCurrent' => '#F9D5D3' ) );
			$this->assertStringNotContainsString( 'data-sgs-nav-path', $html, $url );
			$this->assertStringNotContainsString( 'sgs-icon--has-bg-current', $html, $url );
		}
	}

	public function test_an_icon_with_no_link_prints_no_path(): void {
		$html = $this->icon( self::BASE + array( 'backgroundColourCurrent' => '#F9D5D3' ) );
		$this->assertStringNotContainsString( 'data-sgs-nav-path', $html );
	}
}
