<?php
/**
 * The Product Collection card layout settings: the minimum card width (`sgsCardMinWidth`), the space between cards
 * (`sgsCardGap`) and how many cards show (`sgsVisibleCards`), each per device and each printing nothing while unset.
 * Inputs: the three attributes of a related-products row drawn 3 cards wide at desktop and tablet, 2 at mobile, with gaps
 * of 28px, 22px and 14px (the related-products row of a shop draft, R161).
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ProductCollectionCardLayoutTest extends TestCase {

	private function root(): string {
		return dirname( __DIR__, 2 ) . '/';
	}

	/** The CSS `sgs_card_layout_css` prints for the attributes, run in a child process (the include registers a filter on load). */
	private function css( array $attrs ): string {
		$root   = $this->root();
		$script = tempnam( sys_get_temp_dir(), 'sgscard' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/class-sgs-breakpoints.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/product-collection-card-min.php';\n"
			. 'echo \\SGS\\Blocks\\sgs_card_layout_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), \'sgs-x\' );' . "\n"
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	private const GAP = array(
		'desktop' => '28px',
		'tablet'  => '22px',
		'mobile'  => '14px',
	);

	public function test_nothing_set_prints_nothing(): void {
		$this->assertSame( '', $this->css( array() ) );
		$this->assertSame( '', $this->css( array( 'sgsCardGap' => array(), 'sgsVisibleCards' => array() ) ) );
	}

	public function test_gap_prints_per_device_on_the_list_and_on_woocommerces_own_gap_variable(): void {
		$css = $this->css( array( 'sgsCardGap' => self::GAP ) );
		$list = '.sgs-card-min.sgs-x .wc-block-product-template.wc-block-product-template';
		$this->assertStringContainsString( $list . '{gap:28px;--wp--style--block-gap:28px;}', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]+\{' . preg_quote( $list, '/' ) . '\{gap:22px;--wp--style--block-gap:22px;\}\}/', $css, 'tablet' );
		$this->assertMatchesRegularExpression( '/@media[^{]+\{' . preg_quote( $list, '/' ) . '\{gap:14px;--wp--style--block-gap:14px;\}\}/', $css, 'mobile' );
		$this->assertStringNotContainsString( 'grid-template-columns', $css, 'a gap alone does not turn the list into the auto-fill grid' );
	}

	public function test_a_gap_that_is_not_a_safe_length_prints_nothing(): void {
		$this->assertSame( '', $this->css( array( 'sgsCardGap' => array( 'desktop' => 'url(x)' ) ) ) );
	}

	public function test_visible_cards_hide_the_cards_after_the_first_n_inside_that_devices_own_range(): void {
		$css  = $this->css( array( 'sgsVisibleCards' => array( 'mobile' => 2 ) ) );
		$item = '.sgs-card-min.sgs-x .wc-block-product-template.wc-block-product-template > li:nth-child(n+3){display:none;}';
		$this->assertStringContainsString( '(max-width:767.98px){' . $item . '}', $css );
		$this->assertSame( 1, substr_count( $css, 'display:none' ), 'only the mobile range hides a card' );
	}

	public function test_a_blank_tier_inherits_the_wider_one_and_zero_shows_every_card(): void {
		$css = $this->css( array( 'sgsVisibleCards' => array( 'desktop' => 3, 'mobile' => 0 ) ) );
		$this->assertStringContainsString( '(min-width:1024px){', $css, 'desktop' );
		$this->assertStringContainsString( ':nth-child(n+4){display:none;}', $css );
		$this->assertSame( 2, substr_count( $css, 'display:none' ), 'desktop and the inheriting tablet hide; mobile shows every card' );
		$this->assertStringContainsString( '(min-width:768px) and (max-width:1023.98px){', $css, 'tablet inherits the 3' );
	}

	public function test_a_value_that_is_not_a_number_hides_nothing(): void {
		$this->assertSame( '', $this->css( array( 'sgsVisibleCards' => array( 'mobile' => 'two' ) ) ) );
	}

	public function test_the_three_settings_print_together_and_the_min_width_still_prints_alone(): void {
		$all = $this->css( array( 'sgsCardMinWidth' => array( 'desktop' => '350px' ), 'sgsCardGap' => self::GAP, 'sgsVisibleCards' => array( 'mobile' => 2 ) ) );
		$this->assertStringContainsString( 'grid-template-columns:repeat(auto-fill,minmax(min(100%,350px),1fr))', $all );
		$this->assertStringContainsString( 'gap:28px', $all );
		$this->assertStringContainsString( 'nth-child(n+3)', $all );
		$min = $this->css( array( 'sgsCardMinWidth' => array( 'desktop' => '350px' ) ) );
		$this->assertStringNotContainsString( 'gap:', $min );
		$this->assertStringNotContainsString( 'nth-child', $min );
	}
}
