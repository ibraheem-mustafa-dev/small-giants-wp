<?php
/**
 * Tests: sgs/filter-switch prints the same one-switch filter the theme prints from its Customizer settings.
 *
 * Renders the REAL src/blocks/filter-switch/render.php in the QA harness (a child process) and the theme's own
 * shop_filters_boolean_markup() in a second child process, both against the same taxonomy doubles
 * (tests/php/stubs/filter-switch-stubs.php), and compares them. The block wraps the switch in its own root (the
 * wp-block class, the query parameter and the term view.js reads); the switch markup inside it is the theme's, byte for byte.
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

	/** The theme mods a Customizer-configured attribute switch holds. */
	private const THEME_MODS = array(
		'sgs_shop_filter_boolean_enabled'   => true,
		'sgs_shop_filter_boolean_attribute' => 'lens-type',
		'sgs_shop_filter_boolean_term'      => 'polarised',
	);

	/** The same switch as block attributes. */
	private const ATTRS = array(
		'enabled'   => true,
		'attribute' => 'lens-type',
		'term'      => 'polarised',
	);

	private function with_state( array $get, array $mods, callable $run ): string {
		putenv( 'SGS_T_TERMS=' . json_encode( self::TERMS, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_T_GET=' . json_encode( (object) $get, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_T_MODS=' . json_encode( (object) $mods, JSON_THROW_ON_ERROR ) );
		try {
			return $run();
		} finally {
			putenv( 'SGS_T_TERMS' );
			putenv( 'SGS_T_GET' );
			putenv( 'SGS_T_MODS' );
		}
	}

	/** What the theme prints for these theme mods and request parameters. */
	private function theme_markup( array $mods, array $get = array() ): string {
		return $this->with_state(
			$get,
			$mods,
			fn() => (string) shell_exec(
				escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/filter-switch-stubs.php' )
				. ' ' . escapeshellarg( __DIR__ . '/stubs/filter-switch-theme-markup.php' ) . ' 2>&1'
			)
		);
	}

	/** What the block prints for these attributes and request parameters. */
	private function block_html( array $attrs, array $get = array() ): string {
		return $this->with_state(
			$get,
			array(),
			function () use ( $attrs ) {
				$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
				$attrs_f = tempnam( sys_get_temp_dir(), 'sgsfs' );
				file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
				try {
					$out = (string) shell_exec(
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

	public function test_unset_attributes_and_default_theme_mods_both_print_nothing(): void {
		$this->assertSame( '', $this->theme_markup( array() ) );
		$this->assertSame( '', $this->block_html( array() ) );
	}

	public function test_an_attribute_switch_prints_the_themes_markup_byte_for_byte(): void {
		$theme = $this->theme_markup( self::THEME_MODS );
		$this->assertStringContainsString( 'Polarised only', $theme );
		$block = $this->split_root( $this->block_html( self::ATTRS ) );
		$this->assertSame( $theme, $block['inner'] );
	}

	public function test_the_root_carries_the_wp_block_class_and_what_view_js_reads(): void {
		$root = $this->split_root( $this->block_html( self::ATTRS ) )['attrs'];
		$this->assertStringContainsString( 'class="sgs-filter-switch"', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch=""', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch-param="filter_lens-type"', $root );
		$this->assertStringContainsString( 'data-sgs-filter-switch-term="polarised"', $root );
	}

	public function test_a_tag_switch_with_its_own_words_matches_the_theme_and_uses_the_tags_parameter(): void {
		$mods  = array(
			'sgs_shop_filter_boolean_enabled' => true,
			'sgs_shop_filter_boolean_source'  => 'tag',
			'sgs_shop_filter_boolean_term'    => 'sale',
			'sgs_shop_filter_boolean_label'   => 'Show sale items',
		);
		$attrs = array( 'source' => 'tag', 'term' => 'sale', 'label' => 'Show sale items' );
		$block = $this->split_root( $this->block_html( $attrs ) );
		$this->assertSame( $this->theme_markup( $mods ), $block['inner'] );
		$this->assertStringContainsString( 'Show sale items', $block['inner'] );
		$this->assertStringContainsString( 'data-sgs-filter-switch-param="tags"', $block['attrs'] );
	}

	public function test_a_tag_switch_without_words_reads_the_tag_name_and_only(): void {
		$block = $this->split_root( $this->block_html( array( 'source' => 'tag', 'term' => 'sale' ) ) );
		$this->assertStringContainsString( 'On sale only', $block['inner'] );
	}

	public function test_the_switch_is_on_when_the_request_already_carries_the_term(): void {
		$get   = array( 'filter_lens-type' => 'photochromic,polarised' );
		$theme = $this->theme_markup( self::THEME_MODS, $get );
		$this->assertStringContainsString( ' checked aria-checked="true"', $theme );
		$this->assertSame( $theme, $this->split_root( $this->block_html( self::ATTRS, $get ) )['inner'] );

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

	public function test_the_block_declares_the_five_attributes_and_no_position(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/filter-switch/block.json' ), true );
		$this->assertSame( 'sgs/filter-switch', $json['name'] );
		$this->assertSame( array( 'enabled', 'source', 'attribute', 'term', 'label' ), array_keys( $json['attributes'] ) );
		$this->assertTrue( $json['attributes']['enabled']['default'] );
		$this->assertSame( 'attribute', $json['attributes']['source']['default'] );
		foreach ( array( 'attribute', 'term', 'label' ) as $text ) {
			$this->assertSame( '', $json['attributes'][ $text ]['default'] );
		}
	}
}
