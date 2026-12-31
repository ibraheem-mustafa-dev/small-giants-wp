<?php
/**
 * Tests: a product text that changes with the choice follows it (a list's line and the description), and a product whose
 * variations save nothing per variation prints exactly the parent's text, unmarked.
 * The classes run in a child PHP process on stand-in WordPress and WooCommerce functions.
 *
 * Run with: vendor/bin/phpunit --filter ProductPerVariationTextTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class ProductPerVariationTextTest extends TestCase {

	/** A two-size product (variations 21, the default, and 22) read through the binding a list's line and a text block use. */
	private function read( array $meta, array $descriptions ): array {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgspv' );
		$code   = <<<'CHILD'
define( 'ABSPATH', __DIR__ . '/' );
function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
function esc_html( $t ) { return htmlspecialchars( (string) $t, ENT_QUOTES ); }
function esc_attr( $t ) { return htmlspecialchars( (string) $t, ENT_QUOTES ); }
function wp_kses_post( $t ) { return preg_replace( '#<script.*?</script>#s', '', (string) $t ); }
function absint( $n ) { return abs( (int) $n ); }
function add_action() {}
function add_filter() {}
function apply_filters( $h, $v ) { return $v; }
function update_meta_cache() {}
function metadata_exists( $type, $id, $key ) { return isset( $GLOBALS['meta'][ $id ][ $key ] ); }
function get_post_meta( $id, $key, $single = false ) { return $GLOBALS['meta'][ $id ][ $key ] ?? ''; }
function sgs_product_field_meta_allowed( $k ) { return true; }
function sgs_is_frontend_render() { return true; }
function wp_enqueue_script_module() {}
function sgs_collect_css() {}
class WP_Block { public $context = array(); public function __construct( public string $name ) {} }
class Stand_In_Product {
	public function __construct( private int $id, private string $description, private string $short ) {}
	public function get_id() { return $this->id; }
	public function get_description() { return $this->description; }
	public function get_short_description() { return $this->short; }
	public function get_sku() { return 'ONE-CODE'; }
}
function wc_get_product( $id ) {
	return 10 === (int) $id ? new Stand_In_Product( 10, 'The long words.', 'Measures 58mm.' ) : new Stand_In_Product( (int) $id, $GLOBALS['descriptions'][ $id ] ?? '', '' );
}
CHILD;
		file_put_contents(
			$script,
			'<?php ' . $code
			. '$GLOBALS["meta"] = ' . var_export( $meta, true ) . ';'
			. '$GLOBALS["descriptions"] = ' . var_export( $descriptions, true ) . ';'
			. 'require ' . var_export( $root . '/includes/class-product-bindings.php', true ) . ';'
			. 'require_once ' . var_export( $root . '/includes/class-product-field-variations.php', true ) . ';'
			. '$m = new ReflectionProperty( \SGS\Blocks\Product_Field_Variations::class, "manifests" );'
			. '$m->setValue( null, array( 10 => array( "defaultKey" => "m", "combos" => array( "m" => array( "variationId" => 21 ), "s" => array( "variationId" => 22 ) ), "axes" => array(), "defaultAxes" => array() ) ) );'
			. '$say = fn( $block, $key ) => \SGS\Blocks\Product_Bindings::get_value( array( "key" => $key, "product_id" => 10 ), new WP_Block( $block ), "text" );'
			. '$out = array( "line" => $say( "sgs/icon-list", "meta._sgs_pt_1" ), "code" => $say( "sgs/icon-list", "sku" ), "short" => $say( "sgs/text", "short_description" ) );'
			. '$out["published"] = \SGS\Blocks\Product_Field_Variations::module_data( array() )["sources"]["sgs-product/field"]["10"]["values"] ?? array();'
			. 'echo json_encode( $out );'
		);
		try {
			$printed = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
		$read = json_decode( $printed, true );
		$this->assertIsArray( $read, $printed );
		return $read;
	}

	private const SAME = array( 10 => array( '_sgs_pt_1' => 'Pilot shape' ) );

	public function test_a_product_that_saves_nothing_per_variation_prints_the_parents_words_unmarked(): void {
		$read = $this->read( self::SAME, array() );
		$this->assertSame( 'Pilot shape', $read['line'] );
		$this->assertSame( 'ONE-CODE', $read['code'], 'a code every variation shares is not marked in a list' );
		$this->assertSame( 'Measures 58mm.', $read['short'] );
		$this->assertSame( array(), $read['published'] );
	}

	public function test_a_lists_line_that_differs_by_variation_follows_the_choice(): void {
		$read = $this->read( self::SAME + array( 21 => array( '_sgs_pt_1' => 'Pilot shape in Gold' ), 22 => array( '_sgs_pt_1' => 'Pilot shape in Black' ) ), array() );
		$this->assertStringContainsString( 'data-sgs-bound-key="meta._sgs_pt_1">Pilot shape in Gold</span>', $read['line'] );
		$this->assertSame( 'Pilot shape in Black', $read['published']['22']['meta._sgs_pt_1'] );
	}

	public function test_the_description_is_the_chosen_variations_where_one_saves_one(): void {
		$read = $this->read( self::SAME, array( 22 => 'Measures 55mm.<script>x()</script>' ) );
		$this->assertStringContainsString( 'data-sgs-bound-key="short_description">Measures 58mm.</span>', $read['short'], 'the default variation saves none, so the parent\'s words stand' );
		$this->assertSame( 'Measures 55mm.', $read['published']['22']['short_description'] );
		$this->assertSame( 'Measures 58mm.', $read['published']['21']['short_description'] );
	}
}
