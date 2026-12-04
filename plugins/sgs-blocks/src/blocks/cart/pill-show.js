import { resolveTier } from '../../utils';

/**
 * Whether the pill shows its icon on a device. A saved boolean (the setting before it went per device) means every
 * device; an object inherits up through tablet and mobile like the other per-device settings.
 *
 * @param {boolean|Object} pillShowIcon The saved setting.
 * @param {string}         tier         'desktop', 'tablet' or 'mobile'.
 * @return {boolean} True when the icon shows.
 */
export function pillIconOn( pillShowIcon, tier ) {
	const value =
		'object' === typeof pillShowIcon && null !== pillShowIcon
			? pillShowIcon
			: { desktop: !! pillShowIcon };
	return !! resolveTier( value, tier, false ).value;
}

/**
 * Whether the pill shows its word on a device. Unset shows it.
 *
 * @param {Object} pillShowWord The saved per-device object.
 * @param {string} tier         'desktop', 'tablet' or 'mobile'.
 * @return {boolean} True when the word shows.
 */
export function pillWordOn( pillShowWord, tier ) {
	return false !== resolveTier( pillShowWord, tier, true ).value;
}

/**
 * The icon setting as an object, so a per-device edit starts from a saved boolean's meaning.
 *
 * @param {boolean|Object} pillShowIcon The saved setting.
 * @return {Object} A {desktop,tablet,mobile} object.
 */
export function pillIconObject( pillShowIcon ) {
	return 'object' === typeof pillShowIcon && null !== pillShowIcon
		? pillShowIcon
		: { desktop: !! pillShowIcon };
}
