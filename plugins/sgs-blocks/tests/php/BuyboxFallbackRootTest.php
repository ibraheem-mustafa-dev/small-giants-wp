<?php
/**
 * A product the buy box does not draw keeps the block's root round WooCommerce's parts, so the block's Custom CSS and classes
 * (added to the first element the block prints) reach those parts.
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxFallbackRootTest extends TestCase {

	private const DIR = __DIR__ . '/../fixtures/buybox';

	private static function render( string $type, string $body = 'form' ): string {
		$fixture = json_decode( (string) file_get_contents( self::DIR . '/standard.json' ), true, 512, JSON_THROW_ON_ERROR );
		$fixture['product']['type'] = $type;
		$cmd   = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( self::DIR . '/fallback-render-wrapper.php' ) . ' --slug sgs/buybox';
		$files = array();
		foreach ( array( 'attrs', 'product', 'manifest', 'context' ) as $key ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgsfr' );
			file_put_contents( $files[ $key ], json_encode( $fixture[ $key ], JSON_THROW_ON_ERROR ) );
			$cmd .= ' --' . $key . '-file ' . escapeshellarg( $files[ $key ] );
		}
		putenv( 'SGS_FALLBACK_BODY=' . $body );
		try {
			$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		} finally {
			putenv( 'SGS_FALLBACK_BODY' );
			array_map( 'unlink', $files );
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = false === $start ? null : json_decode( substr( $out, $start ), true );
		if ( ! is_array( $decoded ) || ! ( $decoded['ok'] ?? false ) ) {
			throw new RuntimeException( 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		}
		return (string) $decoded['html'];
	}

	public function test_a_type_with_its_own_form_is_printed_inside_the_root(): void {
		foreach ( array( 'sgs_gift_card', 'grouped', 'external', 'invented_type' ) as $type ) {
			$this->assertSame( '<div class="sgs-buybox-fallback"><form class="type-form"></form></div>', trim( self::render( $type ) ), $type );
		}
	}

	public function test_parts_that_print_nothing_leave_no_root(): void {
		$this->assertSame( '', trim( self::render( 'grouped', '' ) ) );
	}
}
