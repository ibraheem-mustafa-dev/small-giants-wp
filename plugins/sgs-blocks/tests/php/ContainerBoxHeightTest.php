<?php
/**
 * Tests: the shared container wrapper paints a fixed height and a height ceiling.
 *
 * `boxHeight` and `boxMaxHeight` are per-device tier objects. On a block that declares them the wrapper prints
 * `height` and `max-height` in a scoped rule on the outer box, one rule per tier that differs from the tier above,
 * and never as an inline style. A block that does not declare them (a composite whose own `height` setting sizes one
 * of its parts) gets nothing.
 *
 * Each test runs in its own process because it loads a real-shaped `WP_Block`.
 *
 * Run with:
 *   vendor/bin/phpunit --filter ContainerBoxHeightTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\RunInSeparateProcess;
use PHPUnit\Framework\TestCase;

if ( ! function_exists( 'wp_json_encode' ) ) {
	/**
	 * Minimal wp_json_encode() stub: the uid is derived from this.
	 *
	 * @param mixed $data Data to encode.
	 * @return string|false
	 */
	function wp_json_encode( $data ) {
		return json_encode( $data ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- test stub.
	}
}

if ( ! function_exists( 'wp_style_engine_get_styles' ) ) {
	/**
	 * Deterministic wp_style_engine_get_styles() stub for the base-spacing
	 * (padding/margin) scoped-rule path (Spec 32, no-inline contract).
	 * Supports the 'spacing' => ['padding'=>[...], 'margin'=>[...]] shape that
	 * SGS_Container_Wrapper actually passes.
	 *
	 * @param array $styles  Style-engine style tree.
	 * @param array $options Must contain 'selector'.
	 * @return array{css: string}
	 */
	function wp_style_engine_get_styles( array $styles, array $options = array() ): array {
		$selector = $options['selector'] ?? '';
		$decls    = array();
		foreach ( array( 'padding', 'margin' ) as $box_prop ) {
			if ( empty( $styles['spacing'][ $box_prop ] ) || ! is_array( $styles['spacing'][ $box_prop ] ) ) {
				continue;
			}
			foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
				if ( isset( $styles['spacing'][ $box_prop ][ $side ] ) && '' !== $styles['spacing'][ $box_prop ][ $side ] ) {
					$decls[] = $box_prop . '-' . $side . ':' . $styles['spacing'][ $box_prop ][ $side ];
				}
			}
		}
		if ( ! $decls || '' === $selector ) {
			return array( 'css' => '' );
		}
		return array( 'css' => $selector . '{' . implode( ';', $decls ) . ';}' );
	}
}

require_once SGS_BLOCKS_PLUGIN_DIR . '/includes/class-sgs-container-wrapper.php';

/**
 * Fixed height and height ceiling on the wrapper's outer box.
 */
final class ContainerBoxHeightTest extends TestCase {

	/** A `height` or `max-height` declaration that is not the tail of `min-height`, `line-height` or another property. */
	private const HEIGHT_DECL = '(?<![\w-])%s:%s(?![\w.%%])';

	/**
	 * A block whose type declares the given attributes.
	 *
	 * @param string   $name     Block name.
	 * @param string[] $declared Attribute names the block type declares.
	 * @return WP_Block
	 */
	private function block( string $name, array $declared ): WP_Block {
		require_once __DIR__ . '/fixtures/wp-block-band-stub.php';
		$block                         = sgs_test_band_block( $name );
		$block->block_type->attributes = array_fill_keys( $declared, array( 'type' => 'object' ) );
		return $block;
	}

	/**
	 * The CSS the wrapper printed, without the element markup.
	 *
	 * @param string $html Wrapper output.
	 * @return string
	 */
	private function css( string $html ): string {
		preg_match_all( '#<style[^>]*>(.*?)</style>#s', $html, $m );
		return implode( "\n", $m[1] );
	}

	/**
	 * Whether the CSS declares `$prop: $value` as a whole declaration.
	 *
	 * @param string $css   CSS text.
	 * @param string $prop  Property.
	 * @param string $value Value.
	 * @return bool
	 */
	private function declares( string $css, string $prop, string $value ): bool {
		return 1 === preg_match( '/' . sprintf( self::HEIGHT_DECL, preg_quote( $prop, '/' ), preg_quote( $value, '/' ) ) . '/', $css );
	}

	#[RunInSeparateProcess]
	public function test_a_fixed_height_and_a_ceiling_print_scoped_rules_on_the_outer_box(): void {
		$block = $this->block( 'sgs/container', array( 'minHeight', 'boxHeight', 'boxMaxHeight' ) );
		$html  = SGS_Container_Wrapper::render(
			array(
				'boxHeight'    => array( 'desktop' => '130px' ),
				'boxMaxHeight' => array( 'desktop' => '60vh' ),
			),
			$block,
			'<p>x</p>',
			'section'
		);
		$css = $this->css( $html );

		$this->assertMatchesRegularExpression( '/sgs-container-[0-9a-f]{8}/', $html, 'the box gets its own class to scope the rule' );
		preg_match( '/sgs-container-[0-9a-f]{8}/', $html, $uid );
		$this->assertMatchesRegularExpression( '/\.' . $uid[0] . '\{[^}]*(?<![\w-])height:130px/', $css, 'height sits in a rule on the box itself' );
		$this->assertMatchesRegularExpression( '/\.' . $uid[0] . '\{[^}]*(?<![\w-])max-height:60vh/', $css, 'max-height sits in a rule on the box itself' );
		$this->assertStringNotContainsString( 'style="', $html, 'no inline style (Spec 32)' );
		$this->assertStringNotContainsString( '@container', $css, 'a box cannot be styled by a query on its own size' );
	}

	#[RunInSeparateProcess]
	public function test_a_bare_number_is_pixels_and_each_tier_prints_only_where_it_differs(): void {
		$block = $this->block( 'sgs/container', array( 'minHeight', 'boxHeight', 'boxMaxHeight' ) );
		$css   = $this->css(
			SGS_Container_Wrapper::render(
				array( 'boxHeight' => array( 'desktop' => 400, 'tablet' => '400px', 'mobile' => '240px' ) ),
				$block,
				'<p>x</p>',
				'section'
			)
		);

		$this->assertTrue( $this->declares( $css, 'height', '400px' ), 'a bare number is read as pixels' );
		$this->assertSame( 1, preg_match_all( '/(?<![\w-])height:400px/', $css ), 'a tablet value equal to desktop prints no second rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^@]*(?<![\w-])height:240px/', $css, 'the mobile value prints inside a media rule' );
		$this->assertFalse( $this->declares( $css, 'max-height', '400px' ), 'an unset ceiling prints nothing' );
	}

	#[RunInSeparateProcess]
	public function test_a_fixed_height_passes_the_height_to_the_content(): void {
		$block = $this->block( 'sgs/container', array( 'minHeight', 'boxHeight', 'boxMaxHeight' ) );
		$fixed = SGS_Container_Wrapper::render( array( 'boxHeight' => array( 'desktop' => '300px' ) ), $block, '<p>x</p>', 'section' );
		$cap   = SGS_Container_Wrapper::render( array( 'boxMaxHeight' => array( 'desktop' => '300px' ) ), $block, '<p>x</p>', 'section' );

		$this->assertStringContainsString( 'sgs-container--sized', $fixed, 'a fixed height marks the box as sized, so a child set to fill it fills it' );
		$this->assertStringNotContainsString( 'sgs-container--sized', $cap, 'a ceiling alone gives the box no height of its own' );
	}

	#[RunInSeparateProcess]
	public function test_a_box_asked_to_fill_a_stretch_is_marked_sized(): void {
		$block = $this->block( 'sgs/container', array( 'minHeight', 'boxHeight', 'boxMaxHeight' ) );
		$asked = SGS_Container_Wrapper::render( array( 'bandFillsBox' => true ), $block, '<p>x</p>', 'section' );
		$off   = SGS_Container_Wrapper::render( array( 'bandFillsBox' => false ), $block, '<p>x</p>', 'section' );

		$this->assertStringContainsString( 'sgs-container--sized', $asked, 'the band takes the height the parent gives the box' );
		$this->assertStringNotContainsString( 'sgs-container--sized', $off, 'off leaves the band at the height of its content' );
	}

	#[RunInSeparateProcess]
	public function test_a_block_that_does_not_declare_the_settings_prints_nothing(): void {
		// A composite whose own `height` setting sizes one of its parts, and which carries stray box values.
		$block = $this->block( 'sgs/before-after', array( 'height', 'minHeight' ) );
		$html  = SGS_Container_Wrapper::render(
			array(
				'height'       => '480px',
				'boxHeight'    => array( 'desktop' => '130px' ),
				'boxMaxHeight' => array( 'desktop' => '60vh' ),
			),
			$block,
			'<p>x</p>',
			'section'
		);
		$css = $this->css( $html );

		$this->assertFalse( $this->declares( $css, 'height', '130px' ) );
		$this->assertFalse( $this->declares( $css, 'height', '480px' ), 'the block\'s own height setting never reaches the wrapper' );
		$this->assertFalse( $this->declares( $css, 'max-height', '60vh' ) );
		$this->assertStringNotContainsString( 'sgs-container--sized', $html );
	}

	#[RunInSeparateProcess]
	public function test_empty_and_hostile_values_print_no_declaration(): void {
		$block = $this->block( 'sgs/container', array( 'minHeight', 'boxHeight', 'boxMaxHeight' ) );
		$empty = SGS_Container_Wrapper::render(
			array( 'boxHeight' => array(), 'boxMaxHeight' => array( 'desktop' => '' ) ),
			$block,
			'<p>x</p>',
			'section'
		);
		$this->assertDoesNotMatchRegularExpression( '/(?<![\w-])(max-)?height:/', $this->css( $empty ), 'empty settings print nothing' );
		$this->assertStringNotContainsString( 'sgs-container--sized', $empty );

		$hostile = SGS_Container_Wrapper::render(
			array( 'boxHeight' => array( 'desktop' => '10px}body{display:none', 'mobile' => '</style><script>alert(1)</script>' ) ),
			$block,
			'<p>x</p>',
			'section'
		);
		$this->assertStringNotContainsString( 'display:none', $hostile );
		$this->assertStringNotContainsString( '<script', $hostile );
	}
}
