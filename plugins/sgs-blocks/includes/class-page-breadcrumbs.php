<?php
/**
 * SGS > Breadcrumbs: the breadcrumb trail as part of the site, not of each page.
 *
 * The site setting (option `sgs_breadcrumbs`) has three modes:
 *
 * - `placed` (the default): a trail shows only where someone placed an `sgs/breadcrumbs` block.
 * - `automatic`: every page of the chosen kinds shows the trail inside the top of its first section, over that
 *   section's background and in its text colour. Never on the front page, and never beside a trail the page or its
 *   template places.
 * - `off`: no trail anywhere, placed or not.
 *
 * It also names the layers no page shows. The look is one block: the `sgs/breadcrumbs` in the `breadcrumbs` template
 * part, edited in the Site Editor. In `automatic` mode a placed trail with no settings of its own takes that look too.
 *
 * Each page (post meta `_sgs_breadcrumbs`, src/blocks/extensions/page-breadcrumbs-panel.js) can hide its trail or some
 * layers, name the section before it, reword its own crumb and pick a colour.
 *
 * Placing the automatic trail: `find_section()` follows the page as WordPress renders it, from the `<main>` block into
 * its first section, and marks that block (`sgsPageTrail` on the parsed block). SGS_Container_Wrapper prints the trail
 * before the section's content band; a split `sgs/hero`, which has no band, prints it itself (`trail_for()`). A first
 * block that is no section gets the trail above it.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Class Page_Breadcrumbs
 */
final class Page_Breadcrumbs {

	/** The site setting. */
	const OPTION = 'sgs_breadcrumbs';

	/** The page's own setting. */
	const META = '_sgs_breadcrumbs';

	/** The template part holding the look. */
	const PART = 'breadcrumbs';

	/** Modes. */
	const MODE_PLACED    = 'placed';
	const MODE_AUTOMATIC = 'automatic';
	const MODE_OFF       = 'off';

	/** The trail's layers, in reading order. */
	const LAYERS = array( 'home', 'section', 'archive', 'term', 'current' );

	/** Kinds of view that are no post type. */
	const VIEW_ARCHIVE    = 'archive';
	const VIEW_SHOP       = 'shop';
	const VIEW_SEARCH     = 'search';
	const VIEW_SHOP_STEPS = 'shop-steps';

	/** Key set on the parsed block that shows the trail: `inside` or `above`. */
	const MARK = 'sgsPageTrail';

	/** Blocks that are page sections. */
	const SECTIONS = array( 'sgs/hero', 'sgs/container' );

	/** Blocks that only bring in other blocks: the first section is looked for inside them. */
	const PASS_THROUGH = array( 'core/post-content', 'core/template-part', 'core/pattern', 'core/block' );

	/** Blocks that draw a trail of their own. */
	const TRAIL_BLOCKS = array( 'sgs/breadcrumbs', 'woocommerce/breadcrumbs', 'core/breadcrumbs', 'yoast-seo/breadcrumbs', 'rank-math/breadcrumbs' );

	/**
	 * Where the search for the first section stands: `idle` (not inside `<main>` yet), `main`, or `done`.
	 *
	 * @var string
	 */
	private static $search = 'idle';

	/**
	 * A block that may be hidden, passed over with everything inside it, or null.
	 *
	 * @var array<string,mixed>|null
	 */
	private static $passed_over = null;

	/**
	 * Whether the trail itself is being drawn.
	 *
	 * @var bool
	 */
	private static $drawing = false;

	/**
	 * Hook everything.
	 *
	 * @return void
	 */
	public static function register(): void {
		\add_action( 'init', array( __CLASS__, 'register_data' ), 99 );
		\add_filter( 'render_block_data', array( __CLASS__, 'find_section' ), 20, 1 );
		\add_filter( 'render_block', array( __CLASS__, 'after_block' ), 8, 2 );
	}

	/**
	 * Forget the current page (tests).
	 *
	 * @return void
	 */
	public static function reset(): void {
		self::$search      = 'idle';
		self::$passed_over = null;
		self::$drawing     = false;
	}

	/**
	 * Register the site setting and the page setting. Late on `init`, when every post type exists.
	 *
	 * @return void
	 */
	public static function register_data(): void {
		\register_setting(
			'sgs_breadcrumbs',
			self::OPTION,
			array(
				'type'              => 'object',
				'default'           => self::site_defaults(),
				'sanitize_callback' => array( __CLASS__, 'sanitise_site' ),
			)
		);

		foreach ( \array_keys( self::post_types() ) as $post_type ) {
			\register_post_meta(
				$post_type,
				self::META,
				array(
					'type'              => 'object',
					'single'            => true,
					'default'           => self::page_defaults(),
					'sanitize_callback' => array( __CLASS__, 'sanitise_page' ),
					'auth_callback'     => static function ( $allowed, $meta_key, $post_id ): bool {
						return \current_user_can( 'edit_post', (int) $post_id );
					},
					'show_in_rest'      => array(
						'schema' => array(
							'type'                 => 'object',
							'additionalProperties' => false,
							'properties'           => array(
								'hide'         => array( 'type' => 'boolean' ),
								'hideLayers'   => array(
									'type'  => 'array',
									'items' => array(
										'type' => 'string',
										'enum' => self::LAYERS,
									),
								),
								'sectionLabel' => array( 'type' => 'string' ),
								'sectionUrl'   => array( 'type' => 'string' ),
								'label'        => array( 'type' => 'string' ),
								'colour'       => array( 'type' => 'string' ),
								'className'    => array( 'type' => 'string' ),
							),
						),
					),
				)
			);
		}
	}

	/**
	 * The post types that have pages of their own on the site.
	 *
	 * @return array<string,string> Name => plural label.
	 */
	public static function post_types(): array {
		$out = array();
		foreach ( \get_post_types( array( 'public' => true ), 'objects' ) as $type ) {
			if ( 'attachment' !== $type->name && \is_post_type_viewable( $type ) ) {
				$out[ $type->name ] = (string) $type->labels->name;
			}
		}
		return $out;
	}

	/**
	 * Every kind of view the automatic trail can cover.
	 *
	 * @return array<string,string> Value => label.
	 */
	public static function view_types(): array {
		$views                       = self::post_types();
		$views[ self::VIEW_ARCHIVE ] = \__( 'Blog, category and other list pages', 'sgs-blocks' );
		$views[ self::VIEW_SEARCH ]  = \__( 'Search results', 'sgs-blocks' );
		if ( \class_exists( 'WooCommerce' ) ) {
			$views[ self::VIEW_SHOP ]       = \__( 'Shop and product category pages', 'sgs-blocks' );
			$views[ self::VIEW_SHOP_STEPS ] = \__( 'Basket, checkout and account', 'sgs-blocks' );
		}
		return $views;
	}

	/**
	 * The site setting before anyone saves it.
	 *
	 * @return array{mode:string,types:string[],hideLayers:string[]}
	 */
	private static function site_defaults(): array {
		return array(
			'mode'       => self::MODE_PLACED,
			'types'      => array( 'page', 'post', 'product', self::VIEW_ARCHIVE, self::VIEW_SHOP, self::VIEW_SEARCH ),
			'hideLayers' => array(),
		);
	}

	/**
	 * The page setting before anyone saves it.
	 *
	 * @return array<string,mixed>
	 */
	private static function page_defaults(): array {
		return array(
			'hide'         => false,
			'hideLayers'   => array(),
			'sectionLabel' => '',
			'sectionUrl'   => '',
			'label'        => '',
			'colour'       => '',
			'className'    => '',
		);
	}

	/**
	 * Names from a submitted list, cleaned and without repeats.
	 *
	 * @param mixed $value Submitted value.
	 * @return string[]
	 */
	private static function names( $value ): array {
		$names = \array_map( 'sanitize_key', \array_filter( (array) $value, 'is_string' ) );
		return \array_values( \array_unique( \array_filter( $names, 'strlen' ) ) );
	}

	/**
	 * Clean the site setting. A key that is missing takes its default; the settings screen sends an empty `types` when
	 * every box is unticked.
	 *
	 * @param mixed $value Submitted value.
	 * @return array{mode:string,types:string[],hideLayers:string[]}
	 */
	public static function sanitise_site( $value ): array {
		$value = ( \is_array( $value ) ? $value : array() ) + self::site_defaults();
		$mode  = $value['mode'];
		return array(
			'mode'       => \in_array( $mode, array( self::MODE_AUTOMATIC, self::MODE_OFF ), true ) ? $mode : self::MODE_PLACED,
			'types'      => self::names( $value['types'] ),
			'hideLayers' => \array_values( \array_intersect( self::LAYERS, self::names( $value['hideLayers'] ?? array() ) ) ),
		);
	}

	/**
	 * Clean a page setting.
	 *
	 * @param mixed $value Submitted value.
	 * @return array<string,mixed>
	 */
	public static function sanitise_page( $value ): array {
		$value = \is_object( $value ) ? (array) $value : ( \is_array( $value ) ? $value : array() );
		$text  = static function ( string $key ) use ( $value ): string {
			return \is_scalar( $value[ $key ] ?? '' ) ? \sanitize_text_field( (string) ( $value[ $key ] ?? '' ) ) : '';
		};
		return array(
			'hide'         => ! empty( $value['hide'] ),
			'hideLayers'   => \array_values( \array_intersect( self::LAYERS, self::names( $value['hideLayers'] ?? array() ) ) ),
			'sectionLabel' => $text( 'sectionLabel' ),
			'sectionUrl'   => \esc_url_raw( $text( 'sectionUrl' ) ),
			'label'        => $text( 'label' ),
			'colour'       => $text( 'colour' ),
			'className'    => \implode( ' ', \array_filter( \array_map( 'sanitize_html_class', \explode( ' ', $text( 'className' ) ) ) ) ),
		);
	}

	/**
	 * The site setting in force.
	 *
	 * @return array{mode:string,types:string[],hideLayers:string[]}
	 */
	public static function site(): array {
		$saved = \get_option( self::OPTION );
		return self::sanitise_site( $saved );
	}

	/**
	 * The setting of the page being viewed. A list page reads the page it stands for (the posts page, the shop page).
	 *
	 * @return array<string,mixed>
	 */
	private static function page(): array {
		$id = 0;
		if ( \is_singular() ) {
			$id = (int) \get_queried_object_id();
		} elseif ( \is_home() ) {
			$id = (int) \get_option( 'page_for_posts' );
		} elseif ( \function_exists( 'is_shop' ) && \is_shop() ) {
			$id = (int) \wc_get_page_id( 'shop' );
		}
		$saved = $id > 0 ? \get_post_meta( $id, self::META, true ) : array();
		return self::sanitise_page( \is_array( $saved ) ? $saved : array() );
	}

	/**
	 * The kind of view being shown, as `types` names it; '' for one that never takes the automatic trail (the front
	 * page, a page that was not found).
	 *
	 * @return string
	 */
	private static function view(): string {
		if ( \is_front_page() || \is_404() ) {
			return '';
		}
		if ( \is_search() ) {
			return self::VIEW_SEARCH;
		}
		if ( \function_exists( 'is_shop' ) ) {
			if ( \is_shop() || \is_product_taxonomy() ) {
				return self::VIEW_SHOP;
			}
			if ( \is_cart() || \is_checkout() || \is_account_page() ) {
				return self::VIEW_SHOP_STEPS;
			}
		}
		if ( \is_home() || \is_archive() ) {
			return self::VIEW_ARCHIVE;
		}
		return \is_singular() ? (string) \get_post_type( \get_queried_object_id() ) : '';
	}

	/**
	 * Whether this is a visitor's page view: not the admin, the editor's previews (REST) or a feed.
	 *
	 * @return bool
	 */
	private static function is_page_view(): bool {
		return ! \is_admin() && ! ( \defined( 'REST_REQUEST' ) && REST_REQUEST ) && ! \is_feed();
	}

	/**
	 * Whether the page being viewed shows the automatic trail.
	 *
	 * @return bool
	 */
	private static function applies(): bool {
		$site = self::site();
		$view = self::view();
		return self::MODE_AUTOMATIC === $site['mode']
			&& '' !== $view
			&& \in_array( $view, $site['types'], true )
			&& ! self::page()['hide']
			&& ! self::page_places_a_trail();
	}

	/**
	 * Whether the page's template, a template part it uses, or its content places a trail.
	 *
	 * @return bool
	 */
	private static function page_places_a_trail(): bool {
		$template = (string) ( $GLOBALS['_wp_current_template_content'] ?? '' );
		$content  = \is_singular() ? (string) \get_post_field( 'post_content', \get_queried_object_id(), 'raw' ) : '';
		if ( self::holds_trail( $template ) || self::holds_trail( $content ) ) {
			return true;
		}
		if ( \preg_match_all( '/<!--\s+wp:template-part\s+(\{.*?\})\s+\/?-->/s', $template, $parts ) ) {
			foreach ( $parts[1] as $json ) {
				$attrs = \json_decode( $json, true );
				$slug  = \is_array( $attrs ) ? (string) ( $attrs['slug'] ?? '' ) : '';
				if ( '' === $slug || \in_array( $attrs['tagName'] ?? '', array( 'header', 'footer' ), true ) ) {
					continue;
				}
				if ( self::holds_trail( self::part_content( $slug ) ) ) {
					return true;
				}
			}
		}
		return false;
	}

	/**
	 * Whether block markup holds a block that draws a trail.
	 *
	 * @param string $markup Block markup.
	 * @return bool
	 */
	private static function holds_trail( string $markup ): bool {
		foreach ( self::TRAIL_BLOCKS as $name ) {
			if ( '' !== $markup && \has_block( $name, $markup ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * The markup of one of the theme's template parts, the site's own copy first.
	 *
	 * @param string $slug Part slug.
	 * @return string
	 */
	private static function part_content( string $slug ): string {
		$part = \get_block_template( \get_stylesheet() . '//' . $slug, 'wp_template_part' );
		return $part && \is_string( $part->content ) ? $part->content : '';
	}

	/**
	 * The settings of the trail that holds the site's look: the first `sgs/breadcrumbs` in the `breadcrumbs` part, without
	 * the crumb names, which belong to one page.
	 *
	 * @return array<string,mixed>
	 */
	private static function look(): array {
		$queue = \parse_blocks( self::part_content( self::PART ) );
		while ( $queue ) {
			$block = \array_shift( $queue );
			if ( 'sgs/breadcrumbs' === ( $block['blockName'] ?? '' ) ) {
				return \array_diff_key( (array) ( $block['attrs'] ?? array() ), \array_flip( array( 'middleCrumbLabel', 'middleCrumbUrl', 'currentCrumbLabel' ) ) );
			}
			$queue = \array_merge( $queue, (array) ( $block['innerBlocks'] ?? array() ) );
		}
		return array();
	}

	/**
	 * Follow the page to its first section and mark it (`render_block_data`, which WordPress runs on every block from
	 * the outside in, in reading order).
	 *
	 * @param mixed $parsed Parsed block.
	 * @return mixed
	 */
	public static function find_section( $parsed ) {
		if ( ! \is_array( $parsed ) || self::$drawing ) {
			return $parsed;
		}
		$name = (string) ( $parsed['blockName'] ?? '' );

		// A placed trail with no settings of its own takes the site's look.
		if ( 'sgs/breadcrumbs' === $name && empty( $parsed['attrs'] ) && self::is_page_view() && self::MODE_AUTOMATIC === self::site()['mode'] ) {
			$parsed['attrs'] = self::look();
			return $parsed;
		}

		if ( 'done' === self::$search || null !== self::$passed_over || '' === $name ) {
			return $parsed;
		}
		$attrs = (array) ( $parsed['attrs'] ?? array() );

		if ( 'idle' === self::$search ) {
			if ( 'main' === ( $attrs['tagName'] ?? '' ) ) {
				self::$search = self::is_page_view() && self::applies() ? 'main' : 'done';
				// A `<main>` with no blocks inside has no section to look for.
				if ( 'main' === self::$search && ! self::first_block( $parsed ) ) {
					self::$search = 'done';
				}
			}
			return $parsed;
		}

		if ( \in_array( $name, self::PASS_THROUGH, true ) ) {
			return $parsed;
		}
		if ( self::may_be_hidden( $attrs ) ) {
			self::$passed_over = $parsed;
			return $parsed;
		}
		if ( 'sgs/container' === $name && self::only_holds_sections( $parsed ) ) {
			return $parsed;
		}
		self::$search         = 'done';
		$parsed[ self::MARK ] = \in_array( $name, self::SECTIONS, true ) ? 'inside' : 'above';
		if ( 'above' === $parsed[ self::MARK ] ) {
			// Many `render_block` listeners write on the block's first tag (motion, custom CSS, visibility, anchors), so
			// the trail joins after all of them: WordPress runs `render_block_<name>` once every `render_block` listener
			// has, and this listener is the last one added to it.
			\remove_filter( 'render_block_' . $name, array( __CLASS__, 'above_block' ), PHP_INT_MAX );
			\add_filter( 'render_block_' . $name, array( __CLASS__, 'above_block' ), PHP_INT_MAX, 2 );
		}
		return $parsed;
	}

	/**
	 * A block has rendered (`render_block`): stop passing over it, and drop another plugin's placed trail where the site
	 * or the page hides trails.
	 *
	 * @param mixed $html  Rendered block.
	 * @param mixed $block Parsed block.
	 * @return mixed
	 */
	public static function after_block( $html, $block = null ) {
		if ( ! \is_array( $block ) || self::$drawing ) {
			return $html;
		}
		if ( null !== self::$passed_over && self::same_block( $block, self::$passed_over ) ) {
			self::$passed_over = null;
		}
		$name = (string) ( $block['blockName'] ?? '' );
		if ( 'sgs/breadcrumbs' !== $name && \in_array( $name, self::TRAIL_BLOCKS, true ) && self::hidden_here() ) {
			return '';
		}
		return $html;
	}

	/**
	 * The first block of a page that is no section has rendered and been written on (`render_block_<name>`): the trail
	 * goes above it.
	 *
	 * @param mixed $html  Rendered block.
	 * @param mixed $block Parsed block.
	 * @return mixed
	 */
	public static function above_block( $html, $block = null ) {
		if ( self::$drawing || ! \is_array( $block ) || 'above' !== ( $block[ self::MARK ] ?? '' ) || ! \is_string( $html ) ) {
			return $html;
		}
		$trail = self::draw();
		return '' === $trail ? $html : '<div class="sgs-page-trail sgs-page-trail--above">' . $trail . '</div>' . $html;
	}

	/**
	 * Whether two parsed blocks are the same block.
	 *
	 * @param array<string,mixed> $a Parsed block.
	 * @param array<string,mixed> $b Parsed block.
	 * @return bool
	 */
	private static function same_block( array $a, array $b ): bool {
		return ( $a['blockName'] ?? '' ) === ( $b['blockName'] ?? '' )
			&& ( $a['attrs'] ?? array() ) === ( $b['attrs'] ?? array() )
			&& ( $a['innerHTML'] ?? '' ) === ( $b['innerHTML'] ?? '' );
	}

	/**
	 * The first real block inside a block, or null.
	 *
	 * @param array<string,mixed> $parsed Parsed block.
	 * @return array<string,mixed>|null
	 */
	private static function first_block( array $parsed ): ?array {
		foreach ( (array) ( $parsed['innerBlocks'] ?? array() ) as $inner ) {
			if ( '' !== (string) ( $inner['blockName'] ?? '' ) ) {
				return $inner;
			}
		}
		return null;
	}

	/**
	 * Whether a container only stacks full-width sections: its content width is `full`, it lays its children out in no
	 * row or grid, and its first block is a section itself (or brings one in).
	 *
	 * @param array<string,mixed> $parsed Parsed `sgs/container`.
	 * @return bool
	 */
	private static function only_holds_sections( array $parsed ): bool {
		$attrs = (array) ( $parsed['attrs'] ?? array() );
		$width = $attrs['contentWidth'] ?? '';
		$width = \is_array( $width ) ? ( $width['desktop'] ?? '' ) : $width;
		$first = self::first_block( $parsed );
		if ( 'full' !== $width || null === $first ) {
			return false;
		}
		$layout = (string) ( $attrs['layout'] ?? '' );
		$column = 'column' === ( $attrs['flexDirection'] ?? '' );
		if ( 'grid' === $layout || ( 'flex' === $layout && ! $column ) ) {
			return false;
		}
		return \in_array( (string) $first['blockName'], \array_merge( self::SECTIONS, self::PASS_THROUGH ), true );
	}

	/**
	 * Whether a block's settings can keep it off the page for some visitors or on some devices.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 * @return bool
	 */
	private static function may_be_hidden( array $attrs ): bool {
		foreach ( $attrs as $key => $value ) {
			if ( ! empty( $value ) && ( 0 === \strpos( (string) $key, 'sgsHideOn' ) || 0 === \strpos( (string) $key, 'sgsCondition' ) ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Whether the site or the page being viewed shows no trail.
	 *
	 * @return bool
	 */
	private static function hidden_here(): bool {
		return self::is_page_view() && ( self::MODE_OFF === self::site()['mode'] || self::page()['hide'] );
	}

	/**
	 * Whether a block is the section that shows the trail.
	 *
	 * @param mixed $block A WP_Block.
	 * @return bool
	 */
	public static function shows_trail( $block ): bool {
		return \is_object( $block ) && 'inside' === ( $block->parsed_block[ self::MARK ] ?? '' );
	}

	/**
	 * The trail a section prints before its content, or '' for every other block.
	 *
	 * @param mixed $block The section's WP_Block.
	 * @return string HTML.
	 */
	public static function trail_for( $block ): string {
		return self::shows_trail( $block ) ? self::draw() : '';
	}

	/**
	 * Draw the trail in the site's look. A colour the look leaves unset is the section's own text colour.
	 *
	 * @return string HTML.
	 */
	private static function draw(): string {
		$attrs         = self::look() + array(
			'linkColour'      => 'currentColor',
			'linkColourHover' => 'currentColor',
			'linkUnderline'   => 'hover',
			'separatorColour' => 'currentColor',
			'currentColour'   => 'currentColor',
		);
		self::$drawing = true;
		try {
			return \trim(
				\render_block(
					array(
						'blockName'    => 'sgs/breadcrumbs',
						'attrs'        => $attrs,
						'innerBlocks'  => array(),
						'innerHTML'    => '',
						'innerContent' => array(),
					)
				)
			);
		} finally {
			self::$drawing = false;
		}
	}

	/**
	 * A trail's settings with the site's and the page's choices applied (`sgs/breadcrumbs` render.php), or null when no
	 * trail shows here. The editor's previews show the block as it is set.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return array<string,mixed>|null
	 */
	public static function settle( array $attributes ): ?array {
		if ( ! self::is_page_view() ) {
			return $attributes;
		}
		if ( self::hidden_here() ) {
			return null;
		}
		$page = self::page();
		if ( '' !== $page['sectionLabel'] ) {
			$attributes['middleCrumbLabel'] = $page['sectionLabel'];
			$attributes['middleCrumbUrl']   = $page['sectionUrl'];
		}
		if ( '' !== $page['label'] ) {
			$attributes['currentCrumbLabel'] = $page['label'];
		}
		if ( '' !== $page['colour'] ) {
			foreach ( array( 'linkColour', 'linkColourHover', 'separatorColour', 'currentColour' ) as $key ) {
				$attributes[ $key ]              = $page['colour'];
				$attributes[ $key . 'Gradient' ] = '';
			}
		}
		if ( '' !== $page['className'] ) {
			$attributes['pageClassName'] = $page['className'];
		}
		foreach ( \array_unique( \array_merge( self::site()['hideLayers'], $page['hideLayers'] ) ) as $layer ) {
			switch ( $layer ) {
				case 'home':
					$attributes['showHome'] = false;
					break;
				case 'section':
					$attributes['middleCrumbLabel'] = '';
					$attributes['hideParentCrumbs'] = true;
					break;
				case 'archive':
					$attributes['showArchiveCrumb']   = false;
					$attributes['hidePostsPageCrumb'] = true;
					break;
				case 'term':
					$attributes['showTermCrumb']     = false;
					$attributes['productPageCrumbs'] = 'none';
					break;
				case 'current':
					$attributes['showCurrentCrumb']  = false;
					$attributes['hideListPageCrumb'] = true;
					break;
			}
		}
		return $attributes;
	}

	/**
	 * The page that lists a post type, as a crumb: the shop page for products, the posts page for posts, else the type's
	 * archive. Null when the type has none.
	 *
	 * @param string $post_type Post type.
	 * @return array{label:string,url:string}|null Escaped label and address.
	 */
	public static function listing_crumb( string $post_type ): ?array {
		$page_id = 0;
		if ( 'product' === $post_type && \function_exists( 'wc_get_page_id' ) ) {
			$page_id = (int) \wc_get_page_id( 'shop' );
		} elseif ( 'post' === $post_type ) {
			$page_id = (int) \get_option( 'page_for_posts' );
		}
		if ( $page_id > 0 && 'publish' === \get_post_status( $page_id ) ) {
			return array(
				'label' => \esc_html( \get_the_title( $page_id ) ),
				'url'   => \esc_url( \get_permalink( $page_id ) ),
			);
		}
		$type = \get_post_type_object( $post_type );
		if ( 'post' === $post_type || ! $type || ! $type->has_archive ) {
			return null;
		}
		return array(
			'label' => \esc_html( $type->labels->name ),
			'url'   => \esc_url( \get_post_type_archive_link( $post_type ) ),
		);
	}

	/**
	 * A term as a crumb.
	 *
	 * @param object $term Term.
	 * @return array{label:string,url:string} Escaped label and address.
	 */
	public static function term_crumb( object $term ): array {
		$link = \get_term_link( $term, $term->taxonomy );
		return array(
			'label' => \esc_html( $term->name ),
			'url'   => \is_wp_error( $link ) ? '' : \esc_url( $link ),
		);
	}

	/**
	 * The terms above a term as crumbs, highest first.
	 *
	 * @param object $term Term.
	 * @return array<int,array{label:string,url:string}>
	 */
	public static function parent_term_crumbs( object $term ): array {
		$crumbs = array();
		if ( ! \is_taxonomy_hierarchical( $term->taxonomy ) ) {
			return $crumbs;
		}
		foreach ( \array_reverse( \get_ancestors( $term->term_id, $term->taxonomy, 'taxonomy' ) ) as $id ) {
			$parent = \get_term( $id, $term->taxonomy );
			if ( $parent && ! \is_wp_error( $parent ) ) {
				$crumbs[] = self::term_crumb( $parent );
			}
		}
		return $crumbs;
	}

	/**
	 * A post's own crumbs in one taxonomy: the term furthest down the tree (the first of those level), after the terms
	 * above it.
	 *
	 * @param object[] $terms The post's terms in one taxonomy.
	 * @return array<int,array{label:string,url:string}>
	 */
	public static function post_term_crumbs( array $terms ): array {
		$term  = null;
		$depth = -1;
		foreach ( $terms as $candidate ) {
			$level = \is_taxonomy_hierarchical( $candidate->taxonomy ) ? \count( \get_ancestors( $candidate->term_id, $candidate->taxonomy, 'taxonomy' ) ) : 0;
			if ( $level > $depth ) {
				$term  = $candidate;
				$depth = $level;
			}
		}
		return null === $term ? array() : \array_merge( self::parent_term_crumbs( $term ), array( self::term_crumb( $term ) ) );
	}
}
