#!/usr/bin/env node
// Reads a client's shop look from its draft and says which settings of the Cart, Checkout, `sgs/account` and `sgs/cart` blocks it
// holds (template-rework Task 4, Spec 48 FR-48-87). Fill is its writer: lib/fill-part-look-modes.mjs::partLookModeWrites calls runPartLook's
// draft read and writes the settings onto the nodes of the surface's tree; this command reads, compares and checks, and writes no site.
//
//   node scripts/computed-route/part-look.mjs --client <slug> [--surface cart|checkout|cart-gift|checkout-gift|my-account|header|header-gift|product|shop|shop-chips|shop-sort|shop-count|shop-filter|shop-price-slider|shop-filter-search|shop-filter-switch|my-account-in|confirmation] [--site <scratch copy>]
//                                             [--compare] [--verify --seed <seed-out.json> [--login <user:pass>] [--strict]] [--out <dir>] [--headed]
//
// It serves the client's draft itself, opens each surface at 1440, 768 and 375, locates each part of the block by the structure
// in data/part-locators.json, reads its computed look and pairs it with the settings the framework database holds for that part
// (lib/fill-part-look.mjs). It writes report.json and report.md under sites/<client>/build/qa/part-look/<timestamp>/.
//   --compare  reads the saved block settings of each surface's post on --site (read-only) and classes every setting as equal,
//              differs, hand-set only (with the reason) or route only, and counts the hand-written Custom CSS.
//   --verify   opens the scratch copy's own page with the basket filled (--seed <seed.php output>; the product surface is
//              read on a real product instead, linked to a choice flow where the draft draws the flow's opener), reads each paired part on the
//              live page at the three widths and reports what still differs from the draft. It changes no setting. It needs a `local-mediatest-*` --site; set SGS_SECRETS_ROOT in a worktree.
//              Every part with settings it did not compare (no locator, no draft element, no live selector or element, no look read
//              on both sides) is listed as not verified, first, and the surface is a full match only when none is and nothing differs.
//              --strict exits 1 when any verified surface is not a full match (by default the verdict is printed and the run passes).
//              A surface whose draft located parts and whose live read compared none of them fails: the report is written, each reason is
//              printed as VERIFY FAILED and the exit code is 1. A header read whose basket panel stays shut throws (exit 2).
//   --derive   opens a surface the client's part-look.json does not describe from the draft's own facts (the route intake read, the documented
//              states of its overlays). A site run always passes it; the client's own entry still wins.
// A locator group's `mustLocate` part (the basket drawer's panel) the draft read does not locate refuses the surface (REFUSED, exit 1):
// every other part is read from it, so the read would pair nothing.
//   my-account-in  the account's signed-in views (orders, an order's page, addresses, details): the draft is signed in on its own
//              sign-in page and read view by view (lib/part-look-signed-in.mjs); --verify reads the copy signed in as --login <user:pass>
//              (the seeded customer) on every view its menu links to and the seed's order page.
// A client may name a surface's opening steps in sites/<client>/build/part-look.json: { surfaces: { <surface>: { file, route, init } } }.
// `alsoStates` ([ { init, route, parts } ]) names further states read for the parts only they draw.
// A one-file draft (its pages are its logic's own state) opens each page surface only by the route named there (my-account-in by
// my-account's, its sign-in route), or with --derive by the route intake read: a surface with none is refused (REFUSED, exit 1), never read from the draft's first page. A
// locator's linksTo also takes an element whose click handler goes to that role's page (the draft's routing links).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, statesVocabulary } from './lib/db.mjs';
import { expandGroups } from './lib/part-locator-groups.mjs';
import { headingLooks, markupOf, withOwnPaint } from './lib/part-own-paint.mjs';
import { presetPresses } from './lib/fill-preset.mjs';
import { buildLook, cssLooksOf, lookRowsOf, noSettingFor, tableSelector, sharedReadFlags } from './lib/fill-part-look.mjs';
import { BOX_LOOK, sheetOf } from './lib/fill-part-css.mjs';
import { copyRules } from './lib/fill-part-copy-marks.mjs';
import { heldMargins, partLayouts } from './lib/fill-part-layout.mjs';
import { partResolver } from './lib/part-look-resolve.mjs';
import { loadCalibration } from './lib/cache.mjs';
import { recordRows, withEveryPart } from './lib/setting-record.mjs';
import { compareSettings, faultsOf } from './lib/part-look-compare.mjs';
import { layoutGaps } from './lib/part-look-layout-gaps.mjs';
import { REPO, assertMayWrite, blockRows, customCssOf, liveProductPath, modeInputs, readParts, readSavedBlock, templateIdOf, unlocatedParts } from './lib/part-look-run.mjs';
import { shownAsOpened } from './lib/part-look-reveal.mjs';
import { choiceCardReads, instancePlan } from './lib/part-look-instances.mjs';
import { joinRecordCards, secondRecord } from './lib/part-look-record-cards.mjs';
import { livePathOf } from './lib/part-look-address.mjs';
import { deriveInputs, deriveOnLive, deriveOnLiveSignedIn, notDrawnOf, withDerived } from './lib/part-derive.mjs';
import { draftProductSlugs } from './lib/template-live-address.mjs';
import { draftLinksFor, linkWrite, resolveDraftLink } from './lib/draft-link.mjs';
import { signInFilesOf } from './lib/skeleton-commerce-region.mjs';
import { reportMarkdown, totalsOf } from './lib/part-look-report.mjs';
import { loadSnapshot } from './lib/normalise.mjs';
import { applyBuiltinButtons, declaredButtons, joinModesAndButtons } from './lib/fill-builtin-button.mjs';
import { hoverPartsOf } from './lib/part-look-hover.mjs';
import { entranceHomes } from './lib/part-look-entrance.mjs';
import { paintByPart } from './lib/fill-motion-painters.mjs';
import { heldHover, hoverLooks } from './lib/part-look-hover-css.mjs';
import { GIFT_STEP_PART, INSTALMENTS_PART, OPENER_PART, flowControls, giftStepControls, instalmentsControls, openerShopParts, orderWrite } from './lib/part-look-controls.mjs';
import { blockElementsOf, liveNames, liveSelectorsFor, readLiveSurface, seedOf, shootLiveSurface, verifySurface } from './lib/part-look-verify.mjs';
import { READ_PROPS } from './lib/fill-part-look.mjs';
import { evaluateModes, attributeAxes, attributeTerms, hoverScalesOf } from './lib/part-look-modes.mjs';
import { itemSpacing, unusedLooks } from './lib/part-look-item-spacing.mjs';
import { hoverShiftsOf } from './lib/part-look-place-reads.mjs';
import { accountViewModes } from './lib/part-look-account-views.mjs';
import { loadDraft } from './lib/intake-ast.mjs';
import { factsFile, loadFacts } from './lib/fact-record.mjs';
import { instanceKey, parseInstanceKey } from './lib/fact-key.mjs';
import { ACCOUNT_PARTS_FILE, phpListKeys } from './lib/template-piece-account.mjs';
import { layoutEntryOnSite } from './lib/layout-posts.mjs';
import { layoutPostsOf, readTargets, siteUrl, targetOf } from './lib/site-targets.mjs';
import { readLiveSignedIn, readSignedInParts, shootLiveSignedIn, signedInSeedOf } from './lib/part-look-signed-in.mjs';
import { orderStates, reachedParts, readUnstartedOrder, withUnstarted } from './lib/signed-in-unstarted-order.mjs';
import { readSignedOutViews, showsSignedOutViews, viewPartsOf } from './lib/part-look-signed-out.mjs';
import { signedOutModes } from './lib/part-look-signed-out-modes.mjs';
import { chooseEmptied, chooseOpenings, documentedOpenings, handoffRecords, pinsOf, probeOpenings, visitorAtEveryWidth, visitorOpening } from './lib/part-look-opening.mjs';
import { wordingConditions } from './lib/draft-wordings.mjs';

// Each draft folder's wording choices, read once a run.
const conditionsByFolder = new Map();
const wordingsOf = ( folder ) => {
	conditionsByFolder.has( folder ) || conditionsByFolder.set( folder, wordingConditions( folder ) );
	return conditionsByFolder.get( folder );
};

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const SURFACES = [ 'cart', 'checkout', 'cart-gift', 'checkout-gift', 'my-account', 'sign-in', 'header', 'header-gift', 'product', 'product-related', 'shop', 'shop-chips', 'shop-sort', 'shop-count', 'shop-filter', 'shop-price-slider', 'shop-filter-search', 'shop-filter-switch', 'my-account-in', 'confirmation' ];
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );
const PART_ENTRANCES = readJson( path.join( HERE, 'data', 'part-entrances.json' ) );
const SELECTOR_TABLE = path.join( REPO, 'plugins', 'sgs-blocks', 'includes', 'woocommerce', 'commerce-look', 'selectors.json' );

// The draft element an instance is, by its instance key with the page's own component as Root, as the inventory names it, for the clone
// ledger's pairs (lib/ledger-parts.mjs::partTargets); nothing for an element the template does not name.
export function draftElementOf( { named }, rootName ) {
	const key = parseInstanceKey( named );
	return key ? { at: instanceKey( { ...key, chain: key.chain.map( ( c, i ) => ( 0 === i && c === rootName ? 'Root' : c ) ) } ) } : {};
}

// How many of a verify's unverified parts the block draws on no view of the surface's live page (lib/part-look-verify.mjs::NOT_ON_SURFACE).
export const notDrawnNote = ( counts ) => ( counts?.notDrawn ? ` (${ counts.notDrawn } of them drawn on no view of the live page)` : '' );

// The draft file each role lives in: the cart and checkout page rows of the page map, the account surface's own file and the
// sign-in page its WooCommerce parts name, or the sign-in page row of its own (lib/skeleton-commerce-region.mjs::signInFilesOf).
export function pagesOf( { rows, surfaces } ) {
	const route = ( template ) => rows.find( ( r ) => 'page' === r.postType && template === r.template )?.route ?? null;
	const account = surfaces[ 'my-account' ]?.draftIndex ?? null;
	const accountRow = rows.find( ( r ) => r.route === account );
	const signin = accountRow ? signInFilesOf( accountRow, rows )[ 0 ] ?? null : null;
	return Object.fromEntries( Object.entries( { cart: route( 'cart' ), checkout: route( 'checkout' ), account, signin } ).filter( ( [ , v ] ) => v ) );
}

// The draft route a surface opens by when the draft is one file whose pages are its logic's own state (`shop`, `checkout`), or
// null: a page file (`Shop.dc.html`), a route every page shares (`*`) or none.
export const logicRouteOf = ( route ) => ( route && '*' !== route && ! /\.html\b/i.test( String( route ) ) ? String( route ) : null );

// The views a group reads by making their data (`made`: { view: { group, press, count } }), each with the locator group whose `press` part
// keeps an item (lib/part-look-made-data.mjs::makeAndRead).
export const madeViews = ( group, locators ) => Object.fromEntries( Object.entries( group.made || {} ).map( ( [ view, how ] ) => [ view, { ...how, spec: { anchors: locators.groups[ how.group ].anchors, parts: locators.groups[ how.group ].parts } } ] ) );

// A surface's draft read, guarded: with derive (Fill's read of several surfaces at once) a read that throws refuses its own surface
// (a refusal line, and null) and the run goes on to the others; without it the error stops the run as before.
export function guardRead( { derive, surface, refusals, unread } ) {
	return async ( fn ) => {
		try {
			return await fn();
		} catch ( e ) {
			if ( ! derive ) {
				throw e;
			}
			const why = `the draft read failed, so none of its settings is decided: ${ String( e.message || e ).split( '\n' )[ 0 ] }`;
			refusals.push( `${ surface }: ${ why }` );
			unread.push( { surface, why } );
			return null;
		}
	};
}

// A surface's opening steps: the client's own (`given`, its part-look.json entry), and with `derive` a one-file draft's surface opens
// on the route intake read for it (`draftRoute`), as a client file would name it. A route the client names, and a surface with no
// draft page, keep what they have.
export function derivedConfig( { derive, given = {}, entry = {}, draftRoute = null } ) {
	const route = derive && ! entry.noDraft && ! given.route ? logicRouteOf( draftRoute ) : null;
	return route ? { ...given, route } : given;
}

// Why a surface cannot be read, or null. A one-file draft opens on its first page, so a surface whose draft route is a logic route is
// read only through a route the client's part-look.json names for it (`cfg.route`); without one, every part would be read from the
// wrong page.
export function refusalOf( { surface, draftRoute, cfg } ) {
	const route = logicRouteOf( draftRoute );
	if ( ! route || cfg?.route ) {
		return null;
	}
	return `${ surface }: the draft is one file whose pages are its logic's own state and part-look.json names no route for this surface, so the draft would open on its first page and not on "${ route }" (add "route": "${ route }" to its entry)`;
}

// The draft routes of each page role a locator's linksTo names (cart, checkout, account, signin), every route that reaches the same
// page-map row included (a signed-out and a signed-in account share one). `routeRow` maps a draft route to its row
// (lib/draft-link.mjs::linkContext); `files` are pagesOf's files; `accountRoute` the account surface's own route in a one-file draft.
export function roleRoutesOf( { rows, routeRow = new Map(), files = {}, accountRoute = null } ) {
	const route = ( template ) => rows.find( ( r ) => 'page' === r.postType && template === r.template )?.route ?? null;
	const base = { cart: route( 'cart' ), checkout: route( 'checkout' ), account: accountRoute ?? files.account ?? null, signin: accountRoute ?? files.signin ?? null };
	const out = {};
	for ( const [ role, at ] of Object.entries( base ) ) {
		if ( ! at ) {
			continue;
		}
		const row = routeRow.get( at );
		out[ role ] = row ? [ ...routeRow ].filter( ( [ , r ] ) => r === row ).map( ( [ k ] ) => k ) : [ at ];
	}
	return out;
}

// The click handlers that take a visitor to each role's page: { role: [ { dc, handler } ] }, from the draft's routing links
// (lib/draft-link.mjs::linkContext's goRoutes, `<file>\0<handler>` to the routes the handler reaches). A handler counts for a role when
// every route it reaches is one of the role's; `dc` is the component the handler's file holds.
export function routeHandlersOf( { roleRoutes, goRoutes = new Map() } ) {
	const out = {};
	for ( const [ role, routes ] of Object.entries( roleRoutes ) ) {
		const list = [];
		for ( const [ key, reached ] of goRoutes ) {
			const [ file, handler ] = key.split( '\u0000' );
			const named = [ ...reached ].filter( ( r ) => null !== r );
			if ( named.length && named.every( ( r ) => routes.includes( r ) ) ) {
				list.push( { dc: file.replace( /\.dc\.html$/i, '' ), handler } );
			}
		}
		list.length && ( out[ role ] = list );
	}
	return out;
}

// repo: the checkout whose `sites/<client>` is read (a sweep's work folder); entries: { <surfaces.json key>: entry } read in place of
// the client's own entries, so a run reads a part-look surface on another surface's draft page (Fill reads the shop card's rules
// on the product page's related cards, lib/fill-part-look-modes.mjs). derive: open a surface the client's part-look.json does not
// describe from the draft's own facts; locators: the locators to read with, where a page's own rows add surfaces to the file's
// (lib/fill-part-look-modes.mjs::withEachNode) (lib/part-look-opening.mjs: the route intake read, the documented states of its overlays).
export async function runPartLook( { readCache = null, client, repo = REPO, entries = {}, locators: withRows = null, nodeParts = {}, derive = false, surfaces: wanted = SURFACES, site = null, inputSite = null, compare = false, verify = false, seed = null, login = null, shots = true, out = null, headed = false, log = ( m ) => console.log( m ) } ) {
	if ( ( compare || verify ) && ! site ) {
		throw new Error( `${ verify ? '--verify' : '--compare' } needs --site <scratch copy>` );
	}
	verify && assertMayWrite( site );
	const buildDir = path.join( repo, 'sites', client, 'build' );
	const manifest = readJson( path.join( buildDir, 'surfaces.json' ) );
	const rows = fs.existsSync( path.join( buildDir, 'page-map.json' ) ) ? readJson( path.join( buildDir, 'page-map.json' ) ) : [];
	const config = fs.existsSync( path.join( buildDir, 'part-look.json' ) ) ? readJson( path.join( buildDir, 'part-look.json' ) ) : { surfaces: {} };
	const locators = withRows ?? expandGroups( readJson( path.join( HERE, 'data', 'part-locators.json' ) ) );
	const listed = readJson( path.join( HERE, 'data', 'part-look-known-faults.json' ) );
	const switches = readJson( path.join( HERE, 'data', 'part-look-switches.json' ) );
	const liveMap = readJson( path.join( HERE, 'data', 'part-live-selectors.json' ) );
	const modesData = readJson( path.join( HERE, 'data', 'part-look-modes.json' ) );
	const shopRecord = fs.existsSync( path.join( buildDir, 'shop-parts.json' ) ) ? readJson( path.join( buildDir, 'shop-parts.json' ) ) : null;
	const table = readJson( SELECTOR_TABLE );
	// A role names a file only where the draft has one (a draft whose pages are its logic's own state has none).
	const draftDirOf = ( entry ) => path.resolve( repo, entry.draftDir );
	const anyEntry = Object.values( manifest ).find( ( e ) => e.draftDir );
	const pages = Object.fromEntries( Object.entries( pagesOf( { rows, surfaces: manifest } ) ).filter( ( [ , f ] ) => anyEntry && fs.existsSync( path.join( draftDirOf( anyEntry ), f ) ) ) );
	// The draft route of a surface (`Product.dc.html?id=zookies` names the product the draft shows), from the intake.
	const intakeFile = path.join( buildDir, 'intake', 'intake.json' );
	let intake = null;
	const draftRouteOf = ( entry ) => ( intake ??= fs.existsSync( intakeFile ) ? readJson( intakeFile ) : {} ).skeletons?.[ entry?.intakeSurface ]?.route ?? null;
	// A control whose click handler routes to a role's page counts as a link to it (a one-file draft's Checkout is a button calling go).
	const links = rows.length ? draftLinksFor( { repo, client } ) : null;
	const roleRoutes = roleRoutesOf( { rows, routeRow: links?.routeRow, files: pagesOf( { rows, surfaces: manifest } ), accountRoute: logicRouteOf( draftRouteOf( manifest[ 'my-account' ] ) ) } );
	const routeHandlers = routeHandlersOf( { roleRoutes, goRoutes: links?.goRoutes } );
	let snapshot = null;
	let snapshotNote = null;
	let siteElements = [];
	let siteBody = [];
	let buttonPresets = {};
	// The line height the site's body text has, which a block's own control inherits.
	let bodyLineHeight = null;
	try {
		snapshot = loadSnapshot( path.join( repo, 'sites', client, 'theme-snapshot.json' ) );
		const clientTheme = readJson( path.join( repo, 'sites', client, 'theme-snapshot.json' ) );
		buttonPresets = clientTheme.settings?.custom?.buttonPresets || {};
		bodyLineHeight = Number( clientTheme.styles?.typography?.lineHeight ) || null;
		const themes = [ readJson( path.join( REPO, 'theme', 'sgs-theme', 'theme.json' ) ), clientTheme ];
		siteElements = themes.map( ( t ) => t.styles?.elements || {} );
		siteBody = themes.map( ( t ) => t.styles?.typography || {} );
	} catch ( e ) {
		snapshotNote = `no theme snapshot read (${ e.message.split( '\n' )[ 0 ] }): colours and font families are written as literals`;
	}
	const db = openDb();
	// The state vocabulary the main state reader hovers the located parts against (lib/part-look-hover.mjs::readHover).
	const stateRows = statesVocabulary( db ).rows;
	const stamp = new Date().toISOString().replace( /[-:]/g, '' ).replace( /\.\d+Z$/, 'Z' );
	const outDir = out || path.join( buildDir, 'qa', 'part-look', stamp );
	fs.mkdirSync( outDir, { recursive: true } );
	// The catalogue's attribute terms, for a mode rule that names the term a part's words carry (from.catalogueTerm): none where the client has no catalogue.
	const catalogueFile = path.join( buildDir, 'catalogue.json' );
	const catalogueRead = fs.existsSync( catalogueFile ) ? readJson( catalogueFile ) : null;
	const catalogueTerms = catalogueRead ? attributeTerms( catalogueRead ) : null;
	const catalogueAxes = catalogueRead ? attributeAxes( catalogueRead ) : null;
	// The hover grows and moves the draft's css-transition records give its elements (from.hoverScale, from.shift): read once, from the intake.
	let hoverMap = null;
	let shiftMap = null;
	const motionRecords = () => ( intake ??= fs.existsSync( intakeFile ) ? readJson( intakeFile ) : {} ).inventory?.animations?.records;
	const hoverScales = () => ( hoverMap ??= hoverScalesOf( motionRecords() ) );
	const hoverShifts = () => ( shiftMap ??= hoverShiftsOf( motionRecords() ) );
	const results = {};
	// Each surface's draft reads, for a rule that compares a part with one another surface of the same run read (from.sameLook).
	const readsOf = {};
	const failures = [];
	const refusals = [];
	// The surfaces whose draft read threw, [ { surface, why } ]: refused too, and Fill stops on them (a part the draft does not draw is no failed read).
	const unread = [];
	const notes = snapshotNote ? [ snapshotNote ] : [];
	for ( const surface of wanted ) {
		const loc = locators.surfaces[ surface ];
		// A surface may read another's manifest entry (the signed-in account views live on the account's post and draft).
		// A header, footer or drawer entry's post is the one on --site, never the id the file recorded on another copy (lib/layout-posts.mjs).
		const own = entries[ loc?.entryOf || surface ] ?? manifest[ loc?.entryOf || surface ];
		const entry = own && site ? layoutEntryOnSite( own, site, { posts: () => layoutPostsOf( site, readTargets() ), client } ) : own;
		if ( ! loc || ! entry ) {
			notes.push( `${ surface }: the client's surfaces.json has no such surface; skipped` );
			continue;
		}
		// A surface that reads another's entry (the signed-in views) opens the way that surface does.
		const given = config.surfaces?.[ surface ] || ( loc.entryOf ? config.surfaces?.[ loc.entryOf ] : null ) || {};
		let cfg = derivedConfig( { derive, given, entry, draftRoute: draftRouteOf( entry ) } );
		const refused = entry.noDraft ? null : refusalOf( { surface, draftRoute: draftRouteOf( entry ), cfg } );
		if ( refused ) {
			refusals.push( refused );
			continue;
		}
		const group = locators.groups[ loc.group ];
		const mainFile = cfg.file || pages[ loc.pageRole ] || entry.draftIndex;
		// The client's shop parts record locates each shop part by template key ("Product/108"): a locator may name a part id.
		const shopParts = {};
		for ( const sp of shopRecord?.surfaces || [] ) {
			for ( const part of sp.parts || [] ) {
				shopParts[ part.id ] = ( part.locators || [] ).map( ( k ) => ( { dc: k.slice( 0, k.lastIndexOf( '/' ) ), tpl: k.slice( k.lastIndexOf( '/' ) + 1 ) } ) );
			}
		}
		// The flow opener has no structure to locate it by: the draft's code names it (lib/part-look-controls.mjs).
		const opensFlow = Object.values( group.parts ).some( ( p ) => [].concat( p.match?.shopPart ?? [] ).includes( OPENER_PART ) );
		let controls = null;
		if ( opensFlow && ! entry.noDraft ) {
			controls = flowControls( { repo, client, entry, surface: loc.entryOf || surface, template: loc.template } );
			Object.assign( shopParts, openerShopParts( controls ) );
			controls.why && notes.push( `${ surface }: the flow opener is not located: ${ controls.why }` );
		}
		// The instalments line has no structure to locate it by either: the draft's code names it (a hole dividing the price by a count).
		if ( Object.values( group.parts ).some( ( p ) => [].concat( p.match?.shopPart ?? [] ).includes( INSTALMENTS_PART ) ) && ! entry.noDraft ) {
			const instalments = instalmentsControls( { repo, client, entry, surface: loc.entryOf || surface, template: loc.template } );
			Object.assign( shopParts, instalments.parts );
			instalments.why && notes.push( `${ surface }: the instalments line is not located: ${ instalments.why }` );
		}
		// The checkout's gift step: the draft's code says which step shows a note box once a choice is picked.
		if ( Object.values( group.anchors || {} ).some( ( a ) => [].concat( a.match?.shopPart ?? [] ).includes( GIFT_STEP_PART ) ) && ! entry.noDraft ) {
			const gift = giftStepControls( { repo, client, rootName: String( mainFile ).replace( /\.dc\.html$/, '' ) } );
			Object.assign( shopParts, gift.parts );
			gift.why && notes.push( `${ surface }: the gift step is not located: ${ gift.why }` );
		}
		// The elements a node of the tree names for a surface any page can draw (an accordion's own filter): Root is the served page's component.
		Object.entries( nodeParts[ surface ] || {} ).forEach( ( [ id, at ] ) => ( shopParts[ id ] = at.map( ( k ) => ( { ...k, dc: 'Root' === k.dc ? String( mainFile ).replace( /\.dc\.html$/, '' ) : k.dc } ) ) ) );
		const builtin = loc.settings ? [] : declaredButtons( loc.block );
		let spec = { anchors: group.anchors, parts: sharedReadFlags( group.parts ), shopParts, routeHandlers, rootName: String( mainFile ).replace( /\.dc\.html$/, '' ), ...( group.emptyPins ? { emptyPins: group.emptyPins } : {} ), ...( group.conditional ? { conditional: group.conditional } : {} ), ...( group.probe ? { probe: group.probe } : {} ), ...( group.probePart ? { probePart: group.probePart } : {} ) };
		const also = ( loc.alsoRead || [] ).map( ( role ) => pages[ role ] ).filter( Boolean );
		const { rows: blockRowsOf, names } = blockRows( loc.block, db );
		const blockKey = [ 'woocommerce/cart', 'woocommerce/checkout' ].includes( loc.block ) ? loc.block.split( '/' )[ 1 ] : null;
		const tableParts = blockKey ? Object.entries( table.rows ).filter( ( [ , r ] ) => r[ blockKey ] && ( r.columns || [] ).length ).map( ( [ id ] ) => id.replace( /_/g, '-' ) ) : [];
		const short = loc.block.split( '/' )[ 1 ];
		const liveOf = ( names ) => liveSelectorsFor( { parts: names, blockKey, table, map: liveMap, elements: blockKey ? null : blockElementsOf( REPO, short ), short, block: loc.block } );
		// A draft value that paints nothing is a look wherever the block paints one of its own.
		const ownPaint = ( parts ) => withOwnPaint( { parts, block: loc.block, selectors: liveOf( Object.keys( parts ) ).selectors, beyond: liveMap?.beyondSettings?.[ loc.block ], rows: blockRowsOf, site: siteElements, body: siteBody, looks: headingLooks( REPO ), elements: blockElementsOf( REPO, short ), markup: markupOf( REPO, short ) } );
		spec = { ...spec, parts: ownPaint( spec.parts ) };
		const noDraft = entry.noDraft ? String( entry.noDraft ) : null;
		log( `${ surface }: ${ noDraft ? `no draft page (${ noDraft })` : `reading ${ mainFile }${ also.length ? ` and ${ also.join( ', ' ) }` : '' }` }` );
		let reads = {};
		let stackBelow = {};
		let holders = {};
		let signedTabs = null;
		let signedErrors = [];
		let signedOutWords = null;
		const guarded = guardRead( { derive, surface, refusals, unread } );
		// A part with settings and no hand locator is derived from the block's own markup on the copy (lib/part-derive-live.mjs): the
		// surface's live page, opened as verify opens it, at 1440 (the signed-in views as the seeded customer, given --login and --seed).
		// A page only a real order opens is not.
		let derivedParts = null;
		if ( site && ! noDraft && false !== loc.verify && ( ! loc.signedIn || ( login && seed ) ) ) {
			const { selectors } = liveOf( lookRowsOf( blockRowsOf, spec ).map( ( r ) => r.css_element ) );
			const { seeds, targets } = deriveInputs( { handParts: group.parts, partNames: lookRowsOf( blockRowsOf, spec ).map( ( r ) => r.css_element ), selectors } );
			const postId = loc.template ? templateIdOf( site, loc.template ) : ( entry.target?.postId ?? null );
			const pagePath = livePathOf( { surface, loc, rows, postId, productPath: () => liveProductPath( { site, productSlugs: draftProductSlugs( [ draftRouteOf( entry ) ] ), flowLinked: opensFlow } ) } );
			const product = seed && false !== loc.basket ? seedOf( fs.readFileSync( seed, 'utf8' ) ) : null;
			const base = siteUrl( targetOf( site, readTargets() ), REPO );
			derivedParts = await guarded( () => ( loc.signedIn
				? deriveOnLiveSignedIn( { base, pagePath, login, orderView: signedInSeedOf( fs.readFileSync( seed, 'utf8' ) ).orderView, selectors, seeds, targets, headed } )
				: deriveOnLive( { base, pagePath, product: loc.signedIn ? null : product, openDrawer: 'header' === ( loc.entryOf ?? surface ), selectors, seeds, targets, headed } ) ) );
			if ( derivedParts ) {
				spec = withDerived( spec, derivedParts.derived );
				log( `${ surface }: ${ Object.keys( derivedParts.derived ).length } of ${ targets.length } parts with no locator derived from the block's markup on ${ site }` );
			}
		}
		if ( noDraft ) {
			reads = {};
		} else if ( loc.signedIn && ! pages.signin && ! logicRouteOf( cfg.route ) ) {
			notes.push( `${ surface }: the client's page map names no sign-in page, so the draft cannot be signed in and nothing is read` );
		} else if ( loc.signedIn ) {
			// A one-file draft signs in on its own sign-in route (the entry's route) and lands where its sign-in takes the visitor.
			const signinRoute = pages.signin ? null : logicRouteOf( cfg.route );
			const signed = await guarded( () => readSignedInParts( { draftDir: path.resolve( repo, entry.draftDir ), mainFile, signinFile: pages.signin ?? null, signinRoute, spec, parts: spec.parts, opens: group.opens, emptyCard: group.emptyCard, made: madeViews( group, locators ), pages, hover: hoverPartsOf( blockRowsOf, builtin ), states: stateRows, headed, log } ) );
			if ( ! signed ) {
				continue;
			}
			reads = signed.reads;
			signedTabs = signed.tabs;
			signedErrors = signed.errors;
			notes.push( ...signed.notes.map( ( n ) => `${ surface }: ${ n }` ) );
		} else {
			// With derive, a group read from one part (the basket drawer's panel) and no opening steps of the client's opens through the
			// draft's documented states (lib/part-look-opening.mjs).
			if ( derive && group.mustLocate?.length && ! cfg.init && ! cfg.empty ) {
				// The ways each documented state opens by are lib/fill-open.mjs::stateOpener's, given the fact record as Fill gives it. The served
				// page's components keep their own names here (no `Root` host: that is the state-route server Fill reads through).
				const openings = documentedOpenings( handoffRecords( repo, client ), { facts: fs.existsSync( factsFile( repo, client ) ) ? loadFacts( client, { repo } ) : null } );
				const tryOn = { draftDir: path.resolve( repo, entry.draftDir ), file: mainFile, spec, names: Object.keys( group.parts ), pages, route: cfg.route ?? null };
				const probes = await probeOpenings( { ...tryOn, openings } );
				// The visitor's way in: add on the product page, then the basket button the page shows at load.
				const productEntry = Object.values( manifest ).find( ( e ) => e.target?.template === locators.surfaces.product?.template && e.draftIndex );
				// The basket button the page shows at each width the read takes (a header's phone row may draw its own).
				const loads = { 1440: probes[ 0 ] };
				for ( const width of [ 768, 375 ] ) {
					loads[ width ] = ( await probeOpenings( { ...tryOn, openings: [], width } ) )[ 0 ];
				}
				const visitor = visitorOpening( { adds: shopParts[ 'buybox-add-to-basket' ], loads, product: productEntry ? { file: productEntry.draftIndex, route: logicRouteOf( draftRouteOf( productEntry ) ) } : null } );
				// The clicks are replayed at every width the read takes, so the visitor's way in counts only when it opens at each of them.
				if ( visitor ) {
					const tries = [];
					for ( const width of [ 1440, 768, 375 ] ) {
						tries.push( ...await probeOpenings( { ...tryOn, openings: [ visitor ], withLoad: false, width } ) );
					}
					const atAll = visitorAtEveryWidth( tries );
					atAll.why ? notes.push( `${ surface }: ${ atAll.why }` ) : probes.push( atAll.probe );
				}
				const chosen = chooseOpenings( probes, group.mustLocate, group.filledShows || [] );
				if ( chosen.why ) {
					notes.push( `${ surface }: ${ chosen.why }` );
				} else {
					const pins = pinsOf( group.emptyPins, chosen.filled );
					const others = openings.filter( ( o ) => o.script !== chosen.init );
					const emptied = pins && others.length ? chooseEmptied( await probeOpenings( { ...tryOn, ...( chosen.filled.clicks ? { file: chosen.filled.file, route: chosen.filled.route ?? null } : {} ), spec: { ...spec, pins }, openings: others, withLoad: false } ), chosen.filled, group.filledShows || [] ) : null;
					notes.push( `${ surface }: opened through the draft's documented states: ${ chosen.evidence }${ emptied ? `; ${ emptied.evidence }` : '' }` );
					const way = chosen.filled.clicks ? { file: chosen.filled.file, route: chosen.filled.route ?? undefined, clicks: chosen.filled.clicks } : {};
					cfg = { ...cfg, ...way, ...( chosen.opener ? { opener: chosen.opener } : {} ), ...( emptied?.opener ? { emptyOpener: emptied.opener } : {} ) };
				}
			}
			const asked = { draftDir: path.resolve( repo, entry.draftDir ), files: [ cfg.file ?? mainFile, ...also ], spec, names: Object.keys( spec.parts ), pages, config: cfg.route || cfg.init || cfg.empty || cfg.opener || cfg.emptyOpener || cfg.clicks || cfg.alsoStates ? cfg : null, hover: hoverPartsOf( blockRowsOf, builtin ), states: stateRows, stacks: ( modesData.blocks?.[ loc.block ]?.rules || [] ).flatMap( ( r ) => [ r.from?.stackBelow, r.whenBelow?.stacked ].filter( Boolean ) ).filter( ( p, i, all ) => all.findIndex( ( q ) => q.part === p.part && q.of === p.of ) === i ), headed, log };
			const got = await guarded( () => readParts( { cache: readCache, ...asked } ) );
			if ( ! got ) {
				continue;
			}
			( { reads, stackBelow, holders = {} } = got );
			// A record page's list of the other records leaves the shown one out: its card is read on the page of another record.
			const again = loc.loopCards && secondRecord( { catalogue: catalogueRead, records: handoffRecords( repo, client ), file: cfg.file ?? mainFile, reads } );
			if ( again ) {
				const more = await guarded( () => readParts( { cache: readCache, ...asked, files: asked.files.slice( 0, 1 ), stacks: [], query: again.query ?? '', config: again.init ? { ...cfg, alsoStates: undefined, init: `${ cfg.init ?? '' }\n${ again.init }` } : asked.config && { ...asked.config, alsoStates: undefined } } ) );
				if ( ! more ) {
					continue;
				}
				reads = joinRecordCards( reads, more.reads );
			}
			// A part every other part of the group is read from (the basket drawer's panel) that the draft read did not locate makes the
			// surface's whole read empty: a refusal, never a quiet report of unpaired parts.
			// The account's lost-password views, which a visitor reaches only from the sign-in form: each of the group's `viewParts` is read in its view.
			const viewParts = ownPaint( viewPartsOf( group ) );
			const signinRoute = pages.signin ? null : logicRouteOf( cfg.route );
			if ( Object.keys( viewParts ).length && ( pages.signin || signinRoute ) && showsSignedOutViews( { loc, surfaces: Object.keys( manifest ), known: locators.surfaces } ) ) {
				const out = await guarded( () => readSignedOutViews( { draftDir: path.resolve( repo, entry.draftDir ), mainFile, signinFile: pages.signin ?? null, signinRoute, spec, parts: viewParts, pages, tokens: readJson( path.join( HERE, 'data', 'account-parts.json' ) ).tokens, hover: hoverPartsOf( blockRowsOf, builtin ), states: stateRows, headed, log } ) );
				if ( ! out ) {
					continue;
				}
				Object.assign( reads, out.reads );
				signedOutWords = out.words;
				spec = { ...spec, parts: { ...spec.parts, ...viewParts } };
				notes.push( ...out.notes.map( ( n ) => `${ surface }: ${ n }` ) );
			}
			// A block placed only where the draft draws it (`placedWhereDrawn`) is not refused for a draft that draws none.
			refusals.push( ...unlocatedParts( loc.placedWhereDrawn ? null : group, reads ).map( ( part ) => `${ surface }: the draft's ${ part } was not located at any width, so no part read from it is paired and none of its settings is decided` ) );
		}
		// Where each part is on the live page: which part is a grid's column (lib/fill-part-look.mjs::holdsColumn).
		const live = liveOf( liveNames( { parts: group.parts, viewParts: viewPartsOf( group ), named: liveMap?.blocks?.[ loc.block ] } ) );
		// The setting record places a block's settings: a value for a placed setting is the main road's resolver's (lib/part-look-resolve.mjs);
		// a block with no record (WooCommerce's own) keeps the pairing by `css_element`.
		const resolver = partResolver( { block: loc.block, cal: withEveryPart( loadCalibration( null, loc.block, client ) ), db, snapshot, record: recordRows( db, loc.block ).rows } );
		// A look a part takes only on the cards of products that need a choice first (lib/part-look-instances.mjs::choiceCardReads).
		const looked = choiceCardReads( { reads, parts: spec.parts, products: catalogueRead?.products } );
		// A step the order has not reached draws the base look, so one order is read again in the status table's first state, and its
		// step joins the copies the looks beyond the settings are read from (lib/signed-in-unstarted-order.mjs).
		let stepReads = reads;
		const stepNames = reachedParts( liveMap?.beyondSettings?.[ loc.block ] ).filter( ( part ) => reads[ part ] );
		const signinRoute = pages.signin ? null : logicRouteOf( cfg.route );
		if ( loc.signedIn && ! noDraft && stepNames.length && ( pages.signin || signinRoute ) ) {
			const table = orderStates( { idx: loadDraft( path.resolve( repo, entry.draftDir ), mainFile ).idx, reads: shownAsOpened( reads ) } );
			const unstarted = table && await guarded( () => readUnstartedOrder( { draftDir: path.resolve( repo, entry.draftDir ), mainFile, signinFile: pages.signin ?? null, signinRoute, spec, parts: spec.parts, pages, names: stepNames, table, widths: Object.keys( reads[ stepNames[ 0 ] ] ).map( Number ), log } ) );
			if ( unstarted ) {
				stepReads = withUnstarted( reads, unstarted.reads );
				unstarted.note && notes.push( `${ surface }: ${ unstarted.note }` );
			}
		}
		// Such a part is the base part's own element, so every look but the colours its block holds is the base part's alone.
		const ownPart = ( part ) => ! spec.parts[ part ]?.choiceOf;
		const ownOnly = ( byPart ) => Object.fromEntries( Object.entries( byPart ).filter( ( [ part ] ) => ownPart( part ) ) );
		const build = buildLook( {
			block: loc.block, rows: blockRowsOf, names, locators: spec, reads: looked, snapshot, resolver,
			selectorOf: ( part ) => ( blockKey ? tableSelector( table, part, blockKey ) : null ),
			faultOf: faultsOf( { block: loc.block, blockKey, table, listed } ), tableParts, switches, policy: loc.instances || null, liveSelectors: live.selectors, hoverSkip: builtin.map( ( b ) => b.part ), bodyLineHeight,
		} );
		build.noSetting = build.noSetting.filter( ( n ) => ownPart( n.part ) );
		// Content and mode settings (what a card draws, what its button says): rules over the located parts.
		const opened = shownAsOpened( reads );
		readsOf[ surface ] = opened;
		const modes = evaluateModes( { block: loc.block, rules: modesData.blocks?.[ loc.block ]?.rules, rows: blockRowsOf, reads: opened, others: readsOf, stacks: stackBelow, written: new Set( build.writes.map( ( w ) => w.attr ) ), terms: catalogueTerms, axes: catalogueAxes, catalogueProducts: catalogueRead?.products ?? null, opens: rows.find( ( r ) => loc.template && r.template === loc.template )?.opens ?? null, hovers: hoverScales(), shifts: hoverShifts(), wordings: wordingsOf( path.resolve( repo, entry.draftDir ) ), ...modeInputs( { repo, client, site: site ?? inputSite } ) } );
		// The account menu: which view each of the draft's tabs opens (lib/part-look-account-views.mjs).
		const menuData = modesData.blocks?.[ loc.block ]?.menu;
		if ( signedTabs && menuData ) {
			// The menu from each tab's own view, and the order status words from the draft's own status table (Bean's D-7).
			const account = accountViewModes( { block: loc.block, tabs: signedTabs, menu: menuData, idx: loadDraft( path.resolve( repo, entry.draftDir ), mainFile ).idx, reads: opened, rows: blockRowsOf, stringKeys: accountStringKeys(), snapshot, errors: signedErrors, icons: readJson( path.join( HERE, 'data', 'skeleton-decisions.json' ) ).rules?.trailingGlyph?.glyphs ?? {}, linkOf: ( href ) => linkWrite( resolveDraftLink( href, links, { file: mainFile } ), href ).value } );
			modes.writes.push( ...account.writes );
			modes.gaps.push( ...account.gaps );
			Object.assign( modes.settings, account.settings );
		}
		const signedOutLooks = [];
		if ( signedOutWords ) {
			const views = signedOutModes( { formGap: build.writes.find( ( w ) => 'authFormRowGap' === w.attr )?.value, block: loc.block, words: signedOutWords, rows: blockRowsOf, stringKeys: accountStringKeys(), icons: readJson( path.join( HERE, 'data', 'picture-glyphs.json' ) ).glyphs } );
			modes.writes.push( ...views.writes );
			modes.gaps.push( ...views.gaps );
			Object.assign( modes.settings, views.settings );
			signedOutLooks.push( ...views.looks );
		}
		// Where the block's own parts stand (lib/fill-part-layout.mjs), with the switches that arrangement needs.
		const arranged = readJson( path.join( HERE, 'data', 'part-layouts.json' ) ).blocks[ loc.block ];
		const partLayout = partLayouts( { layouts: arranged, reads: opened, known: blockRowsOf.map( ( r ) => r.attr_name ), held: heldMargins( { db, block: loc.block, layouts: arranged, writes: [ ...build.writes, ...modes.writes ] } ) } );
		// A copy of a part the draft spaces apart from the first takes its own lengths on the mark the block prints on it.
		partLayout.rules.push( ...copyRules( { minority: build.minority, locators: group.parts, reads: opened } ) );
		for ( const [ attr, value ] of Object.entries( partLayout.settings ) ) {
			modes.writes.push( { attr, value, part: null, property: '(content)', mode: true, evidence: 'the draft places the parts in these two columns on a wide screen', draft: { 1440: value } } );
			modes.settings[ attr ] = { code: 'written' };
		}
		// A list whose rows the draft spaces and lines itself (lib/part-look-item-spacing.mjs).
		const spaced = itemSpacing( { block: loc.block, spec: modesData.blocks?.[ loc.block ]?.itemList, reads: opened, writes: build.writes, snapshot, db } );
		modes.writes.push( ...spaced.writes );
		modes.gaps.push( ...spaced.gaps );
		partLayout.rules.push( ...spaced.rules );
		Object.assign( modes.settings, spaced.settings );
		// The modes' writes join the build, then a built-in button's preset and hover look are decided (lib/fill-builtin-button.mjs): the declared
		// buttons of the block, which read a mode's `<prefix>ShowPrice` write to know the button spreads its label and price.
		const builtinResult = joinModesAndButtons( { build, modes, buttons: () => applyBuiltinButtons( { block: loc.block, build, rows: blockRowsOf, names, db, reads: looked, presets: buttonPresets, snapshot, buttons: builtin } ) } );
		notes.push( ...builtinResult.notes.map( ( n ) => `${ surface }: ${ n }` ) );
		// The buy box's order of the flow's opener and Add to Cart, from the draft's order of the two controls.
		const order = orderWrite( controls );
		if ( order ) {
			build.writes.push( order );
			build.settings[ order.attr ] ??= { status: 'written', code: 'written', part: null };
		}
		// The hover looks of the surface's parts that none of those writes hold.
		const hovers = hoverLooks( {
			block: loc.block, reads: ownOnly( looked ), selectors: live.selectors, beyond: liveMap?.beyondSettings?.[ loc.block ], sheet: sheetOf( loc.block ),
			boxed: ( part ) => blockRowsOf.some( ( r ) => part === r.css_element && ! r.css_state && BOX_LOOK.test( r.css_property ?? '' ) ),
			presses: ( part ) => builtinResult.buttons.some( ( b ) => b.part === part && b.preset && presetPresses( buttonPresets, b.preset ) ),
			timed: ( part ) => builtinResult.buttons.some( ( b ) => b.part === part && b.preset ) || blockRowsOf.some( ( r ) => part === r.css_element && /(^|,)transition/.test( r.css_property ?? '' ) && build.writes.some( ( w ) => w.attr === r.attr_name ) ),
			held: ( part ) => heldHover( { part, rows: blockRowsOf, writes: build.writes, buttons: builtinResult.buttons } ),
			// painted-props-exempt: a write row, which holds one property.
			shifted: ( part ) => build.writes.some( ( w ) => /^translate/.test( String( w.property ) ) && ( w.part === part || spec.parts[ w.part ]?.checkedFrom === part ) ),
			read: ( part, instances ) => noSettingFor( { block: loc.block, part, partRows: [], instances, selector: null } ),
		} );
		notes.push( ...hovers.notes.map( ( n ) => `${ surface }: ${ n }` ) );
		const withPart = blockRowsOf.filter( ( r ) => r.css_element );
		const settingsStats = {
			total: blockRowsOf.length, withPart: withPart.length, withoutPart: blockRowsOf.length - withPart.length,
			withoutPartButProperty: blockRowsOf.filter( ( r ) => ! r.css_element && r.css_property ).map( ( r ) => r.attr_name ),
		};
		// The rows the reader pairs (a current-state row read from its current element included).
		const lookRows = lookRowsOf( blockRowsOf, spec );
		const partNames = [ ...new Set( lookRows.map( ( r ) => r.css_element ) ) ];
		const located = ( part ) => Object.values( reads[ part ] || {} ).some( ( l ) => l.length );
		const result = {
			surface, owner: loc.entryOf || surface, block: loc.block, settingsStats, template: loc.template ?? null, postId: loc.template && site ? templateIdOf( site, loc.template ) : ( entry.target?.postId ?? null ), draftFile: noDraft ? `none (${ noDraft })` : mainFile, alsoRead: also, pages,
			rowsPaired: { tableRows: { present: tableParts.length, paired: tableParts.filter( located ).length }, parts: { withSettings: partNames.length, paired: partNames.filter( located ).length } },
			liveSelectors: live.selectors, build, layoutGaps: layoutGaps( { holders, rows: blockRowsOf } ), paint: paintByPart( reads ), cssLooks: unusedLooks( [ ...cssLooksOf( { block: loc.block, build, live: live.selectors, beyond: liveMap?.beyondSettings?.[ loc.block ], reads: ownOnly( stepReads ), locators: { ...group.parts, ...viewPartsOf( group ) } } ), ...hovers.looks, ...signedOutLooks ], spaced.used, modes.taken, ownOnly( reads ) ), partLayout, ...( derivedParts ? { derived: derivedParts } : {} ), ...( signedTabs ? { tabs: signedTabs } : {} ), ...( PART_ENTRANCES[ loc.block ] ? { entranceHomes: entranceHomes( { reads, holds: PART_ENTRANCES[ loc.block ] } ) } : {} ), located: Object.fromEntries( Object.entries( reads ).map( ( [ part, byWidth ] ) => [ part, Object.fromEntries( Object.entries( byWidth ).map( ( [ w, l ] ) => [ w, l.map( ( i ) => ( { text: i.text, tag: i.tag, box: i.box, ...( draftElementOf( i, spec.rootName ) ) } ) ) ] ) ) ] ) ),
		};
		// The post's blocks of the type: of several (a header's basket button per device), each takes the settings of the parts it
		// draws (lib/part-look-instances.mjs).
		const planOf = () => {
			const saved = readSavedBlock( { site, postId: result.postId, block: loc.block } );
			return { saved, plan: instancePlan( { blocks: saved.all, spec, owners: group.owners, writes: build.writes, rows: blockRowsOf } ) };
		};
		// A block the site build places only where the draft draws its part (data/part-locators.json `placedWhereDrawn`: the basket's
		// gift switch, lib/site-build-cart-content.mjs) is read, and never compared or verified on a post that does not hold it.
		if ( loc.placedWhereDrawn && site && ( compare || verify ) && ! readSavedBlock( { site, postId: result.postId, block: loc.block } ).count ) {
			notes.push( `${ surface }: post ${ result.postId } holds no ${ loc.block } (${ loc.placedWhereDrawn }), so nothing is compared or verified` );
			results[ surface ] = result;
			continue;
		}
		if ( compare ) {
			const { saved, plan } = planOf();
			if ( saved.count > 1 ) {
				notes.push( `${ surface }: post ${ result.postId } holds ${ saved.count } ${ loc.block } blocks; each takes the settings of the parts it draws` );
				const unplaced = plan.unplaced( build.writes.map( ( w ) => w.attr ) );
				unplaced.length && notes.push( `${ surface }: no ${ loc.block } block draws the part of ${ unplaced.join( ', ' ) }, so they are not compared` );
			}
			result.customCss = customCssOf( saved.attrs );
			if ( compare ) {
				result.compare = compareSettings( { writes: build.writes, settings: build.settings, saved: plan.view.attrs, lookAttrs: lookRows.map( ( r ) => r.attr_name ), site: snapshot } );
			}
		}
		// A surface whose page needs what a run cannot open (the order confirmation shows only at a real order's address) is read
		// and compared, never verified (its locator's `verify: false`).
		const verifies = verify && false !== loc.verify;
		verify && ! verifies && notes.push( `${ surface }: not verified (its page shows only at a real order's address); read and compared only` );
		const base0 = verifies || shots ? ( site ? siteUrl( targetOf( site, readTargets() ), REPO ) : null ) : null;
		const openerDrawn = Object.entries( group.parts ).some( ( [ name, p ] ) => [].concat( p.match?.shopPart ?? [] ).includes( OPENER_PART ) && located( name ) );
		let productPath = null;
		// A real product the template shows, and one linked to a flow where the draft draws the flow's opener.
		const productPathOf = () => ( productPath ??= liveProductPath( { site, productSlugs: draftProductSlugs( [ draftRouteOf( entry ) ] ), flowLinked: openerDrawn } ) );
		const pagePathOf = () => livePathOf( { surface, loc, rows, postId: result.postId, productPath: productPathOf } );
		// The signed-in views: the seeded customer signs in (--login) and the seed names the order whose page is read.
		const signedIn = loc.signedIn && ( verify || shots ) && base0 ? { login, orderView: seed ? signedInSeedOf( fs.readFileSync( seed, 'utf8' ) ).orderView : null } : null;
		if ( loc.signedIn && verify && ! login ) {
			throw new Error( `--verify on ${ surface } needs --login <user:pass> (the seeded customer)` );
		}
		if ( verifies && shots && base0 && signedIn?.login ) {
			result.shots = { before: await shootLiveSignedIn( { base: base0, pagePath: pagePathOf(), login: signedIn.login, orderView: signedIn.orderView, dir: outDir, prefix: `${ surface }-before` } ) };
		} else if ( verifies && shots && base0 && ! loc.signedIn ) {
			result.shots = { before: path.join( outDir, `${ surface }-before-1440.png` ) };
			await shootLiveSurface( { base: base0, pagePath: pagePathOf(), product: false === loc.basket || ! seed ? null : seedOf( fs.readFileSync( seed, 'utf8' ) ), file: result.shots.before } );
		}
		if ( verifies ) {
			const verifyLive = liveOf( partNames );
			const base = siteUrl( targetOf( site, readTargets() ), REPO );
			const product = seed && false !== loc.basket && ! loc.signedIn ? seedOf( fs.readFileSync( seed, 'utf8' ) ) : null;
			result.verify = await verifySurface( {
				buildInputs: { block: loc.block, rows: blockRowsOf, names, locators: spec, reads, snapshot, resolver, selectorOf: ( part ) => ( blockKey ? tableSelector( table, part, blockKey ) : null ), faultOf: faultsOf( { block: loc.block, blockKey, table, listed } ), tableParts, switches, policy: loc.instances || null, liveSelectors: live.selectors },
				built: build,
				readLive: () => ( loc.signedIn ? readLiveSignedIn( { base, pagePath: pagePathOf(), login: signedIn.login, orderView: signedIn.orderView, selectors: verifyLive.selectors, props: READ_PROPS, headed } ) : readLiveSurface( { base, pagePath: pagePathOf(), selectors: verifyLive.selectors, props: READ_PROPS, product, openDrawer: 'header' === ( loc.entryOf ?? surface ), tick: 'tick' === group.probe ? liveMap?.blocks?.[ loc.block ]?.[ group.probePart ] ?? null : null, headed } ) ),
				selectorsNone: verifyLive.none, selectors: verifyLive.selectors, notDrawn: notDrawnOf( derivedParts ), log,
			} );
			failures.push( ...result.verify.failures.map( ( f ) => `${ surface }: ${ f }` ) );
			if ( shots && loc.signedIn ) {
				result.shots = { ...( result.shots || {} ), after: await shootLiveSignedIn( { base, pagePath: pagePathOf(), login: signedIn.login, orderView: signedIn.orderView, dir: outDir, prefix: `${ surface }-after` } ) };
			} else if ( shots ) {
				result.shots = { ...( result.shots || {} ), after: path.join( outDir, `${ surface }-after-1440.png` ) };
				await shootLiveSurface( { base, pagePath: pagePathOf(), product, file: result.shots.after } );
			}
		}
		results[ surface ] = result;
	}
	const totals = totalsOf( results );
	const report = { client, site, compare, generated: new Date().toISOString(), outDir, widths: [ 1440, 768, 375 ], notes, refusals, unread, failures, totals, surfaces: results };
	fs.writeFileSync( path.join( outDir, 'report.json' ), `${ JSON.stringify( report, null, '\t' ) }\n` );
	fs.writeFileSync( path.join( outDir, 'report.md' ), reportMarkdown( { client, site, compare, generated: report.generated, surfaces: results, totals, notes, refusals, failures } ) );
	return { outDir, totals, report, failures, refusals };
}

// The keys the account block's wording class supports (data/account-parts.json stringsSource).
function accountStringKeys() {
	const parts = readJson( ACCOUNT_PARTS_FILE );
	const file = path.join( REPO, parts.stringsSource?.file || '' );
	return fs.existsSync( file ) ? phpListKeys( fs.readFileSync( file, 'utf8' ), parts.stringsSource.list ) : [];
}

// The surfaces a --strict verify fails: every verified surface that is not a full match (a part with settings not verified, a pair
// that still differs, a switch whose part still shows, or nothing compared at all), each as one line with its counts.
export function strictFailuresOf( surfaces ) {
	return Object.values( surfaces || {} ).filter( ( s ) => s.verify && ! s.verify.allMatch ).map( ( s ) => `${ s.surface }: not a full match (${ s.verify.counts.notVerified } of ${ s.verify.counts.partsWithSettings } parts with settings not verified${ notDrawnNote( s.verify.counts ) }, ${ s.verify.counts.differs } pairs still differ, ${ s.verify.counts.compared } pairs compared)` );
}

// `--login user:pass`: the seeded customer the signed-in views are read as ({ user, pass }); the password may hold a colon.
export function loginOf( text ) {
	if ( ! text ) {
		return null;
	}
	const at = String( text ).indexOf( ':' );
	if ( at < 1 || at === String( text ).length - 1 ) {
		throw new Error( '--login takes <user:pass>' );
	}
	return { user: text.slice( 0, at ), pass: text.slice( at + 1 ) };
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	const argv = process.argv.slice( 2 );
	const flag = ( n ) => ( argv.includes( n ) ? argv[ argv.indexOf( n ) + 1 ] : null );
	try {
		const client = flag( '--client' );
		if ( ! client ) {
			throw new Error( 'usage: part-look.mjs --client <slug> [--surface cart|checkout|cart-gift|checkout-gift|my-account|header|header-gift|product|shop|shop-chips|shop-sort|shop-count|shop-filter|shop-price-slider|shop-filter-search|shop-filter-switch|my-account-in|confirmation] [--site <scratch copy>] [--compare] [--verify --seed <seed-out.json> [--login <user:pass>] [--strict]] [--derive] [--out <dir>] [--headed]' );
		}
		const surface = flag( '--surface' );
		if ( surface && ! SURFACES.includes( surface ) ) {
			throw new Error( `--surface must be one of ${ SURFACES.join( ', ' ) }` );
		}
		const r = await runPartLook( { client, surfaces: surface ? [ surface ] : SURFACES, site: flag( '--site' ), compare: argv.includes( '--compare' ), verify: argv.includes( '--verify' ), shots: ! argv.includes( '--no-shots' ), seed: flag( '--seed' ), login: loginOf( flag( '--login' ) ), out: flag( '--out' ), derive: argv.includes( '--derive' ), headed: argv.includes( '--headed' ) } );
		for ( const [ block, t ] of Object.entries( r.totals ) ) {
			console.log( `${ block }: ${ t.written } values to write (${ t.knownFaultWrites } known not to paint), table rows paired ${ t.tableRowsPaired}/${ t.tableRowsPresent }, parts paired ${ t.partsPaired }/${ t.partsWithSettings }, ${ t.unpaired } unpaired, ${ t.noLocator } no locator, ${ t.noSetting } no setting${ t.compare ? `; compare: equal ${ t.compare.equal }, differs ${ t.compare.differs }, hand-set only ${ t.compare.handSetOnly }, route only ${ t.compare.routeOnly }` : '' }` );
		}
		for ( const s of Object.values( r.report.surfaces ) ) {
			const v = s.verify;
			v && console.log( `${ s.surface }: verify ${ v.allMatch ? 'compared every part with settings: all match' : `not a full match: ${ v.counts.notVerified } of ${ v.counts.partsWithSettings } parts with settings not verified${ notDrawnNote( v.counts ) }, ${ v.counts.differs } pairs still differ` } (${ v.counts.matched } of ${ v.counts.compared } compared pairs match)` );
		}
		console.log( `Report: ${ path.join( r.outDir, 'report.md' ) }` );
		r.refusals.forEach( ( f ) => console.error( `REFUSED ${ f }` ) );
		if ( r.failures.length ) {
			r.failures.forEach( ( f ) => console.error( `VERIFY FAILED ${ f }` ) );
		}
		// --strict: a verify that is not a full match fails the run (by default it is reported and the run passes).
		const strict = argv.includes( '--strict' ) ? strictFailuresOf( r.report.surfaces ) : [];
		strict.forEach( ( f ) => console.error( `STRICT ${ f }` ) );
		if ( r.failures.length || r.refusals.length || strict.length ) {
			process.exitCode = 1;
		}
	} catch ( e ) {
		console.error( e.message );
		process.exit( 2 );
	}
}
