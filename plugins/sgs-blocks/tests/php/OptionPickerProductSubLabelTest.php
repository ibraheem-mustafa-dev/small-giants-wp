<?php
/**
 * sgs/option-picker: the second line under each option read from the product's own meta (`subLabelSource` = `product-meta`),
 * found by the option's own slug, and the term-meta route left as it was.
 *
 * Runs the real render.php through the QA harness with its opt-in `--wc-attributes` lookups over a `pa_size` taxonomy.
 *
 * Run with: vendor/bin/phpunit --filter OptionPickerProductSubLabelTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class OptionPickerProductSubLabelTest extends TestCase {

	private const TAXONOMIES = array(
		'pa_size' => array(
			'label'        => 'Size',
			'object_types' => array( 'product' ),
			'terms'        => array(
				array( 'term_id' => 11, 'slug' => 's', 'name' => 'S', 'meta' => array( '_k_measure' => 'term S' ) ),
				array( 'term_id' => 12, 'slug' => 'm', 'name' => 'M', 'meta' => array( '_k_measure' => 'term M' ) ),
				array( 'term_id' => 13, 'slug' => 'large-xl', 'name' => 'Large XL', 'meta' => array() ),
			),
		),
	);

	/** Items in a shuffled order, so a position-keyed read would put the wrong caption on a letter. */
	private const ITEMS = array(
		array( 'key' => 'large-xl', 'label' => 'Large XL' ),
		array( 'key' => 's', 'label' => 'S' ),
		array( 'key' => 'm', 'label' => 'M' ),
	);

	/**
	 * @param array<string,mixed> $attrs   Picker attributes (optionItems and typeKey are added).
	 * @param array<string,mixed> $meta    Meta of the product with ID 77.
	 * @param int                 $post_id The block context's post.
	 */
	private function render( array $attrs, array $meta, int $post_id = 77 ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$files   = array();
		$write   = static function ( string $name, $data ) use ( &$files ): string {
			$f = tempnam( sys_get_temp_dir(), 'sgsop' );
			file_put_contents( $f, json_encode( $data, JSON_THROW_ON_ERROR ) );
			$files[ $name ] = $f;
			return $f;
		};
		try {
			$cmd = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/option-picker --wc-attributes'
				. ' --attrs-file ' . escapeshellarg( $write( 'attrs', (object) array_merge( array( 'optionItems' => self::ITEMS, 'typeKey' => 'pa_size' ), $attrs ) ) )
				. ' --context-file ' . escapeshellarg( $write( 'context', (object) array( 'postId' => $post_id ) ) )
				. ' --taxonomies-file ' . escapeshellarg( $write( 'tax', self::TAXONOMIES ) )
				. ' --post-file ' . escapeshellarg( $write( 'post', array( 'ID' => 77, 'post_type' => 'product', 'meta' => $meta ) ) ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			foreach ( $files as $f ) {
				@unlink( $f );
			}
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	/** The second line printed under each option: label => caption ('' when none). */
	private static function captions( string $html ): array {
		preg_match_all( '#pill-label">([^<]*)</span>(?:<span class="sgs-option-picker__sub-label">([^<]*)</span>)?#', $html, $m, PREG_SET_ORDER );
		return array_column( array_map( static fn( $x ) => array( $x[1], $x[2] ?? '' ), $m ), 1, 0 );
	}

	private const META = array(
		'_sgs_opt_size_s_caption'        => '55□14 130',
		'_sgs_opt_size_m_caption'        => '58□14 135',
		'_sgs_opt_size_large_xl_caption' => '61□14 140',
	);

	public function test_each_option_takes_the_caption_keyed_by_its_own_slug_whatever_its_place_in_the_list(): void {
		$html = $this->render( array( 'subLabelSource' => 'product-meta' ), self::META );
		$this->assertSame( array( 'Large XL' => '61□14 140', 'S' => '55□14 130', 'M' => '58□14 135' ), self::captions( $html ) );
	}

	public function test_an_option_with_no_caption_prints_no_second_line_and_another_product_reads_its_own(): void {
		$html = $this->render( array( 'subLabelSource' => 'product-meta' ), array( '_sgs_opt_size_s_caption' => '52□18 140' ) );
		$this->assertSame( array( 'Large XL' => '', 'S' => '52□18 140', 'M' => '' ), self::captions( $html ) );
		$this->assertSame( 1, substr_count( $html, 'sgs-option-picker__sub-label' ) );
		$other = $this->render( array( 'subLabelSource' => 'product-meta' ), self::META, 78 );
		$this->assertSame( 0, substr_count( $other, 'sgs-option-picker__sub-label' ), 'product 78 holds no captions: the context post decides, not a shop-wide value' );
	}

	public function test_unset_source_ignores_the_products_captions_and_the_term_meta_route_is_unchanged(): void {
		$off = $this->render( array(), self::META );
		$this->assertSame( 0, substr_count( $off, 'sgs-option-picker__sub-label' ), 'unset: the product meta is not read' );
		$terms = $this->render( array( 'subLabelMetaKey' => '_k_measure' ), self::META );
		$this->assertSame( array( 'Large XL' => '', 'S' => 'term S', 'M' => 'term M' ), self::captions( $terms ), 'the term-meta route still reads the term' );
		$explicit = $this->render( array( 'subLabelMetaKey' => '_k_measure', 'subLabelSource' => 'term-meta' ), self::META );
		$scope = static fn( string $html ): string => (string) preg_replace( '/sgs-op-[0-9a-f]{8}/', 'sgs-op-X', $html );
		$this->assertSame( $scope( $terms ), $scope( $explicit ), 'term-meta named explicitly renders as unset does (the scope id hashes the attributes, so it is set aside)' );
		$from_product = $this->render( array( 'subLabelMetaKey' => '_k_measure', 'subLabelSource' => 'product-meta' ), self::META );
		$this->assertStringNotContainsString( 'term S', $from_product, 'the product source does not also read the term' );
	}

	public function test_the_key_is_built_from_the_attribute_and_option_slugs(): void {
		require_once dirname( __DIR__, 2 ) . '/src/blocks/option-picker/sub-label-support.php';
		$this->assertSame( '_sgs_opt_size_s_caption', sgs_option_picker_product_caption_key( 'pa_size', 's' ) );
		$this->assertSame( '_sgs_opt_size_s_caption', sgs_option_picker_product_caption_key( 'size', 'S' ) );
		$this->assertSame( '_sgs_opt_lens_width_extra_wide_caption', sgs_option_picker_product_caption_key( 'pa_lens-width', 'Extra Wide' ) );
		$this->assertSame( '_sgs_opt_size_size_xl_caption', sgs_option_picker_product_caption_key( 'size', ' Size (XL) ' ) );
		$this->assertSame( '', sgs_option_picker_product_caption_key( 'pa_size', '' ) );
		$this->assertSame( '', sgs_option_picker_product_caption_key( '', 's' ) );
	}

	public function test_the_buy_box_declares_and_forwards_the_same_choice_to_every_picker(): void {
		$root   = dirname( __DIR__, 2 );
		$picker = json_decode( (string) file_get_contents( $root . '/src/blocks/option-picker/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$box    = json_decode( (string) file_get_contents( $root . '/src/blocks/buybox/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$this->assertSame( array( 'term-meta', 'product-meta' ), $picker['attributes']['subLabelSource']['enum'] );
		$this->assertSame( $picker['attributes']['subLabelSource']['enum'], $box['attributes']['pickerSubLabelSource']['enum'] );
		$this->assertArrayNotHasKey( 'default', $picker['attributes']['subLabelSource'], 'opt-in: no stored default' );
		$this->assertArrayNotHasKey( 'default', $box['attributes']['pickerSubLabelSource'], 'opt-in: no stored default' );
		$this->assertContains( 'postId', $picker['usesContext'], 'the picker needs the post its block context carries' );
		$render = (string) file_get_contents( $root . '/src/blocks/buybox/render.php' );
		$this->assertStringContainsString( "\$buybox_picker_attrs['subLabelSource'] = \$buybox_picker_sub_label_from;", $render, 'the standard path forwards it' );
		$this->assertStringContainsString( "'sub_label_source' => \$buybox_picker_sub_label_from", $render, 'the guided path is handed it' );
		$this->assertStringContainsString( "\$attrs['subLabelSource'] = \$picker_forward['sub_label_source'];", (string) file_get_contents( $root . '/includes/buybox-guided.php' ), 'the guided picker forwards it' );
	}
}
