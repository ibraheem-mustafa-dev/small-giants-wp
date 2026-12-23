<?php
/**
 * The account block's borders are painted by the shared assembler (sgs_border_element_decls), and what each one paints for a value
 * saved the old way is what the hand-built rules painted before the move.
 *
 * The comparison is by what a visitor sees, not by CSS text: the rules the block prints for one element are resolved into the
 * border each side ends up with (width, style, colour) and each corner's radius, per device. `border:0`, `border-left:1px solid x`
 * and `border-width:0 0 0 1px;border-style:solid;border-color:x` resolve to the same thing. The expected values below were
 * recorded on the commit before the move (every border painted by its own rule: the cell table's `border`, `border-left` and
 * `border-bottom` lines and its `border-radius` rows, the card's and orders-empty card's colour helper) and kept as the proof.
 *
 * Covered: an unset border prints nothing; the cell table's width settings (a length per device, one side for the sidebar line and
 * the tab row line, four sides for the frames, a literal zero meaning no border, a computed length keeping its border); the corner
 * rows (a length per device); the menu item, order row, address card, sign-in card, card, orders-empty card and field borders saved
 * as strings and boxes. Then the new reach: a hover colour prints a hover rule, a per-side value prints per side.
 *
 * The CSS comes from the pure builders in a child process, as CartBorderPartsTest does.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter AccountBorderPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class AccountBorderPartsTest extends TestCase {

	private const ROOT = '.x.wp-block-sgs-account';

	private const R = '.x.wp-block-sgs-account.sgs-account';

	private const BORDER = 'var(--wp--preset--color--border)';

	private const NAV = '.x.wp-block-sgs-account.sgs-account nav.woocommerce-MyAccount-navigation';

	private const ITEM = '.x.wp-block-sgs-account.sgs-account nav.woocommerce-MyAccount-navigation li.woocommerce-MyAccount-navigation-link > a';

	private const PAIR = '.x.wp-block-sgs-account.sgs-account .sgs-account__wc > #customer_login.u-columns.col2-set';

	private const PAIR_CELL = '.x.wp-block-sgs-account.sgs-account .sgs-account__wc > #customer_login.u-columns.col2-set > div';

	private const RESET_FORM = '.x.wp-block-sgs-account.sgs-account .sgs-account__wc > form.lost_reset_password.woocommerce-ResetPassword';

	private const RESET_NOTICE = '.x.wp-block-sgs-account:has(form.lost_reset_password) .woocommerce-error';

	private const FIELDSET = '.x.wp-block-sgs-account.sgs-account form.woocommerce-EditAccountForm fieldset';

	private const ORDER_ROW = '.x.wp-block-sgs-account .sgs-account__orders-list .sgs-account__order';

	private const ORDER_ROW_R = '.x.wp-block-sgs-account.sgs-account .sgs-account__orders-list .sgs-account__order';

	private const SIDES = array( 'top', 'right', 'bottom', 'left' );

	private const CORNERS = array( 'top-left', 'top-right', 'bottom-right', 'bottom-left' );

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
	 * The CSS one account builder prints for these attributes.
	 *
	 * @param string               $builder look, scoped, field or auth.
	 * @param array<string, mixed> $attrs   Block attributes.
	 */
	private function css( string $builder, array $attrs ): string {
		$root  = dirname( __DIR__, 2 );
		$calls = array(
			'look'   => 'sgs_account_look_css',
			'scoped' => 'sgs_account_scoped_css',
			'field'  => 'sgs_account_field_css',
			'auth'   => 'sgs_account_auth_card_css',
		);
		$code  = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' foreach ( array( "look-css", "header", "cells-css", "render-css", "field-css", "signed-out" ) as $f ) {'
			. ' require_once ' . var_export( $root . '/includes/account/helpers-account-', true ) . ' . $f . ".php"; }'
			. ' echo ' . $calls[ $builder ] . '( ' . var_export( $attrs, true ) . ', ' . var_export( self::ROOT, true ) . ' );';
		$script = tempnam( sys_get_temp_dir(), 'sgsab' );
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	/**
	 * The rules of a CSS text as [ context, selector, declarations ]. Context is '' (no media query) or the query text.
	 *
	 * @param string $css CSS text.
	 * @return array<int, array{0: string, 1: string, 2: string[]}>
	 */
	private static function rules( string $css ): array {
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
				$inner = substr( $css, $open + 1, $i - $open - 2 );
				foreach ( self::rules( $inner ) as $rule ) {
					$out[] = array( $head, $rule[1], $rule[2] );
				}
				$pos = $i;
				continue;
			}
			$close = strpos( $css, '}', $open );
			$body  = substr( $css, $open + 1, $close - $open - 1 );
			$decls = array();
			foreach ( explode( ';', $body ) as $decl ) {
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
	 * Split a CSS value into its space-separated parts, keeping a function call whole.
	 *
	 * @param string $value Value text.
	 * @return string[]
	 */
	private static function parts( string $value ): array {
		$out   = array();
		$depth = 0;
		$cur   = '';
		foreach ( str_split( trim( $value ) ) as $ch ) {
			if ( '(' === $ch ) {
				++$depth;
			} elseif ( ')' === $ch ) {
				--$depth;
			}
			if ( ' ' === $ch && 0 === $depth ) {
				if ( '' !== $cur ) {
					$out[] = $cur;
				}
				$cur = '';
				continue;
			}
			$cur .= $ch;
		}
		if ( '' !== $cur ) {
			$out[] = $cur;
		}
		return $out;
	}

	/**
	 * Expand a one-to-four value list to top, right, bottom, left (or the corners in their own order).
	 *
	 * @param string[] $parts Value parts.
	 * @return string[] Four values.
	 */
	private static function four( array $parts ): array {
		$n = count( $parts );
		if ( 1 === $n ) {
			return array( $parts[0], $parts[0], $parts[0], $parts[0] );
		}
		if ( 2 === $n ) {
			return array( $parts[0], $parts[1], $parts[0], $parts[1] );
		}
		if ( 3 === $n ) {
			return array( $parts[0], $parts[1], $parts[2], $parts[1] );
		}
		return array( $parts[0], $parts[1], $parts[2], $parts[3] );
	}

	/**
	 * Apply one declaration to the running border state.
	 *
	 * @param array<string, array<string, string>> $state Per side: w (width), s (style), c (colour); and radius per corner under 'r'.
	 * @param string                               $decl  A declaration.
	 */
	private static function apply( array &$state, string $decl ): void {
		$colon = strpos( $decl, ':' );
		$prop  = trim( substr( $decl, 0, $colon ) );
		$val   = trim( substr( $decl, $colon + 1 ) );
		if ( in_array( $prop, array( 'border', 'border-top', 'border-right', 'border-bottom', 'border-left' ), true ) ) {
			$sides = 'border' === $prop ? self::SIDES : array( substr( $prop, 7 ) );
			$parts = self::parts( $val );
			foreach ( $sides as $side ) {
				if ( '0' === $val ) {
					$state[ $side ] = array(
						'w' => '0',
						's' => 'none',
						'c' => '',
					);
					continue;
				}
				$state[ $side ] = array(
					'w' => $parts[0] ?? '',
					's' => $parts[1] ?? 'none',
					'c' => $parts[2] ?? '',
				);
			}
			return;
		}
		if ( in_array( $prop, array( 'border-width', 'border-style', 'border-color' ), true ) ) {
			$key = array(
				'border-width' => 'w',
				'border-style' => 's',
				'border-color' => 'c',
			)[ $prop ];
			foreach ( self::four( self::parts( $val ) ) as $i => $v ) {
				$state[ self::SIDES[ $i ] ][ $key ] = $v;
			}
			return;
		}
		if ( 1 === preg_match( '/^border-(top|right|bottom|left)-(width|style|color)$/', $prop, $m ) ) {
			$state[ $m[1] ][ array(
				'width' => 'w',
				'style' => 's',
				'color' => 'c',
			)[ $m[2] ] ] = $val;
			return;
		}
		if ( 'border-radius' === $prop ) {
			foreach ( self::four( self::parts( $val ) ) as $i => $v ) {
				$state['r'][ self::CORNERS[ $i ] ] = $v;
			}
			return;
		}
		if ( 1 === preg_match( '/^border-(top-left|top-right|bottom-right|bottom-left)-radius$/', $prop, $m ) ) {
			$state['r'][ $m[1] ] = $val;
		}
	}

	/**
	 * The comma-separated selectors of a rule head (a comma inside parentheses stays).
	 *
	 * @param string $head Rule head.
	 * @return string[]
	 */
	private static function head_parts( string $head ): array {
		$out   = array();
		$depth = 0;
		$cur   = '';
		foreach ( str_split( $head ) as $ch ) {
			$depth += '(' === $ch ? 1 : ( ')' === $ch ? -1 : 0 );
			if ( ',' === $ch && 0 === $depth ) {
				$out[] = $cur;
				$cur   = '';
				continue;
			}
			$cur .= $ch;
		}
		$out[] = $cur;
		return $out;
	}

	/**
	 * What one element looks like: the border each side shows (width style colour, '' when none shows) and each corner's radius,
	 * on each device, from every rule on exactly this selector. A device lists the base rules, then its own (a query for the
	 * tablet or mobile range adds to the base); a query that holds neither (the desktop-only sidebar) is its own context.
	 *
	 * @param string $css      CSS text.
	 * @param string|string[] $selector The full selector, or the selectors of one element.
	 * @return array<string, array<string, string>> Context => side or corner => value.
	 */
	private static function look( string $css, $selector ): array {
		$by_ctx    = array();
		$selectors = (array) $selector;
		foreach ( self::rules( $css ) as $rule ) {
			if ( array() !== array_intersect( $selectors, array_map( 'trim', self::head_parts( $rule[1] ) ) ) ) {
				$by_ctx[ $rule[0] ][] = $rule[2];
			}
		}
		$order  = array(
			'desktop' => array( '' ),
			'tablet'  => array( '', '@media(max-width:1023.98px)' ),
			'mobile'  => array( '', '@media(max-width:1023.98px)', '@media(max-width:767.98px)' ),
			'wide'    => array( '@media(min-width:1024px)' ),
		);
		$result = array();
		$last   = array();
		foreach ( $order as $device => $contexts ) {
			$state = array();
			foreach ( $contexts as $ctx ) {
				foreach ( $by_ctx[ $ctx ] ?? array() as $decls ) {
					foreach ( $decls as $decl ) {
						self::apply( $state, $decl );
					}
				}
			}
			$seen = array();
			foreach ( self::SIDES as $side ) {
				$w = $state[ $side ]['w'] ?? '';
				$s = $state[ $side ]['s'] ?? '';
				if ( '' !== $w && ! in_array( $w, array( '0', '0px', '0rem' ), true ) && 'none' !== $s && '' !== $s ) {
					$seen[ $side ] = $w . ' ' . $s . ' ' . ( ( $state[ $side ]['c'] ?? '' ) ?: 'unset' );
				}
			}
			foreach ( $state['r'] ?? array() as $corner => $r ) {
				if ( ! in_array( $r, array( '', '0', '0px' ), true ) || 'wide' !== $device ) {
					$seen[ 'r-' . $corner ] = $r;
				}
			}
			ksort( $seen );
			if ( 'wide' === $device ) {
				if ( array() !== $seen ) {
					$result['wide'] = $seen;
				}
				continue;
			}
			if ( $seen !== $last ) {
				$result[ $device ] = $seen;
			}
			$last = $seen;
		}
		return $result;
	}

	/**
	 * All four sides with one width, style and colour.
	 *
	 * @param string $w Width.
	 * @param string $s Style.
	 * @param string $c Colour.
	 * @return array<string, string>
	 */
	private static function all_sides( string $w, string $s, string $c ): array {
		$out = array();
		foreach ( self::SIDES as $side ) {
			$out[ $side ] = $w . ' ' . $s . ' ' . $c;
		}
		return $out;
	}

	/**
	 * Four corners with one radius.
	 *
	 * @param string $r Radius.
	 * @return array<string, string>
	 */
	private static function corners( string $r ): array {
		$out = array();
		foreach ( self::CORNERS as $corner ) {
			$out[ 'r-' . $corner ] = $r;
		}
		return $out;
	}

	/**
	 * Unset prints nothing for any border of the block.
	 */
	public function test_unset_prints_no_border(): void {
		foreach ( array( 'look', 'scoped', 'field', 'auth' ) as $builder ) {
			$css = $this->css( $builder, array() );
			$this->assertEquals( array(), self::look( $css, self::PAIR ), $builder );
			$this->assertDoesNotMatchRegularExpression( '/border-(?:left|bottom|top|right)?-?(?:width|style|color|radius)?\s*:/', $css, $builder . ' prints a border with nothing set' );
		}
	}

	/**
	 * The sidebar line: one side, desktop-only; the tab row line: one side on the devices that set it.
	 */
	public function test_edge_lines(): void {
		$css = $this->css( 'look', array( 'menuSidebarBorderWidth' => array( 'desktop' => '1px', 'tablet' => '5px' ) ) );
		$this->assertEquals( array( 'wide' => array( 'left' => '1px solid ' . self::BORDER ) ), self::look( $css, '.x.wp-block-sgs-account.sgs-account--desktop-sidebar nav.woocommerce-MyAccount-navigation' ) );
		$this->assertStringNotContainsString( '5px', $css );

		$css = $this->css( 'look', array( 'menuTabRowBorderWidth' => array( 'tablet' => '1px' ) ) );
		$this->assertEquals(
			array( 'tablet' => array( 'bottom' => '1px solid ' . self::BORDER ) ),
			self::look( $css, self::NAV )
		);
	}

	/**
	 * A sidebar menu from 1024px shows its own line, or none: the tab row's line belongs to the tabs layout.
	 */
	public function test_the_tab_row_line_leaves_a_sidebar_menu(): void {
		$sidebar = '.x.wp-block-sgs-account.sgs-account--desktop-sidebar nav.woocommerce-MyAccount-navigation';
		$both    = $this->css( 'look', array( 'menuTabRowBorderWidth' => array( 'desktop' => '1px' ), 'menuSidebarBorderWidth' => array( 'desktop' => '2px' ) ) );
		$this->assertGreaterThan( strpos( $both, self::NAV . '{' ), strpos( $both, $sidebar ), 'equal weight: the sidebar line prints after the tab row line' );
		$this->assertMatchesRegularExpression( '/border-width:\s*0 0 0 2px/', substr( $both, (int) strpos( $both, $sidebar ) ) );

		$alone = $this->css( 'look', array( 'menuTabRowBorderWidth' => array( 'desktop' => '1px' ) ) );
		$this->assertStringContainsString( '@media(min-width:1024px){' . $sidebar . '{border:0;}}', $alone );
		$this->assertStringNotContainsString( 'border:0', $this->css( 'look', array() ) );
	}

	/**
	 * WooCommerce underlines the current menu item with a rule stronger than the Menu text rule: the chosen decoration is repeated on
	 * that item, and the block's stylesheet takes the underline off where none is chosen.
	 */
	public function test_the_current_menu_item_keeps_the_chosen_decoration(): void {
		$current = '.x.wp-block-sgs-account.sgs-account nav.woocommerce-MyAccount-navigation li.is-active a{text-decoration:';
		$this->assertStringContainsString( $current . 'underline;}', $this->css( 'scoped', array( 'menuTextDecoration' => 'underline' ) ) );
		$this->assertStringNotContainsString( $current, $this->css( 'scoped', array() ) );
		$this->assertStringNotContainsString( $current, $this->css( 'scoped', array( 'menuTextDecoration' => 'red;}' ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-account nav\.woocommerce-MyAccount-navigation li\.is-active a \{\s*text-decoration: none;/', (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/account/style.css' ) );
	}

	/**
	 * The four-side frames: a width on every side, solid, in the theme's border colour; a literal zero is no border; a computed
	 * length keeps its border.
	 */
	public function test_frames(): void {
		$frames = array(
			'authPairBorderWidth'         => self::PAIR,
			'authPairCellBorderWidth'     => self::PAIR_CELL,
			'resetFormBorderWidth'        => self::RESET_FORM,
			'resetNoticeBorderWidth'      => self::RESET_NOTICE,
			'accountFieldsetBorderWidth'  => self::FIELDSET,
		);
		foreach ( $frames as $attr => $selector ) {
			$css = $this->css( 'look', array( $attr => array( 'desktop' => '2px', 'mobile' => '1px' ) ) );
			$this->assertEquals(
				array(
					'desktop' => self::all_sides( '2px', 'solid', self::BORDER ),
					'mobile'  => self::all_sides( '1px', 'solid', self::BORDER ),
				),
				self::look( $css, $selector ),
				$attr
			);
			foreach ( array( '0px', '0', '0rem' ) as $zero ) {
				$this->assertEquals( array(), self::look( $this->css( 'look', array( $attr => array( 'desktop' => $zero ) ) ), $selector ), $attr . ' ' . $zero . ' is no border' );
			}
			$css = $this->css( 'look', array( $attr => array( 'desktop' => 'calc(1px + 1px)' ) ) );
			$this->assertEquals( array( 'desktop' => self::all_sides( 'calc(1px + 1px)', 'solid', self::BORDER ) ), self::look( $css, $selector ), $attr . ' computed' );
		}
	}

	/**
	 * The corner rows: a length per device; a device that sets none keeps the one above.
	 */
	public function test_corner_rows(): void {
		$rows = array(
			'menuItemRadius'      => self::ITEM,
			'authPairCellRadius'  => self::PAIR_CELL,
			'resetFormRadius'     => self::RESET_FORM,
			'ordersRowRadius'     => array( self::ORDER_ROW, self::ORDER_ROW_R ),
		);
		foreach ( $rows as $attr => $selector ) {
			// The order rows exist only with the rows on (the list here), so the row corner is read with it on.
			$css = $this->css( 'look', array( $attr => array( 'desktop' => '8px', 'tablet' => '4px' ), 'ordersRowList' => true ) );
			$this->assertEquals(
				array(
					'desktop' => self::corners( '8px' ),
					'tablet'  => self::corners( '4px' ),
				),
				self::look( $css, $selector ),
				$attr
			);
		}
	}

	/**
	 * The menu item: width box, style and colour saved as strings paint on the link; a Hover colour prints a hover rule.
	 */
	public function test_menu_item(): void {
		$css = $this->css(
			'look',
			array(
				'menuItemBorderWidth'  => self::box( '1.5px' ),
				'menuItemBorderStyle'  => 'solid',
				'menuItemBorderColour' => '#3a2418',
			)
		);
		$this->assertEquals( array( 'desktop' => self::all_sides( '1.5px', 'solid', '#3a2418' ) ), self::look( $css, self::ITEM ) );

		$css = $this->css(
			'look',
			array(
				'menuItemBorderWidth'       => self::box( '1px' ),
				'menuItemBorderColour'      => '#111111',
				'menuItemBorderColourHover' => '#222222',
			)
		);
		$this->assertMatchesRegularExpression( '/' . preg_quote( self::ITEM, '/' ) . ':hover[^{]*\{[^}]*border-color:#222222/', $css );
	}

	/**
	 * The order rows: a frame saved as a box, dashed, in a colour; the row corners.
	 */
	public function test_order_row(): void {
		$css = $this->css(
			'look',
			array(
				'ordersRowList'        => true,
				'ordersRowBorderWidth' => self::box( '2px' ),
				'ordersRowBorderStyle' => 'dashed',
				'ordersRowBorderColour' => '#3a2418',
				'ordersRowRadius'      => array( 'desktop' => '14px' ),
			)
		);
		$this->assertEquals(
			array( 'desktop' => self::all_sides( '2px', 'dashed', '#3a2418' ) + self::corners( '14px' ) ),
			self::look( $css, array( self::ORDER_ROW, self::ORDER_ROW_R ) )
		);
	}

	/**
	 * The orders-empty card: a border colour paints the card's border colour; a Hover colour prints a hover rule.
	 */
	public function test_orders_empty(): void {
		$sel = '.x.wp-block-sgs-account .sgs-account__orders-empty';
		$css = $this->css( 'look', array( 'ordersEmptyState' => true, 'ordersEmptyBorderColour' => '#3a2418' ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $sel, '/' ) . '\{[^}]*border-color:#3a2418/', $css );
		$css = $this->css( 'look', array( 'ordersEmptyState' => true, 'ordersEmptyBorderColour' => '#3a2418', 'ordersEmptyBorderColourHover' => '#112233' ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $sel, '/' ) . ':hover[^{]*\{[^}]*border-color:#112233/', $css );
	}

	/**
	 * The address card and the sign-in card: width, style, colour and corners saved the old way.
	 */
	public function test_address_and_sign_in_cards(): void {
		$css = $this->css(
			'look',
			array(
				'addressCardBorderWidth'  => self::box( '1px' ),
				'addressCardBorderStyle'  => 'dotted',
				'addressCardBorderColour' => '#3a2418',
				'addressCardBorderRadius' => array( 'desktop' => self::corner_box( '6px' ) ),
			)
		);
		$this->assertEquals(
			array( 'desktop' => self::all_sides( '1px', 'dotted', '#3a2418' ) + self::corners( '6px' ) ),
			self::look( $css, '.x.wp-block-sgs-account .woocommerce-Address' )
		);
		$css = $this->css(
			'auth',
			array(
				'signedOutCardBorderWidth'  => self::box( '1px' ),
				'signedOutCardBorderColour' => '#3a2418',
				'signedOutCardBorderRadius' => array( 'desktop' => self::corner_box( '6px' ), 'mobile' => array( 'topLeft' => '2px' ) ),
			)
		);
		$got = self::look( $css, '.x.wp-block-sgs-account .sgs-account__auth-card' );
		$this->assertEquals( self::all_sides( '1px', 'solid', '#3a2418' ) + self::corners( '6px' ), $got['desktop'] );
		$this->assertEquals( '2px', $got['mobile']['r-top-left'] );
	}

	/**
	 * A corner object with one radius on every corner.
	 *
	 * @param string $r Radius.
	 * @return array<string, string>
	 */
	private static function corner_box( string $r ): array {
		return array(
			'topLeft'     => $r,
			'topRight'    => $r,
			'bottomRight' => $r,
			'bottomLeft'  => $r,
		);
	}

	/**
	 * The dashboard and auth cards' border: width, style and colour; a style of none paints no border.
	 */
	public function test_card(): void {
		$sel = '.x.wp-block-sgs-account .sgs-account__card';
		$css = $this->css(
			'scoped',
			array(
				'cardBorderWidth'  => self::box( '2px' ),
				'cardBorderStyle'  => 'dashed',
				'cardBorderColour' => '#3a2418',
			)
		);
		$this->assertEquals( array( 'desktop' => self::all_sides( '2px', 'dashed', '#3a2418' ) ), self::look( $css, $sel ) );
		$css = $this->css( 'scoped', array( 'cardBorderColour' => '#3a2418' ) );
		$this->assertEquals( array(), self::look( $css, $sel ), 'a colour with no width shows no border' );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $sel, '/' ) . '\{[^}]*border-color:#3a2418/', $css );
		$css = $this->css(
			'scoped',
			array(
				'cardBorderWidth'  => self::box( '2px' ),
				'cardBorderStyle'  => 'none',
				'cardBorderColour' => '#3a2418',
			)
		);
		$this->assertEquals( array(), self::look( $css, $sel ), 'style none shows no border' );
		$css = $this->css(
			'scoped',
			array(
				'cardBorderWidth'       => self::box( '2px' ),
				'cardBorderColour'      => '#3a2418',
				'cardBorderColourHover' => '#112233',
			)
		);
		$this->assertMatchesRegularExpression( '/' . preg_quote( $sel, '/' ) . ':hover[^{]*\{[^}]*border-color:#112233/', $css );
	}

	/**
	 * The field border: width, style and corners paint on every control; the resting colour travels as --sgs-field-edge-colour
	 * (the focus ring and the error border still win); a Hover colour prints a hover rule.
	 */
	public function test_field(): void {
		$sel = '.x.wp-block-sgs-account .sgs-account__wc form input.input-text';
		$css = $this->css(
			'field',
			array(
				'fieldBorderWidth'  => self::box( '1px' ),
				'fieldBorderRadius' => array( 'desktop' => self::corner_box( '4px' ) ),
				'fieldBorderColour' => 'primary',
			)
		);
		$this->assertMatchesRegularExpression( '/' . preg_quote( self::ROOT, '/' ) . '\{--sgs-field-edge-colour:var\(--wp--preset--color--primary[^;}]*;\}/', $css );
		$this->assertStringContainsString( 'border-width:1px 1px 1px 1px', $css );
		$this->assertStringContainsString( 'border-style:solid', $css );
		$this->assertStringNotContainsString( 'border-color:', $css, 'the resting colour is the custom property, not border-color' );
		$this->assertEquals( 1, preg_match( '/border-radius:4px/', $css ) + preg_match( '/border-top-left-radius:4px/', $css ) );
		$css = $this->css( 'field', array( 'fieldBorderWidth' => self::box( '1px' ), 'fieldBorderColour' => '#3a2418', 'fieldBorderColourHover' => '#112233' ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( $sel, '/' ) . ':hover[^{]*\{[^}]*border-color:#112233/', $css );
	}

	/**
	 * Per-side and per-device values paint through the assembler: a bottom-only width on a card.
	 */
	public function test_per_side_and_device(): void {
		$sel = '.x.wp-block-sgs-account .sgs-account__card';
		$css = $this->css(
			'scoped',
			array(
				'cardBorderWidth'  => array( 'desktop' => array( 'bottom' => '3px' ), 'mobile' => array( 'bottom' => '1px' ) ),
				'cardBorderColour' => '#3a2418',
			)
		);
		$got = self::look( $css, $sel );
		$this->assertEquals( array( 'bottom' => '3px solid #3a2418' ), $got['desktop'] );
		$this->assertEquals( array( 'bottom' => '1px solid #3a2418' ), $got['mobile'] );
	}
}
