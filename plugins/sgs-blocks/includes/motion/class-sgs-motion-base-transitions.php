<?php
/**
 * The `transition` entries a block's own stylesheet holds on a motion part, which the emitter's scoped `transition`
 * would otherwise replace.
 *
 * A hover state writes one scoped `transition` list (the movement owners and the paint properties). A declaration on
 * the part's id selector beats the block stylesheet's own `transition`, so every entry the stylesheet listed that the
 * emitter does not (`transform`, `translate`, `opacity` on a button) stops easing and the lift or press snaps. The
 * emitter appends these entries to its list (`Sgs_Motion_Emitter::emit`), so the stylesheet's timing keeps applying to
 * them while the emitter's paint entries keep the hover timing the client chose.
 *
 * The table is generated from the stylesheets (`scripts/generate-motion-base-transitions.py --write` writes
 * `includes/motion/data/base-transitions.json`; the `--check` gate fails while the file differs), so a block's part is
 * covered the moment its style.css transitions `transform`, `translate` or `opacity` on it.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks\Motion;

defined( 'ABSPATH' ) || exit;

/**
 * Class Sgs_Motion_Base_Transitions
 */
final class Sgs_Motion_Base_Transitions {

	/** The generated data file. */
	const DATA_FILE = __DIR__ . '/data/base-transitions.json';

	/**
	 * Block name => motion part key => the `property duration easing` entries the stylesheet holds on that part.
	 *
	 * @return array<string,array<string,array<int,string>>>
	 */
	private static function table(): array {
		static $table = null;
		if ( null === $table ) {
			$decoded = json_decode( (string) file_get_contents( self::DATA_FILE ), true );
			$table   = is_array( $decoded ) ? $decoded : array();
		}
		return $table;
	}

	/** The generated table of inner elements that paint their own hover. */
	const HOVER_FILE = __DIR__ . '/data/hover-paint-parts.json';

	/**
	 * The `transition` lists for the inner elements that paint their own hover, under a root whose hover state holds the timing.
	 *
	 * A block whose hover paint sits on an element inside it (a button in the block's wrapper) is eased by the root's list only
	 * on the root, so that paint would snap. Each such element whose hover paint this instance sets takes the root's entry for
	 * each painted property its stylesheet does not transition itself, after its stylesheet's own entries.
	 *
	 * @param string                          $block      Block name.
	 * @param array<string,mixed>             $attributes The block's stored attributes.
	 * @param array<string,array<int,string>> $trans      The root's `transition` entries per device.
	 * @param array<int,string>               $own        Motion parts with a hover state of their own, which write their own list.
	 * @return array<string,array<string,string>> Element selector => device => `transition` value.
	 */
	public static function inner_paint( string $block, array $attributes, array $trans, array $own = array() ): array {
		static $table = null;
		if ( null === $table ) {
			$decoded = json_decode( (string) file_get_contents( self::HOVER_FILE ), true );
			$table   = is_array( $decoded ) ? $decoded : array();
		}
		$out = array();
		foreach ( $table[ $block ] ?? array() as $part => $spec ) {
			if ( in_array( (string) $part, $own, true ) ) {
				continue;
			}
			$painted = array();
			foreach ( $spec['attrs'] as $name => $paint ) {
				$value = $attributes[ $name ] ?? null;
				if ( $paint['always'] || ( null !== $value && '' !== $value && array() !== $value ) ) {
					$painted[ $paint['property'] ] = true;
				}
			}
			$held = array_map( static fn( $entry ): string => (string) strtok( (string) $entry, ' ' ), $spec['entries'] );
			if ( array() === $painted || in_array( 'all', $held, true ) ) {
				continue;
			}
			$painted = array_diff_key( $painted, array_flip( $held ) );
			foreach ( $trans as $tier => $entries ) {
				$added = array_values( array_filter( $entries, static fn( $entry ): bool => isset( $painted[ (string) strtok( (string) $entry, ' ' ) ] ) ) );
				if ( array() !== $added ) {
					$out[ $spec['selector'] ][ $tier ] = implode( ', ', array_merge( $spec['entries'], $added ) );
				}
			}
		}
		return $out;
	}

	/** The generated table of the elements inside a motion target that paint its hover settings. */
	const PAINTERS_FILE = __DIR__ . '/data/part-painters.json';

	/**
	 * The `transition` lists for the elements inside a motion target that paint its hover settings, under a hover state that
	 * sets its own timing.
	 *
	 * A part's list sits on the part's element, but the paint and movement its hover settings make can sit on an element
	 * inside it (a nav item's link and label, a pill's pseudo-element ground). Each such element this instance paints takes
	 * the timing the state sets for each painted property, over its stylesheet's entry for it and keeping the others. A
	 * state that sets no timing writes nothing.
	 *
	 * @param string                                                    $block      Block name.
	 * @param string                                                    $target     Motion target (`root` or a part key).
	 * @param array<string,mixed>                                       $attributes The block's stored attributes.
	 * @param array<string,array{paint:?string,shadow:?string,move:?string}> $timings    Per device, the `duration easing` the state sets.
	 * @param array<string,array<string,string>>                        $inner      `inner_paint()`'s lists, which a list here builds on.
	 * @return array<string,array<string,string>> Element selector => device => `transition` value.
	 */
	public static function painters( string $block, string $target, array $attributes, array $timings, array $inner = array() ): array {
		static $table = null;
		if ( null === $table ) {
			$decoded = json_decode( (string) file_get_contents( self::PAINTERS_FILE ), true );
			$table   = is_array( $decoded ) ? $decoded : array();
		}
		$out = array();
		foreach ( $table[ $block ][ $target ] ?? array() as $row ) {
			$painted = array();
			foreach ( $row['attrs'] as $name => $paint ) {
				$value = $attributes[ $name ] ?? null;
				if ( $paint['always'] || ( null !== $value && '' !== $value && array() !== $value ) ) {
					$painted += array_fill_keys( $paint['properties'], true );
				}
			}
			foreach ( $timings as $tier => $set ) {
				$own = array();
				foreach ( array_keys( $painted ) as $property ) {
					$slot   = 'box-shadow' === $property ? 'shadow' : ( in_array( $property, array( 'color', 'background-color', 'border-color' ), true ) ? 'paint' : 'move' );
					$timing = $set[ $slot ] ?? null;
					if ( null !== $timing ) {
						$own[ $property ] = $property . ' ' . $timing;
					}
				}
				if ( array() === $own ) {
					continue;
				}
				$listed = isset( $inner[ $row['selector'] ][ $tier ] ) ? self::split( $inner[ $row['selector'] ][ $tier ], ',' ) : $row['entries'];
				$kept   = array_filter( $listed, static fn( $entry ): bool => ! isset( $own[ (string) strtok( (string) $entry, ' ' ) ] ) );

				$out[ $row['selector'] ][ $tier ] = implode( ', ', array_merge( $kept, array_values( $own ) ) );
			}
		}
		return $out;
	}

	/**
	 * The entries the stylesheet holds on one part of a block.
	 *
	 * A property the element already writes through a motion channel (`translate`, `opacity`: composed from owner custom
	 * properties the emitter transitions) is left out, since a second transition on the composed property would ease
	 * the same movement twice.
	 *
	 * @param string            $block    Block name.
	 * @param string            $target   Motion part key.
	 * @param array<int,string> $channels The channels the element's motion writes.
	 * @return array<int,string> `property duration easing` entries, empty when the block has no row for the part.
	 */
	public static function entries( string $block, string $target, array $channels = array() ): array {
		$entries = self::table()[ $block ][ $target ] ?? array();
		return array_values(
			array_filter(
				array_map( 'strval', $entries ),
				static function ( string $entry ) use ( $channels ): bool {
					return ! in_array( strtok( $entry, ' ' ), $channels, true );
				}
			)
		);
	}

	/**
	 * Put the hover state's own movement timing on the kept entries.
	 *
	 * An entry is `property duration easing`; the emitter's movement owners take the state's duration and easing, so the
	 * stylesheet's entries on the same element take them too, or one lift would run at two speeds. A timing the state
	 * does not set stays the stylesheet's own.
	 *
	 * @param array<int,string>     $entries `property duration easing` entries from `entries()`.
	 * @param array<string,string> $set     The state's own `duration` and/or `easing` CSS values.
	 * @return array<int,string>
	 */
	public static function retime( array $entries, array $set ): array {
		if ( array() === $set ) {
			return $entries;
		}
		return array_map(
			static function ( string $entry ) use ( $set ): string {
				$parts = self::split( $entry );
				if ( count( $parts ) < 3 ) {
					return $entry;
				}
				$parts[1] = $set['duration'] ?? $parts[1];
				$parts[2] = $set['easing'] ?? $parts[2];
				return implode( ' ', $parts );
			},
			$entries
		);
	}

	/**
	 * Split an entry on whitespace (or a list on commas) outside parentheses, so a `var( --x )` or `cubic-bezier()` stays
	 * one token.
	 *
	 * @param string $entry     A transition entry or list.
	 * @param string $separator A space splits an entry into its tokens, a comma a list into its entries.
	 * @return array<int,string>
	 */
	private static function split( string $entry, string $separator = ' ' ): array {
		$parts = array();
		$depth = 0;
		$token = '';
		foreach ( str_split( trim( $entry ) ) as $char ) {
			if ( '(' === $char ) {
				++$depth;
			} elseif ( ')' === $char ) {
				--$depth;
			}
			if ( 0 === $depth && ( $separator === $char || ( ' ' === $separator && "\t" === $char ) ) ) {
				if ( '' !== trim( $token ) ) {
					$parts[] = trim( $token );
					$token   = '';
				}
				continue;
			}
			$token .= $char;
		}
		if ( '' !== trim( $token ) ) {
			$parts[] = trim( $token );
		}
		return $parts;
	}
}
