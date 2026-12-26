<?php
/**
 * The arrows' header row (arrowPlacement, arrowHeaderGap) is the carousel package's, for every carousel block that declares the
 * button kit's `placement` group: sgs/testimonial-slider, sgs/trustpilot-reviews, sgs/post-grid and sgs/google-reviews.
 *
 * Part 1, the pin for the slider that already offered the setting: ten saved arrow settings are rendered now and compared with
 * what main rendered before the move (tests/fixtures/carousel-arrows-pin/testimonial-slider.json, captured from main's own
 * render.php, never from this checkout). Three differences are expected and named here, nothing else may differ: the row carries the
 * package's `sgs-carousel-arrows` class beside the slider's own, its gap rule names that class, and the rule also reaches the
 * row through the container's content band.
 *
 * Part 2, the three blocks that opt in: with the setting unset their output is pinned by CarouselKitBlocksRenderPinTest (byte for
 * byte against the recording made before they used the kits); here the header placement prints one row, first in its host, holding
 * both arrows, with none left beside the track and the gap as a scoped rule on the row.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CarouselArrowPlacementPinTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class CarouselArrowPlacementPinTest extends TestCase {

	private const FIXTURE = __DIR__ . '/../fixtures/carousel-arrows-pin/testimonial-slider.json';

	/**
	 * @return array<string, array{0: string}>
	 */
	public static function slider_cases(): array {
		$pinned = json_decode( (string) file_get_contents( self::FIXTURE ), true );
		$out    = array();
		foreach ( array_keys( $pinned ) as $name ) {
			$out[ $name ] = array( (string) $name );
		}
		return $out;
	}

	/**
	 * @param string               $slug  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return array{html: string, css: string}
	 */
	private function render( string $slug, array $attrs ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$prepend = 'sgs/google-reviews' === $slug ? ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/google-reviews-render-prepend.php' ) : '';
		$attrs_f = (string) tempnam( sys_get_temp_dir(), 'sgsap' );
		$inner_f = (string) tempnam( sys_get_temp_dir(), 'sgsin' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $inner_f, json_encode( array( array( 'name' => 'sgs/testimonial', 'attributes' => array(), 'html' => '<div>Quote</div>' ) ), JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_GR_TEST_MODE=live' );
		putenv( 'SGS_GR_TEST_SETTINGS_PLACE=' );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . $prepend . ' ' . escapeshellarg( $harness )
				. ' --slug ' . escapeshellarg( $slug )
				. ' --attrs-file ' . escapeshellarg( $attrs_f )
				. ( 'sgs/testimonial-slider' === $slug ? ' --inner-blocks-file ' . escapeshellarg( $inner_f ) : '' )
				. ( 'sgs/post-grid' === $slug ? ' --motion-targets' : '' ) . ' 2>&1'
			);
		} finally {
			putenv( 'SGS_GR_TEST_MODE' );
			putenv( 'SGS_GR_TEST_SETTINGS_PLACE' );
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $inner_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) $decoded['css'],
		);
	}

	/** The per-render scope hash replaced by a fixed token. */
	private static function unhash( string $text ): string {
		return (string) preg_replace( '/\b(sgs-[a-z-]+)-[0-9a-f]{8}\b/', '$1-HASH', $text );
	}

	/** What main printed, with the named differences undone, so a render now compares with it. */
	private static function as_main_printed( string $text ): string {
		$text = str_replace( 'class="sgs-carousel-arrows sgs-testimonial-slider__arrows"', 'class="sgs-testimonial-slider__arrows"', $text );
		$text = (string) preg_replace( '/>\.sgs-carousel-arrows,[^{}]*?>\.sgs-container__inner>\.sgs-carousel-arrows\{/', '>.sgs-testimonial-slider__arrows{', $text );
		return str_replace( '>.sgs-carousel-arrows{', '>.sgs-testimonial-slider__arrows{', $text );
	}

	#[DataProvider( 'slider_cases' )]
	public function test_the_slider_renders_what_main_rendered(string $name ): void {
		$pinned = json_decode( (string) file_get_contents( self::FIXTURE ), true )[ $name ];
		$now    = $this->render( 'sgs/testimonial-slider', $pinned['attrs'] );
		$this->assertSame( self::unhash( $pinned['html'] ), self::unhash( self::as_main_printed( $now['html'] ) ), $name . ': HTML differs from main' );
		$this->assertSame( self::unhash( $pinned['css'] ), self::unhash( self::as_main_printed( $now['css'] ) ), $name . ': scoped CSS differs from main' );
	}

	/** Negative controls: the comparison can fail, and the fixture holds the header rows it guards. */
	public function test_the_slider_pin_can_fail_and_holds_the_header_rows(): void {
		$pinned = json_decode( (string) file_get_contents( self::FIXTURE ), true );
		$this->assertStringContainsString( 'class="sgs-testimonial-slider__arrows"', $pinned['header']['html'], 'the fixture is main\'s own print, which has the slider\'s class alone' );
		$this->assertStringNotContainsString( 'sgs-carousel-arrows', $pinned['header']['html'] . $pinned['header']['css'], 'main knew nothing of the package class' );
		$now = $this->render( 'sgs/testimonial-slider', $pinned['header']['attrs'] );
		$this->assertStringContainsString( 'sgs-carousel-arrows', $now['html'], 'unmapped, the new print is not main\'s' );
		$this->assertNotSame( self::unhash( $pinned['header']['html'] ), self::unhash( $now['html'] ) );
		$this->assertStringContainsString( 'margin-bottom:38px', $pinned['header-gap-px']['css'] );
	}

	/**
	 * @return array<string, array{0: string, 1: array<string, mixed>, 2: string, 3: string}> Block, attributes, the previous arrow's class, the next arrow's class.
	 */
	public static function opted_in_blocks(): array {
		$reviews = array(
			array( 'author' => 'A', 'rating' => 5, 'title' => 'T', 'body' => 'Body one', 'text' => 'Body one', 'date' => '2026-01-01' ),
			array( 'author' => 'B', 'rating' => 4, 'title' => 'T2', 'body' => 'Body two', 'text' => 'Body two', 'date' => '2026-01-02' ),
		);
		return array(
			'trustpilot-reviews' => array(
				'sgs/trustpilot-reviews',
				array( 'variant' => 'carousel', 'dataSource' => 'inline', 'showArrows' => true, 'showDots' => true, 'reviews' => $reviews ),
				'sgs-trustpilot-reviews__arrow--prev',
				'sgs-trustpilot-reviews__arrow--next',
			),
			'post-grid'          => array(
				'sgs/post-grid',
				array( 'layout' => 'carousel', 'carouselShowArrows' => true, 'carouselShowDots' => true ),
				'sgs-post-grid__carousel-prev',
				'sgs-post-grid__carousel-next',
			),
			'google-reviews'     => array(
				'sgs/google-reviews',
				array( 'variant' => 'slider', 'dataSource' => 'inline', 'pagination' => 'dots', 'showArrows' => true, 'reviews' => $reviews ),
				'sgs-google-reviews__arrow--prev',
				'sgs-google-reviews__arrow--next',
			),
		);
	}

	/**
	 * @param string               $slug  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 * @param string               $prev  The previous arrow's own class.
	 * @param string               $next  The next arrow's own class.
	 */
	#[DataProvider( 'opted_in_blocks' )]
	public function test_header_placement_prints_one_row_holding_both_arrows_and_no_others( string $slug, array $attrs, string $prev, string $next ): void {
		$unset  = $this->render( $slug, $attrs );
		$header = $this->render( $slug, $attrs + array( 'arrowPlacement' => 'header', 'arrowHeaderGap' => '37px' ) );

		$this->assertStringNotContainsString( 'sgs-carousel-arrows', $unset['html'] . $unset['css'], 'unset prints no row and no rule' );
		$this->assertSame( 1, substr_count( $header['html'], 'class="sgs-carousel-arrows"' ), 'one row' );
		$start = (int) strpos( $header['html'], 'class="sgs-carousel-arrows"' );
		$row   = substr( $header['html'], $start, (int) strpos( $header['html'], '</div>', $start ) - $start );
		$this->assertSame( 1, substr_count( $row, $prev ), 'the previous arrow is in the row' );
		$this->assertSame( 1, substr_count( $row, $next ), 'the next arrow is in the row' );
		$this->assertLessThan( strpos( $row, $next ), strpos( $row, $prev ), 'previous first' );
		$this->assertSame( 1, substr_count( $header['html'], $prev ), 'no previous arrow beside the track' );
		$this->assertSame( 1, substr_count( $header['html'], $next ), 'no next arrow beside the track' );
		$this->assertSame( substr_count( $unset['html'], '<button' ), substr_count( $header['html'], '<button' ), 'the same buttons, moved: none added and none dropped' );
		$this->assertSame( 1, preg_match( '/>\.sgs-carousel-arrows\{margin-bottom:37px;\}/', $header['css'] ), 'the gap is one scoped rule on the row' );
		$this->assertStringNotContainsString( 'style="', preg_replace( '/<style\b.*?<\/style>/s', '', $header['html'] ) ?? '', 'no inline style attribute' );
	}

	/**
	 * @param string               $slug  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 */
	#[DataProvider( 'opted_in_blocks' )]
	public function test_beside_and_an_unknown_value_print_what_unset_prints( string $slug, array $attrs ): void {
		$unset = $this->render( $slug, $attrs );
		foreach ( array( 'beside', 'nowhere' ) as $value ) {
			$other = $this->render( $slug, $attrs + array( 'arrowPlacement' => $value, 'arrowHeaderGap' => '37px' ) );
			$this->assertSame( self::unhash( $unset['html'] ), self::unhash( $other['html'] ), $value . ' prints no row' );
			$this->assertStringNotContainsString( '37px', $other['css'] );
		}
	}

	/**
	 * @param string               $slug  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 */
	#[DataProvider( 'opted_in_blocks' )]
	public function test_header_with_the_arrows_off_prints_no_row( string $slug, array $attrs ): void {
		$off = array( 'showArrows' => false, 'carouselShowArrows' => false );
		$out = $this->render( $slug, array_merge( $attrs, $off, array( 'arrowPlacement' => 'header' ) ) );
		$this->assertStringNotContainsString( 'sgs-carousel-arrows', $out['html'] );
	}
}
