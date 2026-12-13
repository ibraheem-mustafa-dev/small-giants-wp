<?php
/**
 * The opening hours print their times in the format the block is set to. Indus Foods stores its hours as the draft's data holds
 * them ("09:30–17:00", Friday "09:30–12:00, 14:30–17:00", Sunday "closed": build/intake/review.md siteinfo:hours.*) and the
 * draft's script prints them as "9:30am – 5pm". `hoursTimeFormat` 12h writes that text; unset (stored) prints the saved string.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class BusinessInfoHoursTimeFormatTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** @param array<string,string> $hours Day slug => stored text. */
	private function with_hours( array $hours ): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array( 'phone' => '01234 567890', 'opening_hours' => $hours ) ) ) );
	}

	private function indus(): void {
		$this->with_hours(
			array(
				'mon' => "09:30\u{2013}17:00",
				'tue' => "09:30\u{2013}17:00",
				'wed' => "09:30\u{2013}17:00",
				'thu' => "09:30\u{2013}17:00",
				'fri' => "09:30\u{2013}12:00, 14:30\u{2013}17:00",
				'sat' => "10:00\u{2013}15:00",
				'sun' => 'closed',
			)
		);
	}

	protected function tearDown(): void {
		putenv( 'SGS_QA_OPTIONS' );
	}

	/** @return array<string,string> data-days value => the text of its time cell. */
	private function times( array $attrs ): array {
		$out = $this->render_block( 'sgs/business-info', array_merge( array( 'displayType' => 'hours' ), $attrs ) );
		preg_match_all( '/<div class="sgs-business-hours__row" data-days="([a-z ]+)"><dt[^>]*>[^<]*<\/dt><dd[^>]*>([^<]*)<\/dd>/', $out['html'], $m, PREG_SET_ORDER );
		$rows = array();
		foreach ( $m as $row ) {
			$rows[ $row[1] ] = html_entity_decode( $row[2], ENT_QUOTES, 'UTF-8' );
		}
		return $rows;
	}

	public function test_twelve_hour_prints_the_drafts_text_one_row_per_day(): void {
		$this->indus();
		$rows = $this->times( array( 'hoursTimeFormat' => '12h' ) );

		$this->assertSame( "9:30am \u{2013} 5pm", $rows['mon'], 'a whole-hour end drops :00, a half hour keeps it, a spaced dash' );
		$this->assertSame( "9:30am \u{2013} 12pm, 2:30pm \u{2013} 5pm", $rows['fri'], 'a split day formats each range' );
		$this->assertSame( "10am \u{2013} 3pm", $rows['sat'] );
		$this->assertSame( 'closed', $rows['sun'], 'text with no time range prints as saved' );
	}

	public function test_twelve_hour_prints_the_same_text_in_the_condensed_layout(): void {
		$this->indus();
		$rows = $this->times( array( 'hoursTimeFormat' => '12h', 'hoursLayout' => 'condensed' ) );

		$this->assertSame( "9:30am \u{2013} 5pm", $rows['mon tue wed thu'], 'Monday to Thursday fold into one row' );
		$this->assertSame( "9:30am \u{2013} 12pm, 2:30pm \u{2013} 5pm", $rows['fri'] );
	}

	public function test_midnight_and_midday_read_on_the_twelve_hour_clock(): void {
		$this->with_hours( array( 'mon' => "00:00\u{2013}12:00", 'tue' => "12:30\u{2013}23:45", 'wed' => "08:00\u{2013}24:00" ) );
		$rows = $this->times( array( 'hoursTimeFormat' => '12h' ) );

		$this->assertSame( "12am \u{2013} 12pm", $rows['mon'] );
		$this->assertSame( "12:30pm \u{2013} 11:45pm", $rows['tue'] );
		$this->assertSame( "8am \u{2013} 12am", $rows['wed'], '24:00 reads as midnight' );
	}

	public function test_control_unset_keeps_the_saved_text_in_both_layouts(): void {
		$this->indus();
		foreach ( array( array(), array( 'hoursLayout' => 'condensed' ), array( 'hoursTimeFormat' => 'stored' ) ) as $attrs ) {
			$rows  = $this->times( $attrs );
			$first = isset( $rows['mon'] ) ? $rows['mon'] : $rows['mon tue wed thu'];
			$this->assertSame( "09:30\u{2013}17:00", $first, 'the saved string prints as it is: ' . json_encode( $attrs ) );
			$this->assertSame( "09:30\u{2013}12:00, 14:30\u{2013}17:00", $rows['fri'] );
		}
	}

	public function test_control_hours_already_in_twelve_hour_text_are_not_changed(): void {
		$this->with_hours( array( 'mon' => "9am \u{2013} 5pm", 'tue' => 'By appointment' ) );
		$rows = $this->times( array( 'hoursTimeFormat' => '12h' ) );

		$this->assertSame( "9am \u{2013} 5pm", $rows['mon'] );
		$this->assertSame( 'By appointment', $rows['tue'] );
	}
}
