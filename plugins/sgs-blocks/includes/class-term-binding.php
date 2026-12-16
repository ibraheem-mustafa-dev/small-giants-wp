<?php
/**
 * Block binding source: sgs/term (the category, tag or other term a block sits in).
 *
 * Inside core's Terms Query (core/terms-query > core/term-template), each term's copy of the inner blocks receives the
 * `termId` and `taxonomy` context. A block bound to `{ "source": "sgs/term", "args": { "key": "name" } }` shows that
 * term's name; `count` gives how many published items it holds and `description` its description (plain text). An
 * optional `format` places the value inside a sentence: its first `%s` becomes the value. Outside a term list, or with
 * an empty value, the source resolves to null, so the block keeps the text its author typed.
 *
 * The same term feeds sgs/button's `current-term` link source (includes/helpers-link-source.php): a link to the
 * term's archive, marked `aria-current="page"` when that archive is the page being shown.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Registers and resolves the sgs/term source, and finds the term a block sits in.
 */
final class Term_Binding {

	/** Keys the source resolves. */
	const KEYS = array( 'name', 'count', 'description' );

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
			'sgs/term',
			array(
				'label'              => \__( 'SGS Term', 'sgs-blocks' ),
				'get_value_callback' => array( __CLASS__, 'get_value' ),
				'uses_context'       => array( 'termId', 'taxonomy' ),
			)
		);
	}

	/**
	 * The term a block sits in, from the `termId` and `taxonomy` context core's Term Template gives each copy.
	 *
	 * @param array $context Block context.
	 * @return \WP_Term|null The term, or null outside a term list.
	 */
	public static function current_term( array $context ): ?\WP_Term {
		$term_id = isset( $context['termId'] ) ? (int) $context['termId'] : 0;
		if ( $term_id <= 0 ) {
			return null;
		}
		$taxonomy = isset( $context['taxonomy'] ) && \is_string( $context['taxonomy'] ) ? \sanitize_key( $context['taxonomy'] ) : '';
		$term     = \get_term( $term_id, $taxonomy );
		return $term instanceof \WP_Term ? $term : null;
	}

	/**
	 * Whether the page being shown is this term's archive.
	 *
	 * @param \WP_Term $term The term.
	 * @return bool
	 */
	public static function is_current_page( \WP_Term $term ): bool {
		if ( ! ( \is_category() || \is_tag() || \is_tax() ) ) {
			return false;
		}
		$shown = \get_queried_object();
		return $shown instanceof \WP_Term && (int) $shown->term_id === (int) $term->term_id;
	}

	/**
	 * The bound value, or null outside a term list or when the value is empty (the block then keeps its saved text).
	 *
	 * @param mixed  $source_args Binding args (`key`, optional `format`).
	 * @param mixed  $block       The block instance (its context carries the term).
	 * @param string $attribute   The bound attribute (unused).
	 * @return string|null
	 */
	public static function get_value( $source_args, $block = null, $attribute = '' ): ?string {
		unset( $attribute );
		$key = \is_array( $source_args ) && isset( $source_args['key'] ) && \is_string( $source_args['key'] ) ? $source_args['key'] : '';
		if ( ! \in_array( $key, self::KEYS, true ) ) {
			return null;
		}
		$context = \is_object( $block ) && isset( $block->context ) && \is_array( $block->context ) ? $block->context : array();
		$term    = self::current_term( $context );
		if ( null === $term ) {
			return null;
		}
		$raw   = 'name' === $key ? (string) $term->name : ( 'count' === $key ? (string) (int) $term->count : (string) $term->description );
		$value = \trim( \wp_strip_all_tags( \html_entity_decode( $raw, ENT_QUOTES, 'UTF-8' ) ) );
		if ( '' === $value ) {
			return null;
		}
		$format = isset( $source_args['format'] ) ? \sanitize_text_field( (string) $source_args['format'] ) : '';
		$at     = '' !== $format ? \strpos( $format, '%s' ) : false;
		$text   = false === $at ? $value : \substr( $format, 0, $at ) . $value . \substr( $format, $at + 2 );
		return \esc_html( $text );
	}
}
