<?php
/**
 * Tests: the drawer aside card's tag takes a ground (`drawerCardTagBg`, `drawerCardTagBgGradient`) and a text colour
 * (`drawerCardTagColour`), and every `drawerCardTag*` rule finds the tag by its class, so an aside with no picture (the
 * label is its first child, not its second) is styled too.
 *
 * Runs sgs_mega_panel_drawer_card_tag_css() (includes/mega-panel-drawer-extras-css.php) in a child process.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class MegaPanelDrawerTagPaintTest extends TestCase {

	/**
	 * The tag CSS for these attributes.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function css( array $attributes ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgstg' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' foreach ( glob( ' . var_export( $root . '/includes/helpers-*.php', true ) . ' ) as $f ) { require_once $f; }'
			. ' require_once ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/mega-panel-drawer-extras-css.php', true ) . ';'
			. ' echo sgs_mega_panel_drawer_card_tag_css( ' . var_export( $attributes, true ) . ', ".aside" );';
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_the_tag_ground_and_colour_print_on_the_tag_layer(): void {
		$css = $this->css(
			array(
				'drawerCardTagBg'     => '#E7D768',
				'drawerCardTagColour' => '#2C3E50',
			)
		);
		$this->assertStringContainsString( '.aside .wp-block-sgs-label{color:#2C3E50;}', $css );
		$this->assertMatchesRegularExpression( '/\.aside \.wp-block-sgs-label::after\{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background-color:#E7D768;\}/', $css );
		$this->assertMatchesRegularExpression( '/:where\([^{]*\.aside \.wp-block-sgs-label\)\{position:relative;isolation:isolate;\}/', $css, 'the positioned box the layer needs, at no specificity, so a tag laid over the picture keeps its absolute position' );
	}

	public function test_a_gradient_wins_over_the_flat_ground(): void {
		$css = $this->css(
			array(
				'drawerCardTagBg'         => '#E7D768',
				'drawerCardTagBgGradient' => 'linear-gradient(90deg,#fff,#000)',
			)
		);
		$this->assertStringContainsString( 'background-image:linear-gradient(90deg,#fff,#000);', $css );
		$this->assertStringNotContainsString( 'background-color:#E7D768', $css );
	}

	public function test_the_tag_is_found_by_its_class_not_by_its_slot(): void {
		$css = $this->css(
			array(
				'drawerCardTagPadding'      => array(
					'top'    => '6px',
					'right'  => '12px',
					'bottom' => '6px',
					'left'   => '12px',
				),
				'drawerCardTagFontSize'     => 12,
				'drawerCardTagFontSizeUnit' => 'px',
			)
		);
		$this->assertMatchesRegularExpression( '/\.aside \.wp-block-sgs-label\{[^}]*padding-top:6px/', $css, 'an aside with no picture has the label as its first child' );
		$this->assertMatchesRegularExpression( '/\.aside \.wp-block-sgs-label[^{]*\{[^}]*font-size:12px/', $css );
		$this->assertMatchesRegularExpression( '/:nth-child\(2\)[^{]*\)\.wp-block-sgs-label,/', $css, 'a tag at slot 2 keeps the slot form (the label as the slot), the specificity the layout rules compete with' );
		$this->assertMatchesRegularExpression( '/:nth-child\(2\)[^{]*\) \.wp-block-sgs-label[,{]/', $css, 'and the slot form with the label inside the slot' );
	}

	public function test_unset_prints_nothing_for_the_new_settings(): void {
		$css = $this->css( array() );
		$this->assertStringNotContainsString( '::after', $css );
		$this->assertStringNotContainsString( 'color:', $css );
		$this->assertSame( '', $css );
	}

	public function test_an_unsafe_colour_prints_nothing(): void {
		$css = $this->css(
			array(
				'drawerCardTagColour' => 'red;}body{x:y',
				'drawerCardTagBg'     => 'red;}body{x:y',
			)
		);
		$this->assertStringNotContainsString( 'body{', $css );
	}
}
