<?php
/**
 * sgs/business-info hours: the shared Separators setting offers the outer-lines choice `edges`, so a footer card whose
 * every row, the last included, carries a line can write `after-each`; unset keeps the lines between rows only.
 *
 * Run with: vendor/bin/phpunit --filter BusinessInfoHoursRowLinesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class BusinessInfoHoursRowLinesTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const LINE = array(
		'style'  => 'solid',
		'width'  => array( 'desktop' => '1px' ),
		'colour' => '#ffffff14',
	);

	protected function setUp(): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array(
			'phone'         => '01234 567890',
			'opening_hours' => array( 'mon' => '9-5', 'tue' => '9-5' ),
		) ) ) );
	}

	protected function tearDown(): void {
		putenv( 'SGS_QA_OPTIONS' );
	}

	private function hours_css( array $separators ): string {
		return $this->render_block( 'sgs/business-info', array( 'displayType' => 'hours', 'separators' => $separators ) )['css'];
	}

	public function test_block_json_offers_the_outer_lines_choice(): void {
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/business-info/block.json' ), true );
		$this->assertTrue( $block['supports']['sgs']['separators']['separators']['edges'] );
	}

	public function test_after_each_draws_a_line_flush_inside_every_row_the_last_included(): void {
		$css = $this->hours_css( array( 'row' => self::LINE, 'edges' => 'after-each' ) );

		$this->assertMatchesRegularExpression( '/\.sgs-business-hours > \.sgs-business-hours__row::after\{[^}]*inset-block-end:0;[^}]*border-block-end:var\(--sgs-sep-w-row\) solid #ffffff14;/', $css, 'every row, with no :last-child or :not(:first-child) qualifier, draws its own line' );
		$this->assertStringNotContainsString( '__row:not(:first-child)::before', $css, 'no line in the gap' );
	}

	public function test_unset_edges_keep_the_lines_between_rows_only(): void {
		$css = $this->hours_css( array( 'row' => self::LINE ) );

		$this->assertStringContainsString( '__row:not(:first-child)::before', $css, 'positive control: the between line is drawn' );
		$this->assertStringNotContainsString( '__row::after{', $css, 'no line under the last row' );
	}

	public function test_default_separators_render_unchanged(): void {
		$css = $this->render_block( 'sgs/business-info', array( 'displayType' => 'hours' ), array(), array(), '', true )['css'];

		$this->assertStringNotContainsString( '__row::after{', $css );
	}
}
