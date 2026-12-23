<?php
/**
 * The nav bar's menu button border and the submenu panel border paint their Hover colour (border Task 4 part E: both
 * attributes were declared with an editor row missing or no front-end reader).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavBorderHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class NavBorderHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BOX = array(
		'top'    => '2px',
		'right'  => '2px',
		'bottom' => '2px',
		'left'   => '2px',
	);

	/**
	 * Run an emitter in a child process (the include files define functions the PHPUnit process must not load) and
	 * return the CSS it prints.
	 *
	 * @param string|string[] $include The includes file or files to load.
	 * @param string $call    The PHP expression that prints the CSS, given `$attrs` as the decoded attributes.
	 * @param array  $attrs   Block attributes.
	 */
	private function emit( $include, string $call, array $attrs, string $pre = '' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsnh' );
		file_put_contents(
			$script,
			"<?php
define( 'ABSPATH', " . var_export( $root, true ) . " );
define( 'SGS_BLOCKS_PATH', ABSPATH );
"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
"
			. implode( '', array_map( static fn( string $f ): string => "require_once ABSPATH . 'includes/" . $f . "';
", (array) $include ) )
			. $pre . '$attrs = json_decode( ' . var_export( json_encode( $attrs ), true ) . ", true );
echo " . $call . ";
"
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		return $out;
	}

	private function burger( array $attrs ): string {
		return $this->emit( 'nav-menu-trigger-css.php', "sgs_nav_bar_menu_trigger_css( \$attrs, '.u', array(), 'text' )", $attrs );
	}

	private function submenu( string $bem_root, array $attrs ): string {
		return $this->emit( array( 'helpers-responsive.php', 'helpers-typography.php', 'nav-menu-treatments.php', 'sweep-css.php', 'nav-menu-css.php', 'nav-menu-submenu-link-css.php', 'nav-menu-submenu-css.php' ), "sgs_nav_shared_submenu_css( \$attrs, '.u', 'none', '', '', array(), array(), array(), '" . $bem_root . "' )", $attrs, 'function sgs_nav_shared_typography_hover_rule( array $a, string $p, string $s, string $c = "" ): string { return ""; } ' );
	}

	public function test_the_menu_button_border_has_a_hover_colour(): void {
		$css = $this->burger(
			array(
				'burgerBorderWidth'       => self::BOX,
				'burgerBorderColour'      => '#112233',
				'burgerBorderColourHover' => '#445566',
			)
		);
		$this->assertMatchesRegularExpression( '/sgs-nav-bar-menu__burger[^{}]*:hover[^{}]*\{[^}]*border-color:#445566/', $css );
		$this->assertMatchesRegularExpression( '/sgs-nav-bar-menu__burger[^{}]*:focus-visible[^{}]*\{[^}]*border-color:#445566/', $css );
	}

	public function test_the_menu_button_border_prints_no_hover_rule_when_unset(): void {
		$css = $this->burger(
			array(
				'burgerBorderWidth'  => self::BOX,
				'burgerBorderColour' => '#112233',
			)
		);
		$this->assertStringContainsString( 'border-color:#112233', $css, 'positive control: the resting border printed' );
		$this->assertDoesNotMatchRegularExpression( '/sgs-nav-bar-menu__burger[^{}]*:hover[^{}]*\{[^}]*border-color/', $css );
	}

	public function test_the_submenu_panel_border_has_a_hover_colour(): void {
		foreach ( array( 'sgs-nav-bar-menu', 'sgs-nav-drawer-menu' ) as $root ) {
			$css = $this->submenu(
				$root,
				array(
					'submenuBorderColour'      => '#112233',
					'submenuBorderColourHover' => '#445566',
				)
			);
			$this->assertMatchesRegularExpression( '/' . preg_quote( $root . '__submenu', '/' ) . '[^{}]*:hover[^{}]*\{[^}]*#445566/', $css, $root . ' prints the panel hover colour' );
		}
	}

	public function test_the_submenu_panel_border_prints_no_hover_rule_when_unset(): void {
		$css = $this->submenu( 'sgs-nav-bar-menu', array( 'submenuBorderColour' => '#112233' ) );
		$this->assertStringContainsString( '#112233', $css, 'positive control: the resting border printed' );
		$this->assertDoesNotMatchRegularExpression( '/sgs-nav-bar-menu__submenu[^{}]*:hover[^{}]*\{/', $css );
	}
}
