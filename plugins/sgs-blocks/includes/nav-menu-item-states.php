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
 * States: rest; hover, focus (keyboard), held / held_keys (pointer or keyboard
 * in the item's dropdown: every part holds), mega_held / mega_held_keys (the
 * same for a bar mega panel: the line and the fill hold, the words and the
 * arrow keep their own hover); open (the panel is open); current (the item's
 * own page) and parent (a page under it).
 *
 * Every state's selectors rank equally, so the printed order alone decides:
 * sgs_nav_item_state_group() prints one property's states as rest, the pointed
 * states, open, then current and parent LAST. What the current page sets holds
 * under hover, focus and open; what it leaves unset still changes with them.
 *
 * The drawer menu's chevron is an accordion summary beside the link, not inside
 * it, so each state also names the chevron holder ('tail').
 *
 * An item changes state at one speed: sgs_nav_item_speed_css() puts it on every
 * layer the item paints. A rule that gives a layer a `transition` of its own
 * prints it through sgs_nav_item_transition_list(), which keeps the two together.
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
			$summary = ' > :where(' . $b . 'accordion) > ' . $b . 'accordion-summary:where(:not(' . $b . 'accordion-summary--row))';
			// A row's box is its link, or the summary itself where the whole row toggles.
			$row   = static fn( string $cond ): array => array(
				$uid_sel . ' ' . $b . 'accordion-row' . $cond . ' > ' . $b . 'box',
				$uid_sel . ' ' . $b . 'accordion-row' . $cond . ' > :where(' . $b . 'accordion) > ' . $b . 'box',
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
			$is_open                   = ':where(:has(> ' . $b . 'accordion[open]))';
			$states['open']            = $state( $row( $is_open ), $tail( $is_open ) );

			return $states;
		}

		$root = $uid_sel . ' ' . $b . 'submenu-root';
		$mega = $uid_sel . ' ' . $b . 'mega';

		$states['parent']         = $state( array( $uid_sel . ' :is(' . $b . 'submenu-root, ' . $b . 'mega):where(' . $current . ') > ' . $b . 'box' ) );
		$states['held']           = $state( array( $uid_sel . ' :where(' . $b . 'submenu-root):hover > ' . $b . 'box' ), array(), true );
		$states['held_keys']      = $state( array( $root . ':where(:has(ul' . $b . 'submenu :focus-visible), [data-sgs-nav-has-focus]) > ' . $b . 'box' ) );
		$states['mega_held']      = $state( array( $uid_sel . ' :where(' . $b . 'mega):hover > ' . $b . 'box' ), array(), true );
		$states['mega_held_keys'] = $state( array( $mega . ':where(:has([data-sgs-mega-panel] :focus-visible), [data-sgs-nav-has-focus]) > ' . $b . 'box' ) );
		$states['open']           = $state( array( $box . ':is([data-sgs-mega-trigger]:where([aria-expanded="true"]), :has(> [data-sgs-mega-trigger]:where([aria-expanded="true"])))' ) );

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

if ( ! function_exists( 'sgs_nav_item_state_group' ) ) {
	/**
	 * Print one property's declarations for every state that has them, in the one order that decides the item's look:
	 * rest, the pointed states, open, then current and parent. Callers name what each state sets, never when it prints.
	 *
	 * @param array $states The result of sgs_nav_item_states(); array() when every part is a raw CSS string.
	 * @param array $parts  Keys 'rest', 'pointed', 'open', 'current' (which covers parent), each a list in print order.
	 *                      A part is a finished CSS string, or array( declarations, opts ) with the opts of
	 *                      sgs_nav_item_state_rule(), plus 'mega' => true to hold the look under a bar mega panel.
	 * @return string CSS.
	 */
	function sgs_nav_item_state_group( array $states, array $parts ): string {
		$ranks = array(
			'rest'    => array( 'rest' ),
			'pointed' => sgs_nav_item_pointed_states(),
			'open'    => array( 'open' ),
			'current' => array( 'current', 'parent' ),
		);
		$css   = '';
		foreach ( $ranks as $rank => $names ) {
			foreach ( $parts[ $rank ] ?? array() as $part ) {
				if ( is_string( $part ) ) {
					$css .= $part;
					continue;
				}
				$opts  = $part[1] ?? array();
				$named = empty( $opts['mega'] ) ? $names : array_merge( $names, array( 'mega_held', 'mega_held_keys' ) );
				$css  .= sgs_nav_item_state_rule( $states, $named, $part[0], $opts );
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_nav_item_transition_list' ) ) {
	/**
	 * The `transition` value of a layer of a menu item or submenu row: each property a state changes, at the item's one
	 * speed (`--sgs-nav-item-motion`, published from `itemMotionDuration`, else the site's fast fade).
	 *
	 * A layer that takes its colour from the item's box (a link inside the box, the bar's arrow) passes `$inherits`: it moves with the box
	 * and has no colour entry. With one, Chromium restarts the fade on each frame of the box's and a link trails far behind.
	 *
	 * @param string[] $own      Entries the layer times itself, each starting with its property; one replaces the item's
	 *                           entry for the same property.
	 * @param bool     $inherits True when the layer's colour comes from the box.
	 * @return string The list, without `transition:`.
	 */
	function sgs_nav_item_transition_list( array $own = array(), bool $inherits = false ): string {
		$speed = 'var(--sgs-nav-item-motion, var(--wp--custom--transition--fast, 150ms ease))';
		$held  = array_map( static fn( string $entry ): string => (string) strtok( $entry, ' ' ), $own );
		foreach ( array( 'color', 'background-color', 'border-color', 'text-decoration-color', 'border-radius', 'opacity' ) as $property ) {
			if ( ! in_array( $property, $held, true ) && ! ( $inherits && 'color' === $property ) ) {
				$own[] = $property . ' ' . $speed;
			}
		}
		return implode( ',', $own );
	}
}

if ( ! function_exists( 'sgs_nav_item_speed_css' ) ) {
	/**
	 * The item's speed on every layer it paints: the box, its fill and line, the words, the arrow and the submenu rows.
	 *
	 * The selectors weigh one class, so a layer's own `transition` rule (a sweep, the arrow's turn or circle, a hover
	 * movement) replaces this one.
	 *
	 * @param string $uid_sel  This instance's CSS scope selector (`.{uid}`).
	 * @param string $bem_root `sgs-nav-bar-menu` or `sgs-nav-drawer-menu`.
	 * @return string CSS.
	 */
	function sgs_nav_item_speed_css( string $uid_sel, string $bem_root ): string {
		$b      = ':where(' . $uid_sel . ') .' . $bem_root . '__';
		$drawer = 'sgs-nav-drawer-menu' === $bem_root;
		$layers = array( 'box', 'box::before', 'box::after', 'link', 'sublink' );
		if ( $drawer ) {
			array_push( $layers, 'accordion-summary', 'sublink-marker' );
		}
		$plain = implode( ',', array_map( static fn( string $layer ): string => $b . $layer, $layers ) );
		$caret = $b . 'caret';
		// The drawer's arrow also turns as its row opens (style.css), on the drawer's own item-effect pair.
		$turn = $drawer ? array( 'transform var(--sgs-ndm-motion, 200ms ease)' ) : array();
		// The bar's arrow items put the link inside the box. Every drawer link is its own box.
		$words = $drawer ? '' : $b . 'link:where(:not(.' . $bem_root . '__box))';
		return $plain . '{transition:' . sgs_nav_item_transition_list() . ';}'
			. ( '' !== $words ? $words . '{transition:' . sgs_nav_item_transition_list( array(), true ) . ';}' : '' )
			// The bar's arrow has no colour setting: it always takes the box's. The drawer's can hold its own (`caretColour`).
			. $caret . '{transition:' . sgs_nav_item_transition_list( $turn, ! $drawer ) . ';}'
			. '@media (prefers-reduced-motion: reduce){' . $plain . ( '' !== $words ? ',' . $words : '' ) . ',' . $caret . '{transition:none;}}';
	}
}
