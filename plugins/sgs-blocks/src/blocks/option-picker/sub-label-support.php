<?php
/**
 * SGS Option Picker — tile-style + per-option sub-label helpers.
 *
 * Split out of render.php on purpose: render.php is already well past this
 * project's 300-line PHP budget, so new logic lives here instead of growing
 * it further (Wave B rule 13). Guarded with function_exists() the same way
 * as render-helpers.php, since a render.php-adjacent include can be required
 * by more than one block instance per request.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_option_picker_resolve_sub_label' ) ) {
	/**
	 * Reads a client-chosen term-meta key and returns a sanitised, single-line
	 * caption for the second line under an option's name (e.g. a frame size's
	 * "52 / 18 140" eye/bridge/temple measurement, FR "per-option sub-label").
	 *
	 * Generic by design: any client points `subLabelMetaKey` at any term-meta
	 * key on the picker's resolved WooCommerce attribute taxonomy — nothing
	 * here is site-specific. Returns '' when the setting is unset, the
	 * term carries no such meta, or the meta value is not a scalar, so the
	 * caller renders no second line (additive-safe, matches the swatch
	 * no-meta fallback already shipped for colour/image swatches).
	 *
	 * @param \WP_Term $term     The resolved attribute term.
	 * @param string   $meta_key Raw `subLabelMetaKey` attribute value.
	 * @return string Sanitised caption text, or '' when there is none.
	 */
	function sgs_option_picker_resolve_sub_label( \WP_Term $term, $meta_key ) {
		$safe_key = sanitize_key( (string) $meta_key );
		if ( '' === $safe_key ) {
			return '';
		}

		$raw = get_term_meta( $term->term_id, $safe_key, true );
		if ( ! is_string( $raw ) && ! is_numeric( $raw ) ) {
			return '';
		}

		return sanitize_text_field( (string) $raw );
	}
}

if ( ! function_exists( 'sgs_option_picker_product_caption_key' ) ) {
	/**
	 * The product meta key that holds one option's second line: `_sgs_opt_<attribute>_<option>_caption`.
	 *
	 * The key is built from the option's identity (the attribute's slug without its `pa_` prefix and the option's
	 * slug), never from the option's place in the list, so filtering, sorting or hiding an option cannot move a
	 * caption onto another option. Each part is lower-cased with every run of other characters read as one `_`
	 * (lib/catalogue-option-captions.mjs::captionMetaKey in the cloning route builds the same key).
	 *
	 * @param string $taxonomy Attribute taxonomy or slug (`pa_size` or `size`).
	 * @param string $option   The option's slug.
	 * @return string The key, or '' when either part is empty once normalised.
	 */
	function sgs_option_picker_product_caption_key( $taxonomy, $option ) {
		$norm = static function ( $part ) {
			return trim( (string) preg_replace( '/[^a-z0-9]+/', '_', strtolower( (string) $part ) ), '_' );
		};
		$attribute = $norm( preg_replace( '/^pa_/', '', strtolower( (string) $taxonomy ) ) );
		$option    = $norm( $option );
		return '' === $attribute || '' === $option ? '' : '_sgs_opt_' . $attribute . '_' . $option . '_caption';
	}
}

if ( ! function_exists( 'sgs_option_picker_resolve_product_sub_label' ) ) {
	/**
	 * The second line of one option read from the product's own meta (`subLabelSource` = `product-meta`): for a
	 * caption that differs per product and per option, such as a frame size's measurements.
	 *
	 * Returns '' when there is no product, no key or no scalar value, so the caller renders no second line.
	 *
	 * @param int    $product_id The product the picker belongs to.
	 * @param string $taxonomy   The picker's attribute taxonomy (`pa_size`).
	 * @param string $option     The option's slug.
	 * @return string Sanitised caption text, or ''.
	 */
	function sgs_option_picker_resolve_product_sub_label( $product_id, $taxonomy, $option ) {
		$key = sgs_option_picker_product_caption_key( $taxonomy, $option );
		if ( (int) $product_id <= 0 || '' === $key ) {
			return '';
		}
		$raw = get_post_meta( (int) $product_id, $key, true );
		if ( ! is_string( $raw ) && ! is_numeric( $raw ) ) {
			return '';
		}
		return sanitize_text_field( (string) $raw );
	}
}
