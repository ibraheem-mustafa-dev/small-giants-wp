<?php
/**
 * The one-switch filter's settings and markup, shared by render.php.
 *
 * `sgs_filter_switch_config()` turns the block's attributes into what the switch needs (the query parameter it sets, the
 * term that means "on", its words), looking up the term's real display name so the default words read naturally for any
 * shop's attribute or tag rather than showing a raw slug. `sgs_filter_switch_markup()` prints the switch: a native
 * checkbox with `role="switch"`, drawn as a track and thumb by the theme's shop filter panel rules (the `.sgs-shop-filters__bool-filter` classes), so keyboard use and screen-reader state belong
 * to the real input.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_filter_switch_config' ) ) {
	/**
	 * Resolve the switch's settings, or null when it should print nothing.
	 *
	 * Nothing prints when the switch is off, the term is blank, an attribute switch has no attribute, or the taxonomy or
	 * term does not exist on this site.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return array{attribute:string,term:string,label:string,param:string}|null
	 */
	function sgs_filter_switch_config( array $attributes ): ?array {
		if ( ! ( $attributes['enabled'] ?? true ) ) {
			return null;
		}

		$attribute = sanitize_title( (string) ( $attributes['attribute'] ?? '' ) );
		$term_slug = sanitize_title( (string) ( $attributes['term'] ?? '' ) );
		$is_tag    = 'tag' === ( $attributes['source'] ?? 'attribute' );
		if ( ( '' === $attribute && ! $is_tag ) || '' === $term_slug || ! function_exists( 'taxonomy_exists' ) ) {
			return null;
		}

		$taxonomy = $is_tag ? 'product_tag' : 'pa_' . $attribute;
		if ( ! taxonomy_exists( $taxonomy ) ) {
			return null;
		}

		$term = get_term_by( 'slug', $term_slug, $taxonomy );
		if ( ! $term || is_wp_error( $term ) ) {
			return null;
		}

		$label = trim( (string) ( $attributes['label'] ?? '' ) );
		if ( '' === $label ) {
			/* translators: %s: attribute term name, e.g. "Polarised". */
			$label = sprintf( __( '%s only', 'sgs-blocks' ), $term->name );
		}

		return array(
			'attribute' => $attribute,
			'term'      => $term_slug,
			'label'     => $label,
			'param'     => $is_tag ? 'tags' : 'filter_' . $attribute,
		);
	}
}

if ( ! function_exists( 'sgs_filter_switch_markup' ) ) {
	/**
	 * The switch's markup, checked when the request already carries the term in its filter parameter.
	 *
	 * @param array{attribute:string,term:string,label:string,param:string} $config From sgs_filter_switch_config().
	 * @return string
	 */
	function sgs_filter_switch_markup( array $config ): string {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- a public filter parameter, read only.
		$raw     = isset( $_GET[ $config['param'] ] ) ? sanitize_text_field( wp_unslash( (string) $_GET[ $config['param'] ] ) ) : '';
		$checked = in_array( $config['term'], explode( ',', $raw ), true );
		return '<div class="sgs-shop-filters__bool-filter"><label class="sgs-shop-filters__bool-filter-label">'
			. '<input type="checkbox" role="switch" class="sgs-shop-filters__bool-filter-input sgs-focus-source"' . ( $checked ? ' checked' : '' ) . ' aria-checked="' . ( $checked ? 'true' : 'false' ) . '">'
			. '<span class="sgs-shop-filters__bool-filter-switch sgs-focus-proxy" aria-hidden="true"></span>'
			. '<span class="sgs-shop-filters__bool-filter-text">' . esc_html( $config['label'] ) . '</span></label></div>';
	}
}
