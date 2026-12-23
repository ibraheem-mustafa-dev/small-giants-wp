<?php
/**
 * SGS Nav Bar Menu / Nav Drawer Menu — one decision per item state.
 *
 * A menu item has one box (`.{bem}__box`): the link itself, or, where an arrow
 * toggle sits beside the link, the wrapper around the two. The box owns the
 * padding, the fill, the border and the line; the words and the arrow sit in it
 * and take its colour. This file says when the item is in each state, once, and
 * every item setting prints on these selectors, so no part of an item can miss
 * a state another part has.
 *
 * States, in print order (a later state wins a tie):
 *   rest, current (the item's own page), parent (a page under it), hover, focus
 *   (keyboard), held / held_keys (pointer or keyboard in the item's dropdown:
 *   every part holds), mega_held / mega_held_keys (the same for a bar mega
 *   panel: the line and the fill hold, the words and the arrow keep their own
 *   hover), then open (the panel is open).
 *
 * The drawer menu's chevron is an accordion summary beside the link, not inside
 * it, so each state also names the chevron holder ('tail').
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-hover-state.php';

if ( ! function_exists( 'sgs_nav_item_states' ) ) {
	/**
	 * The states of this menu's items.
	 *
	 * @param string $uid_sel    This instance's CSS scope selector (`.{uid}`).
	 * @param string $bem_root   `sgs-nav-bar-menu` or `sgs-nav-drawer-menu`.
	 * @param array  $attributes Block attributes (`itemHoverScope` is read).
	 * @return array<string,array{guarded:bool,box:string[],tail:string[]}> State name => its box selectors and chevron-holder
	 *                                                                     selectors; `guarded` marks a pointer state.
	 */
	function sgs_nav_item_states( string $uid_sel, string $bem_root, array $attributes ): array {
		$b       = '.' . $bem_root . '__';
		$box     = $uid_sel . ' ' . $b . 'box';
		$drawer  = 'sgs-nav-drawer-menu' === $bem_root;
		$current = ':has(ul' . $b . 'submenu a[aria-current="page"]), [data-sgs-nav-has-current]';
		// `itemHoverScope` 'with-submenu': only an item that opens something takes the hover look.
		$scope = 'with-submenu' === (string) ( $attributes['itemHoverScope'] ?? 'all' )
			? ' :where(' . $b . 'item--has-submenu, ' . $b . 'item--mega)'
			: '';
		$rests = sgs_focus_rests_active();

		$state  = static fn( array $box_sels, array $tail = array(), bool $guarded = false ): array => array(
			'guarded' => $guarded,
			'box'     => $box_sels,
			'tail'    => $tail,
		);
		$states = array(
			'rest'    => $state( array( $box ) ),
			'current' => $state( array( $box . ':is([aria-current="page"], :has(> [aria-current="page"]))' ) ),
			'parent'  => $state( array() ),
			'hover'   => $state( array( $uid_sel . $scope . ' ' . $b . 'box:hover' ), array(), true ),
			'focus'   => $state( $rests ? array() : array( $uid_sel . $scope . ' ' . $b . 'box:is(:focus-visible, :has(:focus-visible))' ) ),
		);

		if ( $drawer ) {
			$summary = ' > ' . $b . 'accordion > ' . $b . 'accordion-summary:not(' . $b . 'accordion-summary--row)';
			// A row's box is its link, or the summary itself where the whole row toggles.
			$row   = static fn( string $cond ): array => array(
				$uid_sel . ' ' . $b . 'accordion-row' . $cond . ' > ' . $b . 'box',
				$uid_sel . ' ' . $b . 'accordion-row' . $cond . ' > ' . $b . 'accordion > ' . $b . 'box',
			);
			$tail  = static fn( string $cond ): array => array( $uid_sel . ' ' . $b . 'accordion-row' . $cond . $summary );
			// The arrow holds the row while keyboard focus is on it, unless focus rests (`sgsFocusRests`).
			$keys  = ':where(:has(ul' . $b . 'submenu :focus-visible)' . ( $rests ? '' : ', :has(' . $b . 'accordion-summary:focus-visible)' ) . ')';
			$on    = ':where(:has(> ' . $b . 'box:focus-visible))';
			$child = ':where(' . $current . ')';

			$states['rest']['tail']    = array( $uid_sel . ' ' . $b . 'accordion-summary:not(' . $b . 'accordion-summary--row)' );
			$states['current']['tail'] = $tail( ':where(:has(> [aria-current="page"]))' );
			$states['parent']          = $state( $row( $child ), $tail( $child ) );
			$states['focus']['tail']   = $rests ? array() : $tail( $on );
			$states['held']            = $state( $row( ':where(:hover)' ), $tail( ':where(:hover)' ), true );
			$states['held_keys']       = $state( $row( $keys ), $tail( $keys ) );
			$states['mega_held']       = $state( array(), array(), true );
			$states['mega_held_keys']  = $state( array() );
			// The drawer's open state is its accordion's `[open]` (includes/nav-drawer-menu-parity-css.php).
			$states['open'] = $state( array() );

			return $states;
		}

		$root = $uid_sel . ' ' . $b . 'submenu-root';
		$mega = $uid_sel . ' ' . $b . 'mega';

		$states['parent']         = $state( array( $box . ':where(:is(' . $b . 'submenu-root, ' . $b . 'mega):is(' . $current . ') > *)' ) );
		$states['held']           = $state( array( $uid_sel . ' :where(' . $b . 'submenu-root):hover > ' . $b . 'box' ), array(), true );
		$states['held_keys']      = $state( array( $root . ':where(:has(ul' . $b . 'submenu :focus-visible), [data-sgs-nav-has-focus]) > ' . $b . 'box' ) );
		$states['mega_held']      = $state( array( $uid_sel . ' :where(' . $b . 'mega):hover > ' . $b . 'box' ), array(), true );
		$states['mega_held_keys'] = $state( array( $mega . ':where(:has([data-sgs-mega-panel] :focus-visible), [data-sgs-nav-has-focus]) > ' . $b . 'box' ) );
		$states['open']           = $state( array( $box . ':is([data-sgs-mega-trigger][aria-expanded="true"], :has(> [data-sgs-mega-trigger][aria-expanded="true"]))' ) );

		return $states;
	}
}

if ( ! function_exists( 'sgs_nav_item_state_rule' ) ) {
	/**
	 * Print declarations on the named states, one rule per state, in the order named.
	 *
	 * @param array    $states The result of sgs_nav_item_states().
	 * @param string[] $names  State names.
	 * @param string   $decls  Declarations; '' prints nothing.
	 * @param array    $opts   'suffix' appended to every box selector (a pseudo-element); 'tail' also paints the drawer
	 *                         chevron holder; 'words' (the BEM root) paints the link inside the box, not the box, for a
	 *                         property the link sets itself and so cannot inherit.
	 * @return string CSS.
	 */
	function sgs_nav_item_state_rule( array $states, array $names, string $decls, array $opts = array() ): string {
		if ( '' === trim( $decls ) ) {
			return '';
		}
		$suffix = (string) ( $opts['suffix'] ?? '' );
		$words  = (string) ( $opts['words'] ?? '' );
		$css    = '';
		foreach ( $names as $name ) {
			$members = array();
			foreach ( $states[ $name ]['box'] ?? array() as $selector ) {
				if ( '' !== $words ) {
					// `:where()` adds no specificity: the words rank as the box would.
					$members[] = $selector . ':where(.' . $words . '__link)' . $suffix;
					$members[] = $selector . ' > :where(.' . $words . '__link)' . $suffix;
					continue;
				}
				$members[] = $selector . $suffix;
			}
			if ( ! empty( $opts['tail'] ) ) {
				$members = array_merge( $members, $states[ $name ]['tail'] ?? array() );
			}
			if ( ! $members ) {
				continue;
			}
			$css .= $states[ $name ]['guarded']
				? sgs_hover_guarded_rule( implode( ',', $members ), $decls )
				: implode( ',', $members ) . '{' . $decls . '}';
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_item_pointed_states' ) ) {
	/**
	 * The states in which the item as a whole is being pointed at or keyboard-focused: hover, focus and the dropdown holds.
	 *
	 * @return string[]
	 */
	function sgs_nav_item_pointed_states(): array {
		return array( 'hover', 'focus', 'held', 'held_keys' );
	}
}
