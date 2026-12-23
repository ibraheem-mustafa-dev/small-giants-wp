<?php
/**
 * Mini-cart panel markup helpers (FR-36-19).
 *
 * WHY THESE LIVE HERE AND NOT IN THE BLOCK DIRECTORY.
 * `--webpack-copy-php` only copies the PHP paths a block.json's `render`/
 * `variations` fields name, so a sibling PHP file inside `src/blocks/cart/`
 * would never reach `build/` and would fatal in production. `includes/` ships
 * as source and is already the home of every shared render helper, so the
 * panel builders belong here — the same reasoning that puts
 * `sgs_typography_css_rule()` in `helpers-typography.php`.
 *
 * Both functions are PURE string builders: they take resolved, already-decided
 * values and return escaped markup. No attribute resolution, no WooCommerce
 * calls, no output. That keeps the render-order decisions (effective mode,
 * WC availability, cache strategy) visible in `cart/render.php` where a reader
 * expects them.
 *
 * FR-36-10 contract: the flyout wrapper is a DISCLOSURE (a plain `<div hidden>`
 * toggled by a `<button aria-expanded>`, no focus trap, page stays usable);
 * the drawer wrapper is a DIALOG (a native `<dialog>` driven by the shared
 * `store('sgs/nav')`). The BODY is identical for both — only the wrapper
 * differs — which is what makes one attribute able to swap the ARIA pattern
 * without forking the markup.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-cart-panel-css.php';
require_once __DIR__ . '/helpers-cart-panel-extras.php';
require_once __DIR__ . '/drawer-early.php';

/**
 * Build the cart trigger for the given display mode.
 *
 * `link`   → an `<a href>`, so the cart is reachable with no JS at all.
 * `flyout` → a real `<button aria-expanded aria-controls>`. It must be a button,
 *            not a styled `<a>`: a click handler on an anchor races the anchor's
 *            own default navigation. This mirrors the `sgs/nav-bar-menu` burger.
 * `drawer` → the same button, wrapped in a `data-wp-interactive="sgs/nav"` element
 *            carrying the per-instance context, so the SHARED `store('sgs/nav')`
 *            drives it. No second open/close/focus utility exists (FP-9).
 *
 * @param string $mode           Effective display mode — link, flyout or drawer.
 * @param string $inner_html     Pre-built icon + badge markup.
 * @param array  $args {
 *     Resolved trigger values.
 *
 *     @type string $cart_url      Destination for link mode.
 *     @type string $trigger_label Accessible name (carries the live count).
 *     @type string $panel_id      Flyout panel id, for aria-controls.
 *     @type string $drawer_id     Dialog id, for aria-controls.
 * }
 * @return string Escaped trigger markup.
 */
function sgs_cart_trigger_html( string $mode, string $inner_html, array $args ): string {
	// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- $inner_html is built from esc_attr + trusted Lucide SVG by the caller; wp_interactivity_data_wp_context() self-escapes.
	if ( 'flyout' === $mode ) {
		return sprintf(
			'<button type="button" class="sgs-cart__trigger" aria-label="%1$s" aria-expanded="false" aria-controls="%2$s" data-sgs-cart-trigger data-sgs-cart-flyout-trigger>%3$s</button>',
			esc_attr( $args['trigger_label'] ),
			esc_attr( $args['panel_id'] ),
			$inner_html
		);
	}

	if ( 'drawer' === $mode ) {
		$context      = array(
			'isOpen'    => false,
			'drawerRef' => $args['drawer_id'],
		);
		$context_attr = wp_interactivity_data_wp_context( $context );
		// The controller that opens the drawer is printed inline, so this button works as soon as it is painted.
		sgs_drawer_early_arm();

		return sprintf(
			'<div class="sgs-cart__trigger-wrap" data-wp-interactive="sgs/nav" %1$s><button type="button" class="sgs-cart__trigger" data-sgs-drawer-toggle aria-expanded="false" data-wp-bind--aria-expanded="state.isOpen" aria-controls="%2$s" aria-label="%3$s" data-sgs-cart-trigger>%4$s</button></div>',
			$context_attr,
			esc_attr( $args['drawer_id'] ),
			esc_attr( $args['trigger_label'] ),
			$inner_html
		);
	}

	return sprintf(
		'<a href="%1$s" class="sgs-cart__trigger" aria-label="%2$s" data-sgs-cart-trigger>%3$s</a>',
		esc_url( $args['cart_url'] ),
		esc_attr( $args['trigger_label'] ),
		$inner_html
	);
	// phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped
}

/**
 * Build the shared mini-cart panel body.
 *
 * The item list, empty state and totals are populated client-side by
 * `panel-render.js` against the WooCommerce Store API — this SSR body is a
 * loading skeleton only. That is deliberate, not an omission: the item list is
 * exactly as cache-sensitive as the count badge, and a page cache would
 * otherwise serve one visitor's cart to every visitor.
 *
 * The status region here is a SEPARATE node from the badge's live region, so
 * mutation feedback ("Item removed") can never double-announce with the count
 * (FR-36-19's live-region coherence clause).
 *
 * @param array $args {
 *     Resolved, pre-decided values.
 *
 *     @type string $panel_id           Panel DOM id (also seeds the heading id).
 *     @type string $panel_heading      Operator-set panel heading text.
 *     @type string $empty_cart_message Operator-set empty-state message.
 *     @type string $empty_cart_cta     Operator-set empty-state CTA label.
 *     @type string $shop_url           Empty-state CTA destination.
 *     @type string $cart_url           "View cart" destination.
 *     @type string $checkout_url       "Checkout" destination.
 *     @type string $view_cart_label    Operator-set "View cart" label.
 *     @type string $checkout_label     Operator-set "Checkout" label.
 *     @type bool   $show_count         Show the live "(N)" after the heading.
 *     @type bool   $keep_pennies       Sums keep ".00" on a site that drops it from whole-pound prices.
 *     @type bool   $show_view_cart     Show the View cart button.
 *     @type string $view_style         View cart: outline (an outlined button) | text-link (underlined text).
 *     @type string $actions_layout     Footer actions: row (side by side) | stacked (Checkout, then View cart, full width).
 *     @type string $tax_note           Note under the subtotal; '' hides it.
 *     @type string $instalments_note   Note under checkout with a %s amount; '' hides it.
 *     @type int    $instalments_count  Instalment count used for that amount.
 *     @type string $close_html         Drawer close button markup (head row), or ''.
 *     @type string $remove_style       Item remove control: icon | text.
 *     @type string $remove_label       Text-style remove label.
 *     @type bool   $show_qty           Show each item's quantity input.
 *     @type string $qty_style          Quantity control: input (a number box) | stepper (minus, number, plus).
 *     @type string $remove_place       Text-style Remove: under (below the quantity) | inline-end (right of the quantity's line).
 *     @type bool   $show_save          Show each item's Save for later action.
 *     @type bool   $show_add_options   Show each item's "finish configuring this" link.
 *     @type string $add_options_label  That link's label; '' hides it.
 *     @type string $extras_html        The rendered inner blocks, or ''.
 *     @type string $extras_placement   Where they sit: after-items | above-totals | below-totals.
 * }
 * @return string Escaped panel-body markup.
 */
function sgs_cart_panel_body_html( array $args ): string {
	$count_html = ! empty( $args['show_count'] )
		? ' <span class="sgs-cart__panel-count" data-sgs-cart-panel-count>(0)</span>'
		: '';

	$note_html = '';
	if ( '' !== (string) ( $args['tax_note'] ?? '' ) ) {
		$note_html = '<p class="sgs-cart__panel-tax-note" data-sgs-cart-tax-note>' . sgs_rich_text_kses( $args['tax_note'] ) . '</p>';
	}

	$view_html = ! isset( $args['show_view_cart'] ) || ! empty( $args['show_view_cart'] )
		? sprintf(
			'<a class="sgs-cart__panel-view%1$s" href="%2$s">%3$s</a>',
			'text-link' === ( $args['view_style'] ?? 'outline' ) ? ' sgs-cart__panel-view--link' : '',
			esc_url( $args['cart_url'] ),
			sgs_rich_text_kses( $args['view_cart_label'], false )
		)
		: '';

	// Optional item-list switches the view script reads; each prints nothing at its default.
	$extra_data  = 'stepper' === ( $args['qty_style'] ?? 'input' ) ? ' data-qty-style="stepper"' : '';
	$extra_data .= 'inline-end' === ( $args['remove_place'] ?? 'under' ) ? ' data-remove-place="end"' : '';
	$extra_data .= ! empty( $args['keep_pennies'] ) ? ' data-keep-pennies="1"' : '';

	// Stacked: Checkout above View cart, full width, in that order in the markup too so the reading and tab order match the picture.
	$stacked          = 'stacked' === ( $args['actions_layout'] ?? 'row' );
	$view_before      = $stacked ? '' : $view_html;
	$view_after       = $stacked ? $view_html : '';
	$actions_modifier = $stacked ? ' sgs-cart__panel-actions--stacked' : '';

	// Optional drawer additions, each printed only when its setting built it: the gift box between the rows and the footer, and the
	// rich empty state as a template the view script copies in when the basket is empty.
	// The extras area (the block's inner blocks) is printed hidden and shown by the view script while the basket has an item.
	// It is outside the node the view script rewrites; under the lines it is moved into the list and never rebuilt.
	$extras_place = (string) ( $args['extras_placement'] ?? 'after-items' );
	$extras       = '' !== (string) ( $args['extras_html'] ?? '' )
		? sprintf(
			'<div class="sgs-cart__panel-extras sgs-cart__panel-extras--%1$s" data-sgs-cart-extras%2$s hidden>%3$s</div>',
			esc_attr( $extras_place ),
			'after-items' === $extras_place ? ' data-sgs-cart-after-rows' : '',
			$args['extras_html']
		)
		: '';
	$extras_at    = static function ( string $place ) use ( $extras, $extras_place ): string {
		return $place === $extras_place ? $extras : '';
	};
	$gift_html    = (string) ( $args['gift_html'] ?? '' ) . $extras_at( 'after-items' ) . (string) ( $args['upsell_html'] ?? '' ) . $extras_at( 'above-totals' );
	$empty_html = '' !== (string) ( $args['empty_state_html'] ?? '' )
		? '<template data-sgs-cart-empty-template>' . $args['empty_state_html'] . '</template>'
		: '';

	$instalments_html = '';
	if ( '' !== (string) ( $args['instalments_note'] ?? '' ) ) {
		$instalments_html = sprintf(
			'<p class="sgs-cart__panel-note" data-sgs-cart-note data-note-template="%1$s" data-note-count="%2$d" hidden></p>',
			esc_attr( sgs_rich_text_kses( $args['instalments_note'] ) ), // Markup the view script inserts as DOM nodes.
			max( 1, absint( $args['instalments_count'] ?? 3 ) )
		);
	}

	// The drawer's titles are plain elements that wear the theme's heading look; the rules are computed only on a request that renders a drawer.
	require_once __DIR__ . '/class-heading-look.php';
	\SGS\Blocks\Heading_Look::enqueue();

	return sprintf(
		'<div class="sgs-cart__panel-inner">' .
			'<div class="sgs-cart__panel-header"><p class="sgs-cart__panel-heading" id="%1$s-heading">%2$s%13$s</p>%14$s</div>' .
			'<div class="sgs-cart__panel-status" role="status" aria-live="polite" aria-atomic="true" data-sgs-cart-status></div>' .
			'<div class="sgs-cart__panel-items" data-sgs-cart-items aria-busy="true" data-empty-message="%3$s" data-empty-cta-label="%4$s" data-shop-url="%5$s" data-remove-style="%15$s" data-remove-label="%16$s" data-show-qty="%17$s" data-show-save="%18$s" data-show-add-options="%19$s" data-add-options-label="%20$s"%21$s><p class="sgs-cart__panel-loading">%6$s</p></div>' .
			'%24$s%25$s' .
			'<div class="sgs-cart__panel-footer" data-sgs-cart-footer hidden>' .
				'<div class="sgs-cart__panel-subtotal"><span class="sgs-cart__panel-subtotal-label">%7$s</span><span class="sgs-cart__panel-subtotal-value" data-sgs-cart-subtotal></span></div>' .
				'%8$s' .
				'<div class="sgs-cart__panel-actions%22$s">' .
					'%9$s' .
					'<a class="sgs-cart__panel-checkout" href="%11$s">%12$s</a>' .
					'%23$s' .
				'</div>' .
				'%10$s' .
				'%26$s' .
			'</div>' .
		'</div>',
		esc_attr( $args['panel_id'] ),
		sgs_rich_text_kses( $args['panel_heading'] ),
		esc_attr( sgs_rich_text_kses( $args['empty_cart_message'] ) ), // Markup the view script inserts as DOM nodes.
		esc_attr( sgs_rich_text_kses( $args['empty_cart_cta'], false ) ),
		esc_url( $args['shop_url'] ),
		esc_html__( 'Loading your cart…', 'sgs-blocks' ),
		esc_html__( 'Subtotal', 'sgs-blocks' ),
		$note_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_html above.
		$view_before, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_url/esc_html above.
		$instalments_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_attr above.
		esc_url( $args['checkout_url'] ),
		sgs_rich_text_kses( $args['checkout_label'], false ),
		$count_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static markup.
		(string) ( $args['close_html'] ?? '' ), // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built by sgs_cart_close_button_html().
		'text' === ( $args['remove_style'] ?? 'icon' ) ? 'text' : 'icon',
		esc_attr( sgs_rich_text_kses( (string) ( $args['remove_label'] ?? '' ), false ) ),
		! isset( $args['show_qty'] ) || ! empty( $args['show_qty'] ) ? '1' : '0',
		! isset( $args['show_save'] ) || ! empty( $args['show_save'] ) ? '1' : '0',
		! empty( $args['show_add_options'] ) ? '1' : '0',
		esc_attr( (string) ( $args['add_options_label'] ?? '' ) ),
		$extra_data, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- fixed strings built above.
		$actions_modifier, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- a fixed string.
		$view_after, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from esc_url/esc_html above.
		$empty_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by sgs_cart_empty_state_html().
		$gift_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by sgs_cart_gift_box_html(); extras are rendered blocks.
		$extras_at( 'below-totals' ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- rendered inner blocks.
	);
}

/**
 * The drawer's close button. It sits in the panel head row (built into
 * `sgs_cart_panel_body_html()` through `$args['close_html']`), so the head is
 * one flex row: heading on the left, close on the right.
 *
 * @return string Escaped button markup.
 */
function sgs_cart_close_button_html(): string {
	return sprintf(
		'<button type="button" class="sgs-cart__panel-close" data-sgs-nav-close aria-label="%1$s">%2$s</button>',
		esc_attr__( 'Close cart', 'sgs-blocks' ),
		sgs_get_lucide_icon( 'x' ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted Lucide SVG.
	);
}

/**
 * Wrap the panel body in the element the display mode's ARIA pattern requires.
 *
 * `flyout`  → DISCLOSURE: a `hidden` div the trigger toggles via
 *             `aria-expanded`/`aria-controls`. Tab is never trapped.
 * `drawer`  → DIALOG: a native `<dialog>` carrying `data-sgs-nav-drawer`, so
 *             the SHARED `store('sgs/nav')` opens it with the same
 *             `showModal()` / body-reparent / scroll-lock / focus-trap
 *             / ESC behaviour `sgs/nav-drawer` already proves. No second
 *             open/close utility exists (FP-9).
 * anything else (i.e. `link`) → no panel at all.
 *
 * @param string $mode      Effective display mode — link, flyout or drawer.
 * @param string $body_html Output of sgs_cart_panel_body_html().
 * @param array  $args {
 *     Resolved DOM ids.
 *
 *     @type string $panel_id  Panel DOM id (labels the heading in both modes).
 *     @type string $drawer_id Dialog DOM id — the drawer trigger's aria-controls.
 *     @type string $uid       Block instance's scoped-styling class, on the panel in
 *                             both modes (see the comment in the function body).
 * }
 * @return string Escaped wrapper markup, or '' when the mode has no panel.
 */
function sgs_cart_panel_wrapper_html( string $mode, string $body_html, array $args ): string {
	// The uid class scopes every per-instance panel rule to THIS panel
	// (`.{uid}.sgs-cart__panel`): the drawer controller re-parents the drawer
	// dialog to <body> on open, so a rule scoped to the block wrapper would stop
	// matching the moment the drawer opens. It also scopes the U-2 scrim's
	// `open` selector (`.{uid}.sgs-cart__panel--drawer[open]`).
	// `data-sgs-motion-state=""` makes the panel its own motion state host (Spec 38A FR-38A-51): its `open` entrances
	// wait for the panel to open, whatever holds the cart.
	$uid_class = isset( $args['uid'] ) ? sanitize_html_class( (string) $args['uid'] ) : '';
	$uid_attr  = '' !== $uid_class ? ' ' . esc_attr( $uid_class ) : '';

	if ( 'flyout' === $mode ) {
		return sprintf(
			'<div id="%1$s" class="sgs-cart__panel sgs-cart__panel--flyout%3$s" hidden data-sgs-cart-panel data-sgs-cart-mode="flyout" data-sgs-motion-state="" aria-labelledby="%1$s-heading">%2$s</div>',
			esc_attr( $args['panel_id'] ),
			$body_html, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built entirely from esc_* calls in sgs_cart_panel_body_html().
			$uid_attr // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- esc_attr above.
		);
	}

	if ( 'drawer' === $mode ) {
		return sprintf(
			'<dialog id="%1$s" class="sgs-cart__panel sgs-cart__panel--drawer%2$s" data-sgs-nav-drawer data-sgs-cart-panel data-sgs-cart-mode="drawer" data-sgs-motion-state="" aria-labelledby="%3$s-heading">%4$s</dialog>',
			esc_attr( $args['drawer_id'] ),
			$uid_attr, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- esc_attr above.
			esc_attr( $args['panel_id'] ),
			$body_html // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built entirely from esc_* calls in sgs_cart_panel_body_html().
		);
	}

	return '';
}

/**
 * One instalment of a total: the total in minor units divided by the count, rounded to the nearest minor unit
 * (£139 over 3 is 4633). The JS twin is src/shared/instalments.js::instalmentMinor, used by the drawer's note
 * (src/blocks/cart/panel-extras.js) and the buy box's (src/blocks/product-card/view.js).
 *
 * @param int $total_minor Total in minor units.
 * @param int $count       Number of instalments; below 1 counts as 1.
 * @return int One instalment in minor units.
 */
function sgs_instalment_minor( int $total_minor, int $count ): int {
	return (int) round( $total_minor / max( 1, $count ) );
}

/**
 * A typed instalments note with its amount in place, for a note the server prints whole (the buy box's): the note
 * through sgs_rich_text_kses(), its first %s replaced by the amount markup, or the amount added after a space when
 * the note has no %s. The drawer's view script fills its note the same way (src/shared/instalments.js::noteWithAmount).
 *
 * @param string $note        The typed note, rich text.
 * @param string $amount_html The amount's markup, already escaped.
 * @return string Safe HTML.
 */
function sgs_instalments_note_fill( string $note, string $amount_html ): string {
	$safe = sgs_rich_text_kses( $note );
	$at   = strpos( $safe, '%s' );
	return false === $at ? $safe . ' ' . $amount_html : substr_replace( $safe, $amount_html, $at, 2 );
}
