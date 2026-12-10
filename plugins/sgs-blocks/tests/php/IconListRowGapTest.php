<?php
/**
 * Icon list: `rowGap` paints the space between the list's rows as `row-gap` after `gap`, per device, so a multi-column
 * list keeps its column gap and takes another row gap. Unset prints nothing (every list saved before the setting renders as
 * it did), and the lines between rows centre in the row gap only when one is set.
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
					'gap'         => '20px',
				),
				$extra
			)
		);
	}

	public function test_the_row_gap_is_painted_on_the_list_and_the_column_gap_stays_the_gap_setting(): void {
		$out = $this->list( array( 'rowGap' => array( 'desktop' => '2px' ) ) );

		$this->assertStringContainsString( '{row-gap:2px;--sgs-icon-list-row-gap:2px;}', $out['css'] );
		$this->assertStringContainsString( '--sgs-icon-list-gap:20px;', $out['css'], 'the gap setting still sets the column gap' );
	}

	public function test_each_device_tier_is_its_own_rule(): void {
		$out = $this->list(
			array(
				'rowGap' => array(
					'desktop' => '2px',
					'tablet'  => '8px',
					'mobile'  => '12px',
				),
			)
		);

		$this->assertSame( 3, preg_match_all( '/(?<![-\w])row-gap:/', $out['css'] ), 'one row-gap declaration per tier' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\{row-gap:8px;--sgs-icon-list-row-gap:8px;\}\}/', $out['css'], 'tablet is inside a media rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\{row-gap:12px;--sgs-icon-list-row-gap:12px;\}\}/', $out['css'], 'mobile is inside a media rule' );
	}

	public function test_a_spacing_preset_reference_is_kept(): void {
		$out = $this->list( array( 'rowGap' => array( 'desktop' => 'var(--wp--preset--spacing--40)' ) ) );

		$this->assertStringContainsString( '{row-gap:var(--wp--preset--spacing--40);', $out['css'] );
	}

	public function test_negative_control_unset_or_unsafe_prints_nothing(): void {
		foreach ( array( array(), array( 'rowGap' => array() ), array( 'rowGap' => array( 'desktop' => '' ) ), array( 'rowGap' => array( 'desktop' => 'url(x)' ) ) ) as $extra ) {
			$out = $this->list( $extra );
			$this->assertStringNotContainsString( 'row-gap', $out['css'], json_encode( $extra ) );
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
				'rowGap'     => array( 'desktop' => '2px' ),
				'separators' => $separators,
			)
		);
		$unset      = $this->list( array( 'separators' => $separators ) );

		$this->assertStringContainsString( 'var(--sgs-icon-list-row-gap, var(--sgs-icon-list-gap', $set['css'] );
		$this->assertStringNotContainsString( '--sgs-icon-list-row-gap', $unset['css'], 'a list with no row gap renders exactly as before' );
		$this->assertStringContainsString( 'var(--sgs-icon-list-gap, var(--wp--preset--spacing--20))', $unset['css'] );
	}
}
