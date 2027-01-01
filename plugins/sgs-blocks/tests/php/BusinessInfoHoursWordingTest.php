<?php
/**
 * The opening hours print the wording Site Info stores, and every reader of that text copes with the twelve-hour wording the
 * cloner writes from a draft that prints it ("9:30am – 5pm", Friday "9:30am – 12pm, 2:30 – 5pm", Sunday "Closed"): the hours
 * rows and the condensed layout, the open-status line and its data-config, the schema.org opening hours, and the day folding.
 * The block has no time-format setting: the wording is the stored text (the cloner writes the draft's own printed times).
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class BusinessInfoHoursWordingTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const DASH = "\u{2013}";

	/** @return array<string,string> Day slug => the text the draft prints. */
	private function indus(): array {
		$mon_to_thu = "9:30am " . self::DASH . " 5pm";
		return array(
			'mon' => $mon_to_thu,
			'tue' => $mon_to_thu,
			'wed' => $mon_to_thu,
			'thu' => $mon_to_thu,
			'fri' => "9:30am " . self::DASH . " 12pm, 2:30 " . self::DASH . " 5pm",
			'sat' => "10am " . self::DASH . " 3pm",
			'sun' => 'Closed',
		);
	}

	private function store( array $hours ): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array( 'phone' => '01234 567890', 'opening_hours' => $hours ) ) ) );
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

	public function test_the_rows_print_the_stored_twelve_hour_wording_one_row_per_day(): void {
		$this->store( $this->indus() );
		$rows = $this->times( array( 'hoursShowClosed' => true ) );

		$this->assertSame( "9:30am " . self::DASH . " 5pm", $rows['mon'] );
		$this->assertSame( "9:30am " . self::DASH . " 12pm, 2:30 " . self::DASH . " 5pm", $rows['fri'], 'a split day prints as stored' );
		$this->assertSame( "10am " . self::DASH . " 3pm", $rows['sat'] );
		$this->assertSame( 'Closed', $rows['sun'] );
	}

	public function test_the_condensed_layout_folds_days_that_share_the_wording_and_prints_it_as_stored(): void {
		$this->store( $this->indus() );
		$rows = $this->times( array( 'hoursLayout' => 'condensed' ) );

		$this->assertSame( "9:30am " . self::DASH . " 5pm", $rows['mon tue wed thu'], 'Monday to Thursday fold into one row' );
		$this->assertSame( "9:30am " . self::DASH . " 12pm, 2:30 " . self::DASH . " 5pm", $rows['fri'] );
		$this->assertSame( "10am " . self::DASH . " 3pm", $rows['sat'] );
	}

	public function test_the_open_status_carries_the_wording_for_the_browser_and_prints_it_as_the_no_script_line(): void {
		$this->store( $this->indus() );
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'open-status' ) );

		$this->assertSame( 1, preg_match( '/data-config="([^"]*)"/', $out['html'], $m ), 'the open-status data-config is printed' );
		$config = json_decode( html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' ), true );
		$this->assertSame( $this->indus(), $config['hours'], 'the browser reads the stored wording' );
		$this->assertStringContainsString( "Mon" . self::DASH . "Thu 9:30am " . self::DASH . " 5pm", html_entity_decode( $out['html'], ENT_QUOTES, 'UTF-8' ), 'the no-script line folds the days' );
	}

	public function test_the_block_has_no_time_format_setting_and_an_old_value_changes_nothing(): void {
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/business-info/block.json' ), true );
		$this->assertArrayNotHasKey( 'hoursTimeFormat', $block['attributes'] );
		$this->store( array( 'mon' => "09:30" . self::DASH . "17:00" ) );
		$this->assertSame( "09:30" . self::DASH . "17:00", $this->times( array( 'hoursTimeFormat' => '12h' ) )['mon'], 'the stored text prints whatever a stray attribute says' );
	}

	/** @return array<string,array{string,array<int,array{0:string,1:string}>}> */
	public static function schema_cases(): array {
		return array(
			'one range'      => array( "9:30am " . self::DASH . " 5pm", array( array( '09:30', '17:00' ) ) ),
			'a split day'    => array( "9:30am " . self::DASH . " 12pm, 2:30 " . self::DASH . " 5pm", array( array( '09:30', '12:00' ), array( '14:30', '17:00' ) ) ),
			'whole hours'    => array( "10am " . self::DASH . " 3pm", array( array( '10:00', '15:00' ) ) ),
			'closed'         => array( 'Closed', array() ),
		);
	}

	/** @dataProvider schema_cases */
	public function test_the_schema_org_opening_hours_read_the_twelve_hour_wording( string $text, array $expected ): void {
		require_once dirname( __DIR__, 2 ) . '/includes/class-org-website-schema.php';
		$parse = new ReflectionMethod( \SGS\Blocks\Org_Website_Schema::class, 'parse_day_ranges' );
		$this->assertSame( $expected, $parse->invoke( null, $text ) );
	}

	public function test_the_one_line_condensed_hours_hold_a_real_word_space(): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array( 'opening_hours' => array( 'mon' => '9-5', 'tue' => '9-5' ) ) ) ) );
		$html = $this->render_block( 'sgs/business-info', array( 'displayType' => 'hours', 'hoursLayout' => 'condensed', 'hoursCondensedInline' => true ) )['html'];
		$this->assertStringContainsString( '</dt> <dd', $html );
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/business-info/style.css' );
		preg_match( '/\.sgs-business-hours--condensed-inline \.sgs-business-hours__row \{[^}]*\}/', $css, $row );
		$this->assertStringContainsString( 'display: inline;', $row[0] ?? '', 'a flex row would draw no word space between the day and the time' );
		$this->assertStringNotContainsString( 'gap:', $row[0] ?? '' );
	}
}
