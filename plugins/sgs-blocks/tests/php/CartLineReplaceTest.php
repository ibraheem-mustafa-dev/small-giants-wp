<?php
/**
 * Finishing a basket line (Spec 43 FR-43-31, `POST /sgs/v1/cart/add-item` with `replaces`; includes/class-cart-line-replace.php):
 * one unit of the named line is swapped for a line with the new choices, in the same place; a refused add leaves the basket as
 * it was; a finish that brings no choices changes nothing.
 *
 * Runs `Cart_Proxy::handle()` in a child process against a recording basket (stubs/cart-line-replace-runner.php).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartLineReplaceTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartLineReplaceTest extends TestCase {

	private const LENSES = array(
		array(
			'group' => 'lens',
			'key'   => 'thin',
		),
	);

	/**
	 * @param array<string, mixed> $state The runner's state.
	 * @return array<string, mixed>
	 */
	private function run_request( array $state ): array {
		putenv( 'SGS_T_STATE=' . json_encode( $state ) );
		$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/stubs/cart-line-replace-runner.php' ) . ' 2>&1' );
		putenv( 'SGS_T_STATE' );
		$json = json_decode( $out, true );
		$this->assertIsArray( $json, $out );
		return $json;
	}

	/** Three lines, the middle one (product 100, variation 101) the one being finished. */
	private function bag( int $qty = 1, array $data = array() ): array {
		return array(
			array(
				'name'      => 'first',
				'product'   => 200,
				'variation' => 201,
				'qty'       => 1,
			),
			array(
				'name'      => 'mine',
				'product'   => 100,
				'variation' => 101,
				'qty'       => $qty,
				'data'      => $data,
			),
			array(
				'name'      => 'last',
				'product'   => 200,
				'variation' => 201,
				'qty'       => 1,
				'data'      => array( 'other' => 1 ),
			),
		);
	}

	/** The request the flow sends: the page's own variation (102), which is not the line's. */
	private function request( array $more = array() ): array {
		return $more + array(
			'id'       => 102,
			'quantity' => 1,
			'addons'   => self::LENSES,
			'replaces' => 'mine',
		);
	}

	private function summary( array $rows ): array {
		return array_map(
			static fn( array $r ): string => $r['line'] . ' v' . $r['variation'] . ' x' . $r['qty'] . ( $r['addons'] ? ' +' . implode( ',', $r['addons'] ) : '' ),
			$rows
		);
	}

	public function test_one_pair_becomes_one_line_with_the_choices_in_the_same_place(): void {
		$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request() ) );
		$this->assertNull( $out['error'] );
		$this->assertSame( array( 'first v201 x1', 'new v101 x1 +thin', 'last v201 x1' ), $this->summary( $out['bag'] ), 'the line\'s own colour and size, not the page\'s' );
		$this->assertSame( $out['bag'], $out['stored'] );
		$this->assertTrue( $out['data']['replaced'] );
		$this->assertSame( array( 'removed' ), $out['heard'] );
	}

	public function test_one_of_two_pairs_is_converted_and_the_stock_held_in_the_bag_does_not_refuse_it(): void {
		foreach ( array( array( 1, array( 'first v201 x1', 'new v101 x1 +thin', 'last v201 x1' ) ), array( 2, array( 'first v201 x1', 'mine v101 x1', 'new v101 x1 +thin', 'last v201 x1' ) ) ) as $case ) {
			$out = $this->run_request( array( 'bag' => $this->bag( $case[0] ), 'request' => $this->request(), 'stock' => array( 101 => $case[0] ) ) );
			$this->assertNull( $out['error'] );
			$this->assertSame( $case[1], $this->summary( $out['bag'] ), 'qty and stock ' . $case[0] );
		}
	}

	public function test_a_refused_choice_leaves_the_basket_exactly_as_it_was(): void {
		foreach ( array( 1, 2 ) as $qty ) {
			$out = $this->run_request( array( 'bag' => $this->bag( $qty ), 'request' => $this->request( array( 'addons' => array( array( 'group' => 'nope', 'key' => 'x' ) ) ) ) ) );
			$this->assertSame( 'sgs_add_to_cart_failed', $out['error'][0] );
			$this->assertStringContainsString( 'Unknown add-on group', $out['error'][1] );
			$want = array( 'first v201 x1', "mine v101 x{$qty}", 'last v201 x1' );
			$this->assertSame( $want, $this->summary( $out['bag'] ) );
			$this->assertSame( $want, $this->summary( $out['stored'] ) );
			$this->assertSame( array(), $out['heard'] );
		}
	}

	public function test_a_finish_with_no_choices_changes_nothing(): void {
		$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request( array( 'addons' => array() ) ) ) );
		$this->assertNull( $out['error'] );
		$this->assertTrue( $out['data']['unchanged'] );
		$this->assertSame( array( 'first v201 x1', 'mine v101 x1', 'last v201 x1' ), $this->summary( $out['bag'] ) );
	}

	public function test_without_a_named_line_the_request_adds_a_line(): void {
		foreach ( array( '', '!not-a-key', 'gone' ) as $replaces ) {
			$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request( array( 'replaces' => $replaces ) ) ) );
			$this->assertNull( $out['error'], $replaces );
			$this->assertSame( array( 'first v201 x1', 'mine v101 x1', 'last v201 x1', 'new v102 x1 +thin' ), $this->summary( $out['bag'] ), $replaces );
		}
	}

	public function test_a_line_of_another_product_is_refused(): void {
		$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request( array( 'replaces' => 'first' ) ) ) );
		$this->assertSame( array( 'sgs_line_mismatch', 400 ), array( $out['error'][0], $out['error'][2] ) );
		$this->assertCount( 3, $out['bag'] );
	}

	public function test_a_bad_nonce_touches_nothing(): void {
		$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request( array( '_nonce' => 'stale' ) ) ) );
		$this->assertSame( 403, $out['error'][2] );
		$this->assertCount( 3, $out['bag'] );
	}

	public function test_the_lines_earlier_answers_and_picks_come_with_it(): void {
		$data = array(
			'sgs_flow_fields' => array(
				array(
					'label' => 'Gift note',
					'value' => 'Happy birthday',
				),
				array(
					'label' => 'Engraving',
					'value' => 'old',
				),
			),
			'sgs_picks'       => array( 'pa_flavour' => array( 'mint' => 2 ) ),
		);
		$out = $this->run_request(
			array(
				'bag'     => $this->bag( 1, $data ),
				'request' => $this->request( array( 'addons' => array(), 'fields' => array( array( 'label' => 'Engraving', 'value' => 'new' ) ) ) ),
				'groups'  => array(
					array(
						'key'   => 'pa_flavour',
						'label' => 'Flavour',
						'role'  => 'answer',
						'terms' => array( array( 'slug' => 'mint' ), array( 'slug' => 'lemon' ) ),
						'flags' => array(
							'multi' => true,
							'share' => 'counts',
						),
					),
				),
			)
		);
		$this->assertNull( $out['error'] );
		$this->assertSame( array( 'Engraving=new', 'Gift note=Happy birthday' ), $out['bag'][1]['answers'] );
		$this->assertSame( array( 'pa_flavour' => array( 'mint' => 2 ) ), $out['bag'][1]['picks'] );
	}

	public function test_a_flow_that_asks_for_the_option_itself_keeps_its_answer(): void {
		$out = $this->run_request( array( 'bag' => $this->bag(), 'request' => $this->request( array( 'own_variation' => true ) ) ) );
		$this->assertSame( array( 'first v201 x1', 'new v102 x1 +thin', 'last v201 x1' ), $this->summary( $out['bag'] ) );
	}

	public function test_the_own_line_switch_and_both_pairs_one_at_a_time(): void {
		$out = $this->run_request( array( 'bag' => $this->bag( 2 ), 'request' => $this->request(), 'separate' => true ) );
		$this->assertSame( array( false, true ), array( $out['bag'][1]['own'], $out['bag'][2]['own'] ), 'the new line is its own line' );
	}
}
