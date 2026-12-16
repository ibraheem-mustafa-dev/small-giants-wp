<?php
/**
 * Moves sgs/mega-panel's stored drawer type settings onto the shared typography group shape, in one post's block content.
 *
 * The drawer's link and card type moved onto `sgs_typography_css_rule()` and `TypographyControls` (R258): each part
 * (`drawerLinkNum`, `drawerLinkLabel`, `drawerLinkDesc`, `drawerCardTag`, `drawerCardTitle`, `drawerCardLink`) is a typography
 * group whose size, line height and letter spacing are a number and a unit. The old single-length strings are no longer
 * declared, so WordPress would drop a stored value: this fold renames each one (the table is
 * `includes/data/mega-panel-drawer-type-map.json`, also read by `scripts/migrate-mega-panel-drawer-type.py`) and writes a length
 * as a number plus its `<key>Unit`. A bare number was a pixel length. A value that is not a number with a unit (a calc(), clamp()
 * or var()) is reported and left as stored. A number already under its own key is the new shape, so a second run changes nothing.
 * Only the attribute JSON of the changed block comments is replaced, so every other byte of the post is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-band-padding-folder.php';

/**
 * Pure fold plus the text patcher. Used by `wp sgs mega-panel-drawer-type-migrate`.
 */
final class Sgs_Mega_Panel_Drawer_Type_Folder {

	/**
	 * The shared table, read once.
	 *
	 * @return array{bare_unit:string,length_pattern:string,renames:array<string,array{to:string,kind:string}>}
	 */
	public static function map(): array {
		static $map = null;
		if ( null === $map ) {
			$raw = file_get_contents( __DIR__ . '/data/mega-panel-drawer-type-map.json' ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- a local plugin data file.
			$map = is_string( $raw ) ? json_decode( $raw, true ) : null;
			if ( ! is_array( $map ) || ! isset( $map['renames'], $map['length_pattern'], $map['bare_unit'] ) ) {
				$map = array(
					'bare_unit'      => 'px',
					'length_pattern' => '$^',
					'renames'        => array(),
				);
			}
		}
		return $map;
	}

	/**
	 * A stored length as a number and a unit; null for anything that is not a number with an optional unit.
	 *
	 * @param mixed $raw Stored value.
	 * @return array{0:int|float,1:string}|null
	 */
	private static function number_and_unit( $raw ): ?array {
		if ( ! is_string( $raw ) ) {
			return null;
		}
		$map = self::map();
		if ( 1 !== preg_match( '#' . $map['length_pattern'] . '#i', $raw, $m ) ) {
			return null;
		}
		$number = (float) $m[1];
		$unit   = '' !== $m[2] ? strtolower( $m[2] ) : $map['bare_unit'];
		return array( floor( $number ) === $number ? (int) $number : $number, $unit );
	}

	/**
	 * Fold one block's attributes.
	 *
	 * @param string              $block Block name.
	 * @param array<string,mixed> $attrs Stored attributes.
	 * @return array{attrs:array<string,mixed>,moved:string[],refused:string[],both:string[],dropped:array<string,string>}|null Null when
	 *         the block is not a mega panel or holds none of the old settings.
	 */
	public static function fold( string $block, array $attrs ): ?array {
		if ( 'sgs/mega-panel' !== $block ) {
			return null;
		}
		$renames = self::map()['renames'];
		$moved   = array();
		$refused = array();
		$both    = array();
		$out     = array();
		foreach ( $attrs as $key => $value ) {
			if ( ! isset( $renames[ $key ] ) ) {
				$out[ $key ] = $value;
				continue;
			}
			$to   = $renames[ $key ]['to'];
			$kind = $renames[ $key ]['kind'];
			if ( is_numeric( $value ) && ! is_string( $value ) && $to === $key ) {
				$out[ $key ] = $value; // The new shape already.
				continue;
			}
			if ( '' === $value || null === $value ) {
				$moved[] = $key . ' (empty) removed';
				continue;
			}
			if ( 'same' === $kind ) {
				if ( array_key_exists( $to, $attrs ) ) {
					$both[] = $key . ' -> ' . $to;
				} else {
					$out[ $to ] = $value;
					$moved[]    = $key . ' ' . wp_json_encode( $value ) . ' -> ' . $to;
				}
				continue;
			}
			if ( $to !== $key && array_key_exists( $to, $attrs ) ) {
				$both[] = $key . ' -> ' . $to;
				continue;
			}
			$parsed = self::number_and_unit( $value );
			if ( null === $parsed ) {
				$refused[]   = $key . ' ' . wp_json_encode( $value );
				$out[ $key ] = $value;
				continue;
			}
			$out[ $to ]           = $parsed[0];
			$out[ $to . 'Unit' ] = $parsed[1];
			$moved[]              = $key . ' ' . wp_json_encode( $value ) . ' -> ' . $to . ' ' . $parsed[0] . ' ' . $parsed[1];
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
	 * Fold every mega panel of one post's content.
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
		if ( false === strpos( $content, 'wp:sgs/mega-panel' ) ) {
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
