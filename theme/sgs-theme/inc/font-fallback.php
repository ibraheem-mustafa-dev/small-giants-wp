<?php
/**
 * Size-matched fallback faces and first-paint font preloads.
 *
 * While a web font loads the browser paints in a system font whose glyphs are a different width,
 * so headings reflow when the font arrives. For every theme.json font family that has a face file
 * listed in assets/fonts/fallback-metrics.json (generated from the woff2 files by
 * plugins/sgs-blocks/scripts/compute-font-fallback-metrics.py) this prints an `@font-face` rule
 * named "<Family> Fallback" over a local system font with `size-adjust` and the ascent, descent
 * and line-gap overrides, and appends that name to the family's stack right after the web font.
 * The fallback therefore occupies the same box as the web font. It stands in for letters, digits, punctuation and currency only
 * (FONT_FALLBACK_RANGE): a symbol the web font lacks, such as an arrow, comes from the next font of the stack. Families whose files are not in
 * the metrics file (for example fonts downloaded into uploads) are left untouched.
 *
 * Preloads: the heading font file the h1 paints with, and the body font file, resolved from the
 * active global styles (one file when both use the same face).
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/** The characters a fallback face may draw: Latin letters and accents, digits, general punctuation and currency signs. */
const FONT_FALLBACK_RANGE = 'U+0-24F,U+2C6-2DD,U+1E00-1EFF,U+2000-206F,U+20A0-20CF';

/**
 * Metrics file contents.
 *
 * @return array{bases:array<string,array<string,mixed>>,fonts:array<string,array<string,mixed>>}
 */
function font_fallback_metrics(): array {
	static $data = null;
	if ( null !== $data ) {
		return $data;
	}
	$data = array(
		'bases' => array(),
		'fonts' => array(),
	);
	$path = get_theme_file_path( 'assets/fonts/fallback-metrics.json' );
	if ( ! is_readable( $path ) ) {
		return $data;
	}
	$decoded = json_decode( (string) file_get_contents( $path ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
	if ( is_array( $decoded ) && isset( $decoded['bases'], $decoded['fonts'] ) ) {
		$data = $decoded;
	}
	return $data;
}

/**
 * Path of a font file relative to assets/fonts/, from a theme.json face `src` (file:./ path or URL).
 *
 * @param string $src Face source.
 * @return string Relative path, or '' when the source is not under assets/fonts/.
 */
function font_fallback_relative_path( string $src ): string {
	if ( preg_match( '#assets/fonts/(.+?\.woff2)(?:\?.*)?$#i', $src, $m ) ) {
		return $m[1];
	}
	return '';
}

/**
 * The first face of a family entry that has computed metrics.
 *
 * @param array<string,mixed> $family Font family entry.
 * @return array{face:array<string,mixed>,path:string}|null
 */
function font_fallback_first_face( array $family ): ?array {
	$fonts = font_fallback_metrics()['fonts'];
	foreach ( (array) ( $family['fontFace'] ?? array() ) as $face ) {
		foreach ( (array) ( is_array( $face ) ? ( $face['src'] ?? array() ) : array() ) as $src ) {
			$rel = is_string( $src ) ? font_fallback_relative_path( $src ) : '';
			if ( '' !== $rel && isset( $fonts[ $rel ] ) ) {
				return array(
					'face' => $face,
					'path' => $rel,
				);
			}
		}
	}
	return null;
}

/**
 * Split a CSS font stack into its first family name and its generic family.
 *
 * @param string $stack Font stack.
 * @return array{0:string,1:string} Primary family (unquoted) and generic keyword ('' when none).
 */
function font_fallback_split_stack( string $stack ): array {
	$parts   = array_map( 'trim', explode( ',', $stack ) );
	$primary = trim( (string) ( $parts[0] ?? '' ), " \t\"'" );
	$generic = '';
	foreach ( array_reverse( $parts ) as $part ) {
		if ( in_array( $part, array( 'serif', 'sans-serif' ), true ) ) {
			$generic = $part;
			break;
		}
	}
	return array( $primary, $generic );
}

/**
 * Whether a base and a web-font metrics entry carry every number the fallback rule divides by or prints.
 * A missing or zero value skips that family's fallback rather than dividing by zero.
 *
 * @param array<string,mixed> $base Base (system) font metrics.
 * @param array<string,mixed> $web  Web font metrics.
 * @return bool
 */
function font_fallback_metrics_usable( array $base, array $web ): bool {
	foreach ( array( 'avgWidth' ) as $key ) {
		if ( ! isset( $base[ $key ] ) || ! is_numeric( $base[ $key ] ) || (float) $base[ $key ] <= 0 ) {
			return false;
		}
	}
	foreach ( array( 'avgWidth', 'unitsPerEm' ) as $key ) {
		if ( ! isset( $web[ $key ] ) || ! is_numeric( $web[ $key ] ) || (float) $web[ $key ] <= 0 ) {
			return false;
		}
	}
	foreach ( array( 'ascender', 'descender', 'lineGap' ) as $key ) {
		if ( ! isset( $web[ $key ] ) || ! is_numeric( $web[ $key ] ) ) {
			return false;
		}
	}
	return isset( $base['local'] ) && is_string( $base['local'] ) && '' !== $base['local'];
}

/**
 * Fallback rule data for one family entry.
 *
 * @param array<string,mixed> $family Font family entry.
 * @return array<string,string>|null primary, name and css, or null when no fallback applies.
 */
function font_fallback_for_family( array $family ): ?array {
	$stack                     = (string) ( $family['fontFamily'] ?? '' );
	list( $primary, $generic ) = font_fallback_split_stack( $stack );
	$found                     = font_fallback_first_face( $family );
	$data                      = font_fallback_metrics();
	if ( '' === $primary || null === $found ) {
		return null;
	}
	// A stack without a generic keyword is treated as sans.
	$base = $data['bases'][ '' === $generic ? 'sans-serif' : $generic ] ?? null;
	$web  = $data['fonts'][ $found['path'] ] ?? null;
	if ( ! is_array( $base ) || ! is_array( $web ) || ! font_fallback_metrics_usable( $base, $web ) ) {
		return null;
	}
	$scale  = (float) $web['avgWidth'] / (float) $base['avgWidth'];
	$upm    = (float) $web['unitsPerEm'];
	$name   = $primary . ' Fallback';
	$weight = isset( $found['face']['fontWeight'] ) ? (string) preg_replace( '/[^0-9 ]/', '', (string) $found['face']['fontWeight'] ) : '';
	$css    = sprintf(
		'@font-face{font-family:"%1$s";src:local("%2$s");%3$sascent-override:%4$s%%;descent-override:%5$s%%;line-gap-override:%6$s%%;size-adjust:%7$s%%;unicode-range:%8$s;}',
		$name,
		$base['local'],
		'' !== $weight ? 'font-weight:' . $weight . ';' : '',
		round( (float) $web['ascender'] / $upm / $scale * 100, 2 ),
		round( abs( (float) $web['descender'] ) / $upm / $scale * 100, 2 ),
		round( (float) $web['lineGap'] / $upm / $scale * 100, 2 ),
		round( $scale * 100, 2 ),
		FONT_FALLBACK_RANGE
	);
	return array(
		'primary' => $primary,
		'name'    => $name,
		'css'     => $css,
	);
}

/**
 * All font family entries of the merged theme.json settings.
 *
 * @return array<int,array<string,mixed>>
 */
function font_fallback_families(): array {
	$groups = wp_get_global_settings( array( 'typography', 'fontFamilies' ) );
	$all    = array();
	foreach ( (array) $groups as $group ) {
		foreach ( (array) $group as $family ) {
			if ( is_array( $family ) ) {
				$all[] = $family;
			}
		}
	}
	return $all;
}

/**
 * Print the fallback @font-face rules (one per web font family).
 */
function print_font_fallback_css(): void {
	$seen = array();
	$css  = '';
	foreach ( font_fallback_families() as $family ) {
		$rule = font_fallback_for_family( $family );
		if ( null === $rule || isset( $seen[ $rule['name'] ] ) ) {
			continue;
		}
		$seen[ $rule['name'] ] = true;
		$css                  .= $rule['css'];
	}
	if ( '' !== $css ) {
		echo '<style id="sgs-font-fallback">' . $css . '</style>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built from numbers and quoted family names from the theme data.
	}
}
add_action( 'wp_head', __NAMESPACE__ . '\print_font_fallback_css', 2 );

/**
 * Insert each family's fallback name right after the web font in its stack.
 *
 * @param \WP_Theme_JSON_Data $theme_json Theme JSON data.
 * @return \WP_Theme_JSON_Data
 */
function font_fallback_filter_stacks( $theme_json ) {
	$data     = $theme_json->get_data();
	$families = $data['settings']['typography']['fontFamilies'] ?? null;
	if ( ! is_array( $families ) ) {
		return $theme_json;
	}
	// Theme-origin entries sit in a flat list; other origins nest one level down.
	$changed = false;
	foreach ( $families as $key => $family ) {
		if ( ! is_array( $family ) || ! isset( $family['fontFamily'] ) ) {
			continue;
		}
		$rule = font_fallback_for_family( $family );
		if ( null === $rule || false !== strpos( (string) $family['fontFamily'], $rule['name'] ) ) {
			continue;
		}
		$parts = array_map( 'trim', explode( ',', (string) $family['fontFamily'] ) );
		array_splice( $parts, 1, 0, '"' . $rule['name'] . '"' );
		$families[ $key ]['fontFamily'] = implode( ', ', $parts );
		$changed                        = true;
	}
	if ( ! $changed ) {
		return $theme_json;
	}
	return $theme_json->update_with(
		array(
			'version'  => $data['version'] ?? 3,
			'settings' => array( 'typography' => array( 'fontFamilies' => $families ) ),
		)
	);
}
add_filter( 'wp_theme_json_data_theme', __NAMESPACE__ . '\font_fallback_filter_stacks', 30 );

/**
 * Preset variable overrides that give every font preset its family's size-matched fallback.
 *
 * The stack filter above sees only theme-origin entries that carry their own face files. A role preset that only
 * names a font (`body`: `Inter, sans-serif`) and a family saved in the site's own global styles (the custom origin)
 * keep a stack without the fallback, so their text reflows when the web font arrives. This works from the merged
 * settings instead: the fallback rules come from every entry with a face that has metrics, keyed by the font's name,
 * and each preset whose first font has a rule and whose stack lacks it is declared again with the fallback inserted
 * after that font. Origins are read in WordPress's order, so the stack given the fallback is the one that wins in
 * the global styles.
 *
 * @param array<string,mixed> $groups `typography.fontFamilies` of the merged settings, keyed by origin.
 * @return string `:root{…}` rule, or '' when no preset needs one.
 */
function font_fallback_preset_overrides( array $groups ): string {
	$ordered = array();
	foreach ( array( 'default', 'blocks', 'theme', 'custom' ) as $origin ) {
		foreach ( (array) ( $groups[ $origin ] ?? array() ) as $family ) {
			if ( is_array( $family ) ) {
				$ordered[] = $family;
			}
		}
	}
	$rules = array();
	foreach ( $ordered as $family ) {
		$rule = font_fallback_for_family( $family );
		if ( null !== $rule && ! isset( $rules[ strtolower( $rule['primary'] ) ] ) ) {
			$rules[ strtolower( $rule['primary'] ) ] = $rule;
		}
	}
	if ( array() === $rules ) {
		return '';
	}
	$decls = array();
	foreach ( $ordered as $family ) {
		$slug  = font_fallback_kebab( (string) ( $family['slug'] ?? '' ) );
		$stack = trim( (string) preg_replace( '/[;{}<>\\\\]/', '', (string) ( $family['fontFamily'] ?? '' ) ) );
		if ( '' === $slug || '' === $stack ) {
			continue;
		}
		list( $primary ) = font_fallback_split_stack( $stack );
		$rule            = $rules[ strtolower( $primary ) ] ?? null;
		if ( null === $rule || false !== strpos( $stack, $rule['name'] ) ) {
			unset( $decls[ $slug ] ); // This origin's stack wins and needs no override.
			continue;
		}
		$parts = array_map( 'trim', explode( ',', $stack ) );
		array_splice( $parts, 1, 0, '"' . $rule['name'] . '"' );
		$decls[ $slug ] = '--wp--preset--font-family--' . $slug . ':' . implode( ', ', $parts );
	}
	return array() === $decls ? '' : ':root{' . implode( ';', $decls ) . '}';
}

/**
 * A preset slug as WordPress names its custom property (`_wp_to_kebab_case`: `bodyFont` and `heading2` become
 * `body-font` and `heading-2`), so an override lands on the variable the global styles print.
 *
 * @param string $slug Preset slug.
 * @return string
 */
function font_fallback_kebab( string $slug ): string {
	if ( function_exists( '_wp_to_kebab_case' ) ) {
		return (string) _wp_to_kebab_case( $slug );
	}
	$slug = (string) preg_replace( '/([a-z])([A-Z0-9])|([0-9])([A-Za-z])/', '$1$3-$2$4', $slug );
	return trim( strtolower( (string) preg_replace( '/[^A-Za-z0-9]+/', '-', $slug ) ), '-' );
}

/**
 * Attach the preset overrides after the global styles, so they win by source order at the same specificity.
 */
function enqueue_font_fallback_preset_overrides(): void {
	if ( ! wp_style_is( 'global-styles', 'registered' ) ) {
		return;
	}
	$css = font_fallback_preset_overrides( (array) wp_get_global_settings( array( 'typography', 'fontFamilies' ) ) );
	if ( '' !== $css ) {
		wp_add_inline_style( 'global-styles', $css );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\enqueue_font_fallback_preset_overrides', 20 );

/**
 * Font preset slug a global-styles font-family value points at.
 *
 * @param mixed $value Style value (`var:preset|font-family|x` or `var(--wp--preset--font-family--x)`).
 * @return string Slug, or ''.
 */
function font_fallback_slug( $value ): string {
	if ( is_string( $value ) && preg_match( '/font-family(?:\||--)([a-z0-9-]+)/i', $value, $m ) ) {
		return $m[1];
	}
	return '';
}

/**
 * The woff2 file to preload for a family: the first face with computed metrics (a theme file), else the first woff2
 * face the family lists (a theme file or a URL such as one in uploads). Metrics are needed only for the fallback rule.
 *
 * @param array<string,mixed> $family Font family entry.
 * @return string URL, or '' when the family lists no woff2 file.
 */
function font_fallback_preload_url( array $family ): string {
	$found = font_fallback_first_face( $family );
	if ( null !== $found ) {
		return get_theme_file_uri( 'assets/fonts/' . $found['path'] );
	}
	foreach ( (array) ( $family['fontFace'] ?? array() ) as $face ) {
		foreach ( (array) ( is_array( $face ) ? ( $face['src'] ?? array() ) : array() ) as $src ) {
			if ( ! is_string( $src ) || 1 !== preg_match( '#\.woff2(?:\?.*)?$#i', $src ) ) {
				continue;
			}
			if ( 0 === strpos( $src, 'file:./' ) ) {
				return get_theme_file_uri( substr( $src, 7 ) );
			}
			if ( 1 === preg_match( '#^(?:https?:)?//#i', $src ) ) {
				return $src;
			}
		}
	}
	return '';
}

/**
 * How many font files the first-paint preload may name: each preloaded file competes with the lead image for the
 * connection, so only the first screen's fonts are preloaded and never more than this.
 */
const FIRST_PAINT_FONT_LIMIT = 4;

/**
 * Preload the font files the page's first screen paints with: the h1 font and the body font, then every other font
 * preset a block above the fold names (the `sgs_first_paint_font_slugs` filter; sgs-blocks fills it from
 * `includes/class-sgs-first-paint-fonts.php::Sgs_First_Paint_Fonts`), at most `FIRST_PAINT_FONT_LIMIT` files so the
 * fonts never crowd out the lead image.
 */
function preload_first_paint_fonts(): void {
	$styles  = wp_get_global_styles();
	$slugs   = array(
		font_fallback_slug( $styles['elements']['h1']['typography']['fontFamily'] ?? ( $styles['elements']['heading']['typography']['fontFamily'] ?? '' ) ),
		font_fallback_slug( $styles['typography']['fontFamily'] ?? '' ),
	);
	/**
	 * Filters the font preset slugs the first screen paints with. The h1 and body slugs come first; a plugin appends
	 * the presets its blocks above the fold name.
	 *
	 * @param array<int,string> $slugs Font preset slugs, most important first.
	 */
	$slugs   = (array) apply_filters( 'sgs_first_paint_font_slugs', $slugs );
	$by_slug = array();
	$by_name = array();
	foreach ( font_fallback_families() as $family ) {
		if ( isset( $family['slug'] ) ) {
			$by_slug[ $family['slug'] ] = $family;
		}
		// A family that lists a woff2 file answers for its own name, so a role preset that only names it (`display`
		// naming "Fraunces") preloads that file too.
		list( $primary ) = font_fallback_split_stack( (string) ( $family['fontFamily'] ?? '' ) );
		if ( '' !== $primary && ! isset( $by_name[ strtolower( $primary ) ] ) && '' !== font_fallback_preload_url( $family ) ) {
			$by_name[ strtolower( $primary ) ] = $family;
		}
	}
	$done = array();
	foreach ( $slugs as $slug ) {
		$family = '' !== $slug && isset( $by_slug[ $slug ] ) ? $by_slug[ $slug ] : null;
		$url    = null !== $family ? font_fallback_preload_url( $family ) : '';
		if ( '' === $url && null !== $family ) {
			list( $primary ) = font_fallback_split_stack( (string) ( $family['fontFamily'] ?? '' ) );
			$url             = isset( $by_name[ strtolower( $primary ) ] ) ? font_fallback_preload_url( $by_name[ strtolower( $primary ) ] ) : '';
		}
		if ( '' === $url || isset( $done[ $url ] ) ) {
			continue;
		}
		if ( count( $done ) >= FIRST_PAINT_FONT_LIMIT ) {
			break;
		}
		$done[ $url ] = true;
		printf(
			'<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' . "
",
			esc_url( $url )
		);
	}
}
add_action( 'wp_head', __NAMESPACE__ . '\preload_first_paint_fonts', 1 );
