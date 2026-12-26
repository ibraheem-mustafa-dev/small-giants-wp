<?php
/**
 * Tests: sgs/filter-switch prints the one-switch filter the theme's panel rules draw.
 *
 * Renders the REAL src/blocks/filter-switch/render.php in the QA harness (a child process) against taxonomy doubles
 * (tests/php/stubs/filter-switch-stubs.php). The block wraps the switch in its own root (the wp-block class, the query
 * parameter and the term view.js reads); the switch markup inside it is pinned below byte for byte, because the theme's
 * `.sgs-shop-filters__bool-filter*` rules in assets/css/woocommerce.css select on exactly those classes.
 *
 * Run with:
 *   vendor/bin/phpunit --filter FilterSwitchRenderTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class FilterSwitchRenderTest extends TestCase {

	private const TERMS = array(
		'pa_lens-type' => array( 'polarised' => 'Polarised', 'photochromic' => 'Photochromic' ),
		'product_tag'  => array( 'sale' => 'On sale' ),
	);

	/** The switch markup the theme's stylesheet draws, for the words and the on/off state. */
	private static function switch_markup( string $words, bool $on = false ): string {
		return '<div class="sgs-shop-filters__bool-filter"><label class="sgs-shop-filters__bool-filter-label">'
			. '<input type="checkbox" role="switch" class="sgs-shop-filters__bool-filter-input sgs-focus-source"' . ( $on ? ' checked' : '' ) . ' aria-checked="' . ( $on ? 'true' : 'false' ) . '">'
			. '<span class="sgs-shop-filters__bool-filter-switch sgs-focus-proxy" aria-hidden="true"></span>'
			. '<span class="sgs-shop-filters__bool-filter-text">' . $words . '</span></label></div>';
	}

	/** An attribute switch as block attributes. */
	private const ATTRS = array(
		'enabled'   => true,
		'attribute' => 'lens-type',
		'term'      => 'polarised',
	);

	private function with_state( array $get, callable $run ): string {
		putenv( 'SGS_T_TERMS=' . json_encode( self::TERMS, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_T_GET=' . json_encode( (object) $get, JSON_THROW_ON_ERROR ) );
		try {
			return $run();
		} finally {
			putenv( 'SGS_T_TERMS' );
			putenv( 'SGS_T_GET' );
		}
	}

	/** What the block prints for these attributes and request parameters. */
	private function block_html( array $attrs, array $get = array() ): string {
		return $this->with_state(
			$get,
			function () use ( $attrs ) {
				$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
				$attrs_f = tempnam( sys_get_temp_dir(), 'sgsfs' );
				file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
				try {
					$out = (string) sgs_shell_exec(
						escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/filter-switch-stubs.php' )
						. ' ' . escapeshellarg( $harness ) . ' --slug sgs/filter-switch --attrs-file ' . escapeshellarg( $attrs_f ) . ' 2>&1'
					);
				} finally {
					@unlink( $attrs_f );
				}
				$decoded = json_decode( $out, true );
				$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
				$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
				return trim( (string) $decoded['html'] );
			}
		);
	}

	/** The switch markup inside the block's root, and the root's opening tag. */
	private function split_root( string $html ): array {
		$this->assertSame( 1, preg_match( '/^<div ([^>]*)>(.*)<\/div>$/s', $html, $m ), 'one root div: ' . $html );
		return array( 'attrs' => $m[1], 'inner' => $m[2] );
	}

	public function test_unset_attributes_print_nothing(): void {
		$this->assertSame( '', $this->block_html( array() ) );
	}

	public function test_an_attribute_switch_prints_the_markup_the_themes_rules_draw_byte_for_byte(): void {
		$block = $this->split_root( $this->block_html( self::ATTRS ) );
		$this->assertSame( self::switch_markup( 'Polarised only' ), $block['inner'] );
	}

	public function test_the_root_carries_the_wp_block_class_and_what_view_js_reads(): void {
		$root = $this->split_root( $this->block_html( self::ATTRS ) )['attrs'];
		$this->assertStringContainsString( 'class="sgs-filter-switch"', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch=""', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch-param="filter_lens-type"', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch-term="polarised"', $root );
	}

	public function test_a_tag_switch_with_its_own_words_uses_the_tags_parameter(): void {
		$attrs = array( 'source' => 'tag', 'term' => 'sale', 'label' => 'Show sale items' );
		$block = $this->split_root( $this->block_html( $attrs ) );
		$this->assertSame( self::switch_markup( 'Show sale items' ), $block['inner'] );
		$this->assertStringContainsString( 'data-sgs-filter-switch-param="tags"', $block['attrs'] );
	}

	public function test_a_tag_switch_without_words_reads_the_tag_name_and_only(): void {
		$block = $this->split_root( $this->block_html( array( 'source' => 'tag', 'term' => 'sale' ) ) );
		$this->assertStringContainsString( 'On sale only', $block['inner'] );
	}

	public function test_the_switch_is_on_when_the_request_already_carries_the_term(): void {
		$get = array( 'filter_lens-type' => 'photochromic,polarised' );
		$this->assertSame( self::switch_markup( 'Polarised only', true ), $this->split_root( $this->block_html( self::ATTRS, $get ) )['inner'] );

		$other = array( 'filter_lens-type' => 'photochromic' );
		$this->assertStringContainsString( 'aria-checked="false"', $this->split_root( $this->block_html( self::ATTRS, $other ) )['inner'] );
	}

	public function test_what_cannot_be_filtered_prints_nothing(): void {
		$this->assertSame( '', $this->block_html( array( 'enabled' => false ) + self::ATTRS ), 'switched off' );
		$this->assertSame( '', $this->block_html( array( 'term' => '' ) + self::ATTRS ), 'no term' );
		$this->assertSame( '', $this->block_html( array( 'attribute' => '' ) + self::ATTRS ), 'an attribute switch with no attribute' );
		$this->assertSame( '', $this->block_html( array( 'attribute' => 'missing' ) + self::ATTRS ), 'an attribute this site does not have' );
		$this->assertSame( '', $this->block_html( array( 'term' => 'no-such-term' ) + self::ATTRS ), 'a term this site does not have' );
	}

	public function test_the_words_are_escaped(): void {
		$html = $this->block_html( array( 'label' => '<b>x</b> "y"' ) + self::ATTRS );
		$this->assertStringNotContainsString( '<b>', $html );
		$this->assertStringContainsString( '&lt;b&gt;x&lt;/b&gt;', $html );
	}

	public function test_a_saved_track_width_sizes_the_track_and_moves_the_knob_to_its_end(): void {
		$block = $this->split_root( $this->block_html( array( 'trackWidth' => '42px' ) + self::ATTRS ) );
		$this->assertSame( 1, preg_match( '/^class="(?:[^"]* )?(sgs-fsw-[0-9a-f]{8})"/', $block['attrs'], $m ), $block['attrs'] );
		$root  = '.' . $m[1] . ' .sgs-shop-filters__bool-filter';
		$style = "<style>{$root}-switch,{$root}-input{width:42px;}{$root}-input:checked + .sgs-shop-filters__bool-filter-switch::before{transform:translateX(max(0px,calc(42px - 24px)));}</style>";
		$this->assertSame( $style . self::switch_markup( 'Polarised only' ), $block['inner'], 'the style sits inside the root, so the block keeps its place among its siblings' );
	}

	public function test_a_width_that_is_no_length_prints_no_style(): void {
		$html = $this->block_html( array( 'trackWidth' => '42px;}body{display:none' ) + self::ATTRS );
		$this->assertStringNotContainsString( '<style>', $html );
		$this->assertStringNotContainsString( 'sgs-fsw-', $html );
	}

	public function test_the_block_declares_its_six_attributes_and_no_position(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/filter-switch/block.json' ), true );
		$this->assertSame( 'sgs/filter-switch', $json['name'] );
		$this->assertSame( array( 'enabled', 'source', 'attribute', 'term', 'label', 'trackWidth' ), array_keys( $json['attributes'] ) );
		$this->assertTrue( $json['attributes']['enabled']['default'] );
		$this->assertSame( 'attribute', $json['attributes']['source']['default'] );
		foreach ( array( 'attribute', 'term', 'label', 'trackWidth' ) as $text ) {
			$this->assertSame( '', $json['attributes'][ $text ]['default'] );
		}
	}
}
