<?php
/**
 * Part colours for the product FAQ question and arrow, product search results and icon button, map directions line,
 * diagram number marker, process step connector and saved-item cards: a set value prints at the part's own selector
 * (hover following the row, step or card it sits in); an unset one prints no rule.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourBTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourBTest extends TestCase {

	use BlockHarnessRenderTrait;

	// The map and its address bar print only with a Site Info address.
	protected function setUp(): void {
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_site_info' => array( 'address' => '1 High Street, Birmingham' ) ) ) );
	}

	protected function tearDown(): void {
		putenv( 'SGS_QA_OPTIONS' );
	}

	public static function cases(): array {
		$faq    = '.sgs-product-faq-item';
		$q      = $faq . '__question';
		$chev   = $faq . '__chevron';
		$row    = '.sgs-product-search__results [role="option"]';
		$toggle = '.sgs-product-search__icon-toggle.sgs-product-search__icon-toggle';
		$seg    = ':not(:last-child)::after';
		$card   = '.sgs-wishlist-panel__card';
		$map    = array( 'displayType' => 'map', 'mapAddressBar' => true );

		// slug, base attributes, attribute, expected selector ending, expected property.
		$cases = array(
			'faq question'         => array( 'sgs/product-faq', array(), 'questionColour', ') ' . $q, 'color' ),
			'faq question hover'   => array( 'sgs/product-faq', array(), 'questionColourHover', $q . ':hover', 'color' ),
			'faq question open'    => array( 'sgs/product-faq', array(), 'questionColourOpen', $faq . '[open] > ' . $q, 'color' ),
			'faq fill'             => array( 'sgs/product-faq', array(), 'questionBackgroundColour', ') ' . $q, 'background-color' ),
			'faq fill hover'       => array( 'sgs/product-faq', array(), 'questionBackgroundColourHover', $q . ':hover', 'background-color' ),
			'faq fill open'        => array( 'sgs/product-faq', array(), 'questionBackgroundColourOpen', $faq . '[open] > ' . $q, 'background-color' ),
			'faq arrow'            => array( 'sgs/product-faq', array(), 'chevronColour', ' ' . $chev, 'color' ),
			'faq arrow hover'      => array( 'sgs/product-faq', array(), 'chevronColourHover', $q . ':hover ' . $chev, 'color' ),
			'faq arrow open'       => array( 'sgs/product-faq', array(), 'chevronColourOpen', $faq . '[open] ' . $chev, 'color' ),
			'search price'         => array( 'sgs/product-search', array(), 'resultPriceColour', ' .sgs-product-search__result-price', 'color' ),
			'search price hover'   => array( 'sgs/product-search', array(), 'resultPriceColourHover', $row . ':hover .sgs-product-search__result-price', 'color' ),
			'search price keyed'   => array( 'sgs/product-search', array(), 'resultPriceColourHover', $row . '.is-active .sgs-product-search__result-price', 'color' ),
			'search stock'         => array( 'sgs/product-search', array(), 'resultStockColour', ' .sgs-product-search__result-stock--out', 'color' ),
			'search stock hover'   => array( 'sgs/product-search', array(), 'resultStockColourHover', $row . ':hover .sgs-product-search__result-stock--out', 'color' ),
			'search button fill'   => array( 'sgs/product-search', array(), 'iconButtonColourBackground', $toggle, 'background-color' ),
			'search button hover'  => array( 'sgs/product-search', array(), 'iconButtonColourBackgroundHover', $toggle . ':hover', 'background-color' ),
			'search button open'   => array( 'sgs/product-search', array(), 'iconButtonColourBackgroundOpen', 'details[open] > ' . $toggle, 'background-color' ),
			'search icon'          => array( 'sgs/product-search', array(), 'iconButtonColourText', $toggle, 'color' ),
			'search icon hover'    => array( 'sgs/product-search', array(), 'iconButtonColourTextHover', $toggle . ':hover', 'color' ),
			'search icon open'     => array( 'sgs/product-search', array(), 'iconButtonColourTextOpen', 'details[open] > ' . $toggle, 'color' ),
			'directions line'      => array( 'sgs/business-info', $map, 'mapDirectionsLineColour', ' .sgs-business-map__directions', 'border-bottom-color' ),
			'directions hover'     => array( 'sgs/business-info', $map, 'mapDirectionsLineColourHover', ' .sgs-business-map__directions:hover', 'border-bottom-color' ),
			'diagram marker'       => array( 'sgs/measured-diagram', array( 'mediaDrawingUrl' => 'https://example.test/d.png', 'mediaDrawingSource' => array( 'url' => 'https://example.test/d.png' ) ), 'markerBackgroundColour', ' .sgs-diagram-dimension__marker', 'background-color' ),
			'step segment'         => array( 'sgs/process-steps', array(), 'stepConnectorColour', '__step' . $seg, 'background-color' ),
			'step segment hover'   => array( 'sgs/process-steps', array(), 'stepConnectorColourHover', '__step:hover' . $seg, 'background-color' ),
			'step segment dashed'  => array( 'sgs/process-steps', array( 'connectorLineStyle' => 'dashed' ), 'stepConnectorColour', '__step' . $seg, 'border-color' ),
			'step segment arrow'   => array( 'sgs/process-steps', array( 'connectorStyle' => 'arrow' ), 'stepConnectorColour', '__step' . $seg, 'color' ),
			'card'                 => array( 'sgs/wishlist-panel', array(), 'cardBackgroundColour', ' ' . $card, 'background-color' ),
			'card hover'           => array( 'sgs/wishlist-panel', array(), 'cardBackgroundColourHover', $card . ':hover', 'background-color' ),
			'card border'          => array( 'sgs/wishlist-panel', array(), 'cardBorderColour', ' ' . $card, 'border-color' ),
			'card border hover'    => array( 'sgs/wishlist-panel', array(), 'cardBorderColourHover', $card . ':hover', 'border-color' ),
			'card photo'           => array( 'sgs/wishlist-panel', array(), 'cardMediaBackgroundColour', ' ' . $card . '-media', 'background-color' ),
			'card photo hover'     => array( 'sgs/wishlist-panel', array(), 'cardMediaBackgroundColourHover', $card . ':hover ' . $card . '-media', 'background-color' ),
			'card brand'           => array( 'sgs/wishlist-panel', array(), 'cardBrandBackgroundColour', ' ' . $card . '-brand', 'background-color' ),
			'card brand hover'     => array( 'sgs/wishlist-panel', array(), 'cardBrandBackgroundColourHover', $card . ':hover ' . $card . '-brand', 'background-color' ),
			'card heart'           => array( 'sgs/wishlist-panel', array(), 'cardHeartBackgroundColour', ' ' . $card . '-heart', 'background-color' ),
			'card heart hover'     => array( 'sgs/wishlist-panel', array(), 'cardHeartBackgroundColourHover', $card . '-heart:hover', 'background-color' ),
			'card heart ring'      => array( 'sgs/wishlist-panel', array(), 'cardHeartBorderColour', ' ' . $card . '-heart', 'border-color' ),
			'card heart ring hover' => array( 'sgs/wishlist-panel', array(), 'cardHeartBorderColourHover', $card . '-heart:hover', 'border-color' ),
		);
		return $cases;
	}

	/** @dataProvider cases */
	public function test_a_set_value_prints_at_the_part_and_an_unset_one_prints_nothing( string $slug, array $base, string $attr, string $selector_end, string $property ): void {
		$unset = $this->render_block( $slug, $base );
		$this->assertStringNotContainsString( '#010101', $unset['css'] );

		$empty = $this->render_block( $slug, $base + array( $attr => '' ) );
		$this->assertStringNotContainsString( '#010101', $empty['css'] );

		$css = $this->render_block( $slug, $base + array( $attr => '#010101' ) )['css'];
		$this->assertMatchesRegularExpression(
			'/' . preg_quote( $selector_end, '/' ) . '(?:,[^{}]*)?\{(?:[^{}]*;)?' . preg_quote( $property, '/' ) . ':#010101[;}]/',
			$css
		);
	}

	public function test_the_continuous_connector_line_keeps_its_own_colour(): void {
		$css = $this->render_block( 'sgs/process-steps', array( 'connectorLine' => true, 'stepConnectorColour' => '#010101' ) )['css'];
		$this->assertStringNotContainsString( '#010101', $css );
	}
}
