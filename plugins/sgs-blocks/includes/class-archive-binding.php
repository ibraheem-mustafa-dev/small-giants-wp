<?php
/**
 * Block binding source: sgs/archive (the archive page being shown).
 *
 * Lets one heading in an archive template name the listing it heads: bind `content` (sgs/heading) or `text` (sgs/text)
 * to `{ "source": "sgs/archive", "args": { "key": "title" } }`. Keys: `title` (the name of the category, tag or other
 * taxonomy term whose archive is shown, for example "Gifts" on /product-category/gifts/) and `description` (that term's
 * description, plain text). On an author's archive (/author/<name>/): `author` (the author's display name) and
 * `authorDescription` (their biographical info) and `authorJobTitle` (the job title on their profile, `Author_Job_Title`). On a search: `search` (the words searched for). On any listing page
 * (an archive or a search): `count` (how many posts it lists in all, across its pages). The optional `format` places
 * the value inside a sentence: its first `%s` becomes the value. Anywhere else (the shop page itself, a post type
 * archive for the term keys, a single page), or with an empty value, the source resolves to null, so the block keeps
 * the text its author typed ("The shop") as the fallback.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and resolves the sgs/archive binding source.
 */
final class Archive_Binding {

	/** Keys the source resolves. */
	const KEYS = array( 'title', 'description', 'author', 'authorDescription', 'authorJobTitle', 'search', 'count' );

	/**
	 * Wire hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_source' ) );
	}

	/**
	 * Register the source with core.
	 *
	 * @return void
	 */
	public static function register_source(): void {
		if ( ! \function_exists( 'register_block_bindings_source' ) ) {
			return;
		}
		\register_block_bindings_source(
			'sgs/archive',
			array(
				'label'              => \__( 'SGS Archive', 'sgs-blocks' ),
				'get_value_callback' => array( __CLASS__, 'get_value' ),
				'uses_context'       => array(),
			)
		);
	}

	/**
	 * The bound value, or null when the page is not the kind the key reads or the value is empty (the block then keeps
	 * its saved text).
	 *
	 * @param mixed $source_args Binding args (`key`, optional `format`, and for `count` an optional `formatOne` used
	 *                           when the count is 1: "%s post" beside "%s posts").
	 * @return string|null
	 */
	public static function get_value( $source_args ): ?string {
		$key = \is_array( $source_args ) && isset( $source_args['key'] ) && \is_string( $source_args['key'] ) ? \preg_replace( '/[^A-Za-z]/', '', $source_args['key'] ) : '';
		if ( ! \in_array( $key, self::KEYS, true ) ) {
			return null;
		}
		$raw = self::raw_value( $key );
		if ( null === $raw ) {
			return null;
		}
		$value = \trim( \wp_strip_all_tags( \html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' ) ) );
		if ( '' === $value ) {
			return null;
		}
		$format_key = ( 'count' === $key && '1' === $value && ! empty( $source_args['formatOne'] ) ) ? 'formatOne' : 'format';
		$format     = isset( $source_args[ $format_key ] ) ? \sanitize_text_field( (string) $source_args[ $format_key ] ) : '';
		$at     = '' !== $format ? \strpos( $format, '%s' ) : false;
		$text   = false === $at ? $value : \substr( $format, 0, $at ) . $value . \substr( $format, $at + 2 );
		return \esc_html( $text );
	}

	/**
	 * One key's raw value on the page being shown, or null when this page has none (wrong kind of page).
	 *
	 * @param string $key A key from KEYS.
	 * @return string|null
	 */
	private static function raw_value( string $key ): ?string {
		if ( 'title' === $key || 'description' === $key ) {
			if ( ! ( \is_category() || \is_tag() || \is_tax() ) ) {
				return null;
			}
			$term = \get_queried_object();
			if ( ! $term instanceof \WP_Term ) {
				return null;
			}
			return 'title' === $key ? (string) $term->name : (string) $term->description;
		}
		if ( 'author' === $key || 'authorDescription' === $key || 'authorJobTitle' === $key ) {
			if ( ! \is_author() ) {
				return null;
			}
			$author = \get_queried_object();
			if ( ! $author instanceof \WP_User ) {
				return null;
			}
			if ( 'authorJobTitle' === $key ) {
				return (string) \get_user_meta( (int) $author->ID, 'sgs_job_title', true );
			}
			return 'author' === $key ? (string) $author->display_name : (string) \get_the_author_meta( 'description', (int) $author->ID );
		}
		if ( 'search' === $key ) {
			return \is_search() ? (string) \get_search_query( false ) : null;
		}
		// count: every listing page (archive or search), counted across its pages.
		if ( ! ( \is_archive() || \is_search() || \is_home() ) ) {
			return null;
		}
		global $wp_query;
		return isset( $wp_query->found_posts ) ? (string) (int) $wp_query->found_posts : null;
	}
}
