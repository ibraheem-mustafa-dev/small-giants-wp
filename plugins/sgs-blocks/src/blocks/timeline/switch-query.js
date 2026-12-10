/**
 * The timeline's narrow-form media query (below the switch width): the same width includes/helpers-timeline-switch.php reads from
 * `collapsePoint` and prints on the root as `data-sgs-tl-switch`. A timeline without it switches at the framework's mobile
 * width (768px).
 *
 * @package
 */

import { QUERY_MOBILE, queryWidth } from '../../utils/breakpoints';

/**
 * The media query that matches while a timeline is in its narrow form.
 *
 * @param {HTMLElement} root The `.sgs-timeline` root.
 * @return {string} A media query for `matchMedia`.
 */
export function narrowQueryOf( root ) {
	const width = Number.parseInt( root?.dataset?.sgsTlSwitch ?? '', 10 );
	return Number.isFinite( width ) && width > 1
		? queryWidth( 'max', width - 1 )
		: QUERY_MOBILE;
}
