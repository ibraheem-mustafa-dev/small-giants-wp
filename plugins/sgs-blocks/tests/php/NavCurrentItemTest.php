<?php
/**
 * "Mark the page's own item" (R104): a page names the menu item it belongs to in its `sgs_nav_current_item` meta, and a menu with
 * `markPageOwnItem` on prints that identifier on its root (`data-sgs-nav-current-key`) and each top-level link prints its own
 * (`data-sgs-nav-key`), so current-page.js can mark the page's item when no link names the page by its own address. A menu
 * without the setting prints neither attribute.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter NavCurrentItemTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class NavCurrentItemTest extends TestCase {

	/**
	 * Run PHP statements with the nav markup helpers and the page-item helpers loaded; whatever they echo is returned.
	 *
	 * @param string $body PHP statements.
	 */
	private function run_child( string $body ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsnc' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/nav-menu-markup.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/nav-current-item.php', true ) . ';'
			. ' $items = array('
			. ' array( "identifier" => "id:11", "url" => "https://example.test/shop/", "label" => "Shop", "has_url" => true, "type" => "page", "object_id" => 11, "badge" => "", "children" => array() ),'
			. ' array( "identifier" => "id:12", "url" => "https://example.test/gifts/", "label" => "Gifts", "has_url" => true, "type" => "page", "object_id" => 12, "badge" => "", "children" => array() ),'
			. ' array( "identifier" => "label:Subscribe", "url" => "https://example.test/product/zookies/?sub=1", "label" => "Subscribe", "has_url" => true, "type" => "custom", "object_id" => 0, "badge" => "", "children" => array() ),'
			. ' );'
			. ' $bar = static function ( array $one ): string { return sgs_nav_bar_menu_render_items( $one, array(), "u", array( "align" => "start", "caret" => true, "close_grace" => 170, "intent_delay" => 80, "open_on" => "hover", "open_on_focus" => false, "label_roll" => "" ), array( "label:Subscribe" ) ); };'
			. ' $drawer = static function ( array $one ): string { return sgs_nav_drawer_menu_render_items( $one, "accordion", "u", array(), "", array(), true, array(), array( "label:Subscribe" ) ); };'
			. $body;
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_each_top_level_bar_link_prints_its_item_identifier(): void {
		$html = $this->run_child( ' echo sgs_nav_keyed_items_html( $items, $bar, "sgs-nav-bar-menu__link" );' );

		$this->assertStringContainsString( '<a data-sgs-nav-key="id:11" class="sgs-nav-bar-menu__link sgs-nav-bar-menu__box" href="https://example.test/shop/"', $html );
		$this->assertStringContainsString( '<a data-sgs-nav-key="id:12" class="sgs-nav-bar-menu__link sgs-nav-bar-menu__box" href="https://example.test/gifts/"', $html );
		$this->assertSame( 2, substr_count( $html, 'data-sgs-nav-key=' ), 'an item rendered as disabled text has no link to key' );
		$this->assertStringContainsString( 'aria-disabled="true"', $html, 'control: the disabled item is in the output' );
	}

	public function test_each_top_level_drawer_link_prints_its_item_identifier(): void {
		$html = $this->run_child( ' echo sgs_nav_keyed_items_html( $items, $drawer, "sgs-nav-drawer-menu__link" );' );

		$this->assertStringContainsString( '<a data-sgs-nav-key="id:11" class="sgs-nav-drawer-menu__link sgs-nav-drawer-menu__box" href="https://example.test/shop/"', $html );
		$this->assertStringContainsString( '<a data-sgs-nav-key="id:12" class="sgs-nav-drawer-menu__link sgs-nav-drawer-menu__box"', $html );
		$this->assertSame( 2, substr_count( $html, 'data-sgs-nav-key=' ) );
	}

	public function test_keyed_output_differs_from_the_plain_render_only_by_the_key_attribute(): void {
		$plain = $this->run_child( ' echo sgs_nav_bar_menu_render_items( $items, array(), "u", array( "align" => "start", "caret" => true, "close_grace" => 170, "intent_delay" => 80, "open_on" => "hover", "open_on_focus" => false, "label_roll" => "" ), array( "label:Subscribe" ) );' );
		$keyed = $this->run_child( ' echo sgs_nav_keyed_items_html( $items, $bar, "sgs-nav-bar-menu__link" );' );

		$this->assertStringNotContainsString( 'data-sgs-nav-key', $plain, 'negative control: the plain render prints no key, so a menu with the setting off is unchanged' );
		$this->assertSame( $plain, preg_replace( '/<a data-sgs-nav-key="[^"]*" class=/', '<a class=', $keyed ) );
	}

	public function test_the_root_prints_the_pages_own_item_only_with_the_setting_on(): void {
		$on  = $this->run_child( ' $GLOBALS["sgs_qa_queried"] = array( "id" => 7 ); $GLOBALS["sgs_qa_post"] = array( "id" => 7, "meta" => array( "sgs_nav_current_item" => " id:12 " ) ); echo json_encode( sgs_nav_current_key_root_attrs( array( "markPageOwnItem" => true ) ) );' );
		$off = $this->run_child( ' $GLOBALS["sgs_qa_queried"] = array( "id" => 7 ); $GLOBALS["sgs_qa_post"] = array( "id" => 7, "meta" => array( "sgs_nav_current_item" => "id:12" ) ); echo json_encode( sgs_nav_current_key_root_attrs( array() ) ), json_encode( sgs_nav_current_key_root_attrs( array( "markPageOwnItem" => false ) ) );' );

		$this->assertSame( '{"data-sgs-nav-current-key":"id:12"}', $on );
		$this->assertSame( '[][]', $off, 'a menu that never turned it on prints nothing, whatever the page says' );
	}

	public function test_a_page_that_names_no_item_prints_no_key(): void {
		$none = $this->run_child( ' $GLOBALS["sgs_qa_queried"] = array( "id" => 7 ); echo json_encode( sgs_nav_current_key_root_attrs( array( "markPageOwnItem" => true ) ) );' );
		$this->assertSame( '[]', $none );
	}

	/**
	 * The two blocks' render.php wire the helpers in, behind the setting. (A whole-block render needs a live menu source, so the
	 * wiring is pinned here and the rendered result is proved by the page check, tests/playwright/nav-current-item.check.mjs, and
	 * the LIVE tests/playwright/fix-R104.check.mjs.)
	 *
	 * @dataProvider block_provider
	 */
	public function test_render_php_keys_items_and_root_only_behind_the_setting( string $slug, string $link_class ): void {
		$php = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/' . $slug . '/render.php' );

		$this->assertMatchesRegularExpression( '/empty\( \$attributes\[\'markPageOwnItem\'\] \)\s*\?/', $php, 'the plain render is the setting-off branch' );
		$this->assertStringContainsString( "'" . $link_class . "'", $php );
		$this->assertStringContainsString( 'sgs_nav_keyed_items_html(', $php );
		$this->assertStringContainsString( 'sgs_nav_current_key_root_attrs( $attributes )', $php );
		$this->assertStringContainsString( "includes/nav-current-item.php", $php );
	}

	/**
	 * The attribute is declared with no default (a default would change every existing instance's scope class).
	 *
	 * @dataProvider block_provider
	 */
	public function test_the_attribute_is_declared_without_a_stored_default( string $slug ): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/' . $slug . '/block.json' ), true );

		$this->assertArrayHasKey( 'markPageOwnItem', $json['attributes'] );
		$this->assertSame( 'boolean', $json['attributes']['markPageOwnItem']['type'] );
		$this->assertArrayNotHasKey( 'default', $json['attributes']['markPageOwnItem'] );
	}

	/**
	 * @return array<string, array{string, string}>
	 */
	public static function block_provider(): array {
		return array(
			'bar'    => array( 'nav-bar-menu', 'sgs-nav-bar-menu__link' ),
			'drawer' => array( 'nav-drawer-menu', 'sgs-nav-drawer-menu__link' ),
		);
	}
}
