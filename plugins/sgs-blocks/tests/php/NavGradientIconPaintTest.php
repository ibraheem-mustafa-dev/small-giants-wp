<?php
/**
 * Behaviour test: the parts of a menu item that are not text keep a solid colour when the words take a text
 * gradient, and `sgsFocusRests` covers the arrow as it covers the link.
 *
 * @package SGS\Blocks
 */

declare( strict_types=1 );

namespace SGS\Blocks\Tests;

use PHPUnit\Framework\TestCase;

final class NavGradientIconPaintTest extends TestCase {

	private const GRADIENT = 'linear-gradient(90deg, #13579b 0%, #9b1357 100%)';

	private const BAR = 'sgs-nav-bar-menu';

	private const DRAWER = 'sgs-nav-drawer-menu';

	/**
	 * Print one menu's CSS in a child process (the include files define functions the PHPUnit process must not load).
	 *
	 * @param string $call  The PHP expression that prints the CSS, given `$attrs`.
	 * @param array  $attrs Block attributes.
	 * @param bool   $rests Whether the block keeps its resting look on keyboard focus.
	 */
	private function emit( string $call, array $attrs, bool $rests = false ): string {
		$root     = dirname( __DIR__, 2 ) . '/';
		$includes = array( 'helpers-responsive.php', 'helpers-typography.php', 'nav-menu-treatments.php', 'sweep-css.php', 'nav-menu-item-border-featured-css.php', 'nav-menu-css.php', 'nav-menu-submenu-link-css.php', 'nav-menu-submenu-css.php', 'nav-menu-trigger-css.php', 'nav-menu-caret-css.php' );
		$script   = tempnam( sys_get_temp_dir(), 'sgsng' );
		file_put_contents(
			$script,
			"<?php
define( 'ABSPATH', " . var_export( $root, true ) . " );
define( 'SGS_BLOCKS_PATH', ABSPATH );
require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
"
			. implode( '', array_map( static fn( string $f ): string => "require_once ABSPATH . 'includes/" . $f . "';\n", $includes ) )
			. 'function sgs_nav_shared_typography_hover_rule( array $a, string $p, string $s, string $c = "", $w = null ): string { return ""; } '
			. ( $rests ? '$GLOBALS["sgs_focus_rests_active"] = true; ' : '' )
			. '$attrs = json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true );
echo ' . $call . ';
'
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$this->assertStringNotContainsString( 'Fatal error', $out );
		return $out;
	}

	private function items( array $attrs, string $bem = self::BAR, bool $rests = false ): string {
		return $this->emit( "sgs_nav_shared_item_state_css( \$attrs, '.u', '" . $bem . "', array(), 'primary' )", $attrs, $rests );
	}

	private function submenu( array $attrs, string $bem = self::DRAWER ): string {
		return $this->emit( "sgs_nav_shared_submenu_css( \$attrs, '.u', 'none', '', '', array(), array(), array(), '" . $bem . "' )", $attrs );
	}

	private function paint_rule( string $bem ): string {
		return '.u :where(.' . $bem . '__box, .' . $bem . '__accordion-summary) span:where([aria-hidden="true"]:has(svg)){color:var(--sgs-nm-solid);}';
	}

	public function test_a_hover_gradient_gives_the_icons_a_solid_hover_and_focus_colour(): void {
		$css = $this->items(
			array(
				'itemColour'              => '#111111',
				'itemColourHoverGradient' => self::GRADIENT,
			)
		);

		$this->assertStringContainsString( $this->paint_rule( self::BAR ), $css );
		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__box:hover{--sgs-nm-solid:#13579b;}', $css );
		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__box:is(:focus-visible, :has(:focus-visible)){--sgs-nm-solid:#13579b;}', $css );
		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__box{--sgs-nm-solid:#111111;}', $css );
	}

	public function test_the_flat_hover_colour_the_client_set_stands_for_the_hover_gradient(): void {
		$css = $this->items(
			array(
				'itemColourHover'         => '#222222',
				'itemColourHoverGradient' => self::GRADIENT,
			)
		);

		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__box:hover{--sgs-nm-solid:#222222;}', $css );
	}

	public function test_a_resting_gradient_covers_rest_current_and_the_drawer_arrow_and_keeps_own_colours(): void {
		$css = $this->items(
			array(
				'itemColourGradient' => self::GRADIENT,
				'itemColourCurrent'  => '#007700',
			),
			self::DRAWER
		);

		$this->assertStringContainsString( $this->paint_rule( self::DRAWER ), $css );
		$this->assertStringContainsString( 'span:where(.sgs-nav-drawer-menu__ornament:has(svg)){color:var(--sgs-ndm-orn-colour,var(--sgs-nm-solid));}', $css );
		$this->assertStringContainsString( '.u .sgs-nav-drawer-menu__box,.u .sgs-nav-drawer-menu__accordion-summary:not(.sgs-nav-drawer-menu__accordion-summary--row){--sgs-nm-solid:#13579b;}', $css );
		$this->assertStringContainsString( '{--sgs-nm-solid:#007700;}', $css );
		$this->assertStringContainsString( 'li :is(a, button, span):where(.sgs-nav-drawer-menu__box){border-color:var(--sgs-nm-solid);}', $css );
	}

	public function test_a_menu_without_a_gradient_publishes_and_paints_nothing(): void {
		$attrs = array(
			'itemColour'        => '#111111',
			'itemColourHover'   => '#222222',
			'itemColourCurrent' => '#333333',
			'submenuColour'     => '#444444',
		);

		$this->assertStringNotContainsString( '--sgs-nm-solid', $this->items( $attrs ) . $this->submenu( $attrs ) );
	}

	public function test_featured_menu_wide_and_sub_item_gradients_each_publish_a_solid_colour(): void {
		$css = $this->items(
			array(
				'featuredColour'         => '',
				'featuredColourGradient' => self::GRADIENT,
			)
		);
		$this->assertStringContainsString( '.u .sgs-nav-bar-menu__item--featured .sgs-nav-bar-menu__box{--sgs-nm-solid:', $css );

		$css = $this->items( array( 'navColourGradient' => self::GRADIENT ) );
		$this->assertStringContainsString( '.u{--sgs-nm-solid:#13579b;}', $css );

		$css = $this->submenu(
			array(
				'submenuColourGradient' => self::GRADIENT,
				'submenuColourCurrent'  => '#007700',
			)
		);
		$this->assertStringContainsString( '.u .sgs-nav-drawer-menu__sublink{--sgs-nm-solid:#13579b;}', $css );
		$this->assertStringContainsString( '.u .sgs-nav-drawer-menu__sublink[aria-current="page"]{--sgs-nm-solid:#007700;}', $css );
	}

	public function test_the_menu_button_icon_keeps_a_solid_colour_under_a_gradient(): void {
		$call = "sgs_nav_bar_menu_trigger_css( \$attrs, '.u', array(), 'text' )";

		$this->assertStringContainsString( '.u :where(.sgs-nav-bar-menu__burger-icon){color:#13579b;}', $this->emit( $call, array( 'burgerColourGradient' => self::GRADIENT ) ) );
		$this->assertStringNotContainsString( '.u :where(.sgs-nav-bar-menu__burger-icon){color', $this->emit( $call, array( 'burgerColour' => '#111111' ) ) );
	}

	public function test_focus_rests_covers_the_drawer_arrow(): void {
		$attrs = array(
			'itemColour'      => '#111111',
			'itemColourHover' => '#222222',
		);
		$arm   = 'accordion-summary:focus-visible';

		$this->assertStringContainsString( $arm, $this->items( $attrs, self::DRAWER ) );
		$this->assertStringNotContainsString( $arm, $this->items( $attrs, self::DRAWER, true ) );
	}

	public function test_focus_rests_keeps_the_arrow_opacity_at_rest_on_the_items_own_focus(): void {
		$call  = "sgs_nav_menu_caret_css( '.u', 'sgs-nav-bar-menu', \$attrs )";
		$attrs = array( 'submenuCaretOpacityHover' => 1 );
		$own   = '.u .sgs-nav-bar-menu__box:is( :focus-visible, :has( :focus-visible ) ) .sgs-nav-bar-menu__caret';

		$this->assertStringContainsString( $own, $this->emit( $call, $attrs ) );
		$rests = $this->emit( $call, $attrs, true );
		$this->assertStringNotContainsString( $own, $rests );
		$this->assertStringContainsString( '[data-sgs-nav-has-focus] ) .sgs-nav-bar-menu__caret', $rests, 'A focus in the dropdown still holds the arrow.' );
	}
}
