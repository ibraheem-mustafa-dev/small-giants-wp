<?php
/**
 * sgs/timeline: the date's hover follows the whole block (default) or the date itself, and the year ring has its own hover ground.
 *
 * `dateHoverTrigger` mirrors sgs/process-steps `numberHoverTrigger`: 'block' (default, today's output) keys the date's hover
 * colour on the root being hovered, 'date' keys it on the date. `dateRingBackgroundColourHover` (+ Gradient) is the ring's hover
 * ground (horizontal timelines), keyed on the same trigger. An unset setting prints exactly what renders today.
 *
 * Run with: vendor/bin/phpunit --filter TimelineDateHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TimelineDateHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const GRADIENT = 'linear-gradient(90deg,#f00,#00f)';

	private function block( array $extra ): array {
		$out = $this->render_block(
			'sgs/timeline',
			array_merge( array( 'entries' => array( array( 'date' => '2020', 'title' => 'Opened', 'description' => 'We opened', 'icon' => '', 'image' => 0 ) ) ), $extra )
		);
		$this->assertStringContainsString( 'sgs-timeline__date', $out['html'], 'positive control: the entry rendered' );
		return $out;
	}

	private function horizontal( array $extra ): array {
		return $this->block( array_merge( array( 'orientation' => 'horizontal' ), $extra ) );
	}

	/** The scope class is a hash of the attributes; two renders compare once it is normalised. */
	private function normal( string $css ): string {
		return (string) preg_replace( '/sgs-tl-[0-9a-f]{8}/', 'sgs-tl-X', $css );
	}

	public function test_block_trigger_keys_the_date_hover_on_the_root_as_today(): void {
		$css = $this->block( array( 'dateColourHover' => '#445566' ) )['css'];

		$this->assertMatchesRegularExpression( '/\.sgs-tl-[0-9a-f]{8}\.sgs-timeline:hover \.sgs-timeline__date\{color:#445566\}/', $css, 'root-keyed date hover' );
		$this->assertDoesNotMatchRegularExpression( '/__date:hover/', $css, 'negative control: nothing keyed on the date itself' );
	}

	public function test_unset_and_block_print_the_same_css(): void {
		$extra = array( 'dateColourHover' => '#445566', 'titleColourHover' => '#112233', 'dateColour' => '#abcdef' );
		$unset = $this->block( $extra );
		$block = $this->block( array_merge( $extra, array( 'dateHoverTrigger' => 'block' ) ) );

		$this->assertSame( $this->normal( $unset['css'] ), $this->normal( $block['css'] ), 'the explicit default prints what an unset one does' );
		$this->assertSame( $this->normal( $unset['html'] ), $this->normal( $block['html'] ), 'same markup' );
	}

	public function test_the_default_trigger_keeps_the_scope_class_it_had(): void {
		$unset = $this->block( array( 'dateColourHover' => '#445566' ) );
		$block = $this->block( array( 'dateColourHover' => '#445566', 'dateHoverTrigger' => 'block' ) );
		$date  = $this->block( array( 'dateColourHover' => '#445566', 'dateHoverTrigger' => 'date' ) );

		preg_match( '/sgs-tl-[0-9a-f]{8}/', $unset['html'], $a );
		preg_match( '/sgs-tl-[0-9a-f]{8}/', $block['html'], $b );
		preg_match( '/sgs-tl-[0-9a-f]{8}/', $date['html'], $c );
		$this->assertSame( $a[0], $b[0], 'an explicit default does not change the class suffix' );
		$this->assertNotSame( $a[0], $c[0], 'negative control: a real change does' );
	}

	public function test_date_trigger_keys_the_date_hover_on_the_date(): void {
		$css = $this->block( array( 'dateColourHover' => '#445566', 'dateHoverTrigger' => 'date' ) )['css'];

		$this->assertMatchesRegularExpression( '/\.sgs-tl-[0-9a-f]{8}\.sgs-timeline \.sgs-timeline__date:hover\{color:#445566\}/', $css, 'date-keyed hover' );
		$this->assertDoesNotMatchRegularExpression( '/sgs-timeline:hover \.sgs-timeline__date/', $css, 'the root no longer triggers the date' );
	}

	public function test_date_trigger_moves_only_the_date_not_title_or_description(): void {
		$css = $this->block(
			array(
				'dateHoverTrigger'           => 'date',
				'dateColourHover'            => '#445566',
				'titleColourHover'           => '#112233',
				'descriptionTextColourHover' => '#00aa00',
			)
		)['css'];

		$this->assertMatchesRegularExpression( '/sgs-timeline:hover \.sgs-timeline__title\{color:#112233\}/', $css, 'title hover stays on the root' );
		$this->assertMatchesRegularExpression( '/sgs-timeline:hover \.sgs-timeline__description\{color:#00aa00\}/', $css, 'description hover stays on the root' );
		$this->assertMatchesRegularExpression( '/__date:hover\{color:#445566\}/', $css );
	}

	public function test_date_trigger_carries_the_block_wide_hover_colour_to_the_date_itself(): void {
		$css = $this->block( array( 'textColourHover' => '#778899', 'dateHoverTrigger' => 'date' ) )['css'];

		$this->assertMatchesRegularExpression( '/__date:hover\{color:#778899\}/', $css, 'the generic hover colour is the date\'s when it has none of its own' );
		$this->assertMatchesRegularExpression( '/sgs-timeline:hover \.sgs-timeline__title\{color:#778899\}/', $css, 'the title still follows the block' );
	}

	public function test_date_trigger_gradient_hover_prints_with_its_fallback_on_the_date(): void {
		$css = $this->block( array( 'dateColourHoverGradient' => self::GRADIENT, 'dateHoverTrigger' => 'date' ) )['css'];

		$this->assertMatchesRegularExpression( '/__date:hover\{background-image:linear-gradient\(90deg,#f00,#00f\);-webkit-background-clip:text;background-clip:text;color:transparent[^}]*\}/', $css, 'gradient hover on the date' );
		$this->assertDoesNotMatchRegularExpression( '/sgs-timeline:hover \.sgs-timeline__date/', $css );
	}

	public function test_date_trigger_without_a_hover_colour_prints_no_hover_rule(): void {
		$css = $this->block( array( 'dateHoverTrigger' => 'date' ) )['css'];

		$this->assertStringNotContainsString( '__date:hover', $css, 'negative control' );
	}

	public function test_an_unknown_trigger_value_is_the_default(): void {
		$css = $this->block( array( 'dateColourHover' => '#445566', 'dateHoverTrigger' => 'sideways' ) )['css'];

		$this->assertMatchesRegularExpression( '/sgs-timeline:hover \.sgs-timeline__date\{color:#445566\}/', $css );
	}

	public function test_ring_hover_ground_follows_the_block_by_default(): void {
		$css = $this->horizontal( array( 'dateRingBackgroundColourHover' => '#aabbcc' ) )['css'];

		$this->assertMatchesRegularExpression( '/\.sgs-tl-[0-9a-f]{8}\.sgs-timeline:hover \.sgs-timeline__date\{background-color:#aabbcc\}/', $css );
	}

	public function test_ring_hover_ground_follows_the_date_when_the_date_is_the_trigger(): void {
		$css = $this->horizontal( array( 'dateRingBackgroundColourHover' => '#aabbcc', 'dateHoverTrigger' => 'date' ) )['css'];

		$this->assertMatchesRegularExpression( '/\.sgs-tl-[0-9a-f]{8}\.sgs-timeline \.sgs-timeline__date:hover\{background-color:#aabbcc\}/', $css );
		$this->assertDoesNotMatchRegularExpression( '/sgs-timeline:hover \.sgs-timeline__date\{background/', $css );
	}

	public function test_ring_hover_ground_gradient_wins_over_the_flat_colour(): void {
		$css = $this->horizontal(
			array(
				'dateRingBackgroundColourHover'         => '#aabbcc',
				'dateRingBackgroundColourHoverGradient' => self::GRADIENT,
				'dateHoverTrigger'                      => 'date',
			)
		)['css'];

		$this->assertMatchesRegularExpression( '/__date:hover\{background-image:linear-gradient\(90deg,#f00,#00f\)\}/', $css );
		$this->assertDoesNotMatchRegularExpression( '/__date:hover\{background-color:#aabbcc/', $css );
	}

	public function test_ring_hover_ground_prints_nothing_when_unset_or_vertical(): void {
		$unset = $this->horizontal( array( 'dateRingBackgroundColour' => '#102030' ) )['css'];
		$this->assertDoesNotMatchRegularExpression( '/__date:hover\{background|sgs-timeline:hover \.sgs-timeline__date\{background/', $unset, 'unset: no hover ground' );

		$vertical = $this->block( array( 'dateRingBackgroundColourHover' => '#aabbcc' ) )['css'];
		$this->assertDoesNotMatchRegularExpression( '/#aabbcc/', $vertical, 'the ring is horizontal-only' );
	}

	public function test_an_unset_ring_hover_leaves_the_horizontal_output_untouched(): void {
		$extra = array( 'dateRingBackgroundColour' => '#102030', 'dateRingSize' => array( 'desktop' => '48' ) );
		$a     = $this->horizontal( $extra );
		$b     = $this->horizontal( array_merge( $extra, array( 'dateHoverTrigger' => 'block' ) ) );

		$this->assertSame( $this->normal( $a['css'] ), $this->normal( $b['css'] ) );
	}
}
