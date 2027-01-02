#!/usr/bin/env node
// Fill (FR-47-4): from a skeleton tree (which blocks, nested how, with the draft's words, each node naming the draft
// element it copies) to a tree resolved root-down in one pass, before anything is built.
//   node scripts/computed-route/fill.mjs --client <slug> --surface <name> --skeleton <file>
//        (--draft-url <url> | --draft-dir <folder> [--draft-index <file>]) --live-url <url>
//        [--site <target>] [--out <dir>] [--open <regex>] [--cache <dir>] [--no-sweep] [--headed] [--allow-external] [--mirror <url> <file>]... [--run-ledger <run.jsonl>] [--rerun-reads]
//   --site: the site the run is aimed at (site-run passes its own --site), whose uploaded images the run links. Default:
//   the surface entry's site in surfaces.json. The blocks' default look is the client's, whatever the site.
//   --rerun-reads: read the draft in the browser again, though a saved read (shared by every work folder, lib/fill-read-cache.mjs) is still valid.
//   node scripts/computed-route/fill.mjs --serve <folder> [--draft-index <file>]    serve a draft folder until Ctrl-C
// Reads sites/<client>/build/surfaces.json (the surface's walker states), sites/<client>/theme-snapshot.json and the
// divergence ledger; writes into --out (and adds each width-threshold snap to that ledger as a `breakpoint-snap` entry): filled.tree.json, fill-report.md, fill-report.json, unmapped.json,
// handover.json, binding-groups.json, breakpoints.json, opener.json (the state a drawer or panel surface was opened with, the widths it rendered at and any state refused), the generated walker config and, when the draft's focus, press or link-state looks
// live in the theme, theme-snapshot.patch.json (the keys to merge into the client's theme-snapshot.json: Fill never
// edits it). It never builds a page and never writes the surface's own tree file. Beside the tree it writes <surface>.origin.json (cr-ref to tpl key and fingerprint) when the
// skeleton names its draft elements by tpl finder.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb, statesVocabulary } from './lib/db.mjs';
import { withDraftPage } from './lib/fill-read.mjs';
import { unreachedHovers } from './lib/apply-reach.mjs';
import { loadSnapshot } from './lib/normalise.mjs';
import { readTree, addRefs, refOf, walk } from './lib/tree.mjs';
import { endRoomWrites } from './lib/fill-item-lines.mjs';
import { lintSkeleton } from './lint.mjs';
import { fillLedger } from './lib/ledger.mjs';
import { heldWrites, ruledSettings, unmatchedRulings, unruledLooks, unruledRows } from './lib/fill-rulings.mjs';
import { assertDraftPage, draftPageProblem, serveDraft } from './lib/draft.mjs';
import { skeletonNodes, skeletonProblems, cleanTree, expandSiteInfoRows, originMap, unreachedReveals } from './lib/fill-skeleton.mjs';
import { keptByRef, withKept } from './lib/fill-kept.mjs';
import { glyphMarkWrites, floorHeld } from './lib/fill-glyph-mark.mjs';
import { withEchoes } from './lib/fill-colour-echo.mjs';
import { draftHashOf, stampOrigin } from './lib/origin-file.mjs';
import { sheetMark } from './lib/stylesheet-state.mjs';
import { markFill, clearFill } from './lib/stage-mark.mjs';
import { openReadCache, readCacheDir, isLocalOrigin, readDraftCached, sampleMotionCached } from './lib/fill-read-cache.mjs';
import { fillLaps } from './lib/fill-laps.mjs';
import { markedProps } from './lib/fill-odd-row.mjs';
import { stateOpener, readUrlOf, refusalRows, openedAt, describeWays } from './lib/fill-open.mjs';
import { innerOpens } from './lib/fill-open-inner.mjs';
import { discoverAppearing } from './lib/fill-appearing.mjs';
import { discoverFormSteps, withSteps } from './lib/fill-form-steps-read.mjs';
import { discoverFormSent } from './lib/fill-form-sent.mjs';
import { widthStateKeys } from './lib/state-reach.mjs';
import { openerRefusals } from './lib/fill-opener-refusals.mjs';
import { widthsNotOffered } from './lib/opener-offered.mjs';
import { controlsMadeLinks } from './lib/opener-made-links.mjs';
import { inputHashes, readSetFile } from './lib/census-reads.mjs';
import { fillTree, nodeCalFor } from './lib/fill-resolve.mjs';
import { inventoriesOfDraft, unshownConditions } from './lib/fill-unread.mjs';
import { openRunLedger } from './lib/run-ledger.mjs';
import { fillRunRows } from './lib/run-ledger-fill.mjs';
import { fillStates, targetSnap } from './lib/fill-state.mjs';
import { hostFillWrites } from './lib/fill-ancestor.mjs';
import { lateFocusRests } from './lib/fill-state-focus.mjs';
import { itemsPartOf } from './lib/apply-motion-items.mjs';
import { draftSources, revealMarkWrites } from './lib/fill-reveal-marks.mjs';
import { starRunWrites } from './lib/fill-star-runs.mjs';
import { typedGlyphWrites } from './lib/fill-typed-glyph.mjs';
import { confirmRecords, defectIndex } from './lib/fill-confirm.mjs';
import { imageRecords } from './lib/fill-media.mjs';
import { logoSizeWrites } from './lib/fill-logo-size.mjs';
import { widthLadderWrites } from './lib/fill-width-ladder.mjs';
import { belowStepWrites } from './lib/fill-below-step.mjs';
import { residualCssWrites, PAGE_CAP_BYTES, PASS as PASS_RESIDUAL } from './lib/fill-residual-css.mjs';
import { columnPushes } from './lib/fill-auto-centre.mjs';
import { partCssWrites, PASS as PASS_PART_CSS } from './lib/fill-part-css.mjs';
import { signedInWidthWrites, HOW as PASS_SIGNED_IN } from './lib/fill-signed-in-width.mjs';
import { hostHoldsWrites } from './lib/fill-host-holds.mjs';
import { itemToneWrites } from './lib/fill-item-tones.mjs';
import { loadCatalogue } from './lib/catalogue-read.mjs';
import { menuButtonRowWrites, drawerMenuItems } from './lib/fill-menu-button-row.mjs';
import { equalCopyConflicts } from './lib/fill-equal-copies.mjs';
import { twinReaim } from './lib/fill-twin-reaim.mjs';
import { marqueeFrame } from './lib/fill-marquee-frame.mjs';
import { panelGapSettled } from './lib/fill-panel-gap.mjs';
import { headerOpens } from './lib/header-opens.mjs';
import { stepRungWrites } from './lib/fill-step-rungs.mjs';
import { dimensionWrites } from './lib/fill-dimensions.mjs';
import { heightFloorWrites } from './lib/fill-height-floor.mjs';
import { bandStretchWrites } from './lib/fill-band-stretch.mjs';
import { unnamedGapWrites } from './lib/fill-unnamed-gap.mjs';
import { fullBleedWrites } from './lib/fill-full-bleed.mjs';
import { gridTrackWrites, confirmable } from './lib/fill-grid-tracks.mjs';
import { inventoryModel } from './lib/skeleton-model.mjs';
import { deriveTargets, dropSharedReads } from './lib/part-derive.mjs';
import { partMarginWrites } from './lib/fill-part-margin.mjs';
import { layerRotationWrites } from './lib/fill-layer-rotation.mjs';
import { restRotateWrites, entranceOverRest, restTurnsUnplaced, unplacedMessage } from './lib/fill-rest-rotate.mjs';
import { stickyHeaderWrites } from './lib/fill-header-sticky.mjs';
import { megaAlignWrites } from './lib/fill-mega-align.mjs';
import { HOST_FILE, hostSurfaceKey, savedHostPaint, hostPaintFor } from './lib/fill-host-paint.mjs';
import { burgerTriggerWrites } from './lib/fill-burger-trigger.mjs';
import { arrowIconWrites, sliderArrowRowWrites, arrowRowEdges } from './lib/fill-slider-arrow-row.mjs';
import { sliderStepWrites } from './lib/fill-slider-step.mjs';
import { sliderCardHeightWrites } from './lib/fill-slider-card-heights.mjs';
import { caretStrokeWrites } from './lib/fill-caret-stroke.mjs';
import { scrollbarPatch, mergePatch } from './lib/fill-scrollbar.mjs';
import { pageClipPatch } from './lib/fill-page-clip.mjs';
import { motionWrites, widestSample } from './lib/fill-motion.mjs';
import { openWords } from './lib/motion-states.mjs';
import { customCssEffectIds } from './lib/effect-css-equivalent.mjs';
import { draftCssOf, templateOf } from './lib/fill-behaviour.mjs';
import { dropDefaultEntrances } from './lib/fill-entrance-default.mjs';
import { groupBindings, noFactsWarning } from './lib/fill-binding-group.mjs';
import { factsFile, loadFacts } from './lib/fact-record.mjs';
import { currentItemGroups } from './lib/fill-current-item.mjs';
import { currentAttrKeys } from './lib/fill-current-attr.mjs';
import { alphaPairs, scrimWrites, drawerScrimBlocks, oneAlpha } from './lib/fill-scrim.mjs';
import { menuScrimBlocks, menuOpeners, menuShowsBackdropCached } from './lib/fill-scrim-menu.mjs';
import { widthGateWrites, maskHiddenVariants, draftThresholds, menuPanelFacts, belowBreakpointReads } from './lib/fill-width-gate.mjs';
import { surfaceKey } from './lib/manifest-build.mjs';
import { pictureBoxReads } from './lib/fill-picture-box.mjs';
import { foldInnerPadding, sumAbsorbedPadding } from './lib/fill-absorbed.mjs';
import { stackOverlayLayers } from './lib/fill-overlay-stack.mjs';
import { foldSlotWrappers } from './lib/fill-slot-wrapper.mjs';
import { foldLinkRoot } from './lib/fill-link-root.mjs';
import { linkFloorWrites } from './lib/fill-link-attrs.mjs';
import { runningLineWrites } from './lib/fill-running-line.mjs';
import { PASS_PART_INK, partInkWrites } from './lib/fill-part-ink.mjs';
import { insetEdgeBorder } from './lib/fill-edge-border.mjs';
import { foldSpaceAfter } from './lib/fill-space-after.mjs';
import { foldItemGate, itemGateWrites } from './lib/fill-item-gate.mjs';
import { foldRowSpacing } from './lib/fill-row-spacing.mjs';
import { foldInlineLine } from './lib/fill-inline-line.mjs';
import { restReads } from './lib/fill-rest-read.mjs';
import { foldPinStage, pinStageWrites, pinLengthWrites, HOW as PASS_PIN_STAGE } from './lib/fill-pin-stage.mjs';
import { foldHostWrappers } from './lib/fill-host-wrappers.mjs';
import { takeRevealImages } from './lib/fill-reveal-image.mjs';
import { addDefectLooks } from './lib/fill-state-defect.mjs';
import { draftDefectsFile, writeDraftDefects } from './lib/draft-defects-file.mjs';
import { presetWrites, dropPresetMotion } from './lib/fill-preset.mjs';
import { mountVersions, versionDefaults } from './lib/fill-mount-version.mjs';
import { formWrites, attrDef } from './lib/fill-form.mjs';
import { discoverTypeForms, typeFormWrites, unreadTypeViews } from './lib/fill-type-form.mjs';
import { formInsetWrites, foldFormInset, formGridWrites, foldFormGrid, foldSubmitSpace, submitSpaceWrites } from './lib/fill-form-inset.mjs';
import { rowStateWrites } from './lib/fill-row-states.mjs';
import { formTileLookWrites } from './lib/fill-form-tile-look.mjs';
import { heldBandWrites } from './lib/fill-held-band.mjs';
import { bandSetting, fillBorderBoxBand } from './lib/fill-band.mjs';
import { formDraftFolder } from './lib/fill-form-behaviour.mjs';
import { listContentWrites, logicReader, applyChildren, markItemChildren, itemVariantsFirst, draftSheet } from './lib/fill-list-content.mjs';
import { linePartWrites } from './lib/fill-line-part.mjs';
import { itemOwnColourWrites, itemTextColourWrites, sharedItemGrounds } from './lib/fill-item-colours.mjs';
import { foldItemTexts, itemHoverWrites } from './lib/fill-item-hover.mjs';
import { loadShopParts, shopPartWrites } from './lib/fill-shop-parts.mjs';
import { addPressWrites, loadAddPress } from './lib/draft-add-press.mjs';
import { buyboxColumnWrites } from './lib/fill-buybox-columns.mjs';
import { buyboxTickWrites } from './lib/fill-buybox-tick.mjs';
import { holdItemVariants } from './lib/fill-item-template.mjs';
import { listGapWrites, HOW as PASS_LIST_GAP } from './lib/fill-list-gap.mjs';
import { stripCardWrites, stripListWrites, stripSidesHeld, stripRule, HOW as PASS_STRIP_CARD } from './lib/fill-strip-card.mjs';
import { filterBandWrites, filterClearCrossWrites, HOW as PASS_FILTER_BAND } from './lib/fill-filter-band.mjs';
import { partEntranceWrites } from './lib/part-look-entrance.mjs';
import { partHoverMotionWrites, partPaintWrites } from './lib/part-hover-motion.mjs';
import { dropGapTwins } from './lib/fill-gap-margin.mjs';
import { badgeSourceWrites, answersOf, drawsLook, lostMessage, nodeWidths, pairedByFill, partLookModeWrites, partLookRefusals, siteOptionsOf, stopOnUnread, unansweredByFill } from './lib/fill-part-look-modes.mjs';
import { blockSchema, defaultPaint, LOOSE } from './lib/resolve.mjs';
import { motionDb } from './lib/motion-db.mjs';
import { loadMotionSchema } from './lib/motion-schema.mjs';
import { sweepSteps } from './lib/fill-values.mjs';
import { walkerConfigs, WALK_WIDTHS } from './lib/fill-config.mjs';
import { WIDTHS as READ_WIDTHS } from './lib/fill-regap.mjs';
import { walkerStates, walkRefusalRows } from './lib/walker-states.mjs';
import { fillReport, unmappedList, readFailureRows, emptyPictureRows, layoutHeld, passSettled } from './lib/fill-report.mjs';
import { emptySlotWrites, HOW as EMPTY_SLOT } from './lib/fill-empty-slot.mjs';
import { calibrationFor } from './solve.mjs';
import { prepareLooks, recordFixtures } from './lib/setting-record.mjs';
import { assertPaints, treeBlocks, allowMissingPaintArg, derivedBlocks } from './lib/paint-gate.mjs';
import { motionSettled, motionRejudged, transitionListOutcomes } from './lib/fill-motion-settle.mjs';
import { restWidthWrites } from './lib/fill-rest-width.mjs';
import { stateMap } from './lib/state-map.mjs';
import { readMediaMap } from './lib/fill-media.mjs';
import { injectedSvgWrites } from './lib/fill-injected-svg.mjs';
import { assertCurrent, assertSkeletonInputsCurrent } from './lib/freshness.mjs';
import { finderTagProblems, finderTagMessage } from './lib/fill-finder-tag.mjs';
import { rootDraftOf } from './lib/key-space.mjs';
import { resolveDraftLink, draftLinksFor, elementAddress } from './lib/draft-link.mjs';
import { branchesShown } from './lib/fill-data-branches.mjs';
import { surfaceRefusal } from './lib/skeleton-commerce-refusal.mjs';
import { dropUnrendered } from './lib/fill-unrendered-tiers.mjs';
import { swatchChipsOf } from './lib/site-build-shop-options.mjs';
import { readDraftText } from '../parity/lib/text-colour-ruling.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../..' );

// The record loader for one client (solve.mjs::calibrationFor): each block's setting record and its look in the client's
// theme snapshot, or a test's fixture records in `dir` (lib/setting-record.mjs::writeRecordFixture).
export function calibrationLoader( client, dir = null ) {
	return Object.assign( ( block ) => calibrationFor( block, client, dir ? path.resolve( dir ) : undefined ), { prepare: ( blocks ) => prepareLooks( blocks, client ) } );
}

// `--mirror <url> <file>` (repeatable) as { url: absolute file path }.
export function parseMirrors( argv ) {
	const out = {};
	argv.forEach( ( a, i ) => {
		if ( '--mirror' === a ) {
			if ( ! argv[ i + 1 ] || ! argv[ i + 2 ] ) {
				throw new Error( '--mirror takes a url and a file' );
			}
			out[ argv[ i + 1 ] ] = path.resolve( argv[ i + 2 ] );
		}
	} );
	return out;
}

const stamp = () => new Date().toISOString().replace( /[:.]/g, '-' ).slice( 0, 19 );

// The re-derived animation inventory (Spec 48 FR-48-25) from the client's intake: { records, rootComponent }, where
// rootComponent is the served index draft's component, which a run on a served URL takes from the surface's `draftIndex` (else the inventory's first, entry, draft); no records when
// intake has not run.
export function animationInventory( buildDir, draftIndex, log ) {
	const file = path.join( buildDir, 'intake', 'intake.json' );
	if ( ! fs.existsSync( file ) ) {
		log( `no ${ path.relative( REPO, file ) }: motion is not written` );
		return { records: [], rootComponent: null, draftDefects: [], flags: [] };
	}
	const intake = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	assertCurrent( intake, path.join( buildDir, '..', 'handoff' ), { label: path.relative( REPO, file ) } );
	const inv = intake.inventory?.animations || {};
	const drafts = inv.drafts || [];
	return { records: inv.records || [], rootComponent: rootDraftOf( drafts, draftIndex )?.dc ?? null, draftDefects: intake.draftDefects || [], flags: intake.flags || [] };
}

// The draft file whose component is the surface's served `Root`: --draft-index, else (a run on a served URL, which names no
// file) the surface's own `draftIndex` in surfaces.json, else null (the inventory's first draft).
export const draftIndexOf = ( o, entry ) => o.draftIndex || ( o.draftUrl ? entry?.draftIndex : null ) || null;

// Runs Fill and writes its outputs. o: { client, surface, skeleton (a file), draftUrl | draftDir (+ draftIndex), liveUrl, livePrime (the
// walker's live.prime entries, lib/template-live-address.mjs::livePrimeFor),
// out, open, cache, allowMissingPaint ([block] that may go without default paint, lib/paint-gate.mjs), sweep (default true), headless (default true), external, mirror ({ url: local file } answered
// from disk), repo, log }. Returns the report object.
export async function fillSurface( o ) {
	const repo = o.repo || REPO;
	const log = o.log || ( () => {} );
	for ( const k of [ 'client', 'surface', 'skeleton', 'liveUrl' ] ) {
		if ( ! o[ k ] ) {
			throw new Error( `--${ k.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` ) } is required` );
		}
	}
	if ( ! o.draftUrl === ! o.draftDir ) {
		throw new Error( 'name the draft with exactly one of --draft-url and --draft-dir' );
	}
	const buildDir = path.join( repo, 'sites', o.client, 'build' );
	const surfaces = JSON.parse( fs.readFileSync( path.join( buildDir, 'surfaces.json' ), 'utf8' ) );
	const entry = surfaces[ o.surface ];
	if ( ! entry ) {
		throw new Error( `no surface "${ o.surface }" in sites/${ o.client }/build/surfaces.json` );
	}
	if ( ! entry.site ) {
		throw new Error( `surface "${ o.surface }" names no site in sites/${ o.client }/build/surfaces.json, so the run has no site to link its images on` );
	}
	const db = openDb();
	const snapshotFile = path.join( repo, 'sites', o.client, 'theme-snapshot.json' );
	const snapshot = loadSnapshot( snapshotFile );
	const rawSnapshot = JSON.parse( fs.readFileSync( snapshotFile, 'utf8' ) );
	const authored = readTree( o.skeleton );
	const problems = [ ...new Set( [ ...skeletonProblems( authored ), ...lintSkeleton( authored, db, path.basename( o.skeleton ) ) ] ) ];
	if ( problems.length ) {
		throw new Error( `the skeleton is not valid (R-47-10):\n- ${ problems.join( '\n- ' ) }` );
	}
	// The skeleton and the inventory it was proposed from were read from this version of the draft, or no write is made (lib/freshness.mjs).
	assertSkeletonInputsCurrent( { skeleton: path.resolve( o.skeleton ), repo, client: o.client, surface: o.surface } );
	// A commerce-role surface whose skeleton holds no WooCommerce piece would Fill a static imitation of its form (FR-48-87).
	const noRegion = surfaceRefusal( { repo, client: o.client, entry, tree: authored, surface: o.surface } );
	if ( noRegion ) {
		throw new Error( noRegion );
	}
	const skeleton = expandSiteInfoRows( authored );
	// Every block of the skeleton has a default look in the client's theme snapshot, or the run stops here, before any output
	// (lib/paint-gate.mjs). A block named in o.allowMissingPaint (--allow-missing-paint) goes on without it, printed here and
	// listed in the report.
	const calFor = calibrationLoader( o.client, o.cache );
	// The site the run is aimed at (--site, site-run passes its own), else the surface entry's: its uploaded images are linked.
	const site = o.site || entry.site;
	const missingPaint = assertPaints( { blocks: treeBlocks( skeleton ), calFor, client: o.client, what: `fill ${ o.surface }`, allow: o.allowMissingPaint || [], log: o.log || console.log } );
	const outDir = path.resolve( o.out || path.join( buildDir, 'qa', 'fill', o.surface, stamp() ) );
	fs.mkdirSync( outDir, { recursive: true } );
	// Taken off only when this Fill ends well (lib/stage-mark.mjs).
	markFill( outDir );
	const tree = cleanTree( skeleton );
	addRefs( tree, o.surface );
	const nodes = markItemChildren( { nodes: skeletonNodes( skeleton ), db, schemaOf: blockSchema } );
	const flat = [];
	walk( tree, ( n, i ) => {
		flat[ i ] = n;
	} );
	// The skeleton writer's identity: every node that names its draft element by a tpl finder, kept beside the tree (the
	// built tree itself is unchanged). Written with the run's outputs, so a run that aborts (no draft page, no target read)
	// leaves the tracked file as it was; written only when the skeleton has any, so a hand-authored skeleton leaves no file.
	const origin = originMap( nodes, flat.map( ( n ) => refOf( n ) ) );
	const writeOrigin = ( writes, echoes = [] ) => {
		if ( ! Object.keys( origin ).length ) {
			return;
		}
		// The settings the post-passes wrote from another draft element join the skeleton's decided ones: Solve keeps them (lib/fill-kept.mjs).
		withKept( origin, keptByRef( writes, flat, nodes, refOf ) );
		// The colours a colour setting took from the parts it reaches (lib/fill-colour-echo.mjs::withEchoes): Solve reads the same choice.
		withEchoes( origin, echoes );
		// FR-48-10: each entry carries the draft hash of the export it was derived from, so pairing refuses it after a re-export,
		// and the mark of the stylesheet read, so the run's input check names a page filled with another one.
		const manifestFile = path.join( buildDir, '..', 'handoff', 'MANIFEST.json' );
		const hash = fs.existsSync( manifestFile ) ? draftHashOf( JSON.parse( fs.readFileSync( manifestFile, 'utf8' ) ) ) : null;
		fs.writeFileSync( path.join( buildDir, `${ o.surface }.origin.json` ), `${ JSON.stringify( stampOrigin( origin, hash, sheetMark( rawSnapshot ) ), null, 2 ) }\n` );
	};
	const laps = fillLaps();
	const served = o.draftDir ? await serveDraft( assertDraftPage( o.draftDir, o.draftIndex || null ), { index: o.draftIndex || null } ) : null;
	const url = served ? served.url : o.draftUrl;
	try {
		// The state vocabulary (FR-48-81): a DB seeded before the states table reads no state looks, and says so.
		const vocab = statesVocabulary( db );
		if ( vocab.missing ) {
			log( vocab.missing );
		}
		// FR-48-13: the surface's sc-if rows from its generated state map, so the reader also enters the draft's own logic
		// states (lib/fill-logic-state.mjs); none when intake has not run.
		const intakeFile = path.join( buildDir, 'intake', 'intake.json' );
		const logicRows = fs.existsSync( intakeFile ) && vocab.rows.length ? stateMap( { surfaces, surface: o.surface, intake: JSON.parse( fs.readFileSync( intakeFile, 'utf8' ) ), vocab: vocab.rows } ).scIf : [];
		const facts = fs.existsSync( factsFile( repo, o.client ) ) ? loadFacts( o.client, { repo } ) : null;
		// The entry draft's component and the draft defects intake lists (the served root host is named `Root`, the fact record names it after the component).
		const intakeParts = animationInventory( buildDir, draftIndexOf( o, entry ), log );
		const currentGroups = facts ? currentItemGroups( facts, intakeParts.rootComponent ) : [];
		// Aria-current bound as an attribute on a component's items: read on the draft's other pages (lib/fill-current-attr.mjs).
		const currentAttr = { keys: facts ? currentAttrKeys( facts ) : [], pages: facts ? [ ...new Set( ( facts.pages || [] ).map( ( p ) => p.route ).filter( Boolean ) ) ] : [], rootComponent: intakeParts.rootComponent };
		// A drawer or mega-menu panel exists only while its draft state holds: the opener (lib/fill-open.mjs) names the state
		// from the surface's handoff record, and a route-mounted component is read on its own route. Null for any other surface.
		const intakeData = fs.existsSync( intakeFile ) ? JSON.parse( fs.readFileSync( intakeFile, 'utf8' ) ) : null;
		const skeletonRecord = intakeData?.skeletons?.[ entry.intakeSurface ] ?? null;
		const handoffFile = path.join( repo, 'sites', o.client, 'handoff', 'surfaces.json' );
		const handoffRecords = skeletonRecord && fs.existsSync( handoffFile ) ? JSON.parse( fs.readFileSync( handoffFile, 'utf8' ) ).records || [] : [];
		const handoffRecord = handoffRecords.find( ( r ) => r.id === skeletonRecord.id ) ?? null;
		// The state keys each component writes from the width: the only keys a state's comparison bounds, for the opener and the walker alike.
		const widthKeys = widthStateKeys( intakeData?.breakpoints, facts?.state );
		intakeData && ! intakeData.breakpoints?.length && log( 'note: intake.json holds no breakpoints, so no state key bounds a width (re-run intake if the draft has breakpoints)' );
		// The export's animation records: the applier plays a mega panel's box from them on the header's menu (lib/fill-open.mjs::openedContent).
		const animationsFile = path.join( repo, 'sites', o.client, 'handoff', 'animations.json' );
		const animations = skeletonRecord && fs.existsSync( animationsFile ) ? JSON.parse( readDraftText( animationsFile ) ).records || [] : [];
		const opener = stateOpener( { entry, skeleton: skeletonRecord, record: handoffRecord, parent: handoffRecords.find( ( r ) => r.id === handoffRecord?.parent ) ?? null, facts, rootComponent: intakeParts.rootComponent, widthKeys, animations, open: openWords( vocab.rows ) } );
		// The items of the open surface that open on their own (a drawer's accordion rows) are read in their open state too (lib/fill-open-inner.mjs).
		opener && ( opener.inner = innerOpens( { opener, records: handoffRecords, facts, widthKeys, rootComponent: intakeParts.rootComponent } ) );
		// A page surface or a state-driven surface is read at its route; a state-page draft opens it by state (lib/state-route.mjs).
		const readUrl = readUrlOf( { url, opener, record: skeletonRecord, routing: intakeData?.routing } );
		// The browser reads below are saved, and taken again while the draft, the reading code and the request are unchanged (lib/fill-read-cache.mjs).
		const readOrigin = new URL( readUrl ).origin;
		const readCache = openReadCache( { dir: readCacheDir( buildDir, o.surface ), folder: isLocalOrigin( readOrigin ) ? formDraftFolder( { draftDir: o.draftDir, repo, entryDraftDir: entry.draftDir, client: o.client } ) : null, origin: readOrigin, force: !! o.rerunReads, log } );
		opener && log( opener.state ? `state opener: ${ describeWays( opener ) } on ${ opener.component }${ opener.route && '*' !== opener.route ? ` at ${ opener.route }` : '' }${ opener.dropped.length ? ` (not offered: ${ opener.dropped.map( ( d ) => d.key ).join( ', ' ) })` : '' }` : `state opener refused: ${ opener.refused.map( ( r ) => r.reason ).join( '; ' ) }` );
		// FR-48-60 to FR-48-62: the draft elements of the shop parts (build/shop-parts.json locators) are measured at their parts' slots.
		const shopRecord = loadShopParts( buildDir );
		// The skeleton inventory beside the skeleton: the draft rendered on this surface (the list pass reads a loop's copies
		// from it) and the place of each slot's draft element (a part drawn outside its block's).
		const invFile = o.skeleton.replace( /\.skeleton\.json$/, '.inventory.json' );
		const inventory = invFile !== o.skeleton && fs.existsSync( invFile ) ? JSON.parse( readDraftText( invFile ) ) : null;
		// The parts no draftSlots finder names, from the one deriver (lib/part-derive.mjs::deriveTargets): the shop parts' located elements,
		// then what the block's own markup places inside the node's draft element (a drawing, the content band, the element its children
		// render in).
		const knownBlock = db?.prepare( 'SELECT 1 AS found FROM blocks WHERE slug = ?' );
		const derivedSlots = deriveTargets( { nodes, calFor, m: inventory ? inventoryModel( inventory ) : null, isBlock: ( slug ) => !! knownBlock?.get( slug ), shop: { record: shopRecord, facts, rootComponent: intakeParts.rootComponent, db } } );
		derivedSlots.derived.length && log( `derived ${ derivedSlots.derived.length } part slot(s) no finder named: ${ derivedSlots.derived.map( ( d ) => `${ d.block } #${ d.index } ${ d.slot } (${ d.kind })` ).join( '; ' ) }` );
		// A part the draft draws only in a state of its own surface (the signed-in dot on the account icon) is entered and read there (lib/fill-appearing.mjs).
		const appearing = await laps.lap( 'appearing parts', () => discoverAppearing( { cache: readCache, nodes, calFor, schemaOf: blockSchema, record: handoffRecord, facts, widthKeys, rootComponent: intakeParts.rootComponent, opener, read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, log } ) );
		appearing.notes.forEach( ( n ) => log( n ) );
		// The fields of a multi-step form's later steps are read on the step that shows them (lib/fill-form-steps-read.mjs).
		const draftFolder = formDraftFolder( { draftDir: o.draftDir, repo, entryDraftDir: entry.draftDir, client: o.client } );
		const formSteps = await laps.lap( 'form steps', () => discoverFormSteps( { cache: readCache, nodes, calFor, records: handoffRecords, breakpoints: intakeData?.breakpoints, facts, rootComponent: intakeParts.rootComponent, folder: draftFolder, opener, read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, log } ) );
		withSteps( origin, nodes, flat.map( ( n ) => refOf( n ) ) );
		const formSent = await laps.lap( 'form sent view', () => discoverFormSent( { cache: readCache, nodes, facts, rootComponent: intakeParts.rootComponent, opener, folder: draftFolder, read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, log } ) );
		// Another view of this page may draw a product type's own form, which the buy box hands to WooCommerce (lib/fill-type-form.mjs).
		const catalogueFile = path.join( buildDir, 'catalogue.json' );
		const catalogue = fs.existsSync( catalogueFile ) ? JSON.parse( fs.readFileSync( catalogueFile, 'utf8' ) ) : null;
		const typeForms = await laps.lap( 'type forms', () => discoverTypeForms( { cache: readCache, nodes, record: handoffRecord, records: handoffRecords, catalogue, opener, read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {} }, log } ) );
		const reads = await laps.lap( 'draft read', () => readDraftCached( readCache, { url: readUrl, nodes, open: o.open || null, opener, branches: branchesShown( inventory ), headless: o.headless ?? true, sweep: o.sweep ?? true, external: !! o.external, mirror: o.mirror || {}, states: vocab.rows, logicRows, currentGroups, currentAttr, marksOf: ( rec, slot, state ) => markedProps( rec && calFor( rec.name, rec ), slot, state ), log } ) );
		// A finder that resolves to another kind of element than the one the skeleton was written on reads the wrong element (lib/fill-finder-tag.mjs).
		const misread = finderTagProblems( { nodes, reads } );
		if ( misread.length ) {
			throw new Error( finderTagMessage( o.surface, misread ) );
		}
		// Inline words alone on their line are read as their line, before any space is worked out (lib/fill-inline-line.mjs).
		const ledgerFile = path.join( buildDir, 'qa', 'divergences.json' );
		const divergenceLedger = fillLedger( ledgerFile, o.surface );
		// A ruling about a part that is not there would rule nothing without a word, so the run stops on it (lib/fill-rulings.mjs).
		const astray = unmatchedRulings( { entries: divergenceLedger.entries(), nodes, surface: o.surface, db } );
		if ( astray.length ) {
			throw new Error( `agreed differences that match nothing:\n- ${ astray.join( '\n- ' ) }` );
		}
		const inlineLines = foldInlineLine( { reads, nodes, flat, refOf, scope: o.surface, entries: divergenceLedger.entries(), calFor } );
		divergenceLedger.add( inlineLines.ledger );
		inlineLines.lines.forEach( ( line ) => log( `inline line: ${ line }` ) );
		// FR-48-69: a state declaration the draft never paints (intake.json `draftDefects`) is built from the code value, as a code look.
		maskHiddenVariants( reads, nodes, facts, intakeParts.rootComponent );
		// A picture the draft paints as a box's background is read at the block's picture part, its size and position as fit and focal.
		pictureBoxReads( reads, nodes, calFor ).forEach( ( c ) => log( `picture box: node ${ c.index } read at ${ c.slot } (fit ${ JSON.stringify( c.fits ) })` ) );
		// A wrapper the block absorbed pads inside the block's own element: the part it stands for reads the two paddings summed.
		sumAbsorbedPadding( reads, nodes ).forEach( ( line ) => log( `absorbed wrapper: ${ line }` ) );
		foldInnerPadding( reads, nodes ).forEach( ( line ) => log( `inner padding: ${ line }` ) );
		// The layers a block took in as its overlay are one stack at the overlay's slot, the top layer first.
		stackOverlayLayers( reads, nodes ).forEach( ( line ) => log( `overlay stack: ${ line }` ) );
		// A link round a block that sizes it (a logo's link) is the root's box: the root reads its size and side margins there.
		foldLinkRoot( reads, nodes ).forEach( ( line ) => log( `link root: ${ line }` ) );
		// An element round a slot's element (an item round its link) paints a look the block paints at the slot: the slot reads it.
		foldSlotWrappers( reads, nodes ).forEach( ( line ) => log( `slot wrapper: ${ line }` ) );
		// A strip the block draws as its border was drawn over the padding of its edge: that padding gives up the border's width.
		insetEdgeBorder( reads, nodes ).forEach( ( line ) => log( `edge border: ${ line }` ) );
		// A dissolved wrapper's top margin is the space after the block before it, read as that block's bottom margin.
		foldSpaceAfter( reads, nodes ).forEach( ( line ) => log( `space after: ${ line }` ) );
		// A strip's items the draft draws at some widths only are read for where they show; their hiding rules follow the node gates (lib/fill-item-gate.mjs).
		foldItemGate( reads, nodes ).forEach( ( line ) => log( `item gate: ${ line }` ) );
		// A list's items are read for their own text colours at rest and on hover, compared once the list's hover colour is settled (lib/fill-item-hover.mjs).
		foldItemTexts( reads, nodes ).forEach( ( line ) => log( `item text: ${ line }` ) );
		// A multi-step form's dissolved body wrapper is the padding its steps sit in: the form's inset (lib/fill-form-inset.mjs).
		[ ...foldFormInset( reads, nodes ), ...foldFormGrid( reads, nodes ), ...foldSubmitSpace( reads, nodes ) ].forEach( ( line ) => log( `form inset: ${ line }` ) );
		// A split hero's dissolved grid and media wrappers are the hero's own columns, gaps and media box: read as the hero's reads.
		foldHostWrappers( reads, nodes ).forEach( ( line ) => log( `host wrappers: ${ line }` ) );
		// The picture a card's cursor-field reveal draws is read off its element and held for the card's effect.
		const revealPictures = takeRevealImages( reads, nodes );
		revealPictures.lines.forEach( ( line ) => log( `reveal picture: ${ line }` ) );
		// A child host read at the node's own element leaves the root's properties to the root's read.
		dropSharedReads( reads, nodes ).forEach( ( line ) => log( `one box: ${ line }` ) );
		const defectLooks = addDefectLooks( { reads, jobs: nodes.flatMap( ( n ) => n.targets.map( ( t ) => ( { id: t.id, finder: t.finder } ) ) ), facts, draftDefects: intakeParts.draftDefects, rootComponent: intakeParts.rootComponent, surfaces: [ handoffRecord?.id, handoffRecord?.parent ] } );
		// The space a draft puts on the box after a header row the block draws is the row's own bottom margin (lib/fill-row-spacing.mjs).
		const rowSpacing = foldRowSpacing( { reads, nodes, flat, refOf, db, calFor: ( block ) => calFor( block ), scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( rowSpacing.ledger );
		rowSpacing.lines.forEach( ( line ) => log( `row spacing: ${ line }` ) );
		// The stage a pinned timeline unwrapped is as wide as the screen; its side margins are the timeline root's (lib/fill-pin-stage.mjs).
		const pinStage = foldPinStage( { reads, nodes, flat, refOf, scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( pinStage.ledger );
		pinStage.lines.forEach( ( line ) => log( `pin stage: ${ line }` ) );
		// The year a pinned track's writer colours is read at its resting colour; the active colour is the motion pass's setting (lib/fill-rest-read.mjs).
		const restRead = restReads( { reads, nodes, flat, refOf, records: intakeParts.records, template: templateOf( facts ), rootComponent: intakeParts.rootComponent, scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( restRead.ledger );
		restRead.lines.forEach( ( line ) => log( `rest read: ${ line }` ) );
		// The fixtures the site look drew each block from (the plain block, lib/setting-record.mjs::recordFixtures).
		const fixtures = recordFixtures();
		// A card drawing every record of its query keeps its block's variant: one copy's look never chooses it (lib/fill-item-template.mjs).
		const heldVariants = holdItemVariants( { nodes, flat, db, schemaOf: blockSchema, refOf } );
		// A panel mounted in another surface's menu block inherits that surface's paint there (lib/fill-host-paint.mjs): the host's saved Fill.
		const pageMap = fs.existsSync( path.join( buildDir, 'page-map.json' ) ) ? JSON.parse( fs.readFileSync( path.join( buildDir, 'page-map.json' ), 'utf8' ) ) : null;
		const hostKey = hostSurfaceKey( { surfaces, skeletons: intakeData?.skeletons, facts, key: o.surface } );
		const host = hostPaintFor( { key: o.surface, hostKey, saved: hostKey ? savedHostPaint( { buildDir, surface: hostKey } ) : null, pages: pageMap } );
		host?.note && log( `host paint: ${ host.note }` );
		host?.from && log( `host paint: ${ o.surface } is judged against what ${ host.from } passes to a panel mounted in it` );
		// A list's items hold the variant they are drawn in before their looks are judged (lib/fill-list-content.mjs::itemVariantsFirst).
		const variants = itemVariantsFirst( { nodes, flat, refOf, facts, inventory, idxFor: logicReader( draftFolder ), db, schemaOf: blockSchema, rootComponent: intakeParts.rootComponent } );
		const result = fillTree( {
			tree, nodes, reads, db, calFor, origin: reads.origin, host: host?.menu ? host : null,
			// The skeleton inventory: each draft element's parent, for a part a draft element lays out (lib/fill-part-pairing.mjs::draftParents).
			inventory,
			// FR-48-30: the confirmed page map (a draft's #/route link is written as that page's permalink); null before intake.
			pages: pageMap,
			// A link to another page of the draft (`Contact.dc.html`) resolved to its site address through the page map, as the skeleton resolves one (lib/draft-link.mjs).
			draftLink: ( href ) => resolveDraftLink( href, draftLinksFor( { repo, client: o.client } ) ),
			// FR-48-39: the uploaded images of the surface's site (a null map when media-upload has not run).
			media: { map: readMediaMap( path.join( buildDir, 'media-map.json' ) ), site },
			snapshot, rawSnapshot, facts, rootComponent: intakeParts.rootComponent,
			// The draft's token files, for the token references (lib/fill-token-ref.mjs).
			draftFolder: path.join( repo, 'sites', o.client, 'handoff' ),
			fixtures,
			ledger: divergenceLedger.entries(),
			ledgerStates: Object.entries( entry.states || {} ).filter( ( [ , v ] ) => null === v ).map( ( [ k ] ) => k ),
		} );
		// A list's own padding takes the line its gap leaves outside the items (lib/fill-item-lines.mjs::endRoom).
		endRoomWrites( { writes: result.writes, linePitches: result.linePitches, flat } );
		result.unread = unreachedReveals( { nodes, widths: reads.widths, unread: result.unread, blockOf: ( i ) => ( { node: refOf( flat[ i ] ), block: flat[ i ].name } ) } );
		for ( const u of unreadTypeViews( { nodes, flat, refOf, record: handoffRecord, catalogue, read: typeForms } ) ) {
			result.unread.push( u );
			log( `unread: ${ u.reason }` );
		}
		// The parts of the surface's draft file that only a data state shows and no surface's inventory holds, each with what forces it.
		const draftIndex = o.draftIndex || entry.draftIndex;
		const conditionsFile = draftIndex ? path.join( formDraftFolder( { draftDir: o.draftDir, repo, entryDraftDir: entry.draftDir, client: o.client } ), draftIndex ) : null;
		if ( conditionsFile && fs.existsSync( conditionsFile ) ) {
			const shown = inventoriesOfDraft( { buildDir, surfaces, draftIndex } );
			result.unread.push( ...( shown.elements.length ? unshownConditions( { source: readDraftText( conditionsFile ), inventory: shown, component: path.basename( draftIndex, '.dc.html' ) } ) : [] ).map( ( u ) => ( { node: '', block: '', ...u } ) ) );
		}
		// FR-48-81: each target's state looks, through the settings that hold their states.
		// The main pass's unmapped rows are passed on: a held state value is not written beside a resting value the main pass left open (lib/fill-state.mjs::holdDefaults).
		const states = fillStates( { tree, nodes, reads, calFor, db, snapshot, rawSnapshot, open: result.unmapped, rulings: divergenceLedger.entries() } );
		result.writes.push( ...states.writes );
		// The state pass holds a field's fill in a state at its resting value: a hold of the form's own fill is the form's alone too.
		hostFillWrites( { db, nodes, flat, out: result } );
		result.notes.push( ...heldVariants );
		result.notes.push( ...appearing.notes, ...formSteps.notes );
		result.notes.push( ...defectLooks.listed.map( ( d ) => `draft defect ${ d.draftId } (${ d.state } ${ d.prop }, ${ d.declared }): the draft never paints it; built from the code value ${ JSON.stringify( d.built ) } by width; listed for Bean (intake.json draftDefects, FR-48-69)` ), ...defectLooks.gaps.map( ( g ) => `draft defect ${ g.draftId } (${ g.state } ${ g.prop }${ g.width ? ` at ${ g.width }px` : '' }): not built: ${ g.reason }` ) );
		// FR-48-69: the client's draft-defects list, rebuilt from intake (when intake has run) with the value each defect was built as.
		if ( fs.existsSync( path.join( repo, 'sites', o.client, 'build', 'intake', 'intake.json' ) ) ) {
			writeDraftDefects( draftDefectsFile( { client: o.client, repo, listed: defectLooks.listed } ), { client: o.client, repo } );
		}
		result.unmapped.push( ...states.unmapped );
		// A state whose surface never rendered is refused, never read as a closed surface: its gap row names the state and why.
		const widthsOpen = Object.entries( reads.opener?.widths || {} ).filter( ( [ , v ] ) => v.ok ).map( ( [ w ] ) => Number( w ) );
		const readRefused = opener ? [ ...opener.refused, ...openerRefusals( { opener, readWidths: reads.opener?.widths || {} } ) ] : [];
		result.unmapped.push( ...refusalRows( { opener: { ...opener, refused: readRefused }, nodes, flat, refOf } ) );
		// Spec 48 §3.6: the walker walks every state the surface maps, each at the widths it holds at; a state it cannot open
		// is a gap row naming it, never a state silently left unwalked.
		const walkOpener = opener?.state ? { ...opener, openedAt: openedAt( opener, reads.opener?.widths ) } : null;
		// A width at which no visitor to the draft can open the surface is not applicable: Solve and the walk say so and compare nothing there.
		const notOffered = walkOpener ? widthsNotOffered( { folder: path.join( repo, 'sites', o.client, 'handoff' ), opener, controls: reads.opener?.controls, links: controlsMadeLinks( { folder: path.join( repo, 'sites', o.client, 'handoff' ), dc: opener.dc } ) } ) : {};
		Object.values( notOffered ).forEach( ( why ) => log( `not applicable: ${ why }` ) );
		const walk = walkerStates( { entry, record: handoffRecord, facts, rootComponent: intakeParts.rootComponent, vocab: vocab.rows, opener: walkOpener, widthKeys, widths: WALK_WIDTHS } );
		result.unmapped.push( ...walkRefusalRows( { walk, id: skeletonRecord?.id ?? null, nodes, flat, refOf } ) );
		log( `walker states: ${ walk.states.map( ( st ) => `${ st.name }${ st.widths ? ` at ${ st.widths.join( ',' ) }` : '' }` ).join( ', ' ) }${ walk.refused.length ? `; not walked: ${ walk.refused.map( ( r ) => `${ r.state } (${ r.reason })` ).join( '; ' ) }` : '' }` );
		// A logo whose width changes with the screen is written as its per-device size (lib/fill-logo-size.mjs).
		const logos = logoSizeWrites( { nodes, flat, refOf, reads, db, unmapped: result.unmapped } );
		result.writes.push( ...logos.writes );
		// Each row a pass wrote or settled (its `answered` list) is a settled row naming the pass (lib/fill-report.mjs::passSettled).
		( result.settled ??= [] ).push( ...passSettled( result.unmapped, logos.unmapped, 'logo-size', logos.answered ) );
		result.unmapped = logos.unmapped;
		result.notes.push( ...logos.notes );
		// F-50, FR-48-60: the buy box read at the draft's grid takes its gallery ratio and gap from the grid's two columns, replacing a
		// one-width look read of them and holding the grid's column rows, before the width ladder could turn those into Custom CSS
		// (lib/fill-buybox-columns.mjs).
		const columns = buyboxColumnWrites( { nodes, flat, refOf, inventory, attrExists: ( b, a ) => Object.hasOwn( blockSchema( b ) || {}, a ), writes: result.writes, unmapped: result.unmapped, reads } );
		result.writes = [ ...result.writes.filter( ( w ) => ! columns.dropped.includes( w ) ), ...columns.writes ];
		result.settled.push( ...passSettled( result.unmapped, columns.remaining, 'buybox-columns', columns.answered ) );
		result.unmapped = [ ...columns.remaining, ...columns.unmapped ];
		result.notes.push( ...columns.notes );
		// A per-width difference no single setting holds, then a block's built-in size against the draft's (lib/fill-width-ladder.mjs, lib/fill-dimensions.mjs); the ladder's divergence-ledger entries are added to the client's ledger.
		// The passes that ask the resolver again judge each node against its own per-width view (lib/fill-resolve.mjs::nodeCalFor), as the main pass does.
		const nodeCal = nodeCalFor( { raw: calFor, flatOf: () => flat, fixtures, draft: { nodes, reads }, db } );
		// A panel the header opens leaves its offset below the header to the header's menu (lib/fill-panel-gap.mjs).
		const gap = panelGapSettled( { unmapped: result.unmapped, nodes, flat, refOf, opened: headerOpens( handoffRecord, handoffRecords ) } );
		result.settled.push( ...passSettled( result.unmapped, gap.unmapped, 'panel-gap', gap.answered ) );
		result.unmapped = gap.unmapped;
		result.notes.push( ...gap.notes );
		// A look a child block's own settings cannot hold that the block holding it can (lib/fill-host-holds.mjs).
		const holds = hostHoldsWrites( { nodes, flat, refOf, reads, db, unmapped: result.unmapped, calFor: nodeCal, snapshot } );
		result.writes.push( ...holds.writes );
		result.settled.push( ...passSettled( result.unmapped, holds.unmapped, 'host-holds', holds.answered ) );
		result.unmapped = holds.unmapped;
		result.notes.push( ...holds.notes );
		const ladder = widthLadderWrites( { nodes, flat, refOf, reads, db, unmapped: result.unmapped, calFor: nodeCal, snapshot, scope: o.surface, entries: divergenceLedger.entries(), facts, rootComponent: intakeParts.rootComponent, earlier: result.writes } );
		divergenceLedger.add( ladder.ledger );
		// A value the block's default holds at the read widths only is checked just below the draft's step (lib/fill-below-step.mjs).
		const steps = sweepSteps( reads.sweep, ( id ) => ( { node: refOf( flat[ Number( id.split( ':' )[ 0 ] ) ] ), slot: id.slice( id.indexOf( ':' ) + 1 ) } ) );
		const belowStep = belowStepWrites( { nodes, flat, refOf, db, settled: result.settled, steps, client: o.client, calFor: nodeCal, facts, rootComponent: intakeParts.rootComponent } );
		result.notes.push( ...belowStep.notes );
		const dims = dimensionWrites( { nodes, flat, refOf, reads, db, unmapped: ladder.unmapped, calFor: nodeCal, snapshot } );
		// A margin the draft states on a part only at some widths, where the part is the block's only visible element there, is the block's own margin (lib/fill-part-margin.mjs).
		const partMargins = partMarginWrites( { nodes, flat, refOf, reads, db, unmapped: dims.unmapped, calFor: nodeCal, snapshot } );
		result.writes.push( ...belowStep.writes, ...ladder.writes, ...dims.writes, ...partMargins.writes );
		// A declared height whose content fits is the block's minimum where the block holds both (lib/fill-height-floor.mjs).
		const floors = heightFloorWrites( { nodes, flat, refOf, reads, db, writes: result.writes, calFor: nodeCal, snapshot } );
		result.writes = [ ...result.writes.filter( ( w ) => ! floors.dropped.includes( w ) ), ...floors.writes ];
		// A grid or flex box its parent stretches hands the height to its content band (lib/fill-band-stretch.mjs).
		const bands = bandStretchWrites( { nodes, flat, refOf, reads } );
		result.writes.push( ...bands.writes );
		// A node with no draft element takes the gap drawn between its children (lib/fill-unnamed-gap.mjs).
		const between = unnamedGapWrites( { nodes, flat, refOf, reads } );
		result.writes.push( ...between.writes );
		// A child wider than the column a block's stylesheet holds lifts that hold (lib/fill-full-bleed.mjs).
		const bleeds = fullBleedWrites( { nodes, flat, refOf, reads, db, calFor: nodeCal } );
		result.writes.push( ...bleeds.writes );
		result.settled.push( ...passSettled( result.unmapped, ladder.unmapped, 'width-ladder', ladder.answered ), ...passSettled( ladder.unmapped, dims.unmapped, 'dimension', dims.answered ), ...passSettled( dims.unmapped, partMargins.unmapped, 'part-margin', partMargins.answered ) );
		// A hover look these passes wrote keeps the resting look on keyboard focus where the draft does (lib/fill-state-focus.mjs::lateFocusRests).
		const lateFocus = lateFocusRests( { writes: [ ...holds.writes, ...ladder.writes, ...dims.writes, ...partMargins.writes ], nodes, flat, refOf, reads, snapOf: ( t ) => targetSnap( reads, t ), settled: states.focusSettled, painted: states.focusPainted, db, calFor } );
		result.writes.push( ...lateFocus.writes );
		result.unmapped = [ ...partMargins.unmapped, ...lateFocus.unmapped ];
		result.notes.push( ...ladder.notes, ...dims.notes, ...partMargins.notes, ...floors.notes, ...bands.notes, ...between.notes, ...bleeds.notes );
		// A list of links with no element of its own round them takes the row gap of the column they sit in (lib/fill-list-gap.mjs).
		const listGaps = listGapWrites( { nodes, flat, refOf, reads, db, calFor: nodeCal, snapshot, scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( listGaps.ledger );
		result.writes.push( ...listGaps.writes );
		result.notes.push( ...listGaps.notes );
		// A pinned timeline's swipe cards take the stacked layout and the paddings the draft's cards show, below the pin's switch width (lib/fill-strip-card.mjs).
		const stripCards = stripCardWrites( { nodes, flat, refOf, reads, rule: stripRule(), scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( stripCards.ledger );
		result.writes.push( ...stripCards.writes );
		result.notes.push( ...stripCards.notes );
		// The root's side margins, where the draft states them as one formula of the column and the screen, are written as that formula (lib/fill-pin-stage.mjs).
		result.writes.push( ...pinStageWrites( { nodes, flat, refOf } ) );
		// A px band cap the generic path wrote from a draft wrapper counts the band's side padding too, which is written by now (lib/fill-band.mjs::fillBorderBoxBand).
		nodes.forEach( ( rec ) => fillBorderBoxBand( { db, flat, reads, out: result }, rec, refOf( flat[ rec.index ] ), nodeCal( rec.name, rec ) ) );
		// A step between the read widths that a written per-device setting cannot hold, as a scoped @media rule at the draft's threshold (lib/fill-step-rungs.mjs).
		const stepRungs = stepRungWrites( { db, nodes, flat, refOf, reads, writes: result.writes, held: stripSidesHeld( { nodes, flat, refOf, rule: stripRule() } ), calFor: nodeCal, scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( stepRungs.ledger );
		result.writes.push( ...stepRungs.writes );
		result.notes.push( ...stepRungs.notes );
		// FR-48-86: each custom-CSS rule's gaps row (the native control it could become), carried in fill-report.json.
		result.customCssGaps = stepRungs.gaps;
		// FR-48-50: content the draft's logic shows or hides by width, written as hiding settings (lib/fill-width-gate.mjs); a snapped
		// threshold's `breakpoint-snap` entry is added to the client's divergence ledger (the file Fill reads), once.
		// A panel a menu item opens is drawn by the bar and the drawer alike: its opening state's width is the bar's reach, never a hiding setting.
		const pageRows = fs.existsSync( path.join( buildDir, 'page-map.json' ) ) ? JSON.parse( fs.readFileSync( path.join( buildDir, 'page-map.json' ), 'utf8' ) ) : [];
		const gateFacts = menuPanelFacts( facts, { opener, row: ( Array.isArray( pageRows ) ? pageRows : [] ).find( ( r ) => { try { return surfaceKey( r ) === o.surface; } catch { return false; } } ) } );
		gateFacts !== facts && log( `width gate: ${ o.surface } is a menu item's panel, drawn by the bar and the drawer; its opening state's width part is not a hiding setting` );
		const gates = widthGateWrites( { nodes, flat, refOf, facts: gateFacts, db, scope: o.surface, reads, entries: divergenceLedger.entries(), rootComponent: intakeParts.rootComponent, writes: result.writes, thresholds: draftThresholds( buildDir ) } );
		divergenceLedger.add( gates.ledger );
		result.writes.push( ...gates.writes );
		result.unmapped.push( ...gates.unmapped );
		result.notes.push( ...gates.notes );
		// A strip's item the draft draws at some widths only is hidden at the others by a scoped rule on its own position (lib/fill-item-gate.mjs).
		const itemGates = itemGateWrites( { nodes, flat, refOf, facts: gateFacts, scope: o.surface, entries: [ ...divergenceLedger.entries(), ...gates.ledger ], rootComponent: intakeParts.rootComponent } );
		divergenceLedger.add( itemGates.ledger );
		result.writes.push( ...itemGates.writes );
		result.unmapped.push( ...itemGates.unmapped );
		result.notes.push( ...itemGates.notes );
		// FR-48-51: a button whose looks equal a theme button preset is written as that variant and nothing per instance.
		// A mount that names a preset (FR-48A-17 `version`) takes it before any look is matched (lib/fill-mount-version.mjs).
		const mounts = facts ? mountVersions( { nodes, facts, rootComponent: intakeParts.rootComponent, defaults: versionDefaults( o.draftDir || path.join( repo, entry.draftDir || path.join( 'sites', o.client, 'handoff' ) ) ) } ) : null;
		const presets = presetWrites( { nodes, flat, refOf, reads, rawSnapshot, snapshot, writes: result.writes, db, mounts } );
		result.writes = presets.writes;
		result.notes.push( ...presets.notes );
		// FR-48-57: each form field's settings from the draft's control and logic (lib/fill-form.mjs).
		// The draft's logic, read from the draft folder (--draft-dir, else the surface's `draftDir`, else the client's handoff folder),
		// also when the draft is served by URL: the form's button words and the list items read it.
		const idxFor = logicReader( draftFolder );
		const forms = formWrites( { nodes, flat, refOf, reads, facts, flags: intakeParts.flags, db, sentViews: formSent.views, snapshot, rawSnapshot, component: intakeParts.rootComponent, idxFor, folder: draftFolder } );
		result.unmapped.push( ...formSent.notes.map( ( reason ) => ( { node: '', block: 'sgs/form', property: 'sent view', value: '', slot: '', reason } ) ) );
		result.writes.push( ...forms.writes );
		result.unmapped.push( ...forms.unmapped );
		result.settled.push( ...forms.settled );
		result.notes.push( ...forms.notes );
		const typed = typeFormWrites( { read: typeForms, nodes, flat, refOf, snapshot } );
		result.writes.push( ...typed.writes );
		result.notes.push( ...typed.notes );
		// A form card's inset its body wrapper gave the steps is the form's own padding (lib/fill-form-inset.mjs).
		const inset = formInsetWrites( { nodes, flat, refOf, has: ( b, a ) => !! attrDef( db, b, a ) } );
		result.writes.unshift( ...variants );
		result.writes.push( ...inset.writes );
		result.notes.push( ...inset.notes );
		// The space above a Submit button the draft stands in its form is the actions row's (lib/fill-form-inset.mjs).
		const submitSpace = submitSpaceWrites( { nodes, flat, refOf, has: ( b, a ) => !! attrDef( db, b, a ) } );
		result.writes.push( ...submitSpace.writes );
		result.notes.push( ...submitSpace.notes );
		// A flattened field grid's row and column gap is the form's gap (lib/fill-form-inset.mjs).
		const fieldGrid = formGridWrites( { nodes, flat, refOf, has: ( b, a ) => !! attrDef( db, b, a ) } );
		result.writes.push( ...fieldGrid.writes );
		result.notes.push( ...fieldGrid.notes );
		// The label look every tile field of a form shares is the form's own setting (lib/fill-form-tile-look.mjs).
		const tileLook = formTileLookWrites( { nodes, flat, refOf, has: ( b, a ) => !! attrDef( db, b, a ) } );
		result.writes.push( ...tileLook.writes );
		result.notes.push( ...tileLook.notes );
		// A width wrapper holding only some of a block's children gives its band and side padding to those children (lib/fill-held-band.mjs).
		const heldBand = heldBandWrites( { nodes, flat, refOf, inventory, bandOf: ( rec ) => bandSetting( db, rec.name, calFor( rec.name ) ), calOf: ( rec ) => calFor( rec.name ), defaultOf: ( b, a ) => blockSchema( b )?.[ a ]?.default } );
		result.writes.push( ...heldBand.writes );
		result.notes.push( ...heldBand.notes );
		// What a part does at some widths only (a hidden note, a row pinned on a phone) goes to the per-device settings holding it (lib/fill-row-states.mjs).
		const rowStates = rowStateWrites( { nodes, flat, refOf, reads, facts: gateFacts, db, slotOf: ( block, attr ) => calFor( block )?.settings?.[ attr ]?.slot ?? null, rootComponent: intakeParts.rootComponent, writes: result.writes, unmapped: result.unmapped } );
		result.writes.push( ...rowStates.writes );
		result.notes.push( ...rowStates.notes );
		// FR-48-82: a block holding a list (an array setting, or one kind of child block) takes the items the draft draws,
		// read from the surface's skeleton inventory and the draft's logic (lib/fill-list-content.mjs, `idxFor` above).
		const listed = listContentWrites( { nodes, flat, refOf, facts, inventory, idxFor, db, schemaOf: blockSchema, media: { map: readMediaMap( path.join( buildDir, 'media-map.json' ) ), site, origin: reads.origin }, pages: fs.existsSync( path.join( buildDir, 'page-map.json' ) ) ? JSON.parse( fs.readFileSync( path.join( buildDir, 'page-map.json' ), 'utf8' ) ) : null, rootComponent: intakeParts.rootComponent, snapshot, sheet: draftSheet( formDraftFolder( { draftDir: o.draftDir, repo, entryDraftDir: entry.draftDir, client: o.client } ), o.draftIndex || entry.draftIndex ), linkOf: elementAddress( draftLinksFor( { repo, client: o.client } ), intakeParts.rootComponent ), picturesOf: ( id ) => [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ]?.[ id ]?.pictures ).find( Boolean ) ?? null, backgroundsOf: ( id ) => [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ]?.[ id ]?.backgroundPictures ).find( Boolean ) ?? null, chipsOf: ( id ) => [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ]?.[ id ]?.form?.chips ).find( Boolean ) ?? null, startOf: ( index ) => forms.starts.get( index ) ?? null } );
		result.writes.push( ...listed.writes );
		result.unmapped.push( ...listed.unmapped );
		result.handover.push( ...listed.handover );
		result.notes.push( ...listed.notes );
		// The scroll a pinned timeline's draft stage is held for, shared over the cards just written (lib/fill-pin-stage.mjs).
		result.writes.push( ...pinLengthWrites( { nodes, flat, refOf, rule: stripRule() } ) );
		// A draft element holding two of a block's parts gives its box to the block's line element (lib/fill-line-part.mjs).
		const lines = linePartWrites( { db, nodes, flat, refOf, inventory, unmapped: result.unmapped, snapshot } );
		result.writes.push( ...lines.writes );
		result.unmapped = lines.unmapped;
		result.notes.push( ...lines.notes );
		// The tone colours of a menu's row chips: the settings of each tone propose set on items (lib/fill-item-tones.mjs).
		const tones = itemToneWrites( { nodes, flat, refOf, inventory, reads, snapshot } );
		result.writes.push( ...tones.writes );
		result.notes.push( ...tones.notes );
		// A draft menu row drawn as a button keeps the text looks that differ from the link rows' (lib/fill-menu-button-row.mjs).
		result.writes.push( ...menuButtonRowWrites( { nodes, flat, refOf, inventory, menuItems: () => drawerMenuItems( { ctx: draftLinksFor( { repo, client: o.client } ), catalogue: loadCatalogue( repo, o.client ), site } ) } ).writes );
		// A colour settled equal beside a setting another copy of the part wrote with another value is a conflict (lib/fill-equal-copies.mjs).
		const equalCopies = equalCopyConflicts( { settled: result.settled, nodes, flat, refOf, reads, db, calFor: nodeCal, snapshot } );
		result.settled = result.settled.filter( ( r ) => ! equalCopies.dropped.includes( r ) );
		result.unmapped.push( ...equalCopies.unmapped );
		// An item whose draft hover colour is not the one the list's hover colour would give it holds its own (lib/fill-item-hover.mjs).
		const itemHovers = itemHoverWrites( { nodes, flat, refOf, db, snapshot } );
		result.writes.push( ...itemHovers.writes );
		result.unmapped.push( ...itemHovers.unmapped );
		result.notes.push( ...itemHovers.notes );
		// An item's own text colour propose gave (a link painted its own colour) is written as the site's palette token or hex (lib/fill-item-colours.mjs).
		const itemColours = itemTextColourWrites( { nodes, flat, refOf, db, snapshot } );
		result.writes.push( ...itemColours.writes );
		result.unmapped.push( ...itemColours.unmapped );
		result.notes.push( ...itemColours.notes );
		// An item whose draft colour differs from the first item's, on a setting the list holds once, takes its own (same module).
		const itemOwn = itemOwnColourWrites( { nodes, flat, refOf, db, unmapped: result.unmapped } );
		result.writes.push( ...itemOwn.writes );
		result.unmapped = result.unmapped.filter( ( r ) => ! itemOwn.answered.includes( r ) );
		result.notes.push( ...itemOwn.notes );
		// A setting for every item that took one item's own ground is taken back (same module).
		const itemGrounds = sharedItemGrounds( { nodes, flat, refOf, db, writes: result.writes } );
		result.writes = result.writes.filter( ( w ) => ! itemGrounds.dropped.includes( w ) );
		result.notes.push( ...itemGrounds.notes );
		// RC12: the SVG the draft's code injects into an element (the skeleton inventory's per-width read), through the
		// block's SVG content or inline SVG setting (lib/fill-injected-svg.mjs).
		const injected = injectedSvgWrites( { nodes, flat, refOf, inventory, db, draftFolder, rootComponent: intakeParts.rootComponent, records: intakeParts.records } );
		result.writes.push( ...injected.writes );
		result.unmapped.push( ...injected.unmapped );
		result.notes.push( ...injected.notes );
		// FR-48-60 to FR-48-62: the draft's own values of the shop parts (build/shop-parts.json) on the blocks that hold them.
		const shop = shopPartWrites( { record: shopRecord, nodes, flat, refOf, attrExists: ( b, a ) => Object.hasOwn( blockSchema( b ) || {}, a ), writes: result.writes } );
		result.writes.push( ...shop.writes );
		result.unmapped.push( ...shop.unmapped );
		result.notes.push( ...shop.notes, ...derivedSlots.notes );
		// What pressing the draft's add button did (build/add-press.json), on the basket block's settings (lib/draft-add-press.mjs).
		const pressed = addPressWrites( { record: loadAddPress( buildDir ), nodes, flat, refOf, attrExists: ( b, a ) => Object.hasOwn( blockSchema( b ) || {}, a ), writes: result.writes } );
		result.writes.push( ...pressed.writes );
		result.unmapped.push( ...pressed.unmapped );
		// RF7: the part-look mode rules of the shop blocks this tree holds (what a card or the buy box draws: a wishlist heart, a brand
		// overlay, a saving badge, the button's words; the header's basket drawer; the account page and its signed-in views), and the
		// looks of a block with no calibration file (the shop's filter chips and sort select), from part-look's own offline read of the
		// draft, opened from the draft's own facts (lib/fill-part-look-modes.mjs).
		const fillAnswers = answersOf( { writes: result.writes, rows: [ ...result.settled, ...result.unmapped, ...( result.alreadyHeld || [] ), ...( result.held || [] ), ...states.ledger, ...states.held ], calOf: calFor } );
		const partModes = await laps.lap( 'part-look pages', () => partLookModeWrites( { readCache, client: o.client, repo, site, entry, surfaceKey: o.surface, nodes, flat, refOf, db, drawnAt: ( rec ) => nodeWidths( rec, reads ), pairedByFill: ( block, w, rec ) => pairedByFill( block, calFor( block ), w, result.readSlots[ rec.index ], () => fillAnswers( { node: refOf( flat[ rec.index ] ), block, setting: w.attr, of: w.companionOf ?? w.attr, property: w.property } ) ), out: path.join( outDir, 'part-look' ), log } ) );
		partModes.surfaces.length && log( `part-look modes: ${ partModes.surfaces.join( ', ' ) }: ${ partModes.writes.length } written, ${ partModes.unmapped.length } rows, ${ partModes.kept.length } kept` );
		result.writes.push( ...partModes.writes );
		// FR-48-116: a gallery tag or sticker that says each product's own badge takes the product's.
		result.writes.push( ...badgeSourceWrites( { flat, refOf, rows: inventory?.productTexts?.rows, attrExists: ( b, a ) => Object.hasOwn( blockSchema( b ) || {}, a ) } ).writes );
		result.unmapped.push( ...partModes.unmapped );
		result.notes.push( ...partModes.notes );
		// The buy box's second dot-tick colour, which only the draft's logic names (lib/fill-buybox-tick.mjs).
		// After the part-look modes, which say whether the tick is drawn inside the dot.
		const ticks = buyboxTickWrites( { nodes, flat, refOf, facts, idxFor, attrExists: ( b, a ) => Object.hasOwn( blockSchema( b ) || {}, a ), rootComponent: intakeParts.rootComponent } );
		result.writes.push( ...ticks.writes );
		result.notes.push( ...ticks.notes );
	dropGapTwins( { writes: result.writes, flat } );
		// FR-48-8: an accordion's search box and chips the draft draws inside the section above it, painted as the accordion's filter band
		// (lib/fill-filter-band.mjs).
		const band = filterBandWrites( { nodes, flat, refOf, reads, filter: partModes.placed[ 'accordion-filter' ] ?? null, scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( band.ledger );
		result.writes.push( ...band.writes );
		result.notes.push( ...band.notes );
		// The browser's own clear cross in an accordion's filter box, hidden where the draft's field is not a search-type input.
		result.writes.push( ...filterClearCrossWrites( { nodes, flat, refOf, facts, rootComponent: intakeParts.rootComponent } ).writes );
		// FR-48-8: the draft's backdrop beside its drawers, written to the scrim settings of the drawers and the basket panel (lib/fill-scrim.mjs),
		// and to the bar menu's where an open menu of this surface shows it too (lib/fill-scrim-menu.mjs).
		const scrimBlocks = drawerScrimBlocks( db );
		const menuBlocks = [ ...menuScrimBlocks( db ) ].filter( ( b ) => nodes.some( ( n ) => n.name === b ) );
		const openers = menuBlocks.length ? menuOpeners( { parent: skeletonRecord?.id, skeletons: intakeData?.skeletons, records: handoffRecords, facts, rootComponent: intakeParts.rootComponent, widthKeys } ) : [];
		const dimmed = await laps.lap( 'menu backdrop', () => menuShowsBackdropCached( readCache, { url: readUrl, facts, openers, rootComponent: intakeParts.rootComponent, external: !! o.external, mirror: o.mirror || {}, headless: o.headless ?? true } ) );
		dimmed.note && result.notes.push( dimmed.note );
		dimmed.note && log( `menu dimming: ${ dimmed.note }` );
		dimmed.shown && menuBlocks.forEach( ( b ) => scrimBlocks.add( b ) );
		const scrimDefault = ( b, a ) => JSON.parse( db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a )?.default_value ?? 'null' );
		const scrim = scrimWrites( { nodes, flat, refOf, facts, scrimBlocks, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), defaultOf: scrimDefault } );
		result.writes.push( ...scrim.writes );
		oneAlpha( { writes: result.writes, flat, pairs: alphaPairs( db ), defaultOf: scrimDefault } );
		result.unmapped.push( ...scrim.unmapped );
		result.notes.push( ...scrim.notes );
		// FR-48-8: the draft's scrollbar colours, written to the theme's scrollbar tokens (the same snapshot patch).
		const bars = scrollbarPatch( { nodes, flat, refOf, reads, snapshot, site: rawSnapshot?.settings?.custom?.scrollbar, db } );
		states.patch = mergePatch( states.patch, bars.patch );
		result.writes.push( ...bars.writes );
		states.patchEntries.push( ...bars.entries );
		result.unmapped.push( ...bars.unmapped );
		result.notes.push( ...bars.notes );
		// FR-48-8: a draft whose page wrapper clips sideways overflow, written to the theme's page token (the same snapshot patch).
		const clip = pageClipPatch( { reads, site: rawSnapshot?.settings?.custom?.page } );
		states.patch = mergePatch( states.patch, clip.patch );
		states.patchEntries.push( ...clip.entries );
		result.notes.push( ...clip.notes );
		const patchFile = states.patchEntries.length ? 'theme-snapshot.patch.json' : null;
		result.notes.push( ...states.held.map( ( h ) => `${ h.node } (${ h.slot }) ${ h.prop } ${ h.state }: ${ h.reason }` ) );
		// Motion (Spec 48 FR-48-78): the draft's motion records from intake's re-derived inventory, written as each
		// node's sgsMotion, with every target's entrance and endless animations sampled at 375, 768 and 1440 as the render
		// check (and the source of the values the code computes at run time).
		const jobs = nodes.flatMap( ( n ) => n.targets.map( ( t ) => ( { id: t.id, finder: t.finder } ) ) );
		const { entrances: sampled, loops, opened: motionOpened, unsettled } = await laps.lap( 'motion sample', () => sampleMotionCached( readCache, { url: readUrl, jobs, open: o.open || null, opener, headless: o.headless ?? true, external: !! o.external, mirror: o.mirror || {} } ) );
		result.notes.push( ...unsettled.map( ( line ) => `motion sample: ${ line }` ) );
		// A state the motion sampler could not open at a width sampled nothing there: a row naming the state and the widths.
		const motionRefused = opener ? openerRefusals( { opener, motionWidths: motionOpened } ) : [];
		result.unmapped.push( ...refusalRows( { opener: { ...opener, refused: motionRefused }, nodes, flat, refOf } ) );
		const refused = [ ...readRefused, ...motionRefused ];
		const entrances = nodes.filter( ( x ) => x.targets.length ).map( ( n ) => ( { node: refOf( flat[ n.index ] ), block: n.name, measured: widestSample( sampled[ n.targets[ 0 ].id ] ) ?? null } ) );
		// A hover the pointer never reaches in the draft (its element lies under another) is no motion of the page's.
		const hovers = intakeParts.records.some( ( r ) => 'hover' === r.trigger?.type );
		const unreached = hovers ? await laps.lap( 'hover reach', () => withDraftPage( { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, ( page ) => unreachedHovers( page, intakeParts.records, intakeParts.rootComponent ) ) ) : new Set();
		const motionRecords = intakeParts.records.filter( ( r ) => ! unreached.has( r.id ) );
		unreached.size && result.notes.push( `hover motion not written, the pointer never reaches its element in the draft: ${ [ ...unreached ].join( ', ' ) }` );
		const motion = motionWrites( { facts, draftFolder: path.join( repo, 'sites', o.client, 'handoff' ), nodes, flat, refOf, records: intakeParts.records, unreached, rootComponent: intakeParts.rootComponent, sampled, loops, mdb: motionDb( db ), db, schema: loadMotionSchema(), rawSnapshot, template: templateOf( facts ), draftCss: draftCssOf( o.draftDir, o.draftIndex ), reads, calFor, fillWrites: result.writes, cssEffects: customCssEffectIds( intakeData ), opened: opener?.opened ?? null, revealImages: revealPictures.images, media: { map: readMediaMap( path.join( buildDir, 'media-map.json' ) ), site, origin: reads.origin }, inventory } );
		result.writes.push( ...motion.writes );
		result.unmapped.push( ...motion.unmapped );
		// A swipe row's own top and bottom padding and the space above it, after the motion writes that set the swipe layout (lib/fill-strip-card.mjs).
		const stripLists = stripListWrites( { nodes, flat, refOf, reads, rule: stripRule(), scope: o.surface, entries: divergenceLedger.entries() } );
		divergenceLedger.add( stripLists.ledger );
		result.writes.push( ...stripLists.writes );
		result.notes.push( ...stripLists.notes );
		// The entrances of the draft elements a block's own inner parts stand for (the account page's header, forms and tab content), on the block's
		// motion parts (lib/part-look-entrance.mjs).
		const partEntrance = partEntranceWrites( { entrances: partModes.entrances, records: intakeParts.records, template: templateOf( facts ), rootComponent: intakeParts.rootComponent, rawSnapshot, draftCss: draftCssOf( o.draftDir, o.draftIndex ), nodes, flat, refOf, mdb: motionDb( db ), schema: loadMotionSchema() } );
		result.writes.push( ...partEntrance.writes );
		// A record a part's entrance took is no longer unplaced on that node.
		result.unmapped = result.unmapped.filter( ( u ) => ! partEntrance.used.some( ( x ) => 'motion' === u.property && x.node === u.node && x.record === u.value ) );
		result.unmapped.push( ...partEntrance.unmapped );
		result.notes.push( ...partEntrance.notes );
		// A hover move of a located part that is a motion target (a buy box's Add to bag button moving sideways), as the part's motion hover, where no
		// lift distance or preset holds it (lib/part-hover-motion.mjs). The rows it takes are left out of the part CSS below.
		const draws = drawsLook( { db } );
		const partHover = partHoverMotionWrites( { looks: partModes.moveLooks, draws, records: motionRecords, template: templateOf( facts ), rawSnapshot, draftCss: draftCssOf( o.draftDir, o.draftIndex ), nodes, flat, refOf, mdb: motionDb( db ), schema: loadMotionSchema() } );
		result.writes.push( ...partHover.writes );
		result.unmapped.push( ...partHover.unmapped );
		result.notes.push( ...partHover.notes );
		// A located part's paint timing on its motion part (lib/part-hover-motion.mjs::partPaintWrites).
		const partPaint = partPaintWrites( { paints: partModes.paints, rawSnapshot, nodes, flat, refOf, db, calFor, mdb: motionDb( db ), schema: loadMotionSchema() } );
		result.writes.push( ...partPaint.writes );
		result.unmapped.push( ...partPaint.unmapped );
		// A draft element carrying a scroll-reveal mark takes the token entrance where no record gave it one (lib/fill-reveal-marks.mjs).
		const revealed = revealMarkWrites( { nodes, flat, refOf, inventory, mdb: motionDb( db ), schema: loadMotionSchema(), reads: { sources: draftSources( formDraftFolder( { draftDir: o.draftDir, repo, entryDraftDir: entry.draftDir, client: o.client } ) ), records: intakeParts.records }, itemsPart: ( block ) => itemsPartOf( db, block ), look: { css: draftCssOf( o.draftDir, o.draftIndex ), snapshot: rawSnapshot } } );
		result.writes.push( ...revealed.writes );
		result.unmapped.push( ...revealed.unmapped );
		result.notes.push( ...revealed.notes );
		// A rating the draft types as text stars sizes the block's own stars to the same row width (lib/fill-star-runs.mjs).
		result.writes.push( ...starRunWrites( { nodes, flat, refOf, inventory, schemaOf: blockSchema, calFor } ).writes );
		// A symbol printed as a typed character takes the draft's letter size, never its box's (lib/fill-typed-glyph.mjs).
		result.writes = typedGlyphWrites( { nodes, flat, refOf, inventory, writes: result.writes } ).writes;
		// A header the draft pins by its own CSS, or by the element that mounts it on the page, is sticky per tier (lib/fill-header-sticky.mjs).
		const sticky = stickyHeaderWrites( { nodes, flat, refOf, reads, writes: result.writes, facts, rootComponent: intakeParts.rootComponent } );
		result.writes.push( ...sticky.writes );
		result.notes.push( ...sticky.notes );
		// A header menu whose draft mega panels span a page-wide containing block places them full width (lib/fill-mega-align.mjs).
		const megaAlign = megaAlignWrites( { nodes, flat, refOf, reads, facts, rootComponent: intakeParts.rootComponent, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } );
		result.writes.push( ...megaAlign.writes );
		result.notes.push( ...megaAlign.notes );
		// A header menu's button face (icon, word or both) per width, and its word, from what the draft's button draws (lib/fill-burger-trigger.mjs).
		const triggerFace = burgerTriggerWrites( { nodes, flat, refOf, reads, widen: ( rec, snaps ) => belowBreakpointReads( { db, block: rec.name, attributes: flat[ rec.index ]?.attributes, snaps } ), paintedWidthOf: ( rec, part, w ) => {
			const n = parseFloat( defaultPaint( nodeCal( rec.name, rec ), part.slot, 'width', ( x, y ) => LOOSE( x ) === LOOSE( y ) )[ w ] );
			return Number.isFinite( n ) ? n : undefined;
		}, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), defaultOf: ( b, a ) => {
			const row = db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );
			try {
				return row ? JSON.parse( row.default_value ) : undefined;
			} catch {
				return undefined;
			}
		} } );
		result.writes.push( ...triggerFace.writes );
		result.notes.push( ...triggerFace.notes );
		// A slider whose draft draws its arrows in the header row above the track puts them there, with the draft's gap (lib/fill-slider-arrow-row.mjs).
		const arrowEdges = await arrowRowEdges( { nodes, flat, reads, cache: readCache, read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } );
		const arrowRow = sliderArrowRowWrites( { nodes, flat, refOf, reads, edges: arrowEdges, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), defaultOf: ( b, a ) => {
			const row = db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );
			try {
				return row ? JSON.parse( row.default_value ) : undefined;
			} catch {
				return undefined;
			}
		} } );
		result.writes.push( ...arrowRow.writes );
		result.notes.push( ...arrowRow.notes );
		// A slider moves on by the cards the draft's own arrow press does, per device (lib/fill-slider-step.mjs).
		const sliderStep = await sliderStepWrites( { cache: readCache, nodes, flat, refOf, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, log } );
		result.writes.push( ...sliderStep.writes );
		// A slider that shows one card at a time, whose draft cards differ in height, lets each keep its own (lib/fill-slider-card-heights.mjs).
		const cardHeights = await sliderCardHeightWrites( { cache: readCache, nodes, flat, refOf, thresholds: draftThresholds( buildDir ), declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), read: { url: readUrl, open: o.open || null, external: !! o.external, mirror: o.mirror || {}, branches: branchesShown( inventory ), headless: o.headless ?? true }, log } );
		result.writes.push( ...cardHeights.writes );
		result.notes.push( ...cardHeights.notes );
		const arrowIcons = arrowIconWrites( { nodes, flat, refOf, reads, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ), defaultOf: ( b, a ) => {
			const row = db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a );
			try {
				return row ? JSON.parse( row.default_value ) : undefined;
			} catch {
				return undefined;
			}
		} } );
		result.writes.push( ...arrowIcons.writes );
		result.notes.push( ...arrowIcons.notes );
		// A worded link the draft draws with no height floor saves none (lib/fill-link-attrs.mjs).
		const linkFloors = linkFloorWrites( { nodes, flat, refOf, reads } );
		result.writes.push( ...linkFloors.writes );
		// A drawn glyph's line width (a menu caret's, the cart close icon's) in the pixels it paints at, from the draft glyph's stroke and its svg's scale (lib/fill-caret-stroke.mjs).
		const caretStroke = caretStrokeWrites( { nodes, flat, refOf, reads, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } );
		result.writes.push( ...caretStroke.writes );
		result.notes.push( ...caretStroke.notes );
		// A mark the draft draws or types beside a row's words: its size, line, colour and the row height it holds (lib/fill-glyph-mark.mjs).
		const glyphMark = glyphMarkWrites( { nodes, flat, refOf, reads, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } );
		result.writes.push( ...glyphMark.writes );
		result.notes.push( ...glyphMark.notes );
		// The render's resting turn of an element (a still tilt, a tilt the draft sets by a template value) is its motion target's
		// hover state restRotate, with the pivot as restOrigin, a repeated part's or a loop card's the list its copies' turns repeat
		// (lib/fill-rest-rotate.mjs); motionSettled below settles its transform row.
		const tilted = restRotateWrites( { unmapped: result.unmapped, nodes, flat, refOf, mdb: motionDb( db ), reads, schema: loadMotionSchema(), inventory } );
		result.writes.push( ...tilted.writes );
		result.notes.push( ...tilted.notes );
		result.settled.push( ...passSettled( result.unmapped, tilted.unmapped, 'motion', tilted.answered ) );
		result.unmapped = tilted.unmapped;
		// An entrance that lands on the resting turn is written relative to it, since the sheet adds the two.
		const overRest = entranceOverRest( { nodes, flat, refOf, writes: [ ...motion.writes, ...tilted.writes ], schema: loadMotionSchema() } );
		result.writes.push( ...overRest.writes );
		result.notes.push( ...overRest.notes );
		// The resting timing and rest-length rows a motion part's written hover state holds (lib/fill-motion-settle.mjs).
		const moved = motionSettled( { unmapped: result.unmapped, writes: [ ...motion.writes, ...tilted.writes ], nodes, flat, refOf, mdb: motionDb( db ), db, calFor, reads, rawSnapshot } );
		result.settled.push( ...passSettled( result.unmapped, moved.unmapped, 'motion', moved.answered ) );
		// A pure resting turn a motion target could hold that is still raised with no reason given stops Fill once its outputs are written.
		const unplaced = restTurnsUnplaced( { unmapped: moved.unmapped, noted: tilted.noted, nodes, flat, refOf, mdb: motionDb( db ), reads } );
		// A layer's turn the hover state's resting pose does not hold is written as the layer's rotation (lib/fill-layer-rotation.mjs).
		const turned = layerRotationWrites( { nodes, flat, refOf, reads, db, unmapped: moved.unmapped, motionWrites: motion.writes } );
		result.writes.push( ...turned.writes );
		result.settled.push( ...passSettled( moved.unmapped, turned.unmapped, 'layer-rotation', turned.answered ) );
		// A part's fixed width no width setting holds is written as the part's hover state resting width (lib/fill-rest-width.mjs).
		const rested = restWidthWrites( { unmapped: turned.unmapped, nodes, flat, refOf, mdb: motionDb( db ), db, calFor, schema: loadMotionSchema(), reads } );
		result.writes.push( ...rested.writes );
		result.settled.push( ...passSettled( turned.unmapped, rested.unmapped, 'rest-width', rested.answered ) );
		moved.unmapped = rested.unmapped;
		result.unmapped = moved.unmapped;
		// A resting timing the stylesheet shows (settled equal) on an element the written layer times is judged by the layer.
		const rejudged = motionRejudged( { settled: result.settled, writes: motion.writes, nodes, flat, refOf, mdb: motionDb( db ), db, calFor, rawSnapshot } );
		result.settled = rejudged.settled;
		result.unmapped.push( ...rejudged.unmapped );
		result.handover.push( ...motion.handover );
		// R2: where a button's painted preset holds the draft's hover transform, the instance motion leaves its transform channels.
		const lift = dropPresetMotion( { lifted: presets.lifted, liftOff: presets.liftOff, flat, writes: result.writes } );
		result.writes = lift.writes;
		// An entrance the site reveal default already gives a page or post block is not saved (lib/fill-entrance-default.mjs).
		const given = dropDefaultEntrances( { tree, writes: result.writes, rawSnapshot, content: /^trees\/(?:page|post)\//.test( entry.tree ?? '' ), defaultsOf: blockSchema, refOf } );
		result.writes = given.writes;
		result.notes.push( ...given.notes );
		result.notes.push( ...lift.notes );
		// The resting transition-property and transition-behavior reads: settled where live transitions the draft's properties, else raised.
		const lists = transitionListOutcomes( { nodes, flat, refOf, reads, writes: result.writes, mdb: motionDb( db ), db, calFor } );
		result.settled.push( ...lists.settled );
		result.unmapped.push( ...lists.unmapped );
		result.notes.push( ...motion.notes.map( ( x ) => `${ x.node } ${ x.block }${ x.slot ? ` (${ x.slot })` : '' }: ${ x.text }` ) );
		// The site-wide options the draft's behaviours set (the route fade): `sgs_motion_settings` keys, merged over what the site holds when site-build applies them.
		// The part-look mode rules that set a site-wide option (the order number prefix) join them: one option is written as the object, several as a list.
		const siteOptionList = [ ...( motion.site.length ? [ { option: 'sgs_motion_settings', records: motion.site.map( ( s ) => s.record ), value: Object.assign( {}, ...motion.site.map( ( s ) => s.settings ) ) } ] : [] ), ...siteOptionsOf( partModes.siteOptions ) ];
		const siteOptions = siteOptionList.length ? ( 1 === siteOptionList.length ? siteOptionList[ 0 ] : siteOptionList ) : null;
		// FR-48-41: the written settings that one {{ }} style binding feeds on two or more elements, grouped (binding-groups.json);
		// the bindings are read from the fact record's holes; none when intake has not run.
		const bound = groupBindings( { facts, nodes, writes: result.writes, rootComponent: intakeParts.rootComponent } );
		bound.skipped && console.warn( noFactsWarning( path.relative( repo, factsFile( repo, o.client ) ).split( path.sep ).join( '/' ) ) );
		result.notes.push( ...bound.groups.map( ( g ) => `binding ${ g.binding } sets ${ g.attr } to ${ JSON.stringify( g.value ) } on ${ g.members.length } elements in ${ g.sections } sections: one shared setting` ), ...bound.split.map( ( x ) => `binding ${ x.binding } sets ${ x.attr } to ${ x.values.length } different values: not grouped` ) );
		// Rows the element already renders (lib/fill-held.mjs) leave UNMAPPED and are listed under their reason in the report.
		Object.assign( result, result.settleHeld( result ) );
		// FR-48-109: what every pass left that no setting can hold is written as scoped Custom CSS on its block, listed rule by
		// rule, and each distinct block, part and property is a gap row for the framework (lib/fill-residual-css.mjs).
		// A root row refused for a setting on another part, whose draft element a part of the block shares and no setting of that part paints, is the part's (lib/fill-twin-reaim.mjs).
		result.unmapped = twinReaim( { unmapped: result.unmapped, nodes, flat, refOf, calFor: nodeCal } ).unmapped;
		// A marquee's frame clip and end fade are the running marquee's to hold, never Custom CSS (lib/fill-marquee-frame.mjs).
		const marquee = marqueeFrame( { nodes, flat, refOf, unmapped: result.unmapped } );
		( result.settled ??= [] ).push( ...passSettled( result.unmapped, marquee.unmapped, 'marquee-frame', marquee.answered ) );
		result.writes.push( ...marquee.writes );
		result.notes.push( ...marquee.notes );
		result.unmapped = marquee.unmapped;
		const floored = floorHeld( { unmapped: result.unmapped, nodes, flat, refOf, floors: glyphMark.floors } );
		( result.settled ??= [] ).push( ...passSettled( result.unmapped, floored.unmapped, 'held-by-setting', floored.answered ) );
		result.unmapped = floored.unmapped;
		// What an agreed difference covers is written by no pass (lib/fill-rulings.mjs); each is a `held` row of the report.
		const open = unruledRows( { rows: result.unmapped, entries: divergenceLedger.entries() } );
		( result.held ??= [] ).push( ...open.held );
		// A part the draft pushes along its column with automatic space keeps the push (lib/fill-auto-centre.mjs::columnPushes).
		const pushes = columnPushes( { nodes, flat, refOf, settled: result.settled, unmapped: open.rows, calFor: nodeCal } );
		result.settled.push( ...passSettled( open.rows, pushes.unmapped, 'column-push', pushes.answered ) );
		result.notes.push( ...pushes.notes );
		const residual = residualCssWrites( { nodes, flat, refOf, reads, db, unmapped: pushes.unmapped, writes: result.writes, calFor: nodeCal, snapshot, scope: o.surface, entries: divergenceLedger.entries(), facts, rootComponent: intakeParts.rootComponent, opened: !! opener?.state } );
		divergenceLedger.add( residual.ledger );
		const dropped = divergenceLedger.finish();
		dropped && log( `divergence ledger: ${ dropped } earlier entry(ies) of this surface no longer hold and are removed` );
		result.writes.push( ...residual.writes );
		result.settled.push( ...passSettled( result.unmapped, residual.unmapped, PASS_RESIDUAL, residual.answered ) );
		result.unmapped = residual.unmapped;
		result.notes.push( ...residual.notes );
		result.customCssGaps = [ ...( result.customCssGaps || [] ), ...residual.gaps ];
		result.residualCss = { rules: residual.rules, refused: residual.refused, classes: residual.classes, causes: residual.causes, bytes: residual.bytes, gaps: residual.backlog };
		// The looks of the parts a block prints itself that no setting holds (an account's order page), on the part's own class
		// (lib/fill-part-css.mjs), and the signed-in width of a page whose signed-out view is narrower (lib/fill-signed-in-width.mjs).
		const signedWidth = signedInWidthWrites( { signedIn: partModes.signedIn, signedOut: partModes.signedOut, nodes, flat, refOf } );
		const unruled = unruledLooks( { looks: partModes.cssLooks.filter( ( l ) => ! partHover.taken.has( l ) ), layouts: partModes.layouts, db, entries: divergenceLedger.entries() } );
		result.held.push( ...unruled.held );
		const partCss = partCssWrites( { looks: unruled.looks, apart: new Set( swatchChipsOf( tree ) ), calOf: calFor, layouts: [ ...unruled.layouts, ...pushes.layouts ], statuses: partModes.statuses, draws, nodes, flat, refOf, reads, db, snapshot, settled: result.settled, unmapped: result.unmapped, cap: PAGE_CAP_BYTES - residual.bytes - Buffer.byteLength( signedWidth.gaps.map( ( g ) => g.css ).join( '' ) ) } );
		result.writes.push( ...partCss.writes, ...signedWidth.writes );
		result.settled.push( ...passSettled( result.unmapped, partCss.unmapped, PASS_PART_CSS, partCss.answered ) );
		result.unmapped = partCss.unmapped;
		const laid = layoutHeld( result.unmapped, { nodes, flat, refOf, widths: READ_WIDTHS } );
		result.settled.push( ...passSettled( result.unmapped, laid.unmapped, 'held-by-setting', laid.answered ) );
		result.unmapped = laid.unmapped;
		result.notes.push( ...partCss.notes, ...signedWidth.notes );
		result.customCssGaps.push( ...partCss.gaps, ...signedWidth.gaps );
		// A part the draft writes as one running line of words, which the block prints as a wrapping row (lib/fill-running-line.mjs).
		result.writes.push( ...runningLineWrites( { nodes, flat, refOf, reads, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } ).writes );
		// The colour of a box of words no calibrated element stands for, from the block's ink rules (lib/fill-part-ink.mjs).
		const ink = partInkWrites( { nodes, flat, refOf, reads, unmapped: result.unmapped, snapshot, declares: ( b, a ) => !! db.prepare( 'SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( b, a ) } );
		result.writes.push( ...ink.writes );
		result.settled.push( ...passSettled( result.unmapped, ink.unmapped, PASS_PART_INK, ink.answered ) );
		result.unmapped = ink.unmapped;
		// A grid node's explicit tracks follow what the clone puts in them once cells were dissolved (lib/fill-grid-tracks.mjs).
		const grids = inventory ? gridTrackWrites( { nodes, flat, refOf, m: inventoryModel( inventory ), writes: result.writes, reads } ) : null;
		grids && ( result.writes.push( ...grids.writes ), result.unmapped.push( ...grids.unmapped ), result.notes.push( ...grids.notes ) );
		// R7: a declared read that failed is an UNMAPPED row with its reason, never only a log line.
		result.unmapped.push( ...readFailureRows( { reads, nodes, flat, refOf } ) );
		// Image placeholders the draft shows empty: listed, never given a picture.
		result.emptyPictures = emptyPictureRows( { reads, nodes, flat, refOf } );
		// A slot the draft leaves empty draws the block's no-photo tile where the block holds the empty-state atom (lib/fill-empty-slot.mjs).
		const emptySlots = emptySlotWrites( { reads, nodes, flat, refOf, db } );
		result.writes.push( ...emptySlots.writes );
		result.notes.push( ...emptySlots.notes );
		// A tier at a width the opened surface does not render at is no draft value: it is dropped, so that width inherits (lib/fill-unrendered-tiers.mjs).
		const unrendered = opener ? dropUnrendered( { rendered: reads.opener?.widths || {}, writes: result.writes, flat } ) : null;
		unrendered && result.notes.push( ...unrendered.notes );
		// Every pass's writes, asked again with the part each setting paints: a ruled one goes back to what the block held.
		const agreed = heldWrites( { writes: result.writes, flat, refOf, db, entries: divergenceLedger.entries() } );
		result.writes = agreed.writes;
		result.held.push( ...agreed.held );
		// FR-48-8: every written style value against what the draft's code declares, at each read width.
		// A state write is judged by the state check (lib/state-check.mjs), never against the resting read.
		result.confirm = confirmRecords( { writes: confirmable( result.writes ).filter( ( w ) => ! [ 'motion', 'width-gate', 'preset', 'width-ladder', 'dimension', 'part-margin', 'layer-rotation', 'grid-tracks', 'centred-line', PASS_FILTER_BAND, EMPTY_SLOT, PASS_LIST_GAP, PASS_RESIDUAL, PASS_PART_CSS, PASS_PART_INK, PASS_SIGNED_IN, PASS_STRIP_CARD, PASS_PIN_STAGE ].includes( w.how ) && ! w.state ), nodes, reads, defects: defectIndex( intakeParts.draftDefects ), rootComponent: intakeParts.rootComponent, calFor, settled: result.settled } );
		// FR-48-8: a declaration that asks the device safe-area inset is named once per element and property.
		result.notes.push( ...[ ...new Set( result.confirm.filter( ( r ) => r.safeArea ).map( ( r ) => `${ r.node } ${ r.block } ${ r.property }: ${ r.safeArea.note }` ) ) ] );
		result.confirm.push( ...imageRecords( { images: result.images } ) );
		// A value part-look read that neither reader kept stops Fill once its outputs are written.
		const lost = [ ...partModes.lost, ...unansweredByFill( { kept: partModes.kept, writes: result.writes, rows: [ ...result.settled, ...result.unmapped, ...( result.alreadyHeld || [] ), ...( result.held || [] ), ...states.ledger, ...states.held ], calOf: calFor } ) ];
		result.partLook = { kept: partModes.kept, lost };
		result.layoutGaps = partModes.layoutGaps;
		const divergences = fs.existsSync( ledgerFile ) ? path.relative( outDir, ledgerFile ).split( path.sep ).join( '/' ) : null;
		const cfg = walkerConfigs( { surface: o.surface, nodes, tree, inventory, draftUrl: readUrl, liveUrl: o.liveUrl, open: o.open || null, opener: walkOpener, notApplicable: notOffered, divergences, state: Object.keys( entry.states || {} )[ 0 ] || 'opening', walk, prime: o.livePrime || null, writes: result.writes, settled: result.settled || [], calFor: nodeCal, linePitches: result.linePitches } );
		const put = ( name, text ) => fs.writeFileSync( path.join( outDir, name ), text );
		writeOrigin( result.writes, result.echoes );
		// A list host's new children join the tree last: every pass above reads the tree by its skeleton's node indices.
		applyChildren( flat, listed.children );
		// What the client has ruled a setting to be (lib/fill-rulings.mjs), on the finished tree; the report is written after it.
		result.held.push( ...ruledSettings( { tree, surface: o.surface, entries: divergenceLedger.entries() } ) );
		const report = fillReport( { client: o.client, surface: o.surface, draft: o.draftDir ? `${ o.draftDir } (served locally)` : url, nodes: nodes.length, targets: nodes.reduce( ( t, n ) => t + n.targets.length, 0 ), ...result, steps, entrances, snapshotPatch: { file: patchFile, entries: states.patchEntries }, sweepSkipped: false === o.sweep, missingPaint, derivedRecords: derivedBlocks( treeBlocks( skeleton ), calFor ) } );
		put( 'filled.tree.json', `${ JSON.stringify( tree, null, 2 ) }\n` );
		put( HOST_FILE, `${ JSON.stringify( { menus: result.hostPaint || [] }, null, 2 ) }\n` );
		siteOptions && put( 'site-options.json', `${ JSON.stringify( siteOptions, null, 2 ) }\n` );
		put( 'fill-report.md', report.markdown );
		put( 'fill-report.json', JSON.stringify( report.json, null, 1 ) );
		if ( patchFile ) {
			put( patchFile, `${ JSON.stringify( states.patch, null, 2 ) }
` );
		}
		put( 'unmapped.json', JSON.stringify( unmappedList( result.unmapped ), null, 1 ) );
		opener && put( 'opener.json', `${ JSON.stringify( { surface: o.surface, id: opener.id, component: opener.component, route: opener.route, state: opener.state, keys: opener.keys, dropped: opener.dropped, expect: opener.expect, ways: opener.ways, ownBounds: opener.ownBounds, parentBounds: opener.parentBounds, opened: opener.opened, widths: reads.opener?.widths || {}, widthsOpen, notOffered, refused }, null, 1 ) }
` );
		put( 'binding-groups.json', JSON.stringify( bound, null, 1 ) );
		put( 'handover.json', JSON.stringify( result.handover, null, 1 ) );
		put( 'breakpoints.json', JSON.stringify( steps, null, 1 ) );
		// FR-48-8 (R7): the run's read set, bound to the skeleton and draft it read, so `census.mjs <run> --check` can prove
		// every declared value on a paired part ended written, held or unwritten (lib/census-reads.mjs::readSetFile).
		if ( o.draftDir ) {
			const rel = ( file ) => path.relative( repo, path.resolve( file ) );
			const inputs = inputHashes( { root: repo, skeleton: rel( o.skeleton ), draft: rel( path.join( o.draftDir, o.draftIndex || 'index.html' ) ) } );
			put( 'reads.json', JSON.stringify( readSetFile( { client: o.client, surface: o.surface, run: path.basename( outDir ), inputs, reads, nodes, refs: flat.map( ( n ) => refOf( n ) ) } ), null, 1 ) );
		}
		put( cfg.baseFile, cfg.baseText );
		put( cfg.fullFile, cfg.fullText );
		// The run ledger (--run-ledger, lib/run-ledger.mjs): what Fill did with each draft look, appended after every output above.
		o.runLedger && openRunLedger( o.runLedger ).append( fillRunRows( { surface: o.surface, run: path.basename( outDir ), nodes, flat, refOf, reads, report: report.json, inventory, stateLedger: states.ledger } ) );
		if ( unplaced.length ) {
			throw new Error( unplacedMessage( o.surface, unplaced ) );
		}
		if ( lost.length ) {
			throw new Error( lostMessage( o.surface, lost ) );
		}
		// A part-look reading of the draft that failed left settings undecided: the outputs stay to look at, under the mark that keeps later stages
		// off them.
		stopOnUnread( { surface: o.surface, unread: partModes.unread, mark: ( why ) => markFill( outDir, why ) } );
		clearFill( outDir );
		log( laps.lines() );
		return { ...report.json, outDir, tree };
	} finally {
		await served?.close();
	}
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	const argv = process.argv.slice( 2 );
	const flag = ( n ) => ( argv.includes( n ) ? argv[ argv.indexOf( n ) + 1 ] : null );
	try {
		if ( flag( '--serve' ) ) {
			const s = await serveDraft( flag( '--serve' ), { index: flag( '--draft-index' ) } );
			console.log( `serving ${ flag( '--serve' ) } at ${ s.url } (Ctrl-C to stop)` );
			const pageProblem = draftPageProblem( flag( '--serve' ), flag( '--draft-index' ) );
			pageProblem && console.log( `warning: ${ pageProblem }; a reader opening ${ s.url } (SGS_DRAFT_URL) matches nothing` );
			process.on( 'SIGINT', () => s.close().then( () => process.exit( 0 ) ) );
		} else {
			const r = await fillSurface( {
				client: flag( '--client' ), surface: flag( '--surface' ), skeleton: flag( '--skeleton' ), draftUrl: flag( '--draft-url' ), draftDir: flag( '--draft-dir' ), draftIndex: flag( '--draft-index' ),
				liveUrl: flag( '--live-url' ), livePrime: flag( '--live-prime' ) ? JSON.parse( flag( '--live-prime' ) ) : null, site: flag( '--site' ), out: flag( '--out' ), open: flag( '--open' ), cache: flag( '--cache' ), sweep: ! argv.includes( '--no-sweep' ), headless: ! argv.includes( '--headed' ), external: argv.includes( '--allow-external' ), mirror: parseMirrors( argv ), allowMissingPaint: allowMissingPaintArg( argv ), runLedger: flag( '--run-ledger' ), rerunReads: argv.includes( '--rerun-reads' ),
				log: ( m ) => console.log( m ),
			} );
			console.log( `fill ${ r.surface }: ${ r.counts.writes } settings written, ${ r.counts.unmapped } UNMAPPED, ${ r.counts.handover } handover, ${ r.counts.fluid } fluid, ${ r.counts.breakpointSteps } breakpoint steps. Report: ${ path.join( r.outDir, 'fill-report.md' ) }${ partLookRefusals( r.notes ).length ? ` PART-LOOK DRAFT READ REFUSED (${ partLookRefusals( r.notes ).length }): ${ partLookRefusals( r.notes ).join( '; ' ) }` : '' }` );
		}
	} catch ( e ) {
		// The stack goes to the log; the message stays the last line, which site-run reports.
		console.error( e.stack || e );
		console.error( e.message );
		process.exit( 2 );
	}
}
