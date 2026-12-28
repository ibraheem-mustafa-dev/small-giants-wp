<?php
/**
 * Standalone test: the account order detail (progress, item rows, boxes, WhatsApp card, back link) and the orders list
 * summary column are each switched on by their own setting and off by default.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-account-order-detail-standalone.php [path to a plugin copy]
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable
$base = rtrim( $argv[1] ?? dirname( __DIR__, 2 ), '/\\' );
define( 'ABSPATH', $base . '/' );
define( 'SGS_BLOCKS_PATH', ABSPATH );

function is_user_logged_in() { return true; }
require $base . '/scripts/qa/lib/wp-stubs.php';
if ( ! function_exists( 'esc_url' ) ) { function esc_url( $u ) { return (string) $u; } }
if ( ! function_exists( 'esc_attr' ) ) { function esc_attr( $u ) { return htmlspecialchars( (string) $u, ENT_QUOTES ); } }
if ( ! function_exists( 'wp_strip_all_tags' ) ) { function wp_strip_all_tags( $t ) { return trim( strip_tags( (string) $t ) ); } }
if ( ! function_exists( 'get_option' ) ) { function get_option( $k, $d = false ) { return 'j F Y'; } }
if ( ! function_exists( 'wc_get_order_status_name' ) ) { function wc_get_order_status_name( $s ) { return ucfirst( $s ); } }
if ( ! function_exists( 'wc_get_endpoint_url' ) ) { function wc_get_endpoint_url( $e, $v = '', $p = '' ) { return $p . $e . '/'; } }
if ( ! function_exists( 'wc_get_page_permalink' ) ) { function wc_get_page_permalink( $p ) { return 'https://example.test/' . $p . '/'; } }
if ( ! function_exists( 'wp_get_attachment_image_url' ) ) { function wp_get_attachment_image_url( $id, $s = '' ) { return 'https://example.test/p' . $id . '.jpg'; } }
if ( ! function_exists( 'wp_get_post_terms' ) ) { function wp_get_post_terms( $id, $t, $a = array() ) { return array( 'Ray-Ban' ); } }
if ( ! function_exists( 'wc_display_item_meta' ) ) { function wc_display_item_meta( $item, $a = array() ) { return 'Tinted to match'; } }
if ( ! function_exists( 'add_filter' ) ) { function add_filter() {} }
if ( ! function_exists( 'add_action' ) ) { function add_action() {} }
if ( ! function_exists( 'remove_filter' ) ) { function remove_filter() {} }

// WooCommerce's order table (`woocommerce_order_details_table`): a marker table for the order it is given.
if ( ! function_exists( 'woocommerce_order_details_table' ) ) { function woocommerce_order_details_table( $id ) { echo '<table class="woocommerce-table woocommerce-table--order-details" data-order="' . (int) $id . '"></table>'; } }
if ( ! function_exists( 'wc_price' ) ) { function wc_price( $a, $args = array() ) { return '<span>£' . number_format( (float) $a, $args['decimals'] ?? 2 ) . '</span>'; } }
if ( ! function_exists( 'wc_get_product' ) ) { function wc_get_product( $id ) { return new Fake_Parent(); } }
class Fake_Parent { function get_image_id() { $GLOBALS['parent_photo_read'] = true; return 7; } }
class Fake_Product { function get_image_id() { return 0; } function get_id() { return 5; } }
class Fake_Item { function get_name() { return 'Original Wayfarer'; } function get_product() { return new Fake_Product(); } function get_product_id() { return 4; } function get_total() { return 248; } function get_total_tax() { return 0; } }
class Fake_Method { function __construct( private string $id ) {} function get_method_id() { return $this->id; } }
if ( ! defined( 'DAY_IN_SECONDS' ) ) { define( 'DAY_IN_SECONDS', 86400 ); }
class Fake_Completed { function __construct( private int $ts ) {} function getTimestamp() { return $this->ts; } }
class Fake_Date { function date_i18n( $f ) { $GLOBALS['date_formats'][] = $f; return '2 October 2026'; } }
class Fake_Order {
	function __construct( public string $status = 'processing', public string $method = 'flat_rate', public ?int $completed_ts = null ) {}
	function get_date_completed() { return null === $this->completed_ts ? null : new Fake_Completed( $this->completed_ts ); }
	function get_status() { return $this->status; }
	function get_order_number() { return 'EC-1700'; }
	function get_id() { return 1700; }
	function get_date_created() { return new Fake_Date(); }
	function get_shipping_method() { return array( 'pickup_location' => 'Local pickup', '' => '' )[ $this->method ] ?? 'Royal Mail'; }
	function get_shipping_methods() { return array( new Fake_Method( $this->method ) ); }
	function get_items() { return array( new Fake_Item() ); }
	function get_formatted_line_subtotal( $i ) { return '£248'; }
	function get_formatted_shipping_address( $e = '' ) { return 'Aisha Khan<br/>14 Larch Grove'; }
	function get_payment_method_title() { return 'Card'; }
	function get_subtotal_to_display() { return '£248'; }
	function get_shipping_to_display() { return 'Free'; }
	function get_formatted_order_total() { return '£248'; }
	function get_subtotal() { return 248; }
	function get_shipping_total() { return 0; }
	function get_shipping_tax() { return 0; }
	function get_total() { return 248; }
	function get_view_order_url() { return 'https://example.test/view-order/1700/'; }
}

require_once $base . '/includes/account/helpers-account-defaults.php';
require_once $base . '/includes/account/helpers-account-signed-out.php';
require_once $base . '/includes/account/class-account-strings.php';
require_once $base . '/includes/account/class-account-endpoints.php';
require_once $base . '/includes/account/class-account-extras.php';
if ( is_file( $base . '/includes/account/helpers-account-order-detail.php' ) ) {
	require_once $base . '/includes/account/helpers-account-order-detail.php';
}

$failures = 0;
function ok( bool $c, string $label ): void {
	global $failures;
	echo ( $c ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	if ( ! $c ) {
		++$failures;
	}
}

$all  = array(
	'orderDetailLook'           => true,
	'orderDetailBackLabel'      => 'All orders',
	'orderDetailPlacedText'     => 'Placed {date} · {method}',
	'orderDetailProgress'       => true,
	'orderStepPlaced'           => 'Order placed',
	'orderStepDispatched'       => 'Posted',
	'orderStepDelivered'        => 'Delivered',
	'orderStepReady'            => 'Ready to collect',
	'orderStepCollected'        => 'Collected',
	'orderDetailItems'          => true,
	'orderDetailBoxes'          => true,
	'orderDetailWhatsApp'       => true,
	'orderDetailWhatsAppNumber' => '+44 7960 597847',
	'orderDetailWhatsAppTitle'  => 'Questions about this order?',
	'orderDetailWhatsAppText'   => 'Message me with {order}.',
);
$has  = function_exists( 'sgs_account_order_detail_html' );
$html = $has ? sgs_account_order_detail_html( new Fake_Order(), $all ) : '';
ok( false !== strpos( $html, 'sgs-account__od-back' ) && false !== strpos( $html, '>All orders<' ), 'the back link prints with its label' );
ok( false !== strpos( $html, 'Placed 2 October 2026 · Royal Mail' ) && false !== strpos( $html, '#EC-1700' ), 'the heading and the placed line fill their tokens' );
ok( $has && false !== strpos( sgs_account_order_detail_html( new Fake_Order( 'processing', '' ), $all ), 'Placed 2 October 2026</p>' ), 'an order with no delivery method drops the divider before it' );
ok( 3 === preg_match_all( '/<li class="sgs-account__od-step/', $html ), 'a step with no label is left out (three steps from three labels)' );
ok( false !== strpos( $html, 'aria-current="step"' ), 'the current step is marked' );
ok( false !== strpos( $html, 'sgs-account__od-item-brand">Ray-Ban' ) && false !== strpos( $html, 'Tinted to match' ) && false !== strpos( $html, '£248' ), 'the item row carries brand, name, options and total' );
ok( 3 === substr_count( $html, 'sgs-account__od-box-title' ), 'three boxes: address, payment, total' );
ok( false !== strpos( $html, 'href="https://wa.me/447960597847"' ) && false !== strpos( $html, 'Message me with EC-1700.' ), 'the WhatsApp card links to the number and quotes the order' );
ok( 1 === preg_match( '#<span class="sgs-account__od-chat-icon" aria-hidden="true"><svg class="sgs-account__od-chat-glyph"[^>]*width="19" height="19"#', $html ), 'the WhatsApp card icon is the WhatsApp glyph from the brand registry at 19px, drawn in the markup' );
ok( 2 === substr_count( $html, 'class="sgs-account__od-box sgs-account__od-box--text"' ), 'the address and payment boxes are plain text boxes (block flow), the total box keeps its row layout' );
$pick = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'pickup_location' ), $all ) : array();
ok( array() !== $pick && 'Collected' === end( $pick )['label'], 'a pickup order uses the pickup labels for the last step' );
ok( $has && array() === sgs_account_order_steps( new Fake_Order( 'cancelled' ), $all ), 'a cancelled order has no track' );
$done = static function ( array $steps ): int {
	return count( array_filter( $steps, static fn( array $s ): bool => $s['done'] ) );
};
$four   = array( 'orderStepProcessing' => 'Preparing' ) + $all;
$full   = $has ? sgs_account_order_steps( new Fake_Order( 'completed' ), $four ) : array();
$posted = $has ? sgs_account_order_steps( new Fake_Order( 'completed' ), array( 'orderCompletedStep' => 'dispatched' ) + $four ) : array();
ok( 4 === count( $full ) && 4 === $done( $full ) && true === end( $full )['current'], 'a completed order stands on the last step by default' );
ok( 4 === count( $posted ) && 3 === $done( $posted ) && true === $posted[2]['current'] && false === $posted[3]['done'], 'with orderCompletedStep dispatched a completed order stops at the dispatched step' );
ok( 'processing' === sgs_account_order_step_for( 'processing', array( 'orderCompletedStep' => 'dispatched' ) ) && '' === sgs_account_order_step_for( 'cancelled', array( 'orderCompletedStep' => 'dispatched' ) ), 'the setting changes a completed order only' );
$ago     = static fn( int $days ): int => time() - $days * DAY_IN_SECONDS - 600;
$wait    = array( 'orderCompletedStep' => 'dispatched', 'orderDeliveredAfterDays' => 3 ) + $four;
$cur     = static function ( array $steps ): string {
	foreach ( $steps as $s ) { if ( $s['current'] ) { return $s['label']; } }
	return '';
};
$day1    = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'flat_rate', $ago( 1 ) ), $wait ) : array();
$day4    = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'flat_rate', $ago( 4 ) ), $wait ) : array();
$day3    = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'flat_rate', $ago( 3 ) ), $wait ) : array();
$nodate  = $has ? sgs_account_order_steps( new Fake_Order( 'completed' ), $wait ) : array();
$never   = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'flat_rate', $ago( 30 ) ), array( 'orderDeliveredAfterDays' => 0 ) + $wait ) : array();
$deliv   = $has ? sgs_account_order_steps( new Fake_Order( 'completed', 'flat_rate', $ago( 30 ) ), array( 'orderCompletedStep' => 'delivered', 'orderDeliveredAfterDays' => 3 ) + $four ) : array();
ok( 'Posted' === $cur( $day1 ) && 3 === $done( $day1 ), 'completed 1 day ago with 3 days set stands on the dispatched step' );
ok( 'Delivered' === $cur( $day4 ) && 4 === $done( $day4 ), 'completed 4 days ago stands on the delivered step with every step done' );
ok( 'Delivered' === $cur( $day3 ), 'exactly 3 whole days after completion the order moves on' );
ok( 'Posted' === $cur( $nodate ), 'an order with no completed date stays on the dispatched step' );
ok( 'Posted' === $cur( $never ), '0 days never moves the order' );
ok( 'Delivered' === $cur( $deliv ) && 4 === $done( $deliv ), 'orderCompletedStep delivered is unaffected by the wait' );
$pill    = array( 'orderStatusLabels' => array( 'completed' => 'Posted out', 'delivered' => 'Arrived' ) ) + $wait;
$pill_off = array( 'orderStatusLabels' => array( 'completed' => 'Posted out' ) ) + $wait;
ok( $has && 'Posted out' === sgs_account_order_pill_name( new Fake_Order( 'completed', 'flat_rate', $ago( 1 ) ), $pill ), 'the pill keeps the completed wording before the wait is over' );
ok( $has && 'Arrived' === sgs_account_order_pill_name( new Fake_Order( 'completed', 'flat_rate', $ago( 4 ) ), $pill ), 'the pill takes the delivered wording once the order has moved on' );
ok( $has && 'Posted out' === sgs_account_order_pill_name( new Fake_Order( 'completed', 'flat_rate', $ago( 4 ) ), $pill_off ), 'an empty delivered wording keeps the completed wording' );
ok( $has && 'Processing' === sgs_account_order_pill_name( new Fake_Order( 'processing', 'flat_rate', $ago( 4 ) ), $pill ), 'another status never takes the delivered wording' );
ok( $has && 'Posted out' === sgs_account_order_pill_name( new Fake_Order( 'completed', 'flat_rate', $ago( 30 ) ), array( 'orderCompletedStep' => 'delivered' ) + $pill ), 'with orderCompletedStep delivered the delivered wording is never used' );
ok( $has && false !== strpos( sgs_account_order_detail_html( new Fake_Order( 'completed', 'flat_rate', $ago( 4 ) ), $pill ), 'od-status--status-completed">Arrived<' ), 'the order page pill prints the delivered wording' );
ok( $has && false !== strpos( sgs_account_orders_list_html( array( new Fake_Order( 'completed', 'flat_rate', $ago( 4 ) ) ), $pill ), 'order-status">Arrived<' ), 'the orders list pill prints the delivered wording' );

// Two columns: what was bought and paid in one, what is about the order in the other; the same parts as the one column.
$help_on = array( 'orderDetailHelpLabel' => 'Message us', 'orderDetailHelpUrl' => 'https://example.test/contact/' );
$one     = $has ? sgs_account_order_detail_html( new Fake_Order(), $all + $help_on ) : '';
$two     = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailSplit' => true ) + $all + $help_on ) : '';
ok( false === strpos( $one, 'od-cols' ) && 1 === preg_match( '#<div class="sgs-account__od-cols"><div class="sgs-account__od-main">(.*)</div><div class="sgs-account__od-side">(.*)</div></div></div>$#s', $two, $col ), 'the two columns print only while the setting is on' );
ok( false !== strpos( $col[1], 'od-items' ) && 1 === substr_count( $col[1], 'od-box-title' ) && false !== strpos( $col[1], 'od-row--total' ), 'the items and the total in the main column' );
ok( 2 === substr_count( $col[2], 'od-box--text' ) && strpos( $col[2], 'od-box--text' ) < strpos( $col[2], 'od-help' ) && strpos( $col[2], 'od-help' ) < strpos( $col[2], 'od-chat' ), 'the address, the payment, the help link and the chat card beside them, in that order' );
ok( strpos( $two, 'od-steps' ) < strpos( $two, 'od-cols' ) && false === strpos( $two, 'od-boxes' ), 'the heading and the steps stay above both' );

$off = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailLook' => true ) ) : 'x od-steps';
ok( false === strpos( $off, 'od-steps' ) && false === strpos( $off, 'od-items' ) && false === strpos( $off, 'od-boxes' ) && false === strpos( $off, 'od-chat' ) && false === strpos( $off, 'od-back' ), 'each part is off until its own setting is on' );

// The look switch alone never hides the order: with neither item rows nor boxes on, WooCommerce's own table prints.
$lone = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailLook' => true ) ) : '';
ok( 1 === substr_count( $lone, 'woocommerce-table--order-details" data-order="1700"' ), 'with only orderDetailLook on, the WooCommerce order table for this order prints' );
ok( false !== strpos( $lone, '<div class="sgs-account__od-table"><table' ) && strpos( $lone, 'od-table' ) > strpos( $lone, 'od-head' ), 'the table sits in its own part after the heading' );
$items_only = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailLook' => true, 'orderDetailItems' => true ) ) : 'woocommerce-table';
$boxes_only = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailLook' => true, 'orderDetailBoxes' => true ) ) : 'woocommerce-table';
ok( false === strpos( $items_only, 'woocommerce-table' ) && false !== strpos( $items_only, 'od-items' ), 'item rows on: the block rows print and the WooCommerce table does not' );
ok( false === strpos( $boxes_only, 'woocommerce-table' ) && false !== strpos( $boxes_only, 'od-boxes' ), 'boxes on: the block boxes print and the WooCommerce table does not' );
ok( false === strpos( sgs_account_order_detail_html( new Fake_Order(), $all ), 'woocommerce-table' ), 'every part on: no WooCommerce table' );

$help      = array( 'orderDetailHelpLabel' => 'Message us', 'orderDetailHelpUrl' => 'https://example.test/contact/' );
$help_link = $has ? sgs_account_order_detail_html( new Fake_Order(), $help ) : '';
ok( false !== strpos( $help_link, '<p class="sgs-account__od-help"><a class="sgs-account__od-help-link" href="https://example.test/contact/">Message us</a></p>' ), 'the help link alone prints as before when no lead-in line is set' );
ok( false === strpos( $help_link, 'od-help-text' ) && false === strpos( $help_link, 'od-help--split' ), 'a link with no lead-in has neither the text span nor the modifier' );
$help_row = $has ? sgs_account_order_detail_html( new Fake_Order(), $help + array( 'orderDetailHelpText' => 'Something not <right>?' ) ) : '';
ok( false !== strpos( $help_row, '<p class="sgs-account__od-help sgs-account__od-help--split"><span class="sgs-account__od-help-text">Something not &lt;right&gt;?</span> <a class="sgs-account__od-help-link" href="https://example.test/contact/">Message us</a></p>' ), 'a lead-in line prints before the link in the same paragraph, escaped, with the modifier class' );
$help_none = $has ? sgs_account_order_detail_html( new Fake_Order(), array( 'orderDetailHelpText' => 'Something not right?', 'orderDetailHelpLabel' => 'Message us' ) ) : 'od-help';
ok( false === strpos( $help_none, 'od-help' ), 'a lead-in line with no link destination prints nothing' );
$help_blank = $has ? sgs_account_order_detail_html( new Fake_Order(), $help + array( 'orderDetailHelpText' => '   ' ) ) : '';
ok( false === strpos( $help_blank, 'od-help-text' ), 'a blank lead-in line prints no text span' );

SGS\Blocks\Account_Endpoints::$active = array();
$swap = method_exists( 'SGS\Blocks\Account_Extras', 'maybe_swap_view_order_template' );
ok( $swap && '/wc/view-order.php' === SGS\Blocks\Account_Extras::maybe_swap_view_order_template( '/wc/view-order.php', 'myaccount/view-order.php' ), 'with the master setting off WooCommerce keeps its order page' );
SGS\Blocks\Account_Endpoints::$active = array( 'orderDetailLook' => true );
ok( $swap && str_ends_with( (string) SGS\Blocks\Account_Extras::maybe_swap_view_order_template( '/wc/view-order.php', 'myaccount/view-order.php' ), 'templates/order-detail.php' ), 'with it on the block order detail replaces the page' );

$col = method_exists( 'SGS\Blocks\Account_Extras', 'add_summary_column' );
SGS\Blocks\Account_Endpoints::$active = array( 'ordersSummary' => true );
ok( $col && isset( SGS\Blocks\Account_Extras::add_summary_column( array( 'order-number' => 'Order', 'order-date' => 'Date' ) )['order-summary'] ), 'the summary column is added while ordersSummary is on' );
SGS\Blocks\Account_Endpoints::$active = array();
ok( $col && ! isset( SGS\Blocks\Account_Extras::add_summary_column( array( 'order-date' => 'Date' ) )['order-summary'] ), 'and left out while it is off' );
ob_start();
if ( method_exists( 'SGS\Blocks\Account_Extras', 'summary_cell' ) ) {
	SGS\Blocks\Account_Extras::summary_cell( new Fake_Order() );
}
ok( 'Original Wayfarer' === ob_get_clean(), 'the summary cell names the products' );

$all2 = $all + array( 'ordersTrimZeros' => true, 'orderDetailShippingLabel' => 'Delivery', 'orderDetailShippingFreeText' => 'Free' );
$h2   = sgs_account_order_detail_html( new Fake_Order(), $all2 );
ok( false !== strpos( $h2, '#EC-1700' ) && false === strpos( $h2, 'N-EC-1700' ), 'the heading prints WooCommerce\'s order number as it is (the site prefix is in that number), with no prefix of the block\'s own' );
ok( ! empty( $GLOBALS['parent_photo_read'] ), 'a variation with no photo reads the parent product photo' );
ok( false !== strpos( $h2, '<span>Delivery</span><span>Free</span>' ), 'the shipping row takes the block label and free text' );
ok( false !== strpos( $h2, '<span>£248</span>' ) && false === strpos( $h2, '£248.00' ), 'whole amounts print without pence when ordersTrimZeros is on' );
ok( false !== strpos( sgs_account_order_detail_html( new Fake_Order(), $all ), '£248.00' ), 'and keep two decimals when it is off' );
SGS\Blocks\Account_Endpoints::$active = array( 'ordersRowList' => true );
$args = array( 'has_orders' => true );
ok( str_ends_with( (string) SGS\Blocks\Account_Extras::maybe_swap_orders_template( '/wc/orders.php', 'myaccount/orders.php', $args ), 'templates/orders-list.php' ), 'with ordersRowList on and orders present the row list replaces the WooCommerce table' );
SGS\Blocks\Account_Endpoints::$active = array();
ok( '/wc/orders.php' === SGS\Blocks\Account_Extras::maybe_swap_orders_template( '/wc/orders.php', 'myaccount/orders.php', $args ), 'with it off WooCommerce keeps its table' );
$rows = sgs_account_orders_list_html( array( new Fake_Order() ), array( 'ordersDateFormat' => 'j F Y', 'ordersTrimZeros' => true ) );
ok( false !== strpos( $rows, '<a class="sgs-account__order sgs-account__order--status-processing" href="https://example.test/view-order/1700/">' ), 'each order is one link row to the order' );
ok( false !== strpos( $rows, 'sgs-account__order-number">EC-1700<' ) && false !== strpos( $rows, 'Ray-Ban Original Wayfarer' ) && false !== strpos( $rows, 'Processing' ) && false !== strpos( $rows, '<span>£248</span>' ) && false !== strpos( $rows, 'sgs-account__order-chevron' ), 'the row carries the prefixed id, brand and name, status pill, whole-pound total and chevron' );
$worded                  = array( 'ordersDateFormat' => '\P\l\a\c\e\d D j M', 'orderStepPlacedNote' => '{date}' ) + $all;
$GLOBALS['date_formats'] = array();
sgs_account_order_steps( new Fake_Order(), $worded );
ok( array( 'D j M' ) === $GLOBALS['date_formats'], 'a step dates the order without the words the list\'s date opens with: its own label says them' );
$GLOBALS['date_formats'] = array();
sgs_account_orders_list_html( array( new Fake_Order() ), $worded );
ok( array( '\P\l\a\c\e\d D j M' ) === $GLOBALS['date_formats'], 'the list keeps them' );
$GLOBALS['date_formats'] = array();
sgs_account_order_steps( new Fake_Order(), array( 'ordersDateFormat' => '\T\o\d\a\y' ) + $worded );
ok( array( '\T\o\d\a\y' ) === $GLOBALS['date_formats'], 'a format that is words alone is kept' );
ok( false !== strpos( sgs_account_order_detail_html( new Fake_Order( 'completed' ), $all ), 'sgs-account__od-status sgs-account__od-status--status-completed"' ), 'the order page badge carries its status, as the list row does' );
require_once $base . '/includes/account/helpers-account-look-css.php';
$sgs_pill_calls = implode( ',', array_keys( sgs_account_order_pill_settings() ) );
ok( 'pending,processing,on-hold,completed,cancelled,refunded,failed' === $sgs_pill_calls, 'one list of status colour settings serves the list and the badge' );
echo $failures ? "\n$failures FAILED\n" : "\nALL PASSED\n";
exit( $failures ? 1 : 0 );
