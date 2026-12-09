<?php
/**
 * Where a border setting held per device or per side paints: the rule and the declaration.
 *
 * BorderValueShapesTest proves for every setting that each value reaches the CSS of its device. This one pins, for each place
 * that reads a border setting in its own way (a custom property a stylesheet reads, a one-sided line, an outline stroke, a
 * sweep, a ring), the selector and the declaration the value ends in.
 *
 * Run with: php vendor/bin/phpunit --filter BorderValuePlacesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BorderFixtureRenderTrait.php';

final class BorderValuePlacesTest extends TestCase {
	use BorderFixtureRenderTrait;

	private const COLOURS  = array( 'desktop' => '#111111', 'tablet' => '#222222', 'mobile' => '#333333' );
	private const SIDES    = array( 'top' => '#444444', 'bottom' => '#555555' );
	private const STYLES   = array( 'desktop' => 'dashed', 'tablet' => 'dotted', 'mobile' => 'double' );
	private const STYLED   = array( 'top' => 'groove', 'bottom' => 'ridge' );
	private const WIDTHS   = array( 'desktop' => '11px', 'tablet' => '12px', 'mobile' => '13px' );
	private const WIDE     = array( 'top' => '14px', 'bottom' => '15px' );
	private const GRADIENT = array(
		'desktop' => 'linear-gradient(1deg,#111111,#fff)',
		'tablet'  => 'linear-gradient(1deg,#222222,#fff)',
		'mobile'  => 'linear-gradient(1deg,#333333,#fff)',
	);
	private const BOX      = array( 'top' => '3px', 'right' => '3px', 'bottom' => '3px', 'left' => '3px' );

	/**
	 * Each place: block, the attributes it needs, the setting, the end of the selector, the value per device with the
	 * declaration it prints (%s takes the device's value), and the value per side with its declaration.
	 *
	 * @return array<string, array<int, mixed>>
	 */
	public static function places(): array {
		$list    = static fn( string $property, string $unset ): string => "$property:#444444 $unset #555555 $unset";
		$edges   = 'border-top-color:#444444;border-bottom-color:#555555';
		$primary = 'var(--wp--preset--color--primary)';
		$every   = 'border-width:%1$s %1$s %1$s %1$s';
		$two     = 'border-width:14px 0 15px 0';
		$item    = array( 'itemBorderWidth' => self::BOX );
		$icons   = array( 'childIconBorderWidth' => self::BOX );
		return array(
			'nav item colour'          => array( 'sgs/nav-bar-menu', $item, 'itemBorderColour', '__link', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'nav item hover colour'    => array( 'sgs/nav-bar-menu', $item, 'itemBorderColourHover', '__link:hover', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'nav item style'           => array( 'sgs/nav-bar-menu', $item, 'itemBorderStyle', '__link', self::STYLES, 'border-style:%s', self::STYLED, 'border-top-style:groove;border-bottom-style:ridge' ),
			'nav item sweep'           => array( 'sgs/nav-bar-menu', $item + array( 'itemBorderHoverTreatment' => 'sweep' ), 'itemBorderColourHover', '__link::after', self::COLOURS, 'background-image:linear-gradient(90deg,%s 50%%,var(--wp--preset--color--border-light, currentColor) 50%%)', self::SIDES, 'background-image:linear-gradient(90deg,#555555 50%,var(--wp--preset--color--border-light, currentColor) 50%)' ),
			'nav submenu colour'       => array( 'sgs/nav-bar-menu', array( 'submenuBorderWidth' => self::BOX ), 'submenuBorderColour', '__submenu', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'nav submenu style'        => array( 'sgs/nav-bar-menu', array( 'submenuBorderWidth' => self::BOX ), 'submenuBorderStyle', '-ID', self::STYLES, '--sgs-nm-submenu-border-style:%s', self::STYLED, '--sgs-nm-submenu-border-style:groove solid ridge solid' ),
			'social icon colour'       => array( 'sgs/social-icons', $icons, 'childIconBorderColour', '.sgs-social-icons', self::COLOURS, '--sgs-si-border-colour:%s', self::SIDES, $list( '--sgs-si-border-colour', $primary ) ),
			'social icon hover colour' => array( 'sgs/social-icons', $icons, 'childIconBorderColourHover', '.sgs-social-icons', self::COLOURS, '--sgs-si-border-colour-hover:%s', self::SIDES, $list( '--sgs-si-border-colour-hover', $primary ) ),
			'social icon style'        => array( 'sgs/social-icons', $icons, 'childIconBorderStyle', '.sgs-social-icons', self::STYLES, '--sgs-si-border-style:%s', self::STYLED, '--sgs-si-border-style:groove solid ridge solid' ),
			'pill gradient'            => array( 'sgs/option-picker', array(), 'pillBorderColourGradient', '__pill::before', self::GRADIENT, 'background:%s', null, '' ),
			'post card hover colour'   => array( 'sgs/post-grid', array( 'borderWidth' => self::BOX ), 'borderColourHover', ':not(.sgs-post-grid__card--minimal):hover', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'post card hover line'     => array( 'sgs/post-grid', array( 'borderWidth' => self::BOX ), 'borderColourHover', '.sgs-post-grid__card--minimal:hover', self::COLOURS, 'border-top-color:%s', self::SIDES, 'border-top-color:#444444' ),
			'post filter width'        => array( 'sgs/post-grid', array( 'showFilters' => true ), 'filterBorderWidth', '__filter', self::WIDTHS, $every, self::WIDE, $two ),
			'answer card colour'       => array( 'sgs/choice-flow-question', array( 'optionCardBorderWidth' => self::BOX ), 'optionCardColourBorder', ':not(.sgs-choice-flow-question__option-button--selected)', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'brand tile width'         => array( 'sgs/brand-strip', array( 'brandDisplay' => 'text', 'brandTextTile' => true ), 'tileBorderWidth', '__item', self::WIDTHS, $every, self::WIDE, $two ),
			'card hover colour'        => array( 'sgs/card-grid', array( 'variant' => 'card', 'cardBorderWidth' => self::BOX ), 'cardBorderColourHover', ':hover', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'card old hover colour'    => array( 'sgs/card-grid', array( 'variant' => 'card', 'cardBorderWidth' => self::BOX ), 'borderColourHover', '__item:hover', array( 'desktop' => '#111111' ), 'border-color:%s', self::SIDES, $edges ),
			'product thumbnail colour' => array( 'sgs/buybox', array( 'thumbBorderWidth' => self::BOX ), 'thumbBorderColour', '.product-card__thumb', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'mega group colour'        => array( 'sgs/mega-panel', array(), 'groupBorderColour', '.wp-block-sgs-mega-panel', self::COLOURS, '--sgs-mm-group-border-resting:%s', self::SIDES, $list( '--sgs-mm-group-border-resting', 'var(--sgs-mm-panel-border)' ) ),
			'mega group hover colour'  => array( 'sgs/mega-panel', array(), 'groupBorderColourHover', '.wp-block-sgs-mega-panel', self::COLOURS, '--sgs-mm-accent-border:%s', self::SIDES, $list( '--sgs-mm-accent-border', 'var(--sgs-mm-panel-border)' ) ),
			'mega panel colour'        => array( 'sgs/mega-panel', array( 'borderWidth' => self::BOX ), 'borderColour', '.wp-block-sgs-mega-panel', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'mega panel width'         => array( 'sgs/mega-panel', array( 'borderColour' => '#000000' ), 'borderWidth', '.wp-block-sgs-mega-panel', self::WIDTHS, $every, self::WIDE, 'border-width:14px 1px 15px 1px' ),
			'form actions line width'  => array( 'sgs/form', array(), 'actionsBorderTopWidth', '__actions', self::WIDTHS, 'border-width:%s 0 0 0', self::WIDE, $two ),
			'form sticky line colour'  => array( 'sgs/form', array( 'actionsSticky' => array( 'desktop' => true ) ), 'actionsStickyBorderColour', '__actions', self::COLOURS, 'border-top:1px solid %s', self::SIDES, 'border-top:1px solid #444444' ),
			'form field edge'          => array( 'sgs/form', array( 'fieldBorderWidth' => self::BOX ), 'fieldBorderColour', '-ID', self::COLOURS, '--sgs-field-edge-colour:%s', self::SIDES, $list( '--sgs-field-edge-colour', 'var(--wp--preset--color--border, #ccc)' ) ),
			'gallery dot width'        => array( 'sgs/gallery', array(), 'dotBorderWidth', '__dot', self::WIDTHS, $every, self::WIDE, $two ),
			'icon box width'           => array( 'sgs/icon-list', array(), 'iconBoxBorderWidth', '__icon', self::WIDTHS, $every, self::WIDE, $two ),
			'filter band hover'        => array( 'sgs/accordion', array( 'filterEnabled' => true, 'filterBandBorderWidth' => self::BOX ), 'filterBandBorderColourHover', ':hover', self::COLOURS, 'border-color:%s', self::SIDES, $edges ),
			'filter band full width'   => array( 'sgs/accordion', array( 'filterEnabled' => true, 'filterBandBorderWidth' => self::BOX, 'filterBandFullWidth' => true ), 'filterBandBorderColour', '__filter', self::COLOURS, 'border-image:linear-gradient(%1$s,%1$s) 0 0 1 0/0 0 3px 0/0 100vmax', self::SIDES, 'border-image:linear-gradient(#555555,#555555) 0 0 1 0/0 0 3px 0/0 100vmax' ),
			'button colour'            => array( 'sgs/button', array( 'borderWidth' => self::BOX ), 'borderColour', '', self::COLOURS, '--sgs-btn-border:%s', self::SIDES, '#444444' ),
		);
	}

	/**
	 * The declarations of every rule at one width whose selector ends as given, in print order.
	 *
	 * @param string $css CSS.
	 * @param string $max The media query's max-width ('1023', '767'), '' for the rules outside media queries.
	 * @param string $end The selector's end, less a `:not(.sgs-b-t)` weight; '' for every rule.
	 */
	private static function decls( string $css, string $max, string $end ): string {
		$css = str_replace( ':not(.sgs-b-t)', '', self::masked( $css ) );
		preg_match_all( '/@(?:media|container)([^{]*)(\{(?:[^{}]|(?2))*\})/', $css, $media, PREG_SET_ORDER );
		if ( '' === $max ) {
			$css = str_replace( array_column( $media, 0 ), '', $css );
		} else {
			$css = implode( '', array_map( static fn( $m ) => false !== strpos( $m[1], 'max-width:' . $max ) ? substr( $m[2], 1, -1 ) : '', $media ) );
		}
		preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER );
		$out = '';
		foreach ( $rules as $rule ) {
			$out .= str_ends_with( trim( $rule[1] ), $end ) ? rtrim( trim( $rule[2] ), ';' ) . ';' : '';
		}
		return $out;
	}

	/**
	 * The CSS of a block's fixture with attributes laid over it.
	 *
	 * @param string               $name  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 */
	private static function css( string $name, array $attrs ): string {
		$fixture = self::fixture( $name );
		$base    = array_merge( (array) ( $fixture['attributes'] ?? array() ), (array) ( $fixture['checkAttributes'] ?? array() ), $attrs );
		$render  = self::render_fixtures( array( array( $name, $base ) ) )[0];
		self::assertTrue( $render['ok'], $render['error'] );
		self::assertSame( array(), $render['notices'] );
		return $render['css'];
	}

	/**
	 * @param string                    $name    Block name.
	 * @param array<string, mixed>      $with    Attributes the place needs.
	 * @param string                    $attr    Setting.
	 * @param string                    $end     The selector's end.
	 * @param array<string, string>     $devices Value per device.
	 * @param string                    $decl    The declaration a device's value prints.
	 * @param array<string, string>|null $sides  Value per side; null for a setting without sides.
	 * @param string                    $sided   The declarations it prints.
	 */
	#[DataProvider( 'places' )]
	public function test_the_place_paints_a_value_per_device_and_per_side( string $name, array $with, string $attr, string $end, array $devices, string $decl, ?array $sides, string $sided ): void {
		$css = self::css( $name, array( $attr => $devices ) + $with );
		foreach ( array( 'desktop' => '', 'tablet' => '1023', 'mobile' => '767' ) as $device => $max ) {
			if ( isset( $devices[ $device ] ) ) {
				$this->assertStringContainsString( sprintf( $decl, $devices[ $device ] ), self::decls( $css, $max, $end ), $device );
			}
		}
		if ( null !== $sides ) {
			$css = self::decls( self::css( $name, array( $attr => $sides ) + $with ), '', $end );
			foreach ( explode( ';', $sided ) as $one ) {
				$this->assertStringContainsString( $one, $css, 'per side' );
			}
		}
	}

	public function test_an_outline_icon_strokes_in_one_colour(): void {
		$css = self::css( 'sgs/social-icons', array( 'childIconBorderColour' => self::SIDES, 'childIconBorderWidth' => self::BOX ) );
		$this->assertStringContainsString( '--sgs-si-border-colour:#444444;', self::decls( $css, '', '.sgs-icon--outline' ) );
	}

	public function test_the_featured_item_takes_a_radius_per_device_and_per_corner(): void {
		$with = array( 'featuredItemIds' => array( 'id:21' ), 'featuredBg' => '#000000' );
		$css  = self::css( 'sgs/nav-drawer-menu', $with + array( 'featuredRadius' => self::WIDTHS ) );
		$this->assertStringContainsString( ':11px', self::decls( $css, '', '' ) );
		$this->assertStringContainsString( ':12px', self::decls( $css, '1023', '' ) );
		$this->assertStringContainsString( ':13px', self::decls( $css, '767', '' ) );
		$css = self::css( 'sgs/nav-drawer-menu', $with + array( 'featuredRadius' => array( 'topLeft' => '14px', 'bottomRight' => '15px' ) ) );
		$this->assertStringContainsString( ':14px 8px 15px 8px', self::decls( $css, '', '' ) );
	}

	public function test_the_accordion_icon_ring_takes_a_colour_per_device_and_per_side(): void {
		$with = array( 'iconCircleBorderWidth' => self::BOX );
		$ring = '.sgs-accordion-item__icons';
		$css  = self::css( 'sgs/accordion', $with + array( 'iconCircleBorderColour' => self::COLOURS, 'iconCircleBorderColourHover' => self::COLOURS ) );
		foreach ( array( '' => '#111111', '1023' => '#222222', '767' => '#333333' ) as $max => $colour ) {
			$this->assertStringContainsString( 'border-color:' . $colour, self::decls( $css, (string) $max, $ring ) );
			$this->assertStringContainsString( 'border-color:' . $colour, self::decls( $css, (string) $max, $ring . ':hover' ) );
		}
		$css = self::css( 'sgs/accordion', $with + array( 'iconCircleBorderColour' => self::SIDES ) );
		$this->assertStringContainsString( 'border-top-color:#444444;border-bottom-color:#555555', self::decls( $css, '', $ring ) );
	}
}
