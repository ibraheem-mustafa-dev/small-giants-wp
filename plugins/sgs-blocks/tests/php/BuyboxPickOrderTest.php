<?php
/**
 * Tests: the Pick a set group order. `pickGroupOrder` draws the named groups first, in its order, with the variation pickers
 * and the pick groups interleaved, then every other group in the default order; each group's auto number is its place in
 * that order. Empty (the default) or naming no group leaves today's markup untouched: the variation pickers, then the groups.
 *
 * Run with: vendor/bin/phpunit --filter BuyboxPickOrderTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxPickOrderTest extends TestCase {

	private static function html( array $attrs = array() ): string {
		$term   = static fn( string $slug, string $label ): array => array( 'id' => 0, 'slug' => $slug, 'label' => $label, 'colour' => '', 'image' => 0, 'badge' => '', 'description' => '' );
		$groups = array(
			array( 'key' => 'pa_size', 'label' => 'Size', 'role' => 'priced', 'flags' => array(), 'terms' => array( $term( 'small', 'Pack of 8' ), $term( 'large', 'Pack of 20' ) ) ),
			array(
				'key' => 'flavour', 'label' => 'Flavour', 'role' => 'answer',
				'flags' => array( 'multi' => true, 'least' => 1, 'most' => 3, 'overflow' => 'replace', 'startWith' => 'vanilla', 'share' => 'equal' ),
				'terms' => array( $term( 'vanilla', 'Vanilla' ), $term( 'mango', 'Mango' ) ),
			),
		);
		putenv( 'SGS_QA_GROUPS=' . json_encode( $groups ) );
		try {
			return BuyboxSnapshotTest::render_fixture( 'standard', array_merge( array( 'buyboxLayout' => 'configurator' ), $attrs ), null, array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ), true );
		} finally {
			putenv( 'SGS_QA_GROUPS' );
		}
	}

	/** The groups in the order the markup draws them: each picker's attribute key and each pick group's key. */
	private static function order( string $html ): array {
		preg_match_all( '/data-type-key="([^"]+)"|id="[^"]*-([a-z0-9_-]+)-title"/', $html, $m, PREG_SET_ORDER );
		$out = array();
		foreach ( $m as $hit ) {
			$key = '' !== ( $hit[1] ?? '' ) ? $hit[1] : $hit[2];
			in_array( $key, $out, true ) || $out[] = $key;
		}
		return $out;
	}

	/** The markup with the block's instance id (a hash of its settings) taken out. */
	private static function bare( string $html ): string {
		return (string) preg_replace( '/sgs-(bb|op)-[0-9a-f]{8}/', 'sgs-$1-x', $html );
	}

	public function test_off_by_default_an_empty_order_and_unknown_names_leave_the_markup_untouched(): void {
		$plain = self::html();
		$this->assertSame( self::bare( $plain ), self::bare( self::html( array( 'pickGroupOrder' => array() ) ) ) );
		$this->assertSame( self::bare( $plain ), self::bare( self::html( array( 'pickGroupOrder' => array( 'pa_nothing' ) ) ) ) );
		$this->assertSame( array( 'pa_size', 'pa_colour', 'flavour' ), self::order( $plain ), 'variation pickers in the product order, then the pick group' );
	}

	public function test_MUST_FAIL_the_named_groups_draw_first_in_the_setting_order_with_pickers_and_groups_interleaved(): void {
		$on = self::html( array( 'pickGroupOrder' => array( 'flavour', 'pa_colour' ) ) );
		$this->assertSame( array( 'flavour', 'pa_colour', 'pa_size' ), self::order( $on ) );
		$this->assertSame( 1, substr_count( $on, 'data-type-key="pa_size"' ), 'each picker prints once' );
		$this->assertSame( 1, substr_count( $on, 'data-type-key="pa_colour"' ) );
		$groups = substr( $on, (int) strpos( $on, 'sgs-buybox-pick__groups' ) );
		$groups = substr( $groups, 0, (int) strpos( $groups, 'class="sgs-buybox-pick__side"' ) );
		$this->assertStringContainsString( 'data-type-key="pa_colour"', $groups, 'the held pickers print inside the groups column' );
		$this->assertStringNotContainsString( 'style="', $on );
	}

	public function test_MUST_FAIL_a_last_named_group_moves_a_picker_after_the_pick_group(): void {
		$on = self::html( array( 'pickGroupOrder' => array( 'pa_colour', 'flavour', 'pa_size' ) ) );
		$this->assertSame( array( 'pa_colour', 'flavour', 'pa_size' ), self::order( $on ) );
	}

	public function test_MUST_FAIL_auto_numbers_follow_the_draw_order(): void {
		$on = self::html( array( 'pickGroupOrder' => array( 'flavour', 'pa_colour' ), 'pickGroupNumbers' => true ) );
		$this->assertMatchesRegularExpression( '/-flavour-title">1 · /', $on );
		$this->assertMatchesRegularExpression( '/>2 · [^<]*<\/legend>[\s\S]*data-type-key="pa_colour"|data-type-key="pa_colour"[\s\S]{0,4000}?>2 · /', $on );
	}

	public function test_with_the_side_axis_the_moved_picker_stays_under_the_picture(): void {
		$on   = self::html( array( 'pickGroupOrder' => array( 'flavour' ), 'pickSideAxis' => 'pa_size' ) );
		$side = substr( $on, (int) strpos( $on, 'class="sgs-buybox-pick__side"' ) );
		$this->assertStringContainsString( 'data-type-key="pa_size"', $side );
		$this->assertSame( 1, substr_count( $on, 'data-type-key="pa_size"' ) );
		$this->assertSame( array( 'flavour', 'pa_colour', 'pa_size' ), self::order( $on ) );
	}
}
