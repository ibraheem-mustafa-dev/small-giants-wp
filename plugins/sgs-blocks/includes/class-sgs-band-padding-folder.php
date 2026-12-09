<?php
/**
 * Folds a stored `contentBandPadding` and `contentBandMargin` into `padding` and `margin` in one post's block content.
 *
 * `padding` paints the content band and is the only padding control of a block that declares `contentWidth`
 * (`SGS_Container_Wrapper::render`), so a block comment that still carries `contentBandPadding` moves its sides
 * onto `padding`, per device and per side. Before the fold both painted (the block's padding outside the band, the
 * band's inside it), so each folded side is the two added together, each read as its tier paints it (a tier with no
 * value takes the nearest larger tier's): a zero or absent side adds nothing, and where both hold a length the sum
 * is `calc( own + band )` and is reported. Only the attribute JSON of the changed block
 * comments is replaced in the stored text, so every other byte of the post is untouched.
 *
 * A stored `contentBandMargin` is folded where its look can be kept (`fold_margin()`): a top or bottom side the
 * block's outer element holds in joins `padding`, one that collapses through it joins `margin` as the larger of the
 * two, and a zero left or right side is dropped; a block with a non-zero left or right band margin is left as stored
 * and listed for a person to place.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-border-style.php';

/**
 * Pure fold plus the text patcher. Used by `wp sgs band-padding-migrate`.
 */
final class Sgs_Band_Padding_Folder {

	const BAND_ATTRIBUTE = 'contentBandPadding';

	const MARGIN_ATTRIBUTE = 'contentBandMargin';

	const TIERS = array( 'desktop', 'tablet', 'mobile' );

	const SIDES = array( 'top', 'right', 'bottom', 'left' );

	/**
	 * A box attribute as `{ desktop, tablet, mobile }` boxes.
	 *
	 * A tier object keeps its array tiers; a flat `{ top, right, bottom, left }` box is the desktop tier; anything
	 * else holds nothing.
	 *
	 * @param mixed $value Stored attribute value.
	 * @return array<string,array<string,mixed>>
	 */
	public static function tiers_of( $value ): array {
		if ( ! is_array( $value ) ) {
			return array();
		}
		$out = array();
		foreach ( self::TIERS as $tier ) {
			if ( isset( $value[ $tier ] ) && is_array( $value[ $tier ] ) ) {
				$out[ $tier ] = $value[ $tier ];
			}
		}
		if ( array() === $out && array() !== array_intersect( array_keys( $value ), self::SIDES ) ) {
			$out['desktop'] = $value;
		}
		return $out;
	}

	/**
	 * Fold one block's attributes.
	 *
	 * @param array<string,mixed> $attrs Stored attributes of the block.
	 * @return array{attrs:array<string,mixed>,conflicts:array<int,array<string,mixed>>}|null Null when the block
	 *         carries no `contentBandPadding`.
	 */
	public static function fold( array $attrs ): ?array {
		if ( ! array_key_exists( self::BAND_ATTRIBUTE, $attrs ) ) {
			return null;
		}
		$band = self::tiers_of( $attrs[ self::BAND_ATTRIBUTE ] );
		unset( $attrs[ self::BAND_ATTRIBUTE ] );
		$conflicts = array();
		if ( array() === $band ) {
			return array(
				'attrs'     => $attrs,
				'conflicts' => $conflicts,
			);
		}
		$own    = self::tiers_of( $attrs['padding'] ?? null );
		$merged = $own;
		foreach ( self::TIERS as $index => $tier ) {
			// The block's sides first, then the band's, each in its stored order, so the written box keeps its order.
			$sides = array_intersect( array_unique( array_merge( array_keys( $own[ $tier ] ?? array() ), array_keys( $band[ $tier ] ?? array() ) ) ), self::SIDES );
			foreach ( $sides as $side ) {
				if ( '' === self::length( $own[ $tier ][ $side ] ?? null ) && '' === self::length( $band[ $tier ][ $side ] ?? null ) ) {
					continue;
				}
				$o = self::inherited( $own, $index, $side );
				$b = self::inherited( $band, $index, $side );
				if ( '' !== $o && '' !== $b && ! self::is_zero( $o ) && ! self::is_zero( $b ) ) {
					$conflicts[] = array(
						'tier' => $tier,
						'side' => $side,
						'own'  => $o,
						'band' => $b,
						'sum'  => self::sum( $o, $b ),
					);
				}
				$sum = self::sum( $o, $b );
				if ( '' !== $sum ) {
					$merged[ $tier ][ $side ] = $sum;
				}
			}
		}
		if ( array() !== $merged ) {
			$ordered = array();
			foreach ( self::TIERS as $tier ) {
				if ( isset( $merged[ $tier ] ) ) {
					$ordered[ $tier ] = $merged[ $tier ];
				}
			}
			$attrs['padding'] = $ordered;
		}
		return array(
			'attrs'     => $attrs,
			'conflicts' => $conflicts,
		);
	}

	/**
	 * Fold one block's stored `contentBandMargin`.
	 *
	 * The band is a block-flow child of the block's outer element. A top or bottom band margin stays inside that
	 * element when the element holds it in (a border on that side, or a minimum height, which makes the element a flex
	 * box): there it paints the same space as band padding, so it is added to `padding`. Otherwise it collapses through
	 * the element and merges with the element's own margin on that side, the larger of the two winning, so that side of
	 * `margin` becomes the larger value. Each side is read as its tier paints it (a tier with no value takes the nearest
	 * larger tier's). A left or right band margin overrides the band's auto centring: a zero one is dropped and reported
	 * (it moves the band only where the band is narrower than its element), and any other leaves the block's band
	 * margin as stored, reported, for a person to place.
	 *
	 * @param array<string,mixed> $attrs Stored attributes of the block.
	 * @return array{attrs:array<string,mixed>,sides:array<int,array<string,string>>,kept:bool}|null Null when the block
	 *         carries no `contentBandMargin`. Each side row: tier, side, value, to (padding, margin, dropped or kept),
	 *         result.
	 */
	public static function fold_margin( array $attrs ): ?array {
		if ( ! array_key_exists( self::MARGIN_ATTRIBUTE, $attrs ) ) {
			return null;
		}
		$band  = self::tiers_of( $attrs[ self::MARGIN_ATTRIBUTE ] );
		$sides = array();
		foreach ( $band as $tier => $box ) {
			foreach ( array( 'left', 'right' ) as $side ) {
				$value = self::length( $box[ $side ] ?? null );
				if ( '' !== $value && ! self::is_zero( $value ) ) {
					$sides[] = array(
						'tier'   => $tier,
						'side'   => $side,
						'value'  => $value,
						'to'     => 'kept',
						'result' => '',
					);
				}
			}
		}
		if ( array() !== $sides ) {
			return array(
				'attrs' => $attrs,
				'sides' => $sides,
				'kept'  => true,
			);
		}
		unset( $attrs[ self::MARGIN_ATTRIBUTE ] );
		$padding = self::tiers_of( $attrs['padding'] ?? null );
		$margin  = self::tiers_of( $attrs['margin'] ?? null );
		$border  = self::tiers_of( $attrs['borderWidth'] ?? null );
		$styled  = ! sgs_border_style_is_none( $attrs['borderStyle'] ?? 'solid' );
		$tall    = self::has_length( $attrs['minHeight'] ?? null );
		foreach ( self::TIERS as $index => $tier ) {
			foreach ( self::SIDES as $side ) {
				$value = self::length( $band[ $tier ][ $side ] ?? null );
				if ( '' === $value ) {
					continue;
				}
				if ( in_array( $side, array( 'left', 'right' ), true ) ) {
					$sides[] = array(
						'tier'   => $tier,
						'side'   => $side,
						'value'  => $value,
						'to'     => 'dropped',
						'result' => '',
					);
					continue;
				}
				if ( self::is_zero( $value ) ) {
					continue;
				}
				$edge = self::inherited( $border, $index, $side );
				if ( $tall || ( $styled && '' !== $edge && ! self::is_zero( $edge ) ) ) {
					$result                    = self::sum( self::inherited( $padding, $index, $side ), $value );
					$padding[ $tier ][ $side ] = $result;
					$to                        = 'padding';
				} else {
					$result                   = self::larger( self::inherited( $margin, $index, $side ), $value );
					$margin[ $tier ][ $side ] = $result;
					$to                       = 'margin';
				}
				$sides[] = array(
					'tier'   => $tier,
					'side'   => $side,
					'value'  => $value,
					'to'     => $to,
					'result' => $result,
				);
			}
		}
		foreach ( array( 'padding' => $padding, 'margin' => $margin ) as $name => $tiers ) {
			if ( array() !== $tiers ) {
				$ordered = array();
				foreach ( self::TIERS as $tier ) {
					if ( isset( $tiers[ $tier ] ) ) {
						$ordered[ $tier ] = $tiers[ $tier ];
					}
				}
				$attrs[ $name ] = $ordered;
			}
		}
		return array(
			'attrs' => $attrs,
			'sides' => $sides,
			'kept'  => false,
		);
	}

	/**
	 * Whether a stored length or tier object of lengths sets any value.
	 *
	 * @param mixed $value Stored attribute value.
	 * @return bool
	 */
	private static function has_length( $value ): bool {
		if ( is_array( $value ) ) {
			foreach ( $value as $one ) {
				if ( self::has_length( $one ) ) {
					return true;
				}
			}
			return false;
		}
		$length = self::length( $value );
		return '' !== $length && ! self::is_zero( $length );
	}

	/**
	 * Two collapsing margins leave the larger: a zero or absent side gives way, two lengths become `max()`.
	 *
	 * @param string $own  The block's margin on that side.
	 * @param string $band The band's margin on that side.
	 * @return string
	 */
	private static function larger( string $own, string $band ): string {
		if ( '' === $own || self::is_zero( $own ) || $own === $band ) {
			return $band;
		}
		return 'max(' . $own . ', ' . $band . ')';
	}

	/**
	 * A stored side as a length string, or '' when it holds none.
	 *
	 * @param mixed $value Stored side value.
	 * @return string
	 */
	private static function length( $value ): string {
		return is_string( $value ) ? trim( $value ) : ( is_int( $value ) || is_float( $value ) ? (string) $value : '' );
	}

	/**
	 * The side a tier paints: its own value, else the nearest larger tier's (the tiers cascade from desktop down).
	 *
	 * @param array<string,array<string,mixed>> $tiers Boxes by tier.
	 * @param int                               $index Position of the tier in TIERS.
	 * @param string                            $side  Side name.
	 * @return string
	 */
	private static function inherited( array $tiers, int $index, string $side ): string {
		for ( $i = $index; $i >= 0; $i-- ) {
			$value = self::length( $tiers[ self::TIERS[ $i ] ][ $side ] ?? null );
			if ( '' !== $value ) {
				return $value;
			}
		}
		return '';
	}

	/**
	 * Whether a length is zero in any unit.
	 *
	 * @param string $value Length.
	 * @return bool
	 */
	private static function is_zero( string $value ): bool {
		return 1 === preg_match( '/^[-+]?0*\.?0+(?:[a-z%]+)?$/i', $value );
	}

	/**
	 * The space two stacked paddings leave on one side: the block's own padding sat outside the band, the band's
	 * inside it, so both painted. A zero or absent side adds nothing; two lengths add up in `calc()`.
	 *
	 * @param string $own  The block's padding on that side.
	 * @param string $band The band's padding on that side.
	 * @return string
	 */
	private static function sum( string $own, string $band ): string {
		if ( '' === $own || ( self::is_zero( $own ) && '' !== $band ) ) {
			return $band;
		}
		if ( '' === $band || self::is_zero( $band ) ) {
			return $own;
		}
		return 'calc(' . $own . ' + ' . $band . ')';
	}

	/**
	 * Fold every block of one post's content.
	 *
	 * @param string $content The stored `post_content`.
	 * @return array{content:string,changed:bool,changes:array<int,array<string,mixed>>,margins:array<int,array<string,mixed>>,skipped?:string}
	 *         One `changes` row per folded block: path, block, conflicts. One `margins` row per block that still sets a
	 *         `contentBandMargin` side: path, block, sides. When the block comments in the text do not line up with the parsed blocks
	 *         nothing is changed, `changes` is empty and `skipped` names the reason.
	 */
	public function migrate_content( string $content ): array {
		$unchanged = array(
			'content' => $content,
			'changed' => false,
			'changes' => array(),
			'margins' => array(),
		);
		if ( false === strpos( $content, self::BAND_ATTRIBUTE ) && false === strpos( $content, self::MARGIN_ATTRIBUTE ) ) {
			return $unchanged;
		}
		$blocks = parse_blocks( $content );
		$run    = array(
			'seq'     => 0,
			'patches' => array(),
			'changes' => array(),
			'margins' => array(),
		);
		$this->walk( $blocks, '', $run );
		$unchanged['margins'] = $run['margins'];
		if ( array() === $run['changes'] ) {
			return $unchanged;
		}
		$patched = self::patch_comments( $content, $run['patches'], $run['seq'] );
		if ( null === $patched ) {
			return array_merge( $unchanged, array( 'skipped' => 'its block comments do not line up with the parsed blocks' ) );
		}
		if ( $patched === $content ) {
			return $unchanged;
		}
		return array(
			'content' => $patched,
			'changed' => true,
			'changes' => $run['changes'],
			'margins' => $run['margins'],
		);
	}

	/**
	 * Walk the parsed blocks in document order, numbering the named ones.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param string                         $path   Path of the parent, for the report.
	 * @param array<string,mixed>            $run    Run state (seq, patches, changes), by reference.
	 */
	private function walk( array $blocks, string $path, array &$run ): void {
		foreach ( $blocks as $index => $block ) {
			$here = '' === $path ? (string) $index : $path . '.' . $index;
			if ( ! empty( $block['blockName'] ) && is_string( $block['blockName'] ) ) {
				$seq   = $run['seq']++;
				$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
				$out    = self::fold( $attrs );
				$folded = null !== $out ? $out['attrs'] : $attrs;
				$margin = self::fold_margin( $folded );
				if ( null !== $margin && array() !== $margin['sides'] ) {
					$run['margins'][] = array(
						'path'  => $here,
						'block' => $block['blockName'],
						'sides' => $margin['sides'],
					);
				}
				$margin_folded = null !== $margin && ! $margin['kept'];
				if ( null !== $out || $margin_folded ) {
					$run['patches'][ $seq ] = $margin_folded ? $margin['attrs'] : $folded;
					$run['changes'][]       = array(
						'path'      => $here,
						'block'     => $block['blockName'],
						'conflicts' => null !== $out ? $out['conflicts'] : array(),
					);
				}
			}
			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$this->walk( $block['innerBlocks'], $here, $run );
			}
		}
	}

	/**
	 * Replace the attribute JSON of the folded blocks' opening comments.
	 *
	 * @param string                         $content Original text.
	 * @param array<int,array<string,mixed>> $patches New attributes by document-order block number.
	 * @param int                            $total   Number of named blocks the parser found.
	 * @return string|null Null when the comment count differs from the parsed block count.
	 */
	private static function patch_comments( string $content, array $patches, int $total ): ?string {
		$count  = 0;
		$result = preg_replace_callback(
			'/<!--\s+wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)(\s+\{.*?\})?(\s*\/)?\s*-->/s',
			static function ( array $m ) use ( &$count, $patches ): string {
				$i = $count++;
				if ( ! isset( $patches[ $i ] ) ) {
					return $m[0];
				}
				$attrs = array() === $patches[ $i ] ? '' : ' ' . serialize_block_attributes( $patches[ $i ] );
				return '<!-- wp:' . $m[1] . $attrs . ( empty( $m[3] ) ? ' -->' : ' /-->' );
			},
			$content
		);
		return null === $result || $count !== $total ? null : $result;
	}
}
