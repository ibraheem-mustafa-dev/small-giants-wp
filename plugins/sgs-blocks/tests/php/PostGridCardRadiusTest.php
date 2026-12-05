<?php
/**
 * Tests: the post grid's card corner radius (`cardRadius`), edited through SgsBorderControl's radius row.
 *
 * Border Task 4, part D. The radius feeds the `--sgs-card-radius` custom properties every card, card image and list-card corner
 * in style.css reads, so it stays a custom property, now per device and per corner. Each case renders the real render.php.
 * The saved values of today's content are a length (a string) or none; the recorded output of the code before this change was
 * `<root>{--sgs-card-radius:12px;}` for "12px" and `<root>{--sgs-card-radius:1.5rem;}` for "1.5rem", and nothing for unset.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PostGridCardRadiusTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * @param array<string, mixed> $attrs Post grid attributes.
	 * @return array{css: string, root: string} The CSS and the block's root selector.
	 */
	private function render_grid( array $attrs ): array {
		$out = $this->render_block( 'sgs/post-grid', $attrs );
		$this->assertSame( 1, preg_match( '/sgs-post-grid-[0-9a-f]{8}/', $out['html'], $m ), 'no scope class' );
		return array(
			'css'  => $out['css'],
			'root' => '.' . $m[0] . '.wp-block-sgs-post-grid',
		);
	}

	/** A saved length renders exactly what it rendered before. */
	public function test_a_saved_length_prints_the_one_custom_property_it_always_printed(): void {
		$twelve = $this->render_grid( array( 'cardRadius' => '12px' ) );
		$this->assertStringContainsString( $twelve['root'] . '{--sgs-card-radius:12px;}', $twelve['css'] );
		$rem = $this->render_grid( array( 'cardRadius' => '1.5rem' ) );
		$this->assertStringContainsString( $rem['root'] . '{--sgs-card-radius:1.5rem;}', $rem['css'] );
		// A bare number is pixels, as the length helper always read it.
		$bare = $this->render_grid( array( 'cardRadius' => '9' ) );
		$this->assertStringContainsString( $bare['root'] . '{--sgs-card-radius:9px;}', $bare['css'] );
	}

	public function test_unset_prints_nothing_so_the_stylesheet_keeps_its_default(): void {
		$out = $this->render_grid( array() );
		$this->assertStringNotContainsString( '--sgs-card-radius', $out['css'] );
	}

	/** A corner box per device: each device prints the corners it sets, in a media rule for tablet and mobile. */
	public function test_per_corner_and_per_device_values_print_as_corner_properties_in_media_rules(): void {
		$out = $this->render_grid(
			array(
				'cardRadius' => array(
					'desktop' => array(
						'topLeft'     => '16px',
						'topRight'    => '16px',
						'bottomRight' => '4',
						'bottomLeft'  => '4px',
					),
					'tablet'  => array( 'topLeft' => '8px' ),
					'mobile'  => '2px',
				),
			)
		);
		$root = $out['root'];
		$this->assertStringContainsString( $root . '{--sgs-card-radius-top-left:16px;--sgs-card-radius-top-right:16px;--sgs-card-radius-bottom-right:4px;--sgs-card-radius-bottom-left:4px;}', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media[^{]*1023[^{]*\{' . preg_quote( $root, '/' ) . '\{--sgs-card-radius-top-left:8px;\}\}/', $out['css'] );
		// A device that holds one length sets the length and every corner, so it overrides corners an earlier device set alone.
		$this->assertMatchesRegularExpression( '/@media[^{]*767[^{]*\{' . preg_quote( $root, '/' ) . '\{--sgs-card-radius:2px;--sgs-card-radius-top-left:2px;--sgs-card-radius-top-right:2px;--sgs-card-radius-bottom-right:2px;--sgs-card-radius-bottom-left:2px;\}\}/', $out['css'] );
		// No inline style attribute carries it.
		$html = $this->render_block( 'sgs/post-grid', array( 'cardRadius' => '12px' ) )['html'];
		$this->assertDoesNotMatchRegularExpression( '/style="[^"]*--sgs-card-radius/', $html );
	}

	/** An unsafe value never reaches the declaration. */
	public function test_an_unsafe_corner_value_is_dropped(): void {
		$out = $this->render_grid( array( 'cardRadius' => array( 'desktop' => array( 'topLeft' => '1px;}body{x:y' ) ) ) );
		$this->assertStringNotContainsString( 'body{x:y', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-card-radius-top-left', $out['css'] );
	}
}
