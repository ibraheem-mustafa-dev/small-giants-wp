<?php
/**
 * Blog structured data: BlogPosting (and the reviewed WebPage) on a single post, ProfilePage on an author archive
 * (Spec 27 FR-27-E5).
 *
 * A post's BreadcrumbList comes from the `sgs/breadcrumbs` block. {@see Org_Website_Schema} prints the full Organization
 * only on the front page, so this graph carries its own short Organization node (name, home page and logo, under the same
 * `@id`) for `publisher` and `worksFor` to point at; with no site name it prints neither the node nor those references. It steps aside, as they do, when an SEO
 * plugin prints its own structured data ({@see Org_Website_Schema::seo_plugin_owns_schema()}), because such a plugin
 * prints its own Article and author nodes. The `sgs_blog_schema` filter changes or silences the graph.
 *
 * A post's reviewer (name, role, date) is stored in post meta set from the post editor's "Expert review" panel
 * (`src/blocks/extensions/post-review-panel.js`). `reviewedBy` and `lastReviewed` print only when a name and a date are
 * both set, so a post nobody has checked never claims a review.
 *
 * The builders (`graph`, `post_nodes`, `profile_page`) take plain arrays and read nothing from WordPress, so tests call
 * them directly; `context()` is the only reader.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Prints the blog's JSON-LD and registers the reviewer fields it reads.
 */
final class Blog_Schema {

	/** Post meta: the reviewer's name. */
	public const META_REVIEWER_NAME = '_sgs_reviewer_name';

	/** Post meta: the reviewer's role or credentials, e.g. "IBCLC lactation consultant". */
	public const META_REVIEWER_ROLE = '_sgs_reviewer_role';

	/** Post meta: the date the reviewer last checked the post, `YYYY-MM-DD`. */
	public const META_REVIEWED_DATE = '_sgs_reviewed_date';

	/**
	 * Hooks the output and the reviewer fields.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_meta' ) );
		\add_action( 'wp_head', array( __CLASS__, 'emit' ), 12 );
	}

	/**
	 * Registers the three reviewer fields on posts, editable through the REST API by anyone who may edit the post.
	 *
	 * @return void
	 */
	public static function register_meta(): void {
		$auth = static function ( $allowed, $meta_key, $post_id ): bool {
			return \current_user_can( 'edit_post', (int) $post_id );
		};
		foreach ( array( self::META_REVIEWER_NAME, self::META_REVIEWER_ROLE ) as $key ) {
			\register_post_meta(
				'post',
				$key,
				array(
					'type'              => 'string',
					'single'            => true,
					'default'           => '',
					'show_in_rest'      => true,
					'sanitize_callback' => 'sanitize_text_field',
					'auth_callback'     => $auth,
				)
			);
		}
		\register_post_meta(
			'post',
			self::META_REVIEWED_DATE,
			array(
				'type'              => 'string',
				'single'            => true,
				'default'           => '',
				'show_in_rest'      => true,
				'sanitize_callback' => array( __CLASS__, 'sanitize_date' ),
				'auth_callback'     => $auth,
			)
		);
	}

	/**
	 * A real calendar date as `YYYY-MM-DD`, or '' for anything else.
	 *
	 * @param mixed $value Submitted value.
	 * @return string
	 */
	public static function sanitize_date( $value ): string {
		$value = \is_string( $value ) ? \trim( $value ) : '';
		if ( ! \preg_match( '/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m ) ) {
			return '';
		}
		return \checkdate( (int) $m[2], (int) $m[3], (int) $m[1] ) ? $value : '';
	}

	/**
	 * Prints the graph for the current request, when there is one.
	 *
	 * @return void
	 */
	public static function emit(): void {
		if ( \is_admin() || \is_feed() || \wp_is_json_request() || \is_404() ) {
			return;
		}
		$graph = self::graph( self::context() );
		/**
		 * Filters the blog's JSON-LD graph before it prints. Return null to print nothing.
		 *
		 * @param array|null $graph The `@context` and `@graph` array, or null when the page has none.
		 */
		$graph = \apply_filters( 'sgs_blog_schema', $graph );
		if ( \is_array( $graph ) && ! empty( $graph['@graph'] ) ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- pre-encoded ld+json via Sgs_Schema::encode_jsonld() HEX flags, not HTML.
			echo Sgs_Schema::script_tag( $graph );
		}
	}

	/**
	 * The graph a request's context gives: null when an SEO plugin owns schema or the page is neither a published post
	 * nor an author archive.
	 *
	 * @param array $ctx { seo_owns: bool, kind: 'post'|'author'|null, home: string, language: string, org: { name, logo }, post?: array, author?: array }.
	 * @return array|null
	 */
	public static function graph( array $ctx ): ?array {
		if ( ! empty( $ctx['seo_owns'] ) ) {
			return null;
		}
		$org_node = self::organization( (array) ( $ctx['org'] ?? array() ), (string) ( $ctx['home'] ?? '' ) );
		$org      = $org_node ? array( '@id' => $org_node['@id'] ) : array();
		if ( 'post' === ( $ctx['kind'] ?? null ) && ! empty( $ctx['post'] ) ) {
			$nodes = self::post_nodes( $ctx['post'], $org, (string) ( $ctx['language'] ?? '' ) );
		} elseif ( 'author' === ( $ctx['kind'] ?? null ) && ! empty( $ctx['author'] ) ) {
			$nodes = array( self::profile_page( $ctx['author'], $org, (string) ( $ctx['language'] ?? '' ) ) );
		} else {
			return null;
		}
		if ( $org_node ) {
			$nodes[] = $org_node;
		}
		return array(
			'@context' => 'https://schema.org',
			'@graph'   => $nodes,
		);
	}

	/**
	 * The site's Organization node, under the `@id` {@see Org_Website_Schema} gives it, or an empty array when the site has
	 * no name (a nameless Organization is worse than none).
	 *
	 * @param array  $org  { name, logo }.
	 * @param string $home The home address, e.g. `https://example.test/`.
	 * @return array
	 */
	public static function organization( array $org, string $home ): array {
		$name = \trim( (string) ( $org['name'] ?? '' ) );
		if ( '' === $name ) {
			return array();
		}
		$home = \rtrim( $home, '/' ) . '/';
		return self::without_empty(
			array(
				'@type' => 'Organization',
				'@id'   => $home . '#organization',
				'name'  => $name,
				'url'   => $home,
				'logo'  => (string) ( $org['logo'] ?? '' ),
			)
		);
	}

	/**
	 * A post's BlogPosting, and its WebPage when a reviewer name and date are set.
	 *
	 * @param array  $post     { url, title, description, published, modified, images: string[], section, author: { name, url, job_title }, reviewer: { name, role, date } }.
	 * @param array  $org      The Organization reference, `{ "@id": ... }`.
	 * @param string $language The page language, e.g. `en-GB`.
	 * @return array[]
	 */
	public static function post_nodes( array $post, array $org, string $language ): array {
		$url     = (string) $post['url'];
		$article = array(
			'@type'            => 'BlogPosting',
			'@id'              => $url . '#article',
			'headline'         => (string) $post['title'],
			'description'      => (string) ( $post['description'] ?? '' ),
			'image'            => \array_values( \array_filter( (array) ( $post['images'] ?? array() ) ) ),
			'datePublished'    => (string) $post['published'],
			'dateModified'     => (string) $post['modified'],
			'author'           => self::person( (array) ( $post['author'] ?? array() ), $org ),
			'publisher'        => $org,
			'mainEntityOfPage' => array( '@id' => $url ),
			'articleSection'   => (string) ( $post['section'] ?? '' ),
			'inLanguage'       => $language,
		);
		$article = self::without_empty( $article );
		$nodes   = array( $article );

		$reviewer = (array) ( $post['reviewer'] ?? array() );
		$name     = \trim( (string) ( $reviewer['name'] ?? '' ) );
		$date     = self::sanitize_date( $reviewer['date'] ?? '' );
		if ( '' !== $name && '' !== $date ) {
			$nodes[] = array(
				'@type'        => 'WebPage',
				'@id'          => $url,
				'url'          => $url,
				'reviewedBy'   => self::without_empty(
					array(
						'@type'    => 'Person',
						'name'     => $name,
						'jobTitle' => \trim( (string) ( $reviewer['role'] ?? '' ) ),
					)
				),
				'lastReviewed' => $date,
			);
		}
		return $nodes;
	}

	/**
	 * An author archive's ProfilePage, whose main entity is the author.
	 *
	 * @param array  $author   { name, url, job_title, description }.
	 * @param array  $org      The Organization reference.
	 * @param string $language The page language.
	 * @return array
	 */
	public static function profile_page( array $author, array $org, string $language ): array {
		$url    = (string) $author['url'];
		$person = self::person( $author, $org ) + array( 'description' => (string) ( $author['description'] ?? '' ) );
		return self::without_empty(
			array(
				'@type'      => 'ProfilePage',
				'@id'        => $url,
				'url'        => $url,
				'inLanguage' => $language,
				'mainEntity' => self::without_empty( $person ),
			)
		);
	}

	/**
	 * A Person node for an author: the same `@id` on the post and the profile page, so the two link up.
	 *
	 * @param array $author { name, url, job_title }.
	 * @param array $org    The Organization reference.
	 * @return array
	 */
	private static function person( array $author, array $org ): array {
		$url = (string) ( $author['url'] ?? '' );
		return self::without_empty(
			array(
				'@type'    => 'Person',
				'@id'      => '' !== $url ? $url . '#person' : '',
				'name'     => (string) ( $author['name'] ?? '' ),
				'url'      => $url,
				'jobTitle' => (string) ( $author['job_title'] ?? '' ),
				'worksFor' => $org,
			)
		);
	}

	/**
	 * Drops empty strings and empty arrays, so no property prints with no value.
	 *
	 * @param array $node A node.
	 * @return array
	 */
	private static function without_empty( array $node ): array {
		return \array_filter(
			$node,
			static fn( $v ): bool => ! ( '' === $v || array() === $v || null === $v )
		);
	}

	/**
	 * Reads the current request into the shape {@see self::graph()} takes.
	 *
	 * @return array
	 */
	private static function context(): array {
		$ctx = array(
			'seo_owns' => Org_Website_Schema::seo_plugin_owns_schema(),
			'kind'     => null,
			'home'     => \home_url( '/' ),
			'language' => \str_replace( '_', '-', \get_locale() ),
			'org'      => array(
				'name' => \wp_strip_all_tags( (string) \get_bloginfo( 'name' ) ),
				'logo' => Org_Website_Schema::resolve_logo_url(),
			),
		);
		if ( \is_singular( 'post' ) ) {
			$post = \get_queried_object();
			// A password-protected post prints nothing: its headline, date and picture stay behind the password.
			if ( $post instanceof \WP_Post && 'publish' === \get_post_status( $post ) && '' === (string) $post->post_password ) {
				$ctx['kind'] = 'post';
				$ctx['post'] = self::post_data( $post );
			}
		} elseif ( \is_author() ) {
			$user = \get_queried_object();
			if ( $user instanceof \WP_User ) {
				$ctx['kind']   = 'author';
				$ctx['author'] = self::author_data( (int) $user->ID ) + array( 'description' => (string) \get_the_author_meta( 'description', $user->ID ) );
			}
		}
		return $ctx;
	}

	/**
	 * A published post's facts.
	 *
	 * @param \WP_Post $post The post.
	 * @return array
	 */
	private static function post_data( \WP_Post $post ): array {
		$categories = \get_the_category( $post->ID );
		$thumb      = (int) \get_post_thumbnail_id( $post );
		return array(
			'url'         => (string) \get_permalink( $post ),
			'title'       => \wp_strip_all_tags( \get_the_title( $post ) ),
			'description' => self::description( $post ),
			'published'   => (string) \get_the_date( 'c', $post ),
			'modified'    => (string) \get_the_modified_date( 'c', $post ),
			'images'      => $thumb ? array( (string) \wp_get_attachment_image_url( $thumb, 'full' ) ) : array(),
			'section'     => ! empty( $categories ) ? (string) $categories[0]->name : '',
			'author'      => self::author_data( (int) $post->post_author ),
			'reviewer'    => array(
				'name' => (string) \get_post_meta( $post->ID, self::META_REVIEWER_NAME, true ),
				'role' => (string) \get_post_meta( $post->ID, self::META_REVIEWER_ROLE, true ),
				'date' => (string) \get_post_meta( $post->ID, self::META_REVIEWED_DATE, true ),
			),
		);
	}

	/**
	 * A post's summary: its own excerpt, else the first 55 words of its text. Read from the stored fields, never through
	 * `get_the_excerpt()`, whose filters render the post's blocks inside `wp_head`.
	 *
	 * @param \WP_Post $post The post.
	 * @return string
	 */
	private static function description( \WP_Post $post ): string {
		$text = '' !== \trim( (string) $post->post_excerpt ) ? (string) $post->post_excerpt : \strip_shortcodes( (string) $post->post_content );
		return \wp_trim_words( \wp_strip_all_tags( $text ), 55, '…' );
	}

	/**
	 * An author's name, archive address and job title.
	 *
	 * @param int $user_id The user.
	 * @return array
	 */
	private static function author_data( int $user_id ): array {
		return array(
			'name'      => (string) \get_the_author_meta( 'display_name', $user_id ),
			'url'       => (string) \get_author_posts_url( $user_id ),
			'job_title' => (string) \get_user_meta( $user_id, Author_Job_Title::META_KEY, true ),
		);
	}
}
