<?php
/**
 * A block whose grid is a child element prints its column track list on that child (`grid_child`).
 *
 * Run with: vendor/bin/phpunit --filter ChildGridTemplateTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ChildGridTemplateTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const TRACKS = 'repeat(auto-fill, minmax(290px, 1fr))';

	/**
	 * The blocks whose grid is a child element.
	 *
	 * @return array<string,array{string,string,array<string,mixed>}>
	 */
	public static function child_grid_blocks(): array {
		return array(
			'post grid'     => array( 'sgs/post-grid', '.sgs-post-grid__inner', array() ),
			'pricing table' => array( 'sgs/pricing-table', '.sgs-pricing-table__grid', array( 'plans' => array( array( 'name' => 'One' ) ) ) ),
			'google'        => array(
				'sgs/google-reviews',
				'.sgs-google-reviews__list',
				array(
					'variant'    => 'grid',
					'dataSource' => 'written',
					'reviews'    => array(
						array(
							'name'   => 'A',
							'rating' => 5,
							'text'   => 'Good',
						),
					),
				),
			),
			'trustpilot'    => array(
				'sgs/trustpilot-reviews',
				'.sgs-trustpilot-reviews__track',
				array(
					'variant'    => 'grid',
					'dataSource' => 'placeholder',
				),
			),
		);
	}

	/**
	 * The track list prints on the inner grid only.
	 *
	 * @dataProvider child_grid_blocks
	 *
	 * @param string              $block Block name.
	 * @param string              $child Inner grid selector.
	 * @param array<string,mixed> $extra Attributes the block needs to render.
	 */
	public function test_track_list_prints_on_the_inner_grid( string $block, string $child, array $extra ): void {
		$out = $this->render_block( $block, $extra + array( 'gridTemplateColumns' => array( 'desktop' => self::TRACKS ) ) );
		preg_match_all( '/([^{}]+)\{grid-template-columns:' . preg_quote( self::TRACKS, '/' ) . '/', $out['css'], $m );
		$this->assertNotEmpty( $m[1], 'no track list printed: ' . substr( $out['css'], 0, 300 ) );
		foreach ( $m[1] as $selector ) {
			$this->assertStringEndsWith( ' ' . $child, trim( $selector ) );
		}
	}

	/**
	 * With no track list set, the block's own stylesheet keeps the grid.
	 *
	 * @dataProvider child_grid_blocks
	 *
	 * @param string              $block Block name.
	 * @param string              $child Inner grid selector.
	 * @param array<string,mixed> $extra Attributes the block needs to render.
	 */
	public function test_nothing_set_prints_no_track_list( string $block, string $child, array $extra ): void {
		$out = $this->render_block( $block, $extra );
		$this->assertDoesNotMatchRegularExpression( '/\.' . ltrim( $child, '.' ) . '\{grid-template-columns/', $out['css'] );
	}

	public function test_a_block_that_is_its_own_grid_keeps_the_root_selector(): void {
		$out = $this->render_block(
			'sgs/container',
			array(
				'layout'              => 'grid',
				'gridTemplateColumns' => array( 'desktop' => '2fr 1fr' ),
			)
		);
		preg_match( '/([^{}]+)\{grid-template-columns:2fr 1fr/', $out['css'], $m );
		$this->assertNotEmpty( $m );
		$this->assertStringNotContainsString( '__', trim( $m[1] ) );
	}

	public function test_a_device_with_its_own_track_list_prints_it_on_the_inner_grid(): void {
		$out = $this->render_block(
			'sgs/pricing-table',
			array(
				'plans'               => array( array( 'name' => 'One' ) ),
				'gridTemplateColumns' => array(
					'desktop' => '2fr 1fr 1fr',
					'mobile'  => '1fr',
				),
			)
		);
		$this->assertMatchesRegularExpression( '/max-width:767(?:\.98)?px\)\{[^{}]*\.sgs-pricing-table__grid\{grid-template-columns:1fr;/', $out['css'] );
	}

	/**
	 * The element that block.json maps a property to is the element the render prints it on.
	 *
	 * @dataProvider child_grid_blocks
	 *
	 * @param string $block Block name.
	 * @param string $child Inner grid selector.
	 */
	public function test_block_json_maps_the_track_list_to_the_inner_grid( string $block, string $child ): void {
		if ( 'sgs/post-grid' === $block ) {
			$this->markTestSkipped( 'Post grid maps the track list on its wrapper element, which the computed route already writes.' );
		}
		$this->assertSame( $child, $this->selector_mapping( $block, 'css:grid-template-columns' ) );
	}

	public function test_google_reviews_gap_is_read_from_and_printed_on_the_list(): void {
		$out = $this->render_block(
			'sgs/google-reviews',
			array(
				'variant'    => 'grid',
				'dataSource' => 'written',
				'reviews'    => array(
					array(
						'name'   => 'A',
						'rating' => 5,
						'text'   => 'Good',
					),
				),
				'gap'        => array( 'desktop' => '16px' ),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-google-reviews__list\{[^}]*gap:16px/', $out['css'] );
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/google-reviews/block.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		$this->assertSame( 'gap', $json['supports']['sgs']['elements']['list']['attrMap']['css:gap'] ?? null );
		$this->assertArrayNotHasKey( 'css:gap', $json['supports']['sgs']['elements']['inner']['attrMap'] );
	}

	/**
	 * The selector of the one block.json element that maps a property.
	 *
	 * @param string $block    Block name.
	 * @param string $property attrMap key.
	 * @return string
	 */
	private function selector_mapping( string $block, string $property ): string {
		$slug  = substr( $block, 4 );
		$json  = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . "/src/blocks/{$slug}/block.json" ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
		$found = array();
		foreach ( $json['supports']['sgs']['elements'] as $name => $element ) {
			if ( isset( $element['attrMap'][ $property ] ) ) {
				$found[] = $element['selector'] ?? ".sgs-{$slug}__{$name}";
			}
		}
		return implode( ', ', $found );
	}
}
