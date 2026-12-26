/**
 * Data layer for the shared IconPicker.
 *
 * Lucide (1,917), emoji (1,914) and WordPress-icon datasets are static JSON
 * assets fetched on demand — editor-only, never inlined into the JS bundle,
 * never enqueued on the frontend. The frontend renders from the PHP maps
 * (lucide-icons.php / wp-icons.php) so these JSON files are a preview mirror,
 * not a second source of truth (they are generated from the same source by
 * scripts/generate-icons.js).
 *
 * Asset URLs are provided by PHP via window.sgsBlocksData.iconAssets
 * (see includes/class-sgs-blocks.php).
 *
 * @package SGS\Blocks
 */

import { __ } from '@wordpress/i18n';
import { mergeSgsIcons } from './sgs-group';

const ASSETS =
	( typeof window !== 'undefined' &&
		window.sgsBlocksData &&
		window.sgsBlocksData.iconAssets ) ||
	{};

// Module-scope promise caches — each dataset is fetched at most once per
// editor session, then reused across every block instance and re-open.
let lucidePromise = null;
let emojiPromise = null;
let wpIconPromise = null;

/**
 * Fetch and parse a JSON asset.
 *
 * @param {string} url Absolute asset URL.
 * @return {Promise<any>} Parsed JSON.
 */
async function fetchJson( url ) {
	if ( ! url ) {
		throw new Error( 'Icon asset URL not configured' );
	}
	const res = await fetch( url );
	if ( ! res.ok ) {
		throw new Error( `HTTP ${ res.status }` );
	}
	return res.json();
}

/**
 * Load the Lucide SVG map + search aliases, merged with the SGS icon library
 * (assets/icons/sgs-icons.json). A missing or unreadable library is not an error:
 * the picker then shows Lucide alone, exactly as before.
 *
 * @return {Promise<{map:Object, tags:Object, names:string[], sgsNames:string[]}>} Lucide + SGS dataset.
 */
export function loadLucide() {
	if ( ! lucidePromise ) {
		lucidePromise = Promise.all( [
			fetchJson( ASSETS.lucide ),
			fetchJson( ASSETS.lucideTags ).catch( () => ( {} ) ),
			ASSETS.sgsIcons
				? fetchJson( ASSETS.sgsIcons ).catch( () => ( {} ) )
				: Promise.resolve( {} ),
		] )
			.then( ( [ map, tags, sgs ] ) =>
				mergeSgsIcons( { map, tags }, sgs )
			)
			.catch( ( err ) => {
				lucidePromise = null; // allow retry on next open
				throw err;
			} );
	}
	return lucidePromise;
}

/**
 * Load the flattened emoji dataset [{ c, n, g, k }].
 *
 * @return {Promise<Array>} Emoji list.
 */
export function loadEmoji() {
	if ( ! emojiPromise ) {
		emojiPromise = fetchJson( ASSETS.emoji ).catch( ( err ) => {
			emojiPromise = null;
			throw err;
		} );
	}
	return emojiPromise;
}

/**
 * Load the WordPress-icon SVG map { slug: svg }.
 *
 * @return {Promise<Object>} WordPress-icon map.
 */
export function loadWpIcons() {
	if ( ! wpIconPromise ) {
		wpIconPromise = fetchJson( ASSETS.wpIcons ).catch( ( err ) => {
			wpIconPromise = null;
			throw err;
		} );
	}
	return wpIconPromise;
}

/**
 * Icon sources offered by the picker, in tab order.
 * `key` matches the sgs/icon block's `iconSource` enum. An `optIn` source shows only when the caller lists it.
 */
export const ICON_SOURCES = [
	{ key: 'lucide', label: 'Lucide' },
	// Brand and contact marks from the shared registry (includes/data/brand-registry.json). Opt-in: only a block
	// whose render.php draws the 'brand' source (sgs/icon) lists it in `sources`; a picker with no `sources` prop
	// leaves it out, because that block's render cannot draw it.
	{ key: 'brand', label: __( 'Brands', 'sgs-blocks' ), optIn: true },
	{ key: 'emoji', label: 'Emoji' },
	{ key: 'wp-icon', label: 'WordPress' },
	{ key: 'dashicon', label: 'Dashicons' },
	// A client-supplied inline SVG (2026-09-28, framework-wide) — not a
	// browsable grid like the four sources above, so IconPicker.js renders a
	// distinct paste-and-sanitise UI for this one key rather than feeding it
	// through allItems/useWindowed. Stored value shape differs too:
	// { source: 'custom', svg } rather than { source, name }.
	{ key: 'custom', label: __( 'Custom SVG', 'sgs-blocks' ) },
	// Typed text drawn in the block's own font (an arrow, a row of stars): a text box, no grid. Stored as
	// { source: 'character', name }. Opt-in: only a block whose render.php prints it (sgs/button) lists it.
	{ key: 'character', label: __( 'Typed character', 'sgs-blocks' ), optIn: true },
];

/**
 * The sources a picker shows: the caller's list, else every source that is not opt-in.
 *
 * @param {string[]|undefined} sources The picker's `sources` prop.
 * @return {Array<{key:string,label:string,optIn?:boolean}>} Sources in tab order.
 */
export function enabledIconSources( sources ) {
	return ICON_SOURCES.filter( ( s ) =>
		sources ? sources.includes( s.key ) : ! s.optIn
	);
}

/**
 * Curated Dashicons slugs (font-rendered in admin — no SVG payload needed).
 * Dashicons are a legacy source; this covers the common business set. The
 * three big browsable libraries are Lucide + emoji + WordPress icons.
 */
export const DASHICONS = [
	'admin-home',
	'admin-users',
	'admin-settings',
	'admin-tools',
	'admin-site',
	'awards',
	'bell',
	'book',
	'businessman',
	'businesswoman',
	'calendar',
	'calendar-alt',
	'camera',
	'cart',
	'chart-area',
	'chart-bar',
	'chart-line',
	'chart-pie',
	'clipboard',
	'clock',
	'cloud',
	'coffee',
	'controls-play',
	'desktop',
	'download',
	'edit',
	'email',
	'email-alt',
	'external',
	'facebook',
	'flag',
	'format-image',
	'format-quote',
	'format-video',
	'groups',
	'heart',
	'id',
	'index-card',
	'info',
	'instagram',
	'laptop',
	'lightbulb',
	'location',
	'location-alt',
	'lock',
	'megaphone',
	'money-alt',
	'nametag',
	'no',
	'palmtree',
	'performance',
	'phone',
	'pressthis',
	'products',
	'shield',
	'shield-alt',
	'smartphone',
	'smiley',
	'star-filled',
	'star-half',
	'star-empty',
	'sos',
	'tablet',
	'tag',
	'thumbs-up',
	'thumbs-down',
	'tickets-alt',
	'twitter',
	'unlock',
	'update',
	'visibility',
	'warning',
	'welcome-learn-more',
	'yes',
	'yes-alt',
];
