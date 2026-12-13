<?php
/**
 * Moves sgs/icon-list's stored spacing onto the shared gap setting's shape, in one post's block content.
 *
 * The list's `gap` was one string (a spacing preset slug or a length, rows and columns alike) and its row gap a separate per-device
 * `rowGap`. The shared gap setting (the SgsGapControl shape sgs/container uses) is `gap`: a per-device {desktop,tablet,mobile} object
 * whose devices are one length or a "row column" pair. So a stored `gap` string becomes `{ desktop: <gap> }`, and each `rowGap`
 * device folds in as the pair's row part, keeping the stored `gap` as the column part: a device with its own row gap becomes
 * `<row> <gap>`, a device without one takes the device above it, as the stylesheet cascade did. A spacing preset slug inside a pair is
 * written as its `var(--wp--preset--spacing--N)`, the form SgsGapControl stores. Only the attribute JSON of the changed block
 * comments is replaced, so every other byte of the post is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-band-padding-folder.php';

/**
 * Pure fold plus the text patcher. Used by `wp sgs icon-list-gap-migrate`.
 */
final class Sgs_Icon_List_Gap_Folder {

	const TIERS = array( 'desktop', 'tablet', 'mobile' );

	/**
	 * A part of a pair in the form SgsGapControl stores it: a spacing preset slug as its var(), a length as it is.
	 *
	 * @param string $part Stored slug or length.
	 */
	private static function part( string $part ): string {
		return 1 === preg_match( '/^\d+$/', $part ) ? 'var(--wp--preset--spacing--' . $part . ')' : $part;
	}

	/**
	 * The column part of a stored gap: the second part of a pair, else the whole value.
	 *
	 * @param string $gap Stored gap string.
	 */
	private static function column_of( string $gap ): string {
		$parts = array();
		$depth = 0;
		$buf   = '';
		foreach ( str_split( trim( $gap ) ) as $ch ) {
			if ( '(' === $ch ) {
				++$depth;
			} elseif ( ')' === $ch ) {
				$depth = max( 0, $depth - 1 );
			}
			if ( 0 === $depth && ctype_space( $ch ) ) {
				'' !== $buf && $parts[] = $buf;
				$buf                    = '';
				continue;
			}
			$buf .= $ch;
		}
		'' !== $buf && $parts[] = $buf;
		return 2 === count( $parts ) ? $parts[1] : trim( $gap );
	}

	/**
	 * Fold one block's attributes.
	 *
	 * @param string              $block Block name.
	 * @param array<string,mixed> $attrs Stored attributes.
	 * @return array{attrs:array<string,mixed>,moved:string[],refused:string[],both:string[],dropped:array<string,string>}|null Null when
	 *         the block is not an icon list or holds neither a `gap` string nor a `rowGap`.
	 */
	public static function fold( string $block, array $attrs ): ?array {
		if ( 'sgs/icon-list' !== $block ) {
			return null;
		}
		$has_row = array_key_exists( 'rowGap', $attrs );
		$gap     = $attrs['gap'] ?? null;
		if ( ! $has_row && ! is_string( $gap ) ) {
			return null;
		}
		if ( is_array( $gap ) ) {
			// Already the new shape: a leftover rowGap is dropped (the new gap wins) and reported.
			$out = $attrs;
			unset( $out['rowGap'] );
			return array(
				'attrs'   => $out,
				'moved'   => array(),
				'refused' => array(),
				'both'    => array( 'rowGap -> gap' ),
				'dropped' => array(),
			);
		}
		$rows = is_array( $attrs['rowGap'] ?? null ) ? $attrs['rowGap'] : array();
		$base = is_string( $gap ) && '' !== trim( $gap ) ? trim( $gap ) : '';
		$col  = '' === $base ? '20' : self::column_of( $base );
		$new  = array();
		foreach ( self::TIERS as $tier ) {
			$own = $rows[ $tier ] ?? null;
			$own = is_scalar( $own ) && '' !== trim( (string) $own ) ? trim( (string) $own ) : null;
			if ( null !== $own ) {
				$new[ $tier ] = self::part( $own ) === self::part( $col ) ? ( '' === $base ? $col : $base ) : self::part( $own ) . ' ' . self::part( $col );
			} elseif ( 'desktop' === $tier && '' !== $base ) {
				$new['desktop'] = $base;
			}
		}
		$out = array();
		foreach ( $attrs as $key => $value ) {
			if ( 'rowGap' === $key ) {
				continue;
			}
			$out[ $key ] = 'gap' === $key ? $new : $value;
		}
		if ( ! array_key_exists( 'gap', $out ) ) {
			$out['gap'] = $new;
		}
		if ( array() === $out['gap'] ) {
			unset( $out['gap'] );
		}
		return array(
			'attrs'   => $out,
			'moved'   => array( 'gap ' . wp_json_encode( $gap ) . ( $has_row ? ' + rowGap ' . wp_json_encode( $rows ) : '' ) . ' -> gap ' . wp_json_encode( $new ) ),
			'refused' => array(),
			'both'    => array(),
			'dropped' => array(),
		);
	}

	/**
	 * Fold every icon list of one post's content.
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
		if ( false === strpos( $content, 'wp:sgs/icon-list' ) || ( false === strpos( $content, '"gap"' ) && false === strpos( $content, '"rowGap"' ) ) ) {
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
