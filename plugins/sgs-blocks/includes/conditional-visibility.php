<?php
/**
 * Conditional visibility — server-side block suppression.
 *
 * Evaluates conditional visibility rules stored as block attributes and
 * returns an empty string when any condition fails, effectively hiding
 * the block from the front end without touching the DOM.
 *
 * Conditions are AND-logic: ALL active conditions must pass for the block
 * to render. A condition is "active" when it differs from its default value.
 *
 * Priority 9 — runs before device-visibility.php (priority 10) so that a
 * hidden block never reaches the class-injection filter.
 *
 * Supported conditions
 * --------------------
 * - sgsConditionLoggedIn   : 'none' | 'logged-in' | 'logged-out' | 'order-owner' (the signed-in viewer
 *   owns the order of the current order-confirmation page; hidden when no order is on the page) |
 *   'order-has-gift' | 'order-no-gift' (the order is, or is not, a gift with a note) | 'order-guest' (the order was
 *   placed without a customer account) | 'order-viewable' (the order on the page can be viewed by this visitor: the plain
 *   case, which hides a block while WooCommerce shows its confirm-your-email form instead of the order) |
 *   'order-not-viewable' (the inverse: an order is on the page but this visitor cannot view it, so a neutral message can
 *   stand in for "your order is in"; a page with no order at all hides it, like every other order rule) |
 *   'order-account-created' (the customer account was made with this order: Order_Account_Created marks it at checkout)
 *   | 'order-account-existing' (the order is on an account that already existed; a guest order is neither) |
 *   'order-collect' (a local pickup order) | 'order-delivery' (a shipped order; an order with no shipping line is
 *   neither, sgs_order_is_pickup()). The order rules read the order through
 *   Order_Binding::viewable_order(), the same permission check as the sgs/order binding, and hide the block when the
 *   order cannot be viewed. 'order-owner' is the inverse of 'order-guest' in practice: WooCommerce shows an account
 *   order only to its customer, so a viewer who owns the order is never looking at a guest order.
 *   The account rules read which signed-out view the account page is showing (sgs_account_current_view()):
 *   'account-sign-in' (the sign-in and create-account forms) | 'account-lost' (any lost-password screen) |
 *   'account-lost-request' (the form asking for the email) | 'account-lost-sent' (its confirmation) |
 *   'account-lost-reset' (the new-password form) |
 *   'account-password-saved' (just after a new password is saved). 'account-tab-sign-in' and 'account-tab-register' follow the account
 *   block's two form tabs: the visitor switches those in the browser, so the block renders with a class and the account
 *   block's stylesheet hides it while the other tab is open.
 * - sgsConditionUserRole   : string[] — restrict to specific WP roles
 * - sgsConditionDateStart  : YYYY-MM-DD — hide before this date
 * - sgsConditionDateEnd    : YYYY-MM-DD — hide after this date
 * - sgsConditionDays       : int[] (0=Sun … 6=Sat) — only show on these days
 * - sgsConditionUrlParam   : "key=value" — only show when GET param matches
 * - sgsConditionReferrer   : substring matched against HTTP_REFERER
 * - sgsConditionProductReviews : 'none' | 'has' | 'none-yet' — WooCommerce
 *   current-product review state (Spec-agnostic: ignored when WooCommerce is
 *   inactive or no product can be resolved for the current request).
 * - sgsConditionCollectionQueryId : int (0 = off) — hide this block when the
 *   `woocommerce/product-collection` block with this `queryId` rendered with
 *   no products. Reads the result recorded by
 *   includes/product-collection-empty-detection.php. Never hides on an
 *   unknown result (that collection has not run yet on this request).
 * - sgsConditionTermHasPosts : '' (off) | '<slug>' (a post category) |
 *   '<taxonomy>:<slug>' — show only while that term holds published content
 *   (its term count), e.g. a topic link that should vanish while its topic is
 *   empty. A term that does not exist hides the block too.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-order-pickup.php';

/** The order Show-to rules order_rule_passes() decides (every order rule but `order-owner`). */
const ORDER_RULES = array( 'order-has-gift', 'order-no-gift', 'order-guest', 'order-viewable', 'order-not-viewable', 'order-account-created', 'order-account-existing', 'order-collect', 'order-delivery' );

/** The account-page Show-to rules account_rule_passes() decides. */
const ACCOUNT_RULES = array( 'account-sign-in', 'account-tab-sign-in', 'account-tab-register', 'account-lost', 'account-lost-request', 'account-lost-sent', 'account-lost-reset', 'account-password-saved' );

add_filter( 'render_block', __NAMESPACE__ . '\\check_conditional_visibility', 9, 3 );
add_action( 'enqueue_block_editor_assets', __NAMESPACE__ . '\\enqueue_product_reviews_editor_flag' );

/**
 * Tell the editor whether WooCommerce is active, so the "Product reviews"
 * visibility control can hide itself on sites without WooCommerce.
 *
 * Attached to the always-present 'wp-blocks' handle (same pattern as
 * class-sgs-blocks.php's icon-asset flag) so it is available regardless of
 * bundle load order.
 */
function enqueue_product_reviews_editor_flag(): void {
	wp_add_inline_script(
		'wp-blocks',
		'window.sgsBlocksData = window.sgsBlocksData || {};' .
		'window.sgsBlocksData.wooCommerceActive = ' . ( class_exists( 'WooCommerce' ) ? 'true' : 'false' ) . ';',
		'before'
	);
}

/**
 * Whether the term a `sgsConditionTermHasPosts` value names holds published content.
 *
 * The value is a slug in the post category taxonomy, or `<taxonomy>:<slug>` for any other registered taxonomy.
 * WordPress keeps a term's `count` as its number of published objects, so a term with only drafts reads empty.
 *
 * @param string $rule The condition value.
 * @return bool True when the term exists and its count is above zero.
 */
function term_has_posts( string $rule ): bool {
	$taxonomy = 'category';
	$slug     = $rule;
	if ( false !== strpos( $rule, ':' ) ) {
		list( $taxonomy, $slug ) = explode( ':', $rule, 2 );
	}
	$taxonomy = sanitize_key( $taxonomy );
	$slug     = sanitize_title( $slug );
	if ( '' === $slug || ! taxonomy_exists( $taxonomy ) ) {
		return false;
	}
	$term = get_term_by( 'slug', $slug, $taxonomy );
	return $term instanceof \WP_Term && (int) $term->count > 0;
}

/**
 * Resolve the WooCommerce product being viewed for the current render.
 *
 * Resolution order: block context postId (product query-loop items) →
 * global $product (set by WooCommerce on singular product templates) →
 * the queried object (singular product page, fallback).
 *
 * @param \WP_Block|null $instance The block instance, when available (carries context).
 * @return \WC_Product|null Resolved product, or null when WooCommerce is
 *                           inactive or no product can be resolved.
 */
function resolve_current_product( $instance = null ) {
	if ( ! function_exists( 'wc_get_product' ) ) {
		return null;
	}

	if ( $instance instanceof \WP_Block && ! empty( $instance->context['postId'] ) ) {
		$from_context = wc_get_product( absint( $instance->context['postId'] ) );
		if ( $from_context instanceof \WC_Product ) {
			return $from_context;
		}
	}

	global $product;
	if ( $product instanceof \WC_Product ) {
		return $product;
	}

	$queried = get_queried_object();
	if ( $queried instanceof \WP_Post && 'product' === $queried->post_type ) {
		$from_queried = wc_get_product( $queried->ID );
		if ( $from_queried instanceof \WC_Product ) {
			return $from_queried;
		}
	}

	return null;
}

/**
 * Whether the signed-in viewer owns the order on the current order-confirmation page and may view it there. A guest
 * order (customer 0), another customer's order, an unknown order, a page with no order and an order the page's key
 * does not open (Order_Binding::viewable_order() null) all return false.
 *
 * @return bool
 */
function viewer_owns_current_order(): bool {
	if ( ! is_user_logged_in() || ! class_exists( __NAMESPACE__ . '\Order_Binding' ) ) {
		return false;
	}
	// The order only when this visitor may view it (the same check as the sgs/order binding and the order-viewable rule), so
	// the owner signed in with a wrong order key sees what any visitor with that key sees.
	$order = Order_Binding::viewable_order();
	if ( null === $order ) {
		return false;
	}
	$owner = (int) $order->get_customer_id();
	return $owner > 0 && get_current_user_id() === $owner;
}

/**
 * Whether the order-confirmation page names an order that exists, whoever may view it.
 *
 * @return bool
 */
function order_exists_on_page(): bool {
	if ( ! function_exists( 'wc_get_order' ) ) {
		return false;
	}
	$order_id = absint( get_query_var( 'order-received' ) );
	return $order_id > 0 && wc_get_order( $order_id ) instanceof \WC_Order;
}

/**
 * Whether an order Show-to rule (ORDER_RULES) passes for
 * the order on the current order-confirmation page. An order this visitor may not view, or a page with no order, fails every rule
 * except `order-not-viewable`, which passes for an order that exists but cannot be viewed (wrong or missing key, a guest who has
 * not confirmed the order's email, a signed-out visitor on a member's order) and still fails on a page with no order.
 *
 * @param string $rule The sgsConditionLoggedIn value.
 * @return bool
 */
function order_rule_passes( string $rule ): bool {
	$order = class_exists( __NAMESPACE__ . '\Order_Binding' ) ? Order_Binding::viewable_order() : null;
	if ( 'order-not-viewable' === $rule ) {
		return null === $order && order_exists_on_page();
	}
	if ( null === $order ) {
		return false;
	}
	if ( 'order-viewable' === $rule ) {
		return true;
	}
	if ( 'order-guest' === $rule ) {
		return 0 === (int) $order->get_customer_id();
	}
	if ( 'order-account-created' === $rule || 'order-account-existing' === $rule ) {
		if ( 0 === (int) $order->get_customer_id() ) {
			return false;
		}
		$created = class_exists( __NAMESPACE__ . '\Order_Account_Created' ) && Order_Account_Created::is_created( $order );
		return 'order-account-created' === $rule ? $created : ! $created;
	}
	if ( 'order-collect' === $rule ) {
		return \sgs_order_is_pickup( $order );
	}
	if ( 'order-delivery' === $rule ) {
		return array() !== $order->get_shipping_methods() && ! \sgs_order_is_pickup( $order );
	}
	$gift = class_exists( __NAMESPACE__ . '\Gift_Order\Gift_Order_Order' ) ? Gift_Order\Gift_Order_Order::for_order( $order ) : null;
	return 'order-has-gift' === $rule ? null !== $gift : null === $gift;
}

/**
 * Whether an account Show-to rule (ACCOUNT_RULES) passes for the view the account page is showing. Every rule fails for a
 * signed-in visitor on an account view; the lost-password rules follow the address, so they also pass there for a signed-in
 * visitor who opened a reset link.
 *
 * @param string $rule The sgsConditionLoggedIn value.
 * @return bool
 */
function account_rule_passes( string $rule ): bool {
	require_once __DIR__ . '/account/helpers-account-header.php';
	$view = \sgs_account_current_view();
	if ( 'account-lost' === $rule ) {
		return 0 === strpos( $view, 'lost' );
	}
	$views = array(
		'account-lost-request'   => 'lost',
		'account-lost-sent'      => 'lost-sent',
		'account-lost-reset'     => 'lost-reset',
		'account-password-saved' => 'password-saved',
	);
	return $view === ( $views[ $rule ] ?? 'signin' );
}

/**
 * Marks a block that follows the account block's form tabs with the class its stylesheet hides it by.
 *
 * @param string $html The rendered block HTML.
 * @param string $rule 'account-tab-sign-in' | 'account-tab-register'.
 * @return string
 */
function mark_account_tab_block( string $html, string $rule ): string {
	$tags = new \WP_HTML_Tag_Processor( $html );
	if ( ! $tags->next_tag() ) {
		return $html;
	}
	// A block's own scoped <style> can come first: the class belongs on its root element.
	while ( in_array( $tags->get_tag(), array( 'STYLE', 'SCRIPT', 'LINK' ), true ) ) {
		if ( ! $tags->next_tag() ) {
			return $html;
		}
	}
	$tags->add_class( 'account-tab-register' === $rule ? 'sgs-with-register-tab' : 'sgs-with-sign-in-tab' );
	return $tags->get_updated_html();
}

/**
 * Suppress block output when any conditional visibility rule fails.
 *
 * @param string         $block_content The rendered block HTML.
 * @param array          $block         Parsed block data including name and attrs.
 * @param \WP_Block|null $instance      The block instance (carries context), when available.
 * @return string Original HTML when all conditions pass; empty string otherwise.
 */
function check_conditional_visibility( string $block_content, array $block, $instance = null ): string {

	// Skip empty blocks (spacers, separators, comment-only blocks, etc.).
	if ( empty( $block_content ) || empty( $block['blockName'] ) ) {
		return $block_content;
	}

	// Never suppress blocks in the admin / editor context.
	// The JS extension renders a Notice and an opacity overlay instead.
	if ( is_admin() ) {
		return $block_content;
	}

	$attrs = $block['attrs'] ?? array();

	// ── Condition 1: Login status ────────────────────────────────────────────
	$login_rule = isset( $attrs['sgsConditionLoggedIn'] )
		? (string) $attrs['sgsConditionLoggedIn']
		: 'none';

	if ( 'logged-in' === $login_rule && ! is_user_logged_in() ) {
		return '';
	}

	if ( 'logged-out' === $login_rule && is_user_logged_in() ) {
		return '';
	}

	if ( 'order-owner' === $login_rule && ! viewer_owns_current_order() ) {
		return '';
	}

	if ( in_array( $login_rule, ORDER_RULES, true ) && ! order_rule_passes( $login_rule ) ) {
		return '';
	}

	if ( in_array( $login_rule, ACCOUNT_RULES, true ) ) {
		if ( ! account_rule_passes( $login_rule ) ) {
			return '';
		}
		if ( 0 === strpos( $login_rule, 'account-tab-' ) ) {
			$block_content = mark_account_tab_block( $block_content, $login_rule );
		}
	}

	// ── Condition 2: User role ───────────────────────────────────────────────
	// Only evaluated when the login rule is 'logged-in' AND a non-empty role
	// list is provided. An empty array means "all logged-in users" — no restriction.
	if ( 'logged-in' === $login_rule && ! empty( $attrs['sgsConditionUserRole'] ) ) {
		$required_roles = array_map( 'sanitize_key', (array) $attrs['sgsConditionUserRole'] );
		$current_user   = wp_get_current_user();

		if ( empty( array_intersect( $required_roles, (array) $current_user->roles ) ) ) {
			return '';
		}
	}

	// ── Condition 3: Date start ──────────────────────────────────────────────
	if ( ! empty( $attrs['sgsConditionDateStart'] ) ) {
		$start = sanitize_text_field( (string) $attrs['sgsConditionDateStart'] );

		if ( '' !== $start && wp_date( 'Y-m-d' ) < $start ) {
			return '';
		}
	}

	// ── Condition 4: Date end ────────────────────────────────────────────────
	if ( ! empty( $attrs['sgsConditionDateEnd'] ) ) {
		$end = sanitize_text_field( (string) $attrs['sgsConditionDateEnd'] );

		if ( '' !== $end && wp_date( 'Y-m-d' ) > $end ) {
			return '';
		}
	}

	// ── Condition 5: Days of week ────────────────────────────────────────────
	if ( ! empty( $attrs['sgsConditionDays'] ) ) {
		$allowed_days = array_map( 'intval', (array) $attrs['sgsConditionDays'] );
		$current_day  = (int) wp_date( 'w' ); // 0 (Sunday) through 6 (Saturday).

		if ( ! in_array( $current_day, $allowed_days, true ) ) {
			return '';
		}
	}

	// ── Condition 6: URL parameter ───────────────────────────────────────────
	if ( ! empty( $attrs['sgsConditionUrlParam'] ) ) {
		$param_string = sanitize_text_field( (string) $attrs['sgsConditionUrlParam'] );

		if ( '' !== $param_string ) {
			// Prevent LiteSpeed caching the wrong variant of this page.
			nocache_headers();
			LiteSpeed_Compat::mark_response_nocache( 'sgs condition: this block depends on the visitor' );

			$pair = array();
			parse_str( $param_string, $pair );

			if ( ! empty( $pair ) ) {
				$key   = (string) key( $pair );
				$value = (string) current( $pair );

				// URL parameter matching is read-only — nonce not applicable here.
				// phpcs:disable WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput
				$get_val = isset( $_GET[ $key ] )
					? sanitize_text_field( wp_unslash( $_GET[ $key ] ) )
					: null;
				// phpcs:enable WordPress.Security.NonceVerification.Recommended,WordPress.Security.ValidatedSanitizedInput
				$raw_get = $get_val;

				if ( null === $raw_get || $raw_get !== $value ) {
					return '';
				}
			}
		}
	}

	// ── Condition 7: Referrer ────────────────────────────────────────────────
	if ( ! empty( $attrs['sgsConditionReferrer'] ) ) {
		$needle = sanitize_text_field( (string) $attrs['sgsConditionReferrer'] );

		if ( '' !== $needle ) {
			// Prevent LiteSpeed caching the wrong variant of this page.
			nocache_headers();
			LiteSpeed_Compat::mark_response_nocache( 'sgs condition: this block depends on the visitor' );

			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotValidated
			$referrer = isset( $_SERVER['HTTP_REFERER'] )
				? sanitize_text_field( wp_unslash( $_SERVER['HTTP_REFERER'] ) )
				: '';

			if ( false === strpos( $referrer, $needle ) ) {
				return '';
			}
		}
	}

	// ── Condition 8: WooCommerce current-product reviews ────────────────────
	$reviews_rule = isset( $attrs['sgsConditionProductReviews'] )
		? (string) $attrs['sgsConditionProductReviews']
		: 'none';

	if ( 'none' !== $reviews_rule ) {
		$current_product = resolve_current_product( $instance );

		// WooCommerce inactive or no product resolved — ignore this
		// condition (the block shows), per the extension's design.
		if ( $current_product instanceof \WC_Product ) {
			$has_reviews = $current_product->get_review_count() > 0;

			if ( 'has' === $reviews_rule && ! $has_reviews ) {
				return '';
			}

			if ( 'none-yet' === $reviews_rule && $has_reviews ) {
				return '';
			}
		}
	}

	// ── Condition 9: Related product collection has products ────────────────
	$collection_query_id = isset( $attrs['sgsConditionCollectionQueryId'] )
		? absint( $attrs['sgsConditionCollectionQueryId'] )
		: 0;

	if ( $collection_query_id > 0 ) {
		$collection_has_results = sgs_collection_has_results( $collection_query_id );

		// false = that collection's query definitely ran with no products —
		// hide. null (has not run yet on this request) or true (has
		// products) both fall through and render normally.
		if ( false === $collection_has_results ) {
			return '';
		}
	}

	// ── Condition 11: a named term holds published content ──────────────────
	if ( ! empty( $attrs['sgsConditionTermHasPosts'] ) && ! term_has_posts( (string) $attrs['sgsConditionTermHasPosts'] ) ) {
		return '';
	}

	// Condition 10: a form answer decides in the visitor's browser (view.js), so the block renders with
	// data-conditional-* attributes and the form shows or hides it.
	if ( ! empty( $attrs['sgsConditionFormField'] ) ) {
		$block_content = inject_form_answer_condition( $block_content, $attrs );
	}

	// All conditions passed — render the block normally.
	return $block_content;
}
