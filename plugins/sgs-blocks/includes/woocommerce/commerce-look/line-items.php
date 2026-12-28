<?php
/**
 * Cart and Checkout look: the line items (header row, thumbnail size, cell padding, space above a summary line's text, quantity stepper, spacing between cards).
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';
require_once __DIR__ . '/cards.php';

/**
 * The line-item rules for one block.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no line-item setting is set.
 */
function sgs_commerce_look_line_items_css( array $attrs, string $block, string $root ): string {
	$css = '';

	// Hide the header row (cart only: the checkout summary has none).
	$header = sgs_commerce_look_selector( 'item_header', $block, $root );
	if ( '' !== $header && true === ( $attrs['sgsItemHideHeader'] ?? false ) ) {
		$css .= $header . '{display:none;}';
	}

	// Hide the unit price under the product name (the line total stays in its own column).
	$unit = sgs_commerce_look_selector( 'item_unit_price', $block, $root );
	if ( '' !== $unit && true === ( $attrs['sgsItemHideUnitPrice'] ?? false ) ) {
		$css .= $unit . '{display:none;}';
	}

	// The count badge on the order picture is clipped away rather than removed: a screen reader still reads the quantity.
	$badge = sgs_commerce_look_selector( 'item_quantity_badge', $block, $root );
	if ( '' !== $badge && true === ( $attrs['sgsItemHideQuantityBadge'] ?? false ) ) {
		$css .= $badge . '{clip-path:inset(50%);}';
	}

	// Thumbnail size: the picture, and on the checkout the 48px box WooCommerce draws it in (a flex item that shrinks
	// and caps the picture, so the box takes the same width and stops shrinking). A plain length (the shape saved before
	// the setting became per-device) prints one rule for the picture; a per-device object prints a rule per device.
	$img   = sgs_commerce_look_selector( 'item_image_img', $block, $root );
	$box   = sgs_commerce_look_selector( 'item_thumb_box', $block, $root );
	$thumb = $attrs['sgsItemThumbSize'] ?? null;
	if ( '' !== $img && is_string( $thumb ) ) {
		$size = sgs_css_single_length_value( $thumb );
		if ( '' !== $size ) {
			$css .= $img . '{width:' . $size . ';max-width:100%;height:auto;}';
			$css .= '' === $box ? '' : $box . '{width:' . $size . ';flex-shrink:0;}';
		}
	} elseif ( '' !== $img && ! empty( $thumb ) ) {
		$width = array( array( 'value' => $thumb, 'css' => 'width', 'unit_default' => 'px' ) );
		$css  .= sgs_emit_responsive_css( $img, $width ) . $img . '{max-width:100%;height:auto;}';
		if ( '' !== $box ) {
			$css .= sgs_emit_responsive_css( $box, $width ) . $box . '{flex-shrink:0;}';
		}
	}

	// Padding of the row's cells per device: WooCommerce's table cells carry their own vertical padding, which sets
	// the row's height.
	$cell = sgs_commerce_look_selector( 'item_cell', $block, $root );
	if ( '' !== $cell ) {
		$css .= sgs_emit_responsive_css( $cell, array( array( 'value' => $attrs['sgsItemCellPadding'] ?? null, 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
	}

	// Space above the text and price columns of a checkout summary line (WooCommerce pads both 4px).
	$text = sgs_commerce_look_selector( 'item_text', $block, $root );
	if ( '' !== $text ) {
		$css .= sgs_emit_responsive_css( $text, array( array( 'value' => $attrs['sgsItemTextTop'] ?? null, 'css' => 'padding-top', 'unit_default' => 'px' ) ) );
	}

	// Gap between the brand, name and variant lines of a checkout summary line (WooCommerce stacks them 4px apart).
	$description = sgs_commerce_look_selector( 'item_description', $block, $root );
	if ( '' !== $description ) {
		$css .= sgs_emit_responsive_css( $description, array( array( 'value' => $attrs['sgsItemTextGap'] ?? null, 'css' => 'gap', 'unit_default' => 'px' ) ) );
		// WooCommerce grows the name into the room a taller picture leaves, which would add to the gap set between the lines.
		$name = sgs_commerce_look_selector( 'summary_item_name', $block, $root );
		$css .= empty( $attrs['sgsItemTextGap'] ) || '' === $name ? '' : $name . '{flex-grow:0;}';
	}

	// Quantity stepper: width, and clipping its buttons to the corners (the corners print with the card's border, cards.php,
	// with its fill and edge).
	$stepper = sgs_commerce_look_selector( 'item_stepper', $block, $root );
	if ( '' !== $stepper && ! in_array( $attrs['sgsItemStepperRadius'] ?? '', array( '', array(), null ), true ) ) {
		$css .= $stepper . '{overflow:hidden;}';
	}
	if ( '' !== $stepper ) {
		$css .= sgs_emit_responsive_css( $stepper, array( array( 'value' => $attrs['sgsItemStepperWidth'] ?? null, 'css' => 'width', 'unit_default' => 'px' ) ) );
	}

	// WooCommerce holds the quantity field at a 40px minimum, which would floor a narrower width set for it
	// (`sgsItemQtyInputWidth`, printed with the table settings).
	$qty = sgs_commerce_look_selector( 'item_qty_input', $block, $root );
	if ( '' !== $qty && sgs_commerce_look_has_any( $attrs, array( 'sgsItemQtyInputWidth' ) ) ) {
		$css .= $qty . '{min-width:0;}';
	}

	// The theme holds the stepper and its buttons at a 44px tap size, which would floor a smaller size set for them: a set size
	// is the size drawn (Spec 32, a draft's control size overrules the 44px target).
	foreach ( array(
		'item_qty_button' => array( 'sgsItemQtyButtonWidth' => 'min-width', 'sgsItemQtyButtonHeight' => 'min-height' ),
		'item_stepper'    => array( 'sgsItemStepperWidth' => 'min-width', 'sgsItemStepperHeight' => 'min-height' ),
	) as $row_id => $floors ) {
		$part = sgs_commerce_look_selector( $row_id, $block, $root );
		foreach ( $floors as $size => $floor ) {
			$css .= '' !== $part && sgs_commerce_look_has_any( $attrs, array( $size ) ) ? $part . '{' . $floor . ':0;}' : '';
		}
	}

	// The Remove link shows a word in place of WooCommerce's bin icon (cart only: the checkout summary has no link). The link
	// keeps its aria-label, which is its name for assistive technology; the word is painted text. WooCommerce sizes the link to
	// its 24px icon, so the word takes a box of its own size.
	$remove = sgs_commerce_look_selector( 'item_remove', $block, $root );
	$word   = sgs_commerce_look_css_string( (string) ( $attrs['sgsItemRemoveWord'] ?? '' ) );
	if ( '' !== $remove && '' !== $word ) {
		$css .= $remove . '{width:auto;height:auto;}' . $remove . ' svg{display:none;}' . $remove . '::after{content:' . $word . ';}';
	}

	// WooCommerce's 1px rules above the picture, name and total cells of each line item, and the one under the Cart's table
	// (its rule carries two classes, so the scope class leads twice).
	if ( '' !== $cell && true === ( $attrs['sgsItemHideSeparators'] ?? false ) ) {
		$css .= $cell . '{border-top-width:0;}';
		$list = sgs_commerce_look_selector( 'item_list', $block, $root );
		$css .= '' === $list ? '' : $root . $list . '{border-bottom-width:0;}';
	}

	// Space between line-item cards: under every row but the last, so what follows the list keeps its own space.
	$row = sgs_commerce_look_selector( 'item', $block, $root, ':not(:last-child)' );
	$gap = sgs_css_single_length_value( (string) ( $attrs['sgsItemGap'] ?? '' ) );
	if ( '' !== $row && '' !== $gap ) {
		$css .= $row . '{margin-block-end:' . $gap . ';}';
	}

	$css .= sgs_commerce_look_login_prefix_css( $attrs, $block, $root );
	$css .= sgs_commerce_look_bar_words_css( $attrs, $block, $root );
	$css .= sgs_commerce_look_email_placeholder_css( $attrs, $block, $root );

	return $css . sgs_commerce_look_item_card_layout_css( $attrs, $block, $root );
}

/**
 * A line item drawn as a card needs its cells laid out in a grid: a table row cannot carry a radius, a shadow or a
 * gap. WooCommerce already lays the row out as a grid on narrow cart blocks; this gives the wide cart the same
 * shape (picture, product, total) when any card setting is set. Nothing prints without one.
 *
 * On a narrow block WooCommerce's grid is `80px 132px`: the product cell spans into an implicit auto column and the
 * line total takes a second implicit column after it, so a long product name widens the spanned column and pushes
 * the total past the card's edge once the card's padding and border narrow the row. The narrow rule keeps the
 * placement and sizes the tracks instead: the picture column (WooCommerce's 80px, or `auto` when a thumbnail size is
 * set, so it follows the picture), the product text `minmax(0,1fr)`, an empty track the product spans into, and the
 * total `auto`, so the text column gives way and the total keeps its own width.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_item_card_layout_css( array $attrs, string $block, string $root ): string {
	if ( 'cart' !== $block || ! sgs_commerce_look_has_any( $attrs, array( 'sgsItemBackground', 'sgsItemBorder', 'sgsItemShadow', 'sgsItemPadding', 'sgsItemGap' ) ) ) {
		return '';
	}
	$wide = sgs_commerce_look_selector( 'item_wide', $block, $root );
	if ( '' === $wide ) {
		return '';
	}
	$cols   = 'auto minmax(0,1fr) auto';
	// A table drawn as cards keeps the browser's 2px between its cells, which insets every card; WooCommerce clears it on wide layouts only.
	$list   = sgs_commerce_look_selector( 'item_list', $block, $root );
	$css    = '' === $list ? '' : $list . '{border-spacing:0;}';
	$css   .= $wide . '{display:grid;grid-template-columns:' . $cols . ';align-items:center;column-gap:16px;}';
	$narrow = sgs_commerce_look_selector( 'item_narrow', $block, $root );
	if ( '' !== $narrow ) {
		$picture = empty( $attrs['sgsItemThumbSize'] ) ? '80px' : 'auto';
		$css    .= $narrow . '{grid-template-columns:' . $picture . ' minmax(0,1fr) 0 auto;}';
	}
	return $css;
}

/**
 * The text before the Checkout's Log in link (`sgsCheckoutStrings.loginPrefix`, a span the checkout script adds beside
 * the link). WooCommerce floats the link to the right of the Contact heading; the span floats right too, so it sits
 * directly to the link's left on the same line. A long text wraps inside 70% of the row instead of overflowing; the
 * usual short phrase fits on one line at 375px. WooCommerce pulls the link up with
 * a -24px top margin (to sit beside the heading); the span takes the same margin so both land on one row. The link's own margin box ends above its top
 * edge, so its bottom margin (25px less its line) leaves that box 1px tall: an obstacle the span floats beside rather than under,
 * which adds no visible space under the heading.
 *
 * `sgsLoginPromptPlacement` 'below' replaces all of that with a line of its own at the end of the Contact step (the script
 * draws it): the line's look, and the heading's link hidden only while the line is drawn.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' without either setting or on the cart.
 */
function sgs_commerce_look_login_prefix_css( array $attrs, string $block, string $root ): string {
	if ( 'checkout' !== $block ) {
		return '';
	}
	if ( 'below' === ( $attrs['sgsLoginPromptPlacement'] ?? '' ) ) {
		return $root . ':has(.sgs-checkout-login-line) .wc-block-checkout__login-prompt{display:none;}'
			. $root . ' .sgs-checkout-login-line{margin:12px 0 0;overflow-wrap:anywhere;color:var(--wp--preset--color--text-muted,currentColor);}'
			. $root . ' .sgs-checkout-login-link{color:var(--wp--preset--color--text,currentColor);text-decoration:underline;}';
	}
	$strings = $attrs['sgsCheckoutStrings'] ?? null;
	if ( ! is_array( $strings ) || '' === trim( (string) ( $strings['loginPrefix'] ?? '' ) ) ) {
		return '';
	}
	return $root . ' .wc-block-checkout__login-prompt{margin-bottom:calc(25px - 1lh);}'
		. $root . ' .sgs-checkout-login-prefix{float:right;max-width:70%;overflow-wrap:anywhere;margin:-24px 0.35em 0 0;color:var(--wp--preset--color--text-muted,currentColor);}';
}

add_filter( 'render_block', __NAMESPACE__ . '\sgs_commerce_look_summary_extras_inject', 13, 2 );

/**
 * Hides WooCommerce's chevron on the folding summary bar when the bar's own words (`sgsCheckoutStrings.summaryShowLabel`)
 * end in an arrow, so the bar shows one arrow.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' without such words or on the cart.
 */
function sgs_commerce_look_bar_words_css( array $attrs, string $block, string $root ): string {
	$strings = $attrs['sgsCheckoutStrings'] ?? null;
	if ( 'checkout' !== $block || ! is_array( $strings ) || ! preg_match( '/[\x{25B2}-\x{25BF}\x{2303}\x{2304}\x{2191}\x{2193}]\s*$/u', (string) ( $strings['summaryShowLabel'] ?? '' ) ) ) {
		return '';
	}
	return $root . ' .wc-block-components-checkout-order-summary__title[role="button"] .wc-block-components-checkout-order-summary__title-icon{display:none;}';
}

/**
 * The email box's example address (`sgsCheckoutStrings.emailPlaceholder`) is held back from view while WooCommerce's
 * floating label rests inside the empty box, where the two would sit on top of each other.
 *
 * @param array<string, mixed> $attrs Block attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' without the words, on the cart, or where labels sit above their boxes.
 */
function sgs_commerce_look_email_placeholder_css( array $attrs, string $block, string $root ): string {
	$strings = $attrs['sgsCheckoutStrings'] ?? null;
	if ( 'checkout' !== $block || ! is_array( $strings ) || '' === trim( (string) ( $strings['emailPlaceholder'] ?? '' ) ) || 'above' === ( $attrs['sgsFieldLabelPosition'] ?? '' ) ) {
		return '';
	}
	return $root . ' .wc-block-checkout__contact-fields .wc-block-components-text-input:not(.is-active) input#email::placeholder{color:transparent;}';
}

/**
 * Marks the response uncacheable: no page cache may keep a page that carries the viewer's email.
 *
 * @return void
 */
function sgs_commerce_look_mark_uncacheable(): void {
	if ( ! defined( 'DONOTCACHEPAGE' ) ) {
		define( 'DONOTCACHEPAGE', true ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- the cache plugins' own constant.
	}
	if ( function_exists( 'nocache_headers' ) ) {
		nocache_headers();
	}
}

/**
 * The checkout extras that are set: an Edit link (label and the bag's address) and the brand under each line's name in
 * the order summary, and the text before the Log in link (`sgsCheckoutStrings.loginPrefix`, kept with its trailing
 * space). All are Checkout-only; Cart has its own summary.
 *
 * The signed-in line (`sgsCheckoutStrings.signedInLine`, `%s` standing for the customer's email and `{name}` for their
 * name) is resolved here for the signed-in customer and shown at the end of the Contact step, followed by a link to their
 * account where `sgsCheckoutStrings.signedInLinkLabel` is set; guests get none. `sgsCouponOpen` opens the coupon
 * panel once when the summary first draws it (`couponOpen`). `sgsCheckoutStrings.summaryShowLabel` and
 * `summaryHideLabel` are the words of the folding summary bar, closed (`barShow`) and open (`barHide`, the closed
 * words when unset).
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $bag   Address of the bag page.
 * @return array{editLabel:string,editUrl:string,brand:bool,loginPrefix:string,signedInLine:string,couponOpen?:bool,loginPlacement?:string,barShow?:string,barHide?:string,emailPlaceholder?:string}|array{} Empty when none is set.
 */
function sgs_commerce_look_summary_extras( array $attrs, string $bag ): array {
	$label  = trim( sanitize_text_field( (string) ( $attrs['sgsSummaryEditLinkLabel'] ?? '' ) ) );
	$brand  = true === ( $attrs['sgsItemShowBrand'] ?? false );
	$coupon = true === ( $attrs['sgsCouponOpen'] ?? false );
	$below  = 'below' === ( $attrs['sgsLoginPromptPlacement'] ?? '' );
	$raw    = is_array( $attrs['sgsCheckoutStrings'] ?? null ) ? (string) ( $attrs['sgsCheckoutStrings']['loginPrefix'] ?? '' ) : '';
	$prefix = '' === trim( $raw ) ? '' : mb_substr( str_replace( array( "\r", "\n", "\t" ), ' ', wp_specialchars_decode( wp_strip_all_tags( $raw ) ) ), 0, 120 );
	$signed = '';
	$line   = is_array( $attrs['sgsCheckoutStrings'] ?? null ) ? trim( sanitize_text_field( (string) ( $attrs['sgsCheckoutStrings']['signedInLine'] ?? '' ) ) ) : '';
	if ( '' !== $line && function_exists( 'is_user_logged_in' ) && is_user_logged_in() ) {
		$user   = wp_get_current_user();
		$name   = trim( ( $user->first_name ?? '' ) . ' ' . ( $user->last_name ?? '' ) );
		$signed = strtr(
			$line,
			array(
				'%s'     => (string) $user->user_email,
				'{name}' => '' !== $name ? $name : (string) $user->user_email,
			)
		);
		// The config holds the signed-in customer's email in the page source, so no cache may keep this page. WooCommerce
		// marks its own checkout page uncacheable, but a Checkout block can sit on any page, so say it here as well.
		sgs_commerce_look_mark_uncacheable();
	}
	$show  = is_array( $attrs['sgsCheckoutStrings'] ?? null ) ? trim( sanitize_text_field( (string) ( $attrs['sgsCheckoutStrings']['summaryShowLabel'] ?? '' ) ) ) : '';
	$email = is_array( $attrs['sgsCheckoutStrings'] ?? null ) ? trim( sanitize_text_field( (string) ( $attrs['sgsCheckoutStrings']['emailPlaceholder'] ?? '' ) ) ) : '';
	if ( '' === $label && ! $brand && '' === $prefix && '' === $signed && ! $coupon && ! $below && '' === $show && '' === $email ) {
		return array();
	}
	$config = array(
		'editLabel'    => '' !== $bag ? $label : '',
		'editUrl'      => esc_url_raw( $bag ),
		'brand'        => $brand,
		'loginPrefix'  => $prefix,
		'signedInLine' => $signed,
	);
	// Each key is present only when its switch is on, so the config of a block without it is unchanged.
	$link = '' !== $signed ? trim( sanitize_text_field( (string) ( $attrs['sgsCheckoutStrings']['signedInLinkLabel'] ?? '' ) ) ) : '';
	if ( '' !== $link && function_exists( 'wc_get_page_permalink' ) ) {
		$config['signedInLink'] = array(
			'label' => $link,
			'url'   => esc_url_raw( wc_get_page_permalink( 'myaccount' ) ),
		);
	}
	if ( $coupon ) {
		$config['couponOpen'] = true;
	}
	if ( $below ) {
		$config['loginPlacement'] = 'below';
	}
	if ( '' !== $show ) {
		$hide              = trim( sanitize_text_field( (string) ( $attrs['sgsCheckoutStrings']['summaryHideLabel'] ?? '' ) ) );
		$config['barShow'] = $show;
		$config['barHide'] = '' === $hide ? $show : $hide;
	}
	if ( '' !== $email ) {
		$config['emailPlaceholder'] = $email;
	}
	if ( '' !== $prefix && sgs_commerce_look_login_lifted( $attrs ) ) {
		$config['loginRunning'] = true;
	}
	return $config;
}

/**
 * Render-block filter: the script that adds the summary extras to the Checkout block's page.
 *
 * @param mixed $block_content Rendered block HTML.
 * @param mixed $block         Parsed block.
 * @return mixed
 */
function sgs_commerce_look_summary_extras_inject( $block_content, $block ) {
	if ( ! is_string( $block_content ) || ! is_array( $block ) || 'woocommerce/checkout' !== ( $block['blockName'] ?? '' ) ) {
		return $block_content;
	}
	$attrs  = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
	$bag    = function_exists( 'wc_get_cart_url' ) ? (string) wc_get_cart_url() : '';
	$config = sgs_commerce_look_summary_extras( $attrs, $bag );
	// A second Checkout block render on the page finds the handle already enqueued and adds nothing.
	if ( array() === $config || wp_script_is( 'sgs-checkout-summary-extras', 'enqueued' ) ) {
		return $block_content;
	}
	$script = file_get_contents( __DIR__ . '/summary-extras.js' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a local file shipped with the plugin.
	if ( false === $script ) {
		return $block_content;
	}
	$json = wp_json_encode( $config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE );
	// A footer handle of its own: script text placed in block content is run through `wptexturize`, which encodes
	// `&&` and quotes and breaks the script.
	if ( ! wp_script_is( 'sgs-checkout-summary-extras', 'registered' ) ) {
		wp_register_script( 'sgs-checkout-summary-extras', false, array( 'wp-data' ), false, true );
	}
	wp_enqueue_script( 'sgs-checkout-summary-extras' );
	wp_add_inline_script( 'sgs-checkout-summary-extras', 'window.sgsCheckoutSummaryExtrasConfig=' . $json . ';' . $script );
	return $block_content;
}
