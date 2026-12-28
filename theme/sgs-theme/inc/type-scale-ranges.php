<?php
/**
 * The client's own type sizes at the tablet and mobile tiers.
 *
 * `assets/css/type-scale.css` steps the display presets down at those tiers. A client preset whose size is fluid (a
 * viewport-unit length, or a `clamp()`, `min()`, `max()` or `calc()` that uses a viewport or container unit) already
 * scales with the screen, so its value is restored after that stylesheet; a fixed size is handed to the stylesheet, so
 * no step is larger than the size the client set. Heading sizes the client sets per device
 * (`settings.custom.headingSizes`) are printed here, WordPress having no per-device size for a heading element.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Whether a preset size is a range to keep: any `clamp()`, a bare viewport-unit length, or a `min()`, `max()` or
 * `calc()` call with a viewport or container unit in it. A value carrying a comment marker or unbalanced parentheses
 * is never kept.
 *
 * @param string $size Preset size.
 * @return bool True when the size scales with the viewport or container.
 */
function is_fluid_size( string $size ): bool {
	if ( str_contains( $size, '/*' ) || str_contains( $size, '*/' ) ) {
		return false;
	}
	$unit = '(?:vmin|vmax|svw|lvw|dvw|cqw|cqi|vw|vh|vi|vb)(?![a-z])';
	if ( 1 === preg_match( '/^-?[0-9]*\.?[0-9]+' . $unit . '$/i', $size ) ) {
		return true;
	}
	if ( 1 !== preg_match( '/^(clamp|min|max|calc)(\((?:[0-9a-z.,+\-*\/% ]|(?2))*\))$/i', $size, $match ) ) {
		return false;
	}
	// A draft's clamp() is kept as written whatever its units; min(), max() and calc() count only with a fluid unit.
	return 'clamp' === strtolower( $match[1] ) || 1 === preg_match( '/[0-9.]' . $unit . '/i', $size );
}

/**
 * The CSS for the client's ranges, fixed preset sizes and per-device heading sizes, or an empty string when it has none.
 *
 * @return string CSS.
 */
function type_scale_ranges_css(): string {
	$origins = wp_get_global_settings( array( 'typography', 'fontSizes' ) );
	$sizes   = array();
	foreach ( array( 'default', 'theme', 'custom' ) as $origin ) {
		foreach ( (array) ( $origins[ $origin ] ?? array() ) as $preset ) {
			if ( isset( $preset['slug'], $preset['size'] ) ) {
				$sizes[ $preset['slug'] ] = (string) $preset['size'];
			}
		}
	}

	if ( ! class_exists( '\SGS_Breakpoints' ) ) {
		return '';
	}

	$css   = '';
	$fixed = '';
	foreach ( array( 'x-large', 'xx-large', 'hero' ) as $slug ) {
		$size = $sizes[ $slug ] ?? '';
		if ( is_fluid_size( $size ) ) {
			$css .= \SGS_Breakpoints::media( 'tablet' ) . "{:root:root{--wp--preset--font-size--{$slug}:{$size};}}";
		} elseif ( 1 === preg_match( '/^[0-9]*\.?[0-9]+(?:px|rem|em)$/', $size ) ) {
			$fixed .= "--sgs-type-size-{$slug}:{$size};";
		}
	}
	if ( '' !== $fixed ) {
		$css = ":root{{$fixed}}" . $css;
	}
	return $css . heading_device_sizes_css();
}

/**
 * The heading sizes the client sets per device, each inside that tier's media query. `html h1` beats the global
 * styles' own `h1` rule and still loses to any class.
 *
 * @return string CSS.
 */
function heading_device_sizes_css(): string {
	$headings = global_custom_setting( 'headingSizes' );
	$headings = is_array( $headings ) ? $headings : array();

	$css = '';
	foreach ( array( 'tablet', 'mobile' ) as $tier ) {
		$rules = '';
		foreach ( array( 'h1', 'h2', 'h3', 'h4', 'h5', 'h6' ) as $level ) {
			$size = (string) ( $headings[ $level ][ $tier ] ?? '' );
			if ( 1 === preg_match( '/^[0-9a-z.,%()+\-*\/ ]+$/i', $size ) ) {
				$rules .= "html {$level}{font-size:{$size};}";
			}
		}
		if ( '' !== $rules ) {
			$css .= \SGS_Breakpoints::media( $tier ) . '{' . $rules . '}';
		}
	}
	return $css;
}

/**
 * Give the editor canvas the same sizes: it loads `type-scale.css` but not the front end's inline styles.
 *
 * @param array $settings Editor settings.
 * @return array Editor settings.
 */
function type_scale_ranges_in_editor( array $settings ): array {
	$css = type_scale_ranges_css();
	if ( '' !== $css ) {
		$settings['styles'][] = array( 'css' => $css );
	}
	return $settings;
}
add_filter( 'block_editor_settings_all', __NAMESPACE__ . '\type_scale_ranges_in_editor', 30 );
