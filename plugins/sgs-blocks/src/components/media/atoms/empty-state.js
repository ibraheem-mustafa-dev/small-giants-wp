/**
 * `empty-state` atom: what an empty picture slot draws, logic half (Spec 49 §8, `EmptyState` and `EmptyLabel`). PHP twin:
 * `includes/media/atoms/empty-state.php`.
 *
 * Unset, an empty or deleted source prints nothing. `tile` draws the shared "no photo" tile (the label, else the picture icon)
 * in the slot's frame. The tile is markup, not CSS, so the C3 emitter prints nothing; its static rules are in
 * `assets/css/media-base.css`.
 *
 * @package SGS\Blocks
 */

import { scalar } from '../emit/core.js';

/**
 * C3 emitter: nothing (the tile is markup).
 *
 * @return {string} Always ''.
 */
export function emit() {
	return '';
}

/**
 * @param {*} value Candidate.
 * @return {string} `tile` or '' (nothing).
 */
export function validate( value ) {
	return 'tile' === value ? 'tile' : '';
}

/**
 * C4 rule: the tile's text shows only while the tile is chosen.
 *
 * @param {Object} attrs  Attributes.
 * @param {string} device Device.
 * @param {string} prefix Slot prefix.
 * @return {Object} By base: `{ state, hiddenReason }`.
 */
export function disclosure( attrs = {}, device = 'desktop', prefix = '' ) {
	const tile = 'tile' === scalar( attrs, { prefix }, 'EmptyState' );
	return {
		EmptyState: { state: 'shown', hiddenReason: null },
		EmptyLabel: tile
			? { state: 'shown', hiddenReason: null }
			: {
					state: 'omitted',
					hiddenReason:
						'The text applies when the empty picture shows a tile.',
			  },
	};
}
