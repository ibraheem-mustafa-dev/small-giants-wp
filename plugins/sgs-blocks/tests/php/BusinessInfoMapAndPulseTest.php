<?php
/**
 * sgs/business-info: map height, zoom and filter; open-status dot pulse; today row styling.
 *
 * Run with: vendor/bin/phpunit --filter BusinessInfoMapAndPulseTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class BusinessInfoMapAndPulseTest extends TestCase {

	use BlockHarnessRenderTrait;

	protected function setUp(): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array(
			'address'       => '1 High Street, Birmingham',
			'opening_hours' => array( 'mon' => '9-5', 'tue' => '9-5', 'sun' => '10-4' ),
		) ) ) );
	}

	protected function tearDown(): void {
		putenv( 'SGS_QA_OPTIONS' );
	}

	public function test_map_height_zoom_and_filter(): void {
		$out = $this->render_block(
			'sgs/business-info',
			array(
				'displayType' => 'map',
				'mapHeight'   => array( 'desktop' => '460px', 'mobile' => '320px' ),
				'mapZoom'     => 12,
				'mapFilter'   => 'grayscale(.35) contrast(1.05)',
			)
		);
		$this->assertStringContainsString( 'z=12', $out['html'] );
		$this->assertStringContainsString( 'loading="lazy"', $out['html'] );
		$this->assertStringContainsString( 'title="', $out['html'] );
		$this->assertStringNotContainsString( 'style="', $out['html'] );
		$this->assertDoesNotMatchRegularExpression( '/<iframe[^>]*\s(width|height)="/', $out['html'], 'the map frame is sized by CSS, not attributes (Spec 49 FR-49-17)' );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map iframe\{height:460px;?\}/', $out['css'] );
		$this->assertStringContainsString( 'filter:grayscale(.35) contrast(1.05);', $out['css'] );
	}

	public function test_custom_filter_beats_preset_and_unsafe_value_falls_back(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapFilterPreset' => 'sepia', 'mapFilter' => 'url(#x) blur(2px)' ) );
		$this->assertStringContainsString( 'filter:sepia(.6);', $out['css'] );
		$this->assertStringNotContainsString( 'url(', $out['css'] );
	}

	public function test_default_map_emits_no_filter_or_height_rule(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map' ) );
		$this->assertStringContainsString( 'z=15', $out['html'] );
		$this->assertStringNotContainsString( 'filter:', $out['css'] );
	}

	public function test_zoom_is_clamped(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapZoom' => 99 ) );
		$this->assertStringContainsString( 'z=20', $out['html'] );
	}

	public function test_pulse_class_and_duration(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'open-status', 'openStatusDotPulse' => true, 'openStatusDotPulseDuration' => 2400 ) );
		$this->assertStringContainsString( 'sgs-business-info-wrap--pulse', $out['html'] );
		$this->assertStringContainsString( '--sgs-os-pulse-dur:2400ms', $out['css'] );
		$off = $this->render_block( 'sgs/business-info', array( 'displayType' => 'open-status' ) );
		$this->assertStringNotContainsString( '--pulse', $off['html'] );
	}

	public function test_hours_rows_carry_days_and_today_styles(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'hours', 'hoursTodayColour' => '#112233', 'hoursTodayBackground' => '#ffeecc', 'hoursTodayWeight' => '700' ) );
		$this->assertStringContainsString( 'data-sgs-hours-today', $out['html'] );
		$this->assertStringContainsString( 'data-days="mon"', $out['html'] );
		$this->assertStringContainsString( 'sgs-business-info__hours-row--today{color:#112233;background-color:#ffeecc;font-weight:700;}', $out['css'] );
		$cond = $this->render_block( 'sgs/business-info', array( 'displayType' => 'hours', 'hoursLayout' => 'condensed' ) );
		$this->assertStringContainsString( 'data-days="mon tue"', $cond['html'] );
	}

	public function test_address_bar_under_the_map_is_off_by_default(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map' ) );
		$this->assertStringNotContainsString( 'sgs-business-map__bar', $out['html'], 'no other site gains the bar until it opts in' );
		$off = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => false, 'mapDirectionsLabel' => 'Get here' ) );
		$this->assertStringNotContainsString( 'sgs-business-map__bar', $off['html'] );
		$this->assertStringNotContainsString( 'Get here', $off['html'] );
	}

	public function test_address_bar_prints_the_site_info_address_and_a_directions_link_under_the_frame(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => true ) );
		$this->assertMatchesRegularExpression( '#</iframe><div class="sgs-business-map__bar"><address class="sgs-business-map__address">1 High Street, Birmingham</address><a class="sgs-business-map__directions" href="https://www\.google\.com/maps/search/\?api=1(&\#038;|&amp;|&)query=1%20High%20Street%2C%20Birmingham" rel="noopener">Directions</a></div></div>#', $out['html'] );
		$this->assertStringNotContainsString( 'style="', $out['html'] );
	}

	public function test_address_bar_link_words_come_from_the_setting_and_an_empty_one_uses_directions(): void {
		$named = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => true, 'mapDirectionsLabel' => 'Get here' ) );
		$this->assertStringContainsString( '>Get here</a>', $named['html'] );
		$empty = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => true, 'mapDirectionsLabel' => '  ' ) );
		$this->assertStringContainsString( '>Directions</a>', $empty['html'] );
	}

	public function test_address_bar_words_the_address_as_the_setting_says(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => true, 'mapAddressText' => '1 High St, B1 <b>' ) );
		$this->assertStringContainsString( '<address class="sgs-business-map__address">1 High St, B1 &lt;b&gt;</address>', $out['html'] );
		$this->assertStringContainsString( 'query=1%20High%20Street', $out['html'], 'the Directions link keeps the Site Info address' );
	}

	public function test_address_bar_prints_nothing_without_a_site_info_address(): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array( 'business_name' => 'Acme' ) ) ) );
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapSource' => 'business', 'mapAddressBar' => true ) );
		$this->assertStringNotContainsString( 'sgs-business-map__bar', $out['html'] );
	}

	public function test_address_bar_look_is_set_on_its_own_parts(): void {
		$out = $this->render_block(
			'sgs/business-info',
			array(
				'displayType'            => 'map',
				'mapAddressBar'          => true,
				'mapBarPlacement'        => 'over',
				'mapHeight'              => array( 'desktop' => 300 ),
				'mapBarBackground'       => '#faf8f5',
				'mapBarBorderColour'     => '#e6e1da',
				'mapBarBorderColourHover' => '#222222',
				'mapBarPadding'          => array(
					'desktop' => array(
						'top'  => '14px',
						'left' => '16px',
					),
				),
				'mapAddressFontSize'     => array( 'desktop' => 13.5 ),
				'mapDirectionsFontSize'  => array( 'desktop' => 12 ),
				'mapDirectionsTextTransform' => 'uppercase',
			)
		);
		// The bar stands inside the map's height: the frame holds the height and the iframe ends where the bar starts.
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__bar\{flex:none;flex-wrap:nowrap;\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map iframe\{flex:1 1 0;height:0;min-height:0;\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map\{height:300px;?\}/', $out['css'] );
		$this->assertDoesNotMatchRegularExpression( '/iframe\{height:300px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__bar\{background-color:#faf8f5;border-color:#e6e1da;\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__bar:hover[^{]*\{border-color:#222222;?\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__bar\{--sgs-bi-map-bar-pad-top:14px;--sgs-bi-map-bar-pad-left:16px;\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__address\{[^}]*font-size:13\.5px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__directions\{[^}]*text-transform:uppercase/', $out['css'] );
	}

	public function test_address_bar_look_prints_nothing_when_unset(): void {
		$out = $this->render_block( 'sgs/business-info', array( 'displayType' => 'map', 'mapAddressBar' => true ) );
		$this->assertStringNotContainsString( '.sgs-business-map__bar{', $out['css'] );
		$this->assertStringNotContainsString( '.sgs-business-map__address{', $out['css'] );
		$this->assertStringNotContainsString( '.sgs-business-map__directions{', $out['css'] );
	}

	public function test_address_colour_is_its_own_and_falls_back_to_the_text_colour(): void {
		$own = $this->render_block(
			'sgs/business-info',
			array(
				'displayType'           => 'map',
				'mapAddressBar'         => true,
				'textColour'            => '#111111',
				'textColourHover'       => '#222222',
				'mapAddressColour'      => '#5e584f',
				'mapAddressColourHover' => '#333333',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__address\{color:#5e584f;?\}/', $own['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-business-map__address:hover[^{]*\{color:#333333;?\}/', $own['css'] );

		$shared = $this->render_block(
			'sgs/business-info',
			array(
				'displayType'   => 'map',
				'mapAddressBar' => true,
				'textColour'    => '#111111',
			)
		);
		$this->assertStringContainsString( '#111111', $shared['css'] );
		$this->assertStringNotContainsString( '.sgs-business-map__address{color', $shared['css'] );
	}
}
