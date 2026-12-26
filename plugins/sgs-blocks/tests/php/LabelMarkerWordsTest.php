<?php
/**
 * Sgs/label: a label with a leading marker holds its words in one element beside the marker, so a wrapped line starts
 * level with the first; a label without one prints as before.
 *
 * Run with: vendor/bin/phpunit --filter LabelMarkerWordsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * The words box of a marked label.
 */
final class LabelMarkerWordsTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * Render a label with the given extra attributes.
	 *
	 * @param array $extra Attributes merged over the label text.
	 * @return array{html:string,css:string}
	 */
	private function label( array $extra ): array {
		return $this->render_block( 'sgs/label', array_merge( array( 'text' => 'Why wholesalers work with us' ), $extra ) );
	}

	/**
	 * Each marker shape leaves the words' box the width beside the marker and its gap.
	 */
	public function test_words_box_takes_what_the_marker_leaves(): void {
		$cases = array(
			'line' => array(
				array(
					'markerShape' => 'line',
					'lineLength'  => '32px',
					'dotGap'      => '12px',
				),
				'calc(100% - 32px - 12px + 0.5px)',
			),
			'dot'  => array( array(), 'calc(100% - 7px - 8px + 0.5px)' ),
			'icon' => array(
				array(
					'markerShape' => 'icon',
					'markerIcon'  => 'check',
					'dotSize'     => '18px',
				),
				'calc(100% - 18px - 8px + 0.5px)',
			),
		);
		foreach ( $cases as $shape => $case ) {
			$out = $this->label( array_merge( array( 'dot' => true ), $case[0] ) );

			$this->assertStringContainsString( '<span class="sgs-label__words">Why wholesalers work with us</span></span>', $out['html'], $shape );
			$this->assertStringContainsString( '>.sgs-label__words{max-width:' . $case[1] . ';}', $out['css'], $shape );
		}
	}

	/**
	 * No marker, no extra element and no extra rule.
	 */
	public function test_unmarked_label_is_unchanged(): void {
		$out = $this->label( array() );

		$this->assertStringContainsString( '>Why wholesalers work with us</span>', $out['html'] );
		$this->assertStringNotContainsString( 'sgs-label__words', $out['html'] . $out['css'] );
	}
}
