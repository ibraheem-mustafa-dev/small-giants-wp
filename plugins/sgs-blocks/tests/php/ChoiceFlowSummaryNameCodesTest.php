<?php
/**
 * Sgs/choice-flow's summaryNameCodes (Spec 43 FR-43-19): the stage aside carries data-name-codes="1" only when the
 * setting is on, so summary.js names a short code with its attribute ("Gold · Size M"); off, the markup is as it was.
 *
 * Run with: vendor/bin/phpunit --filter ChoiceFlowSummaryNameCodesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * Choice-flow summary: name short codes.
 */
final class ChoiceFlowSummaryNameCodesTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * On: the aside carries the flag.
	 */
	public function test_on_flags_the_aside(): void {
		$html = $this->render_block( 'sgs/choice-flow', array( 'showPricePanel' => true, 'summaryNameCodes' => true ) )['html'];
		$this->assertMatchesRegularExpression( '/<aside class="sgs-choice-flow__summary [^>]*data-name-codes="1"/', $html );
	}

	/**
	 * Off (the default), or the panel hidden: no flag.
	 */
	public function test_off_leaves_the_aside_as_it_was(): void {
		$off = $this->render_block( 'sgs/choice-flow', array( 'showPricePanel' => true ) )['html'];
		$this->assertStringContainsString( '<aside class="sgs-choice-flow__summary', $off );
		$this->assertStringNotContainsString( 'data-name-codes', $off );
		$explicit = $this->render_block( 'sgs/choice-flow', array( 'showPricePanel' => true, 'summaryNameCodes' => false ) )['html'];
		$this->assertStringNotContainsString( 'data-name-codes', $explicit );
	}
}
