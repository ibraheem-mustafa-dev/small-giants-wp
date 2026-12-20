<?php
/**
 * `empty-state` atom: what an empty picture slot draws (Spec 49 §8, `{prefix}EmptyState` and `{prefix}EmptyLabel`), PHP twin of
 * `src/components/media/atoms/empty-state.js`.
 *
 * Unset (the default) an empty or deleted source prints nothing, as before. Set to `tile`, the slot draws the shared "no photo"
 * tile (`includes/product-card-no-photo.php::sgs_product_card_no_photo_markup()`: the label when `{prefix}EmptyLabel` is set, else
 * the picture icon) inside the slot's own frame, so the frame's Ratio, Width, Height, radius, border and shadow shape it like a picture.
 * The tile prints markup, not CSS: the atom's C3 emitter returns '' (see `includes/media/emit-none.php`) and the tile's own static
 * rules live in `assets/css/media-base.css`.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/media-values.php';
require_once dirname( __DIR__, 2 ) . '/product-card-no-photo.php';

if ( ! function_exists( 'sgs_media_atom_empty_state_mode' ) ) {
	/**
	 * What the slot draws when it has no source.
	 *
	 * @param array $slot  Slot `{prefix, kinds, context}`.
	 * @param array $attrs Block attributes.
	 * @return string 'tile' or '' (nothing).
	 */
	function sgs_media_atom_empty_state_mode( array $slot, array $attrs ): string {
		$value = sgs_media_scalar( $attrs, $slot, 'EmptyState' );
		return 'tile' === $value ? 'tile' : '';
	}
}

if ( ! function_exists( 'sgs_media_atom_empty_state_markup' ) ) {
	/**
	 * The empty slot's markup: one media-level element holding the shared no-photo tile. The outer element is a span, so the tile
	 * inside it is a span too (a div inside a span is invalid HTML). A set label is real text and is exposed to assistive tech; the
	 * label-less picture icon is decorative and hidden from it.
	 *
	 * @param array $slot  Slot `{prefix, kinds, context}`.
	 * @param array $attrs Block attributes.
	 * @return string Escaped HTML.
	 */
	function sgs_media_atom_empty_state_markup( array $slot, array $attrs ): string {
		// An item of a repeated set (context `item`) names its own tile with its alt text; the block-level label is the fallback for an item with none, and for any other slot.
		$label = 'item' === ( $slot['context'] ?? '' ) ? trim( (string) sgs_media_scalar( $attrs, $slot, 'Alt' ) ) : '';
		if ( '' === $label ) {
			$label = trim( (string) sgs_media_scalar( $attrs, $slot, 'EmptyLabel' ) );
		}
		$tile = sgs_product_card_no_photo_markup(
			array( 'noImageLabel' => $label ),
			array(
				'tag'        => 'span',
				'decorative' => '' === $label,
			)
		);
		return '<span class="sgs-media-el sgs-media-empty">' . $tile . '</span>';
	}
}

if ( ! function_exists( 'sgs_media_atom_empty_state_disclosure' ) ) {
	/**
	 * C4 rule: the tile's text shows only while the tile is chosen.
	 *
	 * @param array  $attrs  Attributes.
	 * @param string $device Device.
	 * @param string $prefix Slot prefix.
	 * @return array<string,array{state:string,hiddenReason:?string}> By base.
	 */
	function sgs_media_atom_empty_state_disclosure( array $attrs, string $device = 'desktop', string $prefix = '' ): array {
		$tile = 'tile' === sgs_media_scalar( $attrs, array( 'prefix' => $prefix ), 'EmptyState' );
		return array(
			'EmptyState' => array(
				'state'        => 'shown',
				'hiddenReason' => null,
			),
			'EmptyLabel' => $tile
				? array(
					'state'        => 'shown',
					'hiddenReason' => null,
				)
				: array(
					'state'        => 'omitted',
					'hiddenReason' => __( 'The text applies when the empty picture shows a tile.', 'sgs-blocks' ),
				),
		);
	}
}
