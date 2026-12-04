<?php
/**
 * The form family's borders (sgs/form, the form-field-* blocks, sgs/choice-flow, sgs/choice-flow-question) are painted by the
 * shared assembler (sgs_border_element_decls), and what each one paints for a value saved the old way is what the hand-built
 * rules painted before the move.
 *
 * The expected values below were recorded on the commit before each group moved (its own rule, custom property or helper) and
 * are kept as the proof. A recorded value is what reaches the element: a declaration on the element, or a custom property the
 * stylesheet reads for that declaration. The class that carries the block's hash is normalised to `.UID`.
 *
 * Each group then has its new reach: a hover colour prints a hover rule, a per-side or per-device value prints per side or
 * device.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter FormBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FormBorderPartsTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const SIDES = array( 'top', 'right', 'bottom', 'left' );

	/**
	 * A box with the same length on every side.
	 *
	 * @param string $v CSS length.
	 * @return array<string, string>
	 */
	private static function box( string $v ): array {
		return array_fill_keys( self::SIDES, $v );
	}

	/**
	 * The rules of a CSS text as [ context, selector, declarations ]; context is '' or the media query text.
	 *
	 * @param string $css CSS text.
	 * @return array<int, array{0: string, 1: string, 2: string[]}>
	 */
	private static function rules( string $css ): array {
		$css = (string) preg_replace( '/\.sgs-[a-z0-9-]*-[0-9a-f]{8,32}/', '.UID', $css );
		$out = array();
		$pos = 0;
		$len = strlen( $css );
		while ( $pos < $len ) {
			$open = strpos( $css, '{', $pos );
			if ( false === $open ) {
				break;
			}
			$head = trim( substr( $css, $pos, $open - $pos ) );
			if ( 0 === strpos( $head, '@media' ) ) {
				$depth = 1;
				$i     = $open + 1;
				while ( $i < $len && $depth > 0 ) {
					$depth += '{' === $css[ $i ] ? 1 : ( '}' === $css[ $i ] ? -1 : 0 );
					++$i;
				}
				foreach ( self::rules( substr( $css, $open + 1, $i - $open - 2 ) ) as $rule ) {
					$out[] = array( $head, $rule[1], $rule[2] );
				}
				$pos = $i;
				continue;
			}
			$close = strpos( $css, '}', $open );
			$decls = array();
			foreach ( explode( ';', substr( $css, $open + 1, $close - $open - 1 ) ) as $decl ) {
				if ( '' !== trim( $decl ) ) {
					$decls[] = trim( $decl );
				}
			}
			$out[] = array( '', $head, $decls );
			$pos   = $close + 1;
		}
		return $out;
	}

	/**
	 * Every declaration of the rules whose selector contains $needle, in the given media context, sorted.
	 *
	 * @param string $css    CSS text.
	 * @param string $needle Part of the selector.
	 * @param string $ctx    '' or the media query text begun with '@media'.
	 * @return string[]
	 */
	private static function decls_of( string $css, string $needle, string $ctx = '' ): array {
		$found = array();
		foreach ( self::rules( $css ) as $rule ) {
			if ( ( '' === $ctx ? '' === $rule[0] : 0 === strpos( $rule[0], $ctx ) ) && false !== strpos( $rule[1], $needle ) ) {
				$found = array_merge( $found, $rule[2] );
			}
		}
		$found = array_values( array_unique( $found ) );
		sort( $found );
		return $found;
	}

	/**
	 * Every declaration of the rules whose selector is exactly $selector, in the given media context, sorted.
	 *
	 * @param string $css      CSS text.
	 * @param string $selector The whole selector.
	 * @param string $ctx      '' or the media query text begun with '@media'.
	 * @return string[]
	 */
	private static function decls_at( string $css, string $selector, string $ctx = '' ): array {
		$found = array();
		foreach ( self::rules( $css ) as $rule ) {
			if ( ( '' === $ctx ? '' === $rule[0] : 0 === strpos( $rule[0], $ctx ) ) && $rule[1] === $selector ) {
				$found = array_merge( $found, $rule[2] );
			}
		}
		$found = array_values( array_unique( $found ) );
		sort( $found );
		return $found;
	}

	/**
	 * The corner radius the tick box of a checkbox field ends up with: a border-radius on the box, or the custom property the
	 * stylesheet reads for it.
	 *
	 * @param string $css CSS text.
	 * @param string $ctx Media context.
	 * @return string The radius, or '' when the box keeps the stylesheet's own.
	 */
	private static function tick_box_radius( string $css, string $ctx = '' ): string {
		foreach ( self::decls_of( $css, 'input[type="checkbox"]', $ctx ) as $decl ) {
			if ( 0 === strpos( $decl, 'border-radius:' ) ) {
				return substr( $decl, strlen( 'border-radius:' ) );
			}
		}
		foreach ( self::decls_of( $css, '.UID', $ctx ) as $decl ) {
			if ( 0 === strpos( $decl, '--sgs-option-box-radius:' ) ) {
				return substr( $decl, strlen( '--sgs-option-box-radius:' ) );
			}
		}
		return '';
	}

	/**
	 * The CSS a block prints for these attributes.
	 *
	 * @param string               $slug  Block slug.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return string
	 */
	private function css( string $slug, array $attrs ): string {
		return $this->render_block( $slug, $attrs )['css'];
	}

	/**
	 * Attributes of a card-row checkbox field.
	 *
	 * @param array<string, mixed> $extra Further attributes.
	 * @return array<string, mixed>
	 */
	private static function checkbox( array $extra = array() ): array {
		return array_merge(
			array(
				'fieldName'          => 'x',
				'options'            => array(
					array(
						'label' => 'A',
						'value' => 'a',
					),
				),
				'optionPresentation' => 'card',
			),
			$extra
		);
	}


	public function test_checkbox_unset_prints_no_border_and_no_box_radius(): void {
		$css = $this->css( 'sgs/form-field-checkbox', self::checkbox() );
		$this->assertSame( array(), self::decls_of( $css, '.sgs-form-field__option' ) );
		$this->assertSame( '', self::tick_box_radius( $css ) );
	}

	public function test_checkbox_row_border_saved_as_strings_prints_what_it_printed_before(): void {
		$css = $this->css(
			'sgs/form-field-checkbox',
			self::checkbox(
				array(
					'rowBorderWidth'  => self::box( '2px' ),
					'rowBorderStyle'  => 'dashed',
					'rowBorderColour' => 'primary',
				)
			)
		);
		$this->assertSame(
			array(
				'border-color:var(--wp--preset--color--primary, currentColor)',
				'border-style:dashed',
				'border-width:2px 2px 2px 2px',
			),
			self::decls_of( $css, '.UID .sgs-form-field__option' )
		);
	}

	public function test_checkbox_row_border_with_a_width_and_no_colour_keeps_the_current_colour(): void {
		$css = $this->css( 'sgs/form-field-checkbox', self::checkbox( array( 'rowBorderWidth' => self::box( '1px' ) ) ) );
		$this->assertSame(
			array(
				'border-color:currentColor',
				'border-style:solid',
				'border-width:1px 1px 1px 1px',
			),
			self::decls_of( $css, '.UID .sgs-form-field__option' )
		);
	}

	public function test_checkbox_row_corners_print_per_corner(): void {
		$css = $this->css(
			'sgs/form-field-checkbox',
			self::checkbox( array( 'rowBorderRadius' => array( 'desktop' => array( 'topLeft' => '4px' ) ) ) )
		);
		$this->assertSame( array( 'border-top-left-radius:4px' ), self::decls_of( $css, '.UID .sgs-form-field__option' ) );
	}

	public function test_checkbox_tick_box_radius_saved_as_a_length_reaches_the_box(): void {
		$this->assertSame( '12px', self::tick_box_radius( $this->css( 'sgs/form-field-checkbox', self::checkbox( array( 'boxRadius' => '12px' ) ) ) ) );
	}

	public function test_checkbox_tick_box_radius_saved_as_a_bare_number_is_pixels(): void {
		$this->assertSame( '9px', self::tick_box_radius( $this->css( 'sgs/form-field-checkbox', self::checkbox( array( 'boxRadius' => '9' ) ) ) ) );
	}

	public function test_checkbox_row_hover_colour_prints_a_hover_rule(): void {
		$css = $this->css(
			'sgs/form-field-checkbox',
			self::checkbox(
				array(
					'rowBorderWidth'       => self::box( '2px' ),
					'rowBorderColour'      => 'primary',
					'rowBorderColourHover' => 'secondary',
				)
			)
		);
		$this->assertContains( 'border-color:var(--wp--preset--color--secondary, currentColor)', self::decls_of( $css, ':hover' ) );
	}

	public function test_checkbox_row_border_per_side_and_per_device_prints_per_side_and_device(): void {
		$css = $this->css(
			'sgs/form-field-checkbox',
			self::checkbox(
				array(
					'rowBorderWidth' => array(
						'desktop' => array( 'bottom' => '1px' ),
						'mobile'  => array( 'bottom' => '3px' ),
					),
					'rowBorderStyle' => array(
						'top'    => 'solid',
						'bottom' => 'dashed',
					),
				)
			)
		);
		$this->assertContains( 'border-bottom-style:dashed', self::decls_of( $css, '.UID .sgs-form-field__option' ) );
		$this->assertContains( 'border-width:0 0 3px 0', self::decls_of( $css, '.UID .sgs-form-field__option', '@media' ) );
	}

	public function test_checkbox_tick_box_radius_per_device_prints_per_device(): void {
		$css = $this->css(
			'sgs/form-field-checkbox',
			self::checkbox(
				array(
					'boxRadius' => array(
						'desktop' => array(
							'topLeft'     => '10px',
							'topRight'    => '10px',
							'bottomRight' => '10px',
							'bottomLeft'  => '10px',
						),
						'mobile'  => array( 'topLeft' => '2px' ),
					),
				)
			)
		);
		$this->assertContains( 'border-bottom-right-radius:10px', self::decls_of( $css, 'input[type="checkbox"]' ) );
		$this->assertSame( array( 'border-top-left-radius:2px' ), self::decls_of( $css, 'input[type="checkbox"]', '@media' ) );
	}

	/**
	 * The four sides of a `border-width` declaration in the list, whatever shorthand it was written in.
	 *
	 * @param string[] $decls Declarations.
	 * @return string[] top, right, bottom, left; empty when the list holds no border-width.
	 */
	private static function width_sides( array $decls ): array {
		foreach ( $decls as $decl ) {
			if ( 0 === strpos( $decl, 'border-width:' ) ) {
				$parts = preg_split( '/\s+/', trim( substr( $decl, strlen( 'border-width:' ) ) ) );
				$n     = count( $parts );
				if ( 1 === $n ) {
					return array_fill( 0, 4, $parts[0] );
				}
				if ( 2 === $n ) {
					return array( $parts[0], $parts[1], $parts[0], $parts[1] );
				}
				if ( 3 === $n ) {
					return array( $parts[0], $parts[1], $parts[2], $parts[1] );
				}
				return $parts;
			}
		}
		return array();
	}

	/**
	 * Attributes of a two-tile field.
	 *
	 * @param array<string, mixed> $extra Further attributes.
	 * @return array<string, mixed>
	 */
	private static function tiles( array $extra = array() ): array {
		return array_merge(
			array(
				'fieldName' => 't',
				'label'     => 'T',
				'tiles'     => array(
					array(
						'value' => 'a',
						'label' => 'A',
					),
				),
			),
			$extra
		);
	}

	private const TILE_REST = '.UID .sgs-form-tile:not(.sgs-form-tile--selected):not(:has(input:checked))';

	private const TILE_CHOSEN = '.UID .sgs-form-tile--selected,.UID .sgs-form-tile:has(input:checked)';

	public function test_tiles_unset_prints_no_border(): void {
		$css = $this->css( 'sgs/form-field-tiles', self::tiles() );
		$this->assertSame( array(), self::decls_of( $css, 'border' ) );
	}

	public function test_tiles_field_and_tile_borders_saved_as_strings_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/form-field-tiles',
			self::tiles(
				array(
					'borderWidth'      => self::box( '2px' ),
					'borderStyle'      => 'dashed',
					'borderColour'     => 'primary',
					'tileBorderWidth'  => self::box( '1px' ),
					'tileBorderStyle'  => 'dotted',
					'tileBorderColour' => '#ff0000',
					'tileRadius'       => '6px',
				)
			)
		);
		$this->assertSame(
			array(
				'border-color:var(--wp--preset--color--primary, currentColor)',
				'border-style:dashed',
				'border-width:2px 2px 2px 2px',
			),
			self::decls_of( $css, '.UID.sgs-form-field--tiles' )
		);
		$this->assertSame( array( 'border-color:#ff0000' ), self::decls_at( $css, self::TILE_REST . ':not(:hover)' ) );
		$this->assertSame( array( 'border-style:dotted', 'border-width:1px 1px 1px 1px' ), self::decls_at( $css, self::TILE_REST ) );
		$this->assertSame( array( 'border-radius:6px' ), self::decls_at( $css, '.UID .sgs-form-tile' ) );
	}

	public function test_tiles_chosen_tile_width_saved_as_a_length_reaches_every_side(): void {
		$css = $this->css( 'sgs/form-field-tiles', self::tiles( array( 'tileSelectedBorderWidth' => '4px' ) ) );
		$this->assertSame( array( '4px', '4px', '4px', '4px' ), self::width_sides( self::decls_at( $css, self::TILE_CHOSEN ) ) );
	}

	public function test_tiles_chosen_tile_width_never_sets_a_style(): void {
		$css = $this->css( 'sgs/form-field-tiles', self::tiles( array( 'tileSelectedBorderWidth' => '4px' ) ) );
		foreach ( self::decls_at( $css, self::TILE_CHOSEN ) as $decl ) {
			$this->assertStringStartsNotWith( 'border-style:', $decl );
		}
	}

	public function test_tiles_hover_colours_print_hover_rules_for_the_field_and_a_resting_tile(): void {
		$css = $this->css(
			'sgs/form-field-tiles',
			self::tiles(
				array(
					'borderWidth'           => self::box( '2px' ),
					'borderColour'          => 'primary',
					'borderColourHover'     => 'secondary',
					'tileBorderWidth'       => self::box( '1px' ),
					'tileBorderColour'      => 'primary',
					'tileBorderColourHover' => '#00ff00',
				)
			)
		);
		$this->assertContains( 'border-color:var(--wp--preset--color--secondary, currentColor)', self::decls_of( $css, '.sgs-form-field--tiles:hover' ) );
		$this->assertContains( 'border-color:#00ff00', self::decls_of( $css, self::TILE_REST . ':hover' ) );
	}

	public function test_tiles_chosen_tile_width_per_side_and_device_prints_per_side_and_device(): void {
		$css = $this->css(
			'sgs/form-field-tiles',
			self::tiles(
				array(
					'tileSelectedBorderWidth' => array(
						'desktop' => array( 'bottom' => '3px' ),
						'mobile'  => array( 'bottom' => '1px' ),
					),
				)
			)
		);
		$this->assertSame( array( '0', '0', '3px', '0' ), self::width_sides( self::decls_at( $css, self::TILE_CHOSEN ) ) );
		$this->assertSame( array( '0', '0', '1px', '0' ), self::width_sides( self::decls_at( $css, self::TILE_CHOSEN, '@media' ) ) );
	}

	public function test_tiles_tile_gradient_paints_a_ring_on_the_resting_tile(): void {
		$css = $this->css(
			'sgs/form-field-tiles',
			self::tiles(
				array(
					'tileBorderWidth'          => self::box( '2px' ),
					'tileBorderColourGradient' => 'linear-gradient(90deg,#f00,#00f)',
				)
			)
		);
		$this->assertContains( 'background:linear-gradient(90deg,#f00,#00f)', self::decls_of( $css, '.sgs-form-tile' ) );
	}
}
