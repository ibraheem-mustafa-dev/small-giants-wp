<?php
/**
 * The name and note fields of sgs/gift-order: `fieldTextColour` colours what the shopper types, `giftLabelGap` sets the
 * space between a field's words and its box (in place of both the column gap and any shop stylesheet label margin), and a
 * block that sets neither prints neither.
 *
 * Every case renders the real render.php in a child process (scripts/qa/lib/render-css-harness.php).
 * Run with: php vendor/phpunit/phpunit/phpunit --filter GiftOrderFieldLookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class GiftOrderFieldLookTest extends TestCase {

	/**
	 * The CSS the block prints, with its own scope class taken out.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	private function css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = (string) tempnam( sys_get_temp_dir(), 'sgsgo' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/gift-order-render-prepend.php' )
				. ' ' . escapeshellarg( $harness ) . ' --slug sgs/gift-order --attrs-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) preg_replace( '/\.sgs-gift-order-[0-9a-f]{8}(?=\.sgs-gift-order)/', '', (string) $decoded['css'] );
	}

	public function test_field_text_colour_colours_the_name_and_note_fields(): void {
		$css = $this->css( array( 'fieldTextColour' => '#3A2A22' ) );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__input,.sgs-gift-order .sgs-gift-order__textarea{color:#3A2A22;}', $css );
	}

	public function test_label_gap_replaces_the_column_gap_and_the_label_margin(): void {
		$css = $this->css( array( 'giftLabelGap' => array( 'desktop' => '6px' ) ) );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__label{margin:0 0 6px;}', $css );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__field{gap:0;}', $css );
	}

	public function test_a_label_gap_set_for_one_device_leaves_the_others_alone(): void {
		$css = $this->css( array( 'giftLabelGap' => array( 'mobile' => '4px' ) ) );
		$this->assertStringStartsWith( '@media', $css );
		$this->assertStringContainsString( 'margin:0 0 4px', $css );
	}

	/** Opposite case: unset prints no rule, so a block that sets neither looks as before. */
	public function test_unset_prints_nothing(): void {
		$this->assertSame( '', $this->css( array() ) );
		$empty = array(
			'fieldTextColour' => '',
			'giftLabelGap'    => array(),
		);
		$this->assertSame( '', $this->css( $empty ) );
	}

	/** Invented input: a value that is not a CSS length writes no rule and no markup. */
	public function test_a_value_that_is_not_a_length_prints_nothing(): void {
		$this->assertSame( '', $this->css( array( 'giftLabelGap' => array( 'desktop' => '1px;}body{color:red' ) ) ) );
	}
}
