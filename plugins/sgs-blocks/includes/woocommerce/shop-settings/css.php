<?php
/**
 * Shop settings on WooCommerce's shop blocks: the scoped CSS each owner block prints.
 *
 * The shop settings that used to sit in the Customizer are attributes of the blocks that draw them
 * (settings.json, one row per attribute). A setting whose read is "S" is painted by its owner block: `render_block` hands the
 * block's saved attributes to the builders here, and sgs_inject_scoped_block_css() prints the rule through the shared collector
 * (one stylesheet, never a `style=""` attribute). Each rule sets the custom property the theme's stylesheet
 * (theme/sgs-theme/assets/css/woocommerce.css) already reads, on the block's own root, so the theme's selectors take the
 * block's value where it is set and their own fallback where it is not. An unset attribute prints nothing, which is why a
 * block saved before these settings existed renders byte for byte what it rendered before.
 *
 * Settings whose read is "R" are read from the saved shop template by the theme (read.php), because the theme needs
 * them before or outside the block's render.
 *
 * Every builder is a pure function of the block's attributes and a scope class, so a test can call it directly.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 2 ) . '/product-filter-look.php';
require_once dirname( __DIR__, 2 ) . '/class-sgs-breakpoints.php';
require_once dirname( __DIR__, 2 ) . '/helpers-responsive.php';
require_once dirname( __DIR__, 2 ) . '/helpers-tokens.php';

/** The marker class every shop-setting rule starts with (also in SGS_MINTED_SCOPE_PREFIXES). */
const SGS_SHOP_SET_MARKER = 'sgs-shop-set';

/**
 * The shop blocks that print a rule and the builder that makes it: block name => builder suffix.
 */
const SGS_SHOP_SET_PAINTERS = array(
	'woocommerce/product-template'             => 'grid',
	'woocommerce/product-filters'              => 'filters',
	'woocommerce/catalog-sorting'              => 'sort',
	'woocommerce/product-filter-checkbox-list' => 'list',
	'woocommerce/product-filter-chips'         => 'chips',
	'woocommerce/product-filter-price-slider'  => 'price',
	'sgs/container'                            => 'container',
);

/**
 * Split a CSS value on whitespace that sits outside any parentheses.
 *
 * @param string $value Stored value.
 * @return string[] Its top-level parts.
 */
function sgs_shop_set_split( string $value ): array {
	$parts   = array();
	$depth   = 0;
	$current = '';
	foreach ( str_split( trim( $value ) ) as $ch ) {
		if ( '(' === $ch ) {
			++$depth;
		} elseif ( ')' === $ch ) {
			--$depth;
		}
		if ( 0 === $depth && ctype_space( $ch ) ) {
			if ( '' !== $current ) {
				$parts[] = $current;
				$current = '';
			}
		} else {
			$current .= $ch;
		}
	}
	if ( '' !== $current ) {
		$parts[] = $current;
	}
	return $parts;
}

/**
 * One tier object read as three optional raw values.
 *
 * @param mixed $value Stored `{desktop,tablet,mobile}` (a bare scalar reads as the desktop value).
 * @return array{desktop:mixed,tablet:mixed,mobile:mixed}
 */
function sgs_shop_set_tiers( $value ): array {
	if ( is_scalar( $value ) && '' !== (string) $value ) {
		$value = array( 'desktop' => $value );
	}
	$value = is_array( $value ) ? $value : array();
	$tiers = array();
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		$raw            = $value[ $tier ] ?? null;
		$tiers[ $tier ] = ( is_scalar( $raw ) && '' !== (string) $raw ) ? $raw : null;
	}
	return $tiers;
}

/**
 * A safe single CSS length from a stored value, or '' when it is blank or unsafe.
 *
 * @param mixed $raw Stored length (a spacing preset slug, a number of pixels or a length with its unit).
 * @return string
 */
function sgs_shop_set_length( $raw ): string {
	return is_scalar( $raw ) && '' !== (string) $raw ? (string) sgs_length_transform( $raw ) : '';
}

/**
 * The side of the theme's arrow box (a square turned 45 degrees) for an arrow of the given point-to-point width.
 *
 * @param mixed $raw Stored length, the arrow's width.
 * @return string CSS length, or ''.
 */
function sgs_shop_set_arrow_side( $raw ): string {
	$width = sgs_shop_set_length( $raw );
	return '' === $width ? '' : 'calc(' . $width . ' * 0.7071)';
}

/**
 * A custom property set from a per-device length: desktop plain, tablet and mobile in their max-width queries only where
 * the value differs from the wider device (a blank device carries the wider one down).
 *
 * @param string $selector Scoped selector.
 * @param string $prop     Custom property name.
 * @param mixed  $value    Stored tier object.
 * @return string CSS, or ''.
 */
function sgs_shop_set_var_tiers( string $selector, string $prop, $value ): string {
	if ( ! is_array( $value ) ) {
		return '';
	}
	return sgs_emit_responsive_css(
		$selector,
		array(
			array(
				'value'     => sgs_shop_set_tiers( $value ),
				'css'       => $prop,
				'transform' => 'sgs_length_transform',
			),
		)
	);
}

/**
 * One declaration list on a selector.
 *
 * @param string   $selector Selector.
 * @param string[] $decls    Declarations without trailing semicolons.
 * @return string
 */
function sgs_shop_set_rule( string $selector, array $decls ): string {
	return array() === $decls ? '' : $selector . '{' . implode( ';', $decls ) . ';}';
}

/**
 * The row and column gap of one device's stored gap value ("20px" for both, or "row column").
 *
 * @param mixed $raw Stored gap.
 * @return array{row:string,column:string}|null Safe lengths, or null when the value is blank or unsafe.
 */
function sgs_shop_set_gap_pair( $raw ): ?array {
	if ( ! is_scalar( $raw ) || '' === trim( (string) $raw ) ) {
		return null;
	}
	$parts = sgs_shop_set_split( (string) $raw );
	if ( count( $parts ) < 1 || count( $parts ) > 2 ) {
		return null;
	}
	$row    = sgs_shop_set_length( $parts[0] );
	$column = sgs_shop_set_length( $parts[1] ?? $parts[0] );
	return ( '' === $row || '' === $column ) ? null : array(
		'row'    => $row,
		'column' => $column,
	);
}

/**
 * The column count each device shows: its own count, else the next wider device's (a whole number 1 to 12).
 *
 * @param mixed $value Stored `{desktop,tablet,mobile}`.
 * @return array{desktop:?int,tablet:?int,mobile:?int}
 */
function sgs_shop_set_columns( $value ): array {
	$own = array();
	foreach ( sgs_shop_set_tiers( $value ) as $tier => $raw ) {
		$int          = is_numeric( $raw ) ? (int) round( (float) $raw ) : 0;
		$own[ $tier ] = ( $int >= 1 && $int <= 12 ) ? $int : null;
	}
	$tablet = $own['tablet'] ?? $own['desktop'];
	return array(
		'desktop' => $own['desktop'],
		'tablet'  => $tablet,
		'mobile'  => $own['mobile'] ?? $tablet,
	);
}

/**
 * The product list's rule: minimum card width, gaps, wide-grid column count and per-device column counts.
 *
 * Sets the same custom properties the theme prints on `:root` from its theme mods (`--sgs-shop-card-min-setting`,
 * `--sgs-shop-col-gap-setting`, `--sgs-shop-row-gap-setting`, the two mobile gap variables and `--sgs-shop-columns-wide`), on the list
 * itself; a column count is the same `grid-template-columns` rule as the theme's, at a selector that outranks the theme's
 * narrow-grid rules.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_grid_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$root = '.' . SGS_SHOP_SET_MARKER . '.' . $scope;
	$css  = '';

	// Minimum card width: a max-width cascade, so a tablet value carries down to mobile unless mobile has its own.
	$css .= sgs_shop_set_var_tiers( $root, '--sgs-shop-card-min-setting', $attrs['sgsShopCardMinWidth'] ?? null );

	// Gaps: tablet replaces the desktop variables between 768px and 1023.98px only; mobile has its own variables.
	$gaps = array();
	foreach ( sgs_shop_set_tiers( $attrs['sgsShopGridGap'] ?? null ) as $tier => $raw ) {
		$gaps[ $tier ] = sgs_shop_set_gap_pair( $raw );
	}
	$names = array(
		'desktop' => array( '--sgs-shop-col-gap-setting', '--sgs-shop-row-gap-setting' ),
		'tablet'  => array( '--sgs-shop-col-gap-setting', '--sgs-shop-row-gap-setting' ),
		'mobile'  => array( '--sgs-shop-col-gap-mobile-setting', '--sgs-shop-row-gap-mobile-setting' ),
	);
	$media = array(
		'desktop' => '',
		'tablet'  => \SGS_Breakpoints::media( 'tablet-only' ),
		'mobile'  => \SGS_Breakpoints::media( 'mobile' ),
	);
	foreach ( $gaps as $tier => $pair ) {
		if ( null === $pair ) {
			continue;
		}
		$rule = sgs_shop_set_rule(
			$root,
			array(
				$names[ $tier ][0] . ':' . $pair['column'],
				$names[ $tier ][1] . ':' . $pair['row'],
			)
		);
		$css .= '' === $media[ $tier ] ? $rule : $media[ $tier ] . '{' . $rule . '}';
	}

	// The column count once the list is 1280px wide (read by the theme's container query on this same element).
	$wide = $attrs['sgsShopColumnsWide'] ?? null;
	if ( is_numeric( $wide ) && (int) $wide >= 1 && (int) $wide <= 12 ) {
		$css .= sgs_shop_set_rule( $root, array( '--sgs-shop-columns-wide:' . (int) $wide ) );
	}

	// Fixed column counts per device. The selector outweighs the theme's narrow-grid and wide-container rules.
	$list   = ':root body .wc-block-product-template.' . SGS_SHOP_SET_MARKER . '.' . $scope;
	$ranges = array(
		'desktop' => \SGS_Breakpoints::media( 'desktop' ),
		'tablet'  => \SGS_Breakpoints::media( 'tablet-only' ),
		'mobile'  => \SGS_Breakpoints::media( 'mobile' ),
	);
	foreach ( sgs_shop_set_columns( $attrs['sgsShopGridColumns'] ?? null ) as $tier => $count ) {
		if ( null !== $count ) {
			$css .= $ranges[ $tier ] . '{' . $list . '{grid-template-columns:repeat(' . $count . ',minmax(0,1fr))}}';
		}
	}
	return $css;
}

/**
 * The filter panel's rule: the drawer's close icon and the panel heading.
 *
 * Both sit in the header the template draws beside this block, not inside it, so the custom properties are set on the page
 * root while the page holds this block (`:root:has(<block>)`), where the theme's `.sgs-shop-filters__close svg` and
 * `.sgs-shop-filters__heading` rules read them.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_filters_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$root = ':root:has(.' . SGS_SHOP_SET_MARKER . '.' . $scope . ')';
	// The close cross: the close-button set every block shares (includes/helpers-close-icon.php), printed as the custom
	// properties the theme's `.sgs-shop-filters__close svg` rule reads.
	$close_size = $attrs['sgsShopCloseIconSize'] ?? null;
	$css        = sgs_close_icon_size_css(
		$root,
		is_array( $close_size ) ? sgs_shop_set_tiers( $close_size ) : null,
		array(
			'props'     => array( '--sgs-filter-close-size' ),
			'transform' => 'sgs_length_transform',
		)
	);
	$css       .= sgs_shop_set_var_tiers( $root, '--sgs-filter-heading-size', $attrs['sgsShopHeadingSize'] ?? null );
	$css       .= sgs_shop_set_var_tiers( $root, '--sgs-filter-header-pad-y', $attrs['sgsShopHeaderPaddingBlock'] ?? null );
	$css       .= sgs_shop_set_var_tiers( $root, '--sgs-filter-header-pad-x', $attrs['sgsShopHeaderPaddingInline'] ?? null );
	$css       .= sgs_shop_set_var_tiers( $root, '--sgs-filter-sheet-border-width', $attrs['sgsShopDrawerFrameWidth'] ?? null );
	$css       .= sgs_shop_set_var_tiers( $root, '--sgs-filter-sheet-pad-x', $attrs['sgsShopDrawerPaddingInline'] ?? null );
	$css       .= sgs_close_icon_stroke_css( $root, $attrs['sgsShopCloseIconStrokeWidth'] ?? null, array( 'prop' => '--sgs-filter-close-stroke' ) );
	// The collapsible group headings: the space before the arrow and the count's look.
	$group = array();
	foreach ( array(
		'--sgs-filter-group-gap'          => sgs_shop_set_length( $attrs['sgsShopGroupGap'] ?? '' ),
		'--sgs-filter-group-arrow-side'   => sgs_shop_set_arrow_side( $attrs['sgsShopGroupArrowSize'] ?? '' ),
		'--sgs-filter-segment-height'     => sgs_shop_set_length( $attrs['sgsShopSegmentHeight'] ?? '' ),
		'--sgs-filter-group-count-size'   => sgs_shop_set_length( $attrs['sgsShopGroupCountSize'] ?? '' ),
		'--sgs-filter-group-count-colour' => sgs_colour_value( (string) ( $attrs['sgsShopGroupCountColour'] ?? '' ) ),
	) as $prop => $value ) {
		if ( '' !== $value ) {
			$group[] = $prop . ':' . $value;
		}
	}
	return $css . sgs_shop_set_rule( $root, $group );
}

/**
 * The price slider's rules: the bar's thickness and the two price labels' colour. The scope class is repeated so both
 * outrank the theme's slider looks.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_price_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$block = '.' . SGS_SHOP_SET_MARKER . '.' . $scope . '.' . $scope;
	$root  = $block . ' .wc-block-product-filter-price-slider__';
	$track = sgs_shop_set_length( $attrs['sgsShopSliderTrackSize'] ?? '' );
	$label = sgs_colour_value( (string) ( $attrs['sgsShopSliderLabelColour'] ?? '' ) );
	$above = sgs_shop_set_length( $attrs['sgsShopSliderBarSpaceAbove'] ?? '' );
	$below = sgs_shop_set_length( $attrs['sgsShopSliderBarSpaceBelow'] ?? '' );
	$under = sgs_shop_set_length( $attrs['sgsShopSliderSpaceUnder'] ?? '' );
	$range = array_merge(
		'' === $track ? array() : array( '--sgs-price-track:' . $track ),
		'' === $above ? array() : array( 'margin-top:' . $above ),
		'' === $below ? array() : array( 'margin-bottom:' . $below )
	);
	// The space above the bar is the whole space, so the block's own top padding goes with it.
	return sgs_shop_set_rule( $root . 'range', $range )
		. sgs_shop_set_rule( $block, '' === $above ? array() : array( 'padding-top:0' ) )
		. sgs_shop_set_rule( $block, '' === $under ? array() : array( 'padding-bottom:' . $under ) )
		. sgs_shop_set_rule( $root . 'left,' . $root . 'right', '' === $label ? array() : array( 'color:' . $label ) );
}

/**
 * The sort menu's rule: the menu text size.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_sort_css( array $attrs, string $scope ): string {
	return '' === $scope ? '' : sgs_shop_set_var_tiers( '.' . SGS_SHOP_SET_MARKER . '.' . $scope, '--sgs-shop-sort-size', $attrs['sgsShopSortSize'] ?? null );
}

/**
 * The checkbox list's rule: option and count sizes, weight, row spacing, tick box, hover and count colours.
 *
 * The floors the theme keeps (a tick box never under 10px, a count never under 8px) are `max()` here, so a typed 0 cannot
 * hide the box or the text.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_list_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$root = '.' . SGS_SHOP_SET_MARKER . '.' . $scope;
	$css  = sgs_shop_set_var_tiers( $root, '--sgs-filter-list-size', $attrs['sgsShopListFontSize'] ?? null );
	$decl = array();

	$height = sgs_shop_set_length( $attrs['sgsShopListRowHeight'] ?? null );
	if ( '' !== $height ) {
		$decl[] = '--sgs-filter-list-min:' . $height;
	}
	$row = sgs_shop_set_length( $attrs['sgsShopListRowSpacing'] ?? null );
	if ( '' !== $row ) {
		$decl[] = '--sgs-filter-list-row:' . $row;
	}
	$weight = $attrs['sgsShopListFontWeight'] ?? null;
	if ( is_numeric( $weight ) && (int) $weight >= 100 && (int) $weight <= 900 ) {
		$decl[] = '--sgs-filter-list-weight:' . ( intdiv( (int) $weight, 100 ) * 100 );
	}
	$count = sgs_shop_set_length( $attrs['sgsShopListCountSize'] ?? null );
	if ( '' !== $count ) {
		$decl[] = '--sgs-filter-count-size:max(8px,' . $count . ')';
	}
	$box = sgs_shop_set_length( $attrs['sgsShopListBoxSize'] ?? null );
	if ( '' !== $box ) {
		$decl[] = '--sgs-filter-box-size:max(10px,' . $box . ')';
	}
	$border = sgs_shop_set_length( $attrs['sgsShopListBoxBorderWidth'] ?? null );
	if ( '' !== $border ) {
		$decl[] = '--sgs-filter-box-border:' . $border;
	}
	foreach ( array(
		'sgsShopListHoverColour' => '--sgs-filter-list-hover',
		'sgsShopListCountColour' => '--sgs-filter-count-colour',
	) as $attr => $prop ) {
		$raw = $attrs[ $attr ] ?? '';
		if ( is_string( $raw ) && '' !== $raw ) {
			$colour = sgs_colour_value( $raw );
			if ( '' !== $colour ) {
				$decl[] = $prop . ':' . $colour;
			}
		}
	}
	return $css . sgs_shop_set_rule( $root, $decl );
}

/**
 * The attribute filter chips' rule: option text size and the colour swatch's growth on hover.
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_chips_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$root = '.' . SGS_SHOP_SET_MARKER . '.' . $scope;
	$css  = sgs_shop_set_var_tiers( $root, '--sgs-filter-option-size', $attrs['sgsShopOptionSize'] ?? null );
	$grow = $attrs['sgsShopSwatchHoverScale'] ?? null;
	if ( is_numeric( $grow ) && (int) $grow > 100 && (int) $grow <= 130 ) {
		$css .= sgs_shop_set_rule( $root, array( '--sgs-swatch-hover-scale:' . number_format( (int) $grow / 100, 2, '.', '' ) ) );
	}
	return $css;
}

/**
 * The shop layout containers' rule, from the container's own attributes (no attribute of its own).
 *
 * - `sgs-shop-layout` (the wrapper holding the filter column and the product list): `gap` becomes the gap between the two
 *   (`--sgs-shop-layout-gap-setting`) and the first track of `gridTemplateColumns` the filter column's width
 *   (`--sgs-shop-filters-width-setting`).
 * - `sgs-shop-filters` (the aside holding the filters): `pinGap` becomes the space below the header once the column sticks
 *   (`--sgs-shop-filter-sticky-gap`).
 *
 * @param array<string, mixed> $attrs Stored block attributes.
 * @param string               $scope Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' when nothing is set.
 */
function sgs_shop_set_container_css( array $attrs, string $scope ): string {
	if ( '' === $scope ) {
		return '';
	}
	$root  = '.' . SGS_SHOP_SET_MARKER . '.' . $scope;
	$class = ' ' . (string) ( $attrs['className'] ?? '' ) . ' ';
	$css   = '';
	if ( false !== strpos( $class, ' sgs-shop-layout ' ) ) {
		$gap = $attrs['gap'] ?? null;
		if ( is_array( $gap ) ) {
			$tiers = array();
			foreach ( sgs_shop_set_tiers( $gap ) as $tier => $raw ) {
				$pair           = sgs_shop_set_gap_pair( $raw );
				$tiers[ $tier ] = null === $pair ? null : $pair['column'];
			}
			$css .= sgs_shop_set_var_tiers( $root, '--sgs-shop-layout-gap-setting', $tiers );
		}
		$columns = sgs_shop_set_tiers( $attrs['gridTemplateColumns'] ?? null );
		$first   = is_string( $columns['desktop'] ) ? ( sgs_shop_set_split( $columns['desktop'] )[0] ?? '' ) : '';
		$width   = '' === $first ? '' : sgs_shop_set_length( $first );
		if ( '' !== $width && 1 === preg_match( '/^\d+(\.\d+)?[a-z%]+$/i', $width ) ) {
			$css .= sgs_shop_set_rule( $root, array( '--sgs-shop-filters-width-setting:' . $width ) );
		}
	}
	if ( false !== strpos( $class, ' sgs-shop-filters ' ) ) {
		$css .= sgs_shop_set_var_tiers( $root, '--sgs-shop-filter-sticky-gap', $attrs['pinGap'] ?? null );
	}
	return $css;
}

/**
 * The complete scoped CSS for one shop block.
 *
 * @param string               $block_name Block name.
 * @param array<string, mixed> $attrs      Stored block attributes.
 * @param string               $scope      Scope class name, no leading dot.
 * @return string CSS text without a <style> wrapper; '' for a block that paints nothing or has nothing set.
 */
function sgs_shop_set_css( string $block_name, array $attrs, string $scope ): string {
	$painter = SGS_SHOP_SET_PAINTERS[ $block_name ] ?? '';
	if ( '' === $painter ) {
		return '';
	}
	$fn = __NAMESPACE__ . '\sgs_shop_set_' . $painter . '_css';
	return (string) $fn( $attrs, $scope );
}

/**
 * Render-block filter: the scoped rule of a shop block's settings.
 *
 * @param mixed $block_content Rendered block HTML.
 * @param mixed $block         Parsed block.
 * @return mixed
 */
function sgs_inject_shop_settings( $block_content, $block ) {
	if ( ! is_string( $block_content ) || '' === trim( $block_content ) || ! is_array( $block ) ) {
		return $block_content;
	}
	$name = (string) ( $block['blockName'] ?? '' );
	if ( ! isset( SGS_SHOP_SET_PAINTERS[ $name ] ) ) {
		return $block_content;
	}
	$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
	return sgs_inject_scoped_block_css(
		$block_content,
		SGS_SHOP_SET_MARKER,
		static fn( string $scope ): string => sgs_shop_set_css( $name, $attrs, $scope )
	);
}
add_filter( 'render_block', __NAMESPACE__ . '\sgs_inject_shop_settings', 12, 2 );
