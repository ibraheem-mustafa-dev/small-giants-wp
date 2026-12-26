<?php
/**
 * The checkout gift step's own spacing and line: `giftTileGap` spaces the two choice tiles, `giftNotePadding` pads the note box
 * apart from the name field, `giftOnly*` sizes the line shown only for a gift and fills its tick, and unset prints nothing.
 *
 * Every case renders the real render.php in a child process (scripts/qa/lib/render-css-harness.php).
 * Run with: php vendor/phpunit/phpunit/phpunit --filter GiftOrderStepLookTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class GiftOrderStepLookTest extends TestCase {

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

	public function test_tile_gap_spaces_the_choice_tiles(): void {
		$css = $this->css( array( 'giftTileGap' => array( 'desktop' => '10px' ) ) );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__tiles{gap:10px;}', $css );
	}

	public function test_field_gap_spaces_the_fields_and_the_space_above_them(): void {
		$css = $this->css( array( 'giftFieldGap' => array( 'desktop' => '14px' ) ) );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__fields{gap:14px;margin-top:14px;}', $css );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__tiles:not(:last-child){margin-bottom:14px;}', $css );
	}

	public function test_note_padding_pads_the_note_box_after_the_shared_field_padding(): void {
		$css    = $this->css(
			array(
				'giftFieldPadding' => array(
					'desktop' => array(
						'top'    => '0px',
						'right'  => '16px',
						'bottom' => '0px',
						'left'   => '16px',
					),
				),
				'giftNotePadding'  => array(
					'desktop' => array(
						'top'    => '12px',
						'right'  => '16px',
						'bottom' => '12px',
						'left'   => '16px',
					),
				),
			)
		);
		$shared = strpos( $css, '.sgs-gift-order .sgs-gift-order__textarea{padding-top:0px;' );
		$note   = strpos( $css, '.sgs-gift-order .sgs-gift-order__textarea{padding-top:12px;' );
		$this->assertNotFalse( $shared, $css );
		$this->assertNotFalse( $note, $css );
		$this->assertGreaterThan( $shared, $note, 'the note rule must come after the shared field rule' );
	}

	public function test_the_gift_only_line_takes_its_size_and_tick_fill(): void {
		$css = $this->css(
			array(
				'giftOnlyFontSize'       => array( 'desktop' => 14 ),
				'giftOnlyTickBackground' => '#F9CF6E',
			)
		);
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__gift-only{font-size:14px;}', $css );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__tick{background-color:#F9CF6E}', $css );
	}

	/** Opposite case: unset prints no rule, so a block that sets none looks as before. */
	public function test_unset_prints_nothing(): void {
		$empty = array(
			'giftTileGap'            => array(),
			'giftFieldGap'           => array(),
			'giftNotePadding'        => array(),
			'giftOnlyFontSize'       => array(),
			'giftOnlyTickBackground' => '',
		);
		$this->assertSame( '', $this->css( $empty ) );
	}
}
