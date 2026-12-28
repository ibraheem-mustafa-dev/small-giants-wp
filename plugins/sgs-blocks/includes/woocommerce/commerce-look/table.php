<?php
/**
 * Cart and Checkout look: the row-by-column table.
 *
 * The table in selectors.json names every WooCommerce part (a row) and the property kinds (columns) the part takes. A row's
 * `columns` list adds one setting per column: margin, padding, gap, column gap, width, height, minimum width and
 * height, space below, offsets from the top and right, corner radius (painted by the shared border assembler), border (all sides, top, bottom), shadow, text, text colour, fill
 * colour, underline, and the keyword columns (align items, align this part, justify content, fill spare space, show or
 * hide, picture fit). The attribute name is the row's
 * prefix (`sgs` plus the row id in PascalCase, or the row's own `prefix`) plus the column's suffix, so the settings
 * need no list of their own: this file prints them, scripts/generate-commerce-look-table.js writes the attribute
 * definitions and roster rows, and src/blocks/extensions/commerce-look/table-panels.js draws the controls, all from
 * the same JSON. Adding a setting is adding a column name to a row.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 2 ) . '/helpers-tiered-border.php';
require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/selectors.php';

/**
 * The column registry from selectors.json.
 *
 * @return array<string, array<string, mixed>>
 */
function sgs_commerce_look_table_columns(): array {
	static $columns = null;
	if ( null !== $columns ) {
		return $columns;
	}
	$raw     = file_get_contents( __DIR__ . '/selectors.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a plugin file read, not a remote request.
	$data    = false === $raw ? null : json_decode( $raw, true );
	$columns = is_array( $data ) && is_array( $data['columns'] ?? null ) ? $data['columns'] : array();
	return $columns;
}

/**
 * A row's attribute prefix: its own `prefix`, else `sgs` plus the row id in PascalCase.
 *
 * @param string               $row_id Row id.
 * @param array<string, mixed> $row    The row.
 * @return string
 */
function sgs_commerce_look_table_prefix( string $row_id, array $row ): string {
	if ( ! empty( $row['prefix'] ) ) {
		return (string) $row['prefix'];
	}
	return 'sgs' . str_replace( ' ', '', ucwords( str_replace( '_', ' ', $row_id ) ) );
}

/**
 * Every setting the table defines.
 *
 * @return array<string, array{type: string, row: string, column: string, suffix: string}> Attribute name => its type, row and column.
 */
function sgs_commerce_look_table_attributes(): array {
	$columns = sgs_commerce_look_table_columns();
	$out     = array();
	foreach ( sgs_commerce_look_selector_table() as $row_id => $row ) {
		foreach ( (array) ( $row['columns'] ?? array() ) as $column ) {
			foreach ( (array) ( $columns[ $column ]['attrs'] ?? array() ) as $pair ) {
				$out[ sgs_commerce_look_table_prefix( (string) $row_id, $row ) . $pair[0] ] = array(
					'type'   => (string) $pair[1],
					'row'    => (string) $row_id,
					'column' => (string) $column,
					'suffix' => (string) $pair[0],
				);
			}
		}
	}
	return $out;
}

/**
 * The rules for every table setting that is set.
 *
 * @param array<string, mixed> $attrs Set attributes.
 * @param string               $block 'cart' or 'checkout'.
 * @param string               $root  Scope selector.
 * @return string CSS text; '' when no table setting is set.
 */
function sgs_commerce_look_table_css( array $attrs, string $block, string $root ): string {
	$columns = sgs_commerce_look_table_columns();
	$css     = '';
	foreach ( sgs_commerce_look_selector_table() as $row_id => $row ) {
		$list = (array) ( $row['columns'] ?? array() );
		if ( array() === $list ) {
			continue;
		}
		// A row's `unless` names a switch that takes the part over (the option radio's circle settings stand down while the
		// dot is hidden and the input is stretched over its card).
		if ( ! empty( $row['unless'] ) && true === ( $attrs[ $row['unless'] ] ?? false ) ) {
			continue;
		}
		// `&` names the block root itself (the scope class), not a part inside it. The selector carries the row's
		// `root_repeat` (selectors.php::sgs_commerce_look_selector).
		$selector = '&' === ( $row[ $block ] ?? '' ) ? $root : sgs_commerce_look_selector( (string) $row_id, $block, $root );
		if ( '' === $selector ) {
			continue;
		}
		$prefix = sgs_commerce_look_table_prefix( (string) $row_id, $row );
		$start  = strlen( $css );
		foreach ( $list as $column ) {
			$def = $columns[ $column ] ?? array();
			// A field row's padding keeps the room its floating label needs (helpers.php::sgs_commerce_look_field_padding_css).
			$one  = 'padding' === ( $def['css'] ?? '' ) && ! empty( $row['label_room'] )
				? sgs_commerce_look_field_padding_css( $attrs, $attrs[ $prefix . (string) ( $def['attrs'][0][0] ?? '' ) ] ?? null, $selector, (string) $row['label_room'] )
				: sgs_commerce_look_table_column_css( $attrs, $prefix . (string) ( $def['attrs'][0][0] ?? '' ), (string) ( $def['kind'] ?? '' ), (string) ( $def['css'] ?? '' ), $selector, (array) ( $def['options'] ?? array() ) );
			$css .= $one;
			// A row's `stack` names what WooCommerce puts in the column that would add to the gap or to the space below it: `flush`, a
			// part with a bottom margin of its own, and `hide`, a part it draws empty.
			if ( '' !== $one && ( 'stack' === ( $def['kind'] ?? '' ) || 'margin-bottom' === ( $def['css'] ?? '' ) ) ) {
				$css .= empty( $row['stack']['flush'] ) ? '' : $selector . ' > ' . $row['stack']['flush'] . '{margin-bottom:0;}';
				$css .= empty( $row['stack']['hide'] ) ? '' : $selector . ' > ' . $row['stack']['hide'] . '{display:none;}';
			}
		}
		// A row's `joins` names the part WooCommerce draws straight after this one that belongs inside its box (the password under
		// the create-account tick): the box carries on round it, and the edge the two share is taken off both.
		if ( ! empty( $row['joins'] ) && strlen( $css ) > $start ) {
			$css .= sgs_commerce_look_table_joined_css( substr( $css, $start ), $selector, (string) $row['joins'] );
		}
	}
	return $css;
}

/**
 * One box drawn round a part and the part that follows it, while that part is on the page.
 *
 * @param string $box      The CSS already printed for the box; every rule in it names `$selector`.
 * @param string $selector Scoped selector of the box (one selector).
 * @param string $joins    Selector of the following sibling the box carries on round.
 * @return string CSS text.
 */
function sgs_commerce_look_table_joined_css( string $box, string $selector, string $joins ): string {
	$next = $selector . ' + ' . $joins;
	return str_replace( $selector, $next, $box )
		. $next . '{margin-top:0;padding-top:0;border-top-width:0;border-top-left-radius:0;border-top-right-radius:0;}'
		// A floating label starts where the wrapper's padding does, not at the wrapper's edge.
		. $next . ' > label{left:auto;}'
		. $selector . ':has(+ ' . $joins . '){margin-bottom:0;border-bottom-width:0;border-bottom-left-radius:0;border-bottom-right-radius:0;}';
}

/**
 * A corner radius column's tier object with each device's length read as the same corner on all four corners.
 *
 * The column used to store one length per device (`{desktop: '10px', tablet: '6px'}`); the assembler reads a corner object per
 * device, so a saved length becomes `{topLeft, topRight, bottomLeft, bottomRight}` of that length and a corner object passes
 * unchanged.
 *
 * @param mixed $value The stored radius: a tier object, a single length or nothing.
 * @return mixed The value with its per-device lengths turned into corner objects.
 */
function sgs_commerce_look_radius_corners( $value ) {
	if ( ! is_array( $value ) ) {
		return $value;
	}
	foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
		if ( isset( $value[ $tier ] ) && ( is_string( $value[ $tier ] ) || is_numeric( $value[ $tier ] ) ) && '' !== (string) $value[ $tier ] ) {
			$length         = (string) $value[ $tier ];
			$value[ $tier ] = array(
				'topLeft'     => $length,
				'topRight'    => $length,
				'bottomLeft'  => $length,
				'bottomRight' => $length,
			);
		}
	}
	return $value;
}

/**
 * The corner radius of a table row that has a radius column, painted by the shared assembler.
 *
 * The rows that list the column each name their prefix literally, so the border gates see which attribute each call reads.
 * A third row with the column needs its own branch here; CommerceLookBorderPartsTest fails until it has one.
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string               $name     The column's attribute name (row prefix plus `Radius`).
 * @param string               $selector Scoped selector list of the part.
 * @return string CSS text; '' when the radius is unset or the row has no branch.
 */
function sgs_commerce_look_table_radius_css( array $attrs, string $name, string $selector ): string {
	if ( isset( $attrs[ $name ] ) ) {
		$attrs[ $name ] = sgs_commerce_look_radius_corners( $attrs[ $name ] );
	}
	switch ( substr( $name, 0, -strlen( 'Radius' ) ) ) {
		case 'sgsCheckboxInput':
			$border = sgs_border_element_decls( $attrs, 'sgsCheckboxInput', $selector, array( 'radius' => 'sgsCheckboxInputRadius' ) );
			break;
		case 'sgsSummaryFill':
			$border = sgs_border_element_decls( $attrs, 'sgsSummaryFill', $selector, array( 'radius' => 'sgsSummaryFillRadius' ) );
			break;
		case 'sgsCouponApply':
			$border = sgs_border_element_decls( $attrs, 'sgsCouponApply', $selector, array( 'radius' => 'sgsCouponApplyRadius' ) );
			break;
		case 'sgsCreateAccountBox':
			$border = sgs_border_element_decls( $attrs, 'sgsCreateAccountBox', $selector, array( 'radius' => 'sgsCreateAccountBoxRadius' ) );
			break;
		case 'sgsSummaryPanel':
			$border = sgs_border_element_decls( $attrs, 'sgsSummaryPanel', $selector, array( 'radius' => 'sgsSummaryPanelRadius' ) );
			break;
		default:
			return '';
	}
	$css = array() === $border['base'] ? '' : $selector . '{' . implode( ';', $border['base'] ) . ';}';
	return $css . sgs_commerce_look_border_tiers( $selector, $border );
}

/**
 * Where an option's price sits: at the top (WooCommerce's own flex column), or halfway down the option, spanning its name and its
 * description, by laying the option out as a grid. Only an option that prints a price is touched.
 *
 * @param mixed  $value    Stored tiered value: `start` or `center` per device.
 * @param string $selector Scoped selector of the option's layout box (one selector).
 * @return string CSS text.
 */
function sgs_commerce_look_table_price_position_css( $value, string $selector ): string {
	$option = $selector . ':has(.wc-block-components-radio-control__secondary-label)';
	$rows   = array(
		array( '', 'display', 'flex', 'grid' ),
		array( '', 'grid-template-columns', 'none', 'minmax(0,1fr) auto' ),
		array( '', 'column-gap', 'normal', '12px' ),
		array( ' .wc-block-components-radio-control__label-group', 'display', 'flex', 'contents' ),
		array( ' .wc-block-components-radio-control__label', 'grid-column', 'auto', '1' ),
		array( ' .wc-block-components-radio-control__description-group', 'grid-column', 'auto', '1' ),
		// WooCommerce keeps its own space right of a description, which the column gap now draws.
		array( ' .wc-block-components-radio-control__secondary-description', 'padding-right', '12px', '0' ),
		array( ' .wc-block-components-radio-control__secondary-label', 'grid-column', 'auto', '2' ),
		array( ' .wc-block-components-radio-control__secondary-label', 'grid-row', 'auto', '1 / span 2' ),
		array( ' .wc-block-components-radio-control__secondary-label', 'align-self', 'auto', 'center' ),
	);
	// A device set to the top takes back what a wider device's middle set; with no middle anywhere there is nothing to take back.
	if ( ! is_array( $value ) || ! in_array( 'center', $value, true ) ) {
		return '';
	}
	$css = '';
	foreach ( $rows as list( $tail, $property, $top, $middle ) ) {
		$css .= sgs_emit_responsive_css(
			$option . $tail,
			array(
				array(
					'value'     => $value,
					'css'       => $property,
					'transform' => static fn( $raw ): ?string => array(
						'start'  => $top,
						'center' => $middle,
					)[ (string) $raw ] ?? null,
				),
			)
		);
	}
	return $css;
}

/**
 * One column of one row.
 *
 * @param array<string, mixed> $attrs    Set attributes.
 * @param string               $name     The column's first attribute name (row prefix plus suffix; a text column passes the bare prefix below).
 * @param string               $kind     Column kind: box, length, radius, border, shadow, text, colour, keyword, price_position or
 *                                       decoration.
 * @param string               $property CSS property (the property prefix for a border).
 * @param string               $selector Scoped selector list.
 * @param array                $options  A keyword column's allowed values, each `[ value, label ]`.
 * @return string CSS text.
 */
function sgs_commerce_look_table_column_css( array $attrs, string $name, string $kind, string $property, string $selector, array $options = array() ): string {
	switch ( $kind ) {
		case 'box':
			return sgs_emit_responsive_css(
				$selector,
				array(
					array(
						'value'        => $attrs[ $name ] ?? null,
						'css'          => $property,
						'box'          => true,
						'unit_default' => 'px',
					),
				)
			);
		case 'length':
			return sgs_emit_responsive_css(
				$selector,
				array(
					array(
						'value'        => $attrs[ $name ] ?? null,
						'css'          => $property,
						'unit_default' => 'px',
					),
				)
			);
		case 'stack':
			// WooCommerce lays the column out as plain blocks, where a gap paints nothing: a set gap makes it a stack.
			$gap = sgs_emit_responsive_css(
				$selector,
				array(
					array(
						'value'        => $attrs[ $name ] ?? null,
						'css'          => $property,
						'unit_default' => 'px',
					),
				)
			);
			return '' === $gap ? '' : $selector . '{display:flex;flex-direction:column;}' . $gap;
		case 'keyword':
			// Only a value the column lists prints, so a stored value cannot carry other CSS.
			$allowed = array_map( static fn( $pair ): string => (string) $pair[0], $options );
			return sgs_emit_responsive_css(
				$selector,
				array(
					array(
						'value'     => $attrs[ $name ] ?? null,
						'css'       => $property,
						'transform' => static fn( $raw ): ?string => in_array( (string) $raw, $allowed, true ) ? (string) $raw : null,
					),
				)
			);
		case 'price_position':
			return sgs_commerce_look_table_price_position_css( $attrs[ $name ] ?? null, $selector );
		case 'radius':
			return sgs_commerce_look_table_radius_css( $attrs, $name, $selector );
		case 'border':
			return sgs_emit_responsive_css( $selector, sgs_tiered_border_specs( $attrs[ $name ] ?? array(), $property ) );
		case 'shadow':
			$decls = sgs_shadow_decls(
				$attrs,
				array(
					'base'   => $name,
					'colour' => $name . 'Colour',
				)
			)['normal'];
			return array() === $decls ? '' : $selector . '{' . implode( ';', $decls ) . ';}';
		case 'text':
			// A text column's attributes are the typography set under the row prefix; the row's colour is its own column.
			$text_prefix = substr( $name, 0, -strlen( 'FontSize' ) );
			return sgs_commerce_look_text_css( array_diff_key( $attrs, array( $text_prefix . 'Colour' => true ) ), $text_prefix, $selector );
		case 'colour':
			$colour = sgs_colour_value( (string) ( $attrs[ $name ] ?? '' ) );
			return '' === $colour ? '' : $selector . '{' . $property . ':' . $colour . ';}';
		default:
			// `decoration` is printed with the text style of a row that already has one (typography.php).
			return '';
	}
}
