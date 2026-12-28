<?php
/**
 * A shop listing's heading follows what the shopper picked (includes/woocommerce/shop-settings/heading.php): the one term
 * of the first listed filter that has one, else the words saved under the address's `sgs_heading` key, else the heading's
 * own words. A line of text (sgs/label) shows the words its list holds for the filter that named the heading, else its
 * own. Each case renders the real block.
 *
 * Run with: php vendor/bin/phpunit --filter ShopHeadingTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ShopHeadingTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const SETTING = array(
		'content'                => 'Sunglasses',
		'level'                  => 'h1',
		'sgsShopHeadingFilters'  => array( 'product_brand', 'pa_style' ),
		'sgsShopHeadingNames'    => array(
			array(
				'value' => 'all-brands',
				'label' => 'All brands',
			),
		),
	);

	private const TAXONOMIES = array(
		'product_brand' => array(
			'terms' => array(
				array( 'term_id' => 1, 'slug' => 'ray-ban', 'name' => 'Ray-Ban' ),
				array( 'term_id' => 2, 'slug' => 'gucci', 'name' => 'Gucci' ),
				array( 'term_id' => 3, 'slug' => 'dolce-gabbana', 'name' => 'Dolce &amp; Gabbana' ),
			),
		),
		'pa_style'      => array(
			'terms' => array( array( 'term_id' => 4, 'slug' => 'aviator', 'name' => 'Aviator' ) ),
		),
	);

	private const LINE = array(
		'text'               => 'Shop',
		'sgsShopLineFilters' => array(
			array(
				'taxonomy' => 'product_brand',
				'words'    => 'Brand',
			),
			array(
				'taxonomy' => 'pa_style',
				'words'    => 'Shape',
			),
		),
	);

	/**
	 * The heading rendered for one request.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 * @param array<string, mixed> $request The stub's case (listing, get, archive, canonical).
	 * @return string The printed HTML.
	 */
	private function heading( array $attrs, array $request ): string {
		$attrs_file = tempnam( sys_get_temp_dir(), 'sgsat' );
		$terms_file = tempnam( sys_get_temp_dir(), 'sgstx' );
		file_put_contents( $attrs_file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $terms_file, json_encode( self::TAXONOMIES, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_SHOP_HEADING_CASE=' . json_encode( $request + array( 'listing' => true ), JSON_THROW_ON_ERROR ) );
		try {
			$command = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php' )
				. ' --slug sgs/' . ( $request['block'] ?? 'heading' ) . ' --attrs-file ' . escapeshellarg( $attrs_file )
				. ' --wc-attributes --taxonomies-file ' . escapeshellarg( $terms_file )
				. ' --render-file ' . escapeshellarg( __DIR__ . '/stubs/shop-heading-render.php' ) . ' 2>&1';
			$output  = (string) sgs_shell_exec( $command );
		} finally {
			putenv( 'SGS_SHOP_HEADING_CASE' );
			unlink( $attrs_file );
			unlink( $terms_file );
		}
		$decoded = json_decode( $output, true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render failed: ' . $output );
		return (string) $decoded['html'];
	}

	private function words( string $html ): string {
		$this->assertSame( 1, preg_match( '#<h1\b[^>]*>(.*?)</h1>#s', $html, $found ), 'no heading in: ' . $html );
		return trim( $found[1] );
	}

	/**
	 * @return array<string, array{0: array<string, mixed>, 1: string}>
	 */
	public static function requests(): array {
		return array(
			'nothing picked'                      => array( array(), 'Sunglasses' ),
			'one brand'                           => array( array( 'get' => array( 'brands' => 'ray-ban' ) ), 'Ray-Ban' ),
			'a name holding an ampersand'         => array( array( 'get' => array( 'brands' => 'dolce-gabbana' ) ), 'Dolce &amp; Gabbana' ),
			'two brands fall through'             => array( array( 'get' => array( 'brands' => 'ray-ban,gucci' ) ), 'Sunglasses' ),
			'two brands, one shape'               => array( array( 'get' => array( 'brands' => 'ray-ban,gucci', 'filter_style' => 'aviator' ) ), 'Aviator' ),
			'a shape alone'                       => array( array( 'get' => array( 'filter_style' => 'aviator' ) ), 'Aviator' ),
			'a brand beats a shape'               => array( array( 'get' => array( 'filter_style' => 'aviator', 'brands' => 'gucci' ) ), 'Gucci' ),
			'a brand\'s own page'                 => array( array( 'archive' => array( 'taxonomy' => 'product_brand', 'slug' => 'ray-ban' ) ), 'Ray-Ban' ),
			'a brand\'s page with a second brand' => array( array( 'archive' => array( 'taxonomy' => 'product_brand', 'slug' => 'ray-ban' ), 'get' => array( 'brands' => 'gucci' ) ), 'Sunglasses' ),
			'a named heading'                     => array( array( 'get' => array( 'sgs_heading' => 'all-brands' ) ), 'All brands' ),
			'one brand beats a named heading'     => array( array( 'get' => array( 'sgs_heading' => 'all-brands', 'brands' => 'gucci' ) ), 'Gucci' ),
			'two brands keep the named heading'   => array( array( 'get' => array( 'sgs_heading' => 'all-brands', 'brands' => 'gucci,ray-ban' ) ), 'All brands' ),
			'an unknown key'                      => array( array( 'get' => array( 'sgs_heading' => 'nope' ) ), 'Sunglasses' ),
			'a hostile key'                       => array( array( 'get' => array( 'sgs_heading' => '<script>alert(1)</script>' ) ), 'Sunglasses' ),
			'a key sent as a list'                => array( array( 'get' => array( 'sgs_heading' => array( 'all-brands' ) ) ), 'Sunglasses' ),
			'a brand the shop does not hold'      => array( array( 'get' => array( 'brands' => '<b>fake' ) ), 'Sunglasses' ),
		);
	}

	/**
	 * @dataProvider requests
	 * @param array<string, mixed> $request The request.
	 * @param string               $words   The heading's words.
	 */
	public function test_the_heading_follows_what_was_picked( array $request, string $words ): void {
		$html = $this->heading( self::SETTING, $request );
		$this->assertSame( $words, $this->words( $html ) );
		$this->assertMatchesRegularExpression( '#data-wp-router-region="sgs-shop-heading-sgs-hdg-[0-9a-f]{8}"#', $html, 'the heading is replaced when a filter navigates without a reload' );
		$this->assertStringContainsString( 'data-wp-interactive="sgs/shop-heading"', $html );
	}

	public function test_an_unset_heading_is_byte_for_byte_the_plain_heading(): void {
		$attrs = array( 'content' => 'Sunglasses', 'level' => 'h1' );
		$plain = $this->render_block( 'sgs/heading', $attrs )['html'];
		$shop  = $this->heading( $attrs, array( 'get' => array( 'brands' => 'ray-ban', 'sgs_heading' => 'all-brands' ) ) );
		$this->assertSame( trim( $plain ), trim( $shop ) );
	}

	public function test_away_from_a_shop_listing_the_setting_changes_nothing(): void {
		$html = $this->heading( self::SETTING, array( 'listing' => false, 'get' => array( 'brands' => 'ray-ban' ) ) );
		$this->assertSame( 'Sunglasses', $this->words( $html ) );
		$this->assertStringNotContainsString( 'data-wp-router-region', $html );
	}

	/** A row's words go round the chosen term, and {count} is the number of results. */
	public function test_a_row_may_carry_words_round_the_term_and_the_count(): void {
		$attrs                          = self::SETTING;
		$attrs['sgsShopHeadingFilters'] = array(
			'product_brand',
			array(
				'taxonomy' => 'pa_style',
				'words'    => '{count} for &ldquo;{term_lower}&rdquo; ({term})',
			),
		);
		$html = $this->heading( $attrs, array( 'get' => array( 'filter_style' => 'aviator' ), 'found' => 2 ) );
		$this->assertSame( '2 for &amp;ldquo;aviator&amp;rdquo; (Aviator)', str_replace( '&ldquo;', '&amp;ldquo;', str_replace( '&rdquo;', '&amp;rdquo;', $this->words( $html ) ) ) );
		$this->assertSame( 'Gucci', $this->words( $this->heading( $attrs, array( 'get' => array( 'brands' => 'gucci' ) ) ) ), 'a row that is a name alone prints the term' );
	}

	public function test_a_heading_counts_the_results_on_a_listing_only(): void {
		$attrs = array( 'content' => 'Show {count} now', 'level' => 'h1' );
		$html  = $this->heading( $attrs, array( 'found' => 7 ) );
		$this->assertSame( 'Show 7 now', $this->words( $html ) );
		$this->assertStringContainsString( 'data-wp-router-region', $html );
		$away = $this->heading( $attrs, array( 'listing' => false, 'found' => 7 ) );
		$this->assertSame( 'Show {count} now', $this->words( $away ) );
		$this->assertStringNotContainsString( 'data-wp-router-region', $away );
	}

	private function line( array $attrs, array $request ): string {
		return $this->heading( $attrs, $request + array( 'block' => 'label' ) );
	}

	private function line_words( string $html ): string {
		$this->assertSame( 1, preg_match( '#<span\b[^>]*wp-block-sgs-label[^>]*>(.*?)</span>#s', $html, $found ), 'no line in: ' . $html );
		return trim( $found[1] );
	}

	/**
	 * @return array<string, array{0: array<string, mixed>, 1: string}>
	 */
	public static function line_requests(): array {
		return array(
			'nothing picked'          => array( array(), 'Shop' ),
			'one brand'               => array( array( 'get' => array( 'brands' => 'ray-ban' ) ), 'Brand' ),
			'two brands fall through' => array( array( 'get' => array( 'brands' => 'ray-ban,gucci' ) ), 'Shop' ),
			'two brands, one shape'   => array( array( 'get' => array( 'brands' => 'ray-ban,gucci', 'filter_style' => 'aviator' ) ), 'Shape' ),
			'a brand beats a shape'   => array( array( 'get' => array( 'filter_style' => 'aviator', 'brands' => 'gucci' ) ), 'Brand' ),
			'a brand\'s own page'     => array( array( 'archive' => array( 'taxonomy' => 'product_brand', 'slug' => 'ray-ban' ) ), 'Brand' ),
			'a named heading'         => array( array( 'get' => array( 'sgs_heading' => 'all-brands' ) ), 'Shop' ),
		);
	}

	/**
	 * @dataProvider line_requests
	 * @param array<string, mixed> $request The request.
	 * @param string               $words   The line's words.
	 */
	public function test_the_line_follows_the_filter_that_named_the_heading( array $request, string $words ): void {
		$html = $this->line( self::LINE, $request );
		$this->assertSame( $words, $this->line_words( $html ) );
		$this->assertMatchesRegularExpression( '#data-wp-router-region="sgs-shop-line-sgs-lbl-[0-9a-f]{8}"#', $html, 'the line is replaced when a filter navigates without a reload' );
		$this->assertStringContainsString( 'data-wp-interactive="sgs/shop-heading"', $html );
	}

	public function test_a_filter_with_no_words_keeps_the_lines_own_words_and_no_later_one_speaks(): void {
		$attrs = self::LINE;
		$attrs['sgsShopLineFilters'][0]['words'] = '';
		$html = $this->line( $attrs, array( 'get' => array( 'brands' => 'gucci', 'filter_style' => 'aviator' ) ) );
		$this->assertSame( 'Shop', $this->line_words( $html ) );
	}

	public function test_the_lines_saved_words_are_escaped(): void {
		$attrs = self::LINE;
		$attrs['sgsShopLineFilters'][0]['words'] = '<img src=x onerror=alert(1)>';
		$html = $this->line( $attrs, array( 'get' => array( 'brands' => 'gucci' ) ) );
		$this->assertSame( '&lt;img src=x onerror=alert(1)&gt;', $this->line_words( $html ) );
	}

	public function test_an_unset_line_and_a_line_away_from_the_shop_are_left_alone(): void {
		$attrs = array( 'text' => 'Shop' );
		$plain = $this->render_block( 'sgs/label', $attrs )['html'];
		$this->assertSame( trim( $plain ), trim( $this->line( $attrs, array( 'get' => array( 'brands' => 'ray-ban' ) ) ) ) );
		$away = $this->line( self::LINE, array( 'listing' => false, 'get' => array( 'brands' => 'ray-ban' ) ) );
		$this->assertSame( 'Shop', $this->line_words( $away ) );
		$this->assertStringNotContainsString( 'data-wp-router-region', $away );
	}

	public function test_an_address_naming_a_heading_is_canonicalised_without_it(): void {
		$html = $this->heading( self::SETTING, array( 'canonical' => true, 'get' => array( 'sgs_heading' => 'all-brands', 'orderby' => 'price' ) ) );
		$this->assertStringContainsString( '<link rel="canonical" href="https://example.test/shop/?orderby=price" />', $html );
		$without = $this->heading( self::SETTING, array( 'canonical' => true, 'get' => array( 'brands' => 'gucci' ) ) );
		$this->assertStringNotContainsString( 'rel="canonical"', $without, 'an address with no heading key gets no extra tag' );
		$no_names = $this->heading( array( 'content' => 'Shop', 'level' => 'h1' ), array( 'canonical' => true, 'get' => array( 'sgs_heading' => 'all-brands' ) ) );
		$this->assertStringNotContainsString( 'rel="canonical"', $no_names, 'a shop with no such setting is left alone' );
	}
}
