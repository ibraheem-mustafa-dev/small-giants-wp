<?php
/**
 * Moves sgs/counter's saved native font size and line height onto the number type group, in one post's block content.
 *
 * The counter's number has one set of type controls: the group `numberFontSize` (with `numberFontSizeUnit`) and `numberLineHeight`
 * (with `numberLineHeightUnit`), edited by `TypographyControls` and printed by `sgs_typography_css_rule()`. The block no longer
 * declares the native `typography.fontSize` and `typography.lineHeight` supports, so a size saved in `style.typography.fontSize` (or
 * in the `fontSize` slug attribute) and a line height saved in `style.typography.lineHeight` would no longer print. This fold moves
 * each onto the group (the rules are in `includes/data/counter-number-type-map.json`, also read by
 * `scripts/migrate-counter-number-type.py`). A value already set in the group wins and the native one is dropped and reported; a
 * value that is not a size or line height the group can hold is reported and left as stored. A second run changes nothing. Only
 * the attribute JSON of the changed block comments is replaced, so every other byte of the post is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-band-padding-folder.php';

/**
 * Pure fold plus the text patcher. Used by `wp sgs counter-number-type-migrate`.
 */
final class Sgs_Counter_Number_Type_Folder {

	/**
	 * The shared table, read once.
	 *
	 * @return array<string,mixed>
	 */
	public static function map(): array {
		static $map = null;
		if ( null === $map ) {
			$raw = file_get_contents( __DIR__ . '/data/counter-number-type-map.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a local plugin data file.
			$map = is_string( $raw ) ? json_decode( $raw, true ) : null;
			if ( ! is_array( $map ) || ! isset( $map['block'], $map['size_to'], $map['line_to'], $map['length_pattern'] ) ) {
				$map = array(
					'block'          => '',
					'size_to'        => '',
					'line_to'        => '',
					'length_pattern' => '$^',
				);
			}
		}
		return $map;
	}

	/**
	 * A number with an optional unit as array( number, lowercase unit or '' ); null for anything else.
	 *
	 * @param mixed $raw Stored value.
	 * @return array{0:int|float,1:string}|null
	 */
	private static function number_and_unit( $raw ): ?array {
		if ( is_int( $raw ) || is_float( $raw ) ) {
			return array( is_float( $raw ) && floor( $raw ) === $raw ? (int) $raw : $raw, '' );
		}
		if ( ! is_string( $raw ) || 1 !== preg_match( '#' . self::map()['length_pattern'] . '#i', $raw, $m ) ) {
			return null;
		}
		$number = (float) $m[1];
		return array( floor( $number ) === $number ? (int) $number : $number, strtolower( $m[2] ) );
	}

	/**
	 * Whether a group setting already holds a value (any device, or a plain scalar).
	 *
	 * @param mixed $value Stored value.
	 */
	private static function is_set( $value ): bool {
		if ( is_array( $value ) ) {
			foreach ( $value as $one ) {
				if ( '' !== $one && null !== $one && array() !== $one ) {
					return true;
				}
			}
			return false;
		}
		return '' !== $value && null !== $value;
	}

	/**
	 * A saved size as the group's desktop value and the unit it needs (null when the value is a slug or a string the group prints
	 * as it is).
	 *
	 * @param mixed $raw        Stored value.
	 * @param bool  $allow_slug Whether a bare word is a theme size slug (the `fontSize` attribute holds one; the style value does not).
	 * @return array{0:int|float|string,1:string|null}|null Null when the group cannot hold it.
	 */
	private static function size_value( $raw, bool $allow_slug ): ?array {
		$map = self::map();
		$num = self::number_and_unit( $raw );
		if ( null !== $num && $num[0] >= 0 ) {
			$unit = '' === $num[1] ? $map['bare_unit'] : $num[1];
			if ( in_array( $unit, $map['size_units'], true ) ) {
				return array( $num[0], $unit );
			}
		}
		if ( ! is_string( $raw ) ) {
			return null;
		}
		$text = trim( $raw );
		if ( 1 === preg_match( '#' . $map['preset_ref_pattern'] . '#', $text, $m ) ) {
			return array( $m[1], null );
		}
		if ( 1 === preg_match( '#' . $map['function_pattern'] . '#i', $text ) || 1 === preg_match( '#' . $map['plain_length_pattern'] . '#', $text ) ) {
			return array( $text, null );
		}
		if ( $allow_slug && 1 === preg_match( '#' . $map['slug_pattern'] . '#', $text ) ) {
			return array( $text, null );
		}
		return null;
	}

	/**
	 * A saved line height as a number and its unit ('' for a unitless one); null when the group cannot hold it.
	 *
	 * @param mixed $raw Stored value.
	 * @return array{0:int|float,1:string}|null
	 */
	private static function line_value( $raw ): ?array {
		$num = self::number_and_unit( $raw );
		if ( null === $num || $num[0] < 0 ) {
			return null;
		}
		return ( '' === $num[1] || in_array( $num[1], self::map()['line_units'], true ) ) ? $num : null;
	}

	/**
	 * Fold one block's attributes.
	 *
	 * @param string              $block Block name.
	 * @param array<string,mixed> $attrs Stored attributes.
	 * @return array{attrs:array<string,mixed>,moved:string[],refused:string[],both:string[],dropped:array<string,string>}|null Null when
	 *         the block is not a counter or holds no native size or line height.
	 */
	public static function fold( string $block, array $attrs ): ?array {
		$map = self::map();
		if ( $map['block'] !== $block ) {
			return null;
		}
		$style = is_array( $attrs['style'] ?? null ) ? $attrs['style'] : array();
		$typo  = is_array( $style['typography'] ?? null ) ? $style['typography'] : array();
		$has   = array(
			'style.typography.fontSize'   => array_key_exists( 'fontSize', $typo ),
			'fontSize'                    => array_key_exists( 'fontSize', $attrs ),
			'style.typography.lineHeight' => array_key_exists( 'lineHeight', $typo ),
		);
		if ( ! in_array( true, $has, true ) ) {
			return null;
		}
		$out     = $attrs;
		$moved   = array();
		$refused = array();
		$both    = array();

		$size_set = self::is_set( $attrs[ $map['size_to'] ] ?? null );
		foreach ( array( 'style.typography.fontSize', 'fontSize' ) as $where ) {
			if ( ! $has[ $where ] ) {
				continue;
			}
			$value = 'fontSize' === $where ? $attrs['fontSize'] : $typo['fontSize'];
			if ( '' === $value || null === $value ) {
				$moved[] = $where . ' (empty) removed';
			} elseif ( $size_set ) {
				$both[] = $where . ' -> ' . $map['size_to'];
			} else {
				$parsed = self::size_value( $value, 'fontSize' === $where );
				if ( null === $parsed ) {
					$refused[] = $where . ' ' . wp_json_encode( $value );
					continue;
				}
				$out[ $map['size_to'] ] = array( 'desktop' => $parsed[0] );
				if ( null !== $parsed[1] ) {
					$out[ $map['size_unit_to'] ] = $parsed[1];
				}
				$size_set = true;
				$moved[]  = $where . ' ' . wp_json_encode( $value ) . ' -> ' . $map['size_to'] . ' ' . wp_json_encode( $parsed[0] ) . ( null === $parsed[1] ? '' : ' ' . $parsed[1] );
			}
			if ( 'fontSize' === $where ) {
				unset( $out['fontSize'] );
			} else {
				unset( $typo['fontSize'] );
			}
		}

		if ( $has['style.typography.lineHeight'] ) {
			$value = $typo['lineHeight'];
			if ( '' === $value || null === $value ) {
				$moved[] = 'style.typography.lineHeight (empty) removed';
				unset( $typo['lineHeight'] );
			} elseif ( self::is_set( $attrs[ $map['line_to'] ] ?? null ) ) {
				$both[] = 'style.typography.lineHeight -> ' . $map['line_to'];
				unset( $typo['lineHeight'] );
			} else {
				$parsed = self::line_value( $value );
				if ( null === $parsed ) {
					$refused[] = 'style.typography.lineHeight ' . wp_json_encode( $value );
				} else {
					$out[ $map['line_to'] ] = array( 'desktop' => $parsed[0] );
					if ( '' === $parsed[1] ) {
						unset( $out[ $map['line_unit_to'] ] );
					} else {
						$out[ $map['line_unit_to'] ] = $parsed[1];
					}
					$moved[] = 'style.typography.lineHeight ' . wp_json_encode( $value ) . ' -> ' . $map['line_to'] . ' ' . wp_json_encode( $parsed[0] ) . ( '' === $parsed[1] ? '' : ' ' . $parsed[1] );
					unset( $typo['lineHeight'] );
				}
			}
		}

		if ( array() === $typo ) {
			unset( $style['typography'] );
		} else {
			$style['typography'] = $typo;
		}
		if ( array() === $style ) {
			unset( $out['style'] );
		} else {
			$out['style'] = $style;
		}
		if ( array() === $moved && array() === $refused && array() === $both ) {
			return null;
		}
		return array(
			'attrs'   => $out,
			'moved'   => $moved,
			'refused' => $refused,
			'both'    => $both,
			'dropped' => array(),
		);
	}

	/**
	 * Fold every counter of one post's content.
	 *
	 * @param string $content The stored `post_content`.
	 * @return array{content:string,changed:bool,changes:array<int,array<string,mixed>>,skipped?:string}
	 */
	public function migrate_content( string $content ): array {
		$unchanged = array(
			'content' => $content,
			'changed' => false,
			'changes' => array(),
		);
		if ( false === strpos( $content, 'wp:sgs/counter' ) ) {
			return $unchanged;
		}
		$run = array(
			'seq'     => 0,
			'patches' => array(),
			'changes' => array(),
		);
		$this->walk( parse_blocks( $content ), '', $run );
		if ( array() === $run['patches'] ) {
			return array_merge( $unchanged, array( 'changes' => $run['changes'] ) );
		}
		$patched = Sgs_Band_Padding_Folder::patch_comments( $content, $run['patches'], $run['seq'] );
		if ( null === $patched ) {
			return array_merge( $unchanged, array( 'skipped' => 'its block comments do not line up with the parsed blocks' ) );
		}
		return array(
			'content' => $patched,
			'changed' => $patched !== $content,
			'changes' => $run['changes'],
		);
	}

	/**
	 * Walk the parsed blocks in document order, numbering the named ones.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param string                         $path   Path of the parent.
	 * @param array<string,mixed>            $run    Run state, by reference.
	 */
	private function walk( array $blocks, string $path, array &$run ): void {
		foreach ( $blocks as $index => $block ) {
			$here = '' === $path ? (string) $index : $path . '.' . $index;
			if ( ! empty( $block['blockName'] ) && is_string( $block['blockName'] ) ) {
				$seq = $run['seq']++;
				$out = self::fold( $block['blockName'], is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array() );
				if ( null !== $out ) {
					$run['changes'][] = array_merge(
						array(
							'path'  => $here,
							'block' => $block['blockName'],
						),
						$out
					);
					if ( $out['attrs'] !== ( $block['attrs'] ?? array() ) ) {
						$run['patches'][ $seq ] = $out['attrs'];
					}
				}
			}
			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$this->walk( $block['innerBlocks'], $here, $run );
			}
		}
	}
}
