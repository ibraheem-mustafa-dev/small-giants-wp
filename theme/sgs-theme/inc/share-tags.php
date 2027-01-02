<?php
/**
 * The page's sharing tags (Open Graph and the X card): what WhatsApp, LinkedIn and Facebook show for a pasted link.
 *
 * Prints nothing when an SEO plugin prints its own, or when the product configurator has already printed the product's
 * (`sgs_share_tags_printed`, plugins/sgs-blocks/includes/configurator-head.php). A page hidden from search engines still
 * gets them: noindex governs search results, not the preview of a link somebody chose to send.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * Whether another plugin prints the sharing tags.
 *
 * Yoast, Rank Math, The SEO Framework, SEOPress, All in One SEO and Squirrly count while active; Slim SEO unless its
 * "Open Graph" feature is off; Jetpack when it has hooked its own tags. A site can decide for any other plugin with the
 * `sgs_seo_plugin_prints_share_tags` filter.
 *
 * @return bool
 */
function seo_plugin_prints_share_tags(): bool {
	$prints = defined( 'WPSEO_VERSION' )
		|| defined( 'RANK_MATH_VERSION' )
		|| function_exists( 'the_seo_framework' )
		|| defined( 'SEOPRESS_VERSION' )
		|| defined( 'AIOSEO_VERSION' )
		|| defined( 'SQ_VERSION' )
		|| false !== has_action( 'wp_head', 'jetpack_og_tags' );

	if ( ! $prints && defined( 'SLIM_SEO_VER' ) ) {
		$option   = get_option( 'slim_seo' );
		$features = is_array( $option ) ? ( $option['features'] ?? null ) : null;
		$prints   = empty( $features ) || in_array( 'open_graph', (array) $features, true );
	}

	/**
	 * Filters whether an SEO plugin prints the sharing tags.
	 *
	 * @param bool $prints True when a plugin prints them and the theme must stay silent.
	 */
	return (bool) apply_filters( 'sgs_seo_plugin_prints_share_tags', $prints );
}

/**
 * The page or post being shown, or null for an archive and for a front page that lists the latest posts.
 *
 * @return object|null
 */
function share_page(): ?object {
	if ( is_front_page() && is_home() ) {
		return null;
	}
	if ( is_home() ) {
		$id = (int) get_option( 'page_for_posts' );
	} elseif ( function_exists( 'is_shop' ) && is_shop() ) {
		$id = (int) wc_get_page_id( 'shop' );
	} elseif ( is_front_page() || is_singular() ) {
		$id = (int) get_queried_object_id();
	} else {
		return null;
	}
	return $id > 0 ? get_post( $id ) : null;
}

/**
 * The title a shared link shows: the site's name on the front page (its page title is usually just "Home"), else the
 * page's own title.
 *
 * @param object|null $page The page being shown.
 * @return string Plain text, entities decoded.
 */
function share_title( ?object $page ): string {
	if ( is_front_page() ) {
		$title = get_bloginfo( 'name' );
	} elseif ( $page ) {
		$title = get_the_title( $page->ID );
	} elseif ( is_category() || is_tag() || is_tax() ) {
		$title = single_term_title( '', false );
	} elseif ( is_post_type_archive() ) {
		$title = post_type_archive_title( '', false );
	} elseif ( is_archive() ) {
		$title = get_the_archive_title();
	} else {
		$title = get_bloginfo( 'name' );
	}
	return share_plain_text( (string) $title );
}

/**
 * Plain text from a value WordPress may have filtered into HTML, so esc_attr() encodes it once.
 *
 * @param string $text Text, possibly holding tags and entities ("Terms &#038; Conditions").
 * @return string
 */
function share_plain_text( string $text ): string {
	return trim( html_entity_decode( wp_strip_all_tags( $text ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
}

/**
 * The address the shared link stands for.
 *
 * @param object|null $page The page being shown.
 * @return string '' when the view has no one address.
 */
function share_url( ?object $page ): string {
	if ( is_front_page() ) {
		return (string) home_url( '/' );
	}
	if ( $page ) {
		return (string) get_permalink( $page->ID );
	}
	if ( is_category() || is_tag() || is_tax() ) {
		$link = get_term_link( get_queried_object() );
		return is_string( $link ) ? $link : '';
	}
	if ( is_post_type_archive() ) {
		$type = get_query_var( 'post_type' );
		return (string) get_post_type_archive_link( is_array( $type ) ? reset( $type ) : $type );
	}
	if ( is_author() ) {
		return (string) get_author_posts_url( (int) get_queried_object_id() );
	}
	return '';
}

/**
 * Print the sharing tags.
 */
function share_tags(): void {
	if ( is_404() || is_search() || did_action( 'sgs_share_tags_printed' ) || seo_plugin_prints_share_tags() ) {
		return;
	}

	$page        = share_page();
	$title       = share_title( $page );
	$url         = share_url( $page );
	$image       = share_picture( $page );
	$description = $page && post_password_required( $page ) ? '' : wp_strip_all_tags( page_description() );
	$locale      = preg_match( '/^([a-z]{2,3}_[A-Z]{2})/', (string) get_locale(), $found ) ? $found[1] : '';

	$type = 'website';
	if ( is_singular( 'post' ) ) {
		$type = 'article';
	} elseif ( is_singular( 'product' ) ) {
		$type = 'product';
	}

	$tags = array(
		'og:type'        => esc_attr( $type ),
		'og:title'       => esc_attr( $title ),
		'og:description' => esc_attr( $description ),
		'og:url'         => esc_url( $url ),
		'og:site_name'   => esc_attr( share_plain_text( (string) get_bloginfo( 'name' ) ) ),
		'og:locale'      => esc_attr( $locale ),
	);
	if ( $image ) {
		$alt = share_plain_text( (string) get_post_meta( $image['id'], '_wp_attachment_image_alt', true ) );

		$tags['og:image']        = esc_url( $image['url'] );
		$tags['og:image:width']  = $image['width'] > 0 ? (string) $image['width'] : '';
		$tags['og:image:height'] = $image['height'] > 0 ? (string) $image['height'] : '';
		$tags['og:image:alt']    = esc_attr( '' !== $alt ? $alt : $title );
	}

	foreach ( $tags as $property => $content ) {
		if ( '' !== $content ) {
			printf( '<meta property="%s" content="%s">' . "\n", esc_attr( $property ), $content ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
		}
	}

	// The wide card crops to a landscape frame, which suits a photo and cuts the head off a small square icon.
	$wide = $image && 'icon' !== $image['source'] && $image['width'] >= 600;
	printf( '<meta name="twitter:card" content="%s">' . "\n", esc_attr( $wide ? 'summary_large_image' : 'summary' ) );
}
// After the configurator's product tags (priority 11), so it can stand down for them.
add_action( 'wp_head', __NAMESPACE__ . '\share_tags', 12 );
