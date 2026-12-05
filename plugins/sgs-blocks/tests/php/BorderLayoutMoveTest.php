<?php
/**
 * Tests: the layout and card blocks whose borders moved onto the shared border assembler.
 *
 * Border Task 4, part C (layout and cards). Each case renders the real render.php of brand-strip (the tile), card-grid
 * (the card tile) or post-grid (the filter chips and the category pill) with a border set the way saved content sets it
 * (a bare number of pixels, a one-length width, a hover colour in the old attribute) or the way the shared border control
 * writes it now (a box per side, a radius per corner and device), and asserts the declarations the visitor's browser gets.
 * The code before the move painted these through custom properties (`--sgs-tile-radius`, `--sgs-card-border-color`,
 * `--sgs-pg-filter-bw` and the like) and one hand-built rule each, so the proof is the resolved declarations per element, not
 * the old text. The root border of every block in the set stays proved by BorderElementParityTest's goldens.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/BorderElementParityTest.php';

/**
 * Resolved border declarations for the moved layout and card elements.
 */
final class BorderLayoutMoveTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The tile selector brand-strip prints for a tiles layout. */
	private const TILE = '.sgs-brand-strip__item:where(:not(.sgs-brand-strip__item--text))';

	/**
	 * Render a block and return its CSS as one list of "context || selector => declaration" lines.
	 *
	 * @param string               $block Block folder.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return string[]
	 */
	private function lines( string $block, array $attrs ): array {
		$out   = $this->render_block( 'sgs/' . $block, $attrs );
		$lines = array();
		foreach ( BorderElementParityTest::parse_css( $out['css'] ) as $key => $decls ) {
			foreach ( $decls as $decl ) {
				$lines[] = $key . ' => ' . $decl;
			}
		}
		return $lines;
	}

	/**
	 * Assert one declaration is printed on a selector (a fragment of it) in a context (a fragment: '' = no media query).
	 *
	 * @param string[] $lines    From lines().
	 * @param string   $context  '' for the unwrapped rule, else a media fragment such as '1023'.
	 * @param string   $selector A fragment of the rule's selector.
	 * @param string   $decl     The declaration.
	 */
	private function assertDecl( array $lines, string $context, string $selector, string $decl ): void {
		foreach ( $lines as $line ) {
			[ $key, $value ] = explode( ' => ', $line, 2 );
			[ $ctx, $sel ]   = explode( ' || ', $key, 2 );
			$ctx_ok          = '' === $context ? '' === trim( $ctx ) : str_contains( $ctx, $context );
			if ( $ctx_ok && str_contains( $sel, $selector ) && $value === $decl ) {
				$this->addToAssertionCount( 1 );
				return;
			}
		}
		$this->fail( "no `{$decl}` on `{$selector}` in context `{$context}`; printed:\n" . implode( "\n", $lines ) );
	}

	/**
	 * Assert no declaration of a property is printed on a selector fragment.
	 *
	 * @param string[] $lines    From lines().
	 * @param string   $selector A fragment of the rule's selector.
	 * @param string   $property The property name, or a prefix such as 'border'.
	 */
	private function assertNoProperty( array $lines, string $selector, string $property ): void {
		foreach ( $lines as $line ) {
			[ $key, $value ] = explode( ' => ', $line, 2 );
			if ( str_contains( $key, $selector ) && str_starts_with( $value, $property ) ) {
				$this->fail( "`{$value}` is printed on `{$selector}`:\n" . implode( "\n", $lines ) );
			}
		}
		$this->addToAssertionCount( 1 );
	}

	/** An unset tile prints its default 16px corner and no border or hover rule. */
	public function test_brand_strip_unset_tile_keeps_the_default_corner(): void {
		$lines = $this->lines( 'brand-strip', array() );
		$this->assertDecl( $lines, '', self::TILE, 'border-radius:16px' );
		$this->assertDecl( $lines, '', '.wp-block-sgs-brand-strip', '--sgs-tile-border-thickness:0px' );
		$this->assertNoProperty( $lines, self::TILE, 'border-width' );
		foreach ( $lines as $line ) {
			$this->assertStringNotContainsString( '--sgs-tile-radius', $line );
			$this->assertStringNotContainsString( '--sgs-tile-hover-border', $line );
			$this->assertStringNotContainsString( self::TILE . ':hover', $line );
		}
	}

	/** A radius and width saved as bare numbers paint as pixels, not as spacing preset slugs (20 is a preset slug). */
	public function test_brand_strip_saved_number_radius_and_width_are_pixels(): void {
		$lines = $this->lines(
			'brand-strip',
			array(
				'tileRadius'      => 20,
				'tileBorderWidth' => 3,
				'tileBorderColour' => 'primary',
			)
		);
		$this->assertDecl( $lines, '', self::TILE, 'border-radius:20px' );
		$this->assertDecl( $lines, '', self::TILE, 'border-width:3px 3px 3px 3px' );
		$this->assertDecl( $lines, '', self::TILE, 'border-style:solid' );
		$this->assertDecl( $lines, '', self::TILE, 'border-color:var(--wp--preset--color--primary,currentColor)' );
		$this->assertDecl( $lines, '', '.wp-block-sgs-brand-strip', '--sgs-tile-border-thickness:3px' );
	}

	/** A hover colour saved in the old `itemBorderColourHover` paints as the tile's hover; the tile's own wins when set. */
	public function test_brand_strip_legacy_hover_colour_paints_the_tile_hover(): void {
		$base  = array(
			'tileBorderWidth'  => 2,
			'tileBorderColour' => 'primary',
		);
		$lines = $this->lines( 'brand-strip', $base + array( 'itemBorderColourHover' => 'secondary' ) );
		$this->assertDecl( $lines, '', self::TILE . ':hover', 'border-color:var(--wp--preset--color--secondary,currentColor)' );
		foreach ( $lines as $line ) {
			$this->assertStringNotContainsString( '--sgs-tile-hover-border', $line );
		}
		$own = $this->lines(
			'brand-strip',
			$base + array(
				'itemBorderColourHover' => 'secondary',
				'tileBorderColourHover' => 'accent',
			)
		);
		$this->assertDecl( $own, '', self::TILE . ':hover', 'border-color:var(--wp--preset--color--accent,currentColor)' );
	}

	/** A border gradient paints a masked ring on the tile, with its hover gradient. */
	public function test_brand_strip_gradient_ring_and_hover_gradient(): void {
		$lines = $this->lines(
			'brand-strip',
			array(
				'tileBorderWidth'                => 2,
				'tileBorderColourGradient'       => 'linear-gradient(90deg,#ff0000,#0000ff)',
				'itemBorderColourHoverGradient'  => 'linear-gradient(90deg,#00ff00,#ffff00)',
			)
		);
		$this->assertDecl( $lines, '', self::TILE . '::before', 'background:linear-gradient(90deg,#ff0000,#0000ff)' );
		$this->assertDecl( $lines, '', self::TILE . ':hover::before', 'background:linear-gradient(90deg,#00ff00,#ffff00)' );
	}

	/** The item selector a row layout prints its border on: three classes, so it outranks the stylesheet's row rule. */
	private const ROW_ITEM = '.wp-block-sgs-brand-strip .sgs-brand-strip__item';

	/**
	 * A row layout shows no frame by default: with no border set it prints no border rule (style.css switches the frame off),
	 * and the width custom property stays 0.
	 */
	public function test_brand_strip_row_layout_with_no_border_set_prints_no_frame(): void {
		$lines = $this->lines( 'brand-strip', array( 'logoLayout' => 'row' ) );
		$this->assertNoProperty( $lines, '.sgs-brand-strip__item', 'border' );
		$this->assertDecl( $lines, '', '.wp-block-sgs-brand-strip', '--sgs-tile-border-thickness:0px' );
	}

	/**
	 * A tile border someone set paints in a row layout, as in the others (border Task 4 part D; part C had switched it off).
	 * The corners stay square, the row has no tile shape, and the width still sizes the item.
	 */
	public function test_brand_strip_row_layout_paints_a_set_tile_border(): void {
		$lines = $this->lines(
			'brand-strip',
			array(
				'logoLayout'            => 'row',
				'tileBorderWidth'       => 2,
				'tileBorderStyle'       => 'dashed',
				'tileBorderColour'      => 'primary',
				'tileBorderColourHover' => 'accent',
				'tileRadius'            => array( 'desktop' => array( 'topLeft' => '8px' ) ),
			)
		);
		$this->assertDecl( $lines, '', self::ROW_ITEM, 'border-style:dashed' );
		$this->assertDecl( $lines, '', self::ROW_ITEM, 'border-width:2px 2px 2px 2px' );
		$this->assertDecl( $lines, '', self::ROW_ITEM, 'border-color:var(--wp--preset--color--primary,currentColor)' );
		$this->assertDecl( $lines, '', self::ROW_ITEM . ':hover', 'border-color:var(--wp--preset--color--accent,currentColor)' );
		$this->assertDecl( $lines, '', '.wp-block-sgs-brand-strip', '--sgs-tile-border-thickness:2px' );
		$this->assertNoProperty( $lines, self::ROW_ITEM, 'border-top-left-radius' );
		$this->assertNoProperty( $lines, self::ROW_ITEM, 'border-radius' );
	}

	/** Each of width, style and colour set alone paints in a row; the tiles layout still prints its own selector. */
	public function test_brand_strip_row_layout_paints_a_colour_set_alone_and_tiles_keep_their_selector(): void {
		$lines = $this->lines( 'brand-strip', array( 'logoLayout' => 'row', 'tileBorderColour' => 'primary' ) );
		$this->assertDecl( $lines, '', self::ROW_ITEM, 'border-color:var(--wp--preset--color--primary,currentColor)' );

		$tiles = $this->lines( 'brand-strip', array( 'tileBorderWidth' => 2, 'tileBorderColour' => 'primary' ) );
		$this->assertDecl( $tiles, '', self::TILE, 'border-width:2px 2px 2px 2px' );
		$this->assertNoProperty( $tiles, self::ROW_ITEM . '{', 'border-width' );
	}

	/** A text tile (names drawn as tiles) takes the tile border on the text items too. */
	public function test_brand_strip_text_tile_border_covers_text_items(): void {
		$lines = $this->lines(
			'brand-strip',
			array(
				'brandTextTile'    => true,
				'brandDisplay'     => 'text',
				'tileBorderWidth'  => 2,
				'tileBorderColour' => 'primary',
			)
		);
		$this->assertDecl( $lines, '', ':where(.wp-block-sgs-brand-strip) .sgs-brand-strip__item', 'border-width:2px 2px 2px 2px' );
	}

	/** Per-corner radius per device, and a device whose shape is a circle: the circle prints after, the square restores. */
	public function test_brand_strip_radius_per_device_and_shape_per_device(): void {
		$lines = $this->lines(
			'brand-strip',
			array(
				'tileBorderWidth' => 2,
				'logoShape'       => array(
					'desktop' => 'square',
					'tablet'  => 'circle',
					'mobile'  => 'square',
				),
				'tileRadius'      => array(
					'desktop' => array(
						'topLeft'     => '4px',
						'topRight'    => '4px',
						'bottomLeft'  => '4px',
						'bottomRight' => '4px',
					),
					'mobile'  => array(
						'topLeft'     => '9px',
						'topRight'    => '9px',
						'bottomLeft'  => '9px',
						'bottomRight' => '9px',
					),
				),
			)
		);
		$this->assertDecl( $lines, '', self::TILE, 'border-top-left-radius:4px' );
		$this->assertDecl( $lines, '1023', '.sgs-brand-strip .sgs-brand-strip__item', 'border-radius:50%' );
		$this->assertDecl( $lines, '767', '.sgs-brand-strip .sgs-brand-strip__item', 'border-top-left-radius:9px' );

		// The circle rule (the device's shape) prints after the border rules, so it wins at the same specificity.
		$css = implode( "\n", $lines );
		$this->assertLessThan( strpos( $css, 'border-radius:50%' ), strpos( $css, 'border-top-left-radius:4px' ) );
	}

	/** A card tile's border, radius and hover (saved in the root's old hover attribute) paint through the assembler. */
	public function test_card_grid_card_border_radius_and_legacy_hover(): void {
		$items = array(
			array(
				'title'       => 'One',
				'description' => 'Two',
			),
		);
		$lines = $this->lines(
			'card-grid',
			array(
				'items'              => $items,
				'cardBorderColour'   => 'primary',
				'cardBorderWidth'    => array(
					'top'    => '2px',
					'right'  => '2px',
					'bottom' => '2px',
					'left'   => '2px',
				),
				'cardRadius'         => '12px',
				'borderColourHover'  => 'secondary',
			)
		);
		$this->assertDecl( $lines, '', '.sgs-card-grid__item', 'border-width:2px 2px 2px 2px' );
		$this->assertDecl( $lines, '', '.sgs-card-grid__item', 'border-radius:12px' );
		$this->assertDecl( $lines, '', '.sgs-card-grid__item', 'border-color:var(--wp--preset--color--primary,currentColor)' );
		$this->assertDecl( $lines, '', '.sgs-card-grid__item:hover', 'border-color:var(--wp--preset--color--secondary,currentColor)' );
		foreach ( $lines as $line ) {
			$this->assertStringNotContainsString( '--sgs-card-border-color', $line );
			$this->assertStringNotContainsString( '--sgs-card-border-width', $line );
		}
		$own = $this->lines(
			'card-grid',
			array(
				'items'                 => $items,
				'cardBorderColour'      => 'primary',
				'borderColourHover'     => 'secondary',
				'cardBorderColourHover' => 'accent',
			)
		);
		$this->assertDecl( $own, '', '.sgs-card-grid__item:hover', 'border-color:var(--wp--preset--color--accent,currentColor)' );
	}

	/** Filter chips: a one-length width saved as "2px" paints on every side; resting, hover and active are separate rules. */
	public function test_post_grid_filter_chip_border_resting_hover_active(): void {
		$lines = $this->lines(
			'post-grid',
			array(
				'showFilters'              => true,
				'filterBorderWidth'        => '2px',
				'filterBorderColour'       => 'primary',
				'filterBorderColourHover'  => 'secondary',
				'filterActiveBorderWidth'  => '3px',
				'filterActiveBorderColour' => 'accent',
			)
		);
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter', 'border-width:2px 2px 2px 2px' );
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter', 'border-color:var(--wp--preset--color--primary,currentColor)' );
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter:hover', 'border-color:var(--wp--preset--color--secondary,currentColor)' );
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter--active', 'border-width:3px 3px 3px 3px' );
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter--active', 'border-color:var(--wp--preset--color--accent,currentColor)' );
		foreach ( $lines as $line ) {
			foreach ( array( '--sgs-pg-filter-border', '--sgs-pg-filter-bw', '--sgs-pg-filter-active-border', '--sgs-pg-filter-active-bw' ) as $gone ) {
				$this->assertStringNotContainsString( $gone, $line );
			}
		}
		// The active rule prints after the resting rule, so the active chip keeps its own colour and width.
		$css = implode( "\n", $lines );
		$this->assertLessThan( strpos( $css, '__filter--active' ), strpos( $css, '__filter ' . '=>' ) );
	}

	/** A width per side and a category radius per corner and device (the shapes the shared control writes). */
	public function test_post_grid_filter_width_per_side_and_category_radius_per_device(): void {
		$lines = $this->lines(
			'post-grid',
			array(
				'showFilters'       => true,
				'filterBorderWidth' => array(
					'top'    => '1px',
					'right'  => '2px',
					'bottom' => '1px',
					'left'   => '2px',
				),
				'categoryRadius'    => array(
					'desktop' => array(
						'topLeft'     => '4px',
						'topRight'    => '4px',
						'bottomLeft'  => '4px',
						'bottomRight' => '4px',
					),
					'tablet'  => array( 'topLeft' => '8px' ),
				),
			)
		);
		$this->assertDecl( $lines, '', '.sgs-post-grid__filter', 'border-width:1px 2px 1px 2px' );
		$this->assertDecl( $lines, '', '.sgs-post-grid__category', 'border-top-left-radius:4px' );
		$this->assertDecl( $lines, '1023', '.sgs-post-grid__category', 'border-top-left-radius:8px' );
	}

	/** A category radius saved as one length prints as one radius. */
	public function test_post_grid_category_radius_one_length(): void {
		$lines = $this->lines( 'post-grid', array( 'categoryRadius' => '6px' ) );
		$this->assertDecl( $lines, '', '.sgs-post-grid__category', 'border-radius:6px' );
	}

	/** Unset hover prints nothing for the chip. */
	public function test_post_grid_unset_chip_hover_prints_nothing(): void {
		$lines = $this->lines( 'post-grid', array( 'showFilters' => true ) );
		$this->assertNoProperty( $lines, '.sgs-post-grid__filter:hover', 'border' );
	}

	/** The accordion's filter chip: colour, hover and corner radius (a length, saved as before) print through the assembler. */
	public function test_accordion_filter_chip_colour_hover_and_radius(): void {
		$lines = $this->lines(
			'accordion',
			array(
				'filterEnabled'             => true,
				'filterChipBorderColour'    => 'primary',
				'filterChipBorderColourHover' => 'secondary',
				'filterChipRadius'          => '8px',
			)
		);
		$this->assertDecl( $lines, '', '.sgs-accordion__chip', 'border-color:var(--wp--preset--color--primary,currentColor)' );
		$this->assertDecl( $lines, '', '.sgs-accordion__chip', 'border-radius:8px' );
		$this->assertDecl( $lines, '', '.sgs-accordion__chip:hover', 'border-color:var(--wp--preset--color--secondary,currentColor)' );
	}
}
