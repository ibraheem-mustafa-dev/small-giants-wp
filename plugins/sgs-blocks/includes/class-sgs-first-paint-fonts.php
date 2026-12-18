<?php
/**
 * First-paint fonts: the font presets the page's first screen paints with, for the theme's font preload.
 *
 * While the page renders, every block the motion renderer places above the fold (`Sgs_Motion_Fold`: the page's first
 * content sections, or its measured count) is read for the font presets it names: a `has-<slug>-font-family` class, a
 * `--wp--preset--font-family--<slug>` reference in its markup or its own scoped CSS (read at priority 30, before
 * `sgs_lift_block_css` moves that CSS out at 99), and the font family Global Styles give its block type. The theme's
 * `inc/font-fallback.php::preload_first_paint_fonts` reads the list through the `sgs_first_paint_font_slugs` filter and
 * preloads those files after the h1 and body fonts. A block theme renders the template before `wp_head`, so the list is
 * complete when the preload prints. Template parts (the header and the like) are not content sections, so their blocks
 * are not read: their drawers, cart panel and mega panels name fonts that do not paint on arrival.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

use SGS\Blocks\Motion\Sgs_Motion_Renderer;

defined( 'ABSPATH' ) || exit;

/**
 * Collects the font preset slugs named by the blocks above the fold.
 */
final class Sgs_First_Paint_Fonts {

	/**
	 * Slugs seen above the fold on this request, in first-seen order (keys).
	 *
	 * @var array<string,true>
	 */
	private static $slugs = array();

	/**
	 * Global Styles font slug per block type, '' when the type sets none.
	 *
	 * @var array<string,string>
	 */
	private static $type_fonts = array();

	/**
	 * Hook the collector and the filter the theme reads.
	 *
	 * @return void
	 */
	public static function register(): void {
		add_filter( 'render_block', array( self::class, 'note' ), 30, 2 );
		add_filter( 'sgs_first_paint_font_slugs', array( self::class, 'merge' ) );
	}

	/**
	 * Record the font presets a block above the fold names. Returns its HTML unchanged.
	 *
	 * @param string|mixed        $html  Rendered block HTML.
	 * @param array<string,mixed> $block Parsed block.
	 * @return string|mixed
	 */
	public static function note( $html, $block ) {
		if ( ! is_string( $html ) || '' === $html || ! class_exists( Sgs_Motion_Renderer::class ) || ! Sgs_Motion_Renderer::in_above_fold() ) {
			return $html;
		}
		$name = is_array( $block ) ? (string) ( $block['blockName'] ?? '' ) : '';
		if ( '' !== $name ) {
			if ( ! isset( self::$type_fonts[ $name ] ) ) {
				$value                     = wp_get_global_styles( array( 'blocks', $name, 'typography', 'fontFamily' ) );
				self::$type_fonts[ $name ] = self::slug_of( is_string( $value ) ? $value : '' );
			}
			if ( '' !== self::$type_fonts[ $name ] ) {
				self::$slugs[ self::$type_fonts[ $name ] ] = true;
			}
		}
		foreach ( self::slugs_in( $html ) as $slug ) {
			self::$slugs[ $slug ] = true;
		}
		return $html;
	}

	/**
	 * The font preset slugs a piece of block HTML names: `has-<slug>-font-family` classes and
	 * `--wp--preset--font-family--<slug>` references, in first-seen order.
	 *
	 * @param string $html Block HTML, its scoped `<style>` included.
	 * @return array<int,string>
	 */
	public static function slugs_in( string $html ): array {
		$found = array();
		if ( false !== strpos( $html, 'font-family' ) && preg_match_all( '/has-([a-z0-9-]+?)-font-family|--wp--preset--font-family--([a-z0-9-]+)/', $html, $m, PREG_SET_ORDER ) ) {
			foreach ( $m as $match ) {
				$slug = '' !== $match[1] ? $match[1] : (string) ( $match[2] ?? '' );
				if ( '' !== $slug ) {
					$found[ $slug ] = true;
				}
			}
		}
		return array_keys( $found );
	}

	/**
	 * The slug a font-family value points at: `var:preset|font-family|x` or `var(--wp--preset--font-family--x)`.
	 *
	 * @param string $value Style value.
	 * @return string Slug, or ''.
	 */
	public static function slug_of( string $value ): string {
		return 1 === preg_match( '/font-family(?:\||--)([a-z0-9-]+)/i', $value, $m ) ? strtolower( $m[1] ) : '';
	}

	/**
	 * The slugs recorded so far, in first-seen order.
	 *
	 * @return array<int,string>
	 */
	public static function slugs(): array {
		return array_keys( self::$slugs );
	}

	/**
	 * Append the recorded slugs to the theme's list (its h1 and body fonts stay first).
	 *
	 * @param array<int,string>|mixed $slugs The theme's slugs.
	 * @return array<int,string>
	 */
	public static function merge( $slugs ): array {
		return array_values( array_unique( array_merge( (array) $slugs, self::slugs() ) ) );
	}

	/**
	 * Forget what this request recorded (tests).
	 *
	 * @return void
	 */
	public static function reset(): void {
		self::$slugs      = array();
		self::$type_fonts = array();
	}
}

Sgs_First_Paint_Fonts::register();
