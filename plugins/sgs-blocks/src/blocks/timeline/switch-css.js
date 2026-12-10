/**
 * The editor canvas's copy of the timeline's per-instance switch rules (`collapsePoint`). The rules themselves are the front end's:
 * includes/helpers-timeline-switch.php hands the editor the compiled switch template and its sentinels
 * (`window.sgsBlocksData.timelineSwitch`, sgs_timeline_switch_editor_data()), and this fills them in for one instance the way
 * sgs_timeline_switch_css() does. The device-preview frames are real widths, so the media queries behave there as on the page.
 *
 * @package
 */

import { UPPER_FRACTION } from '../../utils/breakpoints';

/**
 * The switch data the server published; undefined outside the editor or when the build has no template.
 *
 * @return {Object|undefined} The published data.
 */
const publishedData = () =>
	typeof window !== 'undefined'
		? window.sgsBlocksData?.timelineSwitch
		: undefined;

/**
 * The switch width a timeline sets: whole pixels, or 0 when it keeps the stylesheet's own width (mirrors
 * sgs_timeline_switch_width()).
 *
 * @param {*}      raw  The `collapsePoint` attribute.
 * @param {Object} data The published switch data.
 * @return {number} Width in px, 0 for the default.
 */
export function timelineSwitchWidth( raw, data = publishedData() ) {
	const max = data?.max ?? 4000;
	const fallback = data?.defaultWidth ?? 768;
	if ( raw === null || raw === '' || ! Number.isFinite( Number( raw ) ) ) {
		return 0;
	}
	const width = Math.round( Number( raw ) );
	return width < 1 || width > max || width === fallback ? 0 : width;
}

/**
 * The class that scopes one canvas instance's switch rules (the editor's twin of the root's unique class on the page).
 *
 * @param {string} clientId The block's client id.
 * @return {string} A class name.
 */
export const timelineSwitchScope = ( clientId ) => `sgs-tl-sw-${ clientId }`;

/**
 * The template filled in for one instance: the wide form from `width`, the narrow form below it, scoped to the instance.
 *
 * @param {string}  scope The instance's scope class (no dot).
 * @param {number}  width The switch width in px (timelineSwitchWidth() gives a valid one).
 * @param {Object=} data  The published switch data; defaults to what the server published.
 * @return {string} The rules, or '' when there is no template or the arguments are not valid.
 */
export function timelineSwitchCss( scope, width, data = publishedData() ) {
	const template = data?.template;
	if (
		! template ||
		! Number.isInteger( width ) ||
		width < 1 ||
		width > ( data.max ?? 4000 ) ||
		! /^[A-Za-z0-9_-]+$/.test( scope )
	) {
		return '';
	}
	return template
		.split( data.narrowFrom )
		.join( `${ width - 1 }${ UPPER_FRACTION }px` )
		.split( data.wideFrom )
		.join( `${ width }px` )
		.split( data.scopeSentinel )
		.join( scope );
}
