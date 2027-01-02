#!/usr/bin/env node
// Phase 2 site run (Spec 48, plan 2026-10-23-cloning-tool-completion, Phase 2 step 4 and 5): every surface of one client
// through inventory, skeleton propose, Fill, the build, Solve, the applier, the shop look and the parity walk, with one status
// line per surface. A failed surface is logged and the run goes on. Each draft file is served from a process of its own
// (lib/draft.mjs::serveDraftApart), asked for as each stage that reads it starts and replaced if it has stopped (::draftServerPool), and surfaces are proposed on a thread of their own (lib/propose-apart.mjs), so neither stalls another surface's browser read; each page surface opens at
// its hash route.
// A surface's inventory root and opener come from its intake skeleton record: a surface that exists only while a draft state
// holds (record `root.viaState`) takes the inventory intake saved with that state open
// (build/intake/inventories/<intakeSurface>.json) and Fill opens the same state (lib/fill-open.mjs); any other surface is read
// live at the tag of the record's root element, at its route. A form opens on its page (entry `draftRoute`) and its live address
// is that page's; a `contentOnly` post surface is skipped unless `--with-content` is passed.
// Template copies (FR-48-56, lib/template-copies.mjs): every surface's inventory, propose and Fill run
// first, then the builds, because a template several pages share takes the shell all their Filled trees have.
// Between the passes each copy's tree is written to trees/template/<slug>.json: a `copy.from: 'pages'` surface from the
// shell its pages share (it reads no draft), a `'fill'` surface (the single-post template at its first post, a WooCommerce
// page's template at that page, a `template` row) from its own Fill, a shop row (`'whole'`) from its whole Filled tree, and
// a `'page'` surface (404, search, archive) from the page copy's shell. Each builds through `wp-build-page.js --template` and
// is recorded as the site build records its own copies; a page whose template has a shell builds only what sits below it.
// A built header, footer or drawer (a page-map layout row) becomes its area's active layout, whatever the pointer named
// before (lib/site-run-layout.mjs, FR-48-55); a run whose `--only` leaves it out changes no pointer.
// A layout surface's post is the site's own, never the id surfaces.json recorded on another copy (lib/layout-posts.mjs, FR-48-55): prepareSite resolves it.
//   node scripts/computed-route/site-run.mjs <client> --site <target> [--only a,b]
//        [--stages inventory,propose,fill,build,toast,solve,apply,walk,check,site-check[,verify]] [--jobs N] [--widths 1440,768,375] [--live-base <url>] [--with-content]
//        [--fresh-draft] [--rerun-reads] [--no-copies] [--strict] [--allow-old-code]
// Before any stage, lib/run-versions.mjs proves every saved file the chosen stages read (draft, records, database, build, the
// site's code, this checkout against origin/main) and refuses the run, listing each old one with its cure.
// --site is the only site the run reads or writes (prepareSite): every surfaces.json entry moves onto it, its address is the live
// address (--live-base overrides it), and a protected site, a site with other post ids than the surfaces' and a scratch copy
// (`local-mediatest*`) in a main checkout are refused before any stage. The run stops before any stage, naming the file and how to
// get it, when sites/<client>/build/intake/facts.json (the propose and fill stages read it) or intake/inventories/ (the inventory
// stage, for a state-driven or form surface) is missing: both are gitignored, so a fresh worktree has neither.
// A stage that did not run (left out of --stages, a WooCommerce page's own, a template copy's apply, a surface skipped) is recorded
// { ok: true, skipped: <reason> } and printed `skip`. The process exits 1 when any stage failed; --strict also exits 1 when any
// stage did not run, and lists them. --no-copies adds no template copy to an --only run: a page under a shell builds from the shell
// already recorded, and fails with a message when none is. A run whose --stages leaves out fill builds and applies the surface's
// newest Fill (fillOutDir), so a timed-out build is retried with --stages build,solve,apply.
// The solve stage (lib/site-run-solve.mjs, solveStage) runs solve.mjs on each surface once EVERY surface of the run is built, so it measures
// finished pages, and before any apply, because Solve rebuilds the post from the tree file surfaces.json names and the applier
// patches the saved post: a --stages list with solve and without apply is refused. A surface's Solve starts once the Solves of the parts its page
// shows have ended (lib/site-run-walk-order.mjs::solveNeeds), <jobs> at a time, each writing
// only its own post, tree and qa/solve/<surface> folder; their builds take turns (lib/build-turn.mjs). After it the content marker, the built-tree hash, a
// template's copy and record and the gate chain's tree are written again from the Solved tree (recordSolved). A surface with nothing to
// compare is recorded not applicable. A failed Solve is a failed stage naming its log; the post is built again from the tree it had before
// Solve, and the surface goes on to its apply and walk; only a surface whose rebuild failed too stops there.
// The apply stage (apply.mjs for that surface with --write) sets the existing block settings the Fill and build cannot see, from the draft's
// runtime. It goes in waves (shared parts, then templates, then pages). The surfaces of a wave read and decide side by side, then write and are checked one
// at a time, each in the site's turn (lib/apply-lanes.mjs, lib/apply-write.mjs), so no page is read while a post is half changed. It runs on a local
// mirror (a page, a post, or a template copy that builds its own tree: its blocks are read and patched in the saved template, so it takes the
// same rules a page does, lib/apply-template-surface.mjs; a shell copy and a Hostinger target are skipped with a note, lib/site-run-apply-skip.mjs;
// a template copy's tree also takes the rules that read only the draft element before it is written, lib/site-run-template-apply.mjs). Its failure stops the
// surface like any stage; the stage result names the ops written and lists any no-setting row naming a setting the block has
// (apply-gate's `unresolved`): a look the clone cannot place is listed there and never fails the stage or the applier.
// The toast stage (Spec 48 FR-48-87, EC-027, lib/site-run-toast.mjs) runs once every surface is built and before any Solve or apply: it reads the
// draft's add-to-bag message (toast-read.mjs: presses the draft's own add button on the first draft page that shows a message, reads the status
// element that appears, at 1440, 768 and 375) and leaves `theme-snapshot.patch.json` (`settings.custom.toast.*`, for the theme extractor's
// `--patch`), `site-options.json` (the `addedToBag` words, for `site-build.mjs --promote-options`) and `toast-read.json` in the run's `toast`
// folder. It reads the draft only and writes no site. Straight after it, a run that writes the site applies every token patch and option file
// its Fills and the toast read wrote (lib/site-run-settings.mjs, recorded as `site-settings`).
// The shop's looks (the basket, the checkout, the account, the header's basket drawer, the product page, the shop's cards, chips, sorting and
// count, the order confirmation) are no stage of this run: Fill writes each into the tree of the surface that holds its block
// (lib/fill-part-look-modes.mjs::partLookModeWrites reads the draft through part-look.mjs's draft read) and Solve judges it like any setting.
// The run ledger (lib/run-ledger.mjs): every surface's stages append what they did with each draft look to
// sites/<client>/build/qa/ledger/<surface>/<Fill stamp>/run.jsonl (the skeleton's drops, Fill's records and silent drops, the
// build's saved markup against Fill's writes in built.json beside it, the applier's plan); --stages ...,verify adds the verify
// stage after apply, tools/clone-ledger.mjs on the built page with that file, writing ledger.json and LEDGER.md beside it.
// The walk stage reuses the draft side an earlier run kept (sites/<client>/build/qa/parity/draft-cache/<surface>.json, keyed by the
// draft's files, the walker's code and the config's draft side: lib/site-run-walk.mjs); --fresh-draft walks the draft afresh.
// A walk stands only by a report it wrote itself: one an earlier run left on disk is refused (lib/run-result.mjs::freshWalk).
// The check stage (after-clone.mjs, recorded once under `run`), before the site check: every visible difference between draft and clone once, on the
// thing whose own value is wrong, the register items it settles, what got worse since the last clone, what it could not check, and which
// stages crashed, were refused or never ran, in sites/<client>/build/qa/after-clone/<stamp>/. What it finds never fails the run; not
// being able to read does.
// The site-check stage (lib/site-run-site-check.mjs) is last: whether the finished local copy works (site-check.mjs), its forms and links
// only after an --only run.
// The Fill stage likewise reuses the browser reads an earlier Fill saved (one store shared by every work folder, keyed by the draft's files,
// the reading code and what is asked: lib/fill-read-cache.mjs, FR-48-120), and says per read in its log whether it reused or read fresh and why;
// --rerun-reads makes every Fill read the draft again.
// Output: sites/<client>/build/qa/site-run/<stamp>/status.json (rewritten after every stage), run.json (lib/site-run-timing.mjs::openRunRecord:
// what the run was asked to do, when it started and ended) and <surface>.<stage>.log.
// Inventory, propose, Fill, Solve and walks run several surfaces at once: as many as the machine has room for (lib/worker-pool.mjs: three to start
// with, then more, up to 12 on 32 logical processors; three on a hosted site), or exactly --jobs. Builds and applies run one at a time (they write the site's database).
import './lib/run-framework-db.mjs';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { assertDraftPage, draftServerPool, serveDraftApart } from './lib/draft.mjs';
import { inventorySources } from './lib/freshness.mjs';
import { readInventory } from './lib/skeleton-inventory.mjs';
import { productTextsOption, recordProductTexts } from './lib/skeleton-product-texts.mjs';
import { pageReveal } from './lib/skeleton-reveal.mjs';
import { inventoryBranches } from './lib/skeleton-data-branches.mjs';
import { permalinkOf } from './lib/fill-route.mjs';
import { skeletonPaths, inventoryStrips } from './skeleton.mjs';
import { proposeApart } from './lib/propose-apart.mjs';
import { mergeDrawerTwin } from './lib/mega-drawer-version.mjs';
import { blocksOfRows } from './lib/skeleton-rerun.mjs';
import { lookJobs } from './lib/setting-record.mjs';
import { pairingWatch } from './lib/skeleton-part-census.mjs';
import { layoutGapsLine } from './lib/part-look-layout-gaps.mjs';
import { unreadParts } from './lib/fill-unread.mjs';
import { notOfferedLine } from './lib/motion-effects.mjs';
import { listSmallTargets, targetsLine } from './lib/small-targets.mjs';
import { allowMissingPaintArg, allowMissingPaintArgs } from './lib/paint-gate.mjs';
import { routeHash, withRoute } from './lib/fill-open.mjs';
import { isStatePage, stateRouteHash } from './lib/state-route.mjs';
import { savedInventoryOf, servedInventoryOf } from './lib/skeleton-saved-inventory.mjs';
import { staleSavedInventories, staleSavedReason, rereadStale } from './lib/saved-inventory-reread.mjs';
import { openRunSession, readEnv } from './lib/wp-run-session.mjs';
import { isContentOnlySurface, isUnwalkedWooPage, wooContentRole } from './lib/site-build-plan.mjs';
import { completenessOf, freshWalk, leftOver } from './lib/run-result.mjs';
import { failureClass, failureCounts } from './lib/failure-class.mjs';
import { walkArgs, walkNone } from './lib/site-run-walk.mjs';
import { savedShown } from './lib/saved-shown.mjs';
import { openerRow, openersUnrecorded, needsShopAddresses } from './lib/site-run-opener-row.mjs';
import { pageMapKeys, surfaceKey } from './lib/manifest-build.mjs';
import { rowKey, treeHash } from './lib/site-build-map.mjs';
import { isOrderSurface, pointAtOrder } from './lib/order-address.mjs';
import { checkRun, leftoverDetail, unheldLooks, LEFTOVERS_FILE, UNHELD_FILE } from './lib/leftovers.mjs';
import { builtReader } from './lib/leftovers-paint.mjs';
import { inPool } from '../parity/lib/page-pool.mjs';
import { openDb } from './lib/db.mjs';
import { buildThenMarkPost, deleteTestOrdersPhp, markPost, markTree, templateRecordPhp, templateUnchangedPhp, testOrderPhp } from './lib/site-build-apply.mjs';
import { draftProductSlugs, liveFactsPhp, readLiveFacts, templateAddresses, livePrimeFor } from './lib/template-live-address.mjs';
import { wpCommand, wpEvalRunner } from './lib/calibration-refs.mjs';
import { recordAddresses } from './lib/site-addresses.mjs';
import { layoutRowsOnSite } from './lib/layout-posts.mjs';
import { SITE_CHECK, siteCheckStage } from './lib/site-run-site-check.mjs';
import { pointAfterBuild } from './lib/site-run-layout.mjs';
import { removeStaleTemplates } from './lib/site-run-stale-templates.mjs';
import { flowTreeFile, writeFlowTree } from './lib/site-run-flow-tree.mjs';
import { RECORD as SITE_TRAIL, trailIn, withoutSiteTrail } from './lib/site-trail.mjs';
import { planLines, planOf, readRecord, recordSiteTrail, takeAsks, writeSiteTrail } from './lib/site-trail-site.mjs';
import { writeSolveTree } from './lib/site-run-solve-tree.mjs';
import { CHECK, checkStage } from './lib/after-clone-stage.mjs';
import { TOP_N, writeRanking } from './lib/site-run-rank.mjs';
import { buildRank, hostsFirst, fillGate } from './lib/site-run-order.mjs';
import { hostSurfaceKey } from './lib/fill-host-paint.mjs';
import { factsFile, loadFacts } from './lib/fact-record.mjs';
import { partialRead } from './lib/fill-partial-read.mjs';
import { builtTreeHash } from './lib/site-run-tree-mark.mjs';
import { runAddonPrices } from './lib/site-build-addon-prices.mjs';
import { flowSurfaceRows, openerControlsOf, runOpenerLabels } from './lib/site-build-flow-opener-label.mjs';
import { shopCopyTree, switchTermSlug } from './lib/site-build-shop-options.mjs';
import { withListWords } from './lib/site-build-shop-blocks.mjs';
import { placePictures } from './lib/choice-flow-pictures.mjs';
import { placeTileGlyphs } from './lib/tile-glyphs.mjs';
import { readMap, siteCredentials, uploadMedia } from './lib/media-upload.mjs';
import { mapEntries } from './lib/fill-media.mjs';
import { itemSource } from './lib/media/write.mjs';
import { flowProductIdsFor } from './lib/site-build-flow-product.mjs';
import { assertScratchRunPlace, assertUnprotected, readTargets, secretsPath, siteUrl, surfacesOnSite, targetOf } from './lib/site-targets.mjs';
import { WHOLE_TREE, commonChain, contentUnder, copyFile, copyTree, readShell, shellWithRefs, splitShell, writeCopy } from './lib/template-copies.mjs';
import { inventoryRootFor, partsOf, writePart } from './lib/template-frame.mjs';
import { splitHalvesUnplaced } from './lib/skeleton-split-menu.mjs';
import { applyTemplateRules } from './lib/site-run-template-apply.mjs';
import { applySkip } from './lib/site-run-apply-skip.mjs';
import { clientLedger } from './lib/apply-ledger.mjs';
import { openRunLedger, runLedgerFileOfFill } from './lib/run-ledger.mjs';
import { applyRunRows, buildRunRows } from './lib/run-ledger-build.mjs';
import { ledgerTargets } from './lib/ledger-pairs.mjs';
import { blockSchema } from './lib/resolve.mjs';
import { summaryRows } from './lib/apply-summary.mjs';
import { writeWordingReport } from './lib/draft-wordings.mjs';
import { checkRunVersions, filledFromDraft, refusal } from './lib/run-versions.mjs';
import { stageMarks, markFill } from './lib/stage-mark.mjs';
import { clearJournal, journalFile } from './lib/solve-journal.mjs';
import { runToastStage, TOAST, toastPlan } from './lib/site-run-toast.mjs';
import { applyRunSettings, settingsDetail, settlingFolders } from './lib/site-run-settings.mjs';
import { applyShopSettings } from './lib/site-run-shop-settings.mjs';
import { refreshSiteInfo } from './lib/site-run-site-info.mjs';
import { readToast } from './toast-read.mjs';
import { ADD_PRESS, addPressDue, addPressStep, pageAddress, pressPages } from './lib/draft-add-press.mjs';
import { loadSnapshot } from './lib/normalise.mjs';
import { SOLVE, runPasses, solveNone, solveStagesProblem, solveSurface, solveWaves, wholeTree } from './lib/site-run-solve.mjs';
import { solveNeeds, walkNeeds } from './lib/site-run-walk-order.mjs';
import { checkBeforeParts } from './lib/site-run-build-check.mjs';
import { launchSolve } from './lib/site-run-launch.mjs';
import { rebaseDraftUrl, serveSurfaceDraft } from './lib/solve-draft.mjs';
import { turnWaitIn, withBuildTurn } from './lib/build-turn.mjs';
import { writeInPlace } from './lib/apply-hold.mjs';
import { workerPool, jobsFlag, siteCeiling, MIN_WORKERS } from './lib/worker-pool.mjs';
import { commitOf, exclusiveQueue, recordedRun } from './lib/site-run-timing.mjs';
import { navCurrentReadStep, navCurrentSteps, navCurrentWriteStep } from './lib/site-run-nav-current.mjs';
import { ownTemplateOf } from './lib/apply-template-surface.mjs';
import { menusArgs, menusDetail, menusDue } from './lib/site-run-menus.mjs';
import { refreshDetail, refreshSteps } from './lib/site-run-refresh.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..' );
// The run-level stage names of R104's two steps in status.json.
const NAV_CURRENT_READ = 'nav-current';
const NAV_CURRENT_WRITE = 'nav-current-write';
const MENUS = 'menus';
const ALL_STAGES = [ 'inventory', 'propose', 'fill', 'build', 'toast', 'solve', 'apply', 'walk', 'check', SITE_CHECK ];
// The stages that open, write or read a surface's post on the site (the others read the draft alone): only a run with one of them needs a
// layout surface's post to exist on the site.
export const POST_STAGES = [ 'build', 'solve', 'apply', 'walk', 'verify' ];
// The stages a run takes only when --stages names them: verify (tools/clone-ledger.mjs reads the built page against the draft
// and the run ledger file, after apply).
const ASKED_STAGES = [ 'verify' ];
// Recorded after the toast read, never named in --stages: the run's site-wide settings (lib/site-run-settings.mjs).
const SETTINGS = 'site-settings';
// Recorded after every Fill, never named in --stages: the completeness check of its run folder (lib/leftovers.mjs).
export const COMPLETE_STAGE = 'complete';

// The names in a --stages list that are not stages: a misspelt one would otherwise leave its stage out without a word.
export const unknownStages = ( stages ) => stages.filter( ( s ) => ! ALL_STAGES.includes( s ) && ! ASKED_STAGES.includes( s ) );

const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
// Whether the run writes the site at all (a surface's post or template, or the site's own settings).
const writesSite = ( stages ) => [ 'build', 'solve', 'apply' ].some( ( s ) => stages.includes( s ) );
// Why the Fill in `dir` is held (lib/fill-partial-read.mjs), from its opener.json; null for a surface nothing opens.
const partialReadOf = ( dir ) => partialRead( fs.existsSync( path.join( dir, 'opener.json' ) ) ? readJson( path.join( dir, 'opener.json' ) ) : null );
const stamp = () => new Date().toISOString().replace( /\.\d+Z$/, '' ).replace( /:/g, '-' );

// Runs a command, writes its output to `logFile` and resolves with { code, tail } (the last lines). `onChild( child )` takes the process, which then has
// a message channel to this one.
function run( cmd, args, { logFile, env = {}, cwd = REPO, onChild = null } ) {
	return new Promise( ( resolve ) => {
		const out = fs.createWriteStream( logFile );
		const child = spawn( cmd, args, { cwd, env: { ...process.env, ...env }, stdio: [ 'ignore', 'pipe', 'pipe', ...( onChild ? [ 'ipc' ] : [] ) ] } );
		onChild?.( child );
		child.stdout.pipe( out, { end: false } );
		child.stderr.pipe( out, { end: false } );
		child.on( 'close', ( code ) => {
			out.end();
			const lines = fs.readFileSync( logFile, 'utf8' ).trimEnd().split( /\r?\n/ );
			resolve( { code, tail: lines.slice( -4 ).join( ' | ' ).slice( 0, 600 ) } );
		} );
	} );
}

// The apply stage's result, read from the applier's log: the ops planned, the rows by status (from its summary table) and the
// gate's count. A look the clone cannot place (a no-setting row naming a setting the block has, the gate's `unresolved`) is
// listed in the result and never stops the surface: verify and the walk still run, and no-setting-review.json names each row
// (Bean 2026-11-20); a no-effect or unchecked write is reported the same way.
export function applyDetail( logFile, fallback ) {
	const log = fs.existsSync( logFile ) ? fs.readFileSync( logFile, 'utf8' ) : '';
	const ops = /^[^\s:]+: (\d+) ops, (\d+) rows$/m.exec( log );
	const gate = /no-setting rows: (\d+) confirmed, (\d+) unjudged, (\d+) unresolved/.exec( log );
	if ( ! ops && ! gate ) {
		return fallback;
	}
	const rows = summaryRows( log );
	const total = ( status ) => rows.reduce( ( a, r ) => a + r[ status ], 0 );
	const unresolved = Number( gate?.[ 3 ] ?? 0 );
	const detail = `${ ops ? `${ ops[ 1 ] } ops` : 'no ops' }${ gate ? `, ${ gate[ 1 ] } no-setting, ${ unresolved } unresolved` : '' }, ${ total( 'no-effect' ) } no-effect, ${ total( 'unchecked' ) } unchecked${ total( 'differs' ) ? `, ${ total( 'differs' ) } differ (verify rows, Fill's to write)` : '' }`;
	// The applier's own listing (`unresolved: <surface> <block> <prop>: <why>`), so the run report names each look without the
	// review file, which the next surface's apply overwrites.
	const listed = [ ...log.matchAll( /^unresolved: (.+)$/gm ) ].map( ( m ) => m[ 1 ].trim() );
	return unresolved ? `${ detail }; ${ unresolved } look(s) the clone could not place, listed not failed${ listed.length ? `: ${ listed.join( ' | ' ) }` : ' (no-setting-review.json)' }` : detail;
}

// The run's lock: the builds passed to it run one after another, in the order they asked.
const exclusive = exclusiveQueue();

// The walker's browser: headless, or visible with SGS_HEADED=1 as the other host tools take it (a Hostinger test site
// answers a headless browser with a 403 bot challenge, so a walk of one with `--live-base` and SGS_LIVE_ORIGIN needs it).
const headlessFlag = ( env = process.env ) => ( env.SGS_HEADED && '0' !== env.SGS_HEADED ? [] : [ '--headless' ] );

// The row kinds a surface keyed by slug or route can name: a page, the WooCommerce shop page (`shop`) and the single-product
// template (`product`, every product uses it).
const PAGE_LIKE = [ 'page', 'shop', 'product' ];

// Where one surface is read: the draft route it opens at, the page-map row whose permalink is its live address, and why it is
// skipped (a content-only post surface runs only with `--with-content`). The route is the entry's `draftRoute` (a form's
// page, a post's route), else its page row's route, else its intake record's route. A post surface (`contentOnly`) and the
// single-post template (`fromPost`) are read at the post row's address; a form is read on its page, the page row carrying
// its `draftRoute`; any other surface at the page row its key names. `routing` (intake.json `routing`) names the adapter: a
// state-page draft is reached by state, so the hash is that state route (lib/state-route.mjs); a page-file draft is reached
// by the file the surface's `draftIndex` names, so it takes no hash.
export function surfaceReach( { key, entry, skel, rows, withContent = false, routing = null } ) {
	const routeName = ( r ) => String( r ?? '' ).replace( /^#?\/?/, '' );
	const postSlug = entry.fromPost ?? ( entry.contentOnly ? key : null );
	// A template copy Filled on its own is read at the row playing it (`copy.row`, a row key).
	const byRow = 'fill' === entry.copy?.from ? rows.find( ( r ) => rowKey( r ) === entry.copy.row ) : null;
	const own = byRow ?? ( postSlug ? rows.find( ( r ) => 'post' === r.postType && r.slug === postSlug ) : rows.find( ( r ) => PAGE_LIKE.includes( r.postType ) && ( r.slug === key || r.route === key ) ) );
	const named = entry.draftRoute && ! postSlug ? rows.find( ( r ) => 'page' === r.postType && r.route === routeName( entry.draftRoute ) ) : null;
	const row = own ?? named ?? null;
	// A surface the manifest marks `noDraft` (one of WooCommerce's own pages the draft has no page for) has nothing to read.
	const skip = entry.noDraft ?? ( isContentOnlySurface( entry ) && ! withContent ? 'content-only post surface: pass --with-content to read its post content' : null );
	// A state-page draft ignores a route hash: its route is the state fragment Fill, the inventory read and the walker set on the loaded draft.
	const at = ( r ) => ( 'files' === routing?.adapter ? '' : isStatePage( routing ) ? ( stateRouteHash( r ) ? `#${ stateRouteHash( r ) }` : '' ) : routeHash( r ) ?? '' );
	const hash = entry.draftRoute ? at( entry.draftRoute ) : own && [ 'page', 'template' ].includes( own.postType ) ? ( 'home' !== own.route ? at( own.route ) : '' ) : at( skel?.route );
	return { row, hash, skip };
}

// The live address of a row: a page or post's permalink; a `template` row's template where WordPress shows it (the search
// results for any query, the not-found page for an address nothing holds, the order confirmation at the run's test order,
// `shown`: template slug -> address), or null when the run has none. A shop or product row shows its template at the address the
// live site answered (lib/template-live-address.mjs::templateAddresses): the shop page, a product the draft names.
export function liveAddress( row, rows, shown = {} ) {
	if ( [ 'shop', 'product' ].includes( row?.postType ) ) {
		return shown[ row.template ] ?? null;
	}
	if ( 'template' !== row?.postType ) {
		return row ? permalinkOf( row, rows ) : '/';
	}
	return { search: '/?s=sgs', 404: '/sgs-no-such-page/', ...shown }[ row.template ] ?? null;
}

// Whether the run reads the order confirmation, which shows only at an order's received page.
export const needsTestOrder = ( surfaces, keys ) => keys.some( ( k ) => isOrderSurface( surfaces[ k ] ) );

// The path and query of the received page a test order reply names ({ url }), or null for a reply with no url.
export const orderAddress = ( reply ) => ( reply?.url ? ( ( u ) => `${ u.pathname }${ u.search }` )( new URL( reply.url ) ) : null );

// The surfaces a run covers: the named ones, plus the drawer copy of each named mega panel, plus each template copy a named page's content sits in (its shell decides what
// the page's post holds) and, with the page copy, the copies built from its shell. `copies: false` (--no-copies) adds none: a
// page then builds from the shell already recorded.
export function runKeys( surfaces, only, { copies = true } = {} ) {
	const keys = Object.keys( surfaces ).filter( ( k ) => ! only || only.includes( k ) );
	const add = ( k ) => k && Object.hasOwn( surfaces, k ) && ! keys.includes( k ) && keys.push( k );
	// A mega panel's drawer copy is read with the panel (its build merges the copy's Filled tree).
	only && [ ...keys ].forEach( ( k ) => add( surfaces[ k ].drawerTwin ) );
	if ( ! only || ! copies ) {
		return keys;
	}
	[ ...keys ].forEach( ( k ) => surfaces[ k ].shell && add( `template-${ surfaces[ k ].shell }` ) );
	keys.includes( 'template-page' ) && Object.keys( surfaces ).filter( ( k ) => 'page' === surfaces[ k ].copy?.from ).forEach( add );
	return keys;
}

// The keys whose surface the page map still has, and the `gone` ones. manifest.mjs keeps an entry whose row the page map dropped (a pick builder
// read as a choice flow once, now part of its page): no page of the clone holds it, and its post id is the one it had when it was last written,
// on whichever site that was, so it is neither built nor compared.
export function keysInMap( keys, rows, surfaces = {} ) {
	const inMap = pageMapKeys( rows );
	// A mega panel's drawer copy (`versionOf`) has no row: it is held by the page of the panel it versions.
	const held = ( k ) => inMap.has( k ) || ( null != surfaces[ k ]?.versionOf && inMap.has( surfaces[ k ].versionOf ) );
	return { keys: keys.filter( held ), gone: keys.filter( ( k ) => ! held( k ) ) };
}

// The copy trees from the pass's Filled trees (`filled`: surface key -> tree): { slug: { tree, shell } } for every
// template surface in `keys`. A 'pages' copy takes the shell its pages share, each page's own shell from this run or as
// the copy last recorded it; 'page' copies take the page copy's shell; `buildDir` holds the recorded shells.
export function copyTrees( { surfaces, keys, filled, buildDir } ) {
	const out = {};
	const shellOf = ( slug ) => out[ slug ]?.shell ?? readShell( buildDir, slug );
	const order = [ 'whole', 'fill', 'pages', 'page' ];
	const mine = keys.filter( ( k ) => surfaces[ k ].copy && surfaces[ k ].target?.template ).sort( ( a, b ) => order.indexOf( surfaces[ a ].copy.from ) - order.indexOf( surfaces[ b ].copy.from ) );
	for ( const key of mine ) {
		const e = surfaces[ key ];
		const slug = e.target.template;
		const from = e.copy.from;
		if ( 'whole' === from || 'fill' === from ) {
			if ( filled[ key ] && ( 'whole' === from || WHOLE_TREE.includes( slug ) ) ) {
				out[ slug ] = { tree: copyTree( { slug, whole: filled[ key ] } ), shell: null };
			} else if ( filled[ key ] ) {
				// The surfaces built below this copy's shell (the posts under the single copy) each have that shared wrapper as their
				// root, so it carries each one's ref as a 'pages' copy's does; a post this run did not Fill keeps its recorded chain.
				const had = readShell( buildDir, slug )?.surfaces || {};
				const own = splitShell( filled[ key ] ).chain;
				const each = Object.fromEntries( Object.keys( surfaces ).filter( ( k ) => slug === surfaces[ k ].shell ).map( ( k ) => [ k, filled[ k ] ? splitShell( filled[ k ] ).chain : had[ k ] ] ).filter( ( [ , c ] ) => c ) );
				const chain = shellWithRefs( own, [ own, ...Object.values( each ) ] );
				out[ slug ] = { tree: copyTree( { slug, chain } ), shell: { chain, from: key, ...( Object.keys( each ).length ? { surfaces: each } : {} ) } };
			}
		} else if ( 'pages' === from ) {
			const had = readShell( buildDir, slug )?.surfaces || {};
			const each = Object.fromEntries( e.copy.surfaces.map( ( k ) => [ k, filled[ k ] ? splitShell( filled[ k ] ).chain : had[ k ] ] ).filter( ( [ , c ] ) => c ) );
			if ( Object.keys( each ).length ) {
				const chain = shellWithRefs( commonChain( Object.values( each ) ), Object.values( each ) );
				out[ slug ] = { tree: copyTree( { slug, chain } ), shell: { chain, surfaces: each } };
			}
		} else if ( 'page' === from && shellOf( 'page' ) ) {
			out[ slug ] = { tree: copyTree( { slug, chain: shellOf( 'page' ).chain } ), shell: null };
		}
	}
	return out;
}

// The folder a surface's later stages read its Fill from (`fillRoot`: sites/<client>/build/qa/fill/<surface>). A run that Fills
// writes a new stamped folder (`fresh`); a run whose --stages leaves Fill out (a build retried with --stages build,apply) reads
// the newest stamped folder holding a filled.tree.json, so the build takes the Fill an earlier run wrote. Null when there is none:
// the build then fails naming the missing tree.
export function fillOutDir( { fillRoot, fills, fresh, exists = fs.existsSync, list = ( d ) => ( fs.existsSync( d ) ? fs.readdirSync( d ) : [] ) } ) {
	if ( fills ) {
		return path.join( fillRoot, fresh );
	}
	const done = list( fillRoot ).filter( ( d ) => /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}$/.test( d ) && exists( path.join( fillRoot, d, 'filled.tree.json' ) ) ).sort();
	return done.length ? path.join( fillRoot, done.at( -1 ) ) : null;
}

// The tree a mega panel's build takes: with `drawerTwin` on its surfaces.json entry, the panel's Filled tree with the drawer copy's
// Filled tree in it as the drawer version (lib/mega-drawer-version.mjs::mergeDrawerTwin); without, its own tree. A twin named but not
// Filled stops the build ({ stop }), so no panel is built with one of its two versions. `twinDir`: the twin's newest Fill folder or null.
export function drawerVersionTree( { entry, bar, twinDir, readTwin } ) {
	if ( ! entry.drawerTwin ) {
		return { tree: bar };
	}
	if ( ! twinDir ) {
		return { stop: `its drawer copy ${ entry.drawerTwin } has no Fill: run that surface (propose, fill) first, or the panel would build with one of its two versions` };
	}
	return { tree: mergeDrawerTwin( { bar, twin: readTwin( twinDir ) } ) };
}

// The gate chain's command line for one ranked surface (after `node`): its Solve report, the client, the site and --tree, the tree
// the surface's build used this run (`built`: surface key -> repo-relative tree file). Null when nothing was built for it this run:
// a newer Fill whose build failed, or an older one, would tie the walk's rows to blocks the live page does not hold.
export function gateChainArgs( { surface, gateDir, client, site, built } ) {
	const tree = built.get( surface );
	return tree ? [ 'scripts/computed-route/gate-chain.mjs', path.join( gateDir, 'solve-report.json' ), '--client', client, '--site', site, '--tree', tree ] : null;
}

// One stage's record in status.json: { ok, startedAt, seconds, waitedSeconds, detail?, failureClass? }. `seconds` is the whole time from
// `startedAt` (`started`, a clock reading), `waitedSeconds` the part of it spent queuing for the run's lock or a build's turn (`waited`, ms); a stage that failed carries its class (`failureClass`:
// the error's own, else classed from the message, lib/failure-class.mjs); a stage that did not run is { ok: true, skipped: <reason>, seconds: 0 }
// (it did not fail, and it did not run). A stage that has nothing to do by design (`na`: a shell copy has no draft surface of its own to
// apply, WooCommerce keeps its own page's content) also carries `notApplicable: true`, which --strict does not count as a gap. `left`: how many
// findings a stage that did its work counted beside the result (lib/run-result.mjs::leftOver); it never fails the run.
export function stageRecord( { ok, ms = 0, detail = null, skipped = null, na = false, failureClass: own = null, started = null, waited = 0, left = null } ) {
	return skipped
		? { ok: true, skipped, seconds: 0, ...( na ? { notApplicable: true } : {} ), ...( detail ? { detail } : {} ) }
		: { ok, ...( null === started ? {} : { startedAt: new Date( started ).toISOString() } ), seconds: Math.round( ms / 1000 ), ...( null === started ? {} : { waitedSeconds: Math.round( waited / 1000 ) } ), ...( detail ? { detail } : {} ), ...( null === left ? {} : { left } ), ...( ok ? {} : { failureClass: failureClass( detail, own ) } ) };
}

// The printed line of a stage: `ok`, `FAIL`, `skip` or `left` (it did its work and counted something left over), the surface, the stage, its seconds and its detail or skip reason.
export function stageLine( key, stage, record ) {
	const label = record.skipped ? 'skip' : ! record.ok ? 'FAIL' : record.left ? 'left' : 'ok  ';
	const why = record.skipped ?? record.detail;
	return `${ label } ${ key } ${ stage } ${ record.seconds }s${ why ? ` - ${ why }` : '' }`;
}

// The stages of a status object that failed or did not run, as "<surface> <stage>: <why>" lines: { failed, skipped }. A stage
// recorded not applicable is neither.
export function stageProblems( status ) {
	const out = { failed: [], skipped: [] };
	for ( const [ key, stages ] of Object.entries( status ) ) {
		for ( const [ stage, r ] of Object.entries( stages ) ) {
			r.skipped && ! r.notApplicable && out.skipped.push( `${ key } ${ stage }: ${ r.skipped }` );
			! r.ok && out.failed.push( `${ key } ${ stage }: ${ r.detail ?? 'failed' }` );
		}
	}
	return out;
}

// The stages WooCommerce's own cart or checkout page never runs: WooCommerce renders the page's content itself, so a proposal,
// Fill, build, Solve, apply or walk of it is one nothing uses. Its layout is the template-<slug> surface, which proposes, Fills, builds
// and walks itself (a proposal of the page ran checks on a proposal nothing used and failed Mama's cart and checkout).
export const WOO_PAGE_STAGES = [ 'propose', 'fill', 'build', 'solve', 'apply', 'walk' ];

// The stage runner of each surface (`stages`: the run's --stages; `note`: the run's status writer), as ( key, wooPage ) =>
// ( stage, fn ) => whether the surface goes on. A stage not asked for counts as passed; a stage of WooCommerce's own page
// (`wooPage`: its role) in WOO_PAGE_STAGES is recorded not applicable, and its walk then stops; a failed stage stops the surface.
// `fn( waits )` adds the time it queued to `waits.ms`. `now` is the clock.
export async function completeStage( { key, out, states, note, url = null, tree = null, reader = null, check = checkRun, db = openDb } ) {
	const from = Date.now();
	try {
		let open = check( out, { states, db: db() } );
		// A value the built page already paints is no leftover (lib/leftovers-paint.mjs).
		if ( open?.length && reader && url ) {
			open = await reader.check( url, open, out, tree );
			fs.writeFileSync( path.join( out, LEFTOVERS_FILE ), JSON.stringify( open, null, 1 ) );
			fs.writeFileSync( path.join( out, UNHELD_FILE ), JSON.stringify( unheldLooks( open ), null, 1 ) );
		}
		// What is left over is a finding about the clone, counted beside the run's result; a check that throws did not do its work and fails it.
		open && note( key, COMPLETE_STAGE, true, Date.now() - from, open.length ? leftoverDetail( open ) : 'nothing left over', null, false, null, { left: open.length } );
	} catch ( e ) {
		note( key, COMPLETE_STAGE, false, Date.now() - from, String( e.message || e ).slice( 0, 600 ) );
	}
}

// The completeness check of every surface in `runs` (lib/run-result.mjs::completenessOf), after the run's last stage: a run that reached the built pages (`built`) reads them, the surfaces side by
// side on the reader's own page pool.
export async function completeRuns( { runs, built, note, open = builtReader, stage = completeStage } ) {
	let reader = null;
	try {
		reader = built && runs.length ? await open() : null;
	} catch ( e ) {
		note( 'run', COMPLETE_STAGE, false, 0, `no built page can be read, so every leftover stands: ${ String( e.message || e ).slice( 0, 300 ) }` );
	}
	const check = ( r ) => stage( { ...r, note, reader } );
	if ( reader?.pool ) {
		await inPool( runs, check, reader.pool, { poll: 1000 } );
	} else {
		for ( const r of runs ) {
			await check( r );
		}
	}
}

export function surfaceStepper( { stages, note, start = () => {}, now = Date.now } ) {
	return ( key, wooPage ) => async ( stage, fn ) => {
		if ( ! stages.includes( stage ) ) {
			note( key, stage, true, 0, null, 'not in --stages' );
			return true;
		}
		if ( wooPage && WOO_PAGE_STAGES.includes( stage ) ) {
			note( key, stage, true, 0, null, `WooCommerce's own ${ wooPage } page keeps WooCommerce's content (its layout is the template-<slug> surface)`, true );
			return 'walk' !== stage;
		}
		start( key, stage );
		const t = now();
		const waits = { ms: 0 };
		const timing = () => ( { started: t, waited: waits.ms } );
		try {
			const r = await fn( waits );
			note( key, stage, true, now() - t, r, null, false, null, timing() );
			return true;
		} catch ( e ) {
			note( key, stage, false, now() - t, String( e.message || e ).slice( 0, 600 ), null, false, e.failureClass, timing() );
			return false;
		}
	};
}

// The end of WooCommerce's own page after its inventory (`step`: its surfaceStepper runner): each later stage is recorded not
// applicable, and nothing after the inventory runs, so no later code reads a proposal or Fill the page never made.
export async function endWooPage( step ) {
	for ( const stage of WOO_PAGE_STAGES ) {
		await step( stage, async () => {
			throw new Error( `WooCommerce's own page ran its ${ stage }` );
		} );
	}
}

// The propose stage's result line. A proposal problem (a part no block fits, a handoff record no mechanism matches) is
// reported and the surface goes on with the proposal as it stands (Spec 48 section 8: a clone goes through by default);
// with --strict (`strict`) it fails the stage.
export function proposeDetail( r, { strict = false } = {} ) {
	const counts = `${ r.proposal.counts.skeletonNodes } nodes, ${ r.proposal.counts.low } low`;
	if ( ! r.problems.length ) {
		return counts;
	}
	const said = `${ r.problems.length } proposal problem${ 1 === r.problems.length ? '' : 's' }: ${ r.problems.join( '; ' ) }`.slice( 0, 500 );
	if ( strict || r.unanswered?.length ) {
		throw new Error( said );
	}
	return `${ counts }; ${ said }`;
}

// The process exit code of a finished run: 1 when any stage failed, and with --strict (`strict`) when any stage did not run.
export function runExit( status, { strict = false } = {} ) {
	const { failed, skipped } = stageProblems( status );
	return failed.length || ( strict && skipped.length ) ? 1 : 0;
}

// The keys of `keys` whose surface reads a draft: not a copy from its pages' shell or the page copy's, not a surface with no draft, and
// not a content-only post unless the run carries content.
export const draftReadKeys = ( { surfaces, keys, withContent = false } ) => keys.filter( ( k ) => ! [ 'pages', 'page' ].includes( surfaces[ k ].copy?.from ) && ! surfaces[ k ].noDraft && ! ( isContentOnlySurface( surfaces[ k ] ) && ! withContent ) );

// A state-driven surface and a form (read on its page, with no root selector of its own) take the inventory intake saved; every
// other surface is read from the draft as the inventory stage starts.
export const readsSavedInventory = ( skel ) => !! ( skel?.root?.viaState || 'form' === skel?.kind );

// What the run reads that a fresh worktree lacks (sites/<client>/build/intake/facts.json and inventories/ are gitignored): the
// propose and fill stages read facts.json, and the inventory stage reads inventories/ for a state-driven or form surface. One
// message per missing path, naming it and how to get it; a surface that reads no draft (a copy, a content-only post without
// --with-content, a surface with no draft) needs neither. `exists` is for tests.
export function intakeInputsMissing( { client, build, stages, surfaces, keys, intake, withContent = false, exists = fs.existsSync } ) {
	const reads = draftReadKeys( { surfaces, keys, withContent } );
	const out = [];
	const at = ( ...p ) => path.join( build, 'intake', ...p );
	if ( reads.length && [ 'propose', 'fill' ].some( ( s ) => stages.includes( s ) ) && ! exists( at( 'facts.json' ) ) ) {
		out.push( `sites/${ client }/build/intake/facts.json is missing, and the ${ [ 'propose', 'fill' ].filter( ( s ) => stages.includes( s ) ).join( ' and ' ) } stage reads it (it is gitignored, so a fresh worktree has none): copy it from the checkout that holds it (cp <that checkout>/sites/${ client }/build/intake/facts.json sites/${ client }/build/intake/) or write it with node scripts/computed-route/intake.mjs --facts ${ client }` );
	}
	const fromSaved = reads.filter( ( k ) => readsSavedInventory( intake?.skeletons?.[ surfaces[ k ].intakeSurface ] ) );
	if ( fromSaved.length && stages.includes( 'inventory' ) && ! exists( at( 'inventories' ) ) ) {
		out.push( `sites/${ client }/build/intake/inventories/ is missing, and the inventory stage reads it for ${ fromSaved.slice( 0, 3 ).join( ', ' ) }${ fromSaved.length > 3 ? ` and ${ fromSaved.length - 3 } more` : '' } (it is gitignored, so a fresh worktree has none): copy it from the checkout that holds it (cp -r <that checkout>/sites/${ client }/build/intake/inventories sites/${ client }/build/intake/) or write it with node scripts/computed-route/intake.mjs ${ client }` );
	}
	return out;
}

// What a run on `site` reads and writes, before any stage: the named site is the only one. It must be a target and not protected,
// a scratch copy runs only from a worktree, and every surface entry moves onto the site (a site with other post ids throws).
// Returns { surfaces, base, target }: the retargeted manifest, the live address of every page read or built (the site's own,
// unless `liveOverride` is given) and the site's target.
// `only` is the run's --only list: a header, footer or drawer surface outside it keeps its committed id (nothing builds it), while one
// inside it takes the site's own post or the run stops naming the row (lib/layout-posts.mjs). A surface outside it whose post ids belong
// to a site that shares none with `site` is left out of the run's manifest and named in one log line (lib/site-targets.mjs::surfacesOnSite). `layout` replaces the site read (tests);
// `client` names the client in that message.
export function prepareSite( { site, surfaces, targets, repo, liveOverride = null, only = null, layout = null, client } ) {
	const target = targetOf( site, targets );
	assertUnprotected( site, targets );
	assertScratchRunPlace( site, repo );
	const left = [];
	const placed = surfacesOnSite( surfaces, site, targets, { only, layout, client, left } );
	left.length && console.log( `site-run: ${ left.length } surface(s) outside --only left out, their post ids belong to another site: ${ left.map( ( l ) => `${ l.key } (${ l.site })` ).join( ', ' ) }` );
	return {
		surfaces: placed,
		base: liveOverride ? liveOverride.replace( /\/+$/, '' ) : siteUrl( target, repo ),
		target,
	};
}

// The whole command: the run, its run.json completed however it ends.
export const main = ( argv ) => recordedRun( ( openRecord ) => siteRun( argv, openRecord ) );

async function siteRun( argv, openRecord ) {
	const client = argv[ 0 ];
	const flag = ( n, d = null ) => ( argv.includes( n ) ? argv[ argv.indexOf( n ) + 1 ] : d );
	const site = flag( '--site' );
	if ( ! client || ! site ) {
		throw new Error( 'usage: site-run.mjs <client> --site <target> [--only a,b] [--stages inventory,propose,fill,build,toast,solve,apply,walk,site-check[,verify]] [--jobs N] [--widths 1440,768,375] [--live-base <url>] [--with-content] [--fresh-draft] [--rerun-reads] [--no-copies] [--strict] [--allow-old-code] [--allow-missing-paint sgs/a,sgs/b]' );
	}
	const stages = ( flag( '--stages' ) || ALL_STAGES.join( ',' ) ).split( ',' );
	if ( unknownStages( stages ).length ) {
		throw new Error( `--stages names ${ unknownStages( stages ).join( ', ' ) }, which ${ 1 === unknownStages( stages ).length ? 'is' : 'are' } not a stage (${ ALL_STAGES.join( ', ' ) })` );
	}
	if ( solveStagesProblem( stages ) ) {
		throw new Error( solveStagesProblem( stages ) );
	}
	const only = flag( '--only' ) ? flag( '--only' ).split( ',' ) : null;
	const asked = jobsFlag( flag( '--jobs' ) );
	const ceiling = siteCeiling( site );
	// What run.json records: the workers asked for, or the range the machine chooses from.
	const jobs = asked ?? `${ MIN_WORKERS } to ${ ceiling }`;
	// A block look missing from the prebuilt set is built inside a surface's own stage, beside the other surfaces: few workers each.
	const looksAtOnce = lookJobs();
	process.env.SGS_LOOK_JOBS ||= String( MIN_WORKERS );
	const widths = flag( '--widths', '1440,768,375' );
	const liveOverride = flag( '--live-base' );
	const withContent = argv.includes( '--with-content' );
	// --fresh-draft: the walk reads the draft afresh instead of reusing the draft side an earlier run kept (lib/site-run-walk.mjs).
	const freshDraft = argv.includes( '--fresh-draft' );
	// --rerun-reads: each Fill reads the draft in the browser again instead of taking its saved reads (lib/fill-read-cache.mjs).
	const rerunReads = argv.includes( '--rerun-reads' );
	const build = path.join( REPO, 'sites', client, 'build' );
	clientLedger( build );
	const { surfaces, base, target } = prepareSite( { site, surfaces: readJson( path.join( build, 'surfaces.json' ) ), targets: readTargets(), repo: REPO, liveOverride, only, client, layout: stages.some( ( st ) => POST_STAGES.includes( st ) ) ? null : false } );
	// Every saved file the chosen stages read is this checkout's and this draft's, or the run stops here, before any write (lib/run-versions.mjs).
	const asKeys = runKeys( surfaces, only, { copies: ! argv.includes( '--no-copies' ) } );
	const saved = readJson( path.join( build, 'intake', 'intake.json' ) ).skeletons;
	// The headers outside the run whose Fill a mega panel of it reads (lib/fill-host-paint.mjs).
	const hosts = fs.existsSync( factsFile( REPO, client ) ) ? [ ...new Set( asKeys.map( ( key ) => hostSurfaceKey( { surfaces, skeletons: saved, facts: readJson( factsFile( REPO, client ) ), key } ) ) ) ].filter( ( h ) => h && ! asKeys.includes( h ) ) : [];
	const versions = await checkRunVersions( { repo: REPO, client, site, target, stages, hosts, keys: asKeys, savedSlugs: draftReadKeys( { surfaces, keys: asKeys, withContent } ).filter( ( k ) => readsSavedInventory( saved?.[ surfaces[ k ].intakeSurface ] ) ).map( ( k ) => surfaces[ k ].intakeSurface ), allowOldCode: argv.includes( '--allow-old-code' ), reread: true } );
	versions.lines.forEach( ( line ) => console.log( line ) );
	if ( versions.problems.length ) {
		throw new Error( refusal( versions.problems, site ) );
	}
	// The address the site gives each page, before any stage writes a link (lib/site-addresses.mjs).
	try {
		recordAddresses( { mapFile: path.join( build, 'page-map.json' ), site, targets: readTargets(), runPhp: wpEvalRunner( target, site, REPO, { readOnly: true } ) } );
	} catch ( e ) {
		console.log( `site-run: page addresses not read, links keep the addresses the page map records: ${ e.message.split( '\n' )[ 0 ] }` );
	}
	// A layout row's id is the post its surface now names on this site, so the row and its surface name one post (the active pointer, the openers).
	const rows = layoutRowsOnSite( readJson( path.join( build, 'page-map.json' ) ), surfaces );
	let intake = readJson( path.join( build, 'intake', 'intake.json' ) );
	const withCopies = ! argv.includes( '--no-copies' );
	const strict = argv.includes( '--strict' );
	// --allow-missing-paint <blocks> (lib/paint-gate.mjs): passed to propose, fill, solve and apply, each of which prints the blocks it used without default paint.
	const allowMissingPaint = allowMissingPaintArg( argv );
	allowMissingPaint.length && console.log( `site-run: --allow-missing-paint ${ allowMissingPaint.join( ',' ) }: a stage whose tree uses one of these without default paint prints it in its log, and Fill's report lists it` );
	const { keys, gone } = keysInMap( runKeys( surfaces, only, { copies: withCopies } ), rows, surfaces );
	// A run that would carry on with worse proposals for want of a gitignored intake file stops here, before any stage.
	const missingInputs = intakeInputsMissing( { client, build, stages, surfaces, keys, intake, withContent } );
	if ( missingInputs.length ) {
		throw new Error( missingInputs.join( '\n' ) );
	}
	const dir = path.join( build, 'qa', 'site-run', stamp() );
	// The parts each proposal could not pair, for the run's summary (lib/skeleton-part-census.mjs).
	const pairing = pairingWatch( client );
	fs.mkdirSync( dir, { recursive: true } );
	openRecord( { dir, client, site, jobs, stages, widths, surfaces: keys.length, commit: commitOf( REPO ), versions: versions.record } );
	const status = {};
	const startedAt = Date.now();
	// The tree each surface's post holds after its build or its Solve this run (gateChainArgs).
	const builtTrees = new Map();
	// The surfaces a failed Solve left with no finished post (solveStage).
	const lostPosts = new Set();
	const marks = stageMarks( build, site );
	const save = () => fs.writeFileSync( path.join( dir, 'status.json' ), `${ JSON.stringify( status, null, 2 ) }\n` );
	// `skipped`: why the stage did not run (it is recorded ok, with the reason, and printed `skip`); `na`: it has nothing to do by design.
	// `timing`: when the stage started, how long it queued and what it counted as left over ({ started, waited, left }); without it the stage ended now and queued for nothing.
	const note = ( key, stage, ok, ms, detail, skipped = null, na = false, failureClass = null, { started = Date.now() - ms, waited = 0, left = null } = {} ) => {
		const record = stageRecord( { ok, ms, detail, skipped, na, failureClass, started, waited, left } );
		( status[ key ] ||= {} )[ stage ] = record;
		// A stage that failed, or was held, stays marked until it ends well (lib/stage-mark.mjs).
		( ! skipped || na ) && marks.end( key, stage, ok, detail );
		save();
		console.log( stageLine( key, stage, record ) );
	};
	// A saved inventory read before the inventory reader last changed is read again for that surface alone (lib/saved-inventory-reread.mjs):
	// one intake run for every stale surface, the fresh ones untouched. The run then continues on the new intake.json; a surface whose
	// re-read failed fails its own inventory stage with the reason (rereadFailed), never the run.
	const rereadFailed = new Map();
	const rereadDone = new Set();
	const staleSaved = stages.includes( 'inventory' ) ? staleSavedInventories( { keys: draftReadKeys( { surfaces, keys, withContent } ), surfaces, build, repo: REPO, reads: ( k ) => readsSavedInventory( intake.skeletons?.[ surfaces[ k ].intakeSurface ] ) } ) : [];
	if ( staleSaved.length ) {
		console.log( `site-run: ${ staleSaved.length } saved inventory(ies) read before the inventory reader last changed (${ staleSaved.map( ( x ) => x.slug ).join( ', ' ) }): reading only ${ 1 === staleSaved.length ? 'it' : 'them' } again with intake.mjs ${ client } --surfaces; the other surfaces keep theirs` );
		const t0 = Date.now();
		const logFile = path.join( dir, 'inventory-reread.log' );
		const done = await rereadStale( { client, repo: REPO, build, stale: staleSaved, log: ( line ) => fs.appendFileSync( logFile, `${ line }\n` ) } );
		done.reread.forEach( ( slug ) => rereadDone.add( slug ) );
		done.failed.forEach( ( f ) => rereadFailed.set( f.slug, f.error ) );
		done.reread.length && ( intake = readJson( path.join( build, 'intake', 'intake.json' ) ) );
		console.log( `site-run: saved inventories read again in ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s: ${ done.reread.length } current now${ done.failed.length ? `, ${ done.failed.length } failed (${ done.failed.map( ( f ) => f.slug ).join( ', ' ) }; each fails its own inventory stage)` : '' }; intake's output: ${ path.relative( REPO, logFile ) }` );
	}
	gone.forEach( ( k ) => note( k, 'run', true, 0, null, 'the page map has no row for it, so no page of the clone holds it: its surfaces.json entry is left from an earlier page map and can be deleted', true ) );
	// A marker the run could not write (lib/site-build-apply.mjs::markPost, ::markTree) is a line in the run's output, never a failed stage.
	const markerNote = ( key ) => ( said ) => console.log( `${ key } note: ${ said }` );
	// One draft server per draft file, serving that file as its index (a page-file draft has one file per page; a hash or
	// state-page draft names one entry file for every surface). Each stage that reads the draft asks for it as it starts
	// (serverFor), and a server whose process has stopped since is replaced, with a line in the output and in draft-servers.log.
	const servers = draftServerPool( {
		start: ( id, entry ) => serveDraftApart( assertDraftPage( path.join( REPO, entry.draftDir ), entry.draftIndex ), { index: entry.draftIndex } ),
		log: ( line ) => {
			console.log( `run note: ${ line }` );
			fs.appendFileSync( path.join( dir, 'draft-servers.log' ), `${ line }\n` );
		},
	} );
	// Proposals run one at a time on a thread of their own: one that builds missing looks waits minutes for the builder, and on this thread
	// it would stop every other surface's browser read until it timed out (lib/propose-apart.mjs).
	const proposer = proposeApart();
	// The looks the run's proposals and Fills read are built first, in one batch beside the inventories, with the proposals queued behind it: a
	// change to the plugin's, the theme's or the builder's code makes every look out of date, and a proposal builds each on its own.
	const looks = async () => {
		const t = Date.now();
		const named = blocksOfRows( Object.fromEntries( Object.entries( intake.skeletons || {} ).filter( ( [ slug ] ) => keys.some( ( k ) => slug === surfaces[ k ]?.intakeSurface ) ) ) );
		const left = await proposer.looks( { blocks: named, client, jobs: looksAtOnce } );
		note( 'run', 'looks', true, Date.now() - t, `${ named.length - left.length } of ${ named.length } default looks ready (${ looksAtOnce } at once)${ left.length ? `; not built: ${ left.join( ', ' ) }, each surface using one says so` : '' }` );
	};
	const serverFor = ( entry ) => servers.live( `${ entry.draftDir }|${ entry.draftIndex }`, entry );
	// A draft address recorded earlier in the run (pass 1's draftUrl, Fill's walkUrl), on the surface's live server as a stage starts.
	const liveDraftUrl = async ( entry, url ) => rebaseDraftUrl( url, new URL( ( await serverFor( entry ) ).url ).origin );
	const certs = process.env.NODE_EXTRA_CA_CERTS || 'C:\\Users\\Bean\\AppData\\Roaming\\Python\\Python313\\site-packages\\certifi\\cacert.pem';

	const stepper = surfaceStepper( { stages, note, start: marks.start } );
	const filledRuns = [];
	// Every page the run went on with after its Fill step, with its newest Fill, filled in this run or not: the completeness check's list.
	const reachedPages = [];
	// The Fill folder of every surface this run may write the site from: its site-wide files are applied after the builds (settingsStage).
	const siteRuns = new Map();
	const execFor = ( key ) => async ( stage, cmd, args, env, onChild ) => {
		const r = await run( cmd, args, { logFile: path.join( dir, `${ key }.${ stage }.log` ), env, onChild } );
		if ( 0 !== r.code ) {
			throw new Error( `exit ${ r.code }: ${ r.tail }` );
		}
		return r.tail.split( ' | ' ).pop();
	};

	// A header's mega panel is Filled after the header: the header's Fill saves what reaches a panel mounted in its menu (lib/fill-host-paint.mjs).
	const factRecord = fs.existsSync( factsFile( REPO, client ) ) ? loadFacts( client, { repo: REPO } ) : null;
	const hostOf = ( key ) => hostSurfaceKey( { surfaces, skeletons: intake.skeletons, facts: factRecord, key } );
	const hostFilled = fillGate( keys );

	// Pass 1: inventory, propose and Fill. Resolves with what the later passes need, or null when the surface stopped.
	async function prepare( key ) {
		const entry = surfaces[ key ];
		// A copy from its pages' shell or the page copy's reads no draft: it is made between the passes.
		if ( [ 'pages', 'page' ].includes( entry.copy?.from ) ) {
			return { key, entry, row: null };
		}
		const skel = intake.skeletons?.[ entry.intakeSurface ];
		const kind = skel?.kind;
		const { row, hash, skip } = surfaceReach( { key, entry, skel, rows, withContent, routing: intake.routing ?? null } );
		if ( skip ) {
			note( key, 'run', true, 0, null, skip, !! entry.noDraft );
			return null;
		}
		// Pass 1's address of the draft; each stage that reads it moves it onto the live server as it starts (liveDraftUrl).
		const draftUrl = `${ ( await serverFor( entry ) ).url }${ hash }`;
		// WooCommerce's own cart and checkout pages keep WooCommerce's content (lib/site-build-plan.mjs::keepsWooContent): they
		// end after their inventory (endWooPage), never proposed, Filled or built over; a template copy read at one of them is.
		// The account page is Filled like any page.
		const wooPage = isUnwalkedWooPage( entry.target, row ) ? wooContentRole( row ) : null;
		// A modal or flow has no page of its own: it is read at a page that opens it (lib/site-run-opener-row.mjs).
		const address = liveAddress( openerRow( entry, rows ) ?? row, rows, shown );
		const liveUrl = `${ base }${ address ?? '/' }`;
		// A stage not run in the status, so --strict and the clone verdict see it (a console line alone would let the run pass).
		openersUnrecorded( entry, rows ) && note( key, 'openers', true, 0, null, 'read at the home page, where it is not placed: the intake page map records no opener on any row (an intake taken before openers were recorded); run intake again' );
		// A checkout walk starts with a product in the basket: WooCommerce sends an empty basket's checkout to the basket.
		const livePrime = livePrimeFor( entry.target?.template ?? row?.template, liveFacts );
		const step = stepper( key, wooPage );
		const exec = execFor( key );
		if ( ! entry.intakeSurface || ! skel ) {
			return note( key, 'inventory', false, 0, 'no intake surface: no handoff record matched' );
		}
		const p = skeletonPaths( { client, surface: key } );
		// The run ledger file (lib/run-ledger.mjs): one per surface and Fill stamp, the Fill folder this run writes or, with fill
		// left out of --stages, the newest Fill the later stages read. Each stage appends what it did with each draft look.
		const fillRoot = path.join( build, 'qa', 'fill', key );
		const out = fillOutDir( { fillRoot, fills: stages.includes( 'fill' ), fresh: stamp() } ) ?? path.join( fillRoot, stamp() );
		const ledger = openRunLedger( runLedgerFileOfFill( out ) );
		const saved = path.join( build, 'intake', 'inventories', `${ entry.intakeSurface }.json` );
		// A state-driven surface and a form (read on its page, with no root selector of its own) take the inventory intake saved.
		const stateOnly = !! skel.root?.viaState;
		const fromSaved = readsSavedInventory( skel );
		const root = fromSaved ? null : ( inventoryRootFor( { repo: REPO, client, entry, skel } ) ?? skel.root?.tag );
		if ( ! root && ! ( fromSaved && fs.existsSync( saved ) ) && ! fs.existsSync( p.inventory ) ) {
			return note( key, 'inventory', false, 0, fromSaved ? `no saved intake inventory for the ${ stateOnly ? 'state-driven ' : '' }${ kind } surface (${ path.relative( REPO, saved ) })` : `the intake record names no root element for a ${ kind } surface` );
		}
		if ( ! await step( 'inventory', async () => {
			if ( fromSaved ) {
				// A saved inventory the re-read above could not bring up to date is never cloned from.
				const stale = rereadFailed.get( entry.intakeSurface ) ?? staleSavedReason( { build, slug: entry.intakeSurface, repo: REPO } );
				if ( stale ) {
					throw new Error( stale );
				}
				const entryDraft = ( intake.inventory?.animations?.drafts || [] ).find( ( d ) => d.file === path.basename( entry.draftIndex ) ) || intake.inventory?.animations?.drafts?.[ 0 ];
				const inv = stateOnly ? servedInventoryOf( readJson( saved ), entryDraft?.dc ?? null ) : savedInventoryOf( { repo: REPO, client, surface: key, surfaces, intake } );
				fs.mkdirSync( path.dirname( p.inventory ), { recursive: true } );
				fs.writeFileSync( p.inventory, `${ JSON.stringify( inv, null, 2 ) }
` );
				return `${ inv.elements.length } elements (intake's inventory${ stateOnly ? ' with the state open' : '' }, in the served key space${ rereadDone.has( entry.intakeSurface ) ? '; stale, read again by intake for this run' : '' })`;
			}
			// A page's closed states (an accordion's answer, a form's later step) are read too (lib/skeleton-reveal.mjs).
			// The product page's texts are read at every catalogue product (lib/skeleton-product-texts.mjs), and the ones no catalogue field prints go into catalogue.json.
			const productTexts = 'product' === row?.postType ? productTextsOption( { repo: REPO, client } ) : null;
			const inv = { ...inventorySources( REPO, client ), ...await readInventory( { url: await liveDraftUrl( entry, draftUrl ), root, shotsDir: p.shots, strips: inventoryStrips( { client, surface: key } ), reveal: 'page' === kind ? pageReveal( { repo: REPO, client, draftIndex: entry.draftIndex } ) : null, branches: inventoryBranches( { repo: REPO, client, surface: key } ), productTexts } ) };
			productTexts && inv.productTexts && recordProductTexts( { repo: REPO, client, rows: inv.productTexts.rows } );
			fs.mkdirSync( path.dirname( p.inventory ), { recursive: true } );
			fs.writeFileSync( p.inventory, `${ JSON.stringify( inv, null, 2 ) }
` );
			return [ `${ inv.elements.length } elements`, ...( inv.checks.unreadStates ?? [] ) ].join( '; ' );
		} ) ) {
			return;
		}
		if ( wooPage ) {
			return void await endWooPage( step );
		}
		if ( ! await step( 'propose', async ( waits ) => {
			const r = await pairing.propose( key, p.proposal, () => proposer.propose( { client, surface: key, allowMissingPaint, site, runLedger: ledger.file }, waits ) );
			const detail = proposeDetail( r, { strict } );
			// A choice flow's option pictures drawn in code, and the glyph each card of a picture-tile grid draws as an inline svg, are
			// uploaded and named in the skeleton before Fill (lib/choice-flow-pictures.mjs, lib/tile-glyphs.mjs).
			const proposed = fs.existsSync( p.proposal ) ? readJson( p.proposal ) : {};
			const flowPictures = proposed.choiceFlow?.pictures?.length ?? 0;
			const tileGlyphs = Object.keys( proposed.pictureTileGrids?.glyphs || {} ).length;
			if ( ! flowPictures && ! tileGlyphs ) {
				return detail;
			}
			const mapFile = path.join( build, 'media-map.json' );
			const upload = async () => {
				const done = await uploadMedia( { repo: REPO, client, site, map: readMap( mapFile ), creds: siteCredentials( REPO, site ), apply: true } );
				fs.writeFileSync( mapFile, `${ JSON.stringify( done.map, null, '\t' ) }\n` );
				return done.map;
			};
			const said = [];
			if ( flowPictures ) {
				const placed = await placePictures( { repo: REPO, client, site, proposalFile: p.proposal, skeletonFile: p.skeleton, mapEntries, itemSource, upload } );
				if ( placed.missing.length ) {
					throw new Error( `option pictures not in the media map after the upload: ${ placed.missing.join( ', ' ) }` );
				}
				said.push( `${ placed.placed } option picture(s) placed` );
			}
			if ( tileGlyphs ) {
				const glyphs = await placeTileGlyphs( { repo: REPO, client, site, proposalFile: p.proposal, skeletonFile: p.skeleton, mapEntries, upload } );
				if ( glyphs.missing.length ) {
					throw new Error( `tile glyphs not in the media map after the upload: ${ glyphs.missing.join( ', ' ) }` );
				}
				said.push( `${ glyphs.placed } tile glyph(s) placed` );
			}
			return `${ detail }; ${ said.join( '; ' ) }`;
		} ) ) {
			return;
		}
		let walkUrl = draftUrl;
		await ( stages.includes( 'fill' ) ? hostFilled.wait( hostOf( key ) ) : null );
		if ( ! await step( 'fill', async () => {
			const fillUrl = await liveDraftUrl( entry, draftUrl );
			const tail = await exec( 'fill', 'node', [ 'scripts/computed-route/fill.mjs', '--client', client, '--surface', key,
				'--skeleton', path.relative( REPO, p.skeleton ), '--draft-url', fillUrl, '--live-url', liveUrl, ...( livePrime ? [ '--live-prime', JSON.stringify( livePrime ) ] : [] ), '--site', site, '--allow-external', ...( rerunReads ? [ '--rerun-reads' ] : [] ), '--out', path.relative( REPO, out ), '--run-ledger', ledger.file, ...allowMissingPaintArgs( allowMissingPaint ) ] );
			// A state that never rendered is an opener failure, not a Fill that happened to run.
			const opened = path.join( out, 'opener.json' );
			const o = fs.existsSync( opened ) ? readJson( opened ) : null;
			if ( o && ! o.widthsOpen.length ) {
				throw new Error( `opener failure: ${ o.refused.map( ( r ) => r.reason ).join( '; ' ).slice( 0, 400 ) }` );
			}
			walkUrl = o?.route ? withRoute( fillUrl, o.route, intake.routing ?? null ) : fillUrl;
			return o ? `${ tail } (state "${ o.state }" open at ${ o.widthsOpen.join( ', ' ) }px)` : tail;
		} ) ) {
			// The Fill folder is marked too: Fill itself can end well on a surface whose state never rendered.
			fs.existsSync( out ) && markFill( out, status[ key ].fill.detail );
			return;
		}
		// A surface read at only some of the widths the draft puts it at is held: nothing is built or applied from it (lib/fill-partial-read.mjs).
		const partial = writesSite( stages ) ? partialReadOf( out ) : null;
		if ( partial ) {
			return void note( key, 'build', false, 0, `held, so nothing was built or applied: ${ partial }` );
		}
		siteRuns.set( key, out );
		// FR-48-122: what the page's newest Fill left over is counted beside the run's result.
		reachedPages.push( { key, out, states: entry.states, url: liveUrl } );
		if ( stages.includes( 'fill' ) ) {
			filledRuns.push( { key, out, states: entry.states, url: liveUrl } );
		}
		// A mega panel's drawer copy (surfaces.json `versionOf`) is built, solved, applied and walked inside the panel it versions (the
		// build merges its Filled tree into that panel's tree, lib/mega-drawer-version.mjs): its run ends with Fill.
		if ( entry.versionOf ) {
			for ( const stage of [ 'build', 'solve', 'apply', 'walk' ] ) {
				note( key, stage, true, 0, null, `its blocks are built inside ${ entry.versionOf }'s panel, as that panel's drawer version`, true );
			}
			return;
		}
		const parity = path.join( build, 'qa', 'parity' );
		fs.mkdirSync( parity, { recursive: true } );
		// A WooCommerce page surface (basket, checkout) is walked through its template copy and names no walker file.
		for ( const f of [ entry.walker, entry.walkerFull ].filter( Boolean ) ) {
			const src = path.join( out, path.basename( f ) );
			if ( fs.existsSync( src ) ) {
				fs.writeFileSync( path.join( parity, path.basename( f ) ), fs.readFileSync( src, 'utf8' ).replace( '"../../../divergences.json"', '"../divergences.json"' ) );
			}
		}
		const filledFile = path.join( out, 'filled.tree.json' );
		return { key, entry, row, wooPage, step, exec, out, walkUrl, address, ledger, skeletonFile: p.skeleton, filled: fs.existsSync( filledFile ) ? readJson( filledFile ) : null };
	}

	// The shell a page's post sits under: its template copy's, from this run or as last recorded (null when none is).
	const shellChain = ( entry ) => ( entry.shell ? copies[ entry.shell ]?.shell?.chain ?? readShell( build, entry.shell )?.chain ?? null : null );
	// The wp-build-page.js command line that builds `tree` (a repo-relative file) into the surface's post or template.
	const builderArgs = ( entry, tree ) => [ 'scripts/wp-build-page.js', '--env-file', secretsPath( entry.envFile, REPO ), '--env-key', entry.envKey, '--tree', tree, ...( entry.target.template ? [ '--template', entry.target.template ] : [ '--post-id', String( entry.target.postId ) ] ) ];

	// Pass 2: the build (one at a time: builds write the site's database). A template copy builds the tree made
	// between the passes and is recorded as the site build's own; a page under a template with a shell builds what sits
	// below that shell; every other surface builds its Filled tree.
	async function buildStage( ctx ) {
		const { key, entry } = ctx;
		const step = ctx.step || stepper( key, null );
		const exec = ctx.exec || execFor( key );
		const slug = entry.target?.template;
		let tree;
		// The build's tree is made only when the run builds: a run without build (an inventory, propose or Fill run) never fails
		// on the tree it would have built, now that a run without fill reads the surface's newest Fill (fillOutDir).
		if ( ! stages.includes( 'build' ) ) {
			tree = null;
		} else if ( slug ) {
			if ( ! copies[ slug ] ) {
				return note( key, 'build', false, 0, `no ${ slug } copy was made: ${ { pages: 'none of its pages has a Filled tree', page: 'the page copy has no recorded shell', fill: 'its Fill wrote no tree', whole: 'its Fill wrote no tree' }[ entry.copy?.from ] || 'it names no copy source' }` );
			}
			tree = path.relative( REPO, copyFile( build, slug ) );
		} else if ( ! ctx.filled ) {
			tree = path.relative( REPO, path.join( ctx.out, 'filled.tree.json' ) );
		} else if ( entry.shell ) {
			const recorded = shellChain( entry );
			if ( ! recorded && ! withCopies ) {
				return note( key, 'build', false, 0, `--no-copies: no ${ entry.shell } shell is recorded for this page to build under (sites/${ client }/build/trees/template): run the template-${ entry.shell } surface with it, or drop --no-copies` );
			}
			const chain = recorded ?? [];
			try {
				const file = path.join( ctx.out, 'content.tree.json' );
				fs.writeFileSync( file, `${ JSON.stringify( contentUnder( ctx.filled, chain ), null, 2 ) }\n` );
				tree = path.relative( REPO, file );
			} catch ( e ) {
				return note( key, 'build', false, 0, `${ e.message }: its post would repeat the ${ entry.shell } copy's shell; run the copy's surface (template-${ entry.shell }) with this page` );
			}
		} else {
			tree = path.relative( REPO, path.join( ctx.out, 'filled.tree.json' ) );
		}
		// A mega panel whose drawer copy the draft draws as code of its own (surfaces.json `drawerTwin`, the surface that carries that
		// copy) builds both versions in its one post: the bar's blocks marked bar, the copy's blocks marked drawer
		// (lib/mega-drawer-version.mjs::mergeDrawerTwin). A twin with no Fill stops the build, so no panel is built with half its versions.
		if ( tree && ! slug && entry.drawerTwin ) {
			const twinFill = fillOutDir( { fillRoot: path.join( build, 'qa', 'fill', entry.drawerTwin ), fills: false, fresh: null } );
			const held = twinFill && partialReadOf( twinFill );
			if ( held ) {
				return note( key, 'build', false, 0, `held: its drawer copy ${ entry.drawerTwin } was not read at every width: ${ held }` );
			}
			const versioned = drawerVersionTree( { entry, bar: readJson( path.join( REPO, tree ) ), twinDir: twinFill, readTwin: ( dir ) => readJson( path.join( dir, 'filled.tree.json' ) ) } );
			if ( versioned.stop ) {
				return note( key, 'build', false, 0, versioned.stop );
			}
			const file = path.join( ctx.out, 'versioned.tree.json' );
			fs.writeFileSync( file, `${ JSON.stringify( versioned.tree, null, 2 ) }\n` );
			tree = path.relative( REPO, file );
		}
		// A split menu's half that names no item the split falls after would draw its whole menu: the build stops instead
		// (a propose or Fill run that read no menu record for the site leaves it so).
		const unplaced = tree ? splitHalvesUnplaced( readJson( path.join( REPO, tree ) ) ) : [];
		if ( unplaced.length ) {
			return note( key, 'build', false, 0, `${ unplaced.join( '; ' ) }: rerun propose and fill after the site's menus are made (site-build.mjs --menus), so menu-map.json records the item` );
		}
		// The site's trail is in the Filled tree for the route's own readers and in no page: the plugin draws it (lib/site-trail.mjs).
		if ( tree ) {
			const read = readJson( path.join( REPO, tree ) );
			const bare = withoutSiteTrail( read );
			// A page's own filtered list says its draft's words for the chosen term and the number of results, as the site build places them on
			// the same page (lib/site-build-plan.mjs): the Filled tree holds the words of one choice only.
			const listed = slug || ! ctx.row ? { tree: bare, notes: [] } : withListWords( bare, ctx.row, { repo: REPO, client } );
			listed.notes.forEach( ( n ) => console.log( `${ key } note: ${ n }` ) );
			if ( listed.tree !== read ) {
				const file = slug ? path.join( dir, `${ key }.page.tree.json` ) : path.join( ctx.out, 'page.tree.json' );
				fs.writeFileSync( file, `${ JSON.stringify( listed.tree, null, 2 ) }\n` );
				tree = path.relative( REPO, file );
			}
		}
		const builder = builderArgs( entry, tree );
		if ( ! await step( 'build', ( waits ) => exclusive( () => withBuildTurn( { site, label: `site-run-${ key }`, waits }, async () => {
			// A template's own parts (lib/template-frame.mjs::partsOf: the page's own top bar) are built first, as wp_template_part.
			const parts = slug ? partsOf( ctx.filled ) : [];
			await checkBeforeParts( { parts, builder, exec } );
			for ( const part of parts ) {
				await exec( 'build', 'node', [ ...builder.slice( 0, 5 ), '--tree', path.relative( REPO, writePart( build, part ) ), '--template-part', part.slug ] );
			}
			// A surface's own tree saves what it built for the run ledger's build rows (a template copy's tree is no surface's).
			const builtFile = ! slug && ctx.ledger ? path.join( path.dirname( ctx.ledger.file ), 'built.json' ) : null;
			builtFile && fs.mkdirSync( path.dirname( builtFile ), { recursive: true } );
			builtFile && builder.push( '--save-built', builtFile );
			// The post gets the site build's content marker (lib/site-build-apply.mjs), so a rebuild stops only for a person's edit.
			const said = await buildThenMarkPost( { build: () => exec( 'build', 'node', builder ), postId: slug ? null : entry.target.postId, runPhp, note: markerNote( key ) } );
			builtFile && fs.existsSync( builtFile ) && ctx.ledger.append( buildLedgerRows( { key, ctx, tree: readJson( path.join( REPO, tree ) ), builtFile } ) );
			// Recorded as the site build records its own copies, so a later site build sees it as built from this tree.
			slug && recordTemplate( slug, treeHash( readJson( path.join( REPO, tree ) ) ) );
			// A choice flow's built tree is kept for the site build (lib/site-run-flow-tree.mjs::writeFlowTree).
			const flowTree = writeFlowTree( { buildDir: build, entry, tree: readJson( path.join( REPO, tree ) ) } );
			flowTree && console.log( `${ key } flow tree: ${ path.relative( REPO, flowTree ) }` );
			// Its questions name groups of the site's add-on price list, which go in with it (lib/site-build-addon-prices.mjs).
			if ( flowTree && 0 !== runAddonPrices( { repo: REPO, client, rows: rows.filter( ( r ) => 'sgs_choice_flow' === r.postType && surfaceKey( r ) === key ), runPhp, apply: true, log: ( l ) => console.log( `${ key } ${ l }` ) } ) ) {
				throw new Error( 'the add-on prices of the flow were not written' );
			}
			// The buy boxes that open it show its opener words and note, written after its build rewrote the post (and again after
			// Solve rebuilds it, recordSolved).
			if ( flowTree && 0 !== writeOpenerWords( key ) ) {
				throw new Error( 'the opener words of the flow were not written' );
			}
			// A built header, footer or drawer becomes the site's active one (lib/site-run-layout.mjs).
			const pointed = slug ? null : pointAfterBuild( { entry, rows, wp } );
			pointed && console.log( `${ key } ${ pointed }` );
			return pointed ? `${ said }; ${ pointed }` : said;
		} ), waits ) ) ) {
			return;
		}
		// The post holds this build's tree, so writes an earlier Solve left unjudged are gone with the post they were on.
		tree && clearJournal( journalFile( build, key ) );
		// The tree the gate chain reads for this surface: the copy a template built, else the Fill this build took (the whole Filled tree,
		// its shell's nodes included).
		builtTrees.set( key, slug ? tree : path.relative( REPO, path.join( ctx.out, 'filled.tree.json' ) ) );
		// The tree this build used, kept where surfaces.json names the surface's tree, so Solve repairs what was built. A run
		// without the build stage (inventory and propose, as the foundation's paint step runs) built nothing and keeps nothing.
		const solved = tree ? writeSolveTree( { buildDir: build, entry, builtFile: path.join( REPO, tree ) } ) : null;
		solved && console.log( `${ key } solve tree: ${ path.relative( REPO, solved ) }` );
		// The tree the site build plans this post from is that file (a flow's, the one writeFlowTree kept), so its hash, as the site build
		// computes it, is recorded as the post's built tree: a later site build finds nothing to rebuild and keeps the Filled build and
		// the applier's patches (lib/site-run-tree-mark.mjs::builtTreeHash, lib/site-build-apply.mjs::markTree).
		const builtHash = tree && ! slug ? builtTreeHash( { buildDir: build, entry, builtFile: path.join( REPO, tree ), rows, flowIds: () => flowProductIdsFor( { repo: REPO, client, site, rows } ).ids } ) : null;
		builtHash && markTree( { postId: entry.target.postId, hash: builtHash, runPhp, note: markerNote( key ) } );
		return ctx;
	}

	// Pass 3: Solve on one built surface (lib/site-run-solve.mjs::solveSurface). Resolves the surface for its apply, or null when a failed Solve
	// left it no finished post.
	async function solveStage( ctx ) {
		const { key, entry } = ctx;
		const step = ctx.step || stepper( key, null );
		const exec = ctx.exec || execFor( key );
		const none = stages.includes( SOLVE ) ? solveNone( { entry, address: ctx.address } ) : null;
		if ( none ) {
			note( key, SOLVE, true, 0, null, none, true );
			return ctx;
		}
		await step( SOLVE, async ( waits ) => {
			const turn = ( task ) => withBuildTurn( { site, label: `site-run-${ key }`, waits }, task );
			try {
				return await solveSurface( {
					buildDir: build, key, entry, waits, fresh: stages.includes( 'build' ),
					// The run's own draft server, at the address the surface's walker config records.
					launch: () => launchSolve( { repo: REPO, client, site, key, allowMissingPaint, logFile: path.join( dir, `${ key }.${ SOLVE }.log` ), serve: ( o ) => serveSurfaceDraft( { ...o, serve: async () => ( { url: ( await serverFor( entry ) ).url, close: async () => {} } ) } ) } ),
					rebuild: ( file ) => turn( () => exec( 'solve-restore', 'node', builderArgs( entry, path.relative( REPO, file ) ) ) ),
					// In the site's turn: writing a marker holds this process, which owns the browser the other Solves build through.
					record: ( file ) => turn( async () => recordSolved( { ctx, file } ) ),
				} );
			} catch ( e ) {
				e.postLost && lostPosts.add( key );
				throw e;
			}
		} );
		// A Solve that failed and built the post again left it as its build did: nothing is unfinished.
		lostPosts.has( key ) || marks.end( key, SOLVE, true );
		return lostPosts.has( key ) ? null : ctx;
	}

	// What the build recorded, made true of the tree file Solve left (`file`, the one surfaces.json names; a choice flow's kept tree is that file): a
	// template's copy and its record, else the post's content marker and built-tree hash; then the gate chain's tree. The active layout
	// pointer names the post, which Solve keeps.
	// A flow's opener words and note on its saved post (lib/site-build-flow-opener-label.mjs::flowSurfaceRows names the page map rows they
	// come from). Returns the exit code: 0 written or nothing to write.
	function writeOpenerWords( key ) {
		return runOpenerLabels( { rows: flowSurfaceRows( rows, key ), controlsOf: openerControlsOf( { repo: REPO, client } ), runPhp, apply: true, log: ( l ) => console.log( `${ key } ${ l }` ), error: ( l ) => console.error( `${ key } ${ l }` ) } );
	}

	function recordSolved( { ctx, file } ) {
		const { key, entry } = ctx;
		const slug = entry.target?.template;
		const tree = readJson( file );
		if ( slug ) {
			writeCopy( build, slug, tree, null );
			recordTemplate( slug, treeHash( tree ) );
			builtTrees.set( key, path.relative( REPO, copyFile( build, slug ) ) );
			return;
		}
		markPost( { postId: entry.target.postId, runPhp, note: markerNote( key ) } );
		const hash = builtTreeHash( { buildDir: build, entry, builtFile: file, rows, flowIds: () => flowProductIdsFor( { repo: REPO, client, site, rows } ).ids } );
		hash && markTree( { postId: entry.target.postId, hash, runPhp, note: markerNote( key ) } );
		// Solve rebuilt a choice flow's post from its tree, which holds no opener words: they go back on it.
		if ( flowTreeFile( build, entry ) && 0 !== writeOpenerWords( key ) ) {
			throw new Error( 'the opener words of the flow were not written after Solve' );
		}
		const whole = path.join( ctx.out, 'solved.tree.json' );
		fs.writeFileSync( whole, `${ JSON.stringify( wholeTree( shellChain( entry ) ?? [], tree ), null, 2 ) }\n` );
		builtTrees.set( key, path.relative( REPO, whole ) );
	}

	// Pass 4: the applier (lib/apply-lanes.mjs::applyWave gives `readsDone`). Resolves the surface, or nothing when its apply failed: the applier
	// sets what Fill and the build cannot, from the draft's runtime, and stops the surface like a failed build.
	async function applyPass( ctx, readsDone ) {
		const { key, entry } = ctx;
		const step = ctx.step || stepper( key, null );
		const exec = ctx.exec || execFor( key );
		if ( ! await applyStage( { ctx, entry, key, step, exec, readsDone } ) ) {
			return;
		}
		return ctx;
	}

	// Pass 5: the verify stage when it is asked for (--stages ...,verify): the live page against the draft, joined to the run ledger file. The
	// surface's walk runs after the shop look (walkStage).
	async function verifyPass( ctx ) {
		const step = ctx.step || stepper( ctx.key, null );
		return stages.includes( 'verify' ) && ! await verifyStage( { ctx, key: ctx.key, slug: ctx.entry.target?.template, step } ) ? null : ctx;
	}

	// The last pass: the walk of one surface that passed its build and apply, after the shop look has written its parts.
	async function walkStage( ctx ) {
		const { key, entry } = ctx;
		const step = ctx.step || stepper( key, null );
		const exec = ctx.exec || execFor( key );
		const none = walkNone( { entry, address: ctx.address } );
		if ( none ) {
			return note( key, 'walk', true, 0, null, none, true );
		}
		const parity = path.join( build, 'qa', 'parity' );
		// The page's earlier report goes before the walk starts, so only this walk's own report is read; a walk whose live element is absent fails
		// (lib/run-result.mjs::freshWalk, lib/site-check-openers.mjs::walkAbsent).
		// The values Fill, Solve and Apply saved are read by this walk and compared (lib/saved-shown.mjs).
		await step( 'walk', async () => {
			const saved = savedShown( { build, key, site } );
			const said = await freshWalk( {
				reportFile: path.join( parity, 'out', key, 'report.json' ),
				walk: async () => exec( 'walk', 'node', [ ...walkArgs( { build, key, parity, walkerFull: entry.walkerFull, draftDir: path.join( REPO, entry.draftDir ), widths, headless: headlessFlag(), fresh: freshDraft } ), ...saved.args ], { SGS_DRAFT_URL: await liveDraftUrl( entry, ctx.walkUrl ), SGS_LIVE_ORIGIN: new URL( base ).origin, NODE_EXTRA_CA_CERTS: certs } ),
			} );
			return `${ said }; ${ saved.report() }`;
		} );
	}

	// The apply stage of one surface: apply.mjs --surfaces <key> --write, on the surface's post or, for a template copy that builds its own
	// tree, on the saved template (lib/apply-template-surface.mjs). A shell copy, a surface with no post and a non-local target are skipped
	// with a note (lib/site-run-apply-skip.mjs). The applier reads beside the others and writes when `readsDone` resolves, and so does
	// this stage. Returns false when the stage failed.
	async function applyStage( { ctx, entry, key, step, exec, readsDone } ) {
		if ( ! stages.includes( 'apply' ) ) {
			note( key, 'apply', true, 0, null, 'not in --stages' );
			return true;
		}
		const skip = applySkip( { entry, site, address: ctx.address } );
		if ( skip ) {
			note( key, 'apply', true, 0, null, skip.why, skip.na );
			return true;
		}
		return step( 'apply', async ( waits ) => {
			const origin = new URL( ( await serverFor( entry ) ).url ).origin;
			// The saved template copy the applier patches: its content marker is renewed when it still held what the site build saved.
			const slug = ownTemplateOf( entry ) || ( 'home' === entry.shell ? 'home' : null );
			const unchanged = slug && '1' === String( runPhp( templateUnchangedPhp( slug ) ) ).trim();
			const said = await exec( 'apply', 'node', [ 'scripts/computed-route/apply.mjs', client, '--surfaces', key, '--draft', origin, '--site', site, '--write', ...allowMissingPaintArgs( allowMissingPaint ) ], undefined, ( child ) => writeInPlace( child, () => readsDone( waits ) ) );
			const logFile = path.join( dir, `${ key }.apply.log` );
			waits.ms += turnWaitIn( fs.readFileSync( logFile, 'utf8' ) );
			// The applier patches the post's content after the build, so the marker is stored again over the content the run leaves.
			await readsDone( waits );
			// A template copy has no post to mark: the marker is a page's, kept over the content the applier leaves.
			entry.target.postId && await withBuildTurn( { site, label: `site-run-${ key }`, waits }, async () => markPost( { postId: entry.target.postId, runPhp, note: markerNote( key ) } ) );
			unchanged && runPhp( templateRecordPhp( slug ) );
			// The applier's plan, as the run ledger's apply rows.
			const planFile = path.join( build, 'qa', 'apply', `${ key }.plan.json` );
			ctx.ledger && fs.existsSync( planFile ) && ctx.ledger.append( applyRunRows( { plan: readJson( planFile ), planFile: path.relative( build, planFile ).split( path.sep ).join( '/' ) } ) );
			return applyDetail( logFile, said );
		} );
	}

	// The draft pages an add button is pressed on (lib/draft-add-press.mjs): every surface's, not only the run's, product page first.
	async function addPages() {
		const pages = pressPages( { surfaces, skeletons: intake.skeletons } );
		return Promise.all( pages.map( async ( p ) => ( { key: p.key, kind: p.kind, url: pageAddress( ( await serverFor( p.entry ) ).url, p.route, intake.routing?.adapter ) } ) ) );
	}

	// The toast stage (lib/site-run-toast.mjs): the draft's add-to-bag message into the run's `toast` folder; recorded once under `run`.
	async function toastStage() {
		const plan = toastPlan( { asked: stages.includes( TOAST ), rows, surfaces, keys } );
		if ( plan.none ) {
			return note( 'run', TOAST, true, 0, null, plan.none.reason, plan.none.na );
		}
		const t = Date.now();
		const pages = await addPages();
		const snapFile = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
		const out = path.join( dir, TOAST );
		const r = await runToastStage( { pages, readToast, out, snapshot: fs.existsSync( snapFile ) ? loadSnapshot( snapFile ) : null, widths: widths.split( ',' ).map( Number ) } );
		if ( ! r.found ) {
			return note( 'run', TOAST, true, Date.now() - t, null, r.notes[ 0 ], true );
		}
		note( 'run', TOAST, true, Date.now() - t, `read from ${ r.key }: ${ Object.keys( r.result.tokens ).length } tokens${ r.result.words ? `, words "${ r.result.words }"` : '' }, ${ r.files.join( ', ' ) } in ${ path.relative( REPO, out ) }${ r.result.unmapped.length ? `; ${ r.result.unmapped.length } unmapped` : '' }` );
	}

	// Every site-wide file the run's Fills and toast read wrote, put into effect on the site (lib/site-run-settings.mjs); a surface outside the
	// run settles, through its newest Fill, only the values this run read too.
	function settingsStage() {
		if ( ! writesSite( stages ) ) {
			return;
		}
		const t = Date.now();
		const fills = settlingFolders( {
			keys: Object.keys( surfaces ), running: siteRuns, sameDraft: ( key ) => filledFromDraft( { repo: REPO, client, key } ),
			fillDirOf: ( key ) => fillOutDir( { fillRoot: path.join( build, 'qa', 'fill', key ), fills: false, fresh: null } ),
		} );
		const folders = [ ...fills, { dir: path.join( dir, TOAST ), from: TOAST } ];
		const r = applyRunSettings( { repo: REPO, client, site, targets: readTargets(), folders, runPhp, wp } );
		r.none || note( 'run', SETTINGS, true, Date.now() - t, settingsDetail( r ).slice( 0, 600 ) );
		// The shop and checkout options the drafts call for (lib/site-run-shop-settings.mjs).
		const shop = Date.now();
		applyShopSettings( { repo: REPO, client, keys, runPhp } ).forEach( ( x ) => note( 'run', x.stage, x.ok, Date.now() - shop, x.detail.slice( 0, 600 ) ) );
	}

	// The site's own details as the drafts give them now (lib/site-run-site-info.mjs).
	async function siteInfoStage() {
		if ( ! writesSite( stages ) ) {
			return;
		}
		const t = Date.now();
		const r = await refreshSiteInfo( { repo: REPO, client, site, run, logFile: path.join( dir, 'site-info.log' ) } );
		r && note( 'run', 'site-info', r.ok, Date.now() - t, r.detail.slice( 0, 600 ) );
	}

	// A reclone's refresh of the values the pipeline wrote on a site already set up (lib/site-run-refresh.mjs): the steps due at `when`.
	async function refreshStage( when ) {
		for ( const { key, args } of refreshSteps( { when, script: path.join( REPO, 'scripts', 'computed-route', 'site-build.mjs' ), client, site, repo: REPO, stages } ) ) {
			const t = Date.now();
			const logFile = path.join( dir, `${ key }.log` );
			const r = await run( process.execPath, args, { logFile } );
			note( 'run', key, 0 === r.code, Date.now() - t, refreshDetail( fs.readFileSync( logFile, 'utf8' ) ) );
		}
	}

	// The site's trail (lib/site-trail-site.mjs): recorded once from the Filled trees, under `run`.
	function siteTrailRecord( trees ) {
		const t = Date.now();
		const snapFile = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
		try {
			const plan = recordSiteTrail( { buildDir: build, surfaces, trees, rows, snapshot: fs.existsSync( snapFile ) ? loadSnapshot( snapFile ) : null } );
			if ( plan ) {
				const [ first, ...rest ] = planLines( plan );
				note( 'run', 'site-trail', true, Date.now() - t, `${ first }; ${ path.relative( REPO, path.join( build, SITE_TRAIL ) ) }` );
				rest.forEach( ( l ) => console.log( `site trail: ${ l }` ) );
			}
		} catch ( e ) {
			note( 'run', 'site-trail', false, Date.now() - t, String( e.message || e ).slice( 0, 400 ) );
		}
	}

	// The site's trail on the site: the breadcrumbs part, the option and each page's meta, written once the pages are built and
	// before any is measured, and again when the Solves changed the look.
	async function siteTrailStage( why = '' ) {
		const plan = writesSite( stages ) ? planOf( readRecord( build ) ) : null;
		const env = keys.map( ( k ) => surfaces[ k ] ).find( ( e ) => e?.envFile && e?.envKey );
		if ( ! plan || ! env ) {
			return;
		}
		const t = Date.now();
		const buildPart = ( slug, file ) => exclusive( () => withBuildTurn( { site, label: 'site-run-site-trail', waits: { ms: 0 } }, async () => execFor( 'run' )( 'site-trail', 'node', [ ...builderArgs( { ...env, target: { postId: 0 } }, '' ).slice( 0, 5 ), '--tree', path.relative( REPO, file ), '--template-part', slug ] ) ) );
		const r = await writeSiteTrail( { buildDir: build, plan, rows, buildPart, runPhp } ).catch( ( e ) => ( { ok: false, detail: String( e.message || e ).slice( 0, 400 ) } ) );
		note( 'run', why ? `site-trail-${ why }` : 'site-trail-write', r.ok, Date.now() - t, r.detail );
	}

	// What every compared page's Solve asked of the trail's look goes into the part; what only some asked is reported.
	async function siteTrailAsks( since ) {
		const trailed = keys.filter( ( k ) => planOf( readRecord( build ) )?.surfaces?.[ k ] );
		if ( ! stages.includes( SOLVE ) || ! trailed.length ) {
			return;
		}
		const asks = takeAsks( { buildDir: build, keys: trailed, since } );
		asks.report.forEach( ( a ) => console.log( `site trail: ${ a.attr } = ${ JSON.stringify( a.value ) } asked by ${ a.surfaces.length } of ${ asks.compared } compared page(s) (${ a.surfaces.join( ', ' ) }): not written to the part` ) );
		if ( Object.keys( asks.apply ).length ) {
			console.log( `site trail: every compared page asks ${ JSON.stringify( asks.apply ) }: written to the part` );
			await siteTrailStage( 'solved' );
		}
	}

	// The build rows of one surface (lib/run-ledger-build.mjs): each Fill write against what the build saved.
	function buildLedgerRows( { key, ctx, tree, builtFile } ) {
		const report = readJson( path.join( ctx.out, 'fill-report.json' ) );
		const keys = new Map( ledgerTargets( readJson( ctx.skeletonFile ), key ).map( ( t ) => [ `${ t.ref }|${ t.slot }`, t.draftKey ] ) );
		// The site trail's block is in no post, so its writes have no build row (they go to the breadcrumbs part).
		const trail = trailIn( ctx.filled ?? [], () => false ).site?.node.attributes?.className?.split( /\s+/ ).find( ( c ) => c.startsWith( 'cr-ref-' ) );
		return buildRunRows( { surface: key, writes: ( report.writes ?? [] ).filter( ( w ) => ! trail || w.node !== trail ), filled: tree, saved: readJson( builtFile ).saved, savedFile: path.relative( build, builtFile ).split( path.sep ).join( '/' ), draftKeyOf: ( node, slot ) => keys.get( `${ node }|${ slot || '' }` ) ?? keys.get( `${ node }|` ) ?? null, schemaOf: blockSchema } );
	}

	// The verify stage of one surface: tools/clone-ledger.mjs on the built page, reading the run ledger file. A template copy
	// and a surface whose run wrote no run file are skipped with a note.
	async function verifyStage( { ctx, key, slug, step } ) {
		if ( slug || ! ctx.ledger?.file || ! fs.existsSync( ctx.ledger.file ) ) {
			note( key, 'verify', true, 0, null, slug ? 'a template copy is verified through its pages' : 'no run ledger file for this surface', !! slug );
			return true;
		}
		const exec = ctx.exec || execFor( key );
		return step( 'verify', async () => exec( 'verify', 'node', [ 'scripts/computed-route/tools/clone-ledger.mjs', client, '--surface', key, '--site', site, '--records', build, '--fill', ctx.out, '--run', ctx.ledger.file, '--out', path.dirname( ctx.ledger.file ) ] ) );
	}

	// The site's wp-cli for recording template copies and setting the active layouts (a local mirror's runs in WSL,
	// calibration-targets.json `pluginDir`).
	const runPhp = wpEvalRunner( target, site, REPO );
	const wp = wpCommand( target, site, REPO );
	const recordTemplate = ( slug, hash ) => runPhp( templateRecordPhp( slug, hash ) );
	// A saved copy the clone wrote that no surface builds now would serve a page ahead of its own content (lib/site-run-stale-templates.mjs).
	if ( stages.includes( 'build' ) && withCopies ) {
		removeStaleTemplates( { runPhp, wp, rows, surfaces } );
	}

	const pool = ( list, fn ) => workerPool( list, fn, {
		jobs: asked, ceiling,
		grew: ( n ) => console.log( `workers: ${ n } (the machine has room)` ),
		failed: ( item, e ) => note( item?.key ?? item, 'run', false, 0, String( e.message || e ).slice( 0, 400 ) ),
	} );
	// The order confirmation is read at a real order: one test order (pending, so no email) for the run, deleted at its end.
	const shown = {};
	// The shop templates' live addresses (also where a flow a product opens is read) and the checkout walk's basket product, asked of
	// the live site once (read-only).
	let liveFacts = null;
	if ( needsShopAddresses( keys, surfaces, rows ) ) {
		try {
			liveFacts = readLiveFacts( runPhp( liveFactsPhp( { productSlugs: draftProductSlugs( keys.map( ( k ) => intake.skeletons?.[ surfaces[ k ].intakeSurface ]?.route ) ) } ) ) );
		} catch ( e ) {
			// No answer: the shop templates have no address (their walk is skipped with its note) and the checkout walks unprimed.
			liveFacts = readLiveFacts( '' );
			console.log( `live shop: the query failed (${ String( e.message || e ).slice( 0, 200 ) })` );
		}
		Object.assign( shown, templateAddresses( liveFacts ) );
		console.log( `live shop: shop ${ liveFacts.shop ?? 'none' }, product ${ liveFacts.product ?? 'none' }, basket product ${ liveFacts.basket?.fields?.[ 'add-to-cart' ] ?? 'none' }` );
	}
	// Every template copy's tree, made between the passes (buildStage builds from it).
	let copies = {};
	if ( needsTestOrder( surfaces, keys ) ) {
		const reply = JSON.parse( String( runPhp( testOrderPhp() ) ).trim().split( /\r?\n/ ).pop() );
		shown[ 'order-confirmation' ] = orderAddress( reply );
		// Fill writes the address into its walker config; a run that leaves Fill out moves the last Fill's config onto this run's order.
		if ( shown[ 'order-confirmation' ] && ! stages.includes( 'fill' ) ) {
			for ( const key of keys.filter( ( k ) => isOrderSurface( surfaces[ k ] ) ) ) {
				const last = fillOutDir( { fillRoot: path.join( build, 'qa', 'fill', key ), fills: false, fresh: null } );
				pointAtOrder( [ path.join( build, 'qa', 'parity', `${ key }.fill-base.mjs` ), ...( last ? [ path.join( last, `${ key }.fill-base.mjs` ) ] : [] ) ], shown[ 'order-confirmation' ] );
			}
		}
		console.log( reply.error ? `test order: none (${ reply.error }); the order confirmation is not read` : `test order ${ reply.id }: ${ shown[ 'order-confirmation' ] }` );
	}
	try {
		// The pages' titles first: a menu item without words of its own shows its page's title.
		await refreshStage( 'before-menus' ).catch( ( e ) => note( 'run', 'page-fields', false, 0, String( e.message || e ).slice( 0, 400 ) ) );
		// The menus a header, footer or drawer shows are brought up to date before the surfaces are proposed (lib/site-run-menus.mjs).
		if ( menusDue( { stages, kinds: keys.map( ( k ) => intake.skeletons?.[ surfaces[ k ]?.intakeSurface ]?.kind ) } ) ) {
			const t = Date.now();
			const logFile = path.join( dir, 'menus.log' );
			const r = await run( process.execPath, menusArgs( { script: path.join( REPO, 'scripts', 'computed-route', 'site-build.mjs' ), client, site, repo: REPO } ), { logFile } );
			note( 'run', MENUS, 0 === r.code, Date.now() - t, menusDetail( fs.readFileSync( logFile, 'utf8' ) ) );
		}
		// R104: the header item each page and product marks as its own is read from the draft before the surfaces are proposed (lib/site-run-nav-current.mjs).
		if ( navCurrentSteps( stages ).read ) {
			const t = Date.now();
			const r = await navCurrentReadStep( { repo: REPO, client, stages } ).catch( ( e ) => ( { code: 1, lines: [ String( e.message || e ) ] } ) );
			note( 'run', NAV_CURRENT_READ, 0 === r.code, Date.now() - t, r.lines.slice( -3 ).join( ' | ' ).slice( 0, 400 ) );
		}
		// What pressing the draft's add button does is read before the surfaces are filled and the shop options decided.
		if ( addPressDue( { stages, rows } ) ) {
			const t = Date.now();
			const r = await addPages().then( ( pages ) => addPressStep( { buildDir: build, pages } ) ).catch( ( e ) => ( { ok: false, line: String( e.message || e ) } ) );
			note( 'run', ADD_PRESS, r.ok, Date.now() - t, r.line.slice( 0, 400 ) );
		}
		const looked = stages.some( ( s ) => [ 'propose', 'fill' ].includes( s ) ) ? looks().catch( ( e ) => note( 'run', 'looks', false, 0, String( e.message || e ).slice( 0, 400 ) ) ) : null;
		const ready = ( await pool( hostsFirst( keys, hostOf ), async ( key ) => {
			try {
				return await prepare( key );
			} finally {
				hostFilled.done( key );
			}
		} ) ).filter( Boolean );
		await looked;
		// Between the passes: every template copy's tree, from this run's Filled trees and the shells recorded before.
		const filled = Object.fromEntries( ready.filter( ( c ) => c.filled ).map( ( c ) => [ c.key, c.filled ] ) );
		// The site's trail as this run's Filled trees show it, recorded with what earlier runs held (lib/site-trail-site.mjs), then left
		// out of the trees the copies are made from.
		if ( stages.includes( 'fill' ) ) {
			siteTrailRecord( filled );
		}
		copies = copyTrees( { surfaces, keys, filled: Object.fromEntries( Object.entries( filled ).map( ( [ k, t ] ) => [ k, withoutSiteTrail( t ) ] ) ), buildDir: build } );
		// The slug of the on-off filter's term on the site, read once and only for a shop copy (lib/site-build-shop-options.mjs::switchTermSlug).
		let term;
		const shopTerm = () => ( term ??= switchTermSlug( { repo: REPO, client, runPhp } ) );
		// The rules that read only the draft element (the heading level) run on a copy's tree here, so its first build carries them; the apply stage then
		// runs every rule on a copy that builds its own tree (lib/apply-template-surface.mjs).
		const origins = Object.assign( {}, ...fs.readdirSync( build ).filter( ( f ) => f.endsWith( '.origin.json' ) ).map( ( f ) => readJson( path.join( build, f ) ) ) );
		for ( const [ slug, c ] of Object.entries( copies ) ) {
			const applied = applyTemplateRules( { tree: c.tree, origins } );
			applied.writes.length && console.log( `copy ${ slug }: ${ applied.writes.length } apply rule write${ 1 === applied.writes.length ? '' : 's' } (${ [ ...new Set( applied.writes.map( ( w ) => w.attr ) ) ].join( ', ' ) })` );
			// The shop options the draft decides go on the shop template's blocks, as the site build places them on its own copy: a copy this
			// run builds would otherwise replace the template without them (lib/site-build-shop-options.mjs::shopCopyTree).
			const shop = shopCopyTree( { repo: REPO, client, slug, tree: c.tree, termOf: shopTerm } );
			c.tree = shop.tree;
			shop.notes.forEach( ( n ) => console.log( `copy ${ slug }: ${ n }` ) );
			// A run that neither Fills nor builds keeps the copies on disk: they hold what Solve wrote, which the Fill does not.
			if ( ! [ 'fill', 'build' ].some( ( s ) => stages.includes( s ) ) ) {
				continue;
			}
			writeCopy( build, slug, c.tree, c.shell );
			console.log( `copy ${ slug }: ${ path.relative( REPO, copyFile( build, slug ) ) }${ c.shell ? ` (shell of ${ c.shell.chain.length } wrapper${ 1 === c.shell.chain.length ? '' : 's' })` : '' }` );
		}
		// One logged-in browser for every build of the run, Solve's included (lib/wp-run-session.mjs): each wp-build-page.js child attaches through
		// SGS_CDP_URL instead of launching and logging in on its own.
		const withEnv = keys.map( ( k ) => surfaces[ k ] ).find( ( e ) => e?.envFile && e?.envKey );
		const session = [ 'build', SOLVE ].some( ( s ) => stages.includes( s ) ) && withEnv ? await openRunSession( site, readEnv( withEnv.envFile, withEnv.envKey ) ) : null;
		// The template copies build first, so a page never shows its content-only post inside the theme's generic template; then the
		// header, footer, drawer, menus, forms, modals and flows pages link by reference (lib/site-run-order.mjs).
		const rank = ( c ) => buildRank( { entry: c.entry, kind: intake.skeletons?.[ c.entry.intakeSurface ]?.kind, buildDir: build } );
		// A walk starts once the applies its page reads have ended (lib/site-run-walk-order.mjs).
		const cssInline = 'head' === String( await Promise.resolve().then( () => runPhp( 'echo \\SGS\\Blocks\\sgs_css_output_mode();' ) ).catch( () => '' ) ).trim();
		const configText = ( c ) => [ c.entry.walkerFull, c.entry.walkerFull?.replace( /\.mjs$/, '-base.mjs' ) ].filter( Boolean )
			.map( ( f ) => path.join( build, 'qa', 'parity', path.basename( f ) ) ).filter( ( f ) => fs.existsSync( f ) ).map( ( f ) => fs.readFileSync( f, 'utf8' ) ).join( '\n' );
		await runPasses( {
			ready: ready.sort( ( a, b ) => rank( a ) - rank( b ) ), pool, waves: ( list ) => solveWaves( list, rank ),
			build: buildStage, solve: solveStage, apply: applyPass, verify: verifyPass, closeSession: async () => session && await session.close(),
			walkNeeds: ( item, items ) => walkNeeds( { item, items, rank, config: configText, cssInline } ),
			// In file mode a save deletes the stylesheets the last one wrote, so the Solves keep their waves.
			solveNeeds: cssInline ? ( item, items ) => solveNeeds( { item, items, rank, config: configText } ) : null,
			navCurrent: async () => {
				if ( ! navCurrentSteps( stages ).write ) {
					return;
				}
				const t = Date.now();
				try {
					const r = navCurrentWriteStep( { repo: REPO, client, site, targets: readTargets(), stages, runPhp } );
					note( 'run', NAV_CURRENT_WRITE, 0 === r.code, Date.now() - t, r.lines.slice( -3 ).join( ' | ' ).slice( 0, 400 ) );
				} catch ( e ) {
					note( 'run', NAV_CURRENT_WRITE, false, Date.now() - t, String( e.message || e ).slice( 0, 400 ) );
				}
			},
			toast: () => toastStage().catch( ( e ) => note( 'run', TOAST, false, 0, String( e.message || e ).slice( 0, 400 ) ) )
				.then( () => settingsStage() ).catch( ( e ) => note( 'run', SETTINGS, false, 0, String( e.message || e ).slice( 0, 400 ) ) )
				.then( () => siteInfoStage() ).catch( ( e ) => note( 'run', 'site-info', false, 0, String( e.message || e ).slice( 0, 400 ) ) )
				.then( () => refreshStage( 'built' ) ).catch( ( e ) => note( 'run', 'catalogue', false, 0, String( e.message || e ).slice( 0, 400 ) ) )
				.then( () => siteTrailStage() ),
			afterSolves: () => siteTrailAsks( startedAt ).catch( ( e ) => note( 'run', 'site-trail-solved', false, 0, String( e.message || e ).slice( 0, 400 ) ) ),
			walk: walkStage,
		} );
	} finally {
		Object.hasOwn( shown, 'order-confirmation' ) && console.log( `test orders deleted: ${ String( runPhp( deleteTestOrdersPhp() ) ).trim().split( /\r?\n/ ).pop() }` );
		await servers.close();
		await proposer.close();
	}
	const builtFrom = ( key ) => ( builtTrees.has( key ) ? path.join( REPO, builtTrees.get( key ) ) : null );
	const complete = completenessOf( { stages, pages: reachedPages } );
	await completeRuns( { runs: complete.runs.map( ( r ) => ( { ...r, tree: builtFrom( r.key ) } ) ), built: complete.built, note } );
	// What a person decides on after the run (never a failure): the layout no setting holds, the effects a block does not
	// offer, and the controls drawn under 44px.
	const gapsLine = layoutGapsLine( filledRuns );
	gapsLine && console.log( gapsLine );
	const unread = unreadParts( { runs: filledRuns, file: filledRuns.length ? path.join( dir, 'unread-parts.txt' ) : null } );
	unread.line && console.log( unread.line );
	const notOffered = notOfferedLine( filledRuns );
	notOffered && console.log( notOffered );
	if ( filledRuns.length && ( stages.includes( 'build' ) || stages.includes( 'apply' ) ) ) {
		await listSmallTargets( { pages: filledRuns, dir } ).then( ( r ) => console.log( targetsLine( r.rows, r.unread, r.file ) ), ( e ) => console.log( `controls under 44px: not listed (${ String( e.message || e ).slice( 0, 200 ) })` ) );
	}
	// PF11: the run ends by ranking every page's open walker rows (lib/site-run-rank.mjs), then the gate chain turns the ranked top rows into gaps.json and the framework backlog merges the F rows.
	if ( stages.includes( 'walk' ) ) {
		const ranking = writeRanking( { runDir: dir, parityOut: path.join( build, 'qa', 'parity', 'out' ), surfaces: keys.filter( ( k ) => status[ k ]?.walk?.ok && ! status[ k ].walk.skipped ), limit: TOP_N } );
		console.log( `ranking: ${ ranking.total } open rows in ${ ranking.causes } causes, top ${ ranking.ranked.length } written to ${ ranking.file }` );
		for ( const s of ranking.surfaces ) {
			const args = gateChainArgs( { surface: s, gateDir: path.join( dir, 'gate', s ), client, site, built: builtTrees } );
			if ( ! args ) {
				note( s, 'gate-chain', false, 0, 'no tree was built for it in this run, so its rows cannot be tied to the blocks the live page holds' );
				continue;
			}
			const t = Date.now();
			const r = await run( 'node', args, { logFile: path.join( dir, `${ s }.gate-chain.log` ), env: { SGS_LIVE_ORIGIN: new URL( base ).origin } } );
			note( s, 'gate-chain', 0 === r.code, Date.now() - t, r.tail );
		}
		const fb = await run( 'node', [ 'scripts/computed-route/framework-backlog.mjs' ], { logFile: path.join( dir, 'framework-backlog.log' ) } );
		note( 'run', 'framework-backlog', 0 === fb.code, 0, fb.tail );
		const cl = await run( 'node', [ 'scripts/computed-route/custom-css-log.mjs', '--client', client, '--check' ], { logFile: path.join( dir, 'custom-css-log.log' ) } );
		note( 'run', 'custom-css-log', 0 === cl.code, 0, cl.tail );
	}
	if ( stages.includes( CHECK ) ) {
		const t = Date.now();
		const c = await checkStage( { repo: REPO, client, build, stamp: path.basename( dir ), base, keys, jobs: asked, run, logFile: path.join( dir, `${ CHECK }.log` ), runPhp: liveOverride ? null : wpEvalRunner( target, site, REPO ) } );
		note( 'run', CHECK, c.ok, Date.now() - t, c.detail );
	}
	// Last, on the finished local copy: whether it works (lib/site-run-site-check.mjs).
	if ( stages.includes( SITE_CHECK ) ) {
		const t = Date.now();
		const c = await siteCheckStage( { repo: REPO, client, site, base, keys, only, dir, run } );
		note( 'run', SITE_CHECK, c.ok, Date.now() - t, c.detail, c.na ? c.detail : null, c.na );
	}
	const failed = Object.entries( status ).filter( ( [ , s ] ) => Object.values( s ).some( ( x ) => ! x.ok ) );
	const problems = stageProblems( status );
	console.log( `site run ${ client }: ${ keys.length } surfaces, ${ failed.length } with a failed stage, ${ problems.skipped.length } stages not run. ${ path.join( dir, 'status.json' ) }` );
	pairing.lines( path.join( build, 'skeleton' ) ).forEach( ( l ) => console.log( l ) );
	// Every wording the draft can say is held by a saved setting or listed as one that is not (lib/draft-wordings.mjs).
	console.log( writeWordingReport( { repo: REPO, client } ) );
	// --strict: a stage that did not run counts as a failure of the run, and the run lists each one.
	strict && problems.skipped.forEach( ( l ) => console.log( `strict: not run: ${ l }` ) );
	problems.failed.forEach( ( l ) => console.log( `failed: ${ l }` ) );
	const left = leftOver( status );
	left.pages && console.log( `left over, not a failure: ${ left.total } on ${ left.pages } page(s), listed in status.json as "left"` );
	const classes = Object.entries( failureCounts( status ) );
	classes.length && console.log( `failure classes: ${ classes.map( ( [ c, n ] ) => `${ c } ${ n }` ).join( ', ' ) }` );
	return runExit( status, { strict } );
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	main( process.argv.slice( 2 ) ).then( ( code ) => {
		process.exitCode = code;
	}, ( e ) => {
		console.error( e.message );
		process.exit( 1 );
	} );
}
