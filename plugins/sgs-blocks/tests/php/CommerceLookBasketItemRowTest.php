<?php
/**
 * The basket's item rows take the draft's price alignment, a Remove word, the quantity number's look and the plus and minus buttons' look
 * (Mama's basket draft: price `align-self:start`, "Remove" 14px bold underlined, quantity number 16px bold, plus and minus 20px in 42x40
 * buttons at full opacity). Each is a Cart look setting: sgsItemPriceAlignSelf, sgsItemRemoveWord, sgsItemQtyInput*, sgsItemQtyButton*.
 * Unset, none prints anything, so no site changes until it sets them.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CommerceLookBasketItemRowTest extends TestCase {

	private function css( array $attrs, string $block = 'cart' ): string {
		$root   = dirname( __DIR__, 2 ) . '/';
		$script = tempnam( sys_get_temp_dir(), 'sgsbir' );
		file_put_contents(
			$script,
			"<?php\ndefine( 'ABSPATH', " . var_export( $root, true ) . " );\ndefine( 'SGS_BLOCKS_PATH', ABSPATH );\n"
			. "require ABSPATH . 'scripts/qa/lib/wp-stubs.php';\nrequire ABSPATH . 'includes/render-helpers.php';\n"
			. "require ABSPATH . 'includes/woocommerce/commerce-look/writer.php';\n"
			. 'echo \\SGS\\Blocks\\sgs_commerce_look_css( json_decode( ' . var_export( json_encode( $attrs ), true ) . ', true ), '
			. var_export( $block, true ) . ", 'sgs-x' );\n"
		);
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			unlink( $script );
		}
	}

	/** The declarations of the rules whose selector contains `$needle`, joined with ';'. */
	private function declarations( string $css, string $needle ): string {
		preg_match_all( '/([^{}]+)\{((?:[^{}]|\{[^{}]*\})*)\}/', $css, $rules, PREG_SET_ORDER );
		$found = array();
		foreach ( $rules as $rule ) {
			if ( false !== strpos( $rule[1], $needle ) ) {
				$found[] = rtrim( $rule[2], ';' );
			}
		}
		return implode( ';', $found );
	}

	private function draft_look(): array {
		return array(
			'sgsItemPriceAlignSelf'       => array( 'desktop' => 'flex-start' ),
			'sgsItemRemoveWord'           => 'Remove',
			'sgsItemRemoveFontSize'       => 14,
			'sgsItemRemoveFontWeight'     => '700',
			'sgsItemRemoveTextDecoration' => 'underline',
			'sgsItemQtyInputFontSize'     => 16,
			'sgsItemQtyInputFontWeight'   => '700',
			'sgsItemQtyButtonFontSize'    => 20,
			'sgsItemQtyButtonWidth'       => array( 'desktop' => '42px' ),
			'sgsItemQtyButtonHeight'      => array( 'desktop' => '40px' ),
			'sgsItemQtyButtonOpacity'     => array( 'desktop' => '1' ),
		);
	}

	public function test_the_quantity_number_takes_a_width_so_the_pill_is_as_wide_as_the_draft(): void {
		$css = $this->css( array( 'sgsItemQtyInputWidth' => array( 'desktop' => '22px', 'mobile' => '30px' ) ) );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-quantity-selector .wc-block-components-quantity-selector__input{width:22px;}', $css );
		$this->assertStringContainsString( 'width:30px', $css, 'a phone width of its own' );
		$this->assertStringContainsString( '.sgs-x .wc-block-components-quantity-selector .wc-block-components-quantity-selector__input{min-width:0;}', $css, 'WooCommerce\'s 40px floor is lifted, or a narrower width does nothing' );
		$this->assertStringNotContainsString( 'quantity-selector__input', $this->css( array() ), 'unset keeps WooCommerce\'s own width' );
		$this->assertStringNotContainsString( 'quantity-selector__input', $this->css( array( 'sgsItemQtyInputWidth' => array( 'desktop' => '22px' ) ), 'checkout' ), 'the checkout summary has no quantity field' );
	}

	public function test_the_price_cell_takes_the_place_in_its_row(): void {
		$d = $this->declarations( $this->css( $this->draft_look() ), '.wc-block-cart-item__total' );
		$this->assertStringContainsString( 'align-self:flex-start', $d, 'the cell, the row\'s own grid item, takes the draft\'s top alignment' );
		$this->assertStringNotContainsString( 'align-self', $this->declarations( $this->css( $this->draft_look() ), '.wc-block-components-product-price' ), 'the price inside the cell places nothing in the row' );
	}

	public function test_remove_shows_the_word_instead_of_the_bin_icon_and_keeps_the_draft_text_look(): void {
		$css = $this->css( $this->draft_look() );
		$this->assertStringContainsString( 'wc-block-cart-item__remove-link::after{content:"Remove";}', $css );
		$this->assertStringContainsString( 'wc-block-cart-item__remove-link svg{display:none;}', $css, 'the icon gives way to the word' );
		$d = $this->declarations( $css, 'wc-block-cart-item__remove-link' );
		$this->assertStringContainsString( 'font-size:14px', $d );
		$this->assertStringContainsString( 'font-weight:700', $d );
		$this->assertStringContainsString( 'text-decoration:underline', $d );
	}

	public function test_the_quantity_number_and_the_plus_minus_buttons_take_the_drafts_look(): void {
		$css   = $this->css( $this->draft_look() );
		$input = $this->declarations( $css, 'quantity-selector__input' );
		$this->assertStringContainsString( 'font-size:16px', $input );
		$this->assertStringContainsString( 'font-weight:700', $input );
		$button = $this->declarations( $css, 'quantity-selector__button' );
		foreach ( array( 'font-size:20px', 'width:42px', 'height:40px', 'opacity:1' ) as $want ) {
			$this->assertStringContainsString( $want, $button, "the buttons print $want" );
		}
		$this->assertStringContainsString( 'quantity-selector__button:where(:not(:disabled)){opacity:1;}', $css, 'only a button that can be pressed takes the strength: the minus at quantity 1 stays faded' );
	}

	public function test_control_unset_prints_none_of_it_and_a_checkout_never_prints_the_basket_only_rows(): void {
		$css = $this->css( array() );
		foreach ( array( 'remove-link', 'quantity-selector__input', 'quantity-selector__button', 'product-price' ) as $needle ) {
			$this->assertStringNotContainsString( $needle, $css, "nothing set prints no $needle rule" );
		}
		$checkout = $this->css( $this->draft_look(), 'checkout' );
		$this->assertStringNotContainsString( 'remove-link', $checkout, 'the checkout summary has no Remove link' );
		$this->assertStringNotContainsString( 'quantity-selector__button', $checkout );
	}

	public function test_a_word_that_could_break_the_style_block_is_cleaned(): void {
		foreach ( array( 'Remove</style><script>x</script>', "Re\"move;}body{x:y", 'Re\\move', "Rem\nove" ) as $bad ) {
			$css = $this->css( array( 'sgsItemRemoveWord' => $bad ) );
			$this->assertStringNotContainsString( '<', $css, "value $bad leaves no angle bracket" );
			preg_match_all( '/::after\{content:([^}]*)\}/', $css, $m );
			$this->assertCount( 1, $m[1], "value $bad prints one content declaration" );
			$this->assertMatchesRegularExpression( '/^"[A-Za-z0-9 :]*";$/', $m[1][0], "value $bad prints a plain quoted word, nothing that could end the string or the rule" );
			$this->assertStringNotContainsString( "\n", $css );
		}
		$this->assertStringNotContainsString( 'remove-link', $this->css( array( 'sgsItemRemoveWord' => '   ' ) ), 'a blank word prints nothing' );
		$long = $this->css( array( 'sgsItemRemoveWord' => str_repeat( 'a', 90 ) ) );
		$this->assertStringContainsString( 'content:"' . str_repeat( 'a', 40 ) . '"', $long, 'at most 40 characters' );
	}

	public function test_a_column_gap_stacks_the_column_and_nothing_else_adds_to_it(): void {
		$css = $this->css( array( 'sgsItemsColumnGap' => array( 'desktop' => '16px', 'mobile' => '10px' ), 'sgsSummaryColumnGap' => array( 'desktop' => '12px' ) ) );
		$this->assertStringContainsString( '.sgs-x .wc-block-cart__main{display:flex;flex-direction:column;}', $css, 'a gap on WooCommerce\'s plain block column paints nothing' );
		$this->assertStringContainsString( '.sgs-x .wc-block-cart__main{gap:16px;}', $css );
		$this->assertStringContainsString( 'gap:10px', $css, 'a phone gap of its own' );
		$this->assertStringContainsString( '.sgs-x .wc-block-cart__sidebar{gap:12px;}', $css );
		$this->assertStringContainsString( '.sgs-x .wc-block-cart__sidebar > .wc-block-cart__submit{margin-bottom:0;}', $css, 'the button\'s own 16px would add to the gap under it' );
		$this->assertStringContainsString( '.sgs-x .wc-block-cart__sidebar > .wc-block-cart__payment-options:empty{display:none;}', $css, 'an empty wallet box would take a second gap' );
		$this->assertStringNotContainsString( 'wc-block-cart__main', $this->css( array() ), 'unset leaves WooCommerce\'s column as it is' );
		$this->assertStringNotContainsString( 'flex-direction', $this->css( array( 'sgsSummaryColumnGap' => array( 'desktop' => 'red;}' ) ) ), 'a value that is no length prints nothing' );
	}

	public function test_a_set_stepper_or_button_size_is_the_size_drawn(): void {
		$css = $this->css( array( 'sgsItemQtyButtonHeight' => array( 'desktop' => '40px' ), 'sgsItemStepperHeight' => array( 'desktop' => '40px' ) ) );
		$this->assertStringContainsString( 'quantity-selector__button{min-height:0;}', $css, 'the theme\'s 44px least size is lifted' );
		$this->assertStringContainsString( '.wc-block-components-quantity-selector{min-height:0;}', $css );
		$this->assertStringNotContainsString( 'min-width', $css, 'a width nobody set keeps its least size' );
	}

	public function test_the_quantity_row_the_line_and_remove_take_the_drafts_spacing(): void {
		$css = $this->css(
			array(
				'sgsItemQuantityRowMargin'     => array( 'desktop' => array( 'top' => '6px' ) ),
				'sgsItemQuantityRowGap'        => array( 'desktop' => '12px', 'mobile' => '8px' ),
				'sgsItemQuantityRowAlignItems' => array( 'desktop' => 'center' ),
				'sgsItemQuantityRowFlexWrap'   => array( 'desktop' => 'wrap' ),
				'sgsItemAlignItems'            => array( 'desktop' => 'center' ),
				'sgsItemRemovePadding'         => array( 'desktop' => array( 'top' => '10px', 'bottom' => '10px' ) ),
				'sgsSummaryHeadingPadding'     => array( 'desktop' => array( 'top' => '0px' ) ),
			)
		);
		$row = $this->declarations( $css, '.wc-block-cart-item__quantity' );
		foreach ( array( 'margin-top:6px', 'gap:12px', 'align-items:center', 'flex-wrap:wrap' ) as $want ) {
			$this->assertStringContainsString( $want, $row, "the quantity and Remove row prints $want" );
		}
		$this->assertStringContainsString( 'gap:8px', $css, 'a phone gap of its own' );
		$this->assertStringContainsString( 'padding-top:10px', $this->declarations( $css, 'wc-block-cart-item__remove-link' ) );
		$this->assertStringContainsString( 'padding-top:0', $this->declarations( $css, 'wc-block-cart__totals-title' ) );
		$this->assertStringNotContainsString( 'flex-wrap', $this->css( array( 'sgsItemQuantityRowFlexWrap' => array( 'desktop' => 'sideways' ) ) ), 'a word off the list prints nothing' );
	}

	public function test_the_space_below_the_basket_is_the_whole_space(): void {
		$css = $this->css( array( 'sgsLayoutMarginBottom' => array( 'desktop' => '0px' ) ) );
		$this->assertMatchesRegularExpression( '/\.wc-block-components-sidebar-layout\{margin-bottom:0(px)?;?\}/', $css );
		$this->assertStringContainsString( '.wc-block-components-sidebar-layout > .wc-block-components-sidebar{margin-bottom:0;}', $css, 'the stacked summary adds none of its own' );
		$this->assertStringNotContainsString( 'sidebar-layout > .wc-block-components-sidebar{', $this->css( array() ), 'unset, WooCommerce keeps its own' );
	}

	public function test_lines_drawn_as_cards_lose_the_tables_own_spacing_and_the_word_its_icon_box(): void {
		$cards = $this->css( array( 'sgsItemBorderWidth' => array( 'desktop' => '2px' ), 'sgsItemBorderStyle' => array( 'desktop' => 'solid' ) ) );
		$this->assertStringContainsString( '{border-spacing:0;}', $cards );
		$this->assertStringNotContainsString( 'border-spacing', $this->css( array() ) );
		$this->assertStringContainsString( 'wc-block-cart-item__remove-link{width:auto;height:auto;}', $this->css( $this->draft_look() ), 'the word is not held in the 24px icon box' );
	}
}
