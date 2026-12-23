<?php
/**
 * sgs/product-card: a live (wc-product) card's tag takes the tag's saved box look (background, border, corners), as the
 * typed trial tag always did. Before, only `.{uid}.sgs-product-card__tag--trial` in the typed branch printed it, so a shop
 * card's featured badge kept the stylesheet's tinted 6px-corner box whatever tagBackgroundColour, tagBorderWidth,
 * tagBorderColour and tagBorderRadius held.
 *
 * The card renders through the REAL render.php in the QA harness (a child process, `--product-file` with the minimal
 * WooCommerce stub, `--wp-fidelity` so parsed_block holds the saved attributes, `--motion-targets` so block.json's
 * defaults are applied as WordPress applies them).
 *
 * Run with: vendor/bin/phpunit --filter ProductCardLiveTagBoxTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class ProductCardLiveTagBoxTest extends TestCase {

	private const PRODUCT = array(
		'id'                => 52,
		'name'              => 'Oak table',
		'price_html'        => '<span class="woocommerce-Price-amount amount">£120</span>',
		'price'             => '120',
		'type'              => 'simple',
		'image_id'          => 7,
		'image_url'         => 'https://example.test/oak.jpg',
		'short_description' => 'Solid oak.',
		'in_stock'          => true,
	);

	private const CARD = array(
		'sourceMode'       => 'wc-product',
		'productId'        => 52,
		'variantStyle'     => 'featured',
		'featuredTag'      => 'Build your own',
		'overrideElements' => array( 'badge' ),
	);

	/**
	 * The real bound card, rendered by the QA harness in a child process.
	 *
	 * @param array<string,mixed> $attrs Saved attributes.
	 * @return array{html: string, css: string}
	 */
	private function card( array $attrs ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsat' );
		$prod_f  = tempnam( sys_get_temp_dir(), 'sgspr' );
		file_put_contents( $attrs_f, json_encode( $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $prod_f, json_encode( self::PRODUCT, JSON_THROW_ON_ERROR ) );
		try {
			$cmd = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness )
				. ' --slug sgs/product-card --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --product-file ' . escapeshellarg( $prod_f )
				. ' --wp-fidelity --motion-targets 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			@unlink( $attrs_f );
			@unlink( $prod_f );
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		$this->assertStringContainsString( 'class="sgs-product-card__tag sgs-product-card__tag--featured"', (string) $decoded['html'], 'the live card printed its featured badge' );
		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) $decoded['css'],
		);
	}

	/** The declarations printed on the live card's tag selector (the card's uid twice, then the tag). */
	private function tag_rules( string $css ): string {
		preg_match_all( '/\.(sgs-pc-\d+)\.\1 \.sgs-product-card__tag\{([^}]*)\}/', $css, $m );
		return implode( ';', $m[2] );
	}

	public function test_must_fail_the_saved_tag_look_paints_on_the_live_badge(): void {
		$out   = $this->card(
			self::CARD + array(
				'tagBackgroundColour' => '#F9CF6E',
				'tagBorderWidth'      => array( 'top' => '2px', 'right' => '2px', 'bottom' => '2px', 'left' => '2px' ),
				'tagBorderColour'     => '#3A2A22',
				'tagBorderRadius'     => '999px',
				'tagTextColour'       => '#3A2A22',
				'tagPadding'          => array( 'top' => '4px', 'right' => '10px', 'bottom' => '4px', 'left' => '10px' ),
			)
		);
		$rules = $this->tag_rules( $out['css'] );
		$this->assertStringContainsString( 'background-color:#F9CF6E', $rules );
		$this->assertMatchesRegularExpression( '/border-width:2px/', $rules );
		$this->assertStringContainsString( 'border-color:#3A2A22', $rules );
		$this->assertStringContainsString( 'border-radius:999px', $rules );
		$this->assertStringContainsString( 'color:#3A2A22', $rules );
		$this->assertMatchesRegularExpression( '/padding-top:4px/', $rules );
		// The live badge hugs its words over the photo: tagFullWidth (default true, for the typed trial tag) never stretches it.
		$this->assertStringNotContainsString( 'width:100%', $rules );
	}

	public function test_unsaved_defaults_keep_the_tinted_badge(): void {
		// block.json gives tagBackgroundColour 'accent', tagTextColour 'text' and tagFullWidth true for the typed trial tag;
		// a live card that saves none of them keeps the stylesheet's tinted badge.
		$out = $this->card( self::CARD );
		$this->assertSame( '', $this->tag_rules( $out['css'] ) );
	}

	public function test_a_saved_value_paints_alone(): void {
		$rules = $this->tag_rules( $this->card( self::CARD + array( 'tagBorderRadius' => '999px' ) )['css'] );
		$this->assertStringContainsString( 'border-radius:999px', $rules, 'the rule printed, so the checks below are not vacuous' );
		$this->assertStringNotContainsString( 'background-color', $rules );
		$this->assertStringNotContainsString( 'color:', str_replace( 'border-color', '', $rules ) );
	}
}
