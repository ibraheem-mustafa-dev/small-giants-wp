<?php
/**
 * `wp sgs panel-hint-migrate`'s rewrite (includes/class-sgs-panel-hint-folder.php): a saved sgs/timeline `panelHint` string
 * becomes `{ desktop: <string> }`, nothing else in the post changes, and a second run changes nothing.
 *
 * Run with: vendor/bin/phpunit --filter PanelHintSweepTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

if ( ! function_exists( 'serialize_block_attributes' ) ) {
	/** Core's own encoding (wp-includes/blocks.php::serialize_block_attributes). */
	function serialize_block_attributes( $block_attributes ) {
		$encoded = wp_json_encode( $block_attributes, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
		$encoded = preg_replace( '/--/', '\\u002d\\u002d', $encoded );
		$encoded = preg_replace( '/</', '\\u003c', $encoded );
		$encoded = preg_replace( '/>/', '\\u003e', $encoded );
		$encoded = preg_replace( '/&/', '\\u0026', $encoded );
		return preg_replace( '/\\\\"/', '\\u0022', $encoded );
	}
}
if ( ! function_exists( 'wp_json_encode' ) ) {
	function wp_json_encode( $data, $flags = 0, $depth = 512 ) {
		return json_encode( $data, $flags, $depth );
	}
}

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-panel-hint-folder.php';

use SGS\Blocks\Sgs_Panel_Hint_Folder;

final class PanelHintSweepTest extends TestCase {

	private function run_on( string $content ): array {
		return ( new Sgs_Panel_Hint_Folder() )->migrate_content( $content );
	}

	/** The `panelHint` of the nth sgs/timeline delimiter in some content, decoded. */
	private function hints( string $content ): array {
		preg_match_all( '#<!--\s+wp:sgs/timeline(?:\s+(\{.*?\}))?\s*/?-->#s', $content, $m );
		return array_map( static fn( string $json ): mixed => '' === $json ? null : ( json_decode( $json, true )['panelHint'] ?? null ), $m[1] );
	}

	public function test_a_saved_string_becomes_the_desktop_words_and_nothing_else_moves(): void {
		$before = '<!-- wp:paragraph --><p>Intro</p><!-- /wp:paragraph --><!-- wp:sgs/timeline {"orientation":"horizontal","panelHint":"Scroll to explore","scrollEffect":"pinned-horizontal"} /--><p>Outro</p>';
		$out    = $this->run_on( $before );
		$this->assertTrue( $out['changed'] );
		$this->assertSame(
			'<!-- wp:paragraph --><p>Intro</p><!-- /wp:paragraph --><!-- wp:sgs/timeline {"orientation":"horizontal","panelHint":{"desktop":"Scroll to explore"},"scrollEffect":"pinned-horizontal"} /--><p>Outro</p>',
			$out['content'],
			'only the hint changes: key order, neighbours and the self-closing form are kept'
		);
		$this->assertSame( array( array( 'block' => 1, 'from' => 'Scroll to explore', 'to' => array( 'desktop' => 'Scroll to explore' ) ) ), $out['changes'] );
	}

	public function test_running_it_again_changes_nothing(): void {
		$first  = $this->run_on( '<!-- wp:sgs/timeline {"panelHint":"Scroll to explore"} /-->' );
		$second = $this->run_on( $first['content'] );
		$this->assertFalse( $second['changed'], 'idempotent' );
		$this->assertSame( $first['content'], $second['content'] );
	}

	public function test_a_hint_already_per_device_and_other_blocks_are_left_alone(): void {
		$per_device = '<!-- wp:sgs/timeline {"panelHint":{"desktop":"A","mobile":"B"}} /-->';
		$kept = $this->run_on( $per_device );
		$this->assertFalse( $kept['changed'] );
		$this->assertSame( array(), $kept['skipped'], 'a per-device hint is the finished shape, not something left over' );
		$other = '<!-- wp:sgs/cart {"panelHint":"stays a string"} /--><!-- wp:sgs/timeline-item {"panelHint":"x"} /-->';
		$out   = $this->run_on( $other );
		$this->assertFalse( $out['changed'], 'negative control: only sgs/timeline is touched' );
		$this->assertSame( $other, $out['content'] );
		$none = '<!-- wp:sgs/timeline {"orientation":"horizontal"} /-->';
		$this->assertFalse( $this->run_on( $none )['changed'] );
	}

	public function test_every_timeline_in_a_post_is_moved_including_nested_and_open_close_ones(): void {
		$before = '<!-- wp:sgs/container {"x":1} --><!-- wp:sgs/timeline {"panelHint":"One"} --><!-- /wp:sgs/timeline --><!-- /wp:sgs/container --><!-- wp:sgs/timeline {"panelHint":"Two","orientation":"vertical"} /-->';
		$out    = $this->run_on( $before );
		$this->assertSame( array( array( 'desktop' => 'One' ), array( 'desktop' => 'Two' ) ), $this->hints( $out['content'] ) );
		$this->assertStringContainsString( '<!-- wp:sgs/timeline {"panelHint":{"desktop":"One"}} --><!-- /wp:sgs/timeline -->', $out['content'] );
		$this->assertCount( 2, $out['changes'] );
	}

	public function test_words_with_markup_and_quotes_survive_the_round_trip(): void {
		$words  = 'Swipe & see <b>"our"</b> story -- now';
		$before = '<!-- wp:sgs/timeline {"panelHint":' . json_encode( $words ) . '} /-->';
		$out    = $this->run_on( $before );
		$this->assertSame( array( array( 'desktop' => $words ) ), $this->hints( $out['content'] ), 'the words are the same after decoding' );
		$this->assertStringNotContainsString( '<b>', $out['content'], 'a delimiter never holds raw markup or --' );
		$this->assertStringNotContainsString( '--', str_replace( array( '<!--', '-->' ), '', $out['content'] ) );
	}

	public function test_a_blank_string_is_no_hint_and_its_key_is_dropped(): void {
		$out = $this->run_on( '<!-- wp:sgs/timeline {"orientation":"horizontal","panelHint":"  "} /-->' );
		$this->assertSame( '<!-- wp:sgs/timeline {"orientation":"horizontal"} /-->', $out['content'] );
		$this->assertSame( array( array( 'block' => 1, 'from' => '  ', 'to' => null ) ), $out['changes'] );
		$only = $this->run_on( '<!-- wp:sgs/timeline {"panelHint":""} /-->' );
		$this->assertSame( '<!-- wp:sgs/timeline /-->', $only['content'], 'no attributes left prints none' );
	}

	public function test_a_value_that_is_not_text_is_left_as_stored_and_reported(): void {
		$before = '<!-- wp:sgs/timeline {"panelHint":7} /-->';
		$out    = $this->run_on( $before );
		$this->assertFalse( $out['changed'] );
		$this->assertSame( $before, $out['content'] );
		$this->assertCount( 1, $out['skipped'] );
		$this->assertStringContainsString( 'integer', $out['skipped'][0] );
	}

	public function test_content_with_no_timeline_hint_is_returned_untouched(): void {
		$out = $this->run_on( '<p>No blocks "panelHint"</p>' );
		$this->assertFalse( $out['changed'] );
		$this->assertSame( array(), $out['changes'] );
	}

	public function test_attributes_that_are_not_valid_json_are_left_as_stored_and_reported(): void {
		$before = '<!-- wp:sgs/timeline {"panelHint":"x",} /--><!-- wp:sgs/timeline {"panelHint":"B"} /-->';
		$out    = $this->run_on( $before );
		$this->assertSame( array( array( 'desktop' => 'B' ) ), array_slice( $this->hints( $out['content'] ), 1 ), 'the good delimiter after a bad one is still moved' );
		$this->assertStringContainsString( '{"panelHint":"x",}', $out['content'], 'the bad one is untouched' );
		$this->assertCount( 1, $out['skipped'] );
	}

	public function test_a_very_long_settings_object_does_not_stop_the_sweep(): void {
		$items  = array();
		for ( $i = 0; $i < 4000; $i++ ) {
			$items[] = array( 'date' => (string) $i, 'title' => 'Entry ' . $i, 'description' => str_repeat( 'x', 40 ) );
		}
		$before = '<!-- wp:sgs/timeline ' . json_encode( array( 'entries' => $items, 'panelHint' => 'Scroll' ) ) . ' /-->';
		$out    = $this->run_on( $before );
		$this->assertTrue( $out['changed'] );
		$this->assertSame( array( array( 'desktop' => 'Scroll' ) ), $this->hints( $out['content'] ) );
	}
}
