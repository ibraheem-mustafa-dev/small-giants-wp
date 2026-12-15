<?php
/**
 * Block binding source: sgs/post (the post a block shows).
 *
 * Lets an SGS block show the live data of one post, so a card designed once inside core's Query Loop (core/post-template)
 * shows each listed post, and a single-post template shows the post being read. Bind `content` (sgs/heading), `text`
 * (sgs/text, sgs/label), `label` or `url` (sgs/button) to `{ "source": "sgs/post", "args": { "key": "title" } }`.
 *
 * Which post: the loop's post (the `postId` context core/post-template gives each card, or the post of the loop being
 * run), else the post a single-post page shows. Anywhere else (a listing page outside its list, a search with no
 * results) the source resolves to null, so the block keeps the text its author typed.
 *
 * Keys (text): `title`, `excerpt` (the stored excerpt, else the start of the post), `date` and `modified` (in the
 * `dateFormat` argument, default the site's date format; `modified` is the publish date when the post was never
 * changed), `author` (display name), `authorDescription` (the author's biographical info), `authorJobTitle` (the job
 * title on the author's profile, `Author_Job_Title`), `category` (the first category), `readingTime` (whole minutes at
 * 200 words a minute, at least 1), `reviewer` (the reviewer's name and role from the post's review fields, `Blog_Schema`)
 * and `reviewedDate` (in `dateFormat`); a post nobody reviewed gives null for both. Keys (links): `link`, `authorUrl`,
 * `categoryUrl`, `shareWhatsapp` (a WhatsApp message holding the title and link), `shareEmail` (an email with the
 * title as subject and the link as body).
 *
 * `format` places values inside a sentence: `%s` becomes the key's value, and `{title}`, `{date}`, `{modified}`,
 * `{author}`, `{authorJobTitle}`, `{category}`, `{readingTime}`, `{reviewer}`, `{reviewedDate}` become those values
 * ("By {author} · {date} · {readingTime} min read"); `{authorLink}` becomes the author's name linked to their posts; and
 * `<strong>`/`<em>` in the format are kept. With `format` the key may be `line` (no value of its own); a line whose
 * every token is empty gives null. Text is escaped for rich text; a link is returned unescaped for the attribute and escaped by the block.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and resolves the sgs/post binding source, and names the post a block shows.
 */
final class Post_Binding {

	/** Keys that resolve to text. */
	const TEXT_KEYS = array( 'title', 'excerpt', 'date', 'modified', 'author', 'authorDescription', 'authorJobTitle', 'category', 'readingTime', 'reviewer', 'reviewedDate', 'line' );

	/** Keys that resolve to a link. */
	const LINK_KEYS = array( 'link', 'authorUrl', 'categoryUrl', 'shareWhatsapp', 'shareEmail' );

	/** Tokens a `format` may hold. */
	const TOKENS = array( 'title', 'date', 'modified', 'author', 'authorJobTitle', 'category', 'readingTime', 'reviewer', 'reviewedDate' );

	/** Words read in a minute, for `readingTime`. */
	const WORDS_PER_MINUTE = 200;

	/**
	 * The query whose loop last set up a post (the `the_post` action), so a block knows it is inside a list.
	 *
	 * @var \WP_Query|null
	 */
	private static $loop_query = null;

	/**
	 * Wire hooks.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_source' ) );
		\add_action( 'the_post', array( __CLASS__, 'record_loop' ), 10, 2 );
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
			'sgs/post',
			array(
				'label'              => \__( 'SGS Post', 'sgs-blocks' ),
				'get_value_callback' => array( __CLASS__, 'get_value' ),
				'uses_context'       => array( 'postId', 'postType' ),
			)
		);
	}

	/**
	 * `the_post` action: remember the query whose loop is running.
	 *
	 * @param mixed $post  The post set up.
	 * @param mixed $query The query running the loop.
	 * @return void
	 */
	public static function record_loop( $post, $query = null ): void {
		unset( $post );
		self::$loop_query = $query instanceof \WP_Query ? $query : null;
	}

	/**
	 * The ID of the post a block shows: the `postId` context, else the post of a loop still running, else the post a
	 * single-post page shows; 0 anywhere else.
	 *
	 * @param mixed $block The block instance (a WP_Block), or null.
	 * @return int
	 */
	public static function current_post_id( $block = null ): int {
		if ( \is_object( $block ) && isset( $block->context['postId'] ) && (int) $block->context['postId'] > 0 ) {
			return (int) $block->context['postId'];
		}
		if ( null !== self::$loop_query && ! empty( self::$loop_query->in_the_loop ) ) {
			$id = (int) \get_the_ID();
			if ( $id > 0 ) {
				return $id;
			}
		}
		if ( \is_singular() ) {
			return (int) \get_queried_object_id();
		}
		return 0;
	}

	/**
	 * The post a block shows, when it may be shown: published and public, or viewable by the current reader (a preview).
	 * A password-protected post shows nothing until it is unlocked.
	 *
	 * @param mixed $block The block instance, or null.
	 * @return \WP_Post|null
	 */
	public static function current_post( $block = null ) {
		$id = self::current_post_id( $block );
		if ( $id <= 0 ) {
			return null;
		}
		$post = \get_post( $id );
		if ( ! $post instanceof \WP_Post ) {
			return null;
		}
		$viewable = \is_post_publicly_viewable( $post ) || \current_user_can( 'read_post', $post->ID );
		if ( ! $viewable || \post_password_required( $post ) ) {
			return null;
		}
		return $post;
	}

	/**
	 * Whole minutes to read a post, at least 1. The words are read without rendering the post (a list page would
	 * otherwise load every block of every listed post): the saved markup, plus each block's text settings, which a
	 * dynamic block keeps in its attributes (those block.json marks `"role": "content"`, links and addresses left out).
	 *
	 * @param \WP_Post $post The post.
	 * @return int
	 */
	public static function reading_minutes( $post ): int {
		$content = (string) $post->post_content;
		$text    = \function_exists( 'has_blocks' ) && \has_blocks( $content ) ? self::blocks_text( \parse_blocks( $content ) ) : $content;
		$text    = \wp_strip_all_tags( \strip_shortcodes( $text ) );
		$words   = \preg_split( '/\s+/u', \trim( $text ), -1, PREG_SPLIT_NO_EMPTY );
		$count   = \is_array( $words ) ? \count( $words ) : 0;
		return \max( 1, (int) \ceil( $count / self::WORDS_PER_MINUTE ) );
	}

	/**
	 * The words a parsed block list holds: each block's own markup and its `content`-role text settings, then its inner
	 * blocks', space-separated.
	 *
	 * @param array $blocks Blocks from parse_blocks().
	 * @return string Markup and text, not yet stripped.
	 */
	public static function blocks_text( array $blocks ): string {
		$registry = \WP_Block_Type_Registry::get_instance();
		$parts    = array();
		foreach ( $blocks as $parsed ) {
			$parts[] = (string) ( $parsed['innerHTML'] ?? '' );
			$type    = empty( $parsed['blockName'] ) ? null : $registry->get_registered( $parsed['blockName'] );
			if ( $type && \is_array( $type->attributes ) ) {
				foreach ( $type->attributes as $name => $schema ) {
					$value = $parsed['attrs'][ $name ] ?? null;
					if ( 'content' === ( $schema['role'] ?? '' ) && \is_string( $value ) && ! \preg_match( '#^(?:[a-z][a-z0-9+.-]*:|/|\#)#i', $value ) ) {
						$parts[] = $value;
					}
				}
			}
			if ( ! empty( $parsed['innerBlocks'] ) ) {
				$parts[] = self::blocks_text( $parsed['innerBlocks'] );
			}
		}
		return \implode( ' ', $parts );
	}

	/**
	 * A link that shares a post: `whatsapp` or `email`; '' for any other network.
	 *
	 * @param string   $network `whatsapp` or `email`.
	 * @param \WP_Post $post    The post.
	 * @return string Unescaped URL.
	 */
	public static function share_url( string $network, $post ): string {
		$title = \html_entity_decode( \wp_strip_all_tags( \get_the_title( $post ) ), ENT_QUOTES, 'UTF-8' );
		$link  = (string) \get_permalink( $post );
		if ( '' === $link ) {
			return '';
		}
		if ( 'whatsapp' === $network ) {
			return 'https://wa.me/?text=' . \rawurlencode( \trim( $title . ' ' . $link ) );
		}
		if ( 'email' === $network ) {
			return 'mailto:?subject=' . \rawurlencode( $title ) . '&body=' . \rawurlencode( $link );
		}
		return '';
	}

	/**
	 * The first category of a post, or null.
	 *
	 * @param \WP_Post $post The post.
	 * @return \WP_Term|null
	 */
	private static function first_category( $post ) {
		$terms = \get_the_category( $post->ID );
		return \is_array( $terms ) && isset( $terms[0] ) && $terms[0] instanceof \WP_Term ? $terms[0] : null;
	}

	/**
	 * One key's raw (unescaped) value for a post; '' when the post has none.
	 *
	 * @param string   $key         The key.
	 * @param \WP_Post $post        The post.
	 * @param string   $date_format A PHP date format, or '' for the site's.
	 * @return string
	 */
	public static function raw_value( string $key, $post, string $date_format = '' ): string {
		switch ( $key ) {
			case 'title':
				return (string) \get_the_title( $post );
			case 'excerpt':
				return (string) \get_the_excerpt( $post );
			case 'date':
				return (string) \get_the_date( $date_format, $post );
			case 'modified':
				return (string) \get_the_modified_date( $date_format, $post );
			case 'author':
				return (string) \get_the_author_meta( 'display_name', (int) $post->post_author );
			case 'authorDescription':
				return (string) \get_the_author_meta( 'description', (int) $post->post_author );
			case 'authorJobTitle':
				return (string) \get_user_meta( (int) $post->post_author, 'sgs_job_title', true );
			case 'reviewer':
				$name = \trim( (string) \get_post_meta( $post->ID, '_sgs_reviewer_name', true ) );
				$role = \trim( (string) \get_post_meta( $post->ID, '_sgs_reviewer_role', true ) );
				return '' === $name ? '' : ( '' === $role ? $name : $name . ', ' . $role );
			case 'reviewedDate':
				$day = (string) \get_post_meta( $post->ID, '_sgs_reviewed_date', true );
				$ts  = '' !== $day ? \strtotime( $day ) : false;
				return false === $ts ? '' : (string) \wp_date( '' !== $date_format ? $date_format : (string) \get_option( 'date_format' ), $ts );
			case 'category':
				$term = self::first_category( $post );
				return $term ? (string) $term->name : '';
			case 'readingTime':
				return (string) self::reading_minutes( $post );
			case 'link':
				return (string) \get_permalink( $post );
			case 'authorUrl':
				return (string) \get_author_posts_url( (int) $post->post_author );
			case 'categoryUrl':
				$term = self::first_category( $post );
				$url  = $term ? \get_term_link( $term ) : '';
				return \is_string( $url ) ? $url : '';
			case 'shareWhatsapp':
				return self::share_url( 'whatsapp', $post );
			case 'shareEmail':
				return self::share_url( 'email', $post );
		}
		return '';
	}

	/**
	 * Plain text for rich text: markup stripped, entities decoded, then escaped once.
	 *
	 * @param string $raw Raw value.
	 * @return string
	 */
	private static function plain( string $raw ): string {
		return \esc_html( \trim( \wp_strip_all_tags( \html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' ) ) ) );
	}

	/**
	 * The bound value, or null when no post is shown here or the value is empty (the block then keeps its saved text).
	 *
	 * @param mixed  $source_args Binding args (`key`, optional `format`, `dateFormat`).
	 * @param mixed  $block       The block instance.
	 * @param string $attribute   The bound attribute.
	 * @return string|null
	 */
	public static function get_value( $source_args, $block = null, $attribute = '' ): ?string {
		unset( $attribute );
		$args = \is_array( $source_args ) ? $source_args : array();
		$key  = isset( $args['key'] ) && \is_string( $args['key'] ) ? \preg_replace( '/[^A-Za-z]/', '', $args['key'] ) : '';
		if ( ! \in_array( $key, self::TEXT_KEYS, true ) && ! \in_array( $key, self::LINK_KEYS, true ) ) {
			return null;
		}
		$post = self::current_post( $block );
		if ( null === $post ) {
			return null;
		}
		$date_format = isset( $args['dateFormat'] ) ? \sanitize_text_field( (string) $args['dateFormat'] ) : '';

		if ( \in_array( $key, self::LINK_KEYS, true ) ) {
			$url = self::raw_value( $key, $post );
			return '' !== \trim( $url ) && \function_exists( 'sgs_link_source_is_safe_url' ) && \sgs_link_source_is_safe_url( $url ) ? $url : null;
		}

		$format = isset( $args['format'] ) ? \trim(
			\wp_kses(
				(string) $args['format'],
				array(
					'strong' => array(),
					'em'     => array(),
				)
			)
		) : '';
		$value  = 'line' === $key ? '' : self::plain( self::raw_value( $key, $post, $date_format ) );
		if ( '' === $format ) {
			return '' === $value ? null : $value;
		}
		if ( 'line' !== $key && '' === $value ) {
			return null;
		}

		// The format's own words are escaped, its <strong>/<em> kept; each token becomes its escaped value.
		$parts  = \preg_split( '/(\{[A-Za-z]+\}|%s|<\/?(?:strong|em)>)/', $format, -1, PREG_SPLIT_DELIM_CAPTURE );
		$out    = '';
		$filled = 'line' !== $key;
		foreach ( (array) $parts as $part ) {
			if ( '%s' === $part ) {
				$out .= $value;
				continue;
			}
			if ( 1 === \preg_match( '/^<\/?(?:strong|em)>$/', $part ) ) {
				$out .= $part;
				continue;
			}
			if ( 1 === \preg_match( '/^\{([A-Za-z]+)\}$/', $part, $m ) ) {
				if ( 'authorLink' === $m[1] ) {
					$filled = true;
					$out   .= '<a href="' . \esc_url( self::raw_value( 'authorUrl', $post ) ) . '">' . self::plain( self::raw_value( 'author', $post ) ) . '</a>';
					continue;
				}
				if ( \in_array( $m[1], self::TOKENS, true ) ) {
					$token  = self::plain( self::raw_value( $m[1], $post, $date_format ) );
					$filled = $filled || '' !== $token;
					$out   .= $token;
					continue;
				}
			}
			$out .= \esc_html( $part );
		}
		$out = \trim( $out );
		return ( '' === $out || ! $filled ) ? null : $out;
	}
}
