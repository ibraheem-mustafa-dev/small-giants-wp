<?php
/**
 * Moves the stored close-button settings of sgs/cart and the shop filter panel onto sgs/nav-drawer's standard names, in one post's
 * block content.
 *
 * - sgs/cart: `panelCloseSize` becomes `closeIconSize` and `panelCloseStrokeWidth` becomes `closeIconStrokeWidth` (same shapes, so the
 *   value moves as stored); `panelCloseTapSize`, a per-device object, becomes `closeSize`, one length: when every device that sets it
 *   holds the same length that length is kept, and when the devices differ the desktop length (else the first device's) is kept and
 *   the others are reported as dropped, since the standard tap area is one length for every device.
 * - woocommerce/product-filters: `sgsShopCloseIconStroke`, a bare number of the icon's 24-unit grid ("3"), becomes
 *   `sgsShopCloseIconStrokeWidth`, a CSS length ("3px"), which paints the same line.
 *
 * A value that cannot be moved (a stroke that is neither a number nor a length) is left under its old name and reported. When a
 * block already holds the new name, the new value wins, the old key is dropped and the block is reported as holding both. Only the
 * attribute JSON of the changed block comments is replaced, so every other byte of the post is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-band-padding-folder.php';

/**
 * Pure rename plus the text patcher. Used by `wp sgs close-standard-migrate`.
 */
final class Sgs_Close_Standard_Folder {

	const TIERS = array( 'desktop', 'tablet', 'mobile' );

	/**
	 * The old attribute name and the new one, by block.
	 */
	const RENAMES = array(
		'sgs/cart'                     => array(
			'panelCloseSize'        => 'closeIconSize',
			'panelCloseStrokeWidth' => 'closeIconStrokeWidth',
			'panelCloseTapSize'     => 'closeSize',
		),
		'woocommerce/product-filters' => array(
			'sgsShopCloseIconStroke' => 'sgsShopCloseIconStrokeWidth',
		),
	);

	/**
	 * A stored stroke number as a CSS length.
	 *
	 * @param mixed $value Stored value: a number, a numeric string, or already a length.
	 * @return string|null The length, or null when the value is neither.
	 */
	private static function stroke_length( $value ): ?string {
		if ( is_int( $value ) || is_float( $value ) || ( is_string( $value ) && is_numeric( trim( $value ) ) ) ) {
			$text = rtrim( rtrim( number_format( (float) $value, 3, '.', '' ), '0' ), '.' );
			return ( '' === $text ? '0' : $text ) . 'px';
		}
		if ( is_string( $value ) && 1 === preg_match( '/^\s*-?\d*\.?\d+(?:px|rem|em)\s*$/', $value ) ) {
			return trim( $value );
		}
		return null;
	}

	/**
	 * A stored per-device tap area as one length.
	 *
	 * @param mixed $value Stored value: a tier object, or already one length.
	 * @return array{value:string,dropped:array<string,string>}|null Null when it holds no length.
	 */
	private static function tap_length( $value ): ?array {
		if ( is_string( $value ) ) {
			return '' === trim( $value ) ? null : array(
				'value'   => trim( $value ),
				'dropped' => array(),
			);
		}
		if ( ! is_array( $value ) ) {
			return null;
		}
		$set = array();
		foreach ( self::TIERS as $tier ) {
			$one = $value[ $tier ] ?? null;
			if ( is_numeric( $one ) ) {
				$one = $one . 'px';
			}
			if ( is_string( $one ) && '' !== trim( $one ) ) {
				$set[ $tier ] = trim( $one );
			}
		}
		if ( array() === $set ) {
			return null;
		}
		$keep    = $set['desktop'] ?? reset( $set );
		$dropped = array();
		foreach ( $set as $tier => $length ) {
			if ( $length !== $keep ) {
				$dropped[ $tier ] = $length;
			}
		}
		return array(
			'value'   => $keep,
			'dropped' => $dropped,
		);
	}

	/**
	 * Rename one block's stored attributes.
	 *
	 * @param string              $block Block name.
	 * @param array<string,mixed> $attrs Stored attributes.
	 * @return array{attrs:array<string,mixed>,moved:string[],refused:string[],both:string[],dropped:array<string,string>}|null Null when
	 *         the block holds none of its old names.
	 */
	public static function fold( string $block, array $attrs ): ?array {
		$rules = self::RENAMES[ $block ] ?? array();
		$moved = array();
		$refused = array();
		$both  = array();
		$dropped = array();
		$out   = array();
		foreach ( $attrs as $key => $value ) {
			if ( ! isset( $rules[ $key ] ) ) {
				$out[ $key ] = $value;
				continue;
			}
			$new = $rules[ $key ];
			if ( array_key_exists( $new, $attrs ) ) {
				$both[] = $key . ' -> ' . $new;
				continue;
			}
			if ( 'panelCloseTapSize' === $key ) {
				$tap = self::tap_length( $value );
				if ( null === $tap ) {
					$moved[] = $key . ' (empty, dropped)';
					continue;
				}
				$out[ $new ] = $tap['value'];
				foreach ( $tap['dropped'] as $tier => $length ) {
					$dropped[ $key . '.' . $tier ] = $length;
				}
			} elseif ( 'sgsShopCloseIconStroke' === $key ) {
				$length = self::stroke_length( $value );
				if ( null === $length ) {
					$refused[]   = $key . ' = ' . wp_json_encode( $value );
					$out[ $key ] = $value;
					continue;
				}
				$out[ $new ] = $length;
			} else {
				$out[ $new ] = $value;
			}
			$moved[] = $key . ' -> ' . $new;
		}
		if ( array() === $moved && array() === $refused && array() === $both ) {
			return null;
		}
		return array(
			'attrs'   => $out,
			'moved'   => $moved,
			'refused' => $refused,
			'both'    => $both,
			'dropped' => $dropped,
		);
	}

	/**
	 * Rename every block of one post's content.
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
		$has_old   = false;
		foreach ( self::RENAMES as $rules ) {
			foreach ( array_keys( $rules ) as $old ) {
				$has_old = $has_old || false !== strpos( $content, $old );
			}
		}
		if ( ! $has_old ) {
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
