// Whether the draft dims the page behind an open menu of its header (Spec 48 FR-48-8). A draft may draw one backdrop for its drawer and its
// menus (a surface of kind `backdrop`), or one the drawer alone shows; the record names the states in words only, so the rendered draft
// decides: the header's menus are opened one at a time, at the desktop width their bar is drawn at, and the backdrop counts as theirs when
// it is hidden with every menu closed and covers the page with one open. Its look is then written to the bar menu's own scrim settings
// (lib/fill-scrim.mjs::scrimWrites).
import { stateOpener, openState, ROOT_HOST } from './fill-open.mjs';
import { loadChromium, routeDraft } from './fill-read.mjs';
import { openPage } from './part-look-run.mjs';
import { backdropPart } from './fill-scrim.mjs';
import { pageInputs } from './fill-read-cache.mjs';

// The blocks whose scrim is the page dimming behind an open menu, from the framework DB: those that place mega panels (`megaAlign`) and hold
// a scrim colour and a scrim fade.
export const menuScrimBlocks = ( db ) => new Set( db.prepare(
	"SELECT DISTINCT a.block_slug FROM block_attributes a JOIN block_attributes f ON f.block_slug = a.block_slug AND f.attr_name = 'scrimFadeDuration' JOIN block_attributes m ON m.block_slug = a.block_slug AND m.attr_name = 'megaAlign' WHERE a.attr_name = 'scrimColour'"
).all().map( ( r ) => r.block_slug ) );

// The openers of the menus the surface `parent` (its record's id) holds. skeletons: intake.json's; records: the handoff's surface records;
// rest: stateOpener's other inputs ({ facts, rootComponent, widthKeys }).
export function menuOpeners( { parent, skeletons, records, ...rest } ) {
	const byId = new Map( ( records || [] ).map( ( r ) => [ r.id, r ] ) );
	return Object.values( skeletons || {} ).flatMap( ( skeleton ) => {
		const record = byId.get( skeleton?.id );
		const opened = skeleton?.opened?.state;
		if ( ! parent || 'menu' !== record?.kind || record.parent !== parent || ! opened ) {
			return [];
		}
		const opener = stateOpener( { entry: { states: { [ opened ]: null } }, skeleton, record, ...rest } );
		return opener?.state ? [ opener ] : [];
	} );
}

// In-page: whether a live copy of template element `tpl` of `component` is drawn over the page.
export function coversPage( { component, tpl } ) {
	const host = ( e ) => e.parentElement?.closest( '.sc-host' )?.dataset.scName;
	return [ ...document.querySelectorAll( `[data-dc-tpl="${ tpl }"]` ) ].some( ( el ) => {
		const r = el.getBoundingClientRect();
		const area = Math.max( 0, Math.min( r.right, innerWidth ) - Math.max( r.left, 0 ) ) * Math.max( 0, Math.min( r.bottom, innerHeight ) - Math.max( r.top, 0 ) );
		return host( el ) === component && el.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) && area >= 0.5 * innerWidth * innerHeight;
	} );
}

// Whether an open menu shows the draft's backdrop: { shown, state, note }. facts: the fact record; openers: menuOpeners'. Nothing is opened
// where the draft has no backdrop or the surface has no menu. A menu that does not open is passed over; none opening is said in the note.
export async function menuShowsBackdrop( { url, facts, openers, rootComponent, width = 1440, external = false, mirror = {}, headless = true } ) {
	const part = backdropPart( facts );
	if ( ! part || ! openers.length ) {
		return { shown: false, state: null, note: null };
	}
	const root = String( part.roots[ 0 ] );
	const dc = root.slice( 0, root.lastIndexOf( '/' ) );
	const at = { component: dc === rootComponent ? ROOT_HOST : dc, tpl: root.slice( root.lastIndexOf( '/' ) + 1 ) };
	const browser = await ( await loadChromium() ).chromium.launch( { headless } );
	const routed = {
		newContext: async ( options ) => {
			const ctx = await browser.newContext( options );
			await routeDraft( ctx, { origin: new URL( url ).origin, external, mirror } );
			return ctx;
		},
	};
	const refused = [];
	try {
		for ( const opener of openers ) {
			const { page } = await openPage( routed, { url, width } );
			const rest = await page.evaluate( coversPage, at );
			const verdict = await openState( page, opener, width );
			const open = verdict.ok && ( await page.evaluate( coversPage, at ) );
			await page.context().close();
			if ( verdict.ok ) {
				return { shown: open && ! rest, state: opener.state, note: `the draft's backdrop ${ open && ! rest ? 'shows' : 'does not show' } behind its open menu (${ opener.id ?? opener.state }), read at ${ width }px` };
			}
			refused.push( verdict.reason );
		}
	} finally {
		await browser.close();
	}
	return { shown: false, state: null, note: `no menu of the header opened, so whether the draft dims the page behind one is not known: ${ refused.join( '; ' ) }` };
}

// menuShowsBackdrop through the saved reads: whether the draft dims the page behind an open menu.
export async function menuShowsBackdropCached( cache, args ) {
	if ( ! cache ) {
		return menuShowsBackdrop( args );
	}
	const { url, facts, openers, rootComponent, external = false, mirror = {}, width = 1440 } = args;
	const part = openers.length ? backdropPart( facts ) : null;
	return cache.run( 'menu backdrop', { inputs: { ...pageInputs( { url, external, mirror } ), part, openers, rootComponent, width }, read: () => menuShowsBackdrop( args ) } );
}
