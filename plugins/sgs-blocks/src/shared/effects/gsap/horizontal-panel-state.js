/**
 * Tier G effect: what a horizontal-panel section publishes as it travels (Spec 38A FR-38A-36, FR-38A-38, FR-38A-39).
 *
 * Three outputs, each opt-out through its own parameter, written as custom properties and data attributes only:
 *  - progress: `--sgs-fx-progress` (0 to 1, travel only) on the element and `data-sgs-fx-progress-total` (the panel
 *    count), which `fx-scroll-progress.js`'s pin source reads for its bar and counter;
 *  - active panel: `data-sgs-fx-panel-active="true"` on the panel nearest the element's centre, so any part can
 *    style it (`[data-sgs-fx-panel-active] .year`), and `data-sgs-fx-panel-index` (its 1-based position) on the
 *    element, which `fx-scroll-progress.js`'s active-basis counter reads;
 *  - proximity focus: `--sgs-focus-s` and `--sgs-focus-op` on each panel, between the centre values and the edge
 *    values by distance from the centre, which `assets/css/motion.css`'s scale and opacity channels compose.
 *
 * Panels carry `data-sgs-fx-panel` while the effect runs so the stylesheet can address them on any markup.
 *
 * @package
 */

const PANEL_MARK = 'data-sgs-fx-panel';
const ACTIVE_MARK = 'data-sgs-fx-panel-active';
const INDEX_MARK = 'data-sgs-fx-panel-index';

/**
 * The focus scale and opacity of a panel a given distance from the centre.
 *
 * @param {number} ratio  Distance from the centre in fade distances (0 centred, 1 a whole `proximityReach` off).
 * @param {Object} params Parameters from `readParams`: `focusScale`, `edgeScale`, `focusOpacity`, `edgeOpacity`.
 * @return {{scale: number, opacity: number}} The values, at the edge values from a whole fade distance out.
 */
export function proximityAt( ratio, params ) {
	const t = Math.min( Math.max( ratio, 0 ), 1 );
	return {
		scale: params.focusScale + ( params.edgeScale - params.focusScale ) * t,
		opacity:
			params.focusOpacity +
			( params.edgeOpacity - params.focusOpacity ) * t,
	};
}

/**
 * The distance from the centre at which a panel takes the edge values.
 *
 * @param {Object} params      Parameters from `readParams`: `focusReach`, a share of the screen width, 0 when unset.
 * @param {number} panelWidth  The panel's layout width in pixels.
 * @param {number} screenWidth The screen's width in pixels.
 * @return {number} Pixels: the share of the screen when one is set, else one panel width.
 */
export function proximityReach( params, panelWidth, screenWidth ) {
	return params.focusReach > 0
		? params.focusReach * screenWidth
		: panelWidth;
}

/**
 * The index of the centre nearest `centre`.
 *
 * @param {number[]} centres Panel centres in viewport pixels.
 * @param {number}   centre  The element's centre.
 * @return {number} Index, or -1 for no panels.
 */
export function nearestIndex( centres, centre ) {
	let best = -1;
	let bestDistance = Infinity;
	centres.forEach( ( value, index ) => {
		const distance = Math.abs( value - centre );
		if ( distance < bestDistance ) {
			best = index;
			bestDistance = distance;
		}
	} );
	return best;
}

/**
 * Publish the outputs for one element's panels.
 *
 * @param {HTMLElement}   el     The element carrying `data-sgs-fx="horizontal-panel"`.
 * @param {HTMLElement[]} panels Its laid-out panels.
 * @param {Object}        params Parameters from `readParams`.
 * @return {{update: Function, clear: Function}} `update( travelProgress )` writes the outputs for a 0 to 1 travel
 *                                              progress; `clear()` removes everything this wrote.
 */
export function createState( el, panels, params ) {
	panels.forEach( ( panel ) => panel.setAttribute( PANEL_MARK, '' ) );
	if ( params.progress ) {
		el.setAttribute(
			'data-sgs-fx-progress-total',
			String( panels.length )
		);
	}
	let active = null;

	return {
		update( travelProgress ) {
			if ( params.progress ) {
				const value = Math.min( Math.max( travelProgress, 0 ), 1 );
				el.style.setProperty(
					'--sgs-fx-progress',
					String( Math.round( value * 10000 ) / 10000 )
				);
			}
			if ( ! params.active && ! params.focus ) {
				return;
			}
			const host = el.getBoundingClientRect();
			const centre = host.left + host.width / 2;
			const rects = panels.map( ( panel ) =>
				panel.getBoundingClientRect()
			);
			if ( params.active ) {
				const nearest = nearestIndex(
					rects.map( ( rect ) => rect.left + rect.width / 2 ),
					centre
				);
				const next = panels[ nearest ] || null;
				if ( nearest >= 0 ) {
					const index = String( nearest + 1 );
					if ( el.getAttribute( INDEX_MARK ) !== index ) {
						el.setAttribute( INDEX_MARK, index );
					}
				}
				if ( next !== active ) {
					active?.removeAttribute( ACTIVE_MARK );
					next?.setAttribute( ACTIVE_MARK, 'true' );
					active = next;
				}
			}
			if ( params.focus ) {
				panels.forEach( ( panel, index ) => {
					// Layout width: the panel's own scale must not feed back into its distance.
					const width = panel.offsetWidth || rects[ index ].width;
					const offset =
						rects[ index ].left + rects[ index ].width / 2 - centre;
					const reach = proximityReach(
						params,
						width,
						el.ownerDocument.defaultView.innerWidth
					);
					const { scale, opacity } = proximityAt(
						reach > 0 ? Math.abs( offset ) / reach : 1,
						params
					);
					panel.style.setProperty(
						'--sgs-focus-s',
						scale.toFixed( 4 )
					);
					panel.style.setProperty(
						'--sgs-focus-op',
						opacity.toFixed( 4 )
					);
				} );
			}
		},
		clear() {
			el.removeAttribute( 'data-sgs-fx-progress-total' );
			el.removeAttribute( INDEX_MARK );
			el.style.removeProperty( '--sgs-fx-progress' );
			panels.forEach( ( panel ) => {
				panel.removeAttribute( PANEL_MARK );
				panel.removeAttribute( ACTIVE_MARK );
				panel.style.removeProperty( '--sgs-focus-s' );
				panel.style.removeProperty( '--sgs-focus-op' );
			} );
			active = null;
		},
	};
}
