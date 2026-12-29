<?php
/**
 * Minimal WordPress core function/class stubs for standalone render.php
 * execution (scripts/qa/lib/render-css-harness.php).
 *
 * Scope: only what SGS render.php files actually call on the MANUAL /
 * DEFAULT source path — the block-attribute-driven markup + CSS build.
 * WP_Query / render_block()-delegating branches (query, wc-product,
 * cpt-collection sources) are deliberately NOT stubbed to full fidelity;
 * a harness caller should keep `source` at its manual/default value so
 * those branches are never entered. This mirrors the existing
 * plugins/sgs-blocks/tests/php/stubs/wp-functions.php idiom used by the
 * run-*-standalone.php test runners, extended with the additional
 * functions the colour/border/typography helpers + SGS_Container_Wrapper
 * need to run to completion.
 *
 * Real SGS logic (sgs_colour_value(), sgs_emit_state_colour_css(),
 * sgs_background_paint_decl(), SGS_Container_Wrapper::render(), etc.) is
 * NEVER stubbed here — render.php require_once's the real files, so the
 * actual production code is what runs and what gets asserted against.
 *
 * @package SGS\Blocks\QA
 */

declare(strict_types=1);

if ( ! function_exists( 'absint' ) ) {
	function absint( $val ): int {
		return abs( (int) $val );
	}
}

if ( ! function_exists( 'sanitize_key' ) ) {
	function sanitize_key( $val ): string {
		return strtolower( preg_replace( '/[^a-z0-9_-]/i', '', (string) $val ) );
	}
}

if ( ! function_exists( 'sanitize_text_field' ) ) {
	function sanitize_text_field( $val ): string {
		return trim( strip_tags( (string) $val ) );
	}
}

if ( ! function_exists( 'sanitize_textarea_field' ) ) {
	// Core keeps line breaks in a textarea value; tags go, as in sanitize_text_field().
	function sanitize_textarea_field( $val ): string {
		return trim( strip_tags( (string) $val ) );
	}
}

if ( ! function_exists( 'wp_parse_args' ) ) {
	// Core: an array, an object's properties or a query string, merged over the defaults.
	function wp_parse_args( $args, $defaults = array() ) {
		if ( is_object( $args ) ) {
			$parsed = get_object_vars( $args );
		} elseif ( is_array( $args ) ) {
			$parsed = $args;
		} else {
			parse_str( (string) $args, $parsed );
		}
		return is_array( $defaults ) && $defaults ? array_merge( $defaults, $parsed ) : $parsed;
	}
}

if ( ! function_exists( 'remove_query_arg' ) ) {
	// Core: the URL (the current request's when none is given) without the named query keys.
	function remove_query_arg( $key, $query = false ) {
		$url   = false === $query ? (string) ( $_SERVER['REQUEST_URI'] ?? '/' ) : (string) $query;
		$parts = explode( '?', $url, 2 );
		if ( 2 !== count( $parts ) ) {
			return $url;
		}
		parse_str( $parts[1], $args );
		foreach ( (array) $key as $k ) {
			unset( $args[ $k ] );
		}
		return $parts[0] . ( $args ? '?' . http_build_query( $args ) : '' );
	}
}

if ( ! function_exists( 'get_privacy_policy_url' ) ) {
	// Core returns '' when the site has no published privacy policy page; the harness site has none.
	function get_privacy_policy_url(): string {
		return '';
	}
}

if ( ! function_exists( 'sanitize_html_class' ) ) {
	function sanitize_html_class( $val, $fallback = '' ): string {
		$sanitized = preg_replace( '/[^A-Za-z0-9_-]/', '', (string) $val );
		return '' !== $sanitized ? $sanitized : $fallback;
	}
}

if ( ! function_exists( 'wp_unslash' ) ) {
	function wp_unslash( $value ) {
		return is_array( $value ) ? array_map( 'wp_unslash', $value ) : ( is_string( $value ) ? stripslashes( $value ) : $value );
	}
}
if ( ! function_exists( 'wp_strip_all_tags' ) ) {
	function wp_strip_all_tags( $val ): string {
		return strip_tags( (string) $val );
	}
}

if ( ! function_exists( 'wp_kses_post' ) ) {
	function wp_kses_post( $val ): string {
		return (string) $val;
	}
}

if ( ! function_exists( 'esc_attr' ) ) {
	function esc_attr( $val ): string {
		return htmlspecialchars( (string) $val, ENT_QUOTES, 'UTF-8' );
	}
}

if ( ! function_exists( 'wp_specialchars_decode' ) ) {
	function wp_specialchars_decode( $text, $quote_style = ENT_NOQUOTES ): string {
		return htmlspecialchars_decode( (string) $text, is_int( $quote_style ) ? $quote_style : ENT_QUOTES );
	}
}

if ( ! function_exists( 'esc_html' ) ) {
	function esc_html( $val ): string {
		return htmlspecialchars( (string) $val, ENT_QUOTES, 'UTF-8' );
	}
}

if ( ! function_exists( 'esc_url' ) ) {
	function esc_url( $val ): string {
		$url = filter_var( (string) $val, FILTER_SANITIZE_URL );
		return $url ?: '';
	}
}

if ( ! function_exists( 'esc_attr__' ) ) {
	function esc_attr__( string $text, string $domain = 'default' ): string {
		return esc_attr( $text );
	}
}

if ( ! function_exists( '__' ) ) {
	function __( string $text, string $domain = 'default' ): string {
		return $text;
	}
}

if ( ! function_exists( '_x' ) ) {
	function _x( string $text, string $context, string $domain = 'default' ): string {
		return $text;
	}
}

if ( ! function_exists( 'wp_unique_id' ) ) {
	function wp_unique_id( string $prefix = '' ): string {
		static $counter = 0;
		return $prefix . ( ++$counter );
	}
}

if ( ! function_exists( 'wp_json_encode' ) ) {
	function wp_json_encode( $data ) {
		return json_encode( $data ); // phpcs:ignore -- CLI harness stub.
	}
}

if ( ! function_exists( 'wp_print_inline_script_tag' ) ) {
	function wp_print_inline_script_tag( $data, $attributes = array() ) {
		$id = isset( $attributes['id'] ) ? ' id="' . $attributes['id'] . '"' : '';
		echo '<script' . $id . '>' . $data . '</script>' . "\n"; // phpcs:ignore -- CLI harness stub.
	}
}

if ( ! function_exists( 'wp_list_pluck' ) ) {
	function wp_list_pluck( array $list, $field ) {
		return array_map(
			static function ( $item ) use ( $field ) {
				return is_object( $item ) ? ( $item->{$field} ?? null ) : ( $item[ $field ] ?? null );
			},
			$list
		);
	}
}

if ( ! function_exists( 'get_block_wrapper_attributes' ) ) {
	function get_block_wrapper_attributes( array $extra = array() ): string {
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			return sgs_qa_wrapper_attributes_as_wordpress( $extra );
		}
		$parts = array();
		foreach ( $extra as $key => $value ) {
			$parts[] = esc_attr( (string) $key ) . '="' . esc_attr( (string) $value ) . '"';
		}
		return implode( ' ', $parts );
	}
}

if ( ! function_exists( 'apply_filters' ) ) {
	function apply_filters( string $tag, $value ) {
		// SGS_QA_GROUPS (a JSON list of pick groups) answers the Pick a set resolver's override filter, so a render test
		// needs no WooCommerce attribute and term tables.
		if ( 'sgs_configurator_groups' === $tag && false !== getenv( 'SGS_QA_GROUPS' ) && '' !== getenv( 'SGS_QA_GROUPS' ) ) {
			$groups = json_decode( (string) getenv( 'SGS_QA_GROUPS' ), true );
			return is_array( $groups ) ? $groups : $value;
		}
		// SGS_QA_FILTER_RETURNS (a JSON object of filter tag => value) answers any other filter, so a test can switch a filter
		// such as sgs_buybox_express_buttons on or off without a WordPress hook table.
		$returns = json_decode( (string) getenv( 'SGS_QA_FILTER_RETURNS' ), true );
		if ( is_array( $returns ) && array_key_exists( $tag, $returns ) ) {
			return $returns[ $tag ];
		}
		// --render-block-filters / --print-footer: the hook table runs the callbacks registered for a tag the runner fires.
		if ( isset( $GLOBALS['sgs_qa_hook_table'] ) ) {
			return sgs_qa_run_hooks( $tag, array_slice( func_get_args(), 1 ), true );
		}
		return $value;
	}
}

if ( ! function_exists( 'do_action' ) ) {
	function do_action( string $tag, ...$args ): void {
		// No listeners registered, except the tags named in SGS_QA_ECHO_ACTIONS (comma list): each prints a marker with
		// the global product's id so a test can see a hook fired, how often and for which product.
		if ( in_array( $tag, array_filter( explode( ',', (string) getenv( 'SGS_QA_ECHO_ACTIONS' ) ) ), true ) ) {
			$product = $GLOBALS['product'] ?? null;
			echo '<!--action:' . $tag . ' product=' . ( is_object( $product ) && method_exists( $product, 'get_id' ) ? $product->get_id() : 'none' ) . '-->';
		}
		if ( isset( $GLOBALS['sgs_qa_hook_table'] ) ) {
			sgs_qa_run_hooks( $tag, $args, false );
		}
	}
}

if ( ! function_exists( 'is_admin' ) ) {
	function is_admin(): bool {
		return false;
	}
}

if ( ! function_exists( 'wp_style_engine_get_styles' ) ) {
	/**
	 * Faithful-enough subset of WP core's wp_style_engine_get_styles() for the
	 * `color` (text/background/gradient), `shadow`, `typography`
	 * (fontSize/lineHeight/letterSpacing/textTransform/fontWeight/fontStyle)
	 * and `border.radius` shapes SGS render.php files pass. Real WP core ships
	 * a much larger style-engine; this stub covers exactly the shapes used on
	 * the manual/default render path so assertions reflect real selector +
	 * property + value output rather than a placeholder.
	 */
	function wp_style_engine_get_styles( array $styles, array $options = array() ): array {
		$decls = array();

		if ( isset( $styles['color'] ) && is_array( $styles['color'] ) ) {
			if ( ! empty( $styles['color']['text'] ) ) {
				$decls[] = 'color:' . $styles['color']['text'];
			}
			if ( ! empty( $styles['color']['gradient'] ) ) {
				$decls[] = 'background:' . $styles['color']['gradient'];
			} elseif ( ! empty( $styles['color']['background'] ) ) {
				$decls[] = 'background-color:' . $styles['color']['background'];
			}
		}

		if ( isset( $styles['shadow'] ) && '' !== $styles['shadow'] ) {
			$decls[] = 'box-shadow:' . $styles['shadow'];
		}

		if ( isset( $styles['typography'] ) && is_array( $styles['typography'] ) ) {
			$map = array(
				'fontSize'      => 'font-size',
				'lineHeight'    => 'line-height',
				'letterSpacing' => 'letter-spacing',
				'textTransform' => 'text-transform',
				'fontWeight'    => 'font-weight',
				'fontStyle'     => 'font-style',
			);
			if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
				$map['fontFamily'] = 'font-family'; // --wp-fidelity: the style engine writes the family too.
			}
			foreach ( $map as $key => $prop ) {
				if ( isset( $styles['typography'][ $key ] ) && '' !== $styles['typography'][ $key ] ) {
					$decls[] = $prop . ':' . $styles['typography'][ $key ];
				}
			}
		}

		if ( isset( $styles['border']['radius'] ) ) {
			$radius = $styles['border']['radius'];
			if ( is_string( $radius ) && '' !== $radius ) {
				$decls[] = 'border-radius:' . $radius;
			} elseif ( is_array( $radius ) ) {
				$sides = array(
					'topLeft'     => 'border-top-left-radius',
					'topRight'    => 'border-top-right-radius',
					'bottomLeft'  => 'border-bottom-left-radius',
					'bottomRight' => 'border-bottom-right-radius',
				);
				foreach ( $sides as $key => $prop ) {
					if ( isset( $radius[ $key ] ) && '' !== $radius[ $key ] ) {
						$decls[] = $prop . ':' . $radius[ $key ];
					}
				}
			}
		}

		// --wp-fidelity: padding and margin as WordPress's style engine writes them (a side object or one shorthand
		// value; a `var:preset|spacing|x` value becomes its custom property). blockGap is left to the layout support, as
		// in WordPress, whose style engine does not write it.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) && isset( $styles['spacing'] ) && is_array( $styles['spacing'] ) ) {
			foreach ( array( 'padding', 'margin' ) as $box ) {
				$value = $styles['spacing'][ $box ] ?? null;
				if ( is_string( $value ) && '' !== $value ) {
					$decls[] = $box . ':' . sgs_qa_style_engine_value( $value );
				} elseif ( is_array( $value ) ) {
					foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
						if ( isset( $value[ $side ] ) && is_string( $value[ $side ] ) && '' !== $value[ $side ] ) {
							$decls[] = $box . '-' . $side . ':' . sgs_qa_style_engine_value( $value[ $side ] );
						}
					}
				}
			}
		}

		if ( empty( $decls ) ) {
			return array( 'css' => '' );
		}

		$selector = $options['selector'] ?? '';
		$css      = $selector . '{' . implode( ';', $decls ) . ';}';
		// --wp-fidelity: core's `declarations` are property => value (the callers read them that way), and a
		// `var:preset|font-size|large` value is written as its custom property, as the style engine does.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			$declarations = array();
			foreach ( $decls as $decl ) {
				list( $property, $value )  = explode( ':', $decl, 2 );
				$declarations[ $property ] = sgs_qa_style_engine_value( $value );
			}
			$css = $selector . '{';
			foreach ( $declarations as $property => $value ) {
				$css .= $property . ':' . $value . ';';
			}
			return array(
				'css'          => $css . '}',
				'declarations' => $declarations,
			);
		}
		return array(
			'css'          => $css,
			'declarations' => $decls,
		);
	}
}

// NOTE: sgs_link_attributes() is a real SGS helper
// (plugins/sgs-blocks/includes/helpers-link.php),
// require_once'd by render.php itself — never stubbed here, or the stub
// would collide with (or silently mask) the real implementation under test.

// ── Stub classes only used on branches the harness callers are expected to
// avoid (query / wc-product / cpt-collection source modes). Declared so a
// require_once of the real class files that reference them at class-body
// level (extends/implements/type-hints) still resolves; NOT functionally
// complete, and intentionally so — a harness call that reaches these is a
// caller bug (wrong `source` attribute), not a gap in the harness.
if ( ! class_exists( 'WP_Query' ) ) {
	/**
	 * Faithful "zero posts found" WP_Query stub (2026-09-03, A6).
	 *
	 * FABRICATES: nothing that a CSS assertion can read. This class invents
	 * only STRUCTURE — an empty result set — never a post title, excerpt,
	 * colour, or any other value. `have_posts()` always returns false and
	 * `the_post()` is a no-op, so any render.php loop written as
	 * `while ( $query->have_posts() ) { $query->the_post(); ... }` executes
	 * its loop body zero times and falls straight through to that render's
	 * own "nothing found" branch — the same honest empty-result path a real
	 * WP_Query takes on a site with no matching posts. `max_num_pages` is 0,
	 * matching WP core's real behaviour for a query with zero results.
	 *
	 * Why this is legitimate here but the class was previously left as a
	 * bare unusable stub: `sgs/post-grid` ALWAYS constructs a `new
	 * WP_Query()` on its manual/default render path (it has no `source`
	 * discriminator gating the call, unlike sgs/card-grid's `source==='query'`
	 * branch below) — so leaving `have_posts()`/`the_post()` undefined does
	 * not skip a branch, it fatals EVERY post-grid render, including the
	 * pure block-attribute-driven CSS (card colours, hover states, the
	 * `--sgs-card-bg`/`--sgs-hover-*` custom properties) that render.php
	 * emits BEFORE and INDEPENDENTLY of the post loop. Card-level markup
	 * (title/excerpt/image per post) still never renders under this stub —
	 * that is a real, disclosed gap (see "UNABLE TO DETECT" in the harness
	 * report), not a silent gloss.
	 *
	 * sgs/card-grid's own `new WP_Query()` call (its 'query' source mode) is
	 * NOT exercised by this stub becoming more capable — the harness forces
	 * `source` to 'manual' unless a caller explicitly overrides it (see
	 * render-css-harness.php), so card-grid never reaches this class's
	 * constructor at all under the default harness contract. Any future
	 * caller that DOES opt into `source: 'query'` gets the same honest
	 * "zero posts" result, never fabricated post content.
	 */
	class WP_Query {
		public array $posts        = array();
		public int $post_count     = 0;
		public int $max_num_pages  = 0;
		private int $current_index = -1;

		public function __construct( $args = array() ) {
			// A --post-file catalogue is what every query returns (render-css-harness.php); without one, no posts.
			$this->posts         = array_values( $GLOBALS['sgs_qa_posts'] ?? array() );
			$this->post_count    = count( $this->posts );
			$this->max_num_pages = $this->post_count > 0 ? 1 : 0;
		}

		/**
		 * Always false — mirrors the real WP_Query's own "no posts matched"
		 * result. Never fabricates a post to iterate over.
		 */
		public function have_posts(): bool {
			return $this->current_index + 1 < count( $this->posts );
		}

		/**
		 * No-op advance — real WP_Query sets up global $post / $wp_query
		 * post data here; this stub's $posts array is always empty, so
		 * there is never a post to set up. Present only so render.php's
		 * `$query->the_post();` call site resolves instead of fataling.
		 */
		public function the_post(): void {
			++$this->current_index;
		}
	}
}

if ( ! function_exists( 'render_block' ) ) {
	function render_block( array $parsed_block ): string {
		if ( isset( $GLOBALS['sgs_qa_render_child'] ) && is_callable( $GLOBALS['sgs_qa_render_child'] ) ) {
			return ( $GLOBALS['sgs_qa_render_child'] )( $parsed_block );
		}
		return '<!-- harness stub: render_block() not implemented, block=' . esc_attr( $parsed_block['blockName'] ?? '' ) . ' -->';
	}
}

/**
 * The --post-file post (one of the posts every WP_Query returns) with this ID, or the current post for null; null when
 * no such post exists. The post stand-ins below read only the keys a post file gives them.
 *
 * @param mixed $post Post ID, post object or null.
 * @return object|null
 */
function sgs_qa_find_post( $post = null ) {
	$current = $GLOBALS['sgs_qa_post'] ?? null;
	if ( null === $post || 0 === $post ) {
		return is_object( $current ) ? $current : null;
	}
	$id = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
	foreach ( array_merge( $GLOBALS['sgs_qa_posts'] ?? array(), array( $current ) ) as $candidate ) {
		if ( is_object( $candidate ) && (int) ( $candidate->ID ?? 0 ) === $id ) {
			return $candidate;
		}
	}
	return null;
}

if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) && ! class_exists( 'WP_Post', false ) ) {
	/**
	 * Core's WP_Post (--wp-fidelity only): the fields a post record holds, with core's defaults, so a block that asks
	 * `get_post( $id ) instanceof WP_Post` is answered as on a site. Extra keys of a --post-file record (`meta`,
	 * `thumbnail_id`, `author`) stay as properties, which the post stand-ins read.
	 */
	#[\AllowDynamicProperties]
	final class WP_Post {
		public $ID                    = 0;
		public $post_author           = '0';
		public $post_date             = '0000-00-00 00:00:00';
		public $post_date_gmt         = '0000-00-00 00:00:00';
		public $post_content          = '';
		public $post_title            = '';
		public $post_excerpt          = '';
		public $post_status           = 'publish';
		public $comment_status        = 'open';
		public $ping_status           = 'open';
		public $post_password         = '';
		public $post_name             = '';
		public $to_ping               = '';
		public $pinged                = '';
		public $post_modified         = '0000-00-00 00:00:00';
		public $post_modified_gmt     = '0000-00-00 00:00:00';
		public $post_content_filtered = '';
		public $post_parent           = 0;
		public $guid                  = '';
		public $menu_order            = 0;
		public $post_type             = 'post';
		public $post_mime_type        = '';
		public $comment_count         = 0;
		public $filter;

		public function __construct( $post ) {
			foreach ( get_object_vars( (object) $post ) as $key => $value ) {
				$this->$key = $value;
			}
		}
	}
}

/**
 * A --post-file record as the post object the stubs hand out: a WP_Post under --wp-fidelity, else the plain object
 * every other run has always had.
 *
 * @param array $record The post file's record.
 * @return object
 */
function sgs_qa_make_post( array $record ): object {
	return isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ? new WP_Post( $record ) : (object) $record;
}

if ( ! function_exists( 'nocache_headers' ) ) {
	// Core sends no-cache HTTP headers; a CLI render has no response to put them on (conditional-visibility.php calls it
	// for a referrer or URL-parameter condition).
	function nocache_headers(): void {}
}

if ( ! function_exists( 'get_post_thumbnail_id' ) ) {
	// The post file's `thumbnail_id`, else 0 (no featured image).
	function get_post_thumbnail_id( $post = null ) {
		$found = sgs_qa_find_post( $post );
		return (int) ( $found->thumbnail_id ?? 0 );
	}
}

if ( ! function_exists( 'has_post_thumbnail' ) ) {
	function has_post_thumbnail( $post = null ): bool {
		return get_post_thumbnail_id( $post ) > 0;
	}
}

if ( ! function_exists( 'get_the_post_thumbnail' ) ) {
	// Core's featured-image <img>: the src, its attachment and size classes, and every attribute the caller passes
	// (loading, fetchpriority, a class that replaces core's), when the attachments file names the thumbnail's URL; ''
	// otherwise, as core prints for a post with no featured image.
	function get_the_post_thumbnail( $post = null, $size = 'post-thumbnail', $attr = '' ): string {
		$url = wp_get_attachment_image_url( get_post_thumbnail_id( $post ), $size );
		if ( '' === $url ) {
			return '';
		}
		$size_name = is_string( $size ) ? $size : 'post-thumbnail';
		$attrs     = array_merge(
			array(
				'src'   => $url,
				'class' => 'attachment-' . $size_name . ' size-' . $size_name . ' wp-post-image',
				'alt'   => '',
			),
			is_array( $attr ) ? $attr : array()
		);
		$out = '<img';
		foreach ( $attrs as $name => $value ) {
			$out .= ' ' . $name . '="' . esc_attr( (string) $value ) . '"';
		}
		return $out . '>';
	}
}

if ( ! function_exists( 'get_the_category' ) ) {
	// The post file's `categories` (names), as core's term objects.
	function get_the_category( $post = 0 ): array {
		$found = sgs_qa_find_post( $post ?: null );
		$out   = array();
		foreach ( (array) ( $found->categories ?? array() ) as $i => $name ) {
			$out[] = (object) array( 'term_id' => $i + 1, 'name' => (string) $name, 'slug' => strtolower( preg_replace( '/[^A-Za-z0-9]+/', '-', (string) $name ) ), 'taxonomy' => 'category' );
		}
		return $out;
	}
}

if ( ! function_exists( 'get_category_link' ) ) {
	// A category's archive address as core builds it with pretty links: home URL, category/, the term's slug. The term id
	// is get_the_category()'s (the name's place in the current post file's list, from 1); an unknown id has no address.
	function get_category_link( $category ): string {
		$id = is_object( $category ) ? (int) ( $category->term_id ?? 0 ) : (int) $category;
		foreach ( get_the_category() as $term ) {
			if ( $term->term_id === $id ) {
				return home_url( '/category/' . $term->slug . '/' );
			}
		}
		return '';
	}
}

if ( ! function_exists( 'get_the_date' ) ) {
	// The post file's `post_date` in the given format (core's default `j F Y` when none is given).
	function get_the_date( $format = '', $post = null ) {
		$found = sgs_qa_find_post( $post );
		$date  = (string) ( $found->post_date ?? '' );
		return '' === $date ? false : gmdate( '' !== $format ? (string) $format : 'j F Y', (int) strtotime( $date ) );
	}
}

if ( ! function_exists( 'get_post_timestamp' ) ) {
	// The post file's `post_date` as a Unix timestamp.
	function get_post_timestamp( $post = null, $field = 'date' ) {
		$found = sgs_qa_find_post( $post );
		$date  = (string) ( $found->{'post_' . $field} ?? '' );
		return '' === $date ? false : (int) strtotime( $date );
	}
}

if ( ! function_exists( 'wp_date' ) ) {
	// Core's site-timezone formatter; the harness runs in UTC.
	function wp_date( $format, $timestamp = null, $timezone = null ) {
		return gmdate( (string) $format, null === $timestamp ? time() : (int) $timestamp );
	}
}

if ( ! function_exists( 'get_post_field' ) ) {
	function get_post_field( $field, $post = null, $context = 'display' ) {
		// A --product-file product's `password` answers `post_password` for its own ID.
		if ( 'post_password' === $field ) {
			$id = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
			foreach ( $GLOBALS['sgs_qa_products'] ?? array( $GLOBALS['sgs_qa_product'] ?? null ) as $data ) {
				if ( is_array( $data ) && (int) ( $data['id'] ?? 0 ) === $id ) {
					return (string) ( $data['password'] ?? '' );
				}
			}
		}
		$found = sgs_qa_find_post( $post );
		return is_object( $found ) && isset( $found->$field ) ? $found->$field : '';
	}
}

if ( ! function_exists( 'get_the_author_meta' ) ) {
	// The current post file's `author` fields (display_name and the rest), else ''.
	function get_the_author_meta( $field = '', $user_id = false ) {
		$found = sgs_qa_find_post( null );
		return (string) ( ( (array) ( $found->author ?? array() ) )[ $field ] ?? '' );
	}
}

if ( ! function_exists( 'get_post_type' ) ) {
	function get_post_type( $post = null ) {
		$found = sgs_qa_find_post( $post );
		return is_object( $found ) && isset( $found->post_type ) ? (string) $found->post_type : false;
	}
}

if ( ! function_exists( 'get_post_type_object' ) ) {
	// The harness registers no post types; every post type a post file names behaves as core's public `post` and `page`.
	function get_post_type_object( $post_type ) {
		return '' === (string) $post_type ? null : (object) array(
			'name'               => (string) $post_type,
			'public'             => true,
			'publicly_queryable' => true,
			'has_archive'        => false,
			'labels'             => (object) array( 'singular_name' => ucfirst( (string) $post_type ) ),
		);
	}
}

if ( ! function_exists( 'is_post_type_viewable' ) ) {
	// Core's rule over the stub type above: a built-in type is viewable when public, any other when publicly queryable.
	function is_post_type_viewable( $post_type ) {
		$type = is_object( $post_type ) ? $post_type : get_post_type_object( $post_type );
		if ( ! $type ) {
			return false;
		}
		return in_array( $type->name, array( 'post', 'page', 'attachment' ), true ) ? (bool) $type->public : (bool) $type->publicly_queryable;
	}
}

if ( ! function_exists( 'get_post_mime_type' ) ) {
	// An attachment's MIME type from its URL's extension in the attachments file; false for an unknown attachment.
	function get_post_mime_type( $post = null ) {
		$url = (string) ( $GLOBALS['sgs_qa_attachments'][ (string) (int) $post ] ?? '' );
		if ( '' === $url ) {
			return false;
		}
		$types = array( 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', 'svg' => 'image/svg+xml', 'mp4' => 'video/mp4' );
		return $types[ strtolower( pathinfo( (string) parse_url( $url, PHP_URL_PATH ), PATHINFO_EXTENSION ) ) ] ?? 'application/octet-stream';
	}
}

if ( ! function_exists( 'wp_get_nav_menu_object' ) ) {
	// The harness site has no classic menus (nav_menu terms); menus come from a wp_navigation post (--post-file).
	function wp_get_nav_menu_object( $menu ) {
		return false;
	}
}

if ( ! function_exists( 'wp_get_nav_menu_items' ) ) {
	function wp_get_nav_menu_items( $menu, $args = array() ) {
		return array();
	}
}

if ( ! function_exists( 'wp_get_attachment_image_url' ) ) {
	function wp_get_attachment_image_url( $id, $size = 'thumbnail' ) {
		// No media library: an attachment resolves only when an --attachments-file (ID => URL) or a --product-file
		// (`image_id` + `image_url`) names its URL.
		$product = $GLOBALS['sgs_qa_product'] ?? null;
		if ( (int) $id > 0 && isset( $GLOBALS['sgs_qa_attachments'][ (string) (int) $id ] ) ) {
			return (string) $GLOBALS['sgs_qa_attachments'][ (string) (int) $id ];
		}
		return is_array( $product ) && (int) $id > 0 && (int) ( $product['image_id'] ?? 0 ) === (int) $id ? (string) ( $product['image_url'] ?? '' ) : '';
	}
}

if ( ! function_exists( 'get_post_meta' ) ) {
	function get_post_meta( $id, $key = '', $single = false ) {
		// A --product-file's or --post-file's `meta` (key => value) for its own ID; otherwise no meta exists.
		foreach ( array( $GLOBALS['sgs_qa_product'] ?? null, isset( $GLOBALS['sgs_qa_post'] ) ? (array) $GLOBALS['sgs_qa_post'] : null ) as $source ) {
			if ( '' !== $key && is_array( $source ) && (int) ( $source['id'] ?? $source['ID'] ?? 0 ) === (int) $id && array_key_exists( $key, (array) ( $source['meta'] ?? array() ) ) ) {
				$value = ( (array) $source['meta'] )[ $key ];
				return $single ? $value : array( $value );
			}
		}
		return $single ? '' : array();
	}
}

if ( ! function_exists( 'get_the_title' ) ) {
	function get_the_title( $post = null ): string {
		// '' unless SGS_QA_TITLES, a JSON object of post ID => title, names the post asked for.
		$titles = json_decode( (string) getenv( 'SGS_QA_TITLES' ), true );
		$id     = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
		return is_array( $titles ) && isset( $titles[ $id ] ) ? (string) $titles[ $id ] : '';
	}
}

if ( ! function_exists( 'is_home' ) ) {
	function is_home(): bool {
		// The posts page when SGS_QA_IS_HOME=1; otherwise no current WP_Query, as is_singular() above.
		return '1' === getenv( 'SGS_QA_IS_HOME' );
	}
}

if ( ! function_exists( 'is_front_page' ) ) {
	function is_front_page(): bool {
		return false;
	}
}

if ( ! function_exists( 'get_the_excerpt' ) ) {
	function get_the_excerpt( $post = null ): string {
		// The global post's excerpt when it is the post asked for (a --post-file), else '' (no post exists).
		$current = $GLOBALS['sgs_qa_post'] ?? null;
		$id      = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
		return is_object( $current ) && ( 0 === $id || (int) ( $current->ID ?? 0 ) === $id ) ? (string) ( $current->post_excerpt ?? '' ) : '';
	}
}

if ( ! function_exists( 'wp_trim_words' ) ) {
	function wp_trim_words( $text, $num_words = 55, $more = null ): string {
		return (string) $text;
	}
}

if ( ! function_exists( 'get_permalink' ) ) {
	function get_permalink( $post = null ) {
		// A plain permalink for the --product-file or --post-file ID (the posts that exist); '' for any other post.
		$id      = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
		$sources = array( $GLOBALS['sgs_qa_product'] ?? null, isset( $GLOBALS['sgs_qa_post'] ) ? (array) $GLOBALS['sgs_qa_post'] : null );
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			// --wp-fidelity: every product and post of a list file exists, not only the current one.
			$sources = array_merge( $sources, (array) ( $GLOBALS['sgs_qa_products'] ?? array() ), array_map( static fn( $p ) => (array) $p, (array) ( $GLOBALS['sgs_qa_posts'] ?? array() ) ) );
		}
		foreach ( $sources as $source ) {
			if ( $id > 0 && is_array( $source ) && (int) ( $source['id'] ?? $source['ID'] ?? 0 ) === $id ) {
				return 'https://example.test/?p=' . $id;
			}
		}
		return '';
	}
}

if ( ! function_exists( 'wp_reset_postdata' ) ) {
	function wp_reset_postdata(): void {}
}

if ( ! function_exists( 'wp_interactivity_state' ) ) {
	function wp_interactivity_state( string $namespace, array $state = array() ): array {
		static $stores = array();
		if ( ! isset( $stores[ $namespace ] ) ) {
			$stores[ $namespace ] = array();
		}
		$stores[ $namespace ] = array_merge( $stores[ $namespace ], $state );
		if ( isset( $GLOBALS['sgs_qa_interactivity_capture'] ) ) {
			$GLOBALS['sgs_qa_interactivity_capture'][ $namespace ] = $stores[ $namespace ]; // --interactivity-state
		}
		return $stores[ $namespace ];
	}
}

if ( ! function_exists( 'esc_html_e' ) ) {
	function esc_html_e( string $text, string $domain = 'default' ): void {
		echo esc_html( $text ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}
}

if ( ! function_exists( 'esc_attr_e' ) ) {
	function esc_attr_e( string $text, string $domain = 'default' ): void {
		echo esc_attr( $text ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	}
}

if ( ! function_exists( 'rest_url' ) ) {
	function rest_url( string $path = '' ): string {
		return 'https://example.test/wp-json/' . ltrim( $path, '/' );
	}
}

if ( ! function_exists( 'admin_url' ) ) {
	function admin_url( string $path = '' ): string {
		return 'https://example.test/wp-admin/' . ltrim( $path, '/' );
	}
}

if ( ! function_exists( 'home_url' ) ) {
	function home_url( string $path = '' ): string {
		return 'https://example.test/' . ltrim( $path, '/' );
	}
}

if ( ! function_exists( 'site_url' ) ) {
	function site_url( string $path = '' ): string {
		return 'https://example.test/' . ltrim( $path, '/' );
	}
}

if ( ! function_exists( 'current_user_can' ) ) {
	// The harness request has no user, so no capability is held.
	function current_user_can( $capability, ...$args ): bool {
		return false;
	}
}

if ( ! function_exists( 'is_user_logged_in' ) ) {
	// The harness request has no user, as a visitor's has.
	function is_user_logged_in(): bool {
		return false;
	}
}

if ( ! function_exists( 'wp_login_url' ) ) {
	// The core login URL, with core's redirect_to query when a redirect is given.
	function wp_login_url( string $redirect = '', bool $force_reauth = false ): string {
		return 'https://example.test/wp-login.php' . ( '' !== $redirect ? '?redirect_to=' . rawurlencode( $redirect ) : '' );
	}
}

if ( ! function_exists( 'wp_timezone' ) ) {
	// The site's zone; the harness site has no timezone_string set, so it is UTC (core's default).
	function wp_timezone(): DateTimeZone {
		return new DateTimeZone( 'UTC' );
	}
}

if ( ! function_exists( 'wp_create_nonce' ) ) {
	function wp_create_nonce( string $action = '-1' ): string {
		return 'harness-nonce';
	}
}

if ( ! function_exists( 'wp_interactivity_data_wp_context' ) ) {
	function wp_interactivity_data_wp_context( array $context, string $namespace = '' ): string {
		return 'data-wp-context=\'' . json_encode( $context ) . '\'';
	}
}

if ( ! function_exists( 'esc_html__' ) ) {
	function esc_html__( string $text, string $domain = 'default' ): string {
		return esc_html( $text );
	}
}

if ( ! function_exists( 'tag_escape' ) ) {
	/**
	 * Real WP core keeps only [a-zA-Z0-9_:] in a tag name — reproduced
	 * verbatim (minus the tag_escape filter hook, which has no listeners in
	 * this harness) so heading/label's dynamic-tag CSS selector reflects the
	 * same sanitised tag string a live site would emit.
	 */
	function tag_escape( string $tag_name ): string {
		return strtolower( preg_replace( '/[^a-zA-Z0-9_:]/', '', $tag_name ) );
	}
}

if ( ! function_exists( 'wp_kses' ) ) {
	function wp_kses( $content, $allowed_html, $allowed_protocols = array() ): string {
		// No allowlist filtering — the harness has no HTML-sanitisation policy
		// to reproduce, and every render.php call site here passes markup it
		// generated itself, not untrusted input. Matches wp_kses_post()'s
		// existing pass-through convention immediately above.
		return (string) $content;
	}
}

if ( ! function_exists( 'is_singular' ) ) {
	function is_singular( $post_types = '' ): bool {
		// The harness runs outside any WP_Query: there is no current page unless `--queried-file` names the request's
		// queried post ({"id": N, "post_type": "..."}), as core answers on that post's singular view.
		$queried = $GLOBALS['sgs_qa_queried'] ?? null;
		if ( ! is_array( $queried ) ) {
			return false;
		}
		return '' === $post_types || array() === $post_types || in_array( (string) ( $queried['post_type'] ?? '' ), (array) $post_types, true );
	}
}

if ( ! function_exists( 'get_queried_object_id' ) ) {
	function get_queried_object_id(): int {
		return (int) ( $GLOBALS['sgs_qa_queried']['id'] ?? 0 );
	}
}

if ( ! function_exists( 'get_template_directory' ) ) {
	function get_template_directory(): string {
		// No theme in the harness: a folder with no theme.json (the drawer's heading look hashes the theme's theme.json time).
		return '';
	}
}

if ( ! function_exists( 'get_stylesheet_directory' ) ) {
	function get_stylesheet_directory(): string {
		return '';
	}
}

if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings( array $path = array(), array $options = array() ) {
		// Empty settings tree — every SGS caller (sgs_resolve_palette_hex())
		// is documented to degrade to its own $fallback when global settings
		// are unavailable, so this is the faithful "unavailable" state, not
		// an invented palette. A caller that needs a site setting (the harness
		// --global-settings-file option) sets $GLOBALS['sgs_qa_global_settings'].
		$settings = $GLOBALS['sgs_qa_global_settings'] ?? array();
		foreach ( $path as $segment ) {
			if ( ! is_array( $settings ) || ! array_key_exists( $segment, $settings ) ) {
				return array();
			}
			$settings = $settings[ $segment ];
		}
		return $settings;
	}
}

if ( ! function_exists( 'wp_enqueue_style' ) ) {
	function wp_enqueue_style( string $handle, string $src = '', array $deps = array(), $ver = false, string $media = 'all' ): void {
		// No-op — matches do_action()'s convention (harness has no registered
		// asset queue to append to). --wp-fidelity keeps the handle, so wp_style_is() can answer for it.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			$GLOBALS['sgs_qa_styles_enqueued'][ $handle ] = true;
		}
	}
}

if ( ! function_exists( 'wp_add_inline_style' ) ) {
	/**
	 * Records inline CSS attached to a stylesheet handle when the runner collects it (--render-block-filters: a page
	 * carries what a render_block filter's own enqueue attaches, such as the device-visibility media queries).
	 *
	 * @param string $handle Stylesheet handle.
	 * @param string $data   CSS.
	 * @return bool
	 */
	function wp_add_inline_style( string $handle, string $data ): bool {
		if ( isset( $GLOBALS['sgs_qa_inline_styles'] ) ) {
			$GLOBALS['sgs_qa_inline_styles'][] = $data;
		}
		return true;
	}
}

if ( ! function_exists( 'wp_style_is' ) ) {
	function wp_style_is( string $handle, string $status = 'enqueued' ): bool {
		// --wp-fidelity: a handle the run registered itself (wp_register_style()) is `enqueued` only once wp_enqueue_style()
		// saw it, as core answers; every other handle (the theme's and plugin's sheets the runner does not model, such as
		// `global-styles`) stays registered and enqueued, as below.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) && isset( $GLOBALS['sgs_qa_styles_registered'][ $handle ] ) && 'enqueued' === $status ) {
			return isset( $GLOBALS['sgs_qa_styles_enqueued'][ $handle ] );
		}
		// --wp-fidelity: an editor-only sheet (`sgs-extensions-editor`) is never enqueued on the front end the runner stands for.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) && 'enqueued' === $status && str_ends_with( $handle, '-editor' ) ) {
			return isset( $GLOBALS['sgs_qa_styles_enqueued'][ $handle ] );
		}
		// Every handle counts as registered, matching wp_enqueue_style()'s no-op.
		return true;
	}
}

if ( ! function_exists( 'has_action' ) ) {
	function has_action( string $tag, $function_to_check = false ) {
		// With a hook table (--render-block-filters, --print-footer) it answers as WordPress does: the priority a callback
		// is registered at, or false. A render that guards add_action() with it (the page FAQ collector) registers once.
		if ( isset( $GLOBALS['sgs_qa_hook_table'] ) && ! in_array( $tag, array_filter( explode( ',', (string) getenv( 'SGS_QA_ECHO_ACTIONS' ) ) ), true ) ) {
			foreach ( (array) ( $GLOBALS['sgs_qa_hook_table'][ $tag ] ?? array() ) as $priority => $callbacks ) {
				foreach ( $callbacks as $callback ) {
					if ( false === $function_to_check || $callback[0] === $function_to_check ) {
						return false === $function_to_check ? true : (int) $priority;
					}
				}
			}
			return false;
		}
		// Matches do_action()'s "no listeners registered" convention (tags in SGS_QA_ECHO_ACTIONS have one).
		return in_array( $tag, array_filter( explode( ',', (string) getenv( 'SGS_QA_ECHO_ACTIONS' ) ) ), true );
	}
}

if ( ! function_exists( '_n_noop' ) ) {
	/**
	 * Reproduces WP core's return shape exactly (singular/plural/context/
	 * domain keys) since callers read those keys directly via
	 * translate_nooped_plural(), not just the raw strings.
	 */
	function _n_noop( string $singular, string $plural, string $domain = 'default' ): array {
		return array(
			0          => $singular,
			1          => $plural,
			'singular' => $singular,
			'plural'   => $plural,
			'context'  => null,
			'domain'   => $domain,
		);
	}
}

if ( ! function_exists( 'get_theme_mod' ) ) {
	function get_theme_mod( string $name, $default = false ) {
		// No theme mods registered in the harness — the documented
		// "mod not set" behaviour is to return $default.
		return $default;
	}
}

if ( ! function_exists( 'get_the_ID' ) ) {
	function get_the_ID() {
		// No current post in the harness's rendering context.
		return 0;
	}
}

if ( ! function_exists( 'get_query_var' ) ) {
	function get_query_var( string $var, $default = '' ) {
		// No global WP_Query has run, so every query var is unset.
		return $default;
	}
}

if ( ! function_exists( 'update_meta_cache' ) ) {
	// The harness has no object cache: post meta comes straight from the post records (get_post_meta above).
	function update_meta_cache( $meta_type, $object_ids ) {
		return true;
	}
}
if ( ! function_exists( 'wp_reset_postdata' ) ) {
	// No global query ran, so there is no post data to restore.
	function wp_reset_postdata() {}
}
if ( ! function_exists( 'get_posts' ) ) {
	function get_posts( array $args = array() ): array {
		// No posts exist in the harness — faithful "nothing found" result,
		// matching the empty-array fallback documented on every SGS caller
		// (class-sgs-nav-menu-source.php falls through to its next source).
		return array();
	}
}

if ( ! function_exists( 'get_post' ) ) {
	function get_post( $post = null ) {
		// --wp-fidelity: the --post-file post with that ID (null when none exists), as core answers; an object comes
		// back as it is, null or 0 is the current post.
		if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
			return is_object( $post ) ? $post : sgs_qa_find_post( $post );
		}
		// No post exists unless the harness --post-content-file option set one.
		return $GLOBALS['sgs_qa_post'] ?? null;
	}
}

if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) && ! function_exists( 'get_post_status' ) ) {
	// --wp-fidelity: a --product-file product's `status` (default publish) or a --post-file post's `post_status`
	// for its own ID, false for a post that does not exist (as core's get_post_status()).
	function get_post_status( $post = null ) {
		$id = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
		foreach ( $GLOBALS['sgs_qa_products'] ?? array( $GLOBALS['sgs_qa_product'] ?? null ) as $data ) {
			if ( is_array( $data ) && $id > 0 && (int) ( $data['id'] ?? 0 ) === $id ) {
				return (string) ( $data['status'] ?? 'publish' );
			}
		}
		$found = sgs_qa_find_post( $post );
		return is_object( $found ) ? (string) ( $found->post_status ?? 'publish' ) : false;
	}
}

if ( ! function_exists( 'get_option' ) ) {
	function get_option( string $option, $default = false ) {
		// No options table in the harness — every option is unset unless the caller
		// passes SGS_QA_OPTIONS, a JSON object of option name => value (a test that
		// needs stored Site Info sets it in the environment before the child process runs).
		$seeded = getenv( 'SGS_QA_OPTIONS' );
		if ( false !== $seeded && '' !== $seeded ) {
			$options = json_decode( $seeded, true );
			if ( is_array( $options ) && array_key_exists( $option, $options ) ) {
				return $options[ $option ];
			}
		}
		return $default;
	}
}

// The harness has no term pages and registers no term tree: no request is a category, tag or taxonomy page, a taxonomy is
// hierarchical when core's or WooCommerce's category is named, and no term has a parent.
if ( ! function_exists( 'get_term_link' ) ) {
	// A category's address as get_category_link() builds it; no other taxonomy has an address in the harness.
	function get_term_link( $term, $taxonomy = '' ) {
		return 'category' === $taxonomy ? get_category_link( $term ) : '';
	}
}
if ( ! function_exists( 'is_category' ) ) {
	function is_category(): bool {
		return false;
	}
}
if ( ! function_exists( 'is_tag' ) ) {
	function is_tag(): bool {
		return false;
	}
}
if ( ! function_exists( 'is_tax' ) ) {
	function is_tax(): bool {
		return false;
	}
}
if ( ! function_exists( 'is_taxonomy_hierarchical' ) ) {
	function is_taxonomy_hierarchical( $taxonomy ): bool {
		return in_array( $taxonomy, array( 'category', 'product_cat' ), true );
	}
}
if ( ! function_exists( 'get_ancestors' ) ) {
	function get_ancestors( $object_id, $object_type = '', $resource_type = '' ): array {
		return array();
	}
}

if ( ! function_exists( 'is_archive' ) ) {
	function is_archive(): bool {
		// An archive when SGS_QA_IS_ARCHIVE=1; otherwise the same "no current WP_Query" reasoning as is_singular() above.
		return '1' === getenv( 'SGS_QA_IS_ARCHIVE' );
	}
}

if ( ! function_exists( 'get_the_archive_title' ) ) {
	function get_the_archive_title(): string {
		// The archive's title from SGS_QA_ARCHIVE_TITLE, with no prefix (the harness's archives carry none).
		return (string) getenv( 'SGS_QA_ARCHIVE_TITLE' );
	}
}

if ( ! function_exists( 'wp_is_serving_rest_request' ) ) {
	function wp_is_serving_rest_request(): bool {
		// The harness is a plain CLI process, never a REST route — needed by
		// the real SGS\Blocks\sgs_is_frontend_render() (require_once'd below).
		return false;
	}
}

if ( ! function_exists( 'wp_kses_allowed_html' ) ) {
	function wp_kses_allowed_html( $context = '' ): array {
		// No core allowlist reproduced — matches wp_kses()'s own pass-through
		// convention above (this harness has no HTML-sanitisation policy to
		// mirror). Callers that array_merge() this in still get their own
		// explicit local allowlist entries.
		return array();
	}
}

if ( ! function_exists( 'add_action' ) ) {
	function add_action( string $tag, $function_to_add, int $priority = 10, int $accepted_args = 1 ): bool {
		// No-op — matches do_action()'s "harness has no registered listeners"
		// convention (nothing here ever fires wp_footer etc.), unless the runner keeps a hook table
		// (--render-block-filters, --print-footer).
		if ( isset( $GLOBALS['sgs_qa_hook_table'] ) ) {
			$GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ][] = array( $function_to_add, $accepted_args );
		}
		return true;
	}
}

if ( ! function_exists( 'add_filter' ) ) {
	function add_filter( string $tag, $function_to_add, int $priority = 10, int $accepted_args = 1 ): bool {
		// No-op, as add_action() above: a class that registers its filters as it loads
		// (Sgs_Motion_Loop_Delays) loads cleanly, and apply_filters() here returns the value unchanged.
		// With a hook table (--render-block-filters, --print-footer) the filter is recorded.
		if ( isset( $GLOBALS['sgs_qa_hook_table'] ) ) {
			$GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ][] = array( $function_to_add, $accepted_args );
		}
		return true;
	}
}

if ( ! function_exists( 'remove_filter' ) ) {
	function remove_filter( string $tag, $function_to_remove, int $priority = 10 ): bool {
		// The twin of add_filter() above: drops the recorded filter when a hook table is kept.
		if ( ! isset( $GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ] ) ) {
			return false;
		}
		foreach ( $GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ] as $i => $entry ) {
			if ( $entry[0] === $function_to_remove ) {
				unset( $GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ][ $i ] );
				return true;
			}
		}
		return false;
	}
}

if ( ! function_exists( 'translate_nooped_plural' ) ) {
	/**
	 * Real WP core selects singular/plural by count and then runs the result
	 * through translate() — no translation catalogue exists in this harness
	 * (mirrors __()'s pass-through above), so this returns the untranslated
	 * English string WP core would fall back to.
	 */
	function translate_nooped_plural( array $nooped_plural, $count, string $domain = 'default' ): string {
		return 1 === (int) $count ? (string) $nooped_plural['singular'] : (string) $nooped_plural['plural'];
	}
}

if ( ! function_exists( 'get_theme_file_path' ) ) {
	function get_theme_file_path( string $file = '' ): string {
		// No theme is loaded in this harness. Returning a path that
		// deliberately cannot exist keeps the caller's own file_exists()
		// check honest (falls through to its "no header content" empty
		// return) instead of fabricating a file that does not really exist.
		return '/sgs-qa-harness-no-theme-loaded/' . ltrim( $file, '/' );
	}
}

// Reproduces SGS\Blocks\sgs_is_frontend_render() (class-sgs-css-registry.php)
// verbatim — declared in its own namespaced file for the same PHP-syntax
// reason as google-reviews-settings-stub.php below (a namespaced declaration
// cannot live in the same file as this file's unnamespaced global stubs).
// Not require_once'ing the real parent file: it also add_filter()s a
// render_block consolidation hook and defines CSS-cache-directory/glob/
// unlink filesystem helpers at load time that have nothing to do with a
// block's CSS output and would need their own filesystem stubbing to load
// safely standalone.
require_once __DIR__ . '/sgs-is-frontend-render-stub.php';

// Real SGS logic (SGS\Blocks\Sgs_Schema, includes/class-sgs-schema.php) — a
// small, side-effect-free static encoder class (no add_action/add_filter, no
// filesystem access), so it is loaded for real rather than stubbed.
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-schema.php';

// Real SGS logic (SGS\Blocks\Sgs_Site_Info, includes/class-sgs-site-info.php)
// — static-only, no top-level add_action/add_filter, and its get()/
// get_esc_html()/get_esc_url() paths call only get_option()/esc_html()/
// esc_url(), all already stubbed above — so it is loaded for real. Every
// key comes back '' (get_option()'s stubbed "unset" default), which is the
// faithful "no business info configured" state, not fabricated content.
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-site-info.php';

// Real SGS logic (SGS\Blocks\Sgs_Site_Info_Binding): the one Maps link rule that sgs/business-info's linked
// address and every address binding share; static-only, it reads Sgs_Site_Info above.
require_once dirname( __DIR__, 3 ) . '/includes/class-sgs-site-info-binding.php';

if ( ! function_exists( 'is_search' ) ) {
	function is_search(): bool {
		// Search results when SGS_QA_IS_SEARCH=1; otherwise the same "no current WP_Query" reasoning as is_singular().
		return '1' === getenv( 'SGS_QA_IS_SEARCH' );
	}
}

if ( ! function_exists( 'get_search_query' ) ) {
	function get_search_query( bool $escaped = true ): string {
		// The searched words from SGS_QA_SEARCH_QUERY, escaped as WordPress escapes them by default.
		$q = (string) getenv( 'SGS_QA_SEARCH_QUERY' );
		return $escaped ? esc_attr( $q ) : $q;
	}
}

if ( ! function_exists( 'plugins_url' ) ) {
	function plugins_url( string $path = '', string $plugin = '' ): string {
		return 'https://example.test/wp-content/plugins/' . ltrim( $path, '/' );
	}
}

if ( ! function_exists( 'is_feed' ) ) {
	function is_feed(): bool {
		return false;
	}
}

if ( ! function_exists( 'get_stylesheet' ) ) {
	function get_stylesheet(): string {
		return 'sgs-theme';
	}
}

if ( ! function_exists( 'get_block_template' ) ) {
	function get_block_template( string $id, string $type = 'wp_template' ) {
		// No theme in the harness: SGS_QA_TEMPLATE_PARTS, a JSON object of part slug => markup, names the parts it has.
		$parts = json_decode( (string) getenv( 'SGS_QA_TEMPLATE_PARTS' ), true );
		$slug  = substr( (string) strrchr( $id, '/' ), 1 );
		return 'wp_template_part' === $type && isset( $parts[ $slug ] ) ? (object) array( 'content' => (string) $parts[ $slug ] ) : null;
	}
}

if ( ! function_exists( 'is_404' ) ) {
	function is_404(): bool {
		// Same "no current WP_Query" reasoning as is_singular()/is_archive()/is_search().
		return false;
	}
}

if ( ! function_exists( 'human_time_diff' ) ) {
	/**
	 * Faithful-enough subset of WP core's human_time_diff(): same threshold
	 * ladder (mins/hours/days/weeks/months/years), same rounding, without the
	 * i18n plural-string catalogue (matches this file's __() pass-through
	 * convention — every unit noun stays English, e.g. "6 months" not a
	 * translated/pluralised phrase).
	 */
	function human_time_diff( int $from, int $to = 0 ): string {
		if ( 0 === $to ) {
			$to = time();
		}
		$diff = abs( $to - $from );
		if ( $diff < HOUR_IN_SECONDS ) {
			$mins = (int) round( $diff / MINUTE_IN_SECONDS );
			$mins = max( 1, $mins );
			return $mins . ' min' . ( 1 === $mins ? '' : 's' );
		}
		if ( $diff < DAY_IN_SECONDS ) {
			$hours = (int) round( $diff / HOUR_IN_SECONDS );
			return $hours . ' hour' . ( 1 === $hours ? '' : 's' );
		}
		if ( $diff < WEEK_IN_SECONDS ) {
			$days = (int) round( $diff / DAY_IN_SECONDS );
			return $days . ' day' . ( 1 === $days ? '' : 's' );
		}
		if ( $diff < MONTH_IN_SECONDS ) {
			$weeks = (int) round( $diff / WEEK_IN_SECONDS );
			return $weeks . ' week' . ( 1 === $weeks ? '' : 's' );
		}
		if ( $diff < YEAR_IN_SECONDS ) {
			$months = (int) round( $diff / MONTH_IN_SECONDS );
			return $months . ' month' . ( 1 === $months ? '' : 's' );
		}
		$years = (int) round( $diff / YEAR_IN_SECONDS );
		return $years . ' year' . ( 1 === $years ? '' : 's' );
	}
}

if ( ! defined( 'MINUTE_IN_SECONDS' ) ) {
	define( 'MINUTE_IN_SECONDS', 60 );
}
if ( ! defined( 'HOUR_IN_SECONDS' ) ) {
	define( 'HOUR_IN_SECONDS', 3600 );
}
if ( ! defined( 'DAY_IN_SECONDS' ) ) {
	define( 'DAY_IN_SECONDS', 86400 );
}
if ( ! defined( 'WEEK_IN_SECONDS' ) ) {
	define( 'WEEK_IN_SECONDS', 604800 );
}
if ( ! defined( 'MONTH_IN_SECONDS' ) ) {
	define( 'MONTH_IN_SECONDS', 2592000 );
}
if ( ! defined( 'YEAR_IN_SECONDS' ) ) {
	define( 'YEAR_IN_SECONDS', 31536000 );
}

if ( ! function_exists( 'wp_get_nav_menus' ) ) {
	function wp_get_nav_menus( array $args = array() ): array {
		// No classic nav-menu terms exist in the harness — faithful "site
		// has no classic menu" result, matching the empty-array fallback
		// documented on its caller.
		return array();
	}
}

if ( ! function_exists( 'is_wp_error' ) ) {
	function is_wp_error( $thing ): bool {
		return $thing instanceof \WP_Error;
	}
}

if ( ! class_exists( 'WP_Error' ) ) {
	class WP_Error {
		public function __construct( $code = '', $message = '', $data = '' ) {}
	}
}

if ( ! function_exists( 'get_pages' ) ) {
	function get_pages( array $args = array() ): array {
		// No pages exist in the harness — faithful "nothing to expand"
		// result for from_page_list()'s no-ref fallback.
		return array();
	}
}

if ( ! function_exists( 'get_nav_menu_locations' ) ) {
	function get_nav_menu_locations(): array {
		// No classic theme menu locations are registered in the harness —
		// faithful "nothing assigned" result, matching the empty-array
		// fallback documented on its caller (falls through to the next
		// resolution source).
		return array();
	}
}

// ─────────────────────────────────────────────────────────────────────────
// sgs/buybox: no product graph is faked here. The block's own markup needs WooCommerce, a variable product and a
// non-null Product_Manifest::build() result; the harness reaches it with --product-file (a "type": "variable" product,
// wc-product-stub.php) and --manifest-file (manifest-stub.php), which serves the fixture's manifest through build()'s
// own read-through cache, so build() runs unchanged and no price, stock or variation value is computed here. Without
// those inputs the block takes its core WooCommerce fallback, which calls do_blocks() (not stubbed) and prints none of
// the block's own markup.
// ─────────────────────────────────────────────────────────────────────────

// google-reviews/render.php calls two static methods on the real
// SGS\Blocks\Google_Reviews_Settings (includes/google-reviews-settings.php).
// That file is NOT require_once'd here: its bottom line runs
// attachment_url_to_postid(): the harness has no media library, so no URL maps to an attachment (core returns 0
// for an unknown URL). Renders that look up an image by URL (helpers-media.php) then take their URL-only path.
if ( ! function_exists( 'attachment_url_to_postid' ) ) {
	function attachment_url_to_postid( $url ) {
		return 0;
	}
}

// Image-size lookups (includes/helpers-image-dimensions.php): no attachment metadata, no uploads folder, so a URL yields
// no size and the <img> prints without width/height, as for any file the harness cannot read. The one transient the
// harness answers is the product manifest's cache key (`sgs_manifest_v<N>_<product id>_…`, from manifest-stub.php's
// $GLOBALS['sgs_qa_manifest']), whichever stub file loads first; every other key reads as unset.
if ( ! function_exists( 'get_transient' ) ) {
	function get_transient( $key ) {
		$manifest = $GLOBALS['sgs_qa_manifest'] ?? null;
		$id       = (int) ( $GLOBALS['sgs_qa_product']['id'] ?? 0 );
		if ( is_array( $manifest ) && 1 === preg_match( '/^sgs_manifest_v\d+_(\d+)_/', (string) $key, $m ) && (int) $m[1] === $id ) {
			return $manifest;
		}
		return false;
	}
}
if ( ! function_exists( 'set_transient' ) ) {
	function set_transient( $key, $value, $expiry = 0 ) {
		return true;
	}
}
if ( ! function_exists( 'wp_get_attachment_metadata' ) ) {
	function wp_get_attachment_metadata( $id ) {
		// --attachment-meta-file: attachment ID => {width, height}, what the media renderer reads for an image's size.
		return $GLOBALS['sgs_qa_attachment_meta'][ (string) (int) $id ] ?? false;
	}
}
if ( ! function_exists( 'wp_getimagesize' ) ) {
	function wp_getimagesize( $path ) {
		return false;
	}
}
if ( ! function_exists( 'content_url' ) ) {
	function content_url( $path = '' ) {
		return 'https://example.test/wp-content' . ( '' !== $path ? '/' . ltrim( $path, '/' ) : '' );
	}
}
if ( ! function_exists( 'trailingslashit' ) ) {
	function trailingslashit( $value ) {
		return rtrim( (string) $value, "/\\" ) . '/';
	}
}
if ( ! function_exists( 'wp_basename' ) ) {
	function wp_basename( $path ) {
		return basename( (string) $path );
	}
}
if ( ! defined( 'WP_CONTENT_DIR' ) ) {
	define( 'WP_CONTENT_DIR', sys_get_temp_dir() . '/sgs-harness-no-content' );
}

// Google_Reviews_Settings::init(), which registers admin_menu/admin_init/
// wp_ajax_* hooks via add_action() and pulls in register_setting(),
// add_options_page(), add_settings_section() and friends — none of which
// exist in this harness and none of which affect the block's CSS output.
// This mirrors the WP_Query stub-class convention already established
// above: a thin stand-in for a WP/external-API boundary the manual render
// path is never meant to exercise faithfully.
// Declared in its own file (google-reviews-settings-stub.php) because it
// lives in the SGS\Blocks namespace — mixing a namespaced class with this
// file's unnamespaced global-scope function stubs in one file is a PHP
// parse error, not a style choice.
require_once __DIR__ . '/google-reviews-settings-stub.php';

// ─────────────────────────────────────────────────────────────────────────
// Core functions the border-parity targets reach (BorderElementParityTest).
// Each behaves like core for the inputs those renders use.
// ─────────────────────────────────────────────────────────────────────────

if ( ! function_exists( 'wp_parse_url' ) ) {
	function wp_parse_url( string $url, int $component = -1 ) {
		return parse_url( $url, $component );
	}
}

if ( ! function_exists( 'esc_url_raw' ) ) {
	function esc_url_raw( $url, $protocols = null ): string {
		$url = trim( (string) $url );
		if ( '' === $url ) {
			return '';
		}
		$url = (string) preg_replace( '/[\x00-\x20\x7f"<>\\^`{|}]/', '', $url );
		if ( preg_match( '#^[a-z][a-z0-9+.-]*:#i', $url ) && ! preg_match( '#^(https?|ftp|mailto|tel|sms):#i', $url ) ) {
			return '';
		}
		return $url;
	}
}

if ( ! function_exists( 'do_blocks' ) ) {
	function do_blocks( string $content ): string {
		// The harness has no block registry: serialised block comments are dropped and the
		// inner markup is returned, which is what a render of static inner blocks yields.
		return (string) preg_replace( '/<!--\s*\/?wp:[^>]*-->\s*/', '', $content );
	}
}

if ( ! function_exists( 'wp_enqueue_script_module' ) ) {
	function wp_enqueue_script_module( string $id, string $src = '', array $deps = array(), $version = false ): void {
		// No-op: the harness has no script-module registry.
	}
}

if ( ! function_exists( 'generate_block_asset_handle' ) ) {
	function generate_block_asset_handle( string $block_name, string $field_name, int $index = 0 ): string {
		// Core's rule for a non-core block: "<namespace>-<name>-<field as kebab words>".
		$fields = array(
			'editorScript'     => 'editor-script',
			'script'           => 'script',
			'viewScript'       => 'view-script',
			'viewScriptModule' => 'view-script-module',
			'editorStyle'      => 'editor-style',
			'style'            => 'style',
			'viewStyle'        => 'view-style',
		);
		return str_replace( '/', '-', $block_name ) . '-' . ( $fields[ $field_name ] ?? $field_name ) . ( $index > 0 ? '-' . ( $index + 1 ) : '' );
	}
}

if ( ! function_exists( 'wp_validate_redirect' ) ) {
	function wp_validate_redirect( $location, $fallback_url = '' ) {
		// Core's rule in short: a relative path, or an http(s) URL on this site's host (home_url()).
		$location = trim( (string) $location );
		if ( '' === $location ) {
			return $fallback_url;
		}
		if ( '/' === $location[0] && ( ! isset( $location[1] ) || '/' !== $location[1] ) ) {
			return $location;
		}
		$host = wp_parse_url( $location, PHP_URL_HOST );
		$home = wp_parse_url( home_url(), PHP_URL_HOST );
		$ok   = in_array( wp_parse_url( $location, PHP_URL_SCHEME ), array( 'http', 'https' ), true ) && $host === $home;
		return $ok ? $location : $fallback_url;
	}
}

if ( ! function_exists( 'sanitize_title' ) ) {
	function sanitize_title( $title ): string {
		$title = strtolower( wp_strip_all_tags( (string) $title ) );
		$title = (string) preg_replace( '/[^a-z0-9\s_-]/', '', $title );
		// As WordPress does: whitespace and runs of hyphens collapse to one hyphen; underscores stay ('pa_size').
		return trim( (string) preg_replace( '/-+/', '-', (string) preg_replace( '/\s+/', '-', $title ) ), '-' );
	}
}

if ( ! function_exists( 'parse_blocks' ) ) {
	/**
	 * Minimal block-comment parser: blockName, attrs, innerBlocks, innerHTML (own text between
	 * the comments). Enough for heading discovery; it does not rebuild innerContent.
	 */
	function parse_blocks( string $content ): array {
		$root  = array( 'innerBlocks' => array() );
		$stack = array( &$root );
		$re    = '/<!--\s+(\/)?wp:([a-z0-9_\-]+(?:\/[a-z0-9_\-]+)?)\s*(\{.*?\})?\s*(\/)?-->/s';
		$pos   = 0;
		preg_match_all( $re, $content, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
		foreach ( $m as $hit ) {
			$text = substr( $content, $pos, $hit[0][1] - $pos );
			$top  = count( $stack ) - 1;
			if ( isset( $stack[ $top ]['blockName'] ) ) {
				$stack[ $top ]['innerHTML'] .= $text;
			}
			$pos = $hit[0][1] + strlen( $hit[0][0] );
			if ( '/' === $hit[1][0] ) {
				$done                           = array_pop( $stack );
				$top                            = count( $stack ) - 1;
				$stack[ $top ]['innerBlocks'][] = $done;
				continue;
			}
			$block = array(
				'blockName'   => $hit[2][0],
				'attrs'       => isset( $hit[3] ) && '' !== $hit[3][0] ? (array) json_decode( $hit[3][0], true ) : array(),
				'innerBlocks' => array(),
				'innerHTML'   => '',
			);
			if ( isset( $hit[4] ) && '/' === $hit[4][0] ) {
				$stack[ count( $stack ) - 1 ]['innerBlocks'][] = $block;
			} else {
				$stack[] = $block;
			}
		}
		return $root['innerBlocks'];
	}
}

if ( ! function_exists( '_n' ) ) {
	function _n( string $single, string $plural, $number, string $domain = 'default' ): string {
		return 1 === (int) $number ? $single : $plural;
	}
}

if ( ! function_exists( 'get_bloginfo' ) ) {
	function get_bloginfo( string $show = '', string $filter = 'raw' ): string {
		// The harness has no site: every bloginfo field is empty.
		return '';
	}
}

if ( ! function_exists( 'wpautop' ) ) {
	function wpautop( string $text, bool $br = true ): string {
		// Blank-line separated blocks become paragraphs; single newlines become <br /> when $br.
		$text = trim( str_replace( array( "\r\n", "\r" ), "\n", $text ) );
		if ( '' === $text ) {
			return '';
		}
		$out = '';
		foreach ( (array) preg_split( '/\n\s*\n/', $text ) as $para ) {
			$para = trim( (string) $para );
			$out .= '<p>' . ( $br ? nl2br( $para, false ) : $para ) . "</p>\n";
		}
		return $out;
	}
}

// Taxonomy functions read the registry the harness --taxonomies-file option sets in
// $GLOBALS['sgs_qa_taxonomies'] (name => {label, object_types, terms: [{term_id, slug, name}]}).
// Without it no taxonomy is registered, as on a bare WordPress with no post types.
if ( ! function_exists( 'taxonomy_exists' ) ) {
	function taxonomy_exists( $taxonomy ): bool {
		return isset( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ] );
	}
}

if ( ! function_exists( 'get_object_taxonomies' ) ) {
	function get_object_taxonomies( $object_type, string $output = 'names' ): array {
		$out = array();
		foreach ( (array) ( $GLOBALS['sgs_qa_taxonomies'] ?? array() ) as $name => $tax ) {
			if ( in_array( $object_type, (array) ( $tax['object_types'] ?? array() ), true ) ) {
				$out[] = $name;
			}
		}
		return $out;
	}
}

if ( ! function_exists( 'get_taxonomy' ) ) {
	function get_taxonomy( $taxonomy ) {
		if ( ! isset( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ] ) ) {
			return false;
		}
		$label = (string) ( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ]['label'] ?? $taxonomy );
		return (object) array(
			'name'   => $taxonomy,
			'labels' => (object) array( 'singular_name' => $label ),
		);
	}
}

if ( ! function_exists( 'get_terms' ) ) {
	function get_terms( $args = array() ) {
		$taxonomy = (string) ( $args['taxonomy'] ?? '' );
		$rows     = (array) ( $GLOBALS['sgs_qa_taxonomies'][ $taxonomy ]['terms'] ?? array() );
		if ( 'ids' === ( $args['fields'] ?? '' ) ) {
			return array_map( static fn( array $t ): int => (int) $t['term_id'], $rows );
		}
		return array_map( static fn( array $t ): object => (object) $t, $rows );
	}
}

if ( ! function_exists( 'is_email' ) ) {
	function is_email( $email ) {
		// A plain shape check (one @, a dotted domain, no spaces): enough for a render test, not core's full RFC rules.
		return is_string( $email ) && 1 === preg_match( '/^[^@\s]+@[^@\s]+\.[^@\s]+$/', $email ) ? $email : false;
	}
}

if ( ! function_exists( 'antispambot' ) ) {
	function antispambot( $email_address, $hex_encoding = 0 ) {
		// Core hides characters as HTML entities at random; the harness keeps the address readable so a test can match it.
		return (string) $email_address;
	}
}

// ─────────────────────────────────────────────────────────────────────────
// Core functions the motion part render-path gate's renders reach
// (scripts/check-motion-part-render-paths.py). Each behaves like core for the
// inputs those renders use.
// ─────────────────────────────────────────────────────────────────────────

if ( ! function_exists( 'number_format_i18n' ) ) {
	function number_format_i18n( $number, $decimals = 0 ) {
		// Core formats with the site locale's separators; the harness uses the en_GB ones.
		return number_format( (float) $number, absint( $decimals ), '.', ',' );
	}
}

if ( ! function_exists( 'get_the_post_thumbnail_url' ) ) {
	function get_the_post_thumbnail_url( $post = null, $size = 'post-thumbnail' ) {
		// The global post's `thumbnail_url` (a --post-file key standing in for its featured image), else false as core
		// returns for a post with no featured image.
		$current = $GLOBALS['sgs_qa_post'] ?? null;
		return is_object( $current ) && ! empty( $current->thumbnail_url ) ? (string) $current->thumbnail_url : false;
	}
}

if ( ! function_exists( 'sanitize_hex_color' ) ) {
	function sanitize_hex_color( $color ) {
		// Core's rule: a 3- or 6-digit hex colour with its hash, else null.
		return 1 === preg_match( '|^#([A-Fa-f0-9]{3}){1,2}$|', (string) $color ) ? (string) $color : null;
	}
}

if ( ! function_exists( 'wp_get_attachment_image_src' ) ) {
	function wp_get_attachment_image_src( $attachment_id, $size = 'thumbnail', $icon = false ) {
		// No media library in the harness: an attachment ID resolves to nothing, as core returns for an unknown ID.
		return false;
	}
}

if ( ! function_exists( 'has_term' ) ) {
	function has_term( $term = '', $taxonomy = '', $post = null ) {
		// The term slugs a --product-file (`terms`: taxonomy => slugs) or --post-file (`terms`) gives its own ID.
		$id = is_object( $post ) ? (int) ( $post->ID ?? 0 ) : (int) $post;
		foreach ( array( $GLOBALS['sgs_qa_product'] ?? null, isset( $GLOBALS['sgs_qa_post'] ) ? (array) $GLOBALS['sgs_qa_post'] : null ) as $source ) {
			if ( is_array( $source ) && (int) ( $source['id'] ?? $source['ID'] ?? 0 ) === $id ) {
				$slugs = (array) ( ( (array) ( $source['terms'] ?? array() ) )[ $taxonomy ] ?? array() );
				return '' === $term ? ! empty( $slugs ) : in_array( (string) $term, $slugs, true );
			}
		}
		return false;
	}
}

if ( ! function_exists( 'wp_get_attachment_image' ) ) {
	function wp_get_attachment_image( $attachment_id, $size = 'thumbnail', $icon = false, $attr = '' ) {
		// Core's contract for the inputs the renders use: '' when the attachment has no image URL, else an <img> carrying
		// the caller's attributes (class, loading, alt, aria-hidden). No srcset: the harness has no image sizes.
		$src = wp_get_attachment_image_url( $attachment_id, $size );
		if ( '' === $src ) {
			return '';
		}
		$attr = array_merge( array( 'src' => $src, 'alt' => '' ), is_array( $attr ) ? $attr : array() );
		$html = '<img';
		foreach ( $attr as $name => $value ) {
			$html .= ' ' . esc_attr( (string) $name ) . '="' . esc_attr( (string) $value ) . '"';
		}
		return $html . ' />';
	}
}

// SGS_QA_DECLARE_CLASSES (comma list of fully qualified class names) declares empty classes, so a test can stand in for a
// third-party plugin that a feature detects by class.
foreach ( array_filter( explode( ',', (string) getenv( 'SGS_QA_DECLARE_CLASSES' ) ) ) as $sgs_qa_class ) {
	$sgs_qa_pos = strrpos( $sgs_qa_class, chr( 92 ) );
	if ( false !== $sgs_qa_pos && ! class_exists( $sgs_qa_class, false ) ) {
		eval( 'namespace ' . substr( $sgs_qa_class, 0, $sgs_qa_pos ) . '; class ' . substr( $sgs_qa_class, $sgs_qa_pos + 1 ) . ' {}' ); // phpcs:ignore Squiz.PHP.Eval.Discouraged -- test stub.
	}
}

/*
 * Opt-in WordPress behaviour for the setting check (scripts/setting-record/). Each part runs only under its runner flag
 * (render-css-harness.php sets the global); without the flag every stub above behaves as before.
 */

/**
 * --render-block-filters / --print-footer: run the callbacks registered for `$tag` in priority order, when the runner
 * fires that tag (`$GLOBALS['sgs_qa_hook_fire']`). A filter passes its value on; an action's callbacks print.
 *
 * @param string $tag       Hook name.
 * @param array  $args      The value (filters) and the further arguments.
 * @param bool   $is_filter True for apply_filters().
 * @return mixed The filtered value (filters), null (actions).
 */
function sgs_qa_run_hooks( string $tag, array $args, bool $is_filter ) {
	$value = $is_filter ? ( $args[0] ?? null ) : null;
	if ( ! in_array( $tag, $GLOBALS['sgs_qa_hook_fire'] ?? array(), true ) || empty( $GLOBALS['sgs_qa_hook_table'][ $tag ] ) ) {
		return $value;
	}
	$by_priority = $GLOBALS['sgs_qa_hook_table'][ $tag ];
	ksort( $by_priority );
	foreach ( $by_priority as $callbacks ) {
		foreach ( $callbacks as $callback ) {
			list( $fn, $accepted ) = $callback;
			$call_args             = array_slice( $args, 0, max( 0, (int) $accepted ) );
			if ( $is_filter ) {
				$call_args[0] = $value;
				$value        = call_user_func_array( $fn, $call_args );
			} else {
				call_user_func_array( $fn, $call_args );
			}
		}
	}
	return $value;
}

/**
 * --wp-fidelity: a style-engine value as WordPress writes it (`var:preset|spacing|40` is `var(--wp--preset--spacing--40)`).
 *
 * @param string $value Raw value.
 * @return string
 */
function sgs_qa_style_engine_value( string $value ): string {
	if ( str_starts_with( $value, 'var:' ) ) {
		return 'var(--wp--' . str_replace( '|', '--', substr( $value, 4 ) ) . ')';
	}
	return $value;
}

/**
 * --wp-fidelity: get_block_wrapper_attributes() as WordPress builds it for the block being rendered
 * (`$GLOBALS['sgs_qa_current_block']`): the generated `wp-block-<namespace>-<name>` class (unless block.json sets
 * supports.className false), the saved `className` (unless supports.customClassName is false) and the `align<x>` class
 * when the block supports align. The caller's class and style come first, then the generated ones
 * (WP_Block_Supports::get_block_wrapper_attributes order), and style, class and id come before the caller's other
 * attributes.
 *
 * @param array $extra The caller's extra attributes.
 * @return string
 */
function sgs_qa_wrapper_attributes_as_wordpress( array $extra ): string {
	$current  = $GLOBALS['sgs_qa_current_block'] ?? array();
	$name     = (string) ( $current['name'] ?? '' );
	$attrs    = is_array( $current['attrs'] ?? null ) ? $current['attrs'] : array();
	$supports = is_array( $current['supports'] ?? null ) ? $current['supports'] : array();
	$classes  = array();
	if ( '' !== $name && false !== ( $supports['className'] ?? true ) ) {
		$classes[] = 'wp-block-' . str_replace( '/', '-', (string) preg_replace( '#^core/#', '', $name ) );
	}
	if ( ! empty( $attrs['className'] ) && false !== ( $supports['customClassName'] ?? true ) ) {
		$classes[] = (string) $attrs['className'];
	}
	if ( ! empty( $attrs['align'] ) && ! empty( $supports['align'] ) ) {
		$classes[] = 'align' . $attrs['align'];
	}
	$new = array( 'class' => implode( ' ', $classes ) );
	$out = array();
	foreach ( array( 'style', 'class', 'id' ) as $key ) {
		$a = (string) ( $extra[ $key ] ?? '' );
		$b = (string) ( $new[ $key ] ?? '' );
		if ( '' === $a && '' === $b ) {
			continue;
		}
		$out[ $key ] = ( '' === $a ) ? $b : ( ( '' === $b ) ? $a : $a . ' ' . $b );
	}
	foreach ( $extra as $key => $value ) {
		if ( ! in_array( $key, array( 'style', 'class', 'id' ), true ) ) {
			$out[ $key ] = $value;
		}
	}
	$parts = array();
	foreach ( $out as $key => $value ) {
		$parts[] = esc_attr( (string) $key ) . '="' . esc_attr( (string) $value ) . '"';
	}
	return implode( ' ', $parts );
}

/*
 * --wp-fidelity: WordPress functions and classes the plugin's own code calls and a plain render never needed. Each is
 * defined only under the flag, so without it a call to one is the undefined-function error it always was.
 */
if ( isset( $GLOBALS['sgs_qa_wp_fidelity'] ) ) {
	if ( ! function_exists( 'wp_get_attachment_url' ) ) {
		/**
		 * Core's contract: the URL of an attachment's file, false for an ID with no attachment. The harness has no media
		 * library, so an ID resolves only through --attachments-file (ID => URL) or a --product-file image (`image_id` +
		 * `image_url`), the same two sources wp_get_attachment_image_url() reads.
		 *
		 * @param int $attachment_id Attachment ID.
		 * @return string|false
		 */
		function wp_get_attachment_url( $attachment_id = 0 ) {
			$url = wp_get_attachment_image_url( $attachment_id, 'full' );
			return '' !== $url ? $url : false;
		}
	}

	if ( ! function_exists( 'get_attached_file' ) ) {
		/**
		 * Core's contract: the attachment's file path, false when it has none. The harness holds no uploads folder, so
		 * no attachment has a file (a caller that inlines an SVG file takes its own "not a readable file" path).
		 *
		 * @param int $attachment_id Attachment ID.
		 * @return string|false
		 */
		function get_attached_file( $attachment_id = 0 ) {
			return false;
		}
	}

	if ( ! function_exists( 'wp_get_registered_image_subsizes' ) ) {
		/**
		 * Core's default image sizes (what wp_get_registered_image_subsizes() returns on a site that registers none of its
		 * own): name => width, height, crop.
		 *
		 * @return array<string,array{width:int,height:int,crop:bool}>
		 */
		function wp_get_registered_image_subsizes(): array {
			return array(
				'thumbnail'    => array( 'width' => 150, 'height' => 150, 'crop' => true ),
				'medium'       => array( 'width' => 300, 'height' => 300, 'crop' => false ),
				'medium_large' => array( 'width' => 768, 'height' => 0, 'crop' => false ),
				'large'        => array( 'width' => 1024, 'height' => 1024, 'crop' => false ),
				'1536x1536'    => array( 'width' => 1536, 'height' => 1536, 'crop' => false ),
				'2048x2048'    => array( 'width' => 2048, 'height' => 2048, 'crop' => false ),
			);
		}
	}

	if ( ! function_exists( 'untrailingslashit' ) ) {
		function untrailingslashit( $value ) {
			return rtrim( (string) $value, "/\\" );
		}
	}

	if ( ! function_exists( 'get_queried_object' ) ) {
		/**
		 * The request's queried object: the --queried-file post (the same record is_singular() and get_queried_object_id()
		 * answer from) as the post it names, null when the request has none or that post is not in the harness.
		 *
		 * @return object|null
		 */
		function get_queried_object() {
			$queried = $GLOBALS['sgs_qa_queried'] ?? null;
			return is_array( $queried ) ? sgs_qa_find_post( (int) ( $queried['id'] ?? 0 ) ) : null;
		}
	}

	if ( ! function_exists( 'wp_get_global_styles' ) ) {
		/**
		 * The site's global styles at a path: the `styles` of the --global-settings-file tree when it has one, else the
		 * framework theme's own theme.json `styles` (the theme every site starts from; a site's saved snapshot sits over it
		 * and is not offline). Raw values, as core returns them (a `var:preset|...` reference stays).
		 *
		 * @param array $path    Path into `styles`.
		 * @param array $context Ignored.
		 * @return mixed
		 */
		function wp_get_global_styles( $path = array(), $context = array() ) {
			static $theme_styles = null;
			$styles = $GLOBALS['sgs_qa_global_settings']['styles'] ?? null;
			if ( ! is_array( $styles ) ) {
				if ( null === $theme_styles ) {
					$file         = dirname( __DIR__, 5 ) . '/theme/sgs-theme/theme.json';
					$decoded      = is_file( $file ) ? json_decode( (string) file_get_contents( $file ), true ) : null;
					$theme_styles = is_array( $decoded ) && is_array( $decoded['styles'] ?? null ) ? $decoded['styles'] : array();
				}
				$styles = $theme_styles;
			}
			foreach ( (array) $path as $segment ) {
				if ( ! is_array( $styles ) || ! array_key_exists( $segment, $styles ) ) {
					return array();
				}
				$styles = $styles[ $segment ];
			}
			return $styles;
		}
	}

	if ( ! function_exists( 'wp_salt' ) ) {
		function wp_salt( $scheme = 'auth' ) {
			return 'sgs-qa-salt-' . $scheme;
		}
	}

	if ( ! class_exists( 'WP_Block_List', false ) ) {
		/** Core's WP_Block_List: the object a WP_Block holds its inner blocks in (countable, iterable, indexable). */
		class WP_Block_List implements ArrayAccess, Iterator, Countable { // phpcs:ignore Generic.Files.OneObjectStructurePerFile.MultipleFound -- opt-in stand-in.
			/** @var array */
			private $blocks;
			public function __construct( $blocks = array() ) {
				$this->blocks = array_values( (array) $blocks );
			}
			public function offsetExists( $offset ): bool {
				return isset( $this->blocks[ $offset ] );
			}
			#[\ReturnTypeWillChange]
			public function offsetGet( $offset ) {
				return $this->blocks[ $offset ] ?? null;
			}
			public function offsetSet( $offset, $value ): void {
				if ( null === $offset ) {
					$this->blocks[] = $value;
				} else {
					$this->blocks[ $offset ] = $value;
				}
			}
			public function offsetUnset( $offset ): void {
				unset( $this->blocks[ $offset ] );
			}
			#[\ReturnTypeWillChange]
			public function rewind() {
				reset( $this->blocks );
			}
			#[\ReturnTypeWillChange]
			public function current() {
				return current( $this->blocks );
			}
			#[\ReturnTypeWillChange]
			public function key() {
				return key( $this->blocks );
			}
			#[\ReturnTypeWillChange]
			public function next() {
				return next( $this->blocks );
			}
			public function valid(): bool {
				return null !== key( $this->blocks );
			}
			public function count(): int {
				return count( $this->blocks );
			}
		}
	}

	if ( ! function_exists( 'did_action' ) ) {
		/**
		 * How many times the runner fired an action (`$GLOBALS['sgs_qa_did_action']`, kept by sgs_qa_fire_action()): code
		 * that queues its work for a hook that has not fired yet asks this, as WordPress's own callers do.
		 *
		 * @param string $hook_name Action name.
		 * @return int
		 */
		function did_action( $hook_name ) {
			return (int) ( $GLOBALS['sgs_qa_did_action'][ (string) $hook_name ] ?? 0 );
		}
	}

	if ( ! function_exists( 'wp_register_style' ) ) {
		function wp_register_style( $handle, $src = '', $deps = array(), $ver = false, $media = 'all' ): bool {
			$GLOBALS['sgs_qa_styles_registered'][ (string) $handle ] = true;
			return true;
		}
	}
}
