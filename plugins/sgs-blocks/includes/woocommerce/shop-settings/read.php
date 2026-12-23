<?php
/**
 * Shop settings on WooCommerce's shop blocks: the read side.
 *
 * Some shop settings are needed before or outside the owner block's render: the query hooks (sort menu, load more), the
 * script data (drawer words, breakpoint), the drawer's media queries and the body classes. The theme reads those from the
 * saved shop template: the template the request is rendering (`$_wp_current_template_content`), else the theme's
 * `archive-product` template as the site holds it (a copy saved from the Site Editor, else the file). The first block of the
 * owner type that carries the attribute supplies the value.
 *
 * `sgs_shop_setting( 'sgs_shop_clear_label' )` answers in the shape the Customizer setting of that id had (a string, a number,
 * a boolean, or the sort menu's "option|Label" lines), or null when the owner block does not carry it, so the caller keeps
 * its theme-mod value (and its own default). Which attribute answers which id is settings.json's `ids`.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * The shop settings table (settings.json), decoded once.
 *
 * @param string|null $file Table file (tests pass a fixture).
 * @return array<string, mixed>
 */
function sgs_shop_settings_table( ?string $file = null ): array {
	static $cache = array();
	$file = $file ?? __DIR__ . '/settings.json';
	if ( ! isset( $cache[ $file ] ) ) {
		$raw             = is_readable( $file ) ? (string) file_get_contents( $file ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a local plugin file.
		$decoded         = json_decode( $raw, true );
		$cache[ $file ] = is_array( $decoded ) ? $decoded : array();
	}
	return $cache[ $file ];
}

/**
 * The saved shop template's content: the template this request renders when it holds a shop block, else `archive-product`.
 * `archive-product` is fetched once a request (every shop setting reads it) and again after any template changes.
 *
 * @return string Block markup, or '' when no template can be read.
 */
function sgs_shop_template_content(): string {
	global $_wp_current_template_content;
	$current = is_string( $_wp_current_template_content ?? null ) ? $_wp_current_template_content : '';
	if ( '' !== $current && false !== strpos( $current, 'woocommerce/product-' ) ) {
		return $current;
	}
	if ( function_exists( 'get_block_template' ) && function_exists( 'get_stylesheet' ) ) {
		$id = get_stylesheet() . '//archive-product';
		if ( isset( $GLOBALS['sgs_shop_saved_template'][ $id ] ) ) {
			return $GLOBALS['sgs_shop_saved_template'][ $id ];
		}
		$template = get_block_template( $id, 'wp_template' );
		if ( is_object( $template ) && is_string( $template->content ?? null ) ) {
			$GLOBALS['sgs_shop_saved_template'][ $id ] = $template->content;
			return $template->content;
		}
	}
	return '';
}

/**
 * Drops the kept shop template when a template is saved or removed in this request.
 *
 * @param int    $post_id Post ID.
 * @param object $post    Post object.
 * @return void
 */
function sgs_shop_forget_saved_template( $post_id, $post ): void {
	if ( 'wp_template' === ( $post->post_type ?? '' ) ) {
		unset( $GLOBALS['sgs_shop_saved_template'] );
	}
}

if ( function_exists( 'add_action' ) ) {
	add_action( 'clean_post_cache', __NAMESPACE__ . '\\sgs_shop_forget_saved_template', 10, 2 );
}

/**
 * The parsed blocks of the shop template, parsed once per distinct content.
 *
 * @param string|null $content Markup to parse instead of the saved template (tests).
 * @return array<int, array<string, mixed>>
 */
function sgs_shop_template_blocks( ?string $content = null ): array {
	static $parsed = array();
	$content = $content ?? sgs_shop_template_content();
	if ( '' === $content || ! function_exists( 'parse_blocks' ) ) {
		return array();
	}
	$key = md5( $content );
	if ( ! isset( $parsed[ $key ] ) ) {
		$parsed[ $key ] = parse_blocks( $content );
	}
	return $parsed[ $key ];
}

/**
 * The attribute value of the first block of a type that carries it, searching the whole tree.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @param string                           $name   Block name.
 * @param string                           $attr   Attribute name.
 * @param string                           $match  A class token the block's `className` must hold ('' for any block of the type).
 * @return mixed The stored value, or null when no matching block carries it.
 */
function sgs_shop_find_block_attr( array $blocks, string $name, string $attr, string $match = '' ) {
	foreach ( $blocks as $block ) {
		if ( ! is_array( $block ) ) {
			continue;
		}
		if ( $name === ( $block['blockName'] ?? '' ) && is_array( $block['attrs'] ?? null ) && array_key_exists( $attr, $block['attrs'] ) ) {
			$tokens = preg_split( '/\s+/', trim( (string) ( $block['attrs']['className'] ?? '' ) ) ) ?: array();
			if ( '' === $match || in_array( $match, $tokens, true ) ) {
				return $block['attrs'][ $attr ];
			}
		}
		if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
			$found = sgs_shop_find_block_attr( $block['innerBlocks'], $name, $attr, $match );
			if ( null !== $found ) {
				return $found;
			}
		}
	}
	return null;
}

/**
 * A stored sort menu (rows of value and label) as the Customizer's "option|Label" lines.
 *
 * @param mixed $rows Stored rows.
 * @return string The lines, or '' when no row holds both parts.
 */
function sgs_shop_sort_lines( $rows ): string {
	if ( ! is_array( $rows ) ) {
		return '';
	}
	$lines = array();
	foreach ( $rows as $row ) {
		$value = is_array( $row ) ? trim( (string) ( $row['value'] ?? '' ) ) : '';
		$label = is_array( $row ) ? trim( (string) ( $row['label'] ?? '' ) ) : '';
		if ( '' !== $value && '' !== $label ) {
			$lines[] = $value . '|' . $label;
		}
	}
	return implode( "\n", $lines );
}

/**
 * The shop setting a Customizer id names, read from the owner block in the saved shop template.
 *
 * @param string               $id      Customizer setting id (`sgs_shop_clear_label`).
 * @param array<string, mixed> $table   Settings table (tests pass a fixture; default settings.json).
 * @param string|null          $content Template markup (tests; default the saved shop template).
 * @return string|int|float|bool|null The value in the Customizer setting's shape, or null when the owner block does not carry it.
 */
function sgs_shop_setting( string $id, ?array $table = null, ?string $content = null ) {
	$table = $table ?? sgs_shop_settings_table();
	foreach ( $table['settings'] ?? array() as $row ) {
		if ( ! isset( $row['ids'][ $id ] ) || ( 'R' !== ( $row['read'] ?? '' ) && empty( $row['also_read'] ) ) ) {
			continue;
		}
		$value = sgs_shop_find_block_attr( sgs_shop_template_blocks( $content ), $row['blocks'][0], $row['attr'], (string) ( $row['match'] ?? '' ) );
		if ( null === $value ) {
			return null;
		}
		if ( 'boolean' === $row['type'] ) {
			if ( ! is_bool( $value ) ) {
				return null;
			}
			return ! empty( $row['invert'] ) ? ! $value : $value;
		}
		if ( 'array' === $row['type'] ) {
			$lines = sgs_shop_sort_lines( $value );
			return '' === $lines ? null : $lines;
		}
		if ( 'number' === $row['type'] ) {
			return is_numeric( $value ) ? $value + 0 : null;
		}
		if ( ! is_scalar( $value ) || '' === trim( (string) $value ) ) {
			return null;
		}
		if ( 'select-width' === ( $row['control'] ?? '' ) ) {
			// A tier value or a custom width in px: a whole number inside the row's range, else nothing (the theme keeps its default).
			$px = is_numeric( $value ) ? (float) $value : -1.0;
			return floor( $px ) === $px && $px >= $row['min'] && $px <= $row['max'] ? (int) $px : null;
		}
		return (string) $value;
	}
	return null;
}

/**
 * Whether a saved product-template carries a column count of 2 or more on any device (the theme keeps product cards upright then).
 *
 * @param string|null $content Template markup (tests; default the saved shop template).
 * @return bool
 */
function sgs_shop_columns_upright( ?string $content = null ): bool {
	$value = sgs_shop_find_block_attr( sgs_shop_template_blocks( $content ), 'woocommerce/product-template', 'sgsShopGridColumns' );
	foreach ( sgs_shop_set_columns( $value ) as $count ) {
		if ( null !== $count && $count >= 2 ) {
			return true;
		}
	}
	return false;
}

/**
 * A product-template attribute's desktop length in whole pixels (the media sizing reads the card minimum and the gap as numbers).
 *
 * @param array<string, mixed> $attrs The list block's attributes.
 * @param string               $attr  Attribute name (`sgsShopCardMinWidth`).
 * @param string               $part  Part of a tier object ('desktop') or of a gap pair ('column').
 * @return float|null Pixels when the stored length is plain pixels, else null (the caller keeps its theme-mod value).
 */
function sgs_shop_attr_px( array $attrs, string $attr, string $part = 'desktop' ): ?float {
	$raw = sgs_shop_set_tiers( $attrs[ $attr ] ?? null )['desktop'];
	if ( null === $raw ) {
		return null;
	}
	if ( 'column' === $part ) {
		$pair = sgs_shop_set_gap_pair( $raw );
		$raw  = null === $pair ? '' : $pair['column'];
	}
	if ( is_numeric( $raw ) ) {
		return (float) $raw;
	}
	return 1 === preg_match( '/^(\d+(?:\.\d+)?)px$/', (string) $raw, $m ) ? (float) $m[1] : null;
}
