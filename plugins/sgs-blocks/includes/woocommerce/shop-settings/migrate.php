<?php
/**
 * Shop settings: the one-time copy of a site's saved Customizer values onto the shop template's blocks.
 *
 * `wp sgs shop-settings-migrate` (includes/class-sgs-shop-settings-migrate-command.php) calls these pure functions, and so does
 * the deploy's pre-upload check (scripts/deploy_shop_migrate.py), which loads this file alone. They take the settings table
 * (settings.json), the site's saved theme mods and the shop templates' markup, and return what to write
 * (sgs_shop_migrate_run_templates() is the whole run); nothing here touches the database, so a test can call each one.
 *
 * The inverse of read.php: read.php turns a block attribute back into the shape the Customizer setting had; these turn the
 * saved Customizer value into the attribute. Which attribute a Customizer id becomes is the table's `ids`; the range a
 * value had, the look that meant "the theme's own", the shop templates and the containers that carry the layout settings
 * are the table's `copy` section. A value that cannot be placed is refused (reported, its theme mod kept); a value the
 * theme painted nothing for is ignored (reported, its theme mod deleted).
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Whether a stored className holds a class token.
 *
 * @param mixed  $class_name Stored className.
 * @param string $token      Class token ('' matches any block).
 * @return bool
 */
function sgs_shop_migrate_has_class( $class_name, string $token ): bool {
	if ( '' === $token ) {
		return true;
	}
	$tokens = (array) preg_split( '/\s+/', trim( (string) $class_name ) );
	return in_array( $token, $tokens, true );
}

/**
 * A pixel number as a CSS length string ("24px"; one decimal at most).
 *
 * @param float $number Pixels.
 * @return string
 */
function sgs_shop_migrate_px( float $number ): string {
	$text = rtrim( rtrim( number_format( $number, 1, '.', '' ), '0' ), '.' );
	return ( '' === $text ? '0' : $text ) . 'px';
}

/**
 * A saved checkbox value as a boolean (the Customizer saved 1, "1", true, "" or false).
 *
 * @param mixed $value Saved value.
 * @return bool
 */
function sgs_shop_migrate_bool( $value ): bool {
	if ( is_bool( $value ) ) {
		return $value;
	}
	return in_array( strtolower( trim( (string) $value ) ), array( '1', 'true', 'on', 'yes' ), true );
}

/**
 * The sort menu's "option|Label" lines as the block's rows (the inverse of read.php's sgs_shop_sort_lines).
 *
 * @param mixed $text Saved lines.
 * @return array<int, array{value:string,label:string}>
 */
function sgs_shop_migrate_sort_rows( $text ): array {
	$rows = array();
	foreach ( (array) preg_split( '/\r\n|\r|\n/', is_scalar( $text ) ? (string) $text : '' ) as $line ) {
		$parts = array_map( 'trim', explode( '|', $line, 2 ) );
		if ( 2 === count( $parts ) && '' !== $parts[0] && '' !== $parts[1] ) {
			$rows[] = array(
				'value' => $parts[0],
				'label' => $parts[1],
			);
		}
	}
	return $rows;
}

/**
 * One saved value turned into the attribute part it becomes.
 *
 * @param array<string, mixed> $row   The settings row.
 * @param string               $id    Customizer id.
 * @param mixed                $saved Saved theme mod.
 * @param array<string, mixed> $copy  The table's `copy` section.
 * @return array{0:string,1:mixed} ['set', value] to write it, ['unset', reason] when the theme painted nothing for it, ['refuse', reason] when it cannot be placed.
 */
function sgs_shop_migrate_value( array $row, string $id, $saved, array $copy ): array {
	$control = (string) ( $row['control'] ?? '' );
	$type    = (string) ( $row['type'] ?? '' );
	$blank   = ! is_array( $saved ) && '' === trim( is_bool( $saved ) ? ( $saved ? '1' : '' ) : (string) $saved );

	if ( 'toggle' === $control ) {
		$on      = sgs_shop_migrate_bool( $saved );
		$default = ! empty( $row['invert'] ); // A hide switch: the theme setting was on by default.
		if ( $on === $default ) {
			return array( 'unset', 'the theme default' );
		}
		return array( 'set', true );
	}

	if ( $blank ) {
		return array( 'unset', 'blank' );
	}

	if ( 'options-list' === $control ) {
		$rows = sgs_shop_migrate_sort_rows( $saved );
		return array() === $rows ? array( 'unset', 'no complete "option|Label" line' ) : array( 'set', $rows );
	}

	if ( 'colour' === $control ) {
		$hex = is_string( $saved ) ? trim( $saved ) : '';
		return 1 === preg_match( '/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i', $hex ) ? array( 'set', $hex ) : array( 'refuse', 'not a hex colour' );
	}

	if ( 'select' === $control ) {
		$value = trim( (string) $saved );
		if ( in_array( $value, array_map( 'strval', $copy['unset'][ $id ] ?? array() ), true ) ) {
			return array( 'unset', 'the theme default' );
		}
		foreach ( $row['options'] ?? array() as $option ) {
			if ( '' !== (string) $option['value'] && (string) $option['value'] === $value ) {
				return array( 'set', $value );
			}
		}
		return array( 'refuse', sprintf( '"%s" is not one of the block\'s choices', $value ) );
	}

	if ( 'select-width' === $control ) {
		// A tier the select offers, or a custom width: a whole number of px inside the row's range.
		$value = trim( (string) $saved );
		if ( in_array( $value, array_map( 'strval', $copy['unset'][ $id ] ?? array() ), true ) ) {
			return array( 'unset', 'the theme default' );
		}
		if ( ! is_numeric( $value ) || floor( (float) $value ) !== (float) $value ) {
			return array( 'refuse', sprintf( '"%s" is not a whole number of px', $value ) );
		}
		if ( (float) $value < $row['min'] || (float) $value > $row['max'] ) {
			return array( 'refuse', sprintf( '%s is outside %s to %s', $value, $row['min'], $row['max'] ) );
		}
		return array( 'set', (string) (int) $value );
	}

	if ( 'text' === $control ) {
		return array( 'set', trim( (string) $saved ) );
	}

	// Everything left is a number: a count, a pixel size or a plain range.
	if ( ! is_scalar( $saved ) || ! is_numeric( trim( (string) $saved ) ) ) {
		return array( 'refuse', 'not a number' );
	}
	$number = (float) trim( (string) $saved );
	if ( isset( $copy['floor'][ $id ] ) && $number <= (float) $copy['floor'][ $id ] ) {
		return array( 'unset', 'painted nothing' );
	}
	$range = $copy['ranges'][ $id ] ?? ( isset( $row['min'], $row['max'] ) ? array( $row['min'], $row['max'] ) : null );
	if ( null !== $range && ( $number < $range[0] || $number > $range[1] ) ) {
		return array( 'refuse', sprintf( '%s is outside %s to %s', trim( (string) $saved ), $range[0], $range[1] ) );
	}
	if ( in_array( $control, array( 'length', 'length-tier', 'gap-tier' ), true ) ) {
		return array( 'set', sgs_shop_migrate_px( $number ) );
	}
	if ( 'string' === $type ) {
		return array( 'set', (string) ( $number + 0 ) );
	}
	return array( 'set', $number == (int) $number ? (int) $number : $number ); // phpcs:ignore Universal.Operators.StrictComparisons.LooseEqual -- whole numbers read back as integers.
}

/**
 * The gap attribute of the product list from its seven saved values, resolving each device's blank side the way the theme's
 * stylesheet did (tablet from desktop, a phone from the phone gap, then the stylesheet's own fallbacks).
 *
 * @param array<string, string> $parts Pixel lengths by part: 'desktop:column', 'desktop:row', 'tablet:column', 'tablet:row', 'mobile:column', 'mobile:row', 'mobile:both-when-blank'.
 * @return array<string, string> Tier name => "row column", for the devices that carry a value.
 */
function sgs_shop_migrate_gap( array $parts ): array {
	$px   = static function ( ?string $text ): ?float {
		return null === $text ? null : (float) $text;
	};
	$d    = array(
		'column' => $px( $parts['desktop:column'] ?? null ),
		'row'    => $px( $parts['desktop:row'] ?? null ),
	);
	$t    = array(
		'column' => $px( $parts['tablet:column'] ?? null ),
		'row'    => $px( $parts['tablet:row'] ?? null ),
	);
	$m    = array(
		'column' => $px( $parts['mobile:column'] ?? null ),
		'row'    => $px( $parts['mobile:row'] ?? null ),
	);
	$p    = $px( $parts['mobile:both-when-blank'] ?? null );
	$pair = static function ( float $row, float $column ): string {
		return sgs_shop_migrate_px( $row ) . ' ' . sgs_shop_migrate_px( $column );
	};
	$out  = array();
	if ( null !== $d['column'] || null !== $d['row'] ) {
		$out['desktop'] = $pair( $d['row'] ?? 40.0, $d['column'] ?? 24.0 );
	}
	if ( null !== $t['column'] || null !== $t['row'] ) {
		$out['tablet'] = $pair( $t['row'] ?? $d['row'] ?? 40.0, $t['column'] ?? $d['column'] ?? 24.0 );
	}
	if ( null !== $m['column'] || null !== $m['row'] || null !== $p ) {
		$out['mobile'] = $pair( $m['row'] ?? $p ?? $d['row'] ?? 24.0, $m['column'] ?? $p ?? 16.0 );
	}
	return $out;
}

/**
 * What to write for a site's saved shop theme mods.
 *
 * @param array<string, mixed> $table Settings table (settings.json).
 * @param array<string, mixed> $mods  The site's saved theme mods (all of them).
 * @return array<string, mixed> {
 *     writes:   list of {attr, block, match, value, ids, layout_only} (an attribute on every block of that name carrying that class),
 *     ignored:  id => reason (the theme painted nothing for it; delete the mod),
 *     refused:  id => reason (cannot be placed; keep the mod),
 *     switch:   null, or {attrs, position, ids} (the one-switch filter to place),
 *     switch_ids: the six ids the switch consumed,
 *     option:   id => value for each site option a theme mod becomes,
 * }
 */
function sgs_shop_migrate_plan( array $table, array $mods ): array {
	$copy = is_array( $table['copy'] ?? null ) ? $table['copy'] : array();
	$plan = array(
		'writes'     => array(),
		'ignored'    => array(),
		'refused'    => array(),
		'switch'     => null,
		'switch_ids' => array(),
		'option'     => array(),
	);

	foreach ( $table['settings'] ?? array() as $row ) {
		$control = (string) ( $row['control'] ?? '' );
		$parts   = array();
		$ids     = array();
		foreach ( $row['ids'] as $id => $part ) {
			if ( ! array_key_exists( $id, $mods ) ) {
				continue;
			}
			$result = sgs_shop_migrate_value( $row, $id, $mods[ $id ], $copy );
			if ( 'refuse' === $result[0] ) {
				$plan['refused'][ $id ] = $result[1];
			} elseif ( 'unset' === $result[0] ) {
				$plan['ignored'][ $id ] = $result[1];
			} else {
				$parts[ $part ] = $result[1];
				$ids[]          = $id;
			}
		}
		if ( array() === $parts ) {
			continue;
		}
		if ( 'gap-tier' === $control ) {
			$value = sgs_shop_migrate_gap( array_map( 'strval', $parts ) );
		} elseif ( in_array( $control, array( 'count-tier', 'length-tier' ), true ) ) {
			$value = array();
			foreach ( array( 'desktop', 'tablet', 'mobile' ) as $tier ) {
				if ( isset( $parts[ $tier ] ) ) {
					$value[ $tier ] = $parts[ $tier ];
				}
			}
		} else {
			$value = $parts['value'];
		}
		$plan['writes'][] = array(
			'attr'        => (string) $row['attr'],
			'block'       => (string) $row['blocks'][0],
			'match'       => (string) ( $row['match'] ?? '' ),
			'value'       => $value,
			'ids'         => $ids,
			'layout_only' => in_array( $row['blocks'][0], $copy['layout_only'] ?? array(), true ),
		);
	}

	// The three layout settings that sit on the shop layout containers' own attributes.
	foreach ( $copy['container'] ?? array() as $id => $spec ) {
		if ( ! array_key_exists( $id, $mods ) ) {
			continue;
		}
		$result = sgs_shop_migrate_value( array( 'control' => 'length' ), $id, $mods[ $id ], $copy );
		if ( 'refuse' === $result[0] ) {
			$plan['refused'][ $id ] = $result[1];
			continue;
		}
		if ( 'unset' === $result[0] ) {
			$plan['ignored'][ $id ] = $result[1];
			continue;
		}
		$plan['writes'][] = array(
			'attr'        => (string) $spec['attr'],
			'block'       => 'sgs/container',
			'match'       => (string) $spec['class'],
			'value'       => array( 'desktop' => 'first-track' === $spec['shape'] ? $result[1] . ' 1fr' : $result[1] ),
			'ids'         => array( $id ),
			'layout_only' => false,
		);
	}

	// The one-switch filter.
	$placement = $copy['switch'] ?? array();
	foreach ( $placement as $key => $mod_id ) {
		if ( in_array( $key, array( 'block', 'into', 'text' ), true ) ) {
			continue;
		}
		if ( isset( $placement[ $key ] ) && array_key_exists( $placement[ $key ], $mods ) ) {
			$plan['switch_ids'][] = $placement[ $key ];
		}
	}
	if ( array() !== $plan['switch_ids'] ) {
		$get       = static function ( string $key ) use ( $placement, $mods ): string {
			return trim( (string) ( $mods[ $placement[ $key ] ?? '' ] ?? '' ) );
		};
		$is_tag    = 'tag' === $get( 'source' );
		$attribute = sanitize_title_for_switch( $get( 'attribute' ) );
		$term      = sanitize_title_for_switch( $get( 'term' ) );
		$on        = sgs_shop_migrate_bool( $mods[ $placement['enabled'] ?? '' ] ?? false );
		if ( $on && '' !== $term && ( $is_tag || '' !== $attribute ) ) {
			$attrs = array( 'enabled' => true );
			if ( $is_tag ) {
				$attrs['source'] = 'tag';
			} else {
				$attrs['attribute'] = $attribute;
			}
			$attrs['term'] = $term;
			foreach ( (array) ( $placement['text'] ?? array() ) as $text_attr ) {
				if ( '' !== $get( $text_attr ) ) {
					$attrs[ $text_attr ] = $get( $text_attr );
				}
			}
			$position       = 'bottom' === $get( 'position' ) ? 'bottom' : 'top';
			$plan['switch'] = array(
				'attrs'    => $attrs,
				'position' => $position,
			);
		}
	}

	// A theme mod that became a site option.
	foreach ( $copy['option'] ?? array() as $id => $option ) {
		if ( array_key_exists( $id, $mods ) ) {
			$plan['option'][ $option ] = array(
				'id'    => $id,
				'value' => sgs_shop_migrate_bool( $mods[ $id ] ) ? '1' : '',
			);
		}
	}
	return $plan;
}

/**
 * A slug the way WordPress's sanitize_title() makes one, without needing WordPress (lower case, letters, digits and dashes).
 *
 * @param string $text Raw text.
 * @return string
 */
function sanitize_title_for_switch( string $text ): string {
	if ( function_exists( 'sanitize_title' ) ) {
		return (string) sanitize_title( $text );
	}
	return trim( (string) preg_replace( '/[^a-z0-9_-]+/', '-', strtolower( $text ) ), '-' );
}

/**
 * Every block of a name that carries a class token, searching the whole tree, handed to a callback by reference.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param callable                         $visit  function( array &$block ): void.
 * @return array<int, array<string, mixed>>
 */
function sgs_shop_migrate_each( array $blocks, callable $visit ): array {
	foreach ( $blocks as $i => $block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		$visit( $block );
		if ( ! empty( $block['innerBlocks'] ) ) {
			$block['innerBlocks'] = sgs_shop_migrate_each( $block['innerBlocks'], $visit );
		}
		$blocks[ $i ] = $block;
	}
	return $blocks;
}

/**
 * Whether the markup tree holds a block carrying a class token (any block name).
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param string                           $token  Class token.
 * @return bool
 */
function sgs_shop_migrate_tree_has_class( array $blocks, string $token ): bool {
	$found = false;
	sgs_shop_migrate_each(
		$blocks,
		static function ( array &$block ) use ( $token, &$found ): void {
			if ( sgs_shop_migrate_has_class( $block['attrs']['className'] ?? '', $token ) && '' !== $token ) {
				$found = true;
			}
		}
	);
	return $found;
}

/**
 * Whether a template carries the theme's shop filter panel (the only place the theme drew the Filter button and the switch).
 *
 * @param string               $content Template markup.
 * @param array<string, mixed> $copy    The table's `copy` section.
 * @return bool
 */
function sgs_shop_migrate_has_panel( string $content, array $copy ): bool {
	return false !== strpos( $content, (string) ( $copy['panel_marker'] ?? 'sgs-shop-filters' ) );
}

/**
 * Whether a template slug is one of the shop listing's.
 *
 * @param string               $slug Template slug.
 * @param array<string, mixed> $copy The table's `copy` section.
 * @return bool
 */
function sgs_shop_migrate_is_shop_template( string $slug, array $copy ): bool {
	foreach ( $copy['templates'] ?? array() as $pattern ) {
		$prefix = rtrim( (string) $pattern, '*' );
		if ( $pattern === $slug || ( $prefix !== $pattern && 0 === strpos( $slug, $prefix ) ) ) {
			return true;
		}
	}
	return false;
}

/**
 * Write the plan's attribute values onto a template's blocks.
 *
 * A block that already carries the attribute keeps it (a person's own value beats a copy; the block is read first today).
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks of one template.
 * @param array<string, mixed>             $plan   From sgs_shop_migrate_plan().
 * @param array<string, mixed>             $copy   The table's `copy` section.
 * @return array{blocks:array<int, array<string, mixed>>, hits:array<int, int>, kept:array<int, int>} Hits and kept counts by write index.
 */
function sgs_shop_migrate_apply_attrs( array $blocks, array $plan, array $copy ): array {
	$layout = sgs_shop_migrate_tree_has_class( $blocks, (string) ( $copy['layout_class'] ?? 'sgs-shop-layout' ) );
	$hits   = array();
	$kept   = array();
	$blocks = sgs_shop_migrate_each(
		$blocks,
		static function ( array &$block ) use ( $plan, $layout, &$hits, &$kept ): void {
			foreach ( $plan['writes'] as $n => $write ) {
				if ( ( $block['blockName'] ?? '' ) !== $write['block'] || ( $write['layout_only'] && ! $layout ) ) {
					continue;
				}
				if ( ! sgs_shop_migrate_has_class( $block['attrs']['className'] ?? '', $write['match'] ) ) {
					continue;
				}
				if ( ! is_array( $block['attrs'] ?? null ) ) {
					$block['attrs'] = array();
				}
				if ( array_key_exists( $write['attr'], $block['attrs'] ) ) {
					$kept[ $n ] = ( $kept[ $n ] ?? 0 ) + 1;
					continue;
				}
				$block['attrs'][ $write['attr'] ] = $write['value'];
				$hits[ $n ]                       = ( $hits[ $n ] ?? 0 ) + 1;
			}
		}
	);
	return array(
		'blocks' => $blocks,
		'hits'   => $hits,
		'kept'   => $kept,
	);
}

/**
 * A new dynamic block as the parser would hand it back (no markup of its own).
 *
 * @param string               $name  Block name.
 * @param array<string, mixed> $attrs Attributes.
 * @return array<string, mixed>
 */
function sgs_shop_migrate_new_block( string $name, array $attrs ): array {
	return array(
		'blockName'    => $name,
		'attrs'        => $attrs,
		'innerBlocks'  => array(),
		'innerHTML'    => '',
		'innerContent' => array(),
	);
}

/**
 * Insert a child block into a parent's inner blocks at a position, keeping the parent's markup chunks in step.
 *
 * @param array<string, mixed> $holder Parent block (parsed).
 * @param int                  $index  Position among the parent's inner blocks (the count appends).
 * @param array<string, mixed> $child  Block to insert.
 * @return array<string, mixed> The parent.
 */
function sgs_shop_migrate_insert_child( array $holder, int $index, array $child ): array {
	$inner = array_values( $holder['innerBlocks'] ?? array() );
	$index = max( 0, min( count( $inner ), $index ) );
	array_splice( $inner, $index, 0, array( $child ) );
	$holder['innerBlocks'] = $inner;

	$content = array_values( $holder['innerContent'] ?? array() );
	if ( array() === $content ) {
		$holder['innerContent'] = array_fill( 0, count( $inner ), null );
		return $holder;
	}
	// The chunk position of the index-th placeholder (null), or the end when appending.
	$seen = 0;
	$at   = count( $content );
	foreach ( $content as $pos => $chunk ) {
		if ( null === $chunk ) {
			if ( $seen === $index ) {
				$at = $pos;
				break;
			}
			++$seen;
		}
	}
	if ( count( $content ) === $at ) {
		// Appending: after the last placeholder, before the closing markup.
		$last = -1;
		foreach ( $content as $pos => $chunk ) {
			if ( null === $chunk ) {
				$last = $pos;
			}
		}
		$at = $last + 1;
		array_splice( $content, $at, 0, array( "\n\n", null ) );
	} else {
		array_splice( $content, $at, 0, array( null, "\n\n" ) );
	}
	$holder['innerContent'] = $content;
	return $holder;
}

/**
 * Whether a block of a name that carries a class token exists anywhere in the tree.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param string                           $name   Block name.
 * @param string                           $token  Class token ('' for any block of the name).
 * @return bool
 */
function sgs_shop_migrate_tree_has_block( array $blocks, string $name, string $token = '' ): bool {
	$found = false;
	sgs_shop_migrate_each(
		$blocks,
		static function ( array &$block ) use ( $name, $token, &$found ): void {
			if ( ( $block['blockName'] ?? '' ) === $name && sgs_shop_migrate_has_class( $block['attrs']['className'] ?? '', $token ) ) {
				$found = true;
			}
		}
	);
	return $found;
}

/**
 * Hand each block to a callback, in document order, until the callback returns a replacement for it.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param callable                         $visit  function( array $block ): ?array, the changed block or null to leave it.
 * @param bool                             $done   Set to true once a block was replaced.
 * @return array<int, array<string, mixed>>
 */
function sgs_shop_migrate_edit_first( array $blocks, callable $visit, bool &$done ): array {
	foreach ( $blocks as $i => $block ) {
		if ( $done ) {
			break;
		}
		$changed = $visit( $block );
		if ( is_array( $changed ) ) {
			$blocks[ $i ] = $changed;
			$done         = true;
			break;
		}
		if ( ! empty( $block['innerBlocks'] ) ) {
			$block['innerBlocks'] = sgs_shop_migrate_edit_first( $block['innerBlocks'], $visit, $done );
			$blocks[ $i ]         = $block;
		}
	}
	return $blocks;
}

/**
 * Place the one-switch filter inside the first filter block of a template, as its first or last child.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param array<string, mixed>             $placement {attrs, position}.
 * @param array<string, mixed>             $copy   The table's `copy` section.
 * @return array{blocks:array<int, array<string, mixed>>, status:string} status: 'placed', 'present' (a switch block is already in the tree) or 'no-filter-block'.
 */
function sgs_shop_migrate_place_switch( array $blocks, array $placement, array $copy ): array {
	$name = (string) ( $copy['switch']['block'] ?? 'sgs/filter-switch' );
	$into = (string) ( $copy['switch']['into'] ?? 'woocommerce/product-filters' );
	if ( sgs_shop_migrate_tree_has_block( $blocks, $name ) ) {
		return array(
			'blocks' => $blocks,
			'status' => 'present',
		);
	}
	$done   = false;
	$blocks = sgs_shop_migrate_edit_first(
		$blocks,
		static function ( array $block ) use ( $into, $name, $placement ): ?array {
			if ( ( $block['blockName'] ?? '' ) !== $into ) {
				return null;
			}
			$at = 'bottom' === $placement['position'] ? count( $block['innerBlocks'] ?? array() ) : 0;
			return sgs_shop_migrate_insert_child( $block, $at, sgs_shop_migrate_new_block( $name, $placement['attrs'] ) );
		},
		$done
	);
	return array(
		'blocks' => $blocks,
		'status' => $done ? 'placed' : 'no-filter-block',
	);
}

/**
 * Whether a block is the theme's raw-HTML Filter button.
 *
 * @param array<string, mixed> $block Parsed block.
 * @param string               $token Button class token.
 * @return bool
 */
function sgs_shop_migrate_is_html_toggle( array $block, string $token ): bool {
	return 'core/html' === ( $block['blockName'] ?? '' ) && false !== strpos( (string) ( $block['innerHTML'] ?? '' ), $token );
}

/**
 * Place the Filter button as an `sgs/button` carrying the toggle class: in place of the theme's raw-HTML button when the
 * template has one, else just before the shop layout wrapper. A template that already holds the button block is left alone.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param array<string, mixed>             $attrs  The button's attributes (label, className, the kit settings).
 * @param array<string, mixed>             $copy   The table's `copy` section.
 * @return array{blocks:array<int, array<string, mixed>>, status:string} status: 'replaced', 'inserted', 'present' or 'no-layout'.
 */
function sgs_shop_migrate_place_button( array $blocks, array $attrs, array $copy ): array {
	$token  = (string) ( $copy['button']['class'] ?? 'sgs-shop-filters__toggle' );
	$layout = (string) ( $copy['layout_class'] ?? 'sgs-shop-layout' );
	$name   = (string) ( $copy['button']['block'] ?? 'sgs/button' );
	if ( sgs_shop_migrate_tree_has_block( $blocks, $name, $token ) ) {
		return array(
			'blocks' => $blocks,
			'status' => 'present',
		);
	}
	$new  = sgs_shop_migrate_new_block( $name, $attrs );
	$done = false;
	// The template itself is the first holder, so a raw button or layout at its top level is found as in any block.
	$root = sgs_shop_migrate_edit_first(
		array( array( 'innerBlocks' => $blocks ) ),
		static function ( array $holder ) use ( $token, $new ): ?array {
			foreach ( $holder['innerBlocks'] ?? array() as $k => $child ) {
				if ( sgs_shop_migrate_is_html_toggle( $child, $token ) ) {
					$holder['innerBlocks'][ $k ] = $new;
					return $holder;
				}
			}
			return null;
		},
		$done
	);
	if ( $done ) {
		return array(
			'blocks' => $root[0]['innerBlocks'],
			'status' => 'replaced',
		);
	}
	$root = sgs_shop_migrate_edit_first(
		$root,
		static function ( array $holder ) use ( $layout, $new ): ?array {
			foreach ( $holder['innerBlocks'] ?? array() as $k => $child ) {
				if ( sgs_shop_migrate_has_class( $child['attrs']['className'] ?? '', $layout ) && 'sgs/container' === ( $child['blockName'] ?? '' ) ) {
					return sgs_shop_migrate_insert_child( $holder, $k, $new );
				}
			}
			return null;
		},
		$done
	);
	return array(
		'blocks' => $root[0]['innerBlocks'],
		'status' => $done ? 'inserted' : 'no-layout',
	);
}

/**
 * The attributes a newly placed Filter button starts with: its label and the toggle class the theme's scripts and
 * stylesheet find it by. The saved button settings are written onto it afterwards, like any other owner block's.
 *
 * @param array<string, mixed> $copy The table's `copy` section.
 * @return array<string, mixed>
 */
function sgs_shop_migrate_button_attrs( array $copy ): array {
	$attrs              = is_array( $copy['button']['attrs'] ?? null ) ? $copy['button']['attrs'] : array();
	$attrs['className'] = (string) ( $copy['button']['class'] ?? 'sgs-shop-filters__toggle' );
	return $attrs;
}

/**
 * Work out every shop template's new content and each theme mod's fate, writing nothing.
 *
 * The command passes the templates the site renders (get_block_templates()); the deploy's pre-upload check passes the
 * site's saved copies and the payload's theme files, so both see the same refusals before anything is written.
 *
 * - a template with the filter panel gets the Filter button and, when the switch was on, the one-switch filter;
 * - every planned value goes on its owner blocks (sgs_shop_migrate_apply_attrs());
 * - a value that reached a block is deleted; a Filter button setting or the switch on a site whose templates carry no
 *   filter panel is ignored (the theme never drew them) and deleted; anything else that found no block is refused;
 * - the hide-zero-decimals theme mod becomes its site option and is deleted.
 *
 * @param array<string, mixed>                          $table     Settings table.
 * @param array<string, mixed>                          $copy      Its `copy` section.
 * @param array<string, mixed>                          $plan      From sgs_shop_migrate_plan().
 * @param array<int, array{slug:string,content:string}> $templates The site's templates (non-shop slugs are skipped).
 * @return array{save:array<int,array{slug:string,content:string}>,delete:string[],refused:array<string,string>,ignored:array<string,string>,lines:string[]}
 */
function sgs_shop_migrate_run_templates( array $table, array $copy, array $plan, array $templates ): array {
	unset( $table );
	$lines   = array();
	$save    = array();
	$hit     = array();
	$refused = $plan['refused'];
	$ignored = $plan['ignored'];
	$panels  = 0;
	$switch  = array(
		'ok'   => false,
		'fail' => '',
	);
	$button  = sgs_shop_migrate_button_attrs( $copy );

	foreach ( $templates as $template ) {
		$slug = (string) ( $template['slug'] ?? '' );
		if ( ! sgs_shop_migrate_is_shop_template( $slug, $copy ) ) {
			continue;
		}
		$content = (string) ( $template['content'] ?? '' );
		$blocks  = parse_blocks( $content );

		if ( sgs_shop_migrate_has_panel( $content, $copy ) ) {
			++$panels;
			$placed  = sgs_shop_migrate_place_button( $blocks, $button, $copy );
			$blocks  = $placed['blocks'];
			$lines[] = sprintf( '  %s: Filter button %s', $slug, $placed['status'] );
			if ( null !== $plan['switch'] ) {
				$placed  = sgs_shop_migrate_place_switch( $blocks, $plan['switch'], $copy );
				$blocks  = $placed['blocks'];
				$lines[] = sprintf( '  %s: one-switch filter %s (%s)', $slug, $placed['status'], $plan['switch']['position'] );
				if ( 'no-filter-block' === $placed['status'] ) {
					$switch['fail'] = sprintf( 'template %s has the filter panel but no %s block to place the switch in', $slug, $copy['switch']['into'] ?? 'filter' );
				} else {
					$switch['ok'] = true;
				}
			}
		}
		$applied = sgs_shop_migrate_apply_attrs( $blocks, $plan, $copy );
		foreach ( array_keys( $applied['hits'] + $applied['kept'] ) as $n ) {
			$hit[ $n ] = true;
		}
		foreach ( $applied['hits'] as $n => $count ) {
			$lines[] = sprintf( '  %s: %s on %d %s block(s) = %s', $slug, $plan['writes'][ $n ]['attr'], $count, $plan['writes'][ $n ]['block'], wp_json_encode( $plan['writes'][ $n ]['value'] ) );
		}
		foreach ( $applied['kept'] as $n => $count ) {
			$lines[] = sprintf( '  %s: %s already set on %d %s block(s), kept as the block holds it', $slug, $plan['writes'][ $n ]['attr'], $count, $plan['writes'][ $n ]['block'] );
		}
		$new = serialize_blocks( $applied['blocks'] );
		if ( $new !== $content ) {
			$save[] = array(
				'slug'    => $slug,
				'content' => $new,
			);
		}
	}

	$delete = array_keys( $ignored );
	foreach ( $plan['writes'] as $n => $write ) {
		foreach ( $write['ids'] as $id ) {
			if ( isset( $hit[ $n ] ) ) {
				$delete[] = $id;
			} elseif ( ( $copy['button']['block'] ?? 'sgs/button' ) === $write['block'] && 0 === $panels ) {
				$ignored[ $id ] = 'no shop template carries the filter panel, so the theme never drew the Filter button';
				$delete[]       = $id;
			} else {
				$refused[ $id ] = sprintf( 'no %s block%s in any shop template', $write['block'], '' === $write['match'] ? '' : ' with the class ' . $write['match'] );
			}
		}
	}
	if ( array() !== $plan['switch_ids'] ) {
		if ( null !== $plan['switch'] && 0 === $panels ) {
			foreach ( $plan['switch_ids'] as $id ) {
				$ignored[ $id ] = 'no shop template carries the filter panel, so the theme never drew the switch';
				$delete[]       = $id;
			}
		} elseif ( null !== $plan['switch'] && '' !== $switch['fail'] && ! $switch['ok'] ) {
			foreach ( $plan['switch_ids'] as $id ) {
				$refused[ $id ] = $switch['fail'];
			}
		} else {
			foreach ( $plan['switch_ids'] as $id ) {
				if ( null === $plan['switch'] ) {
					$ignored[ $id ] = 'the switch was off or had no term, so the theme printed none';
				}
				$delete[] = $id;
			}
		}
	}
	foreach ( $plan['option'] as $spec ) {
		$delete[] = $spec['id'];
	}
	return array(
		'save'    => $save,
		'delete'  => array_values( array_unique( array_diff( $delete, array_keys( $refused ) ) ) ),
		'refused' => $refused,
		'ignored' => $ignored,
		'lines'   => $lines,
	);
}
