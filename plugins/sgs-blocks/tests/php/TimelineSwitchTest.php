<?php
/**
 * sgs/timeline: the switch width (`collapsePoint`) moves the change between the wide and the narrow form.
 *
 * Unset keeps the stylesheet's 768px and prints nothing new; another width prints the stylesheet's width-gated rules at that
 * width in the block's scoped CSS (the compiled switch template with its sentinels filled in), takes the root out of the
 * stylesheet's own rules (`sgs-timeline--switch`), and hands the same width to the view script and the pin.
 *
 * Run with: vendor/bin/phpunit --filter TimelineSwitchTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TimelineSwitchTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The template the build writes; a stand-in is written here when the build has not run, and removed after. */
	private string $template_path = '';

	private bool $wrote_template = false;

	protected function setUp(): void {
		$this->template_path = dirname( __DIR__, 2 ) . '/build/sheet-templates/timeline-switch/style-index.css';
		if ( ! is_file( $this->template_path ) ) {
			// Stand-in with the real template's shape: a wide group, a narrow group, the scope sentinel on the root compound.
			@mkdir( dirname( $this->template_path ), 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- test fixture folder.
			file_put_contents(
				$this->template_path,
				'@media(min-width: 99999px){.sgs-timeline--horizontal:where(.sgs-tl-switch-scope) .sgs-timeline__entry{flex-basis:1px}}'
				. '@media(max-width: 99998.98px){.sgs-timeline--horizontal:where(.sgs-tl-switch-scope) .sgs-timeline__list{display:block}}'
			);
			$this->wrote_template = true;
		}
	}

	protected function tearDown(): void {
		if ( $this->wrote_template ) {
			@unlink( $this->template_path ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- test fixture.
			@rmdir( dirname( $this->template_path ) ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- test fixture.
			@rmdir( dirname( $this->template_path, 2 ) ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- test fixture.
		}
	}

	private function block( array $extra ): array {
		$entries = array(
			array( 'date' => '2020', 'title' => 'A', 'description' => 'x', 'icon' => '', 'image' => 0 ),
			array( 'date' => '2021', 'title' => 'B', 'description' => 'y', 'icon' => '', 'image' => 0 ),
		);
		return $this->render_block( 'sgs/timeline', array_merge( array( 'orientation' => 'horizontal', 'scrollEffect' => 'pinned-horizontal', 'mobileLayout' => 'carousel', 'entries' => $entries ), $extra ) );
	}

	public function test_unset_or_768_prints_nothing_new(): void {
		foreach ( array( array(), array( 'collapsePoint' => 768 ), array( 'collapsePoint' => 0 ) ) as $extra ) {
			$out = $this->block( $extra );
			$this->assertStringContainsString( 'data-sgs-fx="horizontal-panel"', $out['html'], 'positive control: the pin is on' );
			$this->assertStringNotContainsString( 'sgs-timeline--switch', $out['html'] );
			$this->assertStringNotContainsString( 'data-sgs-tl-switch', $out['html'] );
			$this->assertStringNotContainsString( 'pin-from', $out['html'] );
			$this->assertStringNotContainsString( 'sgs-tl-switch-scope', $out['css'] );
			$this->assertStringNotContainsString( '99999', $out['css'] );
		}
	}

	public function test_a_set_width_reaches_the_root_the_pin_and_the_scoped_rules(): void {
		$out = $this->block( array( 'collapsePoint' => 1024 ) );

		$this->assertMatchesRegularExpression( '/class="[^"]*\bsgs-timeline--switch\b/', $out['html'] );
		$this->assertStringContainsString( 'data-sgs-tl-switch="1024"', $out['html'] );
		$this->assertStringContainsString( 'data-sgs-fx-horizontal-panel-pin-from="1024"', $out['html'] );
		// The template's wide group opens at the width, the narrow group closes at the width minus one, on the instance's own class.
		$this->assertMatchesRegularExpression( '/@media\s*\(min-width:\s*1024px\)/', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media\s*\(max-width:\s*1023\.98px\)/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-timeline--horizontal:where\(\.sgs-tl-[0-9a-f]{8}\)/', $out['css'] );
		$this->assertStringNotContainsString( 'sgs-tl-switch-scope', $out['css'] );
		$this->assertStringNotContainsString( '99999', $out['css'] );
	}

	public function test_the_switch_rules_come_before_the_instance_s_other_scoped_rules(): void {
		$out = $this->block( array( 'collapsePoint' => 1024, 'panelContentGutter' => array( 'desktop' => 40 ) ) );
		$switch_at = preg_match( '/min-width:\s*1024px/', $out['css'], $m, PREG_OFFSET_CAPTURE ) ? $m[0][1] : false;
		$other_at  = strpos( $out['css'], 'padding-inline' );
		$this->assertNotFalse( $switch_at );
		$this->assertNotFalse( $other_at );
		$this->assertLessThan( $other_at, $switch_at, 'a later scoped rule still wins a tie, as it does against the stylesheet' );
	}

	public function test_the_pins_own_scoped_rules_follow_the_width(): void {
		$out = $this->block( array( 'collapsePoint' => 1024, 'panelContentGutter' => array( 'desktop' => 40, 'mobile' => 12 ) ) );
		$this->assertMatchesRegularExpression( '/@media\(min-width:1024px\)\{[^}]*padding-inline/', $out['css'], 'the content column pads from the switch width up' );
		$this->assertMatchesRegularExpression( '/@media\(max-width:1023\.98px\)\{[^}]*scroll-padding-inline:12px/', $out['css'], 'the swipe row pads below the switch width' );

		$default = $this->block( array( 'panelContentGutter' => array( 'desktop' => 40, 'mobile' => 12 ) ) );
		$this->assertMatchesRegularExpression( '/@media\(min-width:768px\)\{[^}]*padding-inline/', $default['css'], 'positive control: the default is 768' );
		$this->assertMatchesRegularExpression( '/@media\(max-width:767\.98px\)\{[^}]*scroll-padding-inline:12px/', $default['css'] );
	}

	public function test_a_width_the_template_cannot_serve_is_ignored(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-timeline-switch.php';
		$this->assertSame( 0, sgs_timeline_switch_width( array() ) );
		$this->assertSame( 0, sgs_timeline_switch_width( array( 'collapsePoint' => 'wide' ) ) );
		$this->assertSame( 0, sgs_timeline_switch_width( array( 'collapsePoint' => -5 ) ) );
		$this->assertSame( 0, sgs_timeline_switch_width( array( 'collapsePoint' => 768 ) ) );
		$this->assertSame( 0, sgs_timeline_switch_width( array( 'collapsePoint' => 99999 ) ) );
		$this->assertSame( 1024, sgs_timeline_switch_width( array( 'collapsePoint' => '1024' ) ) );
		$this->assertSame( 900, sgs_timeline_switch_width( array( 'collapsePoint' => 900.4 ) ) );
		$this->assertSame( '', sgs_timeline_switch_css( 'sgs-tl-abc', 1024, '' ), 'no template: nothing to print' );
		$this->assertSame( '', sgs_timeline_switch_css( 'bad class{', 1024, '@media(min-width: 99999px){}' ), 'a scope class that is not a class name is refused' );
	}

	public function test_the_template_sentinels_are_the_ones_the_stylesheet_source_writes(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-timeline-switch.php';
		$source = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/sheet-templates/timeline-switch/style.scss' );
		$this->assertStringContainsString( '$min: ' . SGS_TIMELINE_SWITCH_SENTINEL_MIN . 'px;', $source );
		$this->assertStringContainsString( '$max: ' . ( SGS_TIMELINE_SWITCH_SENTINEL_MIN - 1 ) . SGS_Breakpoints::UPPER_FRACTION . 'px;', $source );
		$this->assertStringContainsString( ':where(.' . SGS_TIMELINE_SWITCH_SCOPE_SENTINEL . ')', $source );
		$filled = sgs_timeline_switch_css( 'sgs-tl-abc', 900, '@media(min-width: 99999px){.a:where(.sgs-tl-switch-scope){x:y}}@media(max-width: 99998.98px){.b:where(.sgs-tl-switch-scope){x:y}}' );
		$this->assertSame( '@media(min-width: 900px){.a:where(.sgs-tl-abc){x:y}}@media(max-width: 899.98px){.b:where(.sgs-tl-abc){x:y}}', $filled );
	}
	public function test_the_editor_canvas_gets_the_same_template_and_sentinels(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-timeline-switch.php';
		$data = sgs_timeline_switch_editor_data();
		$this->assertSame( sgs_timeline_switch_template(), $data['template'], 'the editor reads the template the front end fills in' );
		$this->assertNotSame( '', $data['template'] );
		$this->assertSame( '99999px', $data['wideFrom'] );
		$this->assertSame( '99998.98px', $data['narrowFrom'] );
		$this->assertSame( 'sgs-tl-switch-scope', $data['scopeSentinel'] );
		$this->assertSame( SGS_TIMELINE_SWITCH_MAX, $data['max'] );
		$this->assertSame( SGS_TIMELINE_SWITCH_DEFAULT, $data['defaultWidth'] );
		// The sentinels the editor is told are the ones the template carries, so its fill-in matches sgs_timeline_switch_css().
		$this->assertStringContainsString( $data['wideFrom'], $data['template'] );
		$this->assertStringContainsString( $data['narrowFrom'], $data['template'] );
		$this->assertStringContainsString( $data['scopeSentinel'], $data['template'] );
		$this->assertSame( '', sgs_timeline_switch_editor_data( '' )['template'], 'no build: the canvas keeps the stylesheet 768' );
	}

	public function test_the_editor_data_is_published_on_the_block_editor_assets_hook(): void {
		// The harness stubs add_action(), so read the registration from the source: the hook, and the plugin loading the file.
		$helpers = (string) file_get_contents( dirname( __DIR__, 2 ) . '/includes/helpers-timeline-switch.php' );
		$this->assertStringContainsString( "add_action( 'enqueue_block_editor_assets', 'sgs_timeline_switch_enqueue_editor_data'", $helpers );
		$this->assertStringContainsString( 'window.sgsBlocksData.timelineSwitch', $helpers );
		$boot = (string) file_get_contents( dirname( __DIR__, 2 ) . '/sgs-blocks.php' );
		$this->assertStringContainsString( "includes/helpers-timeline-switch.php'", $boot, 'the plugin loads it on every request, not only when a timeline renders' );
	}
}
