#!/usr/bin/env node
/**
 * Every part of a menu item follows the item's state (sgs/nav-bar-menu, sgs/nav-drawer-menu).
 *
 *   node plugins/sgs-blocks/scripts/check-nav-state-matrix.mjs [--plugin <sgs-blocks dir>] [--verbose]
 *
 * Renders both menu blocks offline through their real render.php (scripts/qa/lib/render-css-harness.php), loads the
 * markup with the block and theme stylesheets in a browser, puts each top-level item in each state with a real pointer
 * and keyboard, and reads what paints. The states, the items and the parts are generated, not listed per part: every
 * element of an item that draws text or an icon must take the item's text colour, whatever its class, and the line and
 * the background must each show the state's colour across the whole item, arrow included. Only the parts in
 * OWN_COLOUR (they have their own colour setting) are left out. On the bar it also checks that every point of an item
 * with an arrow clicks the link or the arrow button, and that keyboard focus on the link rings the whole item.
 *
 * Exit 0 when every cell passes, 1 when one fails, 2 when the check could not run.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire( import.meta.url );
const argv = process.argv.slice( 2 );
const arg = ( name ) => ( argv.includes( name ) ? argv[ argv.indexOf( name ) + 1 ] : null );
const PLUGIN = resolve( arg( '--plugin' ) ?? join( dirname( fileURLToPath( import.meta.url ) ), '..' ) );
const THEME = resolve( PLUGIN, '../../theme/sgs-theme' );
const VERBOSE = argv.includes( '--verbose' );

/** Parts with a colour setting of their own, which need not take the item's. */
const OWN_COLOUR = /__(badge|ornament|media|sublink-marker)\b/;

const C = {
	itemColour: '#101010',
	itemColourHover: '#202020',
	itemColourCurrent: '#303030',
	itemColourOpen: '#404040',
	itemBg: '#a0a0a0',
	itemBgHover: '#b0b0b0',
	itemBgCurrent: '#c0c0c0',
	itemBgOpen: '#d0d0d0',
	itemBorderColour: '#e00000',
	itemBorderColourHover: '#00e000',
	itemBorderColourCurrent: '#0000e0',
};
const rgb = ( hex ) => `rgb(${ [ 1, 3, 5 ].map( ( i ) => parseInt( hex.slice( i, i + 2 ), 16 ) ).join( ', ' ) })`;
const nameOf = ( value ) => Object.keys( C ).find( ( k ) => rgb( C[ k ] ) === value ) ?? value;

// Every row also carries a trailing icon (the drawer draws it), so there is one more part to leave out.
const LINE = {
	itemBorderWidth: { bottom: '3px' },
	itemBorderStyle: 'solid',
	itemTrailingIcons: Object.fromEntries(
		[ 'Plain item', 'With arrow', 'No page', 'Mega item' ].map( ( label ) => [ `label:${ label }`, { source: 'lucide', name: 'arrow-right' } ] )
	),
};
const without = ( keys ) => Object.fromEntries( Object.entries( C ).filter( ( [ k ] ) => ! keys.includes( k ) ) );
const SCENARIOS = [
	{ name: 'all colours', attrs: { ...C, ...LINE }, blocks: [ 'nav-bar-menu', 'nav-drawer-menu' ] },
	{ name: 'no open colours', attrs: { ...without( [ 'itemColourOpen', 'itemBgOpen' ] ), ...LINE }, blocks: [ 'nav-bar-menu', 'nav-drawer-menu' ] },
	{ name: 'line under the label', attrs: { ...C, ...LINE, itemBorderScope: 'label' }, blocks: [ 'nav-bar-menu' ] },
	{ name: 'sweep line', attrs: { ...without( [ 'itemColourOpen', 'itemBgOpen' ] ), ...LINE, itemBorderHoverTreatment: 'sweep' }, blocks: [ 'nav-bar-menu' ] },
];

/**
 * What each part shows in each state. A bar `mega` item keeps its own words while its panel is in use. A sweep line
 * takes the hover colour only: it has no current-page colour.
 */
function expected( state, mega, attrs ) {
	const open = ( key, otherwise ) => ( attrs[ key ] ? key : otherwise );
	const held = state === 'pointer in panel' || state === 'keyboard in panel';
	const pointed = [ 'hover', 'hover on arrow', 'keyboard focus' ].includes( state );
	const current = state === 'current page' || state === 'parent of current';
	let words = 'itemColour';
	let bg = 'itemBg';
	let line = 'itemBorderColour';
	if ( current ) {
		[ words, bg, line ] = [ 'itemColourCurrent', 'itemBgCurrent', 'itemBorderColourCurrent' ];
	} else if ( pointed ) {
		[ words, bg, line ] = [ 'itemColourHover', 'itemBgHover', 'itemBorderColourHover' ];
	} else if ( held ) {
		words = open( 'itemColourOpen', mega ? 'itemColour' : 'itemColourHover' );
		bg = open( 'itemBgOpen', 'itemBgHover' );
		line = 'itemBorderColourHover';
	} else if ( state === 'menu open' ) {
		words = open( 'itemColourOpen', 'itemColour' );
		bg = open( 'itemBgOpen', 'itemBg' );
	}
	if ( current && attrs.itemBorderHoverTreatment === 'sweep' ) {
		line = 'itemBorderColour';
	}
	return { words, bg, line };
}

const link = ( label, url ) => `<!-- wp:core/navigation-link ${ JSON.stringify( { label, url, kind: 'custom' } ) } /-->`;
const submenu = ( label, url, kid ) =>
	`<!-- wp:core/navigation-submenu ${ JSON.stringify( { label, kind: 'custom', ...( url ? { url } : {} ) } ) } -->${ kid }<!-- /wp:core/navigation-submenu -->`;
const MENU = [
	link( 'Plain item', 'https://example.test/plain/' ),
	submenu( 'With arrow', 'https://example.test/split/', link( 'Child', 'https://example.test/split/child/' ) ),
	submenu( 'No page', '', link( 'Other child', 'https://example.test/other/' ) ),
	'<!-- wp:core/navigation-link {"label":"Mega item","url":"https://example.test/mega/","type":"sgs_mega_menu","id":901} /-->',
].join( '' );

const work = mkdtempSync( join( tmpdir(), 'nav-matrix-' ) );
writeFileSync(
	join( work, 'posts.json' ),
	JSON.stringify( [
		{ ID: 900, post_type: 'wp_navigation', post_status: 'publish', post_title: 'Menu', post_content: MENU },
		{ ID: 901, post_type: 'sgs_mega_menu', post_status: 'publish', post_title: 'Mega item', post_content: '<p><a href="https://example.test/mega/a/">Panel link</a></p>' },
	] )
);
// The mega panel post type is registered by the plugin bootstrap, which the harness has no part of.
writeFileSync(
	join( work, 'wrap.php' ),
	`<?php
namespace SGS\\Blocks {
	if ( ! class_exists( __NAMESPACE__ . '\\\\Sgs_Mega_Menu_CPT' ) ) {
		class Sgs_Mega_Menu_CPT {
			public static function resolve_panel_for_menu_item( $item ) {
				return \\get_post( (int) $item->object_id );
			}
		}
	}
}
namespace {
	require getenv( 'SGS_NAV_RENDER' );
}
`
);

/** The attributes a block declares, so a setting it has no control for is not expected of it. */
const declared = ( block, attrs ) => {
	const known = JSON.parse( readFileSync( join( PLUGIN, `src/blocks/${ block }/block.json` ), 'utf8' ) ).attributes;
	return Object.fromEntries( Object.entries( attrs ).filter( ( [ key ] ) => key in known ) );
};

function render( block, attrs ) {
	writeFileSync( join( work, 'attrs.json' ), JSON.stringify( { ref: 900, ...attrs } ) );
	const out = execFileSync(
		'php',
		[
			join( PLUGIN, 'scripts/qa/lib/render-css-harness.php' ),
			'--slug', `sgs/${ block }`,
			'--attrs-file', join( work, 'attrs.json' ),
			'--post-file', join( work, 'posts.json' ),
			'--render-file', join( work, 'wrap.php' ),
			'--wp-fidelity', '--render-block-filters', '--motion-targets',
		],
		{ encoding: 'utf8', env: { ...process.env, SGS_NAV_RENDER: join( PLUGIN, `src/blocks/${ block }/render.php` ) }, maxBuffer: 1 << 25 }
	);
	const result = JSON.parse( out );
	if ( ! result.ok || ! result.html.includes( '<nav' ) ) {
		throw new Error( `${ block } did not render: ${ result.error ?? 'no <nav>' }` );
	}
	// Collected CSS is in the page head on a site; the block's own <style> is in the markup already.
	return `<!doctype html><html><head><style>:root{font:16px/1.4 sans-serif}body{margin:40px}</style><style>${ readFileSync( join( THEME, 'assets/css/focus.css' ), 'utf8' ) }</style><style>${ readFileSync( join( PLUGIN, `src/blocks/${ block }/style.css` ), 'utf8' ) }</style><style>${ result.css }</style><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body>${ block === 'nav-drawer-menu' ? `<div style="width:360px">${ result.html }</div>` : result.html }</body></html>`;
}

const PANEL = '[data-sgs-mega-panel], [data-sgs-drill-panel], [class*="__submenu-wrap"], [class*="__mega-panel"]';

/** Everything one item draws outside its panel: text and icons with their colours, and whatever paints a line or a fill. */
function readItem( [ index, panel, lineColours, bgColours, ownColour ] ) {
	const item = document.querySelectorAll( 'nav > ul > li' )[ index ];
	const own = new RegExp( ownColour );
	const inside = ( el ) => el.closest( panel ) && item.contains( el.closest( panel ) );
	const visible = ( el ) => {
		const box = el.getBoundingClientRect();
		return box.width > 1 && box.height > 1 && getComputedStyle( el ).visibility !== 'hidden' && ! el.closest( '.screen-reader-text' );
	};
	const label = ( el, pseudo = '' ) => `${ el.tagName.toLowerCase() }.${ String( el.className.baseVal ?? el.className ).split( ' ' )[ 0 ] }${ pseudo }`;
	const words = [];
	const lines = [];
	const fills = [];
	const extent = { left: Infinity, right: -Infinity };
	for ( const el of [ item, ...item.querySelectorAll( '*' ) ] ) {
		if ( inside( el ) || el.closest( 'svg' ) && el.tagName.toLowerCase() !== 'svg' ) {
			continue;
		}
		const style = getComputedStyle( el );
		const rect = el.getBoundingClientRect();
		const text = [ ...el.childNodes ].some( ( n ) => n.nodeType === 3 && n.textContent.trim() );
		const icon = el.tagName.toLowerCase() === 'svg';
		if ( ( text || icon ) && visible( el ) ) {
			extent.left = Math.min( extent.left, rect.left );
			extent.right = Math.max( extent.right, rect.right );
			if ( ! own.test( String( el.className.baseVal ?? el.className ) ) && ! el.closest( '[class*="__badge"], [class*="__ornament"]' ) ) {
				words.push( { part: icon ? `icon in ${ label( el.parentElement ) }` : label( el ), colour: style.color } );
			}
		}
		for ( const pseudo of [ '', '::before', '::after' ] ) {
			const s = pseudo ? getComputedStyle( el, pseudo ) : style;
			if ( pseudo && ( s.content === 'none' || s.display === 'none' ) ) {
				continue;
			}
			const span = { part: label( el, pseudo ), left: rect.left, right: rect.right };
			// A sweep band is a two-colour gradient, hover half first: the half slid into view is the colour it shows.
			const stops = [ ...s.backgroundImage.matchAll( /rgba?\([^)]*\)/g ) ].map( ( m ) => m[ 0 ] ).filter( ( c ) => lineColours.includes( c ) );
			if ( stops.length ) {
				const slid = /^(0%|0px)( |$)/.test( s.backgroundPosition );
				lines.push( { ...span, colour: slid ? stops[ 0 ] : stops[ stops.length - 1 ], band: true } );
			}
			if ( s.borderBottomStyle !== 'none' && parseFloat( s.borderBottomWidth ) > 0 && lineColours.includes( s.borderBottomColor ) ) {
				lines.push( { ...span, colour: s.borderBottomColor, edge: true } );
			}
			if ( lineColours.includes( s.backgroundColor ) ) {
				lines.push( { ...span, colour: s.backgroundColor, band: true } );
			}
			if ( bgColours.includes( s.backgroundColor ) ) {
				fills.push( { ...span, colour: s.backgroundColor } );
			}
		}
	}
	return { words, lines, fills, extent };
}

async function run() {
	const { chromium } = require( 'playwright' );
	const browser = await chromium.launch();
	const failures = [];
	let cells = 0;
	const check = ( ok, where, what ) => {
		cells++;
		if ( ! ok ) {
			failures.push( `${ where }: ${ what }` );
		}
	};

	for ( const scenario of SCENARIOS ) {
		for ( const block of scenario.blocks ) {
			const attrs = declared( block, scenario.attrs );
			const html = render( block, attrs );
			const bar = block === 'nav-bar-menu';
			// Both at a desktop width: below the collapse point a menu's list is hidden outside its drawer.
			const page = await browser.newPage( { viewport: { width: 1200, height: 900 } } );
			page.setDefaultTimeout( 4000 );
			const load = async () => {
				await page.setContent( html );
				await page.mouse.move( 2, 890 );
			};
			await load();
			const items = await page.$$eval( 'nav > ul > li', ( all, panel ) =>
				all.map( ( li ) => ( {
					name: li.textContent.replace( /Show submenu for [^]*?(?=Child|Other|Panel|$)/, '' ).trim().slice( 0, 12 ),
					panel: !! li.querySelector( panel ),
					mega: /--mega/.test( li.className ),
				} ) ),
			PANEL );
			const names = [ 'plain item', 'item with an arrow', 'item with no page', 'mega item' ];
			const lineColours = [ 'itemBorderColour', 'itemBorderColourHover', 'itemBorderColourCurrent' ].map( ( k ) => rgb( C[ k ] ) );
			const bgColours = [ 'itemBg', 'itemBgHover', 'itemBgCurrent', 'itemBgOpen' ].map( ( k ) => rgb( C[ k ] ) );

			for ( let i = 0; i < items.length; i++ ) {
				const states = [ 'rest', 'hover', 'keyboard focus', 'current page' ];
				if ( items[ i ].panel ) {
					states.push( 'parent of current', 'menu open', 'pointer in panel', 'keyboard in panel' );
					states.push( 'hover on arrow' );
				}
				for ( const state of states ) {
					if ( VERBOSE ) {
						console.error( scenario.name, block, names[ i ], state );
					}
					await load();
					const li = page.locator( 'nav > ul > li' ).nth( i );
					const trigger = li.locator( `:is(a, button, summary):not(:is(${ PANEL }) *)` ).first();
					const arrow = li.locator( `:is(svg):not(:is(${ PANEL }) *)` ).last();
					const openPanel = () =>
						li.evaluate( ( el ) => {
							el.querySelectorAll( '[aria-expanded]' ).forEach( ( t ) => t.setAttribute( 'aria-expanded', 'true' ) );
							el.querySelectorAll( 'details' ).forEach( ( d ) => ( d.open = true ) );
						} );
					const child = li.locator( `:is(${ PANEL }) a` ).first();
					if ( state === 'hover' ) {
						await trigger.hover( { position: { x: 4, y: 4 }, force: true } );
					} else if ( state === 'hover on arrow' ) {
						if ( ! ( await arrow.count() ) ) {
							continue;
						}
						await arrow.hover( { force: true } );
					} else if ( state === 'keyboard focus' ) {
						await page.keyboard.press( 'Shift' );
						await trigger.evaluate( ( el ) => el.focus() );
					} else if ( state === 'current page' ) {
						await trigger.evaluate( ( el ) => el.setAttribute( 'aria-current', 'page' ) );
					} else if ( state === 'parent of current' ) {
						await child.evaluate( ( el ) => {
							el.setAttribute( 'aria-current', 'page' );
							// A link outside a submenu list (a mega panel's) marks its item's root, as current-page.js does.
							if ( ! el.closest( '[class*="__submenu"] a, ul[class*="__submenu"]' ) ) {
								el.closest( 'li' ).firstElementChild.setAttribute( 'data-sgs-nav-has-current', '' );
							}
						} );
					} else if ( state === 'menu open' ) {
						await openPanel();
					} else if ( state === 'pointer in panel' ) {
						await openPanel();
						await child.hover();
					} else if ( state === 'keyboard in panel' ) {
						await openPanel();
						await page.keyboard.press( 'Shift' );
						await child.evaluate( ( el ) => el.focus() );
					}
					const got = await page.evaluate( readItem, [ i, PANEL, lineColours, bgColours, OWN_COLOUR.source ] );
					const want = expected( state, bar && items[ i ].mega, attrs );
					const where = `${ scenario.name } | ${ block } | ${ names[ i ] } | ${ state }`;
					if ( VERBOSE ) {
						console.log( where, JSON.stringify( got ) );
					}
					for ( const word of got.words ) {
						check( word.colour === rgb( C[ want.words ] ), where, `${ word.part } is ${ nameOf( word.colour ) }, the item is ${ want.words }` );
					}
					const whole = ( span ) => span.left <= got.extent.left + 0.5 && span.right >= got.extent.right - 0.5;
					// A sweep or label band is drawn over the item's own bottom edge, so it decides what shows.
					const bands = got.lines.filter( ( l ) => l.band );
					const lines = bands.length ? bands : got.lines;
					// The label band is as wide as the label and arrow, inside the box's padding.
					check(
						lines.length > 0 && lines.every( ( l ) => l.colour === rgb( C[ want.line ] ) ) && lines.some( whole ),
						where,
						`line should be ${ want.line } across the whole item, got ${ lines.map( ( l ) => `${ l.part } ${ nameOf( l.colour ) }${ whole( l ) ? '' : ' (part of the item only)' }` ).join( ', ' ) || 'none' }`
					);
					check(
						got.fills.length > 0 && got.fills.every( ( f ) => f.colour === rgb( C[ want.bg ] ) ) && got.fills.some( whole ),
						where,
						`background should be ${ want.bg } across the whole item, got ${ got.fills.map( ( f ) => `${ f.part } ${ nameOf( f.colour ) }${ whole( f ) ? '' : ' (part of the item only)' }` ).join( ', ' ) || 'none' }`
					);
				}

				if ( bar && scenario === SCENARIOS[ 0 ] && items[ i ].panel ) {
					await load();
					const clicks = await page.evaluate( ( [ index, panel ] ) => {
						const li = document.querySelectorAll( 'nav > ul > li' )[ index ];
						const controls = [ ...li.querySelectorAll( 'a, button' ) ].filter( ( el ) => ! el.closest( panel ) );
						const box = li.getBoundingClientRect();
						const missed = [];
						for ( const fx of [ 0.02, 0.25, 0.5, 0.75, 0.98 ] ) {
							for ( const fy of [ 0.08, 0.5, 0.92 ] ) {
								const hit = document.elementFromPoint( box.left + box.width * fx, box.top + box.height * fy );
								if ( ! controls.includes( hit?.closest( 'a, button' ) ) ) {
									missed.push( `${ fx }/${ fy }` );
								}
							}
						}
						const icon = [ ...li.querySelectorAll( 'svg' ) ].find( ( el ) => ! el.closest( panel ) )?.getBoundingClientRect();
						const onArrow = icon && document.elementFromPoint( icon.left + icon.width / 2, icon.top + icon.height / 2 ).closest( 'a, button' );
						const words = controls[ 0 ].getBoundingClientRect();
						const onWords = document.elementFromPoint( words.left + 3, words.top + words.height / 2 ).closest( 'a, button' );
						return { missed, arrow: onArrow?.hasAttribute( 'aria-expanded' ), words: onWords === controls[ 0 ] };
					}, [ i, PANEL ] );
					const where = `click area | ${ names[ i ] }`;
					check( clicks.missed.length === 0, where, `no control at ${ clicks.missed.join( ' ' ) }` );
					check( clicks.arrow === true, where, 'the arrow does not click the arrow button' );
					check( clicks.words === true, where, 'the label does not click the link' );

					await page.keyboard.press( 'Shift' );
					const ring = await page.evaluate( ( [ index, panel ] ) => {
						const li = document.querySelectorAll( 'nav > ul > li' )[ index ];
						const first = [ ...li.querySelectorAll( 'a, button' ) ].find( ( el ) => ! el.closest( panel ) );
						first.focus();
						const ringed = [ li, ...li.querySelectorAll( '*' ) ].filter( ( el ) => {
							const s = getComputedStyle( el );
							return s.outlineStyle !== 'none' && parseFloat( s.outlineWidth ) > 0;
						} );
						return ringed.map( ( el ) => Math.round( el.getBoundingClientRect().width - li.getBoundingClientRect().width ) );
					}, [ i, PANEL ] );
					check( ring.length === 1 && ring[ 0 ] >= 0, `focus ring | ${ names[ i ] }`, `expected one ring round the whole item, got widths short of the item by ${ JSON.stringify( ring ) }` );
				}
			}
			await page.close();
		}
	}
	await browser.close();
	for ( const f of failures ) {
		console.log( `FAIL ${ f }` );
	}
	console.log( `nav state matrix: ${ cells - failures.length } of ${ cells } checks passed` );
	return failures.length ? 1 : 0;
}

try {
	process.exitCode = await run();
} catch ( error ) {
	console.error( error );
	process.exitCode = 2;
} finally {
	rmSync( work, { recursive: true, force: true } );
}
