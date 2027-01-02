<?php
/**
 * The page's meta description when no SEO plugin prints one.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Whether an SEO plugin prints the page's meta description, so the theme must not
 * print a second one.
 *
 * Yoast and Rank Math count whenever active (the long-standing rule). Slim SEO
 * counts unless its Features tab has "Meta description" switched off. The SEO
 * Framework, SEOPress and All in One SEO count while active. A site can decide for
 * any other plugin with the `sgs_seo_plugin_prints_description` filter.
 *
 * @return bool
 */
function seo_plugin_prints_description(): bool {
	if ( defined( 'SLIM_SEO_VER' ) && ! defined( 'WPSEO_VERSION' ) && ! defined( 'RANK_MATH_VERSION' ) ) {
		$option   = get_option( 'slim_seo' );
		$features = is_array( $option ) ? ( $option['features'] ?? null ) : null;
		$prints   = empty( $features ) || in_array( 'meta_description', (array) $features, true );
	} else {
		$prints = defined( 'WPSEO_VERSION' )
			|| defined( 'RANK_MATH_VERSION' )
			|| defined( 'SLIM_SEO_VER' )
			|| function_exists( 'the_seo_framework' )
			|| defined( 'SEOPRESS_VERSION' )
			|| defined( 'AIOSEO_VERSION' );
	}

	/**
	 * Filters whether an SEO plugin prints the meta description.
	 *
	 * @param bool $prints True when a plugin prints it and the theme must stay silent.
	 */
	return (bool) apply_filters( 'sgs_seo_plugin_prints_description', $prints );
}

/**
 * The words describing the page being shown: the one source for the meta description and for og:description.
 *
 * @return string Raw text, which may hold HTML; '' when the page has none.
 */
function page_description(): string {
	if ( is_front_page() || is_home() ) {
		// The page shown here: on the posts page the global post is the loop's first post, not the page itself.
		$desc    = get_bloginfo( 'description' );
		$page_id = is_home() && ! is_front_page() ? (int) get_option( 'page_for_posts' ) : (int) get_queried_object_id();
		$page    = $page_id > 0 ? get_post( $page_id ) : null;
		if ( $page && ! empty( $page->post_excerpt ) ) {
			$desc = $page->post_excerpt;
		}
	} elseif ( is_singular() ) {
		// The opening words, else the excerpt: a page built from dynamic blocks keeps its words in block settings.
		$post = get_post();
		$desc = $post ? wp_trim_words( wp_strip_all_tags( $post->post_content ), 25, '...' ) : '';
		if ( '' === trim( $desc ) && $post && ! empty( $post->post_excerpt ) ) {
			$desc = $post->post_excerpt;
		}
	} elseif ( is_archive() ) {
		$desc = get_the_archive_description();
	} else {
		$desc = get_bloginfo( 'description' );
	}

	return (string) $desc;
}

/**
 * Output the meta description.
 * Prints nothing when an SEO plugin prints the description.
 */
function meta_description(): void {
	if ( seo_plugin_prints_description() ) {
		return;
	}

	$desc = page_description();

	if ( ! empty( $desc ) ) {
		printf(
			'<meta name="description" content="%s">' . "\n",
			esc_attr( wp_strip_all_tags( $desc ) )
		);
	}
}
add_action( 'wp_head', __NAMESPACE__ . '\meta_description', 1 );
