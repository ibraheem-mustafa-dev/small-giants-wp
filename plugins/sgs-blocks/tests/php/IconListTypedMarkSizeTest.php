<?php
/**
 * Icon list: a mark typed as text (a tick written as a character) takes its own size on the icon span; unset, it takes the
 * row's text size.
 *
 * Run with: vendor/bin/phpunit --filter IconListTypedMarkSizeTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListTypedMarkSizeTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * Render a one-item list with a typed tick.
	 *
	 * @param array $extra Attributes over the base.
	 * @return array Harness output.
	 */
	private function ticked( array $extra ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'markerType' => 'emoji',
					'items'      => array(
						array(
							'text'       => 'Delivery included',
							'iconSource' => 'emoji',
							'iconName'   => "\u{2713}",
						),
					),
				),
				$extra
			)
		);
	}

	public function test_MUST_FAIL_the_mark_takes_its_own_size(): void {
		$out = $this->ticked( array( 'iconFontSize' => array( 'desktop' => 12 ) ) );

		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__icon\{[^}]*font-size:12px;?/', $out['css'] );
	}

	public function test_negative_control_unset_sizes_nothing(): void {
		$out = $this->ticked( array() );

		$this->assertDoesNotMatchRegularExpression( '/\.sgs-icon-list__icon\{[^}]*font-size/', $out['css'] );
	}
}
