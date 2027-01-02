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

	// The focused field: the class repeated, so the look outranks a field's own (field-focus-css.php).
	private const FOCUSED = '.UID .sgs-form-field__input.sgs-form-field__input.sgs-form-field__input.sgs-form-field__input:not([type=file]):focus';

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

	/**
	 * The four corner radii a declaration list ends up with, whatever longhands or shorthand wrote them.
	 *
	 * @param string[] $decls Declarations.
	 * @return string[] top-left, top-right, bottom-right, bottom-left; a corner nobody set is ''.
	 */
	private static function corners( array $decls ): array {
		$out = array( '', '', '', '' );
		$map = array(
			'border-top-left-radius'     => 0,
			'border-top-right-radius'    => 1,
			'border-bottom-right-radius' => 2,
			'border-bottom-left-radius'  => 3,
		);
		foreach ( $decls as $decl ) {
			if ( 0 === strpos( $decl, 'border-radius:' ) ) {
				$parts = preg_split( '/\s+/', trim( substr( $decl, strlen( 'border-radius:' ) ) ) );
				$n     = count( $parts );
				$out   = 1 === $n ? array_fill( 0, 4, $parts[0] ) : ( 2 === $n ? array( $parts[0], $parts[1], $parts[0], $parts[1] ) : ( 3 === $n ? array( $parts[0], $parts[1], $parts[2], $parts[1] ) : $parts ) );
				continue;
			}
			foreach ( $map as $prop => $at ) {
				if ( 0 === strpos( $decl, $prop . ':' ) ) {
					$out[ $at ] = substr( $decl, strlen( $prop ) + 1 );
				}
			}
		}
		return $out;
	}

	private const CFQ_CARD = '.UID.UID.sgs-choice-flow-question .sgs-choice-flow-question__options .sgs-choice-flow-question__option-button';

	private const CFQ_REST = self::CFQ_CARD . ':not(.sgs-choice-flow-question__option-button--selected)';

	private const CFQ_BADGE = '.UID.UID.sgs-choice-flow-question .sgs-choice-flow-question__options .sgs-choice-flow-question__option-badge';

	/**
	 * Attributes of a two-option question.
	 *
	 * @param array<string, mixed> $extra Further attributes.
	 * @return array<string, mixed>
	 */
	private static function question( array $extra = array() ): array {
		return array_merge(
			array(
				'question' => 'Which box?',
				'options'  => array(
					array(
						'label' => 'Single',
						'value' => 'single',
					),
					array(
						'label' => 'Double',
						'value' => 'double',
					),
				),
			),
			$extra
		);
	}

	public function test_question_unset_prints_no_card_border(): void {
		$css = $this->css( 'sgs/choice-flow-question', self::question() );
		$this->assertSame( array(), self::decls_at( $css, self::CFQ_CARD ) );
		$this->assertSame( array(), self::decls_at( $css, self::CFQ_BADGE ) );
	}

	public function test_question_option_card_border_saved_the_old_way_reaches_the_card(): void {
		$css = $this->css(
			'sgs/choice-flow-question',
			self::question(
				array(
					'optionCardBorderWidth'      => self::box( '1px' ),
					'optionCardBorderStyle'      => 'solid',
					'optionCardBorderRadius'     => array(
						'topLeft'     => '14px',
						'topRight'    => '14px',
						'bottomRight' => '14px',
						'bottomLeft'  => '14px',
					),
					'optionCardColourBorder'     => '#e8e0d0',
					'optionCardColourBorderHover' => '#1d3557',
				)
			)
		);
		$card = self::decls_at( $css, self::CFQ_CARD );
		$this->assertContains( 'border-style:solid', $card );
		$this->assertSame( array( '1px', '1px', '1px', '1px' ), self::width_sides( $card ) );
		$this->assertSame( array( '14px', '14px', '14px', '14px' ), self::corners( $card ) );
		$this->assertContains( 'border-color:#e8e0d0', self::decls_at( $css, self::CFQ_REST ) );
		$this->assertContains( 'border-color:#1d3557', self::decls_of( $css, self::CFQ_REST . ':hover' ) );
		$this->assertContains( 'border-color:#1d3557', self::decls_at( $css, self::CFQ_REST . ':focus-visible' ) );
	}

	public function test_question_option_card_fill_still_prints_at_rest_and_on_hover(): void {
		$css = $this->css(
			'sgs/choice-flow-question',
			self::question(
				array(
					'optionCardColourBackground'      => '#fffdf8',
					'optionCardColourBackgroundHover' => '#f9cf6e',
				)
			)
		);
		$this->assertContains( 'background-color:#fffdf8', self::decls_at( $css, self::CFQ_REST ) );
		$this->assertContains( 'background-color:#f9cf6e', self::decls_of( $css, self::CFQ_REST . ':hover' ) );
	}

	public function test_question_badge_radius_saved_as_a_length_reaches_every_corner(): void {
		$css = $this->css( 'sgs/choice-flow-question', self::question( array( 'optionBadgeRadius' => '9px' ) ) );
		$this->assertSame( array( '9px', '9px', '9px', '9px' ), self::corners( self::decls_at( $css, self::CFQ_BADGE ) ) );
	}

	public function test_question_option_card_corners_and_width_per_device_print_in_their_query(): void {
		$css = $this->css(
			'sgs/choice-flow-question',
			self::question(
				array(
					'optionCardBorderWidth'  => array(
						'desktop' => self::box( '2px' ),
						'mobile'  => array( 'bottom' => '1px' ),
					),
					'optionCardBorderRadius' => array(
						'desktop' => array( 'topLeft' => '12px' ),
						'mobile'  => array( 'topLeft' => '4px' ),
					),
				)
			)
		);
		$this->assertSame( array( '12px', '', '', '' ), self::corners( self::decls_at( $css, self::CFQ_CARD ) ) );
		$this->assertSame( array( '4px', '', '', '' ), self::corners( self::decls_at( $css, self::CFQ_CARD, '@media' ) ) );
		// A side the mobile box leaves out takes the desktop width.
		$this->assertSame( array( '2px', '2px', '1px', '2px' ), self::width_sides( self::decls_at( $css, self::CFQ_CARD, '@media' ) ) );
	}

	public function test_question_badge_radius_per_device_prints_in_its_query(): void {
		$css = $this->css(
			'sgs/choice-flow-question',
			self::question(
				array(
					'optionBadgeRadius' => array(
						'desktop' => array(
							'topLeft'     => '9px',
							'topRight'    => '9px',
							'bottomRight' => '9px',
							'bottomLeft'  => '9px',
						),
						'mobile'  => array( 'topLeft' => '2px' ),
					),
				)
			)
		);
		$this->assertSame( array( '9px', '9px', '9px', '9px' ), self::corners( self::decls_at( $css, self::CFQ_BADGE ) ) );
		$this->assertSame( array( '2px', '', '', '' ), self::corners( self::decls_at( $css, self::CFQ_BADGE, '@media' ) ) );
	}

	private const CF_ROOT = '.UID.wp-block-sgs-choice-flow.sgs-choice-flow--layout-showcase';

	public function test_flow_unset_prints_no_note_or_toggle_border(): void {
		$css = $this->css( 'sgs/choice-flow', array() );
		$this->assertSame( array(), self::decls_at( $css, self::CF_ROOT . ' .sgs-choice-flow__summary-note' ) );
		$this->assertSame( array(), self::decls_of( $css, '.sgs-info-toggle' ) );
	}

	public function test_flow_stage_note_and_info_toggle_border_colours_saved_the_old_way_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/choice-flow',
			array(
				'stageNoteBorderColour'       => 'primary',
				'infoToggleBorderColour'      => '#112233',
				'infoToggleBorderColourHover' => '#445566',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--primary, currentColor)' ), self::decls_at( $css, self::CF_ROOT . ' .sgs-choice-flow__summary-note' ) );
		$this->assertSame( array( 'border-color:#112233' ), self::decls_at( $css, self::CF_ROOT . ' .sgs-info-toggle' ) );
		$this->assertSame( array( 'border-color:#445566' ), self::decls_of( $css, '.sgs-info-toggle:hover' ) );
		$this->assertSame( array( 'border-color:#445566' ), self::decls_of( $css, '.sgs-info-toggle:focus-visible' ) );
	}

	public function test_flow_stage_note_hover_colour_prints_a_hover_rule(): void {
		$css = $this->css(
			'sgs/choice-flow',
			array(
				'stageNoteBorderColour'      => 'primary',
				'stageNoteBorderColourHover' => '#abcdef',
			)
		);
		$this->assertSame( array( 'border-color:#abcdef' ), self::decls_of( $css, '.sgs-choice-flow__summary-note:hover' ) );
	}

	private const FORM_ROOT = '.UID.sgs-form';

	private const FORM_TILE = '.UID .sgs-form-tile';

	private const FORM_FILE_LABEL = '.UID .sgs-form-field__file-label';

	private const FORM_NATIVE_INPUT = '.UID .sgs-form-field__file-zone--native .sgs-form-field__file-input';

	private const FORM_NATIVE_CONTENT = '<div class="sgs-form-field__file-zone sgs-form-field__file-zone--native"><input class="sgs-form-field__file-input"></div>';

	private const RING = array(
		'-webkit-mask-composite:xor',
		'-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0)',
		'background:linear-gradient(red,blue)',
		'border-radius:inherit',
		'content:""',
		'inset:0',
		'margin:-2px',
		'mask-composite:exclude',
		'padding:2px',
		'pointer-events:none',
		'position:absolute',
	);

	private const RING_HOVER = array( 'background:linear-gradient(blue,red)' );

	public function test_form_unset_prints_no_border_on_any_group(): void {
		$css = $this->css( 'sgs/form', array() );
		$this->assertSame( array(), self::decls_at( $css, self::FORM_ROOT ) );
		$this->assertSame( array(), self::decls_of( $css, 'sgs-form-tile' ) );
		$this->assertSame( array(), self::decls_of( $css, 'file-label' ) );
		$this->assertSame( array(), self::decls_of( $css, 'sgs-form__actions' ) );
		$this->assertSame( array(), self::decls_of( $css, ':focus' ) );
	}

	public function test_form_root_border_and_ring_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'borderWidth'  => self::box( '2px' ),
				'borderStyle'  => 'dashed',
				'borderColour' => 'primary',
			)
		);
		$this->assertSame(
			array(
				'border-color:var(--wp--preset--color--primary, currentColor)',
				'border-style:dashed',
				'border-width:2px 2px 2px 2px',
			),
			self::decls_at( $css, self::FORM_ROOT )
		);
		$ring = $this->css(
			'sgs/form',
			array(
				'borderWidth'          => self::box( '2px' ),
				'borderStyle'          => 'dashed',
				'borderColourGradient' => 'linear-gradient(red,blue)',
			)
		);
		$this->assertSame( self::RING, self::decls_at( $ring, self::FORM_ROOT . '::before' ) );
		$this->assertContains( 'border-color:transparent', self::decls_at( $ring, self::FORM_ROOT ) );
	}

	public function test_form_tile_colours_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'tileBorderColour'      => 'primary',
				'tileBorderColourHover' => 'accent',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--primary, currentColor)' ), self::decls_at( $css, self::FORM_TILE ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form-tile:hover' ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form-tile:focus-visible' ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form-tile:has(:focus-visible)' ) );
	}

	public function test_form_tile_gradient_ring_prints_what_it_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'tileBorderColour'              => 'primary',
				'tileBorderColourGradient'      => 'linear-gradient(red,blue)',
				'tileBorderColourHover'         => 'accent',
				'tileBorderColourHoverGradient' => 'linear-gradient(blue,red)',
			)
		);
		$this->assertSame( array( 'background-clip:padding-box', 'border-color:transparent', 'position:relative' ), self::decls_at( $css, self::FORM_TILE ) );
		$this->assertSame( self::RING, self::decls_at( $css, self::FORM_TILE . '::before' ) );
		$this->assertSame( self::RING_HOVER, self::decls_of( $css, 'sgs-form-tile:hover::before' ) );
		$this->assertSame( self::RING_HOVER, self::decls_of( $css, 'sgs-form-tile:has(:focus-visible)::before' ) );
	}

	public function test_form_file_label_colours_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fileLabelBorderColour'      => 'primary',
				'fileLabelBorderColourHover' => 'accent',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--primary, currentColor)' ), self::decls_at( $css, self::FORM_FILE_LABEL ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'file-zone:not(.sgs-form-field__file-zone--native):hover .sgs-form-field__file-label' ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'file-label:focus-visible' ) );
	}

	public function test_form_file_label_gradient_ring_prints_what_it_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fileLabelBorderColour'              => 'primary',
				'fileLabelBorderColourGradient'      => 'linear-gradient(red,blue)',
				'fileLabelBorderColourHover'         => 'accent',
				'fileLabelBorderColourHoverGradient' => 'linear-gradient(blue,red)',
			)
		);
		$this->assertSame( array( 'background-clip:padding-box', 'border-color:transparent', 'position:relative' ), self::decls_at( $css, self::FORM_FILE_LABEL ) );
		$this->assertSame( self::RING, self::decls_at( $css, self::FORM_FILE_LABEL . '::before' ) );
		$this->assertSame( self::RING_HOVER, self::decls_of( $css, 'file-zone:not(.sgs-form-field__file-zone--native):hover .sgs-form-field__file-label::before' ) );
		$this->assertSame( self::RING_HOVER, self::decls_of( $css, 'file-label:has(:focus-visible)::before' ) );
	}

	public function test_form_file_label_width_style_and_corners_print_what_they_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fileLabelBorderWidth'  => self::box( '3px' ),
				'fileLabelBorderStyle'  => 'dashed',
				'fileLabelBorderRadius' => '8px',
			)
		);
		$this->assertSame( array( 'border-radius:8px', 'border-style:dashed', 'border-width:3px 3px 3px 3px' ), self::decls_at( $css, self::FORM_FILE_LABEL ) );
	}

	public function test_form_native_file_input_takes_the_colours_but_not_the_box(): void {
		$css = $this->render_block(
			'sgs/form',
			array(
				'fileLabelBorderColour'      => 'primary',
				'fileLabelBorderColourHover' => 'accent',
				'fileLabelBorderWidth'       => self::box( '3px' ),
			),
			array(),
			array(),
			self::FORM_NATIVE_CONTENT
		)['css'];
		$this->assertSame( array( 'border-color:var(--wp--preset--color--primary, currentColor)' ), self::decls_at( $css, self::FORM_NATIVE_INPUT ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'file-input:hover' ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'file-input:focus-visible' ) );
	}

	public function test_form_field_focus_width_prints_what_it_printed_before(): void {
		$css = $this->css( 'sgs/form', array( 'fieldFocusBorderWidth' => self::box( '2px' ) ) );
		$this->assertSame( array( 'border-width:2px 2px 2px 2px' ), self::decls_at( $css, self::FOCUSED ) );
	}

	/**
	 * The divider is the same line as before (a 2px dashed line along the top edge in the colour, with the same three custom
	 * properties the sticky row's reset reads): the assembler writes it as shorthands with the other three sides at 0.
	 */
	public function test_form_actions_divider_prints_what_it_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'actionsBorderTopWidth'  => '2px',
				'actionsBorderTopStyle'  => 'dashed',
				'actionsBorderTopColour' => 'primary',
			)
		);
		$this->assertSame(
			array(
				'--sgs-form-actions-border-colour:var(--wp--preset--color--primary, currentColor)',
				'--sgs-form-actions-border-style:dashed',
				'--sgs-form-actions-border-width:2px',
				'border-color:var(--wp--preset--color--primary, currentColor)',
				'border-style:dashed',
				'border-width:2px 0 0 0',
			),
			self::decls_at( $css, '.UID .sgs-form__actions' )
		);
	}

	public function test_form_actions_divider_with_only_a_width_is_solid_in_the_text_colour(): void {
		$css = $this->css( 'sgs/form', array( 'actionsBorderTopWidth' => '1px' ) );
		$this->assertSame(
			array(
				'--sgs-form-actions-border-colour:currentcolor',
				'--sgs-form-actions-border-style:solid',
				'--sgs-form-actions-border-width:1px',
				'border-color:currentcolor',
				'border-style:solid',
				'border-width:1px 0 0 0',
			),
			self::decls_at( $css, '.UID .sgs-form__actions' )
		);
	}

	public function test_form_sticky_row_border_prints_what_it_printed_before(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'actionsSticky'             => array(
					'desktop' => true,
					'tablet'  => false,
				),
				'actionsStickyBorderColour' => 'primary',
				'actionsBorderTopWidth'     => '2px',
			)
		);
		$this->assertContains( 'border-top:1px solid var(--wp--preset--color--primary, currentColor)', self::decls_at( $css, '.UID .sgs-form__actions' ) );
		$this->assertContains(
			'border-top:var(--sgs-form-actions-border-width,0) var(--sgs-form-actions-border-style,solid) var(--sgs-form-actions-border-colour,currentcolor)',
			self::decls_at( $css, '.UID .sgs-form__actions', '@media(max-width:1023.98px)' )
		);
	}

	public function test_form_root_hover_colour_prints_a_hover_rule(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'borderColour'      => 'primary',
				'borderColourHover' => 'accent',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, '.UID.sgs-form:hover' ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, '.UID.sgs-form:has(:focus-visible)' ) );
	}

	public function test_form_root_hover_gradient_paints_the_ring_on_hover(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'borderWidth'               => self::box( '2px' ),
				'borderColourGradient'      => 'linear-gradient(red,blue)',
				'borderColourHoverGradient' => 'linear-gradient(blue,red)',
			)
		);
		$this->assertSame( self::RING_HOVER, self::decls_of( $css, '.UID.sgs-form:hover::before' ) );
	}

	public function test_form_field_hover_colour_prints_a_hover_rule_and_leaves_the_resting_colour_to_the_property(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fieldBorderColour'      => 'primary',
				'fieldBorderColourHover' => 'accent',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, '.sgs-form-field__input:hover' ) );
		$this->assertSame( array( '--sgs-field-edge-colour:var(--wp--preset--color--primary, currentColor)' ), self::decls_at( $css, '.UID' ) );
		$this->assertSame( array(), self::decls_at( $css, '.UID .sgs-form-field__input' ) );
	}

	public function test_form_tile_hover_colour_prints_without_a_resting_colour(): void {
		$css = $this->css( 'sgs/form', array( 'tileBorderColourHover' => 'accent' ) );
		$this->assertSame( array(), self::decls_at( $css, self::FORM_TILE ) );
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form-tile:hover' ) );
	}

	public function test_form_file_label_gradient_ring_takes_the_label_width(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fileLabelBorderColourGradient' => 'linear-gradient(red,blue)',
				'fileLabelBorderWidth'          => self::box( '3px' ),
			)
		);
		$ring = self::decls_at( $css, self::FORM_FILE_LABEL . '::before' );
		$this->assertContains( 'margin:-3px', $ring );
		$this->assertContains( 'padding:3px', $ring );
	}

	public function test_form_file_label_width_per_side_and_per_device_prints_per_side_and_device(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fileLabelBorderColour' => 'primary',
				'fileLabelBorderWidth'  => array(
					'desktop' => array( 'top' => '1px' ),
					'mobile'  => array(
						'top'    => '4px',
						'bottom' => '2px',
					),
				),
			)
		);
		$this->assertContains( 'border-width:1px 0 0 0', self::decls_at( $css, self::FORM_FILE_LABEL ) );
		$this->assertContains( 'border-width:4px 0 2px 0', self::decls_at( $css, self::FORM_FILE_LABEL, '@media(max-width:767.98px)' ) );
	}

	public function test_form_field_focus_width_per_side_and_per_device_prints_per_side_and_device(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'fieldFocusBorderWidth' => array(
					'desktop' => array( 'top' => '1px' ),
					'mobile'  => array(
						'top'    => '4px',
						'bottom' => '2px',
					),
				),
			)
		);
		$this->assertSame( array( 'border-width:1px 0 0 0' ), self::decls_at( $css, self::FOCUSED ) );
		$this->assertSame( array( 'border-width:4px 0 2px 0' ), self::decls_at( $css, self::FOCUSED, '@media(max-width:767.98px)' ) );
	}

	public function test_form_actions_divider_per_side_and_per_device_prints_per_side_and_device(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'actionsBorderTopWidth'  => array(
					'desktop' => array(
						'top'    => '2px',
						'bottom' => '1px',
					),
					'mobile'  => array( 'top' => '0' ),
				),
				'actionsBorderTopColour' => 'primary',
			)
		);
		$this->assertContains( 'border-width:2px 0 1px 0', self::decls_at( $css, '.UID .sgs-form__actions' ) );
		$this->assertContains( '--sgs-form-actions-border-width:2px', self::decls_at( $css, '.UID .sgs-form__actions' ) );
		// The mobile box sets only its top (0): the bottom takes the desktop width.
		$this->assertContains( 'border-width:0px 0 1px 0', self::decls_at( $css, '.UID .sgs-form__actions', '@media(max-width:767.98px)' ) );
	}

	public function test_form_actions_divider_hover_colour_prints_a_hover_rule_and_no_divider_without_a_width(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'actionsBorderTopWidth'       => '1px',
				'actionsBorderTopColour'      => 'primary',
				'actionsBorderTopColourHover' => 'accent',
			)
		);
		$this->assertSame( array( 'border-color:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form__actions:hover' ) );
		$none = $this->css(
			'sgs/form',
			array(
				'actionsBorderTopColour'      => 'primary',
				'actionsBorderTopColourHover' => 'accent',
			)
		);
		$this->assertSame( array(), self::decls_of( $none, 'sgs-form__actions' ) );
	}

	public function test_form_sticky_row_hover_colour_changes_the_line_through_a_property(): void {
		$css = $this->css(
			'sgs/form',
			array(
				'actionsSticky'                 => array( 'desktop' => true ),
				'actionsStickyBorderColour'     => 'primary',
				'actionsStickyBorderColourHover' => 'accent',
			)
		);
		$this->assertContains(
			'border-top:1px solid var(--sgs-form-sticky-line,var(--wp--preset--color--primary, currentColor))',
			self::decls_at( $css, '.UID .sgs-form__actions' )
		);
		$this->assertSame( array( '--sgs-form-sticky-line:var(--wp--preset--color--accent, currentColor)' ), self::decls_of( $css, 'sgs-form__actions:hover' ) );
	}
}
