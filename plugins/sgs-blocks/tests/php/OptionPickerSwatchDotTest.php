<?php
/**
 * sgs/option-picker colour dot (shape from the swatch slot's Shape, size, ring, tick inside) and the per-item caption line.
 *
 * Run with: vendor/bin/phpunit --filter OptionPickerSwatchDotTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class OptionPickerSwatchDotTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const ITEMS = array(
		array( 'key' => 'a', 'label' => 'A' ),
		array( 'key' => 'b', 'label' => 'B' ),
	);

	public function test_unset_prints_no_dot_rule_and_no_dot_tick_class(): void {
		$out = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS ) );
		$this->assertStringNotContainsString( 'sgs-option-picker__swatch--colour{', $out['css'] );
		$this->assertStringNotContainsString( '--sgs-op-swatch-tick', $out['css'] );
		$this->assertStringNotContainsString( 'sgs-option-picker--swatch-tick', $out['html'] );
		$this->assertStringContainsString( 'sgs-option-picker--no-tick', $out['html'] );
		$explicit = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'swatchTickInside' => false ) );
		$this->assertSame( $out['html'], $explicit['html'] );
	}

	public function test_shape_size_and_ring_print_one_scoped_rule(): void {
		$out = $this->render_block(
			'sgs/option-picker',
			array( 'optionItems' => self::ITEMS, 'pillStyle' => 'outlined', 'swatchShape' => array( 'desktop' => array( 'shape' => 'circle' ) ), 'swatchSize' => '20px', 'swatchRingWidth' => '2px', 'swatchRingColour' => '#3a2a22' )
		);
		$this->assertStringContainsString( '.wp-block-sgs-option-picker .sgs-option-picker__swatch--colour{border-radius:50%;width:20px;height:20px;border-width:2px;border-color:#3a2a22;}', $out['css'] );
	}

	public function test_a_tile_keeps_its_full_width_colour_block(): void {
		$out = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'pillStyle' => 'tile', 'swatchShape' => array( 'desktop' => array( 'shape' => 'circle' ) ), 'swatchSize' => '20px' ) );
		$this->assertStringNotContainsString( 'sgs-option-picker__swatch--colour{', $out['css'] );
	}

	public function test_tick_inside_moves_the_tick_into_the_dot(): void {
		$out = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'showSelectedTick' => true, 'swatchTickInside' => true, 'swatchTickColour' => '#ffffff' ) );
		$this->assertStringContainsString( 'sgs-option-picker--swatch-tick', $out['html'] );
		$this->assertStringContainsString( 'sgs-option-picker--no-tick', $out['html'], 'the separate tick is hidden' );
		$this->assertStringContainsString( '--sgs-op-swatch-tick:#ffffff', $out['css'] );
	}

	public function test_a_caller_supplied_caption_line_shows_under_the_option(): void {
		$out = $this->render_block(
			'sgs/option-picker',
			array( 'optionItems' => array( array( 'key' => 'a', 'label' => 'A', 'subLabel' => '£9.50' ), array( 'key' => 'b', 'label' => 'B' ) ) )
		);
		$this->assertStringContainsString( 'pill-label">A</span><span class="sgs-option-picker__sub-label">£9.50</span>', $out['html'] );
		$this->assertSame( 1, substr_count( $out['html'], 'sgs-option-picker__sub-label' ) );
	}

	public function test_hover_shift_and_still_print_scoped_and_unset_prints_none(): void {
		$off = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS ) );
		$this->assertStringNotContainsString( ':hover .sgs-option-picker__pill{transform:none', $off['css'] );
		$this->assertStringNotContainsString( '--sgs-op-text-hover', $off['css'] );
		$on = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'pillHoverOffsetX' => '-2px', 'pillHoverOffsetY' => '-2px', 'pillHoverStill' => true ) );
		$this->assertStringContainsString( '.sgs-option-picker__option:hover .sgs-option-picker__pill{transform:none;translate:-2px -2px;}', $on['css'] );
		$this->assertStringContainsString( '--sgs-op-bg-hover:var(--sgs-op-bg,transparent);--sgs-op-text-hover:currentcolor;', $on['css'] );
		$own = $this->render_block( 'sgs/option-picker', array( 'optionItems' => self::ITEMS, 'pillHoverStill' => true, 'pillTextColourHover' => '#112233' ) );
		$this->assertStringContainsString( '--sgs-op-text-hover:#112233', $own['css'], 'an explicit hover colour is kept' );
		$this->assertStringNotContainsString( '--sgs-op-text-hover:currentcolor', $own['css'] );
	}

	public function test_show_swatch_off_draws_words_only(): void {
		$tax   = array( 'pa_base' => array( 'object_types' => array( 'product' ), 'terms' => array( array( 'term_id' => 11, 'slug' => 'a', 'name' => 'A', 'meta' => array( '_sgs_swatch_color' => '#d9a86c' ) ) ) ) );
		$files = array( 'wc-attributes' => true, 'taxonomies-file' => $tax );
		$attrs = array( 'optionItems' => self::ITEMS, 'typeKey' => 'pa_base' );
		$on    = $this->render_block( 'sgs/option-picker', $attrs, array(), array(), '', false, $files );
		$off   = $this->render_block( 'sgs/option-picker', $attrs + array( 'showSwatch' => false ), array(), array(), '', false, $files );
		$this->assertStringContainsString( 'sgs-option-picker__swatch--colour', $on['html'], 'the dot renders by default, so the check is not vacuous' );
		$this->assertStringNotContainsString( 'sgs-option-picker__swatch', $off['html'] );
		$this->assertStringNotContainsString( 'sgs-option-picker__pill--has-colour', $off['html'] );
		$this->assertStringContainsString( 'pill-label">A<', $off['html'] );
		$explicit = $this->render_block( 'sgs/option-picker', $attrs + array( 'showSwatch' => true ), array(), array(), '', false, $files );
		$this->assertSame( $on['html'], $explicit['html'] );
	}
}
