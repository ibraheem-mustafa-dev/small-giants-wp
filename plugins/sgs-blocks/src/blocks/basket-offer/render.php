<?php
/**
 * Server-side render for sgs/basket-offer (Spec 27).
 *
 * The cart drawer's offer row placed on a page: a picture, a heading, a line and an Add button for one product, from the same
 * renderer (`sgs_cart_upsell_row()`). The card shows while the basket has lines and none of them is that product.
 *
 * Cart and checkout are never page-cached, so there the server prints the real state; anywhere else the card starts hidden and
 * `view.js` shows it from `src/shared/cart-live/`. NO-INLINE (Spec 32): every declaration goes into one scoped `<style>`.
 *
 * BEM: .sgs-basket-offer (root and card) / __image / __text / __title / __body / __add / __status.
 *
 * @var array     $attributes Block attributes.
 * @var string    $content    Unused: no InnerBlocks.
 * @var \WP_Block $block      Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/render-helpers.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-cart-panel-extras.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-cart-panel-items-css.php';

$offered   = absint( $attributes['upsellProductId'] ?? 0 );
$in_editor = is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST );
if ( $offered <= 0 ) {
	if ( $in_editor ) {
		echo '<p class="sgs-basket-offer__notice">' . esc_html__( 'Choose a product to offer in the block settings.', 'sgs-blocks' ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}
	return;
}

$hidden = false;
if ( ! $in_editor ) {
	$hidden = true;
	if ( function_exists( 'is_cart' ) && ( is_cart() || is_checkout() ) && function_exists( 'WC' ) && WC() && WC()->cart && ! WC()->cart->is_empty() ) {
		$hidden = false;
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( $offered === (int) ( $line['product_id'] ?? 0 ) || $offered === (int) ( $line['variation_id'] ?? 0 ) ) {
				$hidden = true;
				break;
			}
		}
	}
}

$uid      = 'sgs-basket-offer-' . substr( md5( (string) wp_json_encode( $attributes ) ), 0, 8 );
$root_sel = '.' . $uid . '.wp-block-sgs-basket-offer';

$root_args = array(
	'class'                  => 'sgs-basket-offer ' . $uid,
	'data-sgs-basket-offer'  => '',
	'data-sgs-cart-upsell'   => (string) $offered,
);
if ( $hidden ) {
	$root_args['hidden'] = 'hidden';
}
$offer = sgs_cart_upsell_row(
	$attributes,
	array(
		'part_prefix' => 'sgs-basket-offer__',
		'open_tag'    => '<div ' . get_block_wrapper_attributes( $root_args ) . '>',
	)
);
if ( '' === $offer ) {
	if ( $in_editor ) {
		echo '<p class="sgs-basket-offer__notice">' . esc_html__( 'The chosen product is not published.', 'sgs-blocks' ) . '</p>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}
	return;
}

// Card: fill, border, shadow, spacing and the gap between the three parts.
$border = sgs_border_element_decls(
	$attributes,
	'',
	$root_sel,
	array(
		'colour' => array(
			'base'           => 'borderColour',
			'hover'          => 'borderColourHover',
			'gradient'       => 'borderColourGradient',
			'hover_gradient' => 'borderColourHoverGradient',
		),
	)
);
$fill   = sgs_background_paint_decl( $attributes['backgroundColour'] ?? '', $attributes['backgroundColourGradient'] ?? '' );
$shadow = sgs_shadow_box_decls( (string) ( $attributes['boxShadow'] ?? '' ), (string) ( $attributes['boxShadowColour'] ?? '' ) );
$scoped = sgs_cart_border_rules(
	array_merge( $border, array( 'base' => array_merge( '' !== $fill ? array( $fill ) : array(), $border['base'], $shadow ) ) ),
	$root_sel,
	':focus-within'
);
$scoped[] = sgs_emit_responsive_css(
	$root_sel,
	array(
		array(
			'value'        => $attributes['padding'] ?? null,
			'css'          => 'padding',
			'box'          => true,
			'unit_default' => 'px',
		),
		array(
			'value'        => $attributes['margin'] ?? null,
			'css'          => 'margin',
			'box'          => true,
			'unit_default' => 'px',
		),
		array(
			'value'        => $attributes['gap'] ?? null,
			'css'          => 'gap',
			'unit_default' => 'px',
		),
	)
);

// Picture.
$image_sel    = $root_sel . ' .sgs-basket-offer__image';
$scoped[]     = sgs_emit_responsive_css(
	$image_sel,
	array(
		array(
			'value'        => $attributes['upsellImageSize'] ?? null,
			'css'          => 'width',
			'unit_default' => 'px',
		),
		array(
			'value'        => $attributes['upsellImageSize'] ?? null,
			'css'          => 'height',
			'unit_default' => 'px',
		),
	)
);
$image_border = sgs_border_element_decls(
	$attributes,
	'upsellImage',
	$image_sel,
	array(
		'colour' => array(
			'base'  => 'upsellImageBorderColour',
			'hover' => 'upsellImageBorderColourHover',
		),
		'radius' => 'upsellImageRadius',
	)
);
$scoped       = array_merge( $scoped, sgs_cart_border_rules( $image_border, $image_sel ) );

// The two lines of words and the button: colour and type.
$object_keys = sgs_object_attr_keys( $block );
$add_sel     = $root_sel . ' .sgs-basket-offer__add';
$scoped[]    = sgs_text_states_css( $root_sel . ' .sgs-basket-offer__title', $attributes, array( 'base' => 'upsellTitleColour' ) );
$scoped[]    = sgs_typography_css_rule( $attributes, 'upsellTitle', $root_sel . ' .sgs-basket-offer__title', '', false, false, $object_keys );
$scoped[]    = sgs_text_states_css( $root_sel . ' .sgs-basket-offer__body', $attributes, array( 'base' => 'upsellTextColour' ) );
$scoped[]    = sgs_typography_css_rule( $attributes, 'upsellText', $root_sel . ' .sgs-basket-offer__body', '', false, false, $object_keys );
$scoped[]    = sgs_typography_css_rule( $attributes, 'upsellButton', $add_sel, '', false, false, $object_keys );

// Button: fill, text, border, shadow and padding.
$scoped[]      = sgs_fill_states_css(
	$add_sel,
	$attributes,
	array(
		'base'  => 'upsellButtonBg',
		'hover' => 'upsellButtonBgHover',
	)
);
$scoped[]      = sgs_text_states_css(
	$add_sel,
	$attributes,
	array(
		'base'  => 'upsellButtonColour',
		'hover' => 'upsellButtonColourHover',
	)
);
$button_border = sgs_border_element_decls(
	$attributes,
	'upsellButton',
	$add_sel,
	array(
		'colour' => array(
			'base'  => 'upsellButtonBorderColour',
			'hover' => 'upsellButtonBorderColourHover',
		),
		'radius' => 'upsellButtonRadius',
	)
);
$button_shadow = sgs_shadow_box_decls( (string) ( $attributes['upsellButtonShadow'] ?? '' ), (string) ( $attributes['upsellButtonShadowColour'] ?? '' ) );
$button_border['base'] = array_merge( $button_border['base'], $button_shadow );
$scoped        = array_merge( $scoped, sgs_cart_border_rules( $button_border, $add_sel ) );
$scoped[]      = sgs_emit_responsive_css(
	$add_sel,
	array(
		array(
			'value'        => $attributes['upsellButtonPadding'] ?? null,
			'css'          => 'padding',
			'box'          => true,
			'unit_default' => 'px',
		),
		array(
			'value'        => $attributes['upsellButtonMinHeight'] ?? null,
			'css'          => 'min-height',
			'unit_default' => 'px',
		),
	)
);

?>
<style>
	<?php echo wp_strip_all_tags( implode( '', array_filter( $scoped ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is pre-sanitised by the shared helpers. ?>
</style>
<?php echo $offer; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from escaped parts in sgs_cart_upsell_html(). ?>
<p class="sgs-basket-offer__status sgs-basket-offer__status--quiet" role="status"></p>
