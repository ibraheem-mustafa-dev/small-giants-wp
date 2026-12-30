<?php
/**
 * A shop can move one chosen attribute into a basket line's name, in its own words (wording options `nameAttribute` and
 * `nameFormat`): "Zookies · 20 pack" with "Classic oat · Milk choc" under it. The basket drawer, cart and checkout read it
 * from the Store API response, the classic templates from `woocommerce_cart_item_name`, and the purchased line carries it.
 *
 * Run with: php vendor/bin/phpunit --filter CartLineNameTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartLineNameTest extends TestCase {

	/**
	 * Run PHP in a child process with the summary loaded and this wording saved; the body ends in `$out = ...;`.
	 *
	 * @param array<string, mixed> $wording Saved shop wording.
	 * @param string               $body    PHP statements.
	 * @return mixed
	 */
	private function run_php( array $wording, string $body ) {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsname' );
		$code   = '<?php namespace SGS\Blocks { class Addon_Price_List_Cart { const LINES_KEY = "sgs_addons"; } class Flow_Fields_Cart { const KEY = "sgs_flow"; } }'
			. ' namespace { define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' function get_option( $n, $d = false ) { return "sgs_cart_line_summary" === $n ? ' . var_export( $wording, true ) . ' : $d; }'
			. ' function taxonomy_exists( $t ) { return false; }'
			. ' function wc_attribute_label( $n ) { return ucfirst( str_replace( array( "pa_", "-" ), array( "", " " ), (string) $n ) ); }'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/cart-line-summary/wording.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/cart-line-summary/functions.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/cart-line-summary/class-cart-line-summary-cart.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/cart-line-summary/class-cart-line-summary-store-api.php', true ) . ';'
			. ' class Product { public function get_title() { return "Zookies"; } public function get_name() { return "Zookies - 20"; } }'
			. ' ' . $body . ' echo "#JSON#" . json_encode( $out ); }';
		file_put_contents( $script, $code );
		try {
			$printed = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $printed, (int) strpos( $printed, '#JSON#' ) + 6 ), true );
		$this->assertNotNull( $decoded, 'the child process did not return JSON: ' . $printed );
		return $decoded;
	}

	private const PACK = array(
		'nameAttribute' => 'pa_pack-size',
		'nameFormat'    => '{name} · {value} pack',
		'labelFormat'   => 'values',
	);

	private const ITEM = '$item = array( "data" => new Product(), "variation" => array( "attribute_pa_pack-size" => "20", "attribute_pa_base" => "Oat", "attribute_pa_chip" => "Milk choc" ) );';

	/** The reshaped Store API cart for one line with these variation rows, as the response filter leaves it. */
	private function response( array $wording, string $variation, int $passes = 1 ): array {
		return $this->run_php(
			$wording,
			'$item = array( "variation" => ' . $variation . ' ); $value = \SGS\Blocks\sgs_cart_line_summary_name_part( $item );'
			. ' $row = array( "name" => "Zookies", "variation" => array() );'
			. ' foreach ( $item["variation"] as $k => $v ) { $row["variation"][] = array( "raw_attribute" => $k, "attribute" => wc_attribute_label( str_replace( "attribute_", "", $k ) ), "value" => $v ); }'
			. ' $row["extensions"] = (object) array( "sgs" => array( "lineSummary" => \SGS\Blocks\sgs_cart_line_summary_for_cart_item( $item ), "nameValue" => $value["value"] ?? "", "nameAttribute" => $value["key"] ?? "" ) );'
			. ' $response = new class( array( "items" => array( $row ) ) ) { public $d; public function __construct( $d ) { $this->d = $d; } public function get_data() { return $this->d; } public function set_data( $d ) { $this->d = $d; } };'
			. ' $request = new class { public function get_route() { return "/wc/store/v1/cart"; } };'
			. ' for ( $i = 0; $i < ' . $passes . '; $i++ ) { \SGS\Blocks\Cart_Line_Summary_Store_API::filter_response( $response, null, $request ); }'
			. ' $out = $response->d["items"][0];'
		);
	}

	public function test_the_pack_moves_into_the_name_and_out_of_the_details_line(): void {
		$out = $this->run_php( self::PACK, self::ITEM . ' $out = \SGS\Blocks\sgs_cart_line_summary_for_cart_item( $item );' );
		$this->assertSame( array( 'Oat · Milk choc' ), $out );
		$line = $this->response( self::PACK, 'array( "attribute_pa_pack-size" => "20", "attribute_pa_base" => "Oat" )', 2 );
		$this->assertSame( 'Zookies · 20 pack', $line['name'], 'named once, however often the response is filtered' );
		$this->assertSame( array(), $line['variation'] );
	}

	public function test_another_shops_attribute_and_wording(): void {
		$line = $this->response( array( 'nameAttribute' => 'Volume', 'nameFormat' => '{name} ({value})' ), 'array( "attribute_volume" => "500ml" )' );
		$this->assertSame( 'Zookies (500ml)', $line['name'] );
		$this->assertSame( array(), $line['variation'], 'the only attribute moved, so no details row is left to repeat it' );
	}

	public function test_a_line_without_the_attribute_keeps_its_name_and_details(): void {
		$line = $this->response( self::PACK, 'array( "attribute_pa_base" => "Oat" )' );
		$this->assertSame( 'Zookies', $line['name'] );
		$this->assertSame( array( 'Oat' ), $line['extensions']['sgs']['lineSummary'] );
	}

	public function test_off_by_default(): void {
		$out = $this->run_php( array(), self::ITEM . ' $out = array( \SGS\Blocks\sgs_cart_line_summary_for_cart_item( $item ), \SGS\Blocks\sgs_cart_line_summary_name_part( $item ) );' );
		$this->assertSame( array( array( 'Pack size: 20 · Base: Oat · Chip: Milk choc' ), null ), $out );
	}

	public function test_wording_without_the_name_placeholder_follows_the_name(): void {
		$line = $this->response( array( 'nameAttribute' => 'pack-size', 'nameFormat' => '{value} pack' ), 'array( "attribute_pa_pack-size" => "<b>6</b>" )' );
		$this->assertSame( 'Zookies · 6 pack', $line['name'], 'a bare taxonomy name matches, and markup in a value is stripped' );
	}

	public function test_the_classic_templates_name_the_line_the_same_way(): void {
		$out = $this->run_php( self::PACK, self::ITEM . ' $out = array( \SGS\Blocks\Cart_Line_Summary_Cart::cart_item_name( "<a href=\"/p\">Zookies - 20</a>", $item ), \SGS\Blocks\Cart_Line_Summary_Cart::cart_item_name( "Trio", array() ) );' );
		$this->assertSame( array( '<a href="/p">Zookies · 20 pack</a>', 'Trio' ), $out );
	}

	public function test_the_purchased_line_keeps_the_name_and_drops_the_row(): void {
		$body = ' class WC_Order { } class WC_Order_Item { } class WC_Order_Item_Product extends WC_Order_Item { public $name = "Zookies - 20"; public $meta = array(); public function set_name( $n ) { $this->name = $n; } public function get_name() { return $this->name; }'
			. ' public function add_meta_data( $k, $v, $u = false ) { $this->meta[ $k ] = $v; } public function get_meta( $k, $s = true ) { return $this->meta[ $k ] ?? ""; }'
			. ' public function get_formatted_meta_data() { return array( (object) array( "key" => "pa_pack-size", "display_key" => "Pack size", "display_value" => "20" ) ); } }'
			. ' $item = array( "data" => new Product(), "variation" => array( "attribute_pa_pack-size" => "20" ) ); $line = new WC_Order_Item_Product();'
			. ' \SGS\Blocks\Cart_Line_Summary_Cart::copy_to_order_line_item( $line, "k", $item, new WC_Order() );'
			. ' $out = array( $line->name, \SGS\Blocks\Cart_Line_Summary_Cart::display_item_meta( "Pack size: 20", $line, array( "before" => "", "after" => "" ) ) );';
		$this->assertSame( array( 'Zookies · 20 pack', '' ), $this->run_php( self::PACK, $body ) );
		$this->assertSame( array( 'Zookies - 20', 'Pack size: 20' ), $this->run_php( array(), $body ), 'unset leaves the order as WooCommerce writes it' );
	}

	public function test_the_purchased_line_saves_the_accepted_picks(): void {
		$body = ' class WC_Order { } class WC_Order_Item { } class WC_Order_Item_Product extends WC_Order_Item { public $meta = array(); public function set_name( $n ) { }'
			. ' public function add_meta_data( $k, $v, $u = false ) { $this->meta[ $k ] = $v; } }'
			. ' $line = new WC_Order_Item_Product();'
			. ' \SGS\Blocks\Cart_Line_Summary_Cart::copy_to_order_line_item( $line, "k", array( "data" => new Product(), "sgs_picks" => array( "pa_flavour" => array( "lemon" => 6, "plum" => 14 ) ) ), new WC_Order() );'
			. ' $out = $line->meta;';
		$this->assertSame( array( '_sgs_picks' => array( 'pa_flavour' => array( 'lemon' => 6, 'plum' => 14 ) ) ), $this->run_php( array(), $body ), 'saved under a hidden key, on a line with no summary too' );
	}

	public function test_the_wording_stores_the_two_new_keys_as_plain_text(): void {
		$out = $this->run_php( array(), '$out = \SGS\Blocks\sgs_cart_line_summary_wording_normalise( array( "nameAttribute" => "Pack Size", "nameFormat" => "{name} · {value} pack<script>" ) );' );
		$this->assertSame( 'pack-size', $out['nameAttribute'] );
		$this->assertSame( '{name} · {value} pack', $out['nameFormat'] );
	}
}
