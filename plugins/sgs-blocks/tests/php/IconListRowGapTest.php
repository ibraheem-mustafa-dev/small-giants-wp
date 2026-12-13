<?php
/**
 * Icon list: the shared `gap` control holds a row and a column length per device ("<row> <column>"; one length is both). A pair
 * paints the list's `--sgs-icon-list-gap` (the stylesheet's `gap`) and `--sgs-icon-list-row-gap`, per device, so a multi-column
 * list keeps its column gap and takes another row gap. A single length prints what the scalar setting printed before (and no
 * row variable), unset prints nothing, and the lines between rows centre in the row gap only when a row length is set.
 *
 * Run with: vendor/bin/phpunit --filter IconListRowGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListRowGapTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $extra ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'       => array( array( 'text' => 'Ray-Ban' ), array( 'text' => 'Gucci' ) ),
					'listColumns' => array( 'desktop' => 7 ),
				),
				$extra
			)
		);
	}

	public function test_a_pair_sets_the_row_and_column_gap_and_the_row_variable(): void {
		$out = $this->list( array( 'gap' => array( 'desktop' => '2px 20px' ) ) );

		$this->assertStringContainsString( '--sgs-icon-list-gap:2px 20px;', $out['css'], 'the stylesheet gap takes row then column' );
		$this->assertStringContainsString( '--sgs-icon-list-row-gap:2px;', $out['css'] );
	}

	public function test_a_single_length_prints_what_the_scalar_gap_printed_and_no_row_variable(): void {
		$out = $this->list( array( 'gap' => array( 'desktop' => '20px' ) ) );

		$this->assertStringContainsString( '--sgs-icon-list-gap:20px;', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-icon-list-row-gap', $out['css'] );
	}

	public function test_each_device_tier_is_its_own_rule(): void {
		$out = $this->list(
			array(
				'gap' => array(
					'desktop' => '2px 20px',
					'tablet'  => '8px 20px',
					'mobile'  => '12px 20px',
				),
			)
		);

		$this->assertSame( 3, preg_match_all( '/--sgs-icon-list-row-gap:/', $out['css'] ), 'one row variable per tier' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\{--sgs-icon-list-gap:8px 20px;--sgs-icon-list-row-gap:8px;\}\}/', $out['css'], 'tablet is inside a media rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\{--sgs-icon-list-gap:12px 20px;--sgs-icon-list-row-gap:12px;\}\}/', $out['css'], 'mobile is inside a media rule' );
	}

	public function test_a_spacing_preset_reference_is_kept(): void {
		$out = $this->list( array( 'gap' => array( 'desktop' => 'var(--wp--preset--spacing--40) 20px' ) ) );

		$this->assertStringContainsString( '--sgs-icon-list-gap:var(--wp--preset--spacing--40) 20px;', $out['css'] );
		$this->assertStringContainsString( '--sgs-icon-list-row-gap:var(--wp--preset--spacing--40);', $out['css'] );
	}

	public function test_negative_control_unset_or_unsafe_prints_nothing(): void {
		foreach ( array( array(), array( 'gap' => array() ), array( 'gap' => array( 'desktop' => '' ) ), array( 'gap' => array( 'desktop' => 'url(x)' ) ) ) as $extra ) {
			$out = $this->list( $extra );
			$this->assertStringNotContainsString( 'row-gap', $out['css'], json_encode( $extra ) );
			$this->assertStringNotContainsString( 'url(', $out['css'], json_encode( $extra ) );
		}
	}

	public function test_the_lines_between_rows_centre_in_the_row_gap_only_when_one_is_set(): void {
		$separators = array(
			'row' => array(
				'style'  => 'solid',
				'width'  => array( 'desktop' => '1px' ),
				'colour' => 'hairline',
			),
		);
		$set        = $this->list(
			array(
				'gap'        => array( 'desktop' => '2px 20px' ),
				'separators' => $separators,
			)
		);
		$unset      = $this->list( array( 'separators' => $separators ) );

		$this->assertStringContainsString( 'var(--sgs-icon-list-row-gap, var(--sgs-icon-list-gap', $set['css'] );
		$this->assertStringNotContainsString( '--sgs-icon-list-row-gap', $unset['css'], 'a list with no row gap renders exactly as before' );
		$this->assertStringContainsString( 'var(--sgs-icon-list-gap, var(--wp--preset--spacing--20))', $unset['css'] );
	}
}
