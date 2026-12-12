<?php
/**
 * R095 (widened): a container can align its items on the text baseline (Indus contact form: the 01 / 02 step numbers sit on the
 * baseline of their headings). The value is offered by the inspector list, accepted by the setting record's enum and
 * printed as `align-items: baseline`.
 *
 * Run: php vendor/bin/phpunit --filter ContainerAlignBaselineTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ContainerAlignBaselineTest extends TestCase {

	use BlockHarnessRenderTrait;

	public function test_flex_container_prints_align_items_baseline(): void {
		$out = $this->render_block(
			'sgs/container',
			array(
				'layout'     => 'flex',
				'alignItems' => array( 'desktop' => 'baseline' ),
			),
			array(),
			array(),
			'<p>x</p>',
			true
		);
		$this->assertMatchesRegularExpression( '/align-items:\s*baseline/', $out['css'] . $out['html'], 'container alignItems baseline prints no align-items:baseline; CSS: ' . substr( $out['css'], 0, 400 ) );
	}

	public function test_inspector_option_list_offers_baseline_to_the_container_only(): void {
		$panel = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/container/components/LayoutPanel.js' );
		preg_match( '/const ALIGN_OPTIONS = \[(.*?)\];/s', $panel, $m );
		$this->assertStringContainsString( "'baseline'", $m[1] ?? '', "the container's ALIGN_OPTIONS list (LayoutPanel.js) has no baseline value, so the setting record's enum for alignItems stays [start, center, end, stretch] and Fill refuses the draft's baseline" );
		// Negative control: the shared LogicalAlignControl is not widened.
		$shared = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/components/LogicalAlignControl.js' );
		$this->assertStringNotContainsString( "value: 'baseline'", $shared );
	}
	/** @return array<string,array{0:string,1:array<string,string>,2:string}> */
	public static function layouts(): array {
		return array(
			'flex, desktop only'          => array( 'flex', array( 'desktop' => 'baseline' ), '/align-items:\s*baseline/' ),
			'flex, tablet and mobile'     => array( 'flex', array( 'tablet' => 'baseline', 'mobile' => 'baseline' ), '/@media[^{]*\{[^@]*align-items:\s*baseline/' ),
			'grid'                        => array( 'grid', array( 'desktop' => 'baseline' ), '/align-items:\s*baseline/' ),
			'stack'                       => array( 'stack', array( 'desktop' => 'baseline' ), '/align-items:\s*baseline/' ),
		);
	}

	/**
	 * @dataProvider layouts
	 * @param array<string,string> $align Per-device align-items.
	 */
	public function test_baseline_prints_in_each_layout_and_tier( string $layout, array $align, string $pattern ): void {
		$out = $this->render_block( 'sgs/container', array( 'layout' => $layout, 'alignItems' => $align ), array(), array(), '<p>x</p>', true );
		$this->assertMatchesRegularExpression( $pattern, $out['css'] . $out['html'], "baseline missing for $layout: " . substr( $out['css'], 0, 400 ) );
	}

	public function test_the_other_alignments_are_unchanged_and_print_their_own_value(): void {
		foreach ( array( 'start' => 'start', 'center' => 'center', 'end' => 'end', 'stretch' => 'stretch' ) as $set => $printed ) {
			$out = $this->render_block( 'sgs/container', array( 'layout' => 'flex', 'alignItems' => array( 'desktop' => $set ) ), array(), array(), '<p>x</p>', true );
			$this->assertMatchesRegularExpression( '/align-items:\s*' . preg_quote( $printed, '/' ) . '/', $out['css'] . $out['html'], "$set no longer prints $printed" );
			$this->assertDoesNotMatchRegularExpression( '/align-items:\s*baseline/', $out['css'] . $out['html'], "$set printed baseline" );
		}
	}

	public function test_an_unset_alignment_prints_no_align_items(): void {
		$out = $this->render_block( 'sgs/container', array( 'layout' => 'flex' ), array(), array(), '<p>x</p>', true );
		$this->assertDoesNotMatchRegularExpression( '/align-items:\s*baseline/', $out['css'] . $out['html'] );
	}

	public function test_the_baseline_option_sits_beside_the_four_existing_values(): void {
		$panel = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/container/components/LayoutPanel.js' );
		preg_match( '/const ALIGN_OPTIONS = \[(.*?)\];/s', $panel, $m );
		preg_match_all( "/value: '([a-z-]+)'/", $m[1] ?? '', $values );
		$this->assertSame( array( 'start', 'center', 'end', 'stretch', 'baseline' ), $values[1] );
	}
}
