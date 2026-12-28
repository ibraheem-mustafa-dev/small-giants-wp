<?php
/**
 * Cart and Checkout look: the summary's row dividers, the padding of its rows block and total row, and the two-column layout (sidebar width, gap between columns).
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 2 ) . '/helpers-tiered-border.php';
require_once dirname( __DIR__, 2 ) . '/helpers-shadow-layers.php';
require_once dirname( __DIR__, 2 ) . '/helpers-shadow-bleed.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';

/**
 * The divider rules for the summary: the line above every row after the first, the line above the Subtotal row alone, and the
 * line above the total row. Each is one border (width, style, colour) per device, painted on the top edge of the row's totals
 * wrapper. With the card on the side column (`sgsSummaryWrapsButton`) the discount code panel also drops the solid lines
 * WooCommerce draws above and below it, since the card draws the page's own lines.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no divider or padding is set.
 */
function sgs_commerce_look_summary_css( array $attrs, string $block, string $root ): string {
	$css = '';
	foreach ( array(
		'sgsSummaryRowDivider'      => 'summary_row_divider',
		'sgsSummaryFirstRowDivider' => 'summary_first_row_divider',
		'sgsTotalDivider'           => 'total_divider',
	) as $attr => $row ) {
		$selector = sgs_commerce_look_selector( $row, $block, $root );
		if ( '' !== $selector ) {
			$css .= sgs_emit_responsive_css( $selector, sgs_tiered_border_specs( $attrs[ $attr ] ?? array(), 'border-top' ) );
		}
	}
	if ( true === ( $attrs['sgsSummaryWrapsButton'] ?? false ) ) {
		$coupon = sgs_commerce_look_selector( 'coupon_panel', $block, $root );
		$css   .= '' === $coupon ? '' : $coupon . '{border-top:0;border-bottom:0;}';
	}
	// The padding of the block that holds the subtotal, shipping and tax rows, and of the total row.
	foreach ( array(
		'sgsSummaryRowsPadding' => 'summary_rows',
		'sgsTotalPadding'       => 'total_divider',
	) as $attr => $row ) {
		$selector = sgs_commerce_look_selector( $row, $block, $root );
		if ( '' !== $selector ) {
			$css .= sgs_emit_responsive_css( $selector, array( array( 'value' => $attrs[ $attr ] ?? null, 'css' => 'padding', 'box' => true, 'unit_default' => 'px' ) ) );
		}
	}
	// WooCommerce prints a description element in every totals row, empty when the row has no note; the row wraps, so the
	// empty element still takes a line of its own and adds the row's gap under the label.
	if ( true === ( $attrs['sgsTotalsHideEmptyLine'] ?? false ) ) {
		$selector = sgs_commerce_look_selector( 'totals_description', $block, $root, ':empty' );
		$css     .= '' === $selector ? '' : $selector . '{display:none;}';
	}
	return $css;
}

/**
 * The column layout. WooCommerce gives the sidebar a fixed 360px beside the form (the form takes the rest) once the
 * block is wide, and stacks the two on narrow blocks; the sidebar width therefore applies only to the wide layout,
 * so the stacked layout keeps WooCommerce's full-width sidebar at every device. Both gaps sit on the layout: the column gap
 * between the columns side by side, the row gap (`sgsRowGap`) between them stacked.
 *
 * WooCommerce sizes the two columns 65% and 35% of the layout, so a gap added beside them would push the row past
 * 100% and wrap the sidebar under the form. In every device a gap or a sidebar width
 * is set, the form column therefore drops its 65% and takes what the sidebar (35%, or the sidebar width) and the gap
 * leave, so neither setting can push the sidebar onto a second line. With both set the gap is the only space between
 * the columns, so the form column's own right padding goes too. A device with neither prints nothing for the column.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no layout setting is set.
 */
function sgs_commerce_look_layout_css( array $attrs, string $block, string $root ): string {
	$css     = '';
	$sidebar = sgs_commerce_look_selector( 'sidebar_wide', $block, $root );
	if ( '' !== $sidebar && ! empty( $attrs['sgsSidebarWidth'] ) ) {
		$width = array(
			'value'        => $attrs['sgsSidebarWidth'],
			'unit_default' => 'px',
		);
		$css  .= sgs_emit_responsive_css( $sidebar, array( $width + array( 'css' => 'flex-basis' ), $width + array( 'css' => 'width' ) ) );
	}
	$layout = sgs_commerce_look_selector( 'layout', $block, $root );
	$css   .= sgs_commerce_look_stack_below_css( $attrs, $block, $root );
	$css   .= sgs_commerce_look_summary_placement_css( $attrs, $block, $root );
	// The gap between the form and the summary once they stack: WooCommerce's narrow layout wraps the two onto separate lines and
	// the stacking width (`sgsStackBelow`) lays them out in a column, so the row gap is drawn only then; side by side they share one
	// line and it draws nothing.
	if ( '' !== $layout && ! empty( $attrs['sgsRowGap'] ) ) {
		$css .= sgs_emit_responsive_css( $layout, array( array( 'value' => $attrs['sgsRowGap'], 'css' => 'row-gap', 'unit_default' => 'px' ) ) );
	}
	if ( '' !== $layout && ! empty( $attrs['sgsColumnGap'] ) ) {
		$css .= sgs_emit_responsive_css( $layout, array( array( 'value' => $attrs['sgsColumnGap'], 'css' => 'column-gap', 'unit_default' => 'px' ) ) );
	}
	return $css . sgs_commerce_look_form_column_css( $attrs, $block, $root );
}

/**
 * The form column beside a sidebar the settings size or space (see sgs_commerce_look_layout_css).
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when neither a column gap nor a sidebar width is set.
 */
function sgs_commerce_look_form_column_css( array $attrs, string $block, string $root ): string {
	$main  = sgs_commerce_look_selector( 'main_wide', $block, $root );
	$tiers = static function ( $value ): array {
		$value = is_array( $value ) ? $value : array( 'desktop' => $value );
		return array_filter( $value, static fn( $one ): bool => null !== $one && '' !== $one && false !== $one );
	};
	$gap   = $tiers( $attrs['sgsColumnGap'] ?? null );
	$width = $tiers( $attrs['sgsSidebarWidth'] ?? null );
	$split = array_replace( $width, $gap );
	if ( '' === $main || ! $split ) {
		return '';
	}
	// The fill follows the devices either setting has a value for (a value the writer would refuse prints no fill either).
	$fill  = static function ( string $value ): callable {
		return static function ( $raw ) use ( $value ) {
			return ( is_numeric( $raw ) || '' !== sgs_responsive_sanitise_css_value( (string) $raw ) ) ? $value : null;
		};
	};
	$rules = array(
		array(
			'value'     => $split,
			'css'       => 'flex',
			'transform' => $fill( '1 1 0%' ),
		),
		array(
			'value'     => $split,
			'css'       => 'min-width',
			'transform' => $fill( '0' ),
		),
	);
	if ( $gap && $width ) {
		$rules[] = array(
			'value'     => $gap,
			'css'       => 'padding-right',
			'transform' => $fill( '0' ),
		);
	}
	return sgs_emit_responsive_css( $main, $rules );
}

/**
 * The clip edge of the block. The theme clips the Cart and Checkout blocks (and the item list and the checkout form inside
 * them on narrow screens) sideways so nothing widens the page, at the block's own edge: a card or button the look gives an
 * outset shadow that sits flush with that edge (the order summary card in the side column, a full-width card on a phone)
 * had its shadow cut. When any shadow the look sets reaches past its element, the block root takes
 * `--sgs-commerce-clip-margin` (the furthest reach, on any side, of every shadow setting: each attribute named
 * `sgs…Shadow` with its `…Colour`, measured by sgs_bleed_shadow_reach) and
 * `--sgs-commerce-clip-y: clip`, which the theme's clip rules read (browsers apply overflow-clip-margin only when both axes
 * clip). A shadow preset or a length the reader cannot measure adds nothing; no shadow prints nothing.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no set shadow reaches past its element.
 */
function sgs_commerce_look_clip_css( array $attrs, string $root ): string {
	$reach = 0.0;
	foreach ( $attrs as $name => $shape ) {
		if ( ! is_string( $shape ) || 1 !== preg_match( '/^sgs[A-Za-z]*Shadow$/', (string) $name ) ) {
			continue;
		}
		$colour = $attrs[ $name . 'Colour' ] ?? '';
		$sides  = sgs_bleed_shadow_reach( sgs_shadow_layers( $shape, is_string( $colour ) ? $colour : '' ) );
		if ( null !== $sides ) {
			$reach = max( $reach, ...$sides );
		}
	}
	if ( $reach <= 0 ) {
		return '';
	}
	return $root . '{--sgs-commerce-clip-y:clip;--sgs-commerce-clip-margin:' . round( $reach, 2 ) . 'px;}';
}

/**
 * Where the order summary sits once WooCommerce stacks the checkout into one column (`sgsSummaryPlacement`: `before`, the
 * default and WooCommerce's own order, or `after`). WooCommerce prints the summary card before the place order row inside the
 * actions element; `after` makes that element a column and moves the summary's holder behind the row with `order`. The state is
 * WooCommerce's own: its layout without the `is-large` class (selector rows `actions_stacked` and `summary_fill_holder`), never
 * a pixel breakpoint of ours. `order` moves what is seen, not the DOM, so `reading-flow: flex-visual` makes keyboard focus
 * follow the visual order in the browsers that support it; elsewhere focus keeps WooCommerce's own order (the summary's links
 * before the button). `before` (and unset) prints only the row gap (`sgsRowGap`) below the summary; the Cart block prints nothing.
 *
 * `after` also leaves one summary per width: the folded copy WooCommerce draws above the form is hidden, and a summary column
 * left with nothing in it (no notice, no other block) is hidden too, so it draws no blank box. The actions element takes no
 * box of its own, so lines written after it (a secure payment note) stay under the button, with the summary after them. The
 * button row then takes the actions element's margin (`sgsActionsMargin`); where that sets a space above, it is the whole
 * space above the button, so the part before the actions element gives up its bottom margin (a column does not collapse the
 * two margins into one).
 *
 * `sgsSummaryOnPhone` `top` keeps the folded copy above the form on a phone and draws no summary card there.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text.
 */
function sgs_commerce_look_summary_placement_css( array $attrs, string $block, string $root ): string {
	$holder = sgs_commerce_look_selector( 'summary_fill_holder', $block, $root );
	$top    = sgs_commerce_look_selector( 'summary_top_stacked', $block, $root );
	$phone  = 'top' === ( $attrs['sgsSummaryOnPhone'] ?? '' ) && '' !== $top && '' !== $holder;
	$on_top = $phone ? \SGS_Breakpoints::media( 'mobile' ) . '{' . $top . '{display:block;}' . $holder . '{display:none;}}' : '';
	if ( 'after' !== ( $attrs['sgsSummaryPlacement'] ?? '' ) ) {
		// Before the button the summary is the form's second part all the same, so the row gap is the space below it.
		$card = sgs_commerce_look_selector( 'summary_stacked', $block, $root . $root . $root );
		return ( '' === $card ? '' : sgs_emit_responsive_css( $card, array( array( 'value' => $attrs['sgsRowGap'] ?? null, 'css' => 'margin-bottom', 'unit_default' => 'px' ) ) ) ) . $on_top;
	}
	$actions = sgs_commerce_look_selector( 'actions_stacked', $block, $root );
	$form    = sgs_commerce_look_selector( 'form_stacked', $block, $root );
	$row     = sgs_commerce_look_selector( 'actions_row_stacked', $block, $root );
	$emptied = sgs_commerce_look_selector( 'sidebar_emptied', $block, $root );
	if ( '' === $actions || '' === $holder || '' === $form ) {
		return '';
	}
	$hide = ( '' === $top ? '' : $top . '{display:none;}' ) . ( '' === $emptied ? '' : $emptied . '{display:none;}' );
	if ( $phone && '' !== $hide ) {
		$hide = \SGS_Breakpoints::media( 'tablet-up' ) . '{' . $hide . '}';
	}
	$margin = '' === $row ? '' : sgs_commerce_look_table_column_css( $attrs, 'sgsActionsMargin', 'box', 'margin', $row, array() );
	$above  = array();
	foreach ( (array) ( $attrs['sgsActionsMargin'] ?? array() ) as $device => $sides ) {
		if ( is_array( $sides ) && '' !== (string) ( $sides['top'] ?? '' ) ) {
			$above[ $device ] = '0';
		}
	}
	$prev = sgs_commerce_look_selector( 'before_actions_stacked', $block, $root );
	if ( '' !== $prev && array() !== $above ) {
		$margin .= sgs_emit_responsive_css(
			$prev,
			array(
				array(
					'value'        => $above,
					'css'          => 'margin-bottom',
					'unit_default' => 'px',
				),
			)
		);
	}
	// The summary then stands below the form as its second part, so the row gap is the space above it.
	return $form . '{display:flex;flex-direction:column;reading-flow:flex-visual;}' . $actions . '{display:contents;}' . $holder . '{order:1;}' . $margin
		. sgs_emit_responsive_css( $holder, array( array( 'value' => $attrs['sgsRowGap'] ?? null, 'css' => 'margin-top', 'unit_default' => 'px' ) ) )
		. $hide . $on_top;
}

/**
 * The stacking width (`sgsStackBelow`, a CSS length). WooCommerce puts the summary beside the form whenever the block is
 * at least 700px wide; below the set viewport width the block stacks them as WooCommerce's own narrow layout does
 * (one column, both parts full width with no side padding). The columns are matched whatever width class WooCommerce
 * gives the layout (rows `main_any`, `sidebar_any`): its script calls a block exactly 700px wide `is-medium` while its
 * stylesheet's container query still sizes the form 65% there, so a rule keyed on `is-large` left that width squeezed.
 * The scope class leads three times so the rule out-ranks the summary column width and the column gap's form-column
 * rules (scope plus `is-large`). Unset prints nothing.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when unset or not a length.
 */
function sgs_commerce_look_stack_below_css( array $attrs, string $block, string $root ): string {
	$below = sgs_css_single_length_value( (string) ( $attrs['sgsStackBelow'] ?? '' ) );
	if ( '' === $below || 1 !== preg_match( '/^\d+(\.\d+)?(px|em|rem)$/', $below ) ) {
		return '';
	}
	$scope  = $root . $root . $root;
	$layout = sgs_commerce_look_selector( 'layout', $block, $scope );
	$parts  = implode( ',', array_filter( array( sgs_commerce_look_selector( 'main_any', $block, $scope ), sgs_commerce_look_selector( 'sidebar_any', $block, $scope ) ) ) );
	if ( '' === $layout || '' === $parts ) {
		return '';
	}
	$css = '@media (width < ' . $below . '){' . $layout . '{flex-direction:column;}' . $parts . '{width:100%;max-width:none;flex:0 0 auto;padding-left:0;padding-right:0;}}';

	// The reset above takes WooCommerce's own side padding. A side column that is the summary card keeps the card's:
	// restated at the reset's strength and after it.
	if ( true === ( $attrs['sgsSummaryWrapsButton'] ?? false ) ) {
		$sides = array_map(
			static fn( $box ) => array_intersect_key( (array) $box, array_flip( array( 'left', 'right' ) ) ),
			(array) ( $attrs['sgsSummaryPadding'] ?? array() )
		);
		$css  .= sgs_emit_responsive_css(
			sgs_commerce_look_selector( 'summary_sidebar_holding', $block, $scope . $root ),
			array(
				array(
					'value'        => $sides,
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			)
		);
	}
	return $css;
}
