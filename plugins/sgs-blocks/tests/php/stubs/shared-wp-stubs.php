<?php
/**
 * WordPress stubs for test files that call these functions without declaring them, so each such file passes when
 * it runs alone or in one part of the suite (scripts/run-php-suite-shard.py).
 *
 * Each body is the one a whole-suite run already uses: the first test file to declare the function at load time
 * wins there (named beside each stub), and every later declaration is guarded. A file that requires this one gets the
 * same function alone as it gets in the whole run, and the whole run is unchanged. Keep each body identical to the
 * file it names; a file that needs different behaviour declares its own, guarded, before requiring this one.
 *
 * Not loaded by bootstrap.php: a test that runs in a separate process loads only the bootstrap and its own file and
 * declares its own stubs there (some unguarded), so stubs in the bootstrap would change or break those tests.
 *
 * @package SGS\Blocks\Tests
 */

// PHPUnit stubs, not shipped code.
// phpcs:disable

// As tests/php/CliCommandsTest.php.
if ( ! function_exists( 'wp_json_encode' ) ) {
	function wp_json_encode( $data, int $flags = 0 ): string {
		return (string) json_encode( $data, $flags );
	}
}

// As tests/php/SiteInfoTest.php: strip every tag not in the allowed list.
if ( ! function_exists( 'wp_kses' ) ) {
	function wp_kses( $str, $allowed_tags ): string {
		$tags = array_keys( $allowed_tags );
		return strip_tags( (string) $str, '<' . implode( '><', $tags ) . '>' );
	}
}

// As tests/php/CliCommandsTest.php: a test opts into admin context with this global.
if ( ! function_exists( 'is_admin' ) ) {
	function is_admin(): bool {
		return (bool) ( $GLOBALS['sgs_test_is_admin'] ?? false );
	}
}

// As tests/php/AuthoredTextRichTest.php::setUpBeforeClass (no test file declares it at load time, and that class runs
// first of the ones that declare it).
if ( ! function_exists( 'wp_kses_allowed_html' ) ) {
	function wp_kses_allowed_html( $context = '' ) {
		return array( 'a' => array( 'href' => true ), 'strong' => array(), 'em' => array(), 'br' => array() );
	}
}

// As tests/php/SiteInfoAdminTest.php: hooks are never fired here, so registering one does nothing.
if ( ! function_exists( 'add_action' ) ) {
	function add_action(): void {}
}

// As tests/php/SiteInfoTest.php: filters are never applied here, so registering one does nothing.
if ( ! function_exists( 'add_filter' ) ) {
	function add_filter(): void {}
}
