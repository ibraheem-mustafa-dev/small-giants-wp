<?php
/**
 * Test helper: the border declarations a block of CSS prints, as a sorted list of `[media ]property:value`.
 *
 * Used by the border tests that run a writer in a child process. It reads every rule (media rules included) and keeps the
 * declarations whose property starts with `border` (not `border-spacing`, a table's gap), plus `overflow`. A single-value `border-width` and a single-value
 * `border-radius` are written out as their four sides and four corners, so the shorthand and longhand spellings of one
 * border compare equal: what the element paints is what is compared, not the CSS text.
 *
 * @package SGS\Blocks\Tests
 */

/**
 * The rules of a CSS string as [ media, selector, body ] (a media rule's inner rules carry its prelude).
 *
 * @param string $css   CSS text.
 * @param string $media The enclosing media prelude.
 * @return array<int, array{0: string, 1: string, 2: string}>
 */
function sgs_test_css_rules( string $css, string $media = '' ): array {
	$out = array();
	$i   = 0;
	$n   = strlen( $css );
	while ( $i < $n ) {
		$open = strpos( $css, '{', $i );
		if ( false === $open ) {
			break;
		}
		$head = trim( substr( $css, $i, $open - $i ) );
		if ( 0 === strpos( $head, '@media' ) ) {
			$depth = 1;
			$j     = $open + 1;
			while ( $j < $n && $depth > 0 ) {
				if ( '{' === $css[ $j ] ) {
					++$depth;
				} elseif ( '}' === $css[ $j ] ) {
					--$depth;
				}
				++$j;
			}
			$out = array_merge( $out, sgs_test_css_rules( substr( $css, $open + 1, $j - $open - 2 ), $head ) );
			$i   = $j;
			continue;
		}
		$close = strpos( $css, '}', $open );
		$out[] = array( $media, $head, trim( substr( $css, $open + 1, $close - $open - 1 ) ) );
		$i     = $close + 1;
	}
	return $out;
}

/**
 * The border declarations of some CSS.
 *
 * @param string   $css  CSS text.
 * @param string[] $keep Add 'hover' to keep the declarations of hover and focus rules (dropped by default); 'only-hover'
 *                       keeps only those.
 * @return string[] Sorted, unique `[media ]property:value`.
 */
function sgs_test_border_decls( string $css, array $keep = array() ): array {
	$corners = array( 'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius' );
	$set     = array();
	foreach ( sgs_test_css_rules( $css ) as list( $media, $selector, $body ) ) {
		$is_state = false !== strpos( $selector, ':hover' ) || false !== strpos( $selector, ':focus' );
		if ( $is_state && ! in_array( 'hover', $keep, true ) && ! in_array( 'only-hover', $keep, true ) ) {
			continue;
		}
		if ( ! $is_state && in_array( 'only-hover', $keep, true ) ) {
			continue;
		}
		$prefix = '' === $media ? '' : $media . ' ';
		foreach ( array_filter( array_map( 'trim', explode( ';', $body ) ) ) as $decl ) {
			$colon    = strpos( $decl, ':' );
			$property = trim( substr( $decl, 0, $colon ) );
			$value    = trim( substr( $decl, $colon + 1 ) );
			if ( ( 0 !== strpos( $property, 'border' ) || 'border-spacing' === $property ) && 'overflow' !== $property ) {
				continue;
			}
			if ( 'border-width' === $property && false === strpos( $value, ' ' ) ) {
				$value = implode( ' ', array_fill( 0, 4, $value ) );
			}
			if ( 'border-radius' === $property && false === strpos( $value, ' ' ) ) {
				foreach ( $corners as $corner ) {
					$set[] = $prefix . $corner . ':' . $value;
				}
				continue;
			}
			$set[] = $prefix . $property . ':' . $value;
		}
	}
	sort( $set );
	return array_values( array_unique( $set ) );
}
