<?php
/**
 * Tests: SGS > Shop settings registers under the SGS menu, saves and sanitises `sgs_shop_hide_zero_decimals`, refuses
 * without the capability, and the price filters read the option; `sgs_shop_separate_bag_lines` gives each added or
 * re-ordered item its own bag line; Shop wording and Add-on prices sit in the SGS menu too.
 *
 * Runs the real classes against recording WordPress doubles in a fresh process (tests/php/stubs/shop-settings-admin-runner.php),
 * so no other test's function stubs can change what is recorded. The save itself is WordPress's own `options.php`: it
 * checks the nonce `settings_fields()` prints and the capability the `option_page_capability_<group>` filter names, so
 * these tests pin both of those inputs.
 *
 * Run with:
 *   vendor/bin/phpunit --filter ShopSettingsAdminTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class ShopSettingsAdminTest extends TestCase {

	/** @return array<string,mixed> */
	private function run_scenario( string $scenario, array $state = array() ): array {
		$runner = __DIR__ . '/stubs/shop-settings-admin-runner.php';
		putenv( 'SGS_T_STATE=' . json_encode( array( 'scenario' => $scenario ) + $state, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $runner ) . ' 2>&1' );
		} finally {
			putenv( 'SGS_T_STATE' );
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'runner did not return JSON: ' . $out );
		return $decoded;
	}

	public function test_the_page_registers_under_the_sgs_menu_for_shop_managers(): void {
		$r    = $this->run_scenario( 'register' );
		$menu = $r['out']['menuSlug'];
		$this->assertSame( 'sgs', $menu );

		$mine = array_values( array_filter( $r['submenus'], fn( $s ) => 'sgs-shop-settings' === $s['slug'] ) );
		$this->assertCount( 1, $mine );
		$this->assertSame( $menu, $mine[0]['parent'] );
		$this->assertSame( 'manage_woocommerce', $mine[0]['cap'] );
		$this->assertSame( 'Shop settings', $mine[0]['menu_title'] );
		$this->assertSame( 'render_page', $mine[0]['callback'] );
	}

	public function test_shop_wording_and_add_on_prices_moved_to_the_sgs_menu_with_their_slugs_unchanged(): void {
		$r = $this->run_scenario( 'register' );
		$by_slug = array();
		foreach ( $r['submenus'] as $s ) {
			$by_slug[ $s['slug'] ] = $s;
		}
		foreach ( array( 'sgs-shop-wording', 'sgs-addon-price-list' ) as $slug ) {
			$this->assertArrayHasKey( $slug, $by_slug, "$slug is registered" );
			$this->assertSame( 'sgs', $by_slug[ $slug ]['parent'], "$slug sits under the SGS menu, not WooCommerce" );
			$this->assertSame( 'manage_woocommerce', $by_slug[ $slug ]['cap'] );
		}
		$this->assertNotContains( 'woocommerce', array_column( $r['submenus'], 'parent' ) );
	}

	public function test_the_option_is_registered_with_its_sanitiser_and_the_group_demands_manage_woocommerce(): void {
		$r = $this->run_scenario( 'register' );
		$this->assertSame( array( 'sgs_shop_hide_zero_decimals', 'sgs_shop_separate_bag_lines' ), array_column( $r['settings'], 'option' ) );
		$this->assertSame( array( 'sgs_shop_settings' ), array_unique( array_column( $r['settings'], 'group' ) ) );
		$this->assertSame( array( 'sanitise_flag' ), array_unique( array_column( $r['settings'], 'sanitize' ) ) );
		// options.php checks this capability before it saves the group (WordPress asks manage_options otherwise).
		$this->assertContains( 'option_page_capability_sgs_shop_settings', $r['out']['hookTags'] );
		$this->assertSame( 'manage_woocommerce', $r['out']['capFilter'] );
	}

	public function test_the_checkbox_value_is_sanitised_to_one_or_nothing(): void {
		$r = $this->run_scenario( 'sanitise' );
		foreach ( array( '"1"', '"on"', '"yes"', '1', 'true' ) as $on ) {
			$this->assertSame( '1', $r['out'][ $on ], "$on saves on" );
		}
		foreach ( array( '"0"', '""', '"false"', '"no"', '"off"', 'null' ) as $off ) {
			$this->assertSame( '', $r['out'][ $off ], "$off saves off" );
		}
		$this->assertSame( '', $r['out']['["x"]'], 'an array is not a checkbox value' );
	}

	public function test_the_page_prints_the_nonce_group_and_a_checkbox_that_shows_the_stored_value(): void {
		$off = $this->run_scenario( 'page', array( 'can' => true, 'option' => '' ) );
		$this->assertContains( 'sgs_shop_settings', $off['fields'], 'settings_fields() prints the group nonce' );
		$this->assertStringContainsString( 'action="options.php"', $off['out']['html'] );
		$this->assertStringContainsString( '<!--nonce:sgs_shop_settings-options-->', $off['out']['html'] );
		$this->assertStringContainsString( 'name="sgs_shop_hide_zero_decimals" value="1"', $off['out']['html'] );
		$this->assertStringNotContainsString( ' checked', $off['out']['html'] );

		$on = $this->run_scenario( 'page', array( 'can' => true, 'option' => '1' ) );
		$this->assertStringContainsString( ' checked', $on['out']['html'] );
	}

	public function test_the_page_refuses_a_user_without_the_capability(): void {
		$r = $this->run_scenario( 'page', array( 'can' => false, 'option' => '1' ) );
		$this->assertContains( 'manage_woocommerce', $r['cap_asked'] );
		$this->assertSame( 403, $r['died']['response'] );
		$this->assertSame( '', $r['out']['html'], 'nothing of the form is printed' );
		$this->assertSame( array(), $r['fields'], 'no nonce is printed' );
	}

	public function test_both_price_filters_read_the_option(): void {
		$off = $this->run_scenario( 'filters', array( 'option' => false ) );
		$this->assertSame( array( 'sgs_price_trim_zeros' => false, 'sgs_saving_trim_zeros' => false ), $off['out'] );
		$on = $this->run_scenario( 'filters', array( 'option' => '1' ) );
		$this->assertSame( array( 'sgs_price_trim_zeros' => true, 'sgs_saving_trim_zeros' => true ), $on['out'] );
	}

	public function test_the_price_formatter_drops_the_pennies_only_when_the_option_is_on(): void {
		$on = $this->run_scenario( 'formatter', array( 'option' => '1' ) )['out'];
		$this->assertTrue( $on['enabled'] );
		$this->assertTrue( $on['applies'] );
		$this->assertTrue( $on['wcTrim'], 'WooCommerce trims ".00" from whole-pound prices' );
		$this->assertSame( array( 'sgs-trim-zeros' ), $on['bodyClass'], 'the browser-side prices follow the same switch' );
		$this->assertTrue( $on['saving'] );

		$off = $this->run_scenario( 'formatter', array( 'option' => false ) )['out'];
		$this->assertFalse( $off['enabled'] );
		$this->assertFalse( $off['applies'] );
		$this->assertFalse( $off['wcTrim'] );
		$this->assertSame( array(), $off['bodyClass'] );
		$this->assertFalse( $off['saving'] );
	}

	public function test_the_separate_lines_checkbox_shows_its_own_stored_value(): void {
		$html = $this->run_scenario( 'page', array( 'can' => true, 'option' => '', 'lines' => '1' ) )['out']['html'];
		$this->assertMatchesRegularExpression( '/name="sgs_shop_separate_bag_lines" value="1"[^>]* checked/', $html );
		$this->assertDoesNotMatchRegularExpression( '/name="sgs_shop_hide_zero_decimals"[^>]* checked/', $html );
	}

	public function test_each_add_and_each_reordered_line_is_its_own_line_only_when_the_switch_is_on(): void {
		$off = $this->run_scenario( 'lines' )['out'];
		$this->assertSame( array( 'sgs_picks' => 'a' ), $off['first'], 'off by default: WooCommerce merges matching items' );
		$this->assertSame( array(), $off['again1'] );

		$on = $this->run_scenario( 'lines', array( 'lines' => '1' ) )['out'];
		$this->assertSame( 'a', $on['first']['sgs_picks'], 'the item keeps its own data' );
		$this->assertNotSame( $on['first'], $on['second'], 'the same item added twice never matches' );
		$this->assertNotSame( $on['again1'], $on['again2'], 'two matching lines of a repeated order both survive' );
		foreach ( array( 'single', 'singleV', 'again7' ) as $one ) {
			$this->assertSame( array(), $on[ $one ], 'a product sold one per order keeps the match that refuses a second one' );
		}
	}

	public function test_no_theme_mod_reader_or_customizer_registration_is_left_for_the_setting(): void {
		$theme = dirname( __DIR__, 4 ) . '/theme/sgs-theme/inc';
		foreach ( glob( $theme . '/*.php' ) as $file ) {
			$this->assertStringNotContainsString( 'sgs_shop_hide_zero_decimals', (string) file_get_contents( $file ), basename( $file ) );
		}
	}
}
