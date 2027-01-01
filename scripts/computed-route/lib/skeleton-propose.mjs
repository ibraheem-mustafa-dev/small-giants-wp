// Skeleton writer step 2 (Spec 48 §3.4): the inventory (lib/skeleton-inventory.mjs) to a Fill skeleton and a proposal.
// Blocks come from lib/skeleton-classify.mjs (database evidence and the standing decisions); this file shapes them into
// nodes: units of siblings that are ONE block (a stacked run of text links is one list; a typed brand name is the logo),
// each node's content attributes, its exact draft link (a tpl finder, R-47-4) and the proposal row the review shows.
// A skeleton holds no style value (R-47-10): only content, identity and structure settings.
// The writer's closures live in the modules it shares one context (`ctx`) with: the row book and the subtrees a block draws
// (lib/skeleton-write-record.mjs), the units and their nodes (lib/skeleton-write-units.mjs), one element's settings
// (lib/skeleton-write-content.mjs) and the header and footer rows (lib/skeleton-write-slots.mjs); this file builds the
// tree from them and assembles the proposal.
import { drawerSlot } from './skeleton-drawer-slot.mjs';
import { skeletonProblems, expandSiteInfoRows, dropRefusedLayers, REVEAL_IMAGE_SLOT, ITEM_SLOT } from './fill-skeleton.mjs';
import { lintSkeleton, decidePaintingSettings } from '../lint.mjs';
import { decideHostSettings } from './skeleton-panel-rules.mjs';
import { inventoryModel } from './skeleton-model.mjs';
import { listArrangement, keptLayout } from './skeleton-arrangement.mjs';
import { makeClassifier, overrideFor, W } from './skeleton-classify.mjs';
import { shownAt } from './fill-width-gate.mjs';
import { blockMediaSlots } from './media/slots.mjs';
import { itemSource } from './media/write.mjs';
import { collapsePoint, childSlots, unitSlots, trailSlots, cardPicture } from './skeleton-child-slots.mjs';
import { itemFieldSlots } from './skeleton-item-field-slots.mjs';
import { pinnedTracks, panelRowFor, trackReads, stripElements, stripHints } from './skeleton-pinned-track.mjs';
import { peekReveals } from './skeleton-peek-layer.mjs';
import { currentSlide, absorbDecidedRemovals, controlSlots, readByState, slideParts, avatarBadge, cardSlot } from './skeleton-current-slide.mjs';
import { attrsFor, paintsCss } from './db.mjs';
import { hoursParts, usualCells } from './skeleton-hours-parts.mjs';
import { hoursRowSeparator, hoursTodayLook } from './skeleton-hours-layout.mjs';
import { wrapperLinkSlot } from './skeleton-wrapper-link-slot.mjs';
import { mediaSelfSlot, partSlots, placePart, codeItemSlots, codeItemPartSlot, codeItemHolder, itemsHolder, codeIconSlots, drawnSvgParts, itemSlots, itemHolder, chipSlots, sharedBox, partElementSlots, droppedAlternative } from './skeleton-part-slots.mjs';
import { recordFor, openersFor, recordView, surfaceContext, staleInventoryProblem } from './skeleton-record.mjs';
import { formStepNodes, formStepContext } from './skeleton-form-steps.mjs';
import { logicReader } from './fill-list-content.mjs';
import { scIfFields } from './form-scif-fields.mjs';
import { megaOpenerMenus } from './skeleton-mega-opener.mjs';
import { splitMenuOf, splitSlots } from './skeleton-split-menu.mjs';
import { settingDefault, surfaceFrames, openerTargets, frameSettings, surfaceRow, surfaceOpenerControls, openerListItems, savedElements } from './skeleton-openers.mjs';
import { handoffOf } from './draft-tokens.mjs';
import { formHostNodes } from './skeleton-form-host.mjs';
import { fieldInputSlot, fieldControlSlot, formPartSlot } from './skeleton-form-slots.mjs';
import { linkedFormOf } from './skeleton-form-link.mjs';
import { anchorFormBoxes, formArrivalOf } from './skeleton-form-prefill.mjs';
import { surfaceRole, rowOfPage } from './skeleton-surface-role.mjs';
import { flowNodes, settleFlowRows, canvasSiblings } from './skeleton-choice-flow-tree.mjs';
import { detectReferences } from './references.mjs';
import { makeRecorder } from './skeleton-write-record.mjs';
import { makeUnits } from './skeleton-write-units.mjs';
import { makeContent, skeletonSettings } from './skeleton-write-content.mjs';
import { makeSlotRows } from './skeleton-write-slots.mjs';
import { siteLinkResolver } from './draft-link.mjs';
import { itemWords } from './fill-list-items.mjs';
import { noRegionProblem } from './skeleton-commerce-refusal.mjs';
import { doubleClaims } from './skeleton-double-claims.mjs';
import { readingOrderProblems } from './skeleton-reading-order.mjs';
import { DISSOLVED_LOOKS, declared as styleAttr } from './skeleton-rules.mjs';
import { conservationRows, nodesByRef, slotsOnlyNodes, hostNodeOf, paintProblems, unreadList, paintsBox, STRICT_DEFAULT } from './skeleton-paint-conservation.mjs';
import { absorbedSlots } from './skeleton-conserve-slots.mjs';
import { leadFinder } from './skeleton-drawn-lead.mjs';
import { listUnclaimed } from './skeleton-widgets.mjs';
import { pairAbsorbed, besideHost, pairingNotes, unpairedRecords, isSummaryRow, drawsSummaryPart } from './skeleton-part-pairing.mjs';
import { printedField } from './skeleton-part-content.mjs';
import { repeatedItemSlots, partCensus, surfacePairing } from './skeleton-part-census.mjs';
import { switchesFor, switchAttributes } from './skeleton-part-switch.mjs';
import { hostParts } from './skeleton-part-reads.mjs';
import { copylessKey } from './fact-key.mjs';
import { ariaStates, stateCopySlots, currentCopies } from './skeleton-state-copies.mjs';
import { removedConsumers } from './skeleton-removed-consumers.mjs';
import { currentItemGroups } from './fill-current-item.mjs';
import { modeSettingsOf, statesVocabulary } from './db.mjs';
import { escText, wordChildren } from './skeleton-inline-flow.mjs';

// A carried or decided value as text: an id as itself, a Source object as its JSON.
const shown = ( v ) => ( v && 'object' === typeof v ? JSON.stringify( v ) : String( v ) );

export const COVERAGE_WRITES = [
	'construct:dc-import',
	'construct:sc-for',
	'construct:template-element',
	'html:a',
	'html:abbr',
	'html:address',
	'html:article',
	'html:aside',
	'html:b',
	'html:bdi',
	'html:bdo',
	'html:blockquote',
	'html:br',
	'html:cite',
	'html:code',
	'html:custom-element',
	'html:data',
	'html:dd',
	'html:del',
	'html:dfn',
	'html:div',
	'html:dl',
	'html:dt',
	'html:em',
	'html:footer',
	'html:h1',
	'html:h2',
	'html:h3',
	'html:h4',
	'html:h5',
	'html:h6',
	'html:header',
	'html:hgroup',
	'html:hr',
	'html:i',
	'html:ins',
	'html:kbd',
	'html:li',
	'html:main',
	'html:mark',
	'html:nav',
	'html:ol',
	'html:p',
	'html:param',
	'html:pre',
	'html:q',
	'html:rbc',
	'html:rp',
	'html:rt',
	'html:ruby',
	'html:s',
	'html:samp',
	'html:section',
	'html:small',
	'html:span',
	'html:strong',
	'html:sub',
	'html:sup',
	'html:time',
	'html:u',
	'html:ul',
	'html:var',
	'html:wbr',
];

const count = ( list ) => list.reduce( ( a, n ) => a + 1 + count( n.innerBlocks || [] ), 0 );

// A conservation row for an element absorbed into its host block: one the block's settings do not read yet (`host-unread`), or one
// a per-site decision keeps (`class: 'site-decision'`, `was: 'host-unread'`): the block's part for it is paired the same either way.
// A row recorded as handed elsewhere (`handover`: a cursor field's layer) is not the host's.
export const absorbedIntoHost = ( x ) => ( 'host-unread' === x.class || ( 'host-unread' === x.was && 'site-decision' === x.class ) ) && !! x.host;

// The other resting settings of the part a setting paints: an arrow's slots are those of every setting of the arrow part.
const partSettingsOf = ( db, block ) => ( name ) => {
	const rows = attrsFor( db, block );
	const element = rows.find( ( x ) => x.attr_name === name )?.css_element;
	return element ? rows.filter( ( x ) => x.css_element === element && ! x.css_state ).map( ( x ) => x.attr_name ) : [];
};

// o: { inventory, facts, surface, surfaceKind, surfaceName, built (the client's own built post for this surface, from
// sites/<client>/build/skeleton/built-surfaces.json), motion (template keys whose own animation loops a translate), clientDecisions, picks ({ key: decision }), calKeys (slug ->
// calibration element keys), calSettings (slug -> the calibration's settings with their slots), states (the surface's handoff
// record states: name, how_to_reach, sc_if_tpl_ids), thresholds (the width thresholds the draft's code uses), db, openers (surface id to its surfaces.json opened_by words, read from the handoff folder when omitted), factRecord (the
// client's fact record, lib/fact-record.mjs: loaded from `facts.client` when omitted, none when the client has no record),
// formLinks (lib/skeleton-form-link.mjs::formLinksOf: the saved forms a page may link), refs (lib/references.mjs::detectReferences),
// draftLinks (lib/draft-link.mjs::draftLinksFor: the client's page map and routing that turn a draft link into a site address;
// null resolves every draft route to no address), pageMap (the page-map rows: which surface is a choice flow or a block-owned
// part, lib/skeleton-surface-role.mjs), surfaceId (the surface's surfaces.json id; the record's matching surface when omitted),
// surfaceRoute (its surfaces.json route: the page whose page-map row may hold it as a part) and saleOf (component ->
// lib/flow-product.mjs::flowSale's answer for the choice flow it draws) and animations (the intake motion inventory,
// `inventory.animations`, whose records name a pinned track's pieces: lib/skeleton-pinned-track.mjs) and singlePost (the surface is one post's page: its post list is the related list) }.
// `draftSource`: the text of the surface's draft file, for what no state at rest shows (lib/skeleton-pick-builder.mjs).
export function proposeSkeleton( { inventory, facts, surface, singlePost = false, surfaceKind = null, surfaceName = null, commerce = null, products = null, builders = null, facets = null, built = null, motion = new Set(), clientDecisions = {}, carried = null, picks = {}, calKeys = () => [], calTags = () => ( {} ), calSettings = () => ( {} ), calParts = () => null, states = [], thresholds = [], db = null, factRecord: given = undefined, openers = undefined, rootComponent = null, formLinks = [], refs = detectReferences(), draftLinks = null, pageMap = [], surfaceId = null, surfaceRoute = null, saleOf = null, strictPaint = STRICT_DEFAULT, animations = null, draftSource = null } ) {
	const m = inventoryModel( inventory );
	const { composition } = facts;
	const overrides = ( e, words ) => overrideFor( e, { clientDecisions, picks, facts, surface, words } );
	const rowOf = {};
	// The opening-hours blocks with a row of today's look: { node, row, cells } (lib/skeleton-hours-parts.mjs::usualCells).
	const hoursCells = [];
	// The fact record's reading of the template (lib/skeleton-record.mjs), and the surface it places this proposal in: its
	// parent, kind and opener from `surfaces.json`, and the records whose parent is this surface (`surfaceParts`).
	const factRecord = undefined === given ? recordFor( facts ) : given;
	const view = recordView( factRecord, { openers: openers ?? ( factRecord ? openersFor( facts ) : {} ), rootComponent } );
	const scope = factRecord ? surfaceContext( view, { kind: surfaceKind, name: surfaceName } ) : null;
	m.els.forEach( ( e ) => {
		view.checkParent( e, m.byKey[ e.parentKey ] );
		view.checkTag( e );
	} );
	const formLinkOf = linkedFormOf( { view, scope, links: formLinks, refs, els: m.els, rule: facts.decisions.rules?.formLink, m } );
	// A draft link's destination as a site address (lib/draft-link.mjs), for every writer of a link setting.
	const siteLink = siteLinkResolver( draftLinks, rootComponent, ( element, as ) => itemWords( { elements: m.els, element, as, holesOf: ( x ) => view.entry( x )?.template.holes } ) );
	// The page map's role for the surface: a choice flow, a part another row's block draws, or a part another row holds
	// (lib/skeleton-surface-role.mjs).
	const role = surfaceRole( { pageMap, id: surfaceId ?? scope?.id ?? null, kind: surfaceKind, name: surfaceName, route: surfaceRoute, m, view, postType: facts.decisions.rules?.choiceFlow?.postType } );
	const cls = makeClassifier( { m, facts, overrides, surface: { slug: surface, kind: surfaceKind, name: surfaceName, commerce, products, builders, facets, saleOf, role, pageMap, formLinks, megaOpeners: megaOpenerMenus( draftLinks?.menuItems ), splitMenu: splitMenuOf( draftLinks?.menuItems ), draftSource }, motion, view, scope, formLinkOf, siteLink, blockOfKey: ( k ) => rowOf[ k ]?.block ?? null, unwrapReads: ( e, r, at ) => w.unwrapReads( e, r, at ), absorbInto: ( e, looks ) => w.absorbInto( e, looks ), wordRuns: ( e, boundary ) => w.wordRuns( e, boundary ), settingText: ( ...a ) => w.settingText( ...a ), oneLook: ( e ) => w.oneLook( e ), overlayInto: ( e ) => w.overlayInto( e ) } );
	const R = facts.decisions.rules || {};
	const rows = [];
	const finder = ( e ) => m.tplFinder( e );
	// The top of the tree an element sits in: the surface root, or the root of a header strip read beside it (parentKey null).
	const rootOf = ( e ) => {
		let t = e;
		while ( m.byKey[ t.parentKey ] ) {
			t = m.byKey[ t.parentKey ];
		}
		return t;
	};
	const base = ( e, name, attributes ) => ( { name, attributes, draftRef: finder( e ), draftFingerprint: m.fingerprint( e ), innerBlocks: [] } );
	// The writer's shared context: the facts it reads, the books it fills (rows, width variants, carry and strip problems, the
	// block nodes by element key, the part elements waiting for their node, the built blocks whose children are being built
	// innermost last) and `w`, which holds the writer's functions once each module has made them.
	const w = {};
	const ctx = {
		m, facts, cls, R, view, overrides, base, finder, rootOf, inventory, carried, draftLinks, animations, factRecord, surfaceKind, surfaceId: surfaceId ?? scope?.id ?? null, calSettings, calParts, db, rows, rowOf, w, siteLink,
		widthAlternatives: [], variantsOf: new Map(), railIds: null, carryProblems: [], slotProblems: [], wordProblems: [], nodeOfKey: {}, partPending: [], framePending: [], hosts: [], stripRoots: [],
	};
	const { widthAlternatives, carryProblems, slotProblems, wordProblems, nodeOfKey, partPending, framePending, hosts } = ctx;
	// The icon group nodes a drawer's top row builds as units (lib/skeleton-write-units.mjs::buildIcons), by the key of their first link.
	const iconNodes = new Map();
	const iconNode = ( u, node ) => ( node && iconNodes.set( u.els[ 0 ].key, node ), node );
	Object.assign( w, makeRecorder( ctx ) );
	Object.assign( w, makeUnits( ctx ) );
	Object.assign( w, makeContent( ctx ) );
	Object.assign( w, makeSlotRows( ctx ) );
	const { record, removeSubtree, absorbSubtree, absorbWidthKids, takeVariants, unitsOf, buildBrand, buildIcons, buildList, contentAttrs, carriedAttrs, wrappedBody, timeTextAttrs, buildHeaderRows, buildFooterRows, hostSlot, bandWrapper, spaceAfter } = w;
	Object.assign( w, { buildNode, buildChildren } );
	// The pinned sideways tracks the draft's scroll writer moves, and the header row beside each that the track's block draws
	// (lib/skeleton-pinned-track.mjs, `rules.pinnedPanelRow`): a row the client decided itself, or whose track is another
	// block, stays as it is. Keyed by the row's and by the track's element. Found once `w` holds the writer functions, because classifying
	// the track reaches the classifier's surface hooks, which call them.
	const tplOf = ( x ) => view.entry( x )?.template?.key ?? null;
	const pins = R.pinnedPanelRow ? pinnedTracks( { records: animations?.records || [], factRecord, rule: R.pinnedPanelRow } ) : [];
	const panelRows = new Map();
	pins.some( ( p ) => p.row ) && m.els.forEach( ( x ) => {
		const panel = panelRowFor( { e: x, plans: pins, m, tplOf } );
		panel && 'client decision' !== overrides( x, m.words( x ) )?.source && cls.classify( panel.track, null ).candidates[ 0 ]?.block === R.pinnedPanelRow.block && panelRows.set( x.key, panel );
	} );
	const panelOfTrack = new Map( [ ...panelRows.values() ].map( ( p ) => [ p.track.key, p ] ) );
	// The prompt a draft prints beside a touch strip ("Swipe through our story"): the track's hint on the widths the strip is drawn at, so it is
	// the timeline's hint for those devices and never a text block of its own (keyed by the prompt's element).
	const stripPrompts = new Map();
	panelOfTrack.forEach( ( panel ) => {
		const pin = pins.find( ( p ) => p.track === tplOf( panel.track ) );
		pin && stripHints( { panel, strips: stripElements( { pin, m, tplOf } ), own: m.shownAt( panel.track ), m } ).forEach( ( x ) => stripPrompts.set( x.key, panel ) );
	} );
	// The held stage a pinned timeline slides its track in, and the tall wrapper that is the draft's scroll distance: the block holds
	// its own stage and sets its own pin length (panelPinLength, panelPinTail), so both are unwrapped and the timeline is built where
	// they stood. A stage that holds the track, a wrapper that holds only that stage, and neither decided by the client
	// (`rules.pinnedPanelRow.unwrapStage`). Keyed by element key.
	const pinStages = new Map();
	R.pinnedPanelRow?.unwrapStage && pins.forEach( ( p ) => {
		const track = m.els.find( ( x ) => tplOf( x ) === p.track && cls.classify( x, null ).candidates[ 0 ]?.block === R.pinnedPanelRow.block );
		const stage = track ? m.els.find( ( x ) => tplOf( x ) === p.section ) : null;
		const inside = ( a, b ) => {
			for ( let up = m.byKey[ b.parentKey ]; up; up = m.byKey[ up.parentKey ] ) {
				if ( up === a ) {
					return true;
				}
			}
			return false;
		};
		if ( ! stage || ! inside( stage, track ) || 'client decision' === overrides( stage, m.words( stage ) )?.source ) {
			return;
		}
		pinStages.set( stage.key, { why: R.pinnedPanelRow.unwrapStage.stage, track: track.key, role: 'stage' } );
		const wrapper = m.byKey[ stage.parentKey ];
		// A wrapper is only the scroll distance when it paints nothing (no background, border, shadow, radius or padding) or is
		// several screens tall; a painted band of ordinary height that holds the stage is a section of its own and stays.
		const band = wrapper ? Object.keys( paintsBox( wrapper, { declared: { ...( view?.declared?.( wrapper ) ?? {} ), ...styleAttr( wrapper ) }, parent: m.byKey[ wrapper.parentKey ] ?? null, children: m.kids( wrapper ).length, uaPadding: m.uaPadding } ) ).filter( ( look ) => R.pinnedPanelRow.unwrapStage.paintLooks.includes( look ) ) : [];
		const tall = wrapper && ( m.box( wrapper )?.h ?? 0 ) >= R.pinnedPanelRow.unwrapStage.tallScreens * R.pinnedPanelRow.unwrapStage.screenPx;
		wrapper && 1 === m.blockKids( wrapper ).length && ! m.words( wrapper ) && ( ! band.length || tall ) && 'client decision' !== overrides( wrapper, '' )?.source && pinStages.set( wrapper.key, { why: R.pinnedPanelRow.unwrapStage.wrapper, track: track.key, role: 'wrapper' } );
	} );
	// The layer and ring of a pointer-tracked image reveal, by template key (lib/skeleton-peek-layer.mjs, `rules.cursorRevealLayer`): the card's cursor-field effect draws them.
	const reveals = R.cursorRevealLayer ? peekReveals( { records: animations?.records || [], factRecord } ) : new Map();
	// The layers absorbed into a card, each with the card and the layer's image: { layer, card, image: { key, id } | null }.
	const revealLayers = [];
	const revealHost = ( x, host ) => {
		for ( let up = m.byKey[ x.parentKey ]; up; up = m.byKey[ up.parentKey ] ) {
			if ( tplOf( up ) === host ) {
				return up;
			}
		}
		return null;
	};

	// A part an absorbed element stands for, once: the drawer's close is named by its top row and again by its own rule.
	const pendPart = ( p ) => partPending.some( ( q ) => q.e === p.e && q.into === p.into && q.part === p.part ) || partPending.push( p );

	// A display block (its `displayType` names Site Info kinds) shows the kind its settings name, so typed words with no kind would be
	// replaced by the block's default kind. It takes the kind the element's own words or link match, and with none the plain text
	// block draws the words, listed for Site Info.
	function shownKind( r, e ) {
		const top = r.candidates?.[ 0 ];
		const kinds = top ? ( facts.enumOf( top.block, 'displayType' ) || [] ).filter( ( k ) => facts.displayTypes.includes( k ) ) : [];
		if ( ! kinds.length || top.siteInfoKind || top.attributes?.displayType || m.blockKids( e ).length || ! m.words( e ) || [ 'remove', 'unwrap', 'absorbed' ].includes( r.action ) ) {
			return r;
		}
		const kind = [ ...cls.siteInfoKinds( e ).keys() ].find( ( k ) => kinds.includes( k ) );
		if ( kind ) {
			return { ...r, candidates: [ { ...top, siteInfoKind: kind }, ...r.candidates.slice( 1 ) ] };
		}
		const handovers = [ ...( r.handovers || ( r.handover ? [ r.handover ] : [] ) ), { owner: 'site-info', kind: 'text', detail: `"${ m.words( e ) }" matches no Site Info kind, so it is typed into a plain text block in place of ${ top.block }` } ];
		return { ...r, candidates: [ { ...top, block: facts.tagMap.p.core_block_slug }, ...r.candidates.slice( 1 ) ], handovers };
	}

	function buildNode( e, parentBlock ) {
		// The header row of a pinned track (its counter, bar and hint) is drawn by the track's block (rules.pinnedPanelRow).
		const panel = panelRows.get( e.key );
		if ( panel ) {
			const why = R.pinnedPanelRow.reason;
			record( e, { action: 'absorbed', reason: `drawn by ${ R.pinnedPanelRow.block }: ${ why }`, source: 'rule pinnedPanelRow', rule: 'pinnedPanelRow', confidence: 1, candidates: [], into: panel.track.key } );
			absorbSubtree( e, { block: R.pinnedPanelRow.block, key: panel.track.key }, why, 'pinnedPanelRow' );
			return null;
		}
		// The held stage and the tall pin wrapper of a pinned timeline are the block's own pin (rules.pinnedPanelRow.unwrapStage).
		const pinStage = pinStages.get( e.key );
		if ( pinStage ) {
			// The block holds its own stage: the stage's centring, its viewport-wide width and its overflow are the pinned timeline's own layout.
			record( e, { action: 'unwrap', rule: 'pinnedPanelRow', source: 'rule pinnedPanelRow', reason: pinStage.why, confidence: 1, candidates: [], conserve: [ { kind: 'host-layout', node: pinStage.track, looks: [ 'layout' ] }, { kind: 'host-band', node: pinStage.track, looks: [ 'width' ] } ] } );
			return buildChildren( e, parentBlock );
		}
		// The prompt beside the track's touch strip is the track's hint for the widths the strip is drawn at (rules.pinnedPanelRow).
		const prompt = 'client decision' !== overrides( e, m.words( e ) )?.source ? stripPrompts.get( e.key ) : null;
		if ( prompt ) {
			const why = R.pinnedPanelRow.reason;
			record( e, { action: 'absorbed', reason: `drawn by ${ R.pinnedPanelRow.block }: the hint it shows on the widths the swipe strip is drawn at; ${ why }`, source: 'rule pinnedPanelRow', rule: 'pinnedPanelRow', confidence: 1, candidates: [], into: prompt.track.key } );
			absorbSubtree( e, { block: R.pinnedPanelRow.block, key: prompt.track.key }, why, 'pinnedPanelRow' );
			return null;
		}
		// The layer and ring of a card's pointer-tracked image reveal are drawn by the card's cursor-field effect (rules.cursorRevealLayer).
		const reveal = reveals.get( tplOf( e ) );
		const card = reveal && 'client decision' !== overrides( e, m.words( e ) )?.source ? revealHost( e, reveal.host ) : null;
		if ( card ) {
			revealLayers.push( { layer: e, card, image: reveal.image } );
			const why = R.cursorRevealLayer.reason;
			record( e, { action: 'absorbed', reason: `drawn by the cursor field of ${ card.key }: ${ why }`, source: 'rule cursorRevealLayer', rule: 'cursorRevealLayer', confidence: 1, candidates: [], into: card.key } );
			absorbSubtree( e, { block: 'the card whose cursor field draws it', key: card.key }, why, 'cursorRevealLayer' );
			return null;
		}
		// A bare wrapper whose children are exactly one list: the list block is that wrapper (unless the client decided it, or
		// a rule makes the wrapper one block that takes its children in, such as a drawer's navigation).
		const r = shownKind( cls.classify( e, parentBlock ), e );
		const units = m.words( e ) || 'client decision' === overrides( e, '' )?.source || ( r.rule && r.absorb ) ? [] : unitsOf( e );
		if ( R.listWrapper && 1 === units.length && 'list' === units[ 0 ].type && units[ 0 ].els.length + ( units[ 0 ].heading ? 1 : 0 ) === m.blockKids( e ).length ) {
			record( e, { action: 'unwrap', rule: 'listWrapper', source: 'rule listWrapper', reason: R.listWrapper.reason, confidence: 1, candidates: [] } );
			return [ buildList( units[ 0 ].els, e, units[ 0 ].rows, units[ 0 ].heading ) ];
		}
		if ( 'remove' === r.action ) {
			record( e, r );
			// A removed element whose look its host draws (an edge strip that is the host's border) hands the host its settings.
			r.decided && hostSlot( e, r );
			removeSubtree( e, `inside a removed element (${ e.key })` );
			return null;
		}
		if ( 'unwrap' === r.action ) {
			const row = record( e, r );
			hostSlot( e, r );
			// A frame that is the root box of the block built from its one child (`rootOf`: a marquee's clipping frame) is that
			// block's draft element, never a band wrapper of the block around it.
			r.overlay || r.rootOf || spaceAfter( e );
			const built = buildChildren( e, parentBlock );
			// Only a box that holds one of the block's inner blocks is the holder of its content: a picture's own box, taken in
			// whole by the block around it, is not, and keeps what the draft does to it (its scroll effect).
			r.overlay || r.rootOf || ( built?.length && bandWrapper( e ) );
			const framed = r.rootOf ? ( built || [] ).find( ( n ) => n?.draftRef && JSON.stringify( n.draftRef ) === JSON.stringify( finder( m.byKey[ r.rootOf ] ) ) ) : null;
			framed && Object.assign( framed, { draftRef: finder( e ), draftFingerprint: m.fingerprint( e ) } );
			const link = wrapperLinkSlot( { rule: R[ r.rule ], e, built, calSettings, finder, expected: [].concat( r.conserve || [] ).filter( ( x ) => 'link-slot' === x?.kind ) } );
			link.notes.length && row && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...link.notes ] );
			return built;
		}
		if ( 'absorbed' === r.action ) {
			record( e, r );
			absorbSubtree( e, { block: 'the element before it', key: r.into }, r.reason, r.rule, null, null, r.keep ?? [] );
			// An absorbed element that is one of the absorbing block's own parts (the drawer's opener, the navigation's burger)
			// becomes the node's slot for that part once the block's node exists.
			// A rule that absorbs a holder of several parts (the drawer's top row) names each part and the roles the draft does not draw
			// (`parts`, `absentParts`): the holder's part reads its sub-parts at those elements, never at whichever child comes first.
			if ( r.parts ) {
				const roles = [ ...r.parts.slice( 1 ).map( ( x ) => ( { part: x.part, element: m.byKey[ x.key ] } ) ), ...( r.absentParts || [] ).map( ( part ) => ( { part, element: null } ) ) ];
				r.parts.forEach( ( x, i ) => pendPart( { e: m.byKey[ x.key ], into: r.into, part: x.part, named: 0 === i ? roles : undefined, ...( x.picture ? { picture: m.byKey[ x.picture ] } : {} ) } ) );
			} else {
				R[ r.rule ]?.part && pendPart( { e, into: r.into, part: R[ r.rule ].part } );
			}
			// A child the rule keeps (`keep`: the drawer's top-row wrapper of icons beside the close) is no part of the absorbing
			// block: its wrapper is unwrapped and what it holds is built in the absorbing row's place.
			return ( r.keep ?? [] ).flatMap( ( key ) => {
				const run = m.byKey[ key ];
				record( run, { action: 'unwrap', rule: r.rule, source: `rule ${ r.rule }`, reason: `the wrapper of the icon run beside the drawer's own close: ${ R[ r.rule ].reason }`, confidence: 1, candidates: [] } );
				return buildChildren( run, parentBlock );
			} );
		}
		const top = r.candidates[ 0 ];
		if ( ! top ) {
			record( e, { ...r, action: 'unresolved', reason: 'no block fits this element: decide it with skeleton.mjs decide', confidence: 0 } );
			return null;
		}
		const block = top.block;
		// A rule's attributes are the block's settings; a block that draws its children takes no words from them.
		const drawn = m.blockKids( e ).length ? ( r.absorb ? `rule ${ r.rule }` : cls.drawsChildren( block ) ) : null;
		// A rule that sets a display type (a business detail) carries the block's settings itself: no generic text attribute. A
		// verdict whose words are the element's own beside a child the block draws (a label's leading dot: `wordsOwn`) keeps them.
		// A verdict that is the element's own words drawn by the block (`drawsWords`: a lone label that is a trust bar's item) takes no generic text setting and builds no body block for them.
		const own = r.rule && ! r.wordsOwn && ( drawn || r.drawsWords || top.attributes?.displayType );
		const { a, handover, formats = [] } = own ? { a: {}, handover: [] } : contentAttrs( block, e, top );
		// A navigation block's collapse point is the width the draft shows its navigation at; a menu's far half, which has no nav of
		// its own, takes the width its links are shown at.
		const collapseAttr = 'nav' === e.tag || r.split ? R.navigation?.collapseAttribute?.[ block ] : null;
		const collapse = collapseAttr ? collapsePoint( { e, states, thresholds, links: 'nav' === e.tag ? m.kids( e ) : [ e ], shownAt: ( x ) => shownAt( factRecord, view.entry( x )?.template.key )?.shown ?? null } ) : null;
		// An id the build holds (lib/skeleton-carried.mjs) wins over a decision's own value for the setting; a differing
		// decision value is never applied and the row's stale note reports it. A carry the build could not make is reported.
		const { attrs: carry, said, missing } = carriedAttrs( block, e, top );
		carryProblems.push( ...missing );
		// How the draft lays out the units the block draws (a timeline's entries in one row): the block's own setting, under the decision's.
		const pictureIn = ( x ) => /^(image-slot|img|picture)$/.test( x.tag ) || m.blockKids( x ).some( pictureIn );
		const arranged = listArrangement( { rule: R.listArrangement, block, items: m.blockKids( e ), box: m.box, parts: m.blockKids, pictureIn } );
		Object.assign( a, arranged, carry, null != collapse?.value ? { [ collapseAttr ]: collapse.value } : {}, top.attributes || {}, carry );
		const clash = Object.keys( carry ).filter( ( k ) => undefined !== top.attributes?.[ k ] && shown( top.attributes[ k ] ) !== shown( carry[ k ] ) );
		r.handovers ? handover.push( ...r.handovers ) : r.handover && handover.push( r.handover );
		const node = base( e, block, a );
		// A half of a menu drawn in two halves reads its outer element and bar at its own element (lib/skeleton-split-menu.mjs):
		// the far side's half, which has none, at the group holding its links (as its slots only, below).
		const splitAt = r.split ? m.byKey[ r.split.readAt ] : null;
		splitAt && splitAt !== e && Object.assign( node, { draftRef: finder( splitAt ), draftFingerprint: m.fingerprint( splitAt ) } );
		// A linked form reads nothing from the draft: the saved form's own surface holds its look (Spec 48 §2). Nor does a
		// commerce region's WooCommerce piece, which draws the region from WooCommerce; the product card inside the shop's
		// collection is read at the draft's first card, whose look it takes.
		if ( 'formLink' === r.rule || 'commerceRegion' === r.rule ) {
			delete node.draftRef;
			delete node.draftFingerprint;
		}
		// A row of chips that is the shop's category filter (rules.optionSetFilter.categoryFilter) draws that filter's own inner block.
		// The container keeps the chip row's own box (its margin, width limit and padding: it stays anchored on the chip row); the
		// wrapper inside it holds nothing to paint, and the taxonomy filter inside that reads the chip row's look.
		if ( 'optionSetFilter' === r.rule && r.inner ) {
			// A facet's filter (rules.filterRail.groups.facet) names the site's attribute id, a carried id (lib/skeleton-carried.mjs).
			const copy = ( { facet, ...n } ) => {
				const out = { name: n.name, attributes: { ...( n.attributes || {} ) }, ...( n.draftFilter ? { draftFilter: n.draftFilter } : {} ), innerBlocks: ( n.innerBlocks || [] ).map( copy ) };
				const hit = facet && carried?.attribute ? carried.attribute( facet ) : null;
				hit?.id && ( out.attributes.attributeId = hit.id );
				hit?.reason && carryProblems.push( `${ e.key }: the filter for facet ${ facet } carries no attributeId: ${ hit.reason }` );
				return out;
			};
			node.innerBlocks = r.inner.map( copy );
			r.listing && ( node.narrowsListing = r.listing );
			const filterNames = [ R.filterRail?.groups?.category?.name, R.filterRail?.groups?.facet?.name, R.filterRail?.groups?.price?.name ];
			const taxonomy = [ ...( ( n ) => { const all = ( x ) => [ x, ...x.innerBlocks.flatMap( all ) ]; return all( n ); } )( node ) ].find( ( n ) => filterNames.includes( n.name ) );
			Object.assign( taxonomy ?? node.innerBlocks[ 0 ], { draftRef: finder( e ), draftFingerprint: m.fingerprint( e ) } );
			// A row box reads the chip row's own box and the filter inside it the chips: one element, read by both on purpose.
			R.optionSetFilter?.categoryFilter?.rowBox ? ( node.draftSharedBox = true ) : [ 'draftRef', 'draftFingerprint' ].forEach( ( k ) => delete node[ k ] );
		}
		if ( 'commerceRegion' === r.rule && r.inner ) {
			const item = r.card ? m.byKey[ r.card ] : r.item ? m.byKey[ r.item ] : null;
			const copy = ( n ) => ( { name: n.name, attributes: { ...( n.attributes || {} ) }, ...( n.decided ? { decided: { ...n.decided } } : {} ), ...( n.readsItem ? { readsItem: true } : {} ), ...( n.readsRegion ? { readsRegion: true } : {} ), innerBlocks: ( n.innerBlocks || [] ).map( copy ) } );
			// The inner block the rule marks `readsItem` (the card) stands for every product the loop lists (`itemTemplate`), each drawn with the card's one set of settings
			// (`eachRecord`): Fill never takes one product's variant for it. The inner block the rule marks `readsRegion` (the
			// product list) is the grid of those cards, so it is read at the region's own element: its columns and gaps are the
			// draft's (the collection above it stays bare, lib/skeleton-commerce-region.mjs::regionRun). A mounted card's node also
			// names the cell holding it (`loopCell`), as a product tile's does.
			const read = ( { readsRegion, readsItem, ...n } ) => ( readsRegion ? { ...n, draftRef: finder( e ), draftFingerprint: m.fingerprint( e ) } : readsItem && item ? { ...n, draftRef: finder( item ), draftFingerprint: m.fingerprint( item ), ...( r.item ? { itemTemplate: true, eachRecord: true } : {} ), ...( r.card && r.item && r.item !== r.card ? { loopCell: finder( m.byKey[ r.item ] ) } : {} ) } : n );
			const mark = ( n ) => read( { ...n, innerBlocks: n.innerBlocks.map( mark ) } );
			node.innerBlocks = r.inner.map( copy ).map( mark );
		}
		// The filter rail's groups (lib/skeleton-filter-rail.mjs): a heading reads the draft's group label (`draftKey`), a line
		// of a group's own is written as every text is (`says`), and a
		// facet's filter names the site's attribute id for its slug, a carried id (lib/skeleton-carried.mjs).
		if ( 'filterRail' === r.rule && r.inner ) {
			const ids = {};
			const make = ( n ) => {
				const { draftKey, facet, says, ...rest } = n;
				const out = { ...rest, attributes: { ...( n.attributes || {} ) }, innerBlocks: ( n.innerBlocks || [] ).map( make ) };
				const at = draftKey ? m.byKey[ draftKey ] : null;
				at && Object.assign( out, { draftRef: finder( at ), draftFingerprint: m.fingerprint( at ) } );
				const text = says ? w.settingText( says, { block: n.name, attr: 'text' } ) : null;
				text && ( out.attributes.text = text.html ) && text.handover.length && ( out.handover = text.handover );
				const hit = facet && carried?.attribute ? carried.attribute( facet ) : null;
				hit?.id && ( out.attributes.attributeId = hit.id ) && ( ids[ facet ] = hit.id );
				hit?.reason && carryProblems.push( `${ e.key }: the filter for facet ${ facet } carries no attributeId: ${ hit.reason }` );
				return out;
			};
			node.innerBlocks = r.inner.map( make );
			ctx.railIds = ids;
		}
		nodeOfKey[ e.key ] = node;
		handover.length && ( node.handover = handover );
		const clashSaid = clash.map( ( k ) => `the client decision sets ${ k } ${ shown( top.attributes[ k ] ) }, which is not applied; the build carries ${ shown( carry[ k ] ) } (${ said[ k ] })` );
		const row = record( e, r, { attributes: a, ...( Object.keys( carry ).length ? { carried: said } : {} ), ...( missing.length ? { carriedMissing: missing } : {} ), ...( clash.length ? { stale: [ r.stale, ...clashSaid ].filter( Boolean ).join( '; ' ) } : {} ) } );
		const slots = {};
		// Each half's bar at its own element, and the far side's items at its first link.
		const halves = splitAt && R.splitMenu?.slots ? splitSlots( { at: splitAt, link: splitAt !== e ? e : null, finder, settings: R.splitMenu.slots, calibrated: calSettings( block, node ) } ) : null;
		halves && Object.assign( slots, halves.slots );
		// The far half's outer element is the group the group's own container reads too, so the half reads its parts only
		// (lib/fill-skeleton.mjs: draftSlotsOnly): its bar gap and items, never the group's root.
		splitAt && splitAt !== e && Object.keys( halves?.slots || {} ).length && ( delete node.draftRef, delete node.draftFingerprint, node.draftSlotsOnly = true );
		halves?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...halves.notes ] );
		// A block that draws the draft element as a part inside its own root (`rules.<rule>.pillPart`: the open-status display's pill, a child
		// of the block's root) reads the element at that part's calibrated slot and nothing at its root: the root has no element of the
		// draft's, so the pill's own look is never written on it and the block's pill is not drawn twice (lib/fill-skeleton.mjs:
		// draftSlotsOnly). A look that draws no such part, or a display that prints no pill, keeps the element as the root.
		const pillCfg = R[ r.rule ]?.pillPart;
		const pillAt = pillCfg && false !== node.attributes?.[ pillCfg.hiddenBy ] ? calKeys( block ).filter( ( k ) => k.split( ' > ' ).at( -1 ) === `.${ pillCfg.class }` ).sort( ( x, y ) => x.length - y.length )[ 0 ] : null;
		pillAt && ( slots[ pillAt ] = finder( e ), delete node.draftRef, delete node.draftFingerprint, node.draftSlotsOnly = true );
		// Elements a rule names as parts of the block it recognised (the map's address bar, rules.mapPicture.addressBar.parts).
		( r.partEls || [] ).forEach( ( [ slot, key ] ) => m.byKey[ key ] && ( slots[ slot ] = finder( m.byKey[ key ] ) ) );
		drawnSvgParts( m.kids( e ), ( k ) => m.isPart( k ) ).forEach( ( k ) => {
			const key = calKeys( block ).filter( ( c ) => new RegExp( `(^|> )svg$` ).test( c ) ).sort( ( x, y ) => x.length - y.length )[ 0 ];
			key && ( slots[ key ] = finder( k ) );
		} );
		// A draft element that is itself the media the block draws at one inner element of the same tag (an <img> the block wraps
		// in its own root, link and picture) is that element's slot too, so the image's own settings read it (lib/skeleton-part-slots.mjs::mediaSelfSlot).
		const mediaSlot = mediaSelfSlot( { tag: e.tag, tags: calTags( block ) } );
		mediaSlot && ! slots[ mediaSlot ] && ( slots[ mediaSlot ] = finder( e ) );
		// A form field's draft control is the field's input part (lib/skeleton-form-slots.mjs). A field block standing on its
		// wrapper (rules.formControl.wrapperAnchored) reads the wrapper as its root and the control at the block's control part, so the
		// control's own look is the part's, never the root's.
		const inputSlot = 'formControl' === r.rule && r.absorb ? fieldInputSlot( { db, rules: R.formControl, block, calSettings, calKeys } ) : null;
		const anchorAt = 'formControl' === r.rule && r.anchor ? m.byKey[ r.anchor ] : null;
		anchorAt && Object.assign( node, { draftRef: finder( anchorAt ), draftFingerprint: m.fingerprint( anchorAt ) } );
		const controlSlot = anchorAt ? inputSlot ?? fieldControlSlot( { block, tag: view.realTag( e ), calKeys, calTags, pathAttrs: calParts( block, node )?.pathAttrs } ) : inputSlot;
		controlSlot && ( slots[ controlSlot ] = finder( e ) );
		// A block whose children are the draft's repeated units keeps their parts' look as its own settings: a closed and an
		// open unit's row, header, icon and answer are read at the calibrated children's paths (lib/skeleton-child-slots.mjs::unitSlots).
		const unitCfg = r.units ? R[ r.rule ]?.childSlots : null;
		const us = unitCfg ? unitSlots( { cfg: unitCfg, units: r.units.units, open: r.units.open, m, finder, settings: calSettings( block, node ), revealed: inventory.revealed || [], attrs: calParts( block, node )?.pathAttrs ?? null } ) : null;
		us && Object.assign( slots, us.slots );
		us?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...us.notes ] );
		// The draft elements an accordion's own filter draws, for the surface that reads their look (lib/fill-part-look-modes.mjs).
		r.filterParts && Object.assign( node, { draftFilter: r.filterParts, draftPieceParts: r.filterReads } );
		// An option picker's chips (rules.optionSet.chipSlots): the chip part's settings are read at the draft's chips.
		const chipCfg = R.optionSet?.chipSlots;
		const chipEls = r.chips && chipCfg && db ? r.chips.map( ( k ) => m.byKey[ k ] ).filter( Boolean ) : null;
		const chipRead = chipEls ? chipSlots( { db, block, part: chipCfg.part, chips: chipEls, finder, calibrated: calSettings( block, node ) } ) : null;
		chipRead && Object.assign( slots, chipRead.slots );
		chipRead?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...chipRead.notes ] );
		// A choice field's row of options is the options' own shared box (rules.optionSetForm), whether or not words sit beside
		// them. It is read where the block's gap is calibrated.
		const rowSlot = r.optionKeys ? calSettings( block, node ).gap?.slot : null;
		const rowBox = rowSlot ? sharedBox( m, r.optionKeys.map( ( k ) => m.byKey[ k ] ).filter( Boolean ) ) : null;
		rowBox && ( slots[ rowSlot ] = finder( rowBox ) );
		// Items the draft's code builds (no stamped element): the first item's element, at its child-index path from the
		// draft element, is where the items' look is read (lib/skeleton-part-slots.mjs::codeItemSlots).
		// A block whose items are the draft element's repeated children reads the item look at its first item
		// (`rules.<rule>.itemSlots`, lib/skeleton-part-slots.mjs::itemSlots).
		// The draft element holding those items (the first item's parent, the draft element itself or an element inside it) is
		// where the block's own item container is read (lib/skeleton-part-slots.mjs::itemSlots `container`).
		const holder = r.firstItem ? itemHolder( m, m.byKey[ r.firstItem ], e ) : null;
		const codeSlots = r.codeItem ? codeItemSlots( { at: r.codeItem, settings: R[ r.rule ]?.items?.slots, calibrated: calSettings( block, node ) } ) : r.firstItem && m.byKey[ r.firstItem ] && R[ r.rule ]?.itemSlots ? itemSlots( { finder: finder( m.byKey[ r.firstItem ] ), settings: R[ r.rule ].itemSlots, calibrated: calSettings( block, node ), container: holder ? finder( holder ) : null } ) : null;
		codeSlots && Object.assign( slots, codeSlots.slots );
		// The glyph a code-built strip repeats between its items is read at the block's separator part, at the first item's glyph element.
		const separatorSlot = r.separatorAt && R[ r.rule ]?.items?.separator?.part && db ? codeItemPartSlot( { db, block, cal: { settings: calSettings( block, node ) }, part: R[ r.rule ].items.separator.part, at: r.separatorAt } ) : null;
		separatorSlot && Object.assign( slots, separatorSlot.slots );
		// A strip's items each read for whether the draft draws them at a width (lib/fill-item-gate.mjs): the item part is the one the first
		// item's calibrated slot names (`<part>:nth-of-type(1)`), each item's draft element is the target `>item:<n>`, and an item that is one of
		// several wordings of its label carries the widths its wording is drawn at (`draftItems.shown`); `draftItems.separator` is the glyph a row prints after each item.
		const itemPart = r.itemKeys?.length ? Object.keys( codeSlots?.slots || {} ).map( ( p ) => /^(\.[\w-]+):nth-of-type\(1\)$/.exec( p )?.[ 1 ] ).find( Boolean ) : null;
		if ( itemPart && r.itemKeys.every( ( k ) => m.byKey[ k ] ) ) {
			r.itemKeys.forEach( ( k, i ) => ( slots[ `${ ITEM_SLOT }${ i + 1 }` ] = finder( m.byKey[ k ] ) ) );
			const wordings = Object.fromEntries( r.itemShown.flatMap( ( w, i ) => ( w ? [ [ String( i + 1 ), w ] ] : [] ) ) );
			// The glyph a row prints after each item is the block's separator part, a sibling of the item part (`<block>__<part>`).
			const sepPart = R[ r.rule ]?.separator?.part;
			node.draftItems = { part: itemPart, ...( sepPart ? { separator: itemPart.replace( /__[\w-]+$/, `__${ sepPart }` ) } : {} ), ...( Object.keys( wordings ).length ? { shown: wordings } : {} ) };
		}
		// A first item that is also the block's text part (a strip of text links: `rules.<rule>.textItems.part`) is read at that part's
		// slots too (lib/skeleton-part-slots.mjs::partElementSlots).
		const textPart = r.itemPart && r.firstItem && m.byKey[ r.firstItem ] && db ? partElementSlots( { db, block, part: r.itemPart, finder: finder( m.byKey[ r.firstItem ] ), calibrated: calSettings( block, node ) } ) : null;
		textPart && Object.assign( slots, textPart.slots );
		textPart?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...textPart.notes ] );
		// Elements the block draws as named parts of itself (`partElements` on a verdict: a card's title and sub-line) are each read
		// at that part's slots, where a walk of the calibrated paths through the draft's own wrappers would not find them.
		for ( const p of r.partElements || [] ) {
			const read = m.byKey[ p.key ] ? partElementSlots( { db, block, part: p.part, finder: finder( m.byKey[ p.key ] ), calibrated: calSettings( block, node ) } ) : null;
			read && Object.assign( slots, read.slots );
			read?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...read.notes ] );
		}
		// The mode the rule chose from the draft (items that all hold an icon draw the bare-icon style) decides which part draws the
		// icon, so the icon's settings are read at that style's svg, never at the part another style would draw.
		// The style is the bare one (`items.icons`) or, for icons in a painted box, the circle one (`items.boxedIcons`).
		const iconSpec = r.iconMode && r.codeItem ? [ R[ r.rule ]?.items?.icons, R[ r.rule ]?.items?.boxedIcons ].find( ( x ) => x && r.iconMode[ x.setting ] === x.value ) ?? null : null;
		const iconRead = iconSpec && db ? codeIconSlots( { at: r.codeItem, settings: iconSpec.slots, calibrated: calSettings( block, node ), modeSettings: modeSettingsOf( db, block, iconSpec.value ) } ) : null;
		iconRead && Object.assign( slots, iconRead.slots );
		iconRead?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...iconRead.notes ] );
		// A block that styles one part of each entry (a timeline's year ring) reads that part at the draft element printing the
		// entry's field in the loop's first copy (`rules.itemFieldSlots`, lib/skeleton-item-field-slots.mjs).
		const fieldRead = itemFieldSlots( { rule: R.itemFieldSlots, db, block, rootKey: e.key, inventory, factRecord, rootComponent, calibrated: calSettings( block, node ), finder, byKey: m.byKey, singlePost } );
		Object.assign( slots, fieldRead.slots );
		// A setting that paints travels in the node's decided, which Fill writes (lint.mjs::lintSkeleton).
		for ( const [ k, v ] of Object.entries( fieldRead.attributes ) ) {
			paintsCss( facts.attr( block, k ) ) ? ( r.decided = { ...r.decided, [ k ]: v } ) : ( a[ k ] = v );
		}
		fieldRead.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...fieldRead.notes ] );
		// A picture-tile grid in the overlay style draws its caption (the glyph above the title) in one layer of its own: the draft's
		// element holding the title is read at the settings `rules.pictureTileGrid.captionSettings` name, at the slots calibration
		// measured them at (lib/skeleton-picture-tiles.mjs `captionAt`), and the pairing then leaves the glyph part to the glyph.
		const caption = r.captionAt && m.byKey[ r.captionAt ] && R[ r.rule ]?.captionSettings ? itemSlots( { finder: finder( m.byKey[ r.captionAt ] ), settings: R[ r.rule ].captionSettings, calibrated: calSettings( block, node ), what: 'the caption’s look' } ) : null;
		const captionTitle = caption && m.byKey[ r.captionTitleAt ] && R[ r.rule ].captionTitleSettings ? itemSlots( { finder: finder( m.byKey[ r.captionTitleAt ] ), settings: R[ r.rule ].captionTitleSettings, calibrated: calSettings( block, node ), what: 'the caption title’s look' } ) : null;
		[ caption, captionTitle ].forEach( ( c ) => c && Object.assign( slots, c.slots ) );
		[ caption, captionTitle ].forEach( ( c ) => c?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...c.notes ] ) );
		// A pinned track's block reads its header row's pieces at its own parts, takes the hint's words, and draws the touch strip
		// the draft swaps in on narrow screens as its width alternative (lib/skeleton-pinned-track.mjs).
		const pin = block === R.pinnedPanelRow?.block ? pins.find( ( p ) => p.track === tplOf( e ) ) : null;
		if ( pin ) {
			const strips = stripElements( { pin, m, tplOf } );
			// The strip draws the same entries in a loop of its own: each part the pinned form reads at its first card is read at the strip's
			// first card for the widths the strip is drawn at (lib/fill-read-alternates.mjs).
			const partsOf = ( s ) => itemFieldSlots( { rule: R.itemFieldSlots, db, block, rootKey: s.key, inventory, factRecord, rootComponent, calibrated: calSettings( block, node ), finder, byKey: m.byKey } ).slots;
			const pinRead = trackReads( { rule: R.pinnedPanelRow, db, block, e, panel: panelOfTrack.get( e.key ) ?? null, strips, m, finder, calibrated: calSettings( block, node ), own: slots, partsOf } );
			Object.assign( slots, pinRead.slots );
			Object.assign( a, pinRead.attributes );
			// The unwrapped stage's own box (its viewport-wide width and the side margins that centre it) is read for the timeline's box
			// (draftStage, lib/fill-pin-stage.mjs).
			const stageKey = [ ...pinStages ].find( ( [ , v ] ) => 'stage' === v.role && v.track === e.key )?.[ 0 ];
			stageKey && m.byKey[ stageKey ] && ( node.draftStage = finder( m.byKey[ stageKey ] ) );
			pinRead.widthAlternatives.length && ( node.widthAlternatives = pinRead.widthAlternatives );
			pinRead.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...pinRead.notes ] );
		}
		// A rule whose block is the draft control itself and draws that control as one of its own parts (`rules.<rule>.selfPart`:
		// the cart a header's basket button is, whose trigger the button is) reads the control at that part's slot.
		const self = R[ r.rule ]?.selfPart && db && ! r.action ? partSlots( { db, block, cal: { settings: calSettings( block, node ) }, part: R[ r.rule ].selfPart, opener: e, m, finder, named: r.triggerParts ? Object.entries( R[ r.rule ].selfPartRoles || {} ).map( ( [ role, part ] ) => ( { part, element: m.byKey[ [].concat( r.triggerParts[ role ] ?? [] )[ 0 ] ] ?? null } ) ) : [] } ) : null;
		self && Object.assign( slots, self.slots );
		// A glyph the draft's code draws first in the element, with no stamp of its own, is read at the layer the rule names (rules.label.leadingIcon).
		r.leadSvg && e.drawnLead && ( slots[ r.leadSvg ] = leadFinder() );
		// The wrapper framing a hero's picture is read at the split-media part's slot once the part's own element has been placed (below).
		// The trust bar's separator glyph is the draft element of the block's separator part (rules.headerStripBar.separator).
		r.separator && R[ r.rule ]?.separator?.part && m.byKey[ r.separator ] && ( row.separator = r.separator, partPending.push( { e: m.byKey[ r.separator ], into: e.key, part: R[ r.rule ].separator.part } ) );
		r.mediaFrame && R.heroInner?.part && framePending.push( { node, row, block, frame: m.byKey[ r.mediaFrame ], part: R.heroInner.part } );
		const codeNotes = [ ...( codeSlots?.notes || [] ), ...( separatorSlot?.notes || [] ), ...( self?.notes || [] ) ];
		codeNotes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...codeNotes ] );
		if ( Object.keys( slots ).length ) {
			node.draftSlots = slots;
			row.slots = slots;
		}
		// A block that holds its items in a setting has no child node for Fill to anchor its content band on: the draft element holding
		// the items (the element below the wrappers the block's element holds its items in, or the parent at a code-built item's path) is where the band is read.
		const itemsAt = drawn ? itemsHolder( m, e ) : null;
		const itemsIn = itemsAt ? finder( itemsAt ) : r.codeItem ? codeItemHolder( r.codeItem ) : null;
		itemsIn && ( node.draftItemHolder = itemsIn );
		// A setting the rule chose from the draft's structure (a word-only item style): no styling answer of Fill changes it.
		// So does any setting a rule gave the block that the database says paints CSS (a strip's layout): a skeleton's attributes hold none (lint.mjs::lintSkeleton).
		const paints = r.rule ? Object.keys( node.attributes ).filter( ( k ) => paintsCss( facts.attr( block, k ) ) ) : [];
		if ( paints.length ) {
			const { attributes } = node;
			node.attributes = Object.fromEntries( Object.entries( attributes ).filter( ( [ k ] ) => ! paints.includes( k ) ) );
			node.decided = Object.fromEntries( paints.map( ( k ) => [ k, attributes[ k ] ] ) );
		}
		r.decided && ( node.decided = { ...node.decided, ...r.decided } );
		// A block whose own alternative takes over below a site option's width (the shop's filter rail becomes the theme's drawer
		// below sgs_shop_filter_drawer_breakpoint): a node field, never a block attribute. The width gate (lib/fill-width-gate.mjs)
		// writes no hide flag on it, and the site build writes the draft's breakpoint (`value`) to the option.
		r.ownAlternativeBelow && ( node.ownAlternativeBelow = { ...r.ownAlternativeBelow } );
		// A product tile (rules.productTile) is always one tile of a loop of them (lib/skeleton-product-tile.mjs), placed as its own
		// card: `loopItem` lets Fill give it the card rules part-look reads on this page's loop (lib/fill-part-look-modes.mjs::loopCard),
		// so its pickers, badge, price note and button words follow the draft's cards. A draft key, never in the built tree.
		'productTile' === r.rule && top.product && ( node.loopItem = true );
		// It reads its look at the card the tile mounts (lib/skeleton-product-tile.mjs: `card`), the box drawing the card's border,
		// radius, shadow and tilt; the tile is the loop's cell, which only places the card in the row. A tile with no mounted card reads at itself.
		// Its row names that card (`cardAt`), so the card's absorbed elements are paired as parts of the card read there, and the node
		// names the cell (`loopCell`, a draft key), so a reveal mark or hover rule the draft puts on the cell still reaches the card.
		top.product && top.card && m.byKey[ top.card ] && ( Object.assign( node, { draftRef: finder( m.byKey[ top.card ] ), draftFingerprint: m.fingerprint( m.byKey[ top.card ] ), loopCell: finder( e ) } ), row.cardAt = top.card );
		// The open unit's paths are read in the state the fixture's current child renders at rest (lib/fill-skeleton.mjs::skeletonNodes).
		const slotStates = Object.fromEntries( Object.entries( us?.states || {} ).filter( ( [ p ] ) => node.draftSlots?.[ p ] ) );
		Object.keys( slotStates ).length && ( node.draftSlotStates = slotStates );
		// An open unit only a state shows is read with the draft in that state (lib/fill-read.mjs::readRevealed).
		const slotReveals = Object.fromEntries( Object.entries( us?.reveals || {} ).filter( ( [ p ] ) => node.draftSlots?.[ p ] ) );
		Object.keys( slotReveals ).length && ( node.draftSlotReveals = slotReveals );
		const slotGlyphs = Object.fromEntries( Object.entries( us?.glyphs || {} ).filter( ( [ p ] ) => node.draftSlots?.[ p ] ) );
		Object.keys( slotGlyphs ).length && ( node.draftSlotGlyphs = slotGlyphs );
		// An hours list is read row by row (rules.hoursRows.parts, lib/skeleton-hours-parts.mjs): the draft's usual row is the row part, the
		// one row that differs (today's) the today part, and the block's own element is the usual row, so the block root keeps what
		// the usual rows share. The words beside the times (a label before, a note after) are text blocks beside the block.
		const hoursRead = 'hoursRows' === r.rule && r.hoursRun && ! r.action ? hoursParts( { rows: r.hoursRun.map( ( k ) => m.byKey[ k ] ).filter( Boolean ), kids: ( x ) => m.blockKids( x ), cfg: R.hoursRows?.parts, calKeys: calKeys( block ), finder } ) : null;
		if ( hoursRead ) {
			Object.keys( hoursRead.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...hoursRead.slots }, row.slots = { ...row.slots, ...hoursRead.slots } );
			hoursRead.ref && ( Object.assign( node, { draftRef: finder( hoursRead.ref ), draftFingerprint: m.fingerprint( hoursRead.ref ) } ), row.cardAt = hoursRead.ref.key );
			hoursRead.today && hoursCells.push( { node, row, cells: [ hoursRead.today, hoursRead.usual ].map( ( x ) => m.blockKids( x ) ) } );
			hoursRead.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...hoursRead.notes ] );
			// The rows' own padding is the row part's setting, so the block's root leaves it to the part; the line the rows share under
			// each is the block's row separator, and the last row's line is the root's own border (the root reads a row).
			R.hoursRows?.parts?.rootApart?.length && node.draftSlots?.[ R.hoursRows.parts.row ] && ( node.draftRootApart = [ ...R.hoursRows.parts.rootApart ] );
			const separator = hoursRowSeparator( r.hoursRun.map( ( k ) => m.byKey[ k ] ).filter( Boolean ) );
			separator && ( node.attributes = { ...node.attributes, separators: separator } );
			// Today's row is the block's today settings (colour, weight, ground), decided where it differs from the usual row.
			const today = hoursTodayLook( { today: hoursRead.today, usual: hoursRead.usual } );
			Object.keys( today ).length && ( node.decided = { ...node.decided, ...today } );
		}
		const hoursWords = 'hoursRows' === r.rule && r.hoursExtras ? r.hoursExtras : null;
		const textBlock = R.wrappedWords?.block;
		const noteText = hoursWords?.note && textBlock ? skeletonSettings( facts, textBlock ).text : null;
		hoursWords?.note && ! noteText && wordProblems.unshift( `${ e.key }: ${ block } draws only the hours, and the words "${ hoursWords.note }" beside them have no text block to hold them` );
		if ( drawn ) {
			// The calibrated child slots of a block that draws its children (a nav's resting and current item link).
			const listed = ( R.drawsChildren?.blocks || [] ).find( ( d ) => d.block === block );
			const cfg = listed?.childSlots;
			const cs = childSlots( { cfg, items: m.blockKids( e ), m, finder, settings: cfg ? calSettings( block, node ) : {}, states } );
			Object.keys( cs.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...cs.slots }, row.slots = { ...row.slots, ...cs.slots } );
			Object.keys( cs.wrappers ).length && ( node.draftSlotWrappers = Object.entries( cs.wrappers ).map( ( [ slot, ref ] ) => ( { slot, ref, looks: [ 'border' ] } ) ) );
			// A block that draws a trail of links (a breadcrumb) reads its crumb, separator and current parts at the draft's own
			// pieces, and the trail's words where its settings hold them (rules.drawsChildren `trail`).
			const address = ( x ) => ( ( r ) => ( 'address' === r.kind ? r.value : null ) )( siteLink( x?.attrs?.href ?? '', x ) );
			// The page the trail is on: the surface's own route, read as the draft's links are (a site path counts).
			const here = listed?.trail && surfaceRoute ? ( ( r ) => ( [ 'address', 'site' ].includes( r.kind ) ? r.value : null ) )( siteLink( surfaceRoute, { ...e, attrs: { href: surfaceRoute } } ) ) : null;
			const ts = trailSlots( { cfg: listed?.trail, host: e, m, finder, settings: listed?.trail ? calSettings( block, node ) : {}, address, here, pageTitle: listed?.trail ? rowOfPage( pageMap, surfaceRoute )?.title ?? null : null } );
			Object.keys( ts.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...ts.slots }, row.slots = { ...row.slots, ...ts.slots } );
			Object.keys( ts.states ).length && ( node.draftSlotStates = { ...node.draftSlotStates, ...ts.states } );
			Object.assign( node.attributes, ts.attributes );
			const notes = [ ...cs.notes, ...ts.notes, ...( collapse?.note ? [ collapse.note ] : [] ) ];
			notes.length && ( row.slotNotes = notes );
			const apart = hoursWords ? [ ...hoursWords.lead, ...hoursWords.trail ] : [];
			absorbSubtree( e, { block, key: e.key, wordBound: top.wordBound }, drawn, r.rule || 'drawsChildren', node, parentBlock, apart );
			// A phrasing child the rich text holds in the format its style draws (a struck-through price) is read by that format.
			formats.forEach( ( f ) => rowOf[ f.key ] && ! rowOf[ f.key ].conserve && ( rowOf[ f.key ].conserve = [ { kind: 'format', node: e.key, format: f.format, looks: [ 'text-decoration' ] } ] ) );
			// A slider draws its slides as its one child block, one per slide: each child reads its card's look at its own
			// draft slide, and Fill writes each child's words from the loop (lib/fill-list-content.mjs::listDecisions).
			const slideBlock = r.slides ? composition[ block ]?.accepts?.[ 0 ] : null;
			const slideNotes = new Set();
			slideBlock && ( node.innerBlocks = r.slides.map( ( s ) => {
				const slide = base( s, slideBlock, { ...r.slideRatings?.get( s.key ) } );
				// Each slide's parts are read at the elements that print the loop's fields, its glyph and its stars (rules.slider).
				const parts = slideParts( { rules: R.slider, fields: r.slideFields, card: s, m, entry: ( x ) => view.entry( x ), finder, settings: calSettings( slideBlock ) } );
				Object.keys( parts.slots ).length && ( slide.draftSlots = parts.slots );
				Object.assign( slide.attributes, parts.attributes );
				parts.notes.forEach( ( n ) => slideNotes.add( n ) );
				return slide;
			} ) );
			slideNotes.size && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...slideNotes ] );
			// The slider's card setting is calibrated at the slide card: the draft's first slide card is read there.
			const cardRead = slideBlock ? cardSlot( { cfg: R.slider?.cardSlot, card: r.slides[ 0 ], finder, settings: calSettings( block, node ) } ) : null;
			cardRead && Object.keys( cardRead.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...cardRead.slots }, row.slots = { ...row.slots, ...cardRead.slots } );
			cardRead?.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...cardRead.notes ] );
			// The slider's arrows and dots are the draft's buttons that call the slider's step handlers (lib/skeleton-widgets.mjs), found
			// by that identity wherever they sit (a header row beside the title, outside the track), and read at the slider's calibrated
			// control slots (rules.slider.controlSlots); an arrow's slots are those of every setting of the arrow part.
			if ( slideBlock && r.controls?.length && db ) {
				const told = controlSlots( { cfg: R.slider?.controlSlots, e, card: null, m, finder, settings: calSettings( block, node ), controls: r.controls, partSettings: partSettingsOf( db, block ) } );
				node.draftSlots = { ...node.draftSlots, ...told.slots };
				row.slots = { ...row.slots, ...told.slots };
				node.draftLayers = { ...node.draftLayers, ...told.layers };
				node.draftSlotStates = { ...node.draftSlotStates, ...told.states };
				row.slotNotes = [ ...( row.slotNotes || [] ), ...told.notes ];
			}
			if ( hoursWords ) {
				const beside = ( keys ) => keys.flatMap( ( k ) => [].concat( m.byKey[ k ] ? w.buildNode( m.byKey[ k ], parentBlock ) || [] : [] ) ).filter( Boolean );
				const note = hoursWords.note && noteText ? [ { name: textBlock, attributes: { [ noteText ]: escText( hoursWords.note ), ...timeTextAttrs( textBlock, e, hoursWords.note ) }, innerBlocks: [] } ] : [];
				row.rowNote = [ row.rowNote, `the words beside the hours stay text blocks beside it: ${ [ ...hoursWords.lead, ...hoursWords.trail ].join( ', ' ) }${ hoursWords.note ? ` and "${ hoursWords.note }"` : '' }` ].filter( Boolean ).join( '; ' );
				// The draft's element holds the label, the times and the note: it is a wrapper of its own (the one cell of the draft's grid,
				// as the other cells are), and the hours block inside it draws the times and reads nothing of its own.
				const wrapper = facts.wrapperShells[ 0 ];
				const inner = [ ...beside( hoursWords.lead ), node, ...takeVariants( node ), ...note, ...beside( hoursWords.trail ) ];
				if ( ! wrapper ) {
					return inner;
				}
				delete node.draftRef;
				delete node.draftFingerprint;
				row.rowNote = [ row.rowNote, `${ e.key } is the draft's one cell holding the label, the times and the note: a ${ wrapper } holds them` ].filter( Boolean ).join( '; ' );
				return [ { ...base( e, wrapper, contentAttrs( wrapper, e, { attributes: {} } ).a ), innerBlocks: inner } ];
			}
			return [ node, ...takeVariants( node ) ];
		}
		if ( ! m.blockKids( e ).length && m.widthKids( e ).length && 'leaf' === composition[ block ]?.composition_role ) {
			absorbWidthKids( e, { block, key: e.key, wordBound: top.wordBound }, 'drawsChildren', node, parentBlock );
			return [ node, ...takeVariants( node ) ];
		}
		const kids = m.blockKids( e );
		const rowBlock = facts.rowBlocks.find( ( x ) => x.slug === block );
		const kidTops = rowBlock ? kids.map( ( k ) => ( { k, r: cls.classify( k, block ) } ) ) : [];
		const root = rootOf( e );
		// A Site Info row (Fill generates its icons, fill-skeleton.mjs::expandSiteInfoRows): needs selector draftRefs inside the root's own template.
		if ( rowBlock && kidTops.length && kidTops.every( ( x ) => x.r.candidates[ 0 ]?.brand ) && e.template === root.template ) {
			const sel = ( x ) => `[data-dc-tpl="${ x.tpl }"]`;
			node.draftRef = `${ root.tag }${ sel( root ) } ${ sel( e ) }`;
			node.siteInfoRow = kidTops.map( ( x ) => x.r.candidates[ 0 ].brand.slug );
			node.childRefs = Object.fromEntries( kidTops.map( ( x ) => [ x.r.candidates[ 0 ].brand.slug, sel( x.k ) ] ) );
			const targets = [ ...new Set( kids.map( ( k ) => k.attrs?.target ).filter( Boolean ) ) ];
			1 === targets.length && ( node.childAttributes = { linkTarget: targets[ 0 ] } );
			row.rowNote = `icons generated by Fill from siteInfoRow ${ JSON.stringify( node.siteInfoRow ) }`;
			kidTops.forEach( ( x ) => {
				// Fill generates each icon from the row's Site Info list, so the draft's own link is absorbed into the row.
				const kr = record( x.k, { ...x.r, action: 'absorbed', rule: 'drawsChildren', into: e.key, reason: `drawn by ${ block }: Fill generates its icons from the Site Info row` }, { attributes: contentAttrs( x.r.candidates[ 0 ].block, x.k, x.r.candidates[ 0 ] ).a, generatedBy: e.key } );
				kr.parts = m.kids( x.k ).filter( m.isPart ).map( ( p ) => p.key );
			} );
			return node;
		}
		hosts.push( { block, node, row, e } );
		// The own words of a plain wrapper, or of a quote with a cite (rules.quoteCite), are text children in the draft's order among
		// its blocks (lib/skeleton-inline-flow.mjs::wordChildren).
		const holdsWords = facts.wrapperShells.includes( block ) || !! r.cite;
		const inOrder = holdsWords && m.words( e ) && e !== m.root ? wordChildren( { ctx, e, node, row, block, cite: r.cite, textOf: ( b ) => skeletonSettings( facts, b ).text } ) : null;
		node.innerBlocks = inOrder ?? ( e !== m.root ? buildChildren( e, block ) : R.headerSlots && block === R.headerSlots.block ? buildHeaderRows( e, block ) : R.footerSlots && block === R.footerSlots.block ? buildFooterRows( e, block ) : buildChildren( e, block ) );
		// The element's own words in a block that holds its body as inner blocks (rules.wrappedWords): one body child holding them,
		// read at the same draft element (a review's text inside sgs/quote, which would otherwise print its placeholder body).
		if ( ! node.innerBlocks.length && ! r.split && ! r.drawsWords && wrappedBody( block, e ) ) {
			const W = R.wrappedWords;
			const text = skeletonSettings( facts, W.block ).text;
			text && ( node.innerBlocks = [ base( e, W.block, { [ text ]: m.ownWords( e ) } ) ] );
			text && ( row.rowNote = [ row.rowNote, `the words are its body: one ${ W.block } inside it` ].filter( Boolean ).join( '; ' ) );
		}
		// Where the draft's source cannot be read in order, a plain wrapper's own words become one text child (rules.wrappedWords'
		// block) with no draft element of its own (the wrapper reads the element's look), set before the first child when the
		// snippet opens with the words and after the last child otherwise. Where no text block can hold them, the proposal names
		// the element in its problems.
		if ( ! inOrder && holdsWords && m.words( e ) ) {
			const text = R.wrappedWords?.block ? skeletonSettings( facts, R.wrappedWords.block ).text : null;
			if ( text ) {
				const own = m.ownWords( e ).split( '<br>' ).map( escText ).join( '<br>' );
				const child = { name: R.wrappedWords.block, attributes: { [ text ]: own, ...timeTextAttrs( R.wrappedWords.block, e, own ) }, innerBlocks: [] };
				/^<[^>]*>\s*[^<\s]/.test( e.snippet || '' ) ? node.innerBlocks.unshift( child ) : node.innerBlocks.push( child );
				row.rowNote = [ row.rowNote, `its own words are one ${ R.wrappedWords.block } inside it` ].filter( Boolean ).join( '; ' );
			} else {
				wordProblems.push( `${ e.key }: ${ block } carries the words "${ m.words( e ) }" of its own and the skeleton has no text block to hold them: they would print nowhere` );
			}
		}
		// A slider whose draft shows one item at a time (a client decision, so no `slides`) gets one slide node standing for
		// every item: the visible card is the slide's wrapper, its parts read at the elements printing the item's fields.
		const lone = ! r.slides && ! node.innerBlocks.length && ( R.slider?.blocks || [] ).some( ( b ) => b.block === block ) ? composition[ block ]?.accepts?.[ 0 ] : null;
		const cur = lone ? currentSlide( { facts, factRecord, inventory, rootKey: e.key, rootComponent, slideBlock: lone, entry: ( x ) => view.entry( x ) } ) : null;
		if ( cur ) {
			const card = m.byKey[ cur.card.key ];
			const slide = base( card, lone, {} );
			slide.itemTemplate = true;
			// Its parts, its glyph over the fields (a quote mark: its characters the slide's mark text setting) and its stars are read as a
			// list's slides read theirs (lib/skeleton-current-slide.mjs::slideParts).
			const parts = slideParts( { rules: R.slider, fields: cur.slideFields, card, m, entry: ( x ) => view.entry( x ), finder, settings: calSettings( lone ) } );
			Object.keys( parts.slots ).length && Object.assign( slide, { draftSlots: parts.slots } );
			Object.assign( slide.attributes, parts.attributes );
			// The empty round photo badge (a draft image slot with no picture): the slide draws it, switched on, and its look is read at its slot.
			const badge = avatarBadge( { cfg: R.slider?.avatarBadge, card, m, finder, settings: calSettings( lone ), imageFields: cur.imageFields } );
			Object.keys( badge.slots ).length && ( slide.draftSlots = { ...slide.draftSlots, ...badge.slots } );
			Object.assign( slide.attributes, badge.attributes );
			parts.notes.push( ...badge.notes );
			const drawnBadge = Object.fromEntries( badge.absorb.map( ( x ) => [ x.key, `drawn by ${ lone }: its empty round photo (${ R.slider.avatarBadge.on } on)${ Object.keys( badge.slots ).length ? `, read at ${ Object.keys( badge.slots )[ 0 ] }` : '' }` ] ) );
			node.innerBlocks = [ slide ];
			row.slotNotes = [ ...( row.slotNotes || [] ), ...parts.notes, `the draft shows one item at a time: ${ card.key } is the slide's wrapper and stands for every item` ];
			// The controls and the card's parts a client decision removed are the slider's and the slide's to draw: absorbed, so
			// paint conservation pairs them with the blocks' parts below.
			absorbDecidedRemovals( { e, card, block, slideBlock: lone, rowOf, kids: ( x ) => m.kids( x ).filter( ( k ) => ! m.isPart( k ) ), drawn: drawnBadge } );
			// The slider's own arrows and dots, told apart by the draft's code, are read at the slider's calibrated control slots.
			const ctl = controlSlots( { cfg: R.slider?.controlSlots, e, card, m, finder, settings: calSettings( block, node ) } );
			Object.keys( ctl.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...ctl.slots }, row.slots = { ...row.slots, ...ctl.slots } );
			Object.keys( ctl.layers ).length && ( node.draftLayers = { ...node.draftLayers, ...ctl.layers } );
			Object.keys( ctl.states ).length && ( node.draftSlotStates = { ...node.draftSlotStates, ...ctl.states } );
			ctl.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...ctl.notes ] );
			const cardRead = cardSlot( { cfg: R.slider?.cardSlot, card, finder, settings: calSettings( block, node ) } );
			Object.keys( cardRead.slots ).length && ( node.draftSlots = { ...node.draftSlots, ...cardRead.slots }, row.slots = { ...row.slots, ...cardRead.slots } );
			cardRead.notes.length && ( row.slotNotes = [ ...( row.slotNotes || [] ), ...cardRead.notes ] );
		}
		hosts.pop();
		// An accordion item the draft shows closed at rest holds the panel content read from the draft's data (rule accordion).
		r.closedInner && ! node.innerBlocks.length && ( node.innerBlocks = r.closedInner );
		return node;
	}

	// The children of an element: its units, with each width-only child (an sc-if on a width) built as its own node beside the
	// sibling it follows in the document, so Fill's width gate can hide each branch on the other's widths.
	function buildChildren( e, parentBlock, list = undefined, withWide = ! list ) {
		const units = unitsOf( e, list );
		const build = ( u ) => ( 'accordion' === u.type ? w.buildAccordion( u.els ) : 'brand' === u.type ? buildBrand( u.els ) : 'icons' === u.type ? iconNode( u, buildIcons( u.els, u.parent ) ) : 'list' === u.type ? buildList( u.els, null, u.rows, u.heading ) : buildNode( u.els[ 0 ], parentBlock ) );
		const wide = withWide ? m.widthKids( e ) : [];
		if ( ! wide.length ) {
			return units.flatMap( build ).filter( Boolean );
		}
		const after = units.map( () => [] );
		const first = [];
		let at = -1;
		m.kids( e ).filter( ( k ) => ! m.isPart( k ) ).forEach( ( k ) => {
			if ( wide.includes( k ) ) {
				( at < 0 ? first : after[ at ] ).push( k );
			} else {
				at = units.findIndex( ( u ) => u.els.includes( k ) );
			}
		} );
		const own = ( k ) => buildNode( k, parentBlock );
		return [ ...first.flatMap( own ), ...units.flatMap( ( u, i ) => [ ...[].concat( build( u ) ), ...after[ i ].flatMap( own ) ] ) ].filter( Boolean );
	}

	const rootNode = buildNode( m.root, null );
	decideHostSettings( rootNode, R, ( block, setting ) => !! facts.attr( block, setting ) );
	// A choice flow's steps are composed from the record and its absorbed rows settled (lib/skeleton-choice-flow-tree.mjs); the
	// form passes never run on it (its panels' fields belong to its steps, not to an sgs/form).
	const flowNode = cls.choiceFlow && nodeOfKey[ m.root.key ]?.name === R.choiceFlow?.block ? nodeOfKey[ m.root.key ] : null;
	const flowSides = { before: [], after: [] };
	if ( flowNode ) {
		// Each step, question, result and field reads its rendered draft element, and the flow's own pieces are its slots
		// (lib/skeleton-choice-flow-refs.mjs).
		const made = flowNodes( { model: cls.choiceFlow, R: R.choiceFlow, m, view, finder, calSettings, inputSlot: ( block ) => fieldInputSlot( { db, rules: R.formControl, block, calSettings, calKeys } ) } );
		flowNode.innerBlocks = made.nodes;
		made.attributes && Object.assign( flowNode.attributes, made.attributes );
		// A setting the flow's model decided that the database says paints CSS (a painted band's picture size) travels in the
		// node's decided, which Fill writes: a skeleton's attributes hold none (lint.mjs::lintSkeleton).
		const decideFlow = ( n ) => {
			const paints = Object.keys( n.attributes || {} ).filter( ( k ) => facts.attr( n.name, k )?.css_property );
			paints.length && ( n.decided = { ...n.decided, ...Object.fromEntries( paints.map( ( k ) => [ k, n.attributes[ k ] ] ) ) } );
			paints.forEach( ( k ) => delete n.attributes[ k ] );
			( n.innerBlocks || [] ).forEach( decideFlow );
		};
		made.nodes.forEach( decideFlow );
		if ( Object.keys( made.slots ).length ) {
			flowNode.draftSlots = { ...flowNode.draftSlots, ...made.slots };
			Object.keys( made.reveals ).length && ( flowNode.draftSlotReveals = { ...flowNode.draftSlotReveals, ...made.reveals } );
			rowOf[ m.root.key ] && ( rowOf[ m.root.key ].slots = { ...rowOf[ m.root.key ].slots, ...made.slots } );
		}
		made.notes.length && rowOf[ m.root.key ] && ( rowOf[ m.root.key ].slotNotes = [ ...( rowOf[ m.root.key ].slotNotes || [] ), ...made.notes ] );
		// The words the flow holds no setting for are the flow post's own blocks beside it, built by the ordinary rules.
		Object.assign( flowSides, canvasSiblings( { model: cls.choiceFlow, m, view, rows, rowOf, build: ( e ) => buildNode( e, null ) } ) );
		settleFlowRows( { model: cls.choiceFlow, R: R.choiceFlow, rows, root: m.root, block: flowNode.name, m, view } );
		// A width-only element the flow draws as one of its pieces (the summary's note where the summary collapses) is no lost alternative.
		const drawn = new Set( rows.filter( ( x ) => x.into === m.root.key && /^drawn by /.test( x.reason || '' ) && ! /per-width/.test( x.reason ) ).map( ( x ) => x.key ) );
		flowNode.handover = ( flowNode.handover || [] ).filter( ( h ) => ! drawn.has( String( h.detail ).split( ':' )[ 0 ] ) );
		! flowNode.handover.length && delete flowNode.handover;
		cls.choiceFlow.handovers.length && ( flowNode.handover = [ ...( flowNode.handover || [] ), ...cls.choiceFlow.handovers ] );
		const rootRow = rowOf[ m.root.key ];
		// What an attribute's step cannot draw is a missing feature on its question's row (the flow's own when the question never rendered).
		for ( const x of cls.choiceFlow.missing ) {
			const row = rows.find( ( r ) => view.entry( m.byKey[ r.key ] )?.template.key === x.key ) ?? rootRow;
			row && ( row.missingFeature = x.why );
		}
		rootRow && cls.choiceFlow.notes.length && ( rootRow.slotNotes = [ ...( rootRow.slotNotes || [] ), ...cls.choiceFlow.notes ] );
	}
	const skeleton = flowNode ? [ ...flowSides.before, ...[].concat( rootNode || [] ), ...flowSides.after ] : formStepNodes( formHostNodes( [].concat( rootNode || [] ), { factRecord } ), { factRecord, surfaceKind, component: 'form' === surfaceKind ? view.recordOf( scope?.id )?.dc ?? null : null, ...formStepContext( { m, view, nodeOfKey, rowOf, rows, rules: R, attr: facts.attr, slotOf: ( part ) => formPartSlot( db, calSettings( 'sgs/form' ), part ), idxFor: logicReader( handoffOf( facts ) ) } ) } );
	// The box holding a linked form takes its anchor, with the gap under the header and the ring the draft's form opener draws
	// (lib/skeleton-form-prefill.mjs::anchorFormBoxes).
	'form' !== surfaceKind && anchorFormBoxes( skeleton, { arrivalOf: ( node ) => {
		const key = Object.keys( nodeOfKey ).find( ( k ) => nodeOfKey[ k ] === node );
		const component = key ? view.entry( m.byKey[ key ] )?.template.component : null;
		return formArrivalOf( { folder: handoffOf( facts ), record: { sources: view.sources }, component } );
	} } );
	// The drawer's top-row icon slot: a group of icon-only Site Info links in the top row (lib/skeleton-drawer-slot.mjs).
	const iconGroups = rootNode && R.drawerIconRun && rootNode.name === R.drawerIconRun.slot.block ? [ ...Object.entries( nodeOfKey ), ...iconNodes ].filter( ( [ k, n ] ) => R.drawerIconRun.block === n.name && n.siteInfoRow?.length && cls.inTopRow( m.byKey[ k ] ) ).map( ( [ k ] ) => k ) : [];
	const iconSlot = drawerSlot( { D: R.drawerIconRun, groups: iconGroups, rows, root: m.root, m } );
	iconSlot && Object.assign( rootNode.attributes ||= {}, { [ iconSlot.attribute ]: iconSlot.value, chromeSlotPlacement: iconSlot.placement } );
	// A form's fields shown only while another field holds one value wait on it, and those the page never rendered are built
	// from the draft's template (lib/form-scif-fields.mjs); the form root's row names them.
	const scIf = 'form' === surfaceKind ? scIfFields( skeleton, { factRecord, surfaceId: scope?.id, folder: handoffOf( facts ), rules: R, has: ( b, a ) => !! facts.attr?.( b, a ) } ) : null;
	scIf?.notes.length && rowOf[ m.root.key ] && ( rowOf[ m.root.key ].slotNotes = [ ...( rowOf[ m.root.key ].slotNotes || [] ), ...scIf.notes ] );
	// The frame of each modal or flow the page map lists this surface's row as opening, placed once, a list item opening one
	// linked to its anchor, and a modal row's post kept to its dialog's inner content (lib/skeleton-openers.mjs).
	if ( R.surfaceOpener ) {
		const keyOfNode = new Map( Object.entries( nodeOfKey ).map( ( [ k, n ] ) => [ n, k ] ) );
		const id = surfaceId ?? scope?.id ?? null;
		const targets = openerTargets( { pageMap, folder: handoffOf( facts ) } );
		openerListItems( skeleton, surfaceOpenerControls( { factRecord, surfaceId: id, targets, folder: handoffOf( facts ) } ), facts.listItem );
		const framed = surfaceFrames( { tree: skeleton, targets, row: surfaceRow( { pageMap, surfaceId: id, surface, folder: handoffOf( facts ) } ), pageMap, R, factRecord, folder: handoffOf( facts ), measuredOf: savedElements( { pageMap, folder: handoffOf( facts ) } ), settings: frameSettings( db, R.surfaceOpener.frame.block ), has: ( b, a ) => !! facts.attr?.( b, a ), defaultOf: settingDefault( facts ), keyOf: ( n ) => ( keyOfNode.has( n ) && m.byKey[ keyOfNode.get( n ) ] ? view.entry( m.byKey[ keyOfNode.get( n ) ] )?.template?.key ?? null : null ), heightOf: ( n ) => {
			const read = m.byKey[ keyOfNode.get( n ) ]?.resolved;
			return read ? Object.fromEntries( Object.entries( read ).map( ( [ width, v ] ) => [ width, v.height ] ) ) : null;
		} } );
		framed.notes.length && rowOf[ m.root.key ] && ( rowOf[ m.root.key ].slotNotes = [ ...( rowOf[ m.root.key ].slotNotes || [] ), ...framed.notes ] );
	}
	// Each absorbed part element is its block node's draftSlots entry at the part's calibrated slot, with its children at
	// the part's sub-part slots; the block node stays where its own element stands, and the wrapper the part leaves empty is
	// dropped (lib/skeleton-part-slots.mjs).
	partPending.forEach( ( p ) => {
		const node = nodeOfKey[ p.into ];
		if ( ! node ) {
			return;
		}
		const place = placePart( { e: p.e, node, tree: skeleton, nodeOfKey, m, parts: partPending.filter( ( q ) => q.into === p.into ).map( ( q ) => q.e ) } );
		place?.dropped && Object.assign( rowOf[ place.dropped ], { action: 'remove', reason: place.note } );
		place?.note && ( rowOf[ p.into ].slotNotes = [ ...( rowOf[ p.into ].slotNotes || [] ), place.note ] );
		// The wrapper that held only the part (the burger's cell) is the block's own element at the widths the part is drawn: the root's
		// layout there (where the burger sits) is read from it.
		const alternative = droppedAlternative( { cell: m.byKey[ place?.dropped ], own: m.byKey[ node.draftRef?.tpl ], m, finder } );
		alternative && ! ( node.widthAlternatives || [] ).some( ( a ) => a.key === alternative.key ) && ( node.widthAlternatives = [ ...( node.widthAlternatives || [] ), alternative ] );
		// A logo part a custom element draws (the drawer's top-row `<x-logo>`) holds no image Fill could read, so its Source is the
		// attachment of the file that element draws, as a logo block's is (lib/skeleton-carried.mjs::logo).
		const source = p.picture && 'img' !== p.picture.tag ? blockMediaSlots( node.name ).find( ( s ) => p.part === s.prefix )?.source : null;
		const file = source && undefined === node.attributes?.[ source ] ? carried?.logo?.( p.picture, view ) : null;
		if ( file?.id && file.url ) {
			Object.assign( node.attributes ||= {}, { [ source ]: itemSource( file ) } );
			rowOf[ p.into ].carried = { ...rowOf[ p.into ].carried, [ source ]: `media-map.json: ${ file.asset }` };
		} else if ( file?.reason ) {
			carryProblems.push( `${ p.picture.key }: no ${ source } is carried: ${ file.reason }` );
		}
		if ( ! db ) {
			return;
		}
		const made = partSlots( { db, block: node.name, cal: { settings: calSettings( node.name ) }, part: p.part, opener: p.e, m, finder, named: p.named } );
		if ( Object.keys( made.slots ).length ) {
			node.draftSlots = { ...node.draftSlots, ...made.slots };
			rowOf[ p.into ].slots = { ...rowOf[ p.into ].slots, ...made.slots };
		}
		made.notes.length && ( rowOf[ p.into ].slotNotes = [ ...( rowOf[ p.into ].slotNotes || [] ), ...made.notes ] );
	} );
	// The frame of a hero's picture (rules.heroInner.frame) is the draft element of the split-media part's slot, in place of the
	// picture the part's own pass gave it: the frame carries the look (border, corners, shadow, ratio), the picture inside it is the media.
	framePending.forEach( ( f ) => {
		const made = db && f.frame ? partSlots( { db, block: f.block, cal: { settings: calSettings( f.block ) }, part: f.part, opener: f.frame, m, finder } ) : null;
		if ( ! made ) {
			return;
		}
		Object.keys( made.slots ).length && ( f.node.draftSlots = { ...f.node.draftSlots, ...made.slots }, f.row.slots = { ...f.row.slots, ...made.slots } );
		made.notes.length && ( f.row.slotNotes = [ ...( f.row.slotNotes || [] ), ...made.notes ] );
	} );
	// The surface's widgets (lib/skeleton-widgets.mjs): each tabs block holds one tab per control in the controls' order (the
	// draft renders only the chosen panel, so the others are empty tabs with a handover); a slider no listed block takes keeps
	// its proposal and its track's row is a missing-features row; every widget problem is a proposal problem.
	const widgets = cls.widgets?.() ?? null;
	for ( const t of widgets?.tabs ?? [] ) {
		const node = nodeOfKey[ t.host.key ];
		const shown = nodeOfKey[ t.panel.key ];
		const S = R.tabs.settings || {};
		const tab = facts.composition[ R.tabs.block ]?.accepts?.[ 0 ];
		if ( ! node || ! shown ) {
			continue;
		}
		// A tab whose panel the inventory read in the state that chooses it holds that panel's blocks, every one read from the draft with
		// the state on (`draftReveal`: lib/fill-skeleton.mjs::skeletonNodes); any other tab is empty with a handover.
		const inState = ( n, reveal ) => ( Object.assign( n, { draftReveal: { component: reveal.component, keys: reveal.keys } } ), ( n.innerBlocks || [] ).forEach( ( c ) => inState( c, reveal ) ), n );
		// A panel laid out as a grid or a flex box keeps its layout, and the look read at its element, on a container around the
		// tab's blocks (rules.tabs.panelWrapper): the tab itself has no layout setting.
		const wrapper = R.tabs.panelWrapper;
		const laidOut = ( n, el ) => {
			const kept = wrapper && keptLayout( { element: el, children: n.innerBlocks?.length ?? 0, hasLayout: !! facts.attr( n.name, 'layout' ), layouts: facts.enumOf( wrapper, 'layout' ) || [] } );
			if ( ! kept ) {
				return n;
			}
			// The node keeps its identity (the writer's books hold it by element key); its element moves to the wrapper.
			const { draftRef, draftFingerprint } = n;
			delete n.draftRef;
			delete n.draftFingerprint;
			delete n.draftSlots;
			n.innerBlocks = [ { name: wrapper, attributes: { tagName: 'div', ...kept }, draftRef, draftFingerprint, innerBlocks: n.innerBlocks } ];
			return n;
		};
		node.innerBlocks = t.tabs.map( ( x, i ) => ( i === t.shown ? laidOut( shown, t.panel ) : x.panel && nodeOfKey[ x.panel.key ] ? inState( laidOut( nodeOfKey[ x.panel.key ], x.panel ), x.panel.reveal ) : { name: tab, attributes: S.label ? { [ S.label ]: x.label } : {}, innerBlocks: [], handover: [ { owner: 'content-page', kind: 'presence', detail: `tab "${ x.label }": the draft shows its panel only when it is chosen, so its content is not in the read page: add it in the tab` } ] } ) );
	}
	for ( const sl of widgets?.sliders ?? [] ) {
		sl.missing && rowOf[ sl.track.key ] && ( rowOf[ sl.track.key ].missingFeature = sl.missing );
		// A scroll row's controls are settings of the block the row was built as (rules.slider.scrollRow).
		if ( sl.scrollRow ) {
			const node = nodeOfKey[ sl.track.key ];
			if ( node?.name === sl.scrollRow.block ) {
				node.attributes = { ...node.attributes, ...sl.scrollRow.attributes };
			// Their look is read where the slider blocks' is: the draft's buttons at the row's calibrated arrow and dot parts.
			const told = db ? controlSlots( { cfg: R.slider.controlSlots, e: sl.track, card: null, m, finder, settings: calSettings( node.name, node ), controls: sl.controls, partSettings: partSettingsOf( db, node.name ) } ) : null;
			if ( told ) {
				node.draftSlots = { ...node.draftSlots, ...told.slots };
				node.draftLayers = { ...node.draftLayers, ...told.layers };
				node.draftSlotStates = { ...node.draftSlotStates, ...told.states };
				const row = rowOf[ sl.track.key ];
				row && ( row.slots = { ...row.slots, ...told.slots }, row.slotNotes = [ ...( row.slotNotes || [] ), ...told.notes ] );
			}
			sl.timer && rowOf[ sl.track.key ] && ( rowOf[ sl.track.key ].missingFeature = `the draft's row also turns by itself, which ${ node.name } does not do` );
			} else {
				rowOf[ sl.track.key ] && ( rowOf[ sl.track.key ].missingFeature = `the row's arrows and dots are ${ sl.scrollRow.block }'s settings, and the row was built as ${ node?.name ?? 'no block' }` );
			}
		}
	}
	// A popup that opens by itself is a missing feature of its surface, whose root keeps the modal it is.
	const timed = cls.timedPopup();
	timed && rowOf[ m.root.key ] && ( rowOf[ m.root.key ].missingFeature = timed );
	// A surface the client already built as a post: that post's block tree is the skeleton, so every row is settled by it.
	rows.forEach( ( x ) => {
		const top = rootOf( m.byKey[ x.key ] );
		top !== m.root && ( x.strip = top.key );
	} );
	built && R.clientBuiltSurface && rows.forEach( ( x ) => Object.assign( x, { rule: 'clientBuiltSurface', builtPost: built, low: false }, 'unresolved' === x.action ? { action: null } : {} ) );
	// Paint conservation (lib/skeleton-paint-conservation.mjs): every painted draft element is read by a node or its row records
	// where its look goes. A rule's dropped rows take the rule's record (DISSOLVED_LOOKS), a removal that hands its look over takes
	// a handover, and each host's absorbed painted elements are read at the host's calibrated part slots where a slot lands on
	// them, or recorded no-part where no part of the host's calibration paints their looks (lib/skeleton-conserve-slots.mjs).
	// What is left is a proposal problem.
	rows.forEach( ( x ) => {
		const D = DISSOLVED_LOOKS[ x.rule ];
		if ( x.conserve ) {
			return;
		}
		if ( D ) {
			x.conserve = [ { ...D, rule: x.rule, ...( 'site-decision' === D.kind ? { source: built ? [ 'rule', x.rule, 'built post', built ].join( ' ' ) : [ 'rule', x.rule ].join( ' ' ) } : {} ) } ];
		} else if ( 'remove' === x.action && x.handover?.detail ) {
			x.conserve = [ { kind: 'handover', delivers: x.handover.detail } ];
		}
	} );
	const calibration = ( block ) => calSettings( block ) ?? null;
	// A product tile's node reads at the card the tile mounts (its row's `cardAt`): the tile's absorbed elements are paired with that
	// node, the card as their host.
	const refNodes = nodesByRef( skeleton );
	// A removed element a block draws as a setting of its own (a quote's mark glyph, a post grid's filter buttons) reaches that setting
	// and is read as the block's part (lib/skeleton-removed-consumers.mjs).
	const removedRead = removedConsumers( { cfg: R.removedConsumers, nodes: refNodes, m, rowOf, has: ( block, setting ) => !! facts.attr( block, setting ), settings: calSettings, finder } );
	removedRead.notes.forEach( ( n ) => rowOf[ n.key ] && ( rowOf[ n.key ].slotNotes = [ ...( rowOf[ n.key ].slotNotes || [] ), n.note ] ) );
	const unread = conservationRows( { inventory, proposal: { rows }, skeleton, view, calibration } ).rows.filter( absorbedIntoHost );
	// The picture a card's reveal layer draws is read from the draft element (the card's REVEAL_IMAGE_SLOT), so Fill writes its attachment to the cursor field's Image setting.
	for ( const { layer, card, image } of revealLayers ) {
		const node = refNodes.get( card.key );
		const within = ( x ) => [ x, ...m.kids( x ).flatMap( within ) ];
		const picture = image ? within( layer ).find( ( x ) => tplOf( x ) === image.key ) : null;
		if ( node?.draftRef && picture && ! node.draftSlots?.[ REVEAL_IMAGE_SLOT ] ) {
			node.draftSlots = { ...node.draftSlots, [ REVEAL_IMAGE_SLOT ]: finder( picture ) };
			rowOf[ card.key ] && ( rowOf[ card.key ].slots = { ...rowOf[ card.key ].slots, [ REVEAL_IMAGE_SLOT ]: finder( picture ) } );
		}
	}
	// The picture a drawn product card draws is read at its image part (rules.productTile.pictureSlot), so what the draft does to
	// the photo (its hover zoom) reaches that part.
	const picture = R.productTile?.pictureSlot;
	for ( const [ key, node ] of picture ? refNodes : [] ) {
		const card = R.productTile.block === node.name && ! node.draftSlots?.[ picture ] ? m.byKey[ rowOf[ key ]?.cardAt ?? key ] : null;
		const drawn = card ? cardPicture( { card, m } ) : null;
		if ( drawn ) {
			node.draftSlots = { ...node.draftSlots, [ picture ]: finder( drawn ) };
			rowOf[ key ] && ( rowOf[ key ].slots = { ...rowOf[ key ].slots, [ picture ]: finder( drawn ) } );
		}
	}
	// The field each draft element prints, which tells a block's words parts apart (lib/skeleton-part-content.mjs).
	const fieldOf = ( e ) => printedField( view.entry( e )?.template, e.key );
	const pairProblems = [];
	const slotsOnly = slotsOnlyNodes( skeleton );
	for ( const hostKey of new Set( unread.map( ( x ) => x.host ) ) ) {
		const at = rowOf[ hostKey ]?.cardAt ?? hostKey;
		const node = hostNodeOf( at, refNodes, slotsOnly );
		const host = m.byKey[ at ];
		if ( ! node || ! host ) {
			continue;
		}
		const absorbed = unread.filter( ( x ) => x.host === hostKey ).map( ( x ) => ( { element: m.byKey[ x.key ], looks: Object.keys( x.looks ) } ) ).filter( ( a ) => a.element );
		const kidsOf = ( x ) => m.kids( x ).filter( ( k ) => ! m.isPart( k ) );
		const made = absorbedSlots( { host, node, absorbed, kids: kidsOf, finder, settings: calSettings( node.name, node ), tags: calTags( node.name ), block: node.name, checked: `the setting record of ${ node.name }`, leading: !! rowOf[ hostKey ]?.wordsOwn, wordsSlots: new Set( Object.values( calParts( node.name, node )?.text || {} ).map( ( t ) => t?.path ).filter( ( p ) => 'string' === typeof p && '' !== p ) ) } );
		// Where no slot walk lands, the general pairing (lib/skeleton-part-pairing.mjs) decides which measured part each left
		// element is, and reads it at that part's slots; an element with several fitting parts is a problem naming them.
		const left = new Set( made.unmatched.map( ( u ) => u.key ) );
		const pairing = left.size ? pairAbsorbed( { host, absorbed: absorbed.filter( ( a ) => left.has( a.element.key ) ), beside: besideHost( host, absorbed.filter( ( a ) => left.has( a.element.key ) ).map( ( a ) => a.element ), kidsOf ), kids: kidsOf, isNode: ( x ) => refNodes.has( x.key ), calibration: calParts( node.name, node ), finder, taken: { ...node.draftSlots, ...made.slots }, switches: switchesFor( node.name ), fieldOf, attributes: { ...node.decided, ...node.attributes } } ) : null;
		const slots = { ...made.slots, ...pairing?.slots };
		// A part switch a pairing used (a circle round each trailing icon is the caret's box) is a setting the node holds.
		const switched = switchAttributes( pairing );
		if ( Object.keys( switched ).length ) {
			Object.assign( node.attributes ||= {}, switched );
			rowOf[ hostKey ] && Object.assign( rowOf[ hostKey ].attributes ||= {}, switched );
		}
		if ( Object.keys( slots ).length ) {
			node.draftSlots = { ...node.draftSlots, ...slots };
			rowOf[ hostKey ] && ( rowOf[ hostKey ].slots = { ...rowOf[ hostKey ].slots, ...slots } );
		}
		made.records.forEach( ( rec, key ) => rowOf[ key ] && ( rowOf[ key ].conserve = [ rec ] ) );
		// A refused pairing is the element's record, so the conservation check lists it apart and the ledger reads why.
		unpairedRecords( pairing, node.name ).forEach( ( rec, key ) => rowOf[ key ] && ! rowOf[ key ].conserve && ( rowOf[ key ].conserve = [ rec ] ) );
		// An element that paints what an element read at the same slot paints is read there too: its row says so.
		( pairing?.siblings || [] ).forEach( ( sb ) => rowOf[ sb.key ] && ! rowOf[ sb.key ].conserve && ( rowOf[ sb.key ].conserve = [ { kind: 'absorbed', node: hostKey, slot: sb.slot, settings: sb.settings, looks: sb.looks, sameAs: sb.readBy } ] ) );
		const said = pairingNotes( pairing, node.name );
		const unmatched = made.unmatched.filter( ( u ) => ! said.paired.has( u.key ) );
		const notes = [ ...unmatched.filter( ( u ) => ! said.notes.has( u.key ) ).map( ( u ) => [ u.key, 'paints', u.looks.join( '/' ), 'which parts of', node.name, 'paint (', u.parts.join( ' | ' ), '), and no calibrated slot lands on it' ].join( ' ' ) ), ...said.notes.values() ];
		notes.length && rowOf[ hostKey ] && ( rowOf[ hostKey ].slotNotes = [ ...( rowOf[ hostKey ].slotNotes || [] ), ...notes ] );
		pairProblems.push( ...said.problems );
	}
	// The absorbed elements that paint no box (an icon that only sets a colour, a chrome row that only lays its children out) are
	// not in the conservation list above, so their part's settings were never read. Each one is paired with the measured part it
	// is, whatever that part's settings paint, and read at the part's slots; one several parts fit is said on the host's row.
	const partsOf = hostParts( { rows: new Map( rows.map( ( r ) => [ r.key, r ] ) ), isNode: ( k ) => refNodes.has( k ) || !! rowOf[ k ]?.cardAt } );
	for ( const [ hostKey, keys ] of partsOf ) {
		const node = refNodes.get( rowOf[ hostKey ]?.cardAt ?? hostKey );
		const host = m.byKey[ rowOf[ hostKey ]?.cardAt ?? hostKey ];
		const copies = new Map();
		const moving = readByState( node ?? {} );
		for ( const e of db && node && host ? [ ...keys ].map( ( k ) => m.byKey[ k ] ).filter( ( x ) => x && ! refNodes.has( x.key ) && ! moving.has( x.key ) ) : [] ) {
			copies.get( copylessKey( e.key ) )?.push( e ) ?? copies.set( copylessKey( e.key ), [ e ] );
		}
		const kidsOf = ( x ) => m.kids( x ).filter( ( k ) => 'svg' === k.tag || ! m.isPart( k ) );
		const cal = calParts( node.name, node );
		const extras = [ ...copies.values() ].flat().map( ( element ) => ( { element, looks: null } ) );
		// A row that is a toggle (words and a caret) is also the block's disclosure summary row: it is read at that part's slots
		// after the ordinary pairing has given it the item's link, since the summary row's own settings (the gap between its label
		// and its caret) are calibrated there only.
		const toggles = drawsSummaryPart( cal ) ? [ ...copies.values() ].map( ( list ) => list.find( ( e ) => isSummaryRow( e, kidsOf ) ) ).filter( Boolean ).map( ( element ) => ( { element, looks: null } ) ) : [];
		if ( ! extras.length && ! toggles.length ) {
			continue;
		}
		const pair = ( list, taken, summaryRows = false ) => list.length ? pairAbsorbed( { host, absorbed: list, beside: besideHost( host, list.map( ( a ) => a.element ), kidsOf ), kids: kidsOf, isNode: ( x ) => refNodes.has( x.key ), calibration: cal, finder, taken, summaryRows, onePerLoop: ! summaryRows, fieldOf, attributes: { ...node.decided, ...node.attributes } } ) : { slots: {}, ambiguous: [] };
		const first = pair( extras, node.draftSlots || {} );
		const second = pair( toggles, { ...node.draftSlots, ...first.slots }, true );
		const pairing = { slots: { ...first.slots, ...second.slots }, ambiguous: first.ambiguous };
		if ( Object.keys( pairing.slots ).length ) {
			node.draftSlots = { ...node.draftSlots, ...pairing.slots };
			rowOf[ hostKey ] && ( rowOf[ hostKey ].slots = { ...rowOf[ hostKey ].slots, ...pairing.slots } );
		}
		const said = pairingNotes( { ambiguous: pairing.ambiguous.filter( ( a ) => a.candidates.length > 1 ) }, node.name ).notes;
		said.size && rowOf[ hostKey ] && ( rowOf[ hostKey ].slotNotes = [ ...( rowOf[ hostKey ].slotNotes || [] ), ...said.values() ] );
	}
	// The items of a repeated part whose inner parts are read (lib/skeleton-part-census.mjs::repeatedItemSlots).
	for ( const [ hostKey, node ] of refNodes ) {
		const items = repeatedItemSlots( { host: m.byKey[ hostKey ], byKey: m.byKey, isNode: ( x ) => refNodes.has( x.key ), calibration: calParts( node.name, node ), slots: node.draftSlots, finder } );
		if ( Object.keys( items ).length ) {
			node.draftSlots = { ...node.draftSlots, ...items };
			rowOf[ hostKey ] && ( rowOf[ hostKey ].slots = { ...rowOf[ hostKey ].slots, ...items } );
		}
	}
	hoursCells.forEach( ( { node, row, cells } ) => {
		const usual = usualCells( { slots: node.draftSlots, cells, finder } );
		Object.keys( usual ).length && ( node.draftSlots = { ...node.draftSlots, ...usual }, row.slots = { ...row.slots, ...usual } );
	} );
	// A loop's copies the draft shows in a state at rest (a picked pill): the resting slot reads a copy in no state and the
	// state's own slot the copy in it (lib/skeleton-state-copies.mjs).
	const stateCopies = db ? stateCopySlots( { nodes: [ ...refNodes ].map( ( [ key, node ] ) => ( { key, node } ) ), m, finder, settings: calSettings, matchers: ariaStates( statesVocabulary( db ).rows ), currentKeys: currentCopies( { m, groups: factRecord ? currentItemGroups( factRecord, rootComponent ) : [], templateOf: ( x ) => view.entry( x )?.template?.key ?? null } ) } ) : { changed: [], notes: [] };
	stateCopies.changed.forEach( ( c ) => rowOf[ c.key ] && ( rowOf[ c.key ].slots = { ...rowOf[ c.key ].slots, ...refNodes.get( c.key ).draftSlots } ) );
	stateCopies.notes.forEach( ( n ) => rowOf[ n.key ] && ( rowOf[ n.key ].slotNotes = [ ...( rowOf[ n.key ].slotNotes || [] ), n.note ] ) );
	const unclaimedLines = listUnclaimed( { unclaimed: widgets?.unclaimed ?? [], rows, byKey: m.byKey, drawsDisclosure: ( key ) => { const node = refNodes.get( key ); return !! node && drawsSummaryPart( calParts( node.name ) ); } } );
	const refusedLayers = dropRefusedLayers( skeleton );
	// Whatever painting setting a builder chose goes to its node's decided before the skeleton is checked.
	db && decidePaintingSettings( skeleton, db );
	// A problem both checks find (skeletonProblems and lintSkeleton each check a node's handover) is listed once.
	const problems = [ ...new Set( [ ...( staleInventoryProblem( view.disagreements ) ? [ staleInventoryProblem( view.disagreements ) ] : [] ), ...refusedLayers, ...skeletonProblems( skeleton ), ...unclaimedLines, ...doubleClaims( skeleton, { sanctioned: ( host, child ) => true === host.draftSharedBox || ( !! R.wrappedWords?.block && child.name === R.wrappedWords.block && !! composition[ host.name ]?.wraps_block ) } ), ...carryProblems, ...slotProblems, ...wordProblems, ...( widgets?.problems ?? [] ), ...pairProblems, ...( db ? lintSkeleton( skeleton, db ) : [] ), ...[ noRegionProblem( { surface, commerce, region: cls.commerceRegion } ) ].filter( Boolean ), ...( inventory.checks?.unreached ?? [] ).map( ( u ) => `${ surface }: control ${ u } was not reached by the click walk, so no state behind it is read` ), ...paintProblems( { inventory, proposal: { rows }, skeleton, view, calibration, strict: strictPaint } ), ...readingOrderProblems( { skeleton, m, rows: R.headerSlots?.rowBlock ? [ R.headerSlots.rowBlock ] : [] } ) ] ) ];
	// Each block's parts read from the draft, and each one that is not with its reason (lib/skeleton-part-census.mjs).
	const drawnBy = new Map( [ ...partsOf ].map( ( [ hostKey, keys ] ) => [ rowOf[ hostKey ]?.cardAt ?? hostKey, keys ] ) );
	const partPairing = surfacePairing( [ ...refNodes ].map( ( [ key, node ] ) => ( { node: key, block: node.name, census: partCensus( { host: m.byKey[ key ], kids: ( x ) => m.kids( x ).filter( ( k ) => 'svg' === k.tag || ! m.isPart( k ) ), isNode: ( x ) => refNodes.has( x.key ), own: ( k ) => !! drawnBy.get( key )?.has( k ), calibration: calParts( node.name ), slots: node.draftSlots } ) } ) ) );
	// The painted elements a record lists and no block reads (RECORDED-UNREAD): looks the clone does not show, named for the run's report.
	const paintUnread = unreadList( { inventory, proposal: { rows }, skeleton, view, calibration } );
	const proposal = {
		generated: new Date().toISOString(), inventory: inventory.generated, source: inventory.source, surface, siteName: facts.siteName, surfaceParts: scope?.surfaceParts ?? [], stripRoots: ctx.stripRoots, recordDisagreements: view.disagreements, recordUntranslated: view.untranslated,
		confidenceFormula: 'min(1, top.score) * top.score / (top.score + second.score); a score is the sum of the evidence weights', weights: W, ...( built ? { builtPost: built } : {} ),
		...( role ? { surfaceRole: { role: role.role, row: role.row.slug, ...( role.part ? { part: role.part.label } : {} ) } } : {} ),
		...( flowNode ? { choiceFlow: { steps: cls.choiceFlow.steps.length, questions: cls.choiceFlow.steps.filter( ( s ) => s.question ).length, results: cls.choiceFlow.steps.filter( ( s ) => s.result ).length, prices: cls.choiceFlow.prices, pictures: cls.choiceFlow.pictures, notes: cls.choiceFlow.notes } } : {} ),
		...( cls.commerceRegion ? { commerceRegion: cls.commerceRegion.note ? { note: cls.commerceRegion.note } : { key: cls.commerceRegion.key, role: cls.commerceRegion.role, block: cls.commerceRegion.block } } : {} ),
		...( cls.filterRail ? { filterRail: cls.filterRail.note ? { note: cls.filterRail.note } : { key: cls.filterRail.key, groups: cls.filterRail.groups, notes: cls.filterRail.notes, attributeIds: ctx.railIds || {} } } : {} ),
		...( cls.productTiles?.tiles.size || cls.productTiles?.notes.length ? { productTiles: { tiles: Object.fromEntries( [ ...cls.productTiles.tiles ].map( ( [ k, p ] ) => [ k, p.draftId ] ) ), notes: cls.productTiles.notes } } : {} ),
		...( cls.pictureTileGrids?.grids.size || cls.pictureTileGrids?.notes.length ? { pictureTileGrids: { grids: Object.fromEntries( [ ...cls.pictureTileGrids.grids ].map( ( [ k, x ] ) => [ k, x.tiles.length ] ) ), ...( [ ...cls.pictureTileGrids.grids ].some( ( [ , x ] ) => x.glyphs ) ? { glyphs: Object.fromEntries( [ ...cls.pictureTileGrids.grids ].filter( ( [ , x ] ) => x.glyphs ).map( ( [ k, x ] ) => [ k, x.glyphs.map( ( g ) => ( g ? { file: g.file, svg: g.svg } : null ) ) ] ) ) } : {} ), notes: cls.pictureTileGrids.notes } } : {} ),
		...( cls.pickBuilders?.anchors.size || cls.pickBuilders?.notes.length ? { pickBuilders: { anchors: Object.fromEntries( [ ...cls.pickBuilders.anchors ].map( ( [ k, x ] ) => [ k, x.draftId ] ) ), notes: cls.pickBuilders.notes } } : {} ),
		...( cls.reviewPlatforms?.regions.size || cls.reviewPlatforms?.notes.length ? { reviewPlatforms: { regions: Object.fromEntries( [ ...cls.reviewPlatforms.regions ].map( ( [ k, x ] ) => [ k, x.platform ] ) ), notes: cls.reviewPlatforms.notes } } : {} ),
		counts: { inventoryElements: m.els.length, parts: m.els.filter( m.isPart ).length, rows: rows.length, skeletonNodes: count( skeleton ), expandedNodes: count( expandSiteInfoRows( skeleton ) ), low: rows.filter( ( r ) => r.low && ! r.action ).length, removed: rows.filter( ( r ) => [ 'remove', 'absorbed', 'unwrap' ].includes( r.action ) ).length, unresolved: rows.filter( ( r ) => 'unresolved' === r.action ).length, byRule: rows.reduce( ( o, r ) => ( r.rule ? { ...o, [ r.rule ]: ( o[ r.rule ] || 0 ) + 1 } : o ), {} ) },
		widthAlternatives, problems, paintUnread, partPairing, rows,
	};
	return { skeleton, proposal, problems };
}
