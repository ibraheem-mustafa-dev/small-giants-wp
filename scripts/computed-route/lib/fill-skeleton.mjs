// The Fill skeleton (FR-47-4): a normal block tree whose nodes also carry `draftRef` (the walker finder of the draft
// element the block copies) and `draftSlots` ({ "<element path>": finder } for elements inside it).
//
// A finder is the walker's own vocabulary (scripts/parity/lib/collect.mjs::resolveFinder): a CSS selector string,
// { text, tag?, within?, nth?, flags? } (the smallest visible element whose rendered text matches), { textRun: { within,
// direct?, match? } }, { group: { paths } }, { js: '(root) => element', within? }, or { tpl: '<chain>/<n>#<copy>', within? }
// (the element the draft runtime stamped data-dc-tpl="n": the exact draft element, see parseTplKey). `draftRef` is resolved on the
// whole draft page, exactly as a walker pair's finder is. A slot finder is resolved inside its node's `draftRef`
// element (the slot key is the element's path from the block root, the format of calibration's `elements` keys), so
// it needs no knowledge of the page around it.
import { handoverProblems } from './fill-handover.mjs';
import { brandRegistry } from './brand-registry.mjs';
import { parseInstanceKey, instanceKey, parseTemplateKey } from './fact-key.mjs';
import { LEADING_LAYER } from './skeleton-conserve-slots.mjs';
import { LINK_ROOT_SLOT } from './skeleton-paint-conservation.mjs';

const isStr = ( v ) => 'string' === typeof v && '' !== v.trim();

// A skeleton `sgs/social-icons` node may also carry Fill-only keys that name a row of Site Info-bound brand icons:
//   siteInfoRow:     [ brand slug, ... ] from the brand registry (absent: every registry brand, in registry order)
//   childAttributes: { attr: value } merged into every generated icon's attributes
//   childRefs:       { "<slug>": selector } the draft element each icon copies, resolved inside the row's own draftRef
//                    (a selector string), so the icon can take the draft's typed address as its fallback link
export const ROW_KEYS = [ 'siteInfoRow', 'childAttributes', 'childRefs' ];
export const hasRow = ( node ) => 'sgs/social-icons' === node.name && ROW_KEYS.some( ( k ) => undefined !== node[ k ] );
// A generated icon's glyph: the svg or img inside its draft link (a brand mark drawn as an image file is the glyph as much as
// an inline one), at sgs/icon's glyph element path. Fill reads the link and the glyph against the row's shape and glyph
// elements (lib/fill-row-lift.mjs).
export const ROW_GLYPH_SLOT = '.sgs-icon__shape > .sgs-icon__svg';
export const ROW_GLYPH_FINDER = 'svg, img';

// The slot-name prefix of a node's dissolved wrappers (`draftBandWrappers`): the draft elements between the node's own element
// and its children that the block does not draw, whose width the content band carries. No setting is calibrated at such a slot.
export const BAND_WRAPPER_SLOT = '>band-wrapper:';
// The slot name of a lower layer of a block's overlay stack (`draftOverlay`, lib/fill-overlay-stack.mjs): read as a target of
// its own and folded into the overlay slot's read before anything is resolved.
export const OVERLAY_LAYER_SLOT = '>overlay-layer:';
// The slot name of the link a block's root is read through (`draftLinkRoot`, lib/fill-link-root.mjs): the dissolved link round
// a logo that sizes it, outside the node's own element, read as a target of its own and folded into the root's read.
export { LINK_ROOT_SLOT };
// The slot name of the element round a slot's draft element whose look the slot takes (`draftSlotWrappers`,
// lib/fill-slot-wrapper.mjs): an item round its link, read as a target of its own and folded into the slot's read.
export const SLOT_WRAPPER_SLOT = '>slot-wrapper:';
// The slot name of the dissolved wrapper right after a block (`draftSpaceAfter`): read as a target of its own, its distance below
// the block folded into the block's bottom margin before anything is resolved (lib/fill-space-after.mjs).
export const SPACE_AFTER_SLOT = '>space-after';
// The slot name of the last draft element of a run a block is drawn from with no wrapper of its own (`draftRunEnd`: a list made
// of sibling links): read only for how far the block reaches when the space to its neighbours is judged (planSpacing).
export const RUN_END_SLOT = '>run-end';
// The slot names of a split hero's dissolved grid wrapper and media wrapper (`draftHostWrappers`): each read as a target of its own and
// folded into the hero's own layout and media reads before anything is resolved (lib/fill-host-wrappers.mjs).
export const HOST_GRID_SLOT = '>host-grid';
export const HOST_MEDIA_SLOT = '>host-media';
// The slot name of the padded body wrapper a multi-step form's steps came out of, when nothing of it stands any more (`draftFormInset`): read
// as a target of its own, its padding folded into the form's inset before anything is resolved (lib/fill-form-inset.mjs::foldFormInset).
export const FORM_INSET_SLOT = '>form-inset';
export const FORM_HEADER_SLOT = '>form-header';
export const FORM_GRID_SLOT = '>form-grid';
// The slot name of the held stage a pinned timeline unwrapped (`draftStage`): read as a target of its own, its side margins (the full-bleed
// width the draft's stage holds) folded into the timeline's root read before anything is resolved (lib/fill-pin-stage.mjs::foldPinStage).
export const PIN_STAGE_SLOT = '>pin-stage';
// An element the block draws beside a width alternative (`widthAlternatives[].beside`), read only for its box.
export const BESIDE_SLOT = '>beside:';
// The slot name of the picture a card's cursor-field image reveal draws (lib/skeleton-peek-layer.mjs): read as a target of its own, its
// picture handed to the card's cursor-field effect as its Image setting (lib/fill-reveal-image.mjs). No setting is calibrated at it.
export const REVEAL_IMAGE_SLOT = '>reveal-image';
// The slot name of one item of a strip of items (`draftSlots[ '>item:<n>' ]`, with `draftItems` naming the block's item part): the draft element
// of item n, read as a target of its own for whether it is drawn at each width, folded into the item's own hiding rule before anything is
// resolved (lib/fill-item-gate.mjs). No setting is calibrated at it.
export const ITEM_SLOT = '>item:';
// The slot name of one item of a list whose items hold their own text colours (`draftItemTexts`: { <item number>: finder }): the
// draft element of item n, read as a target of its own at rest and on hover, taken off the reads before anything is resolved and
// compared with the list's hover colour once that is settled (lib/fill-item-hover.mjs). No setting is calibrated at it.
export const ITEM_TEXT_SLOT = '>item-text:';

// The attribute Fill puts on a node's draft element while its slots resolve (scopeSelector names it).
export const SCOPE_ATTR = 'data-fill-scope';
export const scopeSelector = ( index ) => `[${ SCOPE_ATTR }="${ index }"]`;

const KEYS = { text: [ 'text', 'tag', 'within', 'nth', 'flags' ], textRun: [ 'textRun' ], group: [ 'group' ], js: [ 'js', 'within' ], tpl: [ 'tpl', 'within' ] };
const KINDS = [ 'text', 'textRun', 'group', 'js', 'tpl' ];

// A tpl key is `<chain>/<n>#<copy>`: the import-host chain from the document root (`Root`, then `<template name>@<host
// stamp>#<host copy>` for each nested import, joined by `>`), the data-dc-tpl number (the runtime restarts it at 0 in
// every template, so a number alone is ambiguous), and the element's position among same-numbered elements of its
// nearest host. { chain, tpl, copy }, or null when the text is not a key.
export const parseTplKey = parseInstanceKey;

// The key text of { chain, tpl, copy } (parseTplKey's inverse); lib/fact-key.mjs builds and reads both key levels.
export const tplKey = instanceKey;

// A reason a value is not a walker finder, or null when it is one.
export function finderProblem( f ) {
	if ( isStr( f ) ) {
		return null;
	}
	if ( ! f || 'object' !== typeof f || Array.isArray( f ) ) {
		return 'a finder is a selector string or a walker finder object';
	}
	const kind = KINDS.find( ( k ) => k in f );
	if ( ! kind ) {
		return `finder object has none of ${ Object.keys( KEYS ).join( ', ' ) }`;
	}
	const extra = Object.keys( f ).filter( ( k ) => ! KEYS[ kind ].includes( k ) );
	if ( extra.length ) {
		return `finder ${ kind } carries ${ extra.join( ', ' ) }, which the walker does not read`;
	}
	if ( 'text' === kind && ! isStr( f.text ) ) {
		return 'finder text is a regex source string';
	}
	if ( 'text' === kind && ( ( undefined !== f.nth && ! Number.isInteger( f.nth ) ) || ( undefined !== f.tag && ! isStr( f.tag ) ) || ( undefined !== f.within && ! isStr( f.within ) ) ) ) {
		return 'finder text takes tag and within as selectors and nth as an integer';
	}
	if ( 'textRun' === kind && ! isStr( f.textRun?.within ) ) {
		return 'finder textRun needs a within selector';
	}
	if ( 'group' === kind && ( ! Array.isArray( f.group?.paths ) || ! f.group.paths.length || ! f.group.paths.every( isStr ) ) ) {
		return 'finder group needs a list of selector paths';
	}
	if ( 'tpl' === kind && ( ! parseTplKey( f.tpl ) || ( undefined !== f.within && ! isStr( f.within ) ) ) ) {
		return 'finder tpl is "<import chain>/<number>#<copy>", with an optional within selector';
	}
	if ( 'js' === kind && ( ! isStr( f.js ) || ( undefined !== f.within && ! isStr( f.within ) ) ) ) {
		return 'finder js is a function source, with an optional within selector';
	}
	return null;
}

// 'selector' | 'text' | 'textRun' | 'group' | 'js' | 'tpl', or null for a value that is not a finder.
export function finderKind( f ) {
	if ( finderProblem( f ) ) {
		return null;
	}
	return 'string' === typeof f ? 'selector' : KINDS.find( ( k ) => k in f );
}

const within = ( scope, sel ) => ( sel ? `${ scope } :is(${ sel })` : scope );

// The finder rewritten to resolve inside the element carrying `scope` (a scopeSelector). The input is not changed.
export function scopeFinder( f, scope ) {
	switch ( finderKind( f ) ) {
		case 'selector':
			return within( scope, f );
		case 'text':
			return { ...f, within: within( scope, f.within ) };
		case 'textRun':
			return { textRun: { ...f.textRun, within: within( scope, f.textRun.within ) } };
		case 'group':
			return { group: { ...f.group, paths: f.group.paths.map( ( p ) => within( scope, p ) ) } };
		case 'js':
		case 'tpl':
			return { ...f, within: within( scope, f.within ) };
		default:
			throw new Error( `not a finder: ${ JSON.stringify( f ) }` );
	}
}

// Every node of a skeleton, depth-first (the index addRefs gives each ref), with its parent, its children's indices and
// its measuring targets: the draftRef (slot '') then each draftSlots entry. A target is { id, index, slot, finder,
// scoped, state, glyph }: `glyph` is true on a slot the node's `draftSlotGlyphs` names (read at the draft's own glyph, lib/fill-glyph-ink.mjs); `state` is the slot's `draftSlotStates` entry (a state the block's fixture renders at that path at rest,
// lib/skeleton-child-slots.mjs::unitSlots), else null; `reveal`, only on a slot the node's `draftSlotReveals` names, is the
// draft state ({ component, keys }) that shows the slot's element, read with the draft in it (lib/fill-read.mjs::readRevealed).
// A node with no draftRef has no targets: Fill reads nothing for it, and its children inherit past it. A node marked
// `draftSlotsOnly` has no draftRef and reads only its draftSlots (each an exact `tpl` finder): its parts' looks come from the
// elements they name, and its root is read by no one (the block holding the same element reads that root).
export function skeletonNodes( tree ) {
	const nodes = [];
	const go = ( list, parent ) => list.forEach( ( node ) => {
		const index = nodes.length;
		const rec = { index, name: node.name, node, parent, children: [], targets: [] };
		nodes.push( rec );
		// The site's trail (lib/site-trail.mjs) is drawn by the plugin above its host's own content: it reads its look as any node
		// and counts as no child of the host, whose children, gaps and spacing are read without it.
		if ( null !== parent && ! node.siteTrail ) {
			nodes[ parent ].children.push( index );
		}
		if ( true === node.draftSlotsOnly && undefined === node.draftRef ) {
			for ( const [ slot, finder ] of Object.entries( node.draftSlots || {} ) ) {
				rec.targets.push( { id: `${ index }:${ slot }`, index, slot, finder, scoped: true, state: node.draftSlotStates?.[ slot ] ?? null, ...( node.draftSlotGlyphs?.[ slot ] ? { glyph: true } : {} ) } );
			}
		}
		if ( undefined !== node.draftRef ) {
			rec.targets.push( { id: `${ index }:`, index, slot: '', finder: node.draftRef, scoped: false, ...( node.draftReveal ? { reveal: node.draftReveal } : {} ) } );
			for ( const [ slot, finder ] of Object.entries( node.draftSlots || {} ) ) {
				const reveal = node.draftSlotReveals?.[ slot ] ?? node.draftReveal;
				rec.targets.push( { id: `${ index }:${ slot }`, index, slot, finder, scoped: true, state: node.draftSlotStates?.[ slot ] ?? null, ...( node.draftSlotGlyphs?.[ slot ] ? { glyph: true } : {} ), ...( reveal ? { reveal } : {} ) } );
			}
			Object.entries( node.draftItemTexts || {} ).forEach( ( [ n, finder ] ) => rec.targets.push( { id: `${ index }:${ ITEM_TEXT_SLOT }${ n }`, index, slot: `${ ITEM_TEXT_SLOT }${ n }`, finder, scoped: true, state: null, ...( node.draftReveal ? { reveal: node.draftReveal } : {} ) } ) );
			// The wrappers the block dissolved (`draftBandWrappers`): read only as evidence of the content band's width
			// (lib/fill-band.mjs), at a slot name no setting is calibrated at.
			( Array.isArray( node.widthAlternatives ) ? node.widthAlternatives : [] ).forEach( ( a, i ) => a?.beside && rec.targets.push( { id: `${ index }:${ BESIDE_SLOT }${ i }`, index, slot: `${ BESIDE_SLOT }${ i }`, finder: { tpl: a.beside }, scoped: true, boxOnly: true, state: null } ) );
			( Array.isArray( node.draftBandWrappers ) ? node.draftBandWrappers : [] ).forEach( ( finder, i ) => rec.targets.push( { id: `${ index }:${ BAND_WRAPPER_SLOT }${ i }`, index, slot: `${ BAND_WRAPPER_SLOT }${ i }`, finder, scoped: true, state: null } ) );
			// The lower layers of the block's overlay stack (`draftOverlay.layers` but the last, which is the overlay slot's own
			// draft element; every layer when the stack sits in the host's own gradient, `draftOverlay.base`): read at a slot
			// name no setting is calibrated at, then stacked (lib/fill-overlay-stack.mjs).
			( Array.isArray( node.draftOverlay?.layers ) ? node.draftOverlay.layers.slice( 0, node.draftOverlay.base ? undefined : -1 ) : [] ).forEach( ( finder, i ) => rec.targets.push( { id: `${ index }:${ OVERLAY_LAYER_SLOT }${ i }`, index, slot: `${ OVERLAY_LAYER_SLOT }${ i }`, finder, scoped: true, state: null } ) );
			// The link that sizes the block (`draftLinkRoot`): an element round the node's own, named by an exact tpl finder (one
			// element page-wide, never scoped into the root, lib/fill-read.mjs::jobsFor), then read as the root for its looks
			// (lib/fill-link-root.mjs).
			// The element round a slot's draft element that the slot takes a look from (`draftSlotWrappers`): read as a target of its
			// own, then folded into the slot's read (lib/fill-slot-wrapper.mjs).
			( Array.isArray( node.draftSlotWrappers ) ? node.draftSlotWrappers : [] ).forEach( ( w, i ) => rec.targets.push( { id: `${ index }:${ SLOT_WRAPPER_SLOT }${ i }`, index, slot: `${ SLOT_WRAPPER_SLOT }${ i }`, finder: w.ref, scoped: true, state: null } ) );
			node.draftLinkRoot?.ref && rec.targets.push( { id: `${ index }:${ LINK_ROOT_SLOT }`, index, slot: LINK_ROOT_SLOT, finder: node.draftLinkRoot.ref, scoped: true, state: null } );
			// The dissolved wrapper right after the block (`draftSpaceAfter`): read only for the space between the two
			// (lib/fill-space-after.mjs). Its tpl finder names the element page-wide and marks no scope.
			node.draftSpaceAfter && rec.targets.push( { id: `${ index }:${ SPACE_AFTER_SLOT }`, index, slot: SPACE_AFTER_SLOT, finder: node.draftSpaceAfter, scoped: true, state: null } );
			node.draftRunEnd && rec.targets.push( { id: `${ index }:${ RUN_END_SLOT }`, index, slot: RUN_END_SLOT, finder: node.draftRunEnd, scoped: true, state: null } );
			// The split hero's dissolved grid and media wrappers (`draftHostWrappers`): read for the layout the hero lays out itself
			// (lib/fill-host-wrappers.mjs). Each tpl finder names its element page-wide and marks no scope.
			node.draftHostWrappers?.grid && rec.targets.push( { id: `${ index }:${ HOST_GRID_SLOT }`, index, slot: HOST_GRID_SLOT, finder: node.draftHostWrappers.grid, scoped: true, state: null } );
			node.draftHostWrappers?.media && rec.targets.push( { id: `${ index }:${ HOST_MEDIA_SLOT }`, index, slot: HOST_MEDIA_SLOT, finder: node.draftHostWrappers.media, scoped: true, state: null } );
			// The pinned timeline's unwrapped stage (`draftStage`): read only for the side margins that make it full width (lib/fill-pin-stage.mjs).
			node.draftStage && rec.targets.push( { id: `${ index }:${ PIN_STAGE_SLOT }`, index, slot: PIN_STAGE_SLOT, finder: node.draftStage, scoped: true, state: null } );
			// The form's dissolved body wrapper (`draftFormInset`): read only for the padding it gave the steps (lib/fill-form-inset.mjs).
			node.draftFormInset && rec.targets.push( { id: `${ index }:${ FORM_INSET_SLOT }`, index, slot: FORM_INSET_SLOT, finder: node.draftFormInset, scoped: true, state: null } );
			// The form's dissolved header band (`draftFormHeader`): read only for the inset it gave the form's own chrome.
			node.draftFormHeader && rec.targets.push( { id: `${ index }:${ FORM_HEADER_SLOT }`, index, slot: FORM_HEADER_SLOT, finder: node.draftFormHeader, scoped: true, state: null } );
			// The form's flattened field grid (`draftFieldGrid`): read only for its row and column gap.
			node.draftFieldGrid && rec.targets.push( { id: `${ index }:${ FORM_GRID_SLOT }`, index, slot: FORM_GRID_SLOT, finder: node.draftFieldGrid, scoped: true, state: null } );
		}
		go( node.innerBlocks || [], index );
	} );
	go( tree, null );
	borrowLooks( nodes );
	return nodes;
}

// A node the page never rendered (`draftUnrendered`) reads the rendered one it is drawn like (`like`), for the look alone: the
// same targets, each marked `lookOnly` (no words and no control come from them).
function borrowLooks( nodes ) {
	for ( const rec of nodes.filter( ( r ) => r.node.draftUnrendered?.like && ! r.targets.length ) ) {
		const like = nodes.find( ( r ) => r.node.draftRef?.tpl === rec.node.draftUnrendered.like );
		rec.targets = ( like?.targets || [] ).map( ( t ) => ( { ...t, id: `${ rec.index }:${ t.slot }`, index: rec.index, lookOnly: true } ) );
	}
}

// What is wrong with a node's Site Info row keys, as readable lines.
function rowProblems( node, label ) {
	const given = ROW_KEYS.filter( ( k ) => undefined !== node[ k ] );
	if ( ! given.length ) {
		return [];
	}
	if ( 'sgs/social-icons' !== node.name ) {
		return [ `${ label } ${ given.join( ', ' ) } belongs to sgs/social-icons only` ];
	}
	const problems = [];
	const known = brandRegistry().map( ( b ) => b.slug );
	const row = node.siteInfoRow;
	if ( undefined !== row && ( ! Array.isArray( row ) || ! row.every( isStr ) ) ) {
		problems.push( `${ label } siteInfoRow must be a list of brand slugs` );
	} else {
		( row || [] ).forEach( ( slug, i ) => {
			if ( ! known.includes( slug ) ) {
				problems.push( `${ label } siteInfoRow brand "${ slug }" is not in the brand registry (${ known.join( ', ' ) })` );
			} else if ( row.indexOf( slug ) !== i ) {
				problems.push( `${ label } siteInfoRow lists "${ slug }" twice` );
			}
		} );
	}
	const plain = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );
	if ( undefined !== node.childAttributes && ! plain( node.childAttributes ) ) {
		problems.push( `${ label } childAttributes must be an object of attribute to value` );
	}
	if ( ( node.innerBlocks || [] ).length ) {
		problems.push( `${ label } has siteInfoRow and its own innerBlocks: the row generates its icons` );
	}
	if ( undefined !== node.childRefs ) {
		if ( ! plain( node.childRefs ) || ! Object.values( node.childRefs ).every( isStr ) ) {
			problems.push( `${ label } childRefs must be an object of brand slug to selector` );
		} else {
			Object.keys( node.childRefs ).filter( ( k ) => ! ( Array.isArray( row ) ? row : known ).includes( k ) ).forEach( ( k ) => problems.push( `${ label } childRefs names "${ k }", which siteInfoRow does not list` ) );
			if ( ! isStr( node.draftRef ) ) {
				problems.push( `${ label } childRefs needs the row draftRef as a selector string, which each icon finder is resolved inside` );
			}
		}
	}
	return problems;
}

// A pseudo-layer slot Fill does not read. A layer the draft paints is read from its element; only the block's leading layer
// may name a draft element of its own: a mark set before the block's words that the block draws as that layer
// (lib/skeleton-conserve-slots.mjs), and a layer the node's `draftLayers` names ({ slot: [ the tpl finder of each draft copy it
// may be read at ] }): a draft element the block draws as that layer (a slider's dot the draft draws as the button itself,
// lib/skeleton-current-slide.mjs::controlSlots). The copies are named so paint conservation counts them read.
const refusedLayer = ( slot, finder, draftRef, layers = {} ) => /::(before|after)$/.test( slot ) && ! Object.hasOwn( layers || {}, slot ) && ( slot !== LEADING_LAYER || JSON.stringify( finder ) === JSON.stringify( draftRef ) );

// Takes those slots off a proposed skeleton, with the states and reveals written for them, and returns one line each: the element stays unread and said, and the surface is
// still filled. A pairing may reach such a path through a calibrated part drawn as a layer.
export function dropRefusedLayers( tree ) {
	const said = [];
	for ( const { index, name, node } of skeletonNodes( tree ) ) {
		for ( const [ slot, finder ] of Object.entries( node.draftSlots || {} ) ) {
			if ( refusedLayer( slot, finder, node.draftRef, node.draftLayers ) ) {
				delete node.draftSlots[ slot ];
				// What was written about the slot goes with it: a state or a reveal naming a slot the node no longer holds is an invalid skeleton.
				for ( const held of [ 'draftSlotStates', 'draftSlotReveals', 'draftSlotGlyphs' ] ) {
					if ( node[ held ] && Object.hasOwn( node[ held ], slot ) ) {
						delete node[ held ][ slot ];
						Object.keys( node[ held ] ).length || delete node[ held ];
					}
				}
				said.push( `node ${ index } (${ name }) slot "${ slot }" is a pseudo layer paired with a draft element of its own, which Fill cannot read: left unpaired` );
			}
		}
		if ( node.draftSlots && ! Object.keys( node.draftSlots ).length ) {
			delete node.draftSlots;
			delete node.draftSlotsOnly;
		}
	}
	return said;
}

// What is wrong with a skeleton's draft keys, as readable lines (empty when sound). The style lint (R-47-10) is
// lint.mjs::lintSkeleton; this checks only what Fill itself reads.
export function skeletonProblems( tree ) {
	const problems = [];
	for ( const n of skeletonNodes( tree ) ) {
		const label = `node ${ n.index } (${ n.name })`;
		const node = n.node;
		if ( undefined !== node.draftRef && finderProblem( node.draftRef ) ) {
			problems.push( `${ label } draftRef: ${ finderProblem( node.draftRef ) }` );
		}
		( node.draftProblems || [] ).forEach( ( text ) => problems.push( `${ label } ${ text }` ) );
		if ( undefined !== node.draftSlots && ( ! node.draftSlots || 'object' !== typeof node.draftSlots || Array.isArray( node.draftSlots ) ) ) {
			problems.push( `${ label } draftSlots must be an object of slot path to finder` );
			continue;
		}
		if ( undefined !== node.draftSlotsOnly && true !== node.draftSlotsOnly ) {
			problems.push( `${ label } draftSlotsOnly must be true` );
		}
		if ( undefined !== node.draftRootApart && ( ! Array.isArray( node.draftRootApart ) || ! node.draftRootApart.every( isStr ) || undefined === node.draftRef || ! Object.keys( node.draftSlots || {} ).length ) ) {
			problems.push( `${ label } draftRootApart must be a list of property families and needs a draftRef and draftSlots` );
		}
		if ( true === node.draftSlotsOnly ) {
			if ( undefined !== node.draftRef ) {
				problems.push( `${ label } draftSlotsOnly reads its slots and not a root, so it takes no draftRef` );
			}
			if ( ! node.draftSlots || ! Object.keys( node.draftSlots ).length ) {
				problems.push( `${ label } draftSlotsOnly needs draftSlots to read` );
			}
			for ( const [ slot, finder ] of Object.entries( node.draftSlots || {} ) ) {
				'tpl' !== finderKind( finder ) && problems.push( `${ label } draftSlotsOnly slot "${ slot }" must be an exact tpl finder, which resolves without a draftRef` );
			}
		} else if ( node.draftSlots && Object.keys( node.draftSlots ).length && undefined === node.draftRef ) {
			problems.push( `${ label } has draftSlots but no draftRef` );
		}
		for ( const [ slot, finder ] of Object.entries( node.draftSlots || {} ) ) {
			if ( '' === slot ) {
				problems.push( `${ label } draftSlots has an empty slot key (the block root is the draftRef)` );
			} else if ( refusedLayer( slot, finder, node.draftRef, node.draftLayers ) ) {
				problems.push( `${ label } slot "${ slot }" names a pseudo layer: a layer is read from its element, name the element` );
			} else if ( finderProblem( finder ) ) {
				problems.push( `${ label } slot "${ slot }": ${ finderProblem( finder ) }` );
			}
		}
		if ( undefined !== node.draftBandWrappers && ( ! Array.isArray( node.draftBandWrappers ) || undefined === node.draftRef || node.draftBandWrappers.some( ( f ) => finderProblem( f ) ) ) ) {
			problems.push( `${ label } draftBandWrappers must be a list of finders on a node with a draftRef` );
		}
		// `draftSlotWrappers`: the elements round a slot's draft element whose looks the slot takes (lib/fill-slot-wrapper.mjs), each
		// { slot: a draftSlots path, ref: an exact tpl finder, looks: [ look, ... ] }.
		if ( undefined !== node.draftSlotWrappers && ( ! Array.isArray( node.draftSlotWrappers ) || node.draftSlotWrappers.some( ( w ) => ! node.draftSlots?.[ w?.slot ] || 'tpl' !== finderKind( w?.ref ) || ! Array.isArray( w?.looks ) || ! w.looks.length || ! w.looks.every( isStr ) ) ) ) {
			problems.push( `${ label } draftSlotWrappers must be a list of { slot (a draftSlots path), ref (an exact tpl finder), looks: [ look, ... ] }` );
		}
		// `draftLinkRoot`: the dissolved link round the block that sizes it (lib/skeleton-wrapper-link-slot.mjs::linkSlotOf), read
		// as the root for `looks` (lib/fill-link-root.mjs).
		if ( undefined !== node.draftLinkRoot && ( undefined === node.draftRef || 'tpl' !== finderKind( node.draftLinkRoot?.ref ) || ! Array.isArray( node.draftLinkRoot?.looks ) || ! node.draftLinkRoot.looks.length || ! node.draftLinkRoot.looks.every( isStr ) ) ) {
			problems.push( `${ label } draftLinkRoot must be { ref: an exact tpl finder, looks: [ look, ... ] } on a node with a draftRef` );
		}
		// `draftEdgeBorder`: the edge strip the block draws as its border (lib/skeleton-edge-border.mjs): the side, its width in px
		// and the elements whose padding on that side Fill shortens by that width (lib/fill-edge-border.mjs), the first that pads enough.
		if ( undefined !== node.draftEdgeBorder && ( undefined === node.draftRef || ! [ 'top', 'right', 'bottom', 'left' ].includes( node.draftEdgeBorder?.side ) || ! ( node.draftEdgeBorder.px > 0 ) || ! Array.isArray( node.draftEdgeBorder.inset ) || ! node.draftEdgeBorder.inset.length || node.draftEdgeBorder.inset.some( ( f ) => 'tpl' !== finderKind( f ) ) ) ) {
			problems.push( `${ label } draftEdgeBorder must be { side: top, right, bottom or left, px: a width above 0, inset: [ exact tpl finder, ... ] } on a node with a draftRef` );
		}
		if ( undefined !== node.draftSpaceAfter && ( undefined === node.draftRef || finderProblem( node.draftSpaceAfter ) ) ) {
			problems.push( `${ label } draftSpaceAfter must be one finder on a node with a draftRef` );
		}
		if ( undefined !== node.draftRunEnd && ( undefined === node.draftRef || finderProblem( node.draftRunEnd ) ) ) {
			problems.push( `${ label } draftRunEnd must be one finder on a node with a draftRef` );
		}
		// `draftStage`: the held stage a pinned timeline unwrapped (lib/fill-pin-stage.mjs), one finder.
		if ( undefined !== node.draftStage && ( undefined === node.draftRef || finderProblem( node.draftStage ) ) ) {
			problems.push( `${ label } draftStage must be one finder on a node with a draftRef` );
		}
		// `draftFormInset`: the dissolved body wrapper a form's steps came out of (lib/fill-form-inset.mjs), one finder.
		if ( undefined !== node.draftFormInset && ( undefined === node.draftRef || finderProblem( node.draftFormInset ) ) ) {
			problems.push( `${ label } draftFormInset must be one finder on a node with a draftRef` );
		}
		// `draftFormHeader`: the dissolved header band that held a form's own chrome (lib/fill-form-inset.mjs), one finder.
		if ( undefined !== node.draftFormHeader && ( undefined === node.draftRef || finderProblem( node.draftFormHeader ) ) ) {
			problems.push( `${ label } draftFormHeader must be one finder on a node with a draftRef` );
		}
		// `draftFieldGrid`: a form's flattened field grid (lib/fill-form-inset.mjs), one finder.
		if ( undefined !== node.draftFieldGrid && ( undefined === node.draftRef || finderProblem( node.draftFieldGrid ) ) ) {
			problems.push( `${ label } draftFieldGrid must be one finder on a node with a draftRef` );
		}
		// `draftItemHolder`: the draft element holding the items of a block that keeps them in a setting (lib/part-derive.mjs), one finder.
		if ( undefined !== node.draftItemHolder && ( undefined === node.draftRef || finderProblem( node.draftItemHolder ) ) ) {
			problems.push( `${ label } draftItemHolder must be one finder on a node with a draftRef` );
		}
		// `draftHostWrappers`: a split hero's dissolved grid wrapper and media wrapper (lib/skeleton-hero-wrappers.mjs), each an exact tpl
		// finder, with the slot of the media part the media wrapper's box folds onto.
		if ( undefined !== node.draftHostWrappers ) {
			const w = node.draftHostWrappers;
			const sound = w && 'object' === typeof w && ! Array.isArray( w ) && undefined !== node.draftRef && Object.keys( w ).every( ( k ) => [ 'grid', 'media', 'mediaSlot' ].includes( k ) ) && ( w.grid || w.media ) && [ 'grid', 'media' ].every( ( k ) => undefined === w[ k ] || 'tpl' === finderKind( w[ k ] ) ) && ( undefined === w.mediaSlot || ( isStr( w.mediaSlot ) && w.mediaSlot && w.media ) );
			sound || problems.push( `${ label } draftHostWrappers must be { grid and/or media: an exact tpl finder, mediaSlot: the media part's slot, with media } on a node with a draftRef` );
		}
		// `draftSharedBox`: the node reads the same draft element as the one block inside it that stands for the element's items
		// (lib/skeleton-write-units.mjs::buildAccordion), or a chip row's box over its filter (lib/skeleton-propose.mjs); it is a flag on a node with a draftRef.
		if ( undefined !== node.draftSharedBox && ( true !== node.draftSharedBox || undefined === node.draftRef ) ) {
			problems.push( `${ label } draftSharedBox must be true on a node with a draftRef` );
		}
		// `draftFilter`: the draft elements an accordion's own filter draws, { part id: { dc, tpl } } (lib/skeleton-rules.mjs::filterParts).
		if ( undefined !== node.draftFilter && ! ( node.draftFilter && 'object' === typeof node.draftFilter && Object.values( node.draftFilter ).length && Object.values( node.draftFilter ).every( ( p ) => isStr( p?.dc ) && isStr( p?.tpl ) ) ) ) {
			problems.push( `${ label } draftFilter must name a { dc, tpl } template element per part` );
		}
		// `draftUnrendered`: the draft element of a block the page never rendered, and the rendered one whose stated look is the same
		// (lib/form-scif-fields.mjs::styledAs): `tpl` a template key, `like` an instance key. Fill reads nothing for the node and
		// takes `like` as its look.
		if ( undefined !== node.draftUnrendered && ! ( parseTemplateKey( node.draftUnrendered?.tpl ) && parseTplKey( node.draftUnrendered?.like ) && undefined === node.draftRef ) ) {
			problems.push( `${ label } draftUnrendered must be { tpl (a template key), like (an instance key) } on a node with no draftRef` );
		}
		// `draftAbsorbed`: the slots whose draft element is a wrapper the block absorbed (lib/skeleton-absorb-wrapper.mjs), nested
		// inside the draftRef element, whose padding Fill sums with the root's (lib/fill-absorbed.mjs).
		if ( undefined !== node.draftAbsorbed && ( ! Array.isArray( node.draftAbsorbed ) || node.draftAbsorbed.some( ( s ) => ! node.draftSlots?.[ s ] ) ) ) {
			problems.push( `${ label } draftAbsorbed must be a list of draftSlots paths` );
		}
		// `draftOverlay`: the layers the block took in as its overlay (lib/skeleton-overlay-layer.mjs), in drawing order, the
		// last of them the draft element of the overlay's slot; a stack in the host's own gradient (`base`) names the host's own
		// slot ('') and its draftRef stands for it.
		if ( undefined !== node.draftOverlay && ( 'string' !== typeof node.draftOverlay?.slot || ! node.draftOverlay.setting || ! Array.isArray( node.draftOverlay.layers ) || ! node.draftOverlay.layers.length || ( node.draftOverlay.base ? '' !== node.draftOverlay.slot || undefined === node.draftRef : ! node.draftOverlay.slot || JSON.stringify( node.draftOverlay.layers.at( -1 ) ) !== JSON.stringify( node.draftSlots?.[ node.draftOverlay.slot ] ) ) ) ) {
			problems.push( `${ label } draftOverlay must name its slot and setting and list its layers, the last the slot's draft element` );
		}
		// `draftPieceParts`: the draft elements a template piece's block takes over as its located parts ({ "<shop part id>": [ tpl
		// finder ] }, lib/template-piece-buybox.mjs::place), named for the paint conservation check only: no target, never measured.
		if ( undefined !== node.draftPieceParts && ( ! node.draftPieceParts || 'object' !== typeof node.draftPieceParts || Array.isArray( node.draftPieceParts ) || Object.values( node.draftPieceParts ).some( ( l ) => ! Array.isArray( l ) || ! l.length || l.some( ( f ) => 'tpl' !== finderKind( f ) || finderProblem( f ) ) ) ) ) {
			problems.push( `${ label } draftPieceParts must be an object of part id to a list of tpl finders` );
		}
		if ( undefined !== node.widthAlternatives && ( ! Array.isArray( node.widthAlternatives ) || undefined === node.draftRef || node.widthAlternatives.some( ( a ) => ! parseTplKey( a?.key ) || ! Array.isArray( a.shown ) || ! a.shown.length ) ) ) {
			problems.push( `${ label } widthAlternatives must be a list of { key, shown } (a draft element key and the widths it is drawn at) on a node with a draftRef` );
		}
		// An alternative's `slots` ({ <draftSlots path>: the draft key of the element that stands for the slot's element where the alternative is drawn }).
		for ( const a of Array.isArray( node.widthAlternatives ) ? node.widthAlternatives : [] ) {
			undefined !== a?.slots && ( ! a.slots || 'object' !== typeof a.slots || Array.isArray( a.slots ) || Object.entries( a.slots ).some( ( [ slot, key ] ) => ! node.draftSlots?.[ slot ] || ! parseTplKey( key ) ) )
				&& problems.push( `${ label } widthAlternatives slots must map draftSlots paths of the node to draft element keys` );
		}
		if ( undefined !== node.draftLayers && ( ! node.draftLayers || 'object' !== typeof node.draftLayers || Array.isArray( node.draftLayers ) || Object.entries( node.draftLayers ).some( ( [ p, copies ] ) => ! node.draftSlots?.[ p ] || ! /::(before|after)$/.test( p ) || ! Array.isArray( copies ) || copies.some( ( f ) => 'tpl' !== finderKind( f ) ) ) ) ) {
			problems.push( `${ label } draftLayers must map draftSlots paths that each end in a pseudo layer to lists of tpl finders` );
		}
		if ( undefined !== node.draftItemTexts ) {
			const list = node.draftItemTexts && 'object' === typeof node.draftItemTexts && ! Array.isArray( node.draftItemTexts ) ? Object.entries( node.draftItemTexts ) : [];
			( undefined === node.draftRef || ! list.length || list.some( ( [ n, finder ] ) => ! /^[1-9]\d*$/.test( n ) || finderProblem( finder ) ) )
				&& problems.push( `${ label } draftItemTexts must map item numbers to finders on a node with a draftRef` );
		}
		// A strip's items: the block's item part (a class path) and, for an item that is one wording of its label, the widths that wording is drawn at.
		if ( undefined !== node.draftItems ) {
			const di = node.draftItems;
			const items = Object.keys( node.draftSlots || {} ).filter( ( p ) => p.startsWith( ITEM_SLOT ) );
			( ! di || 'object' !== typeof di || ! /^\.[\w-]+$/.test( di.part ?? '' ) || ( undefined !== di.separator && ! /^\.[\w-]+$/.test( di.separator ) ) || ! items.length
				|| ( undefined !== di.shown && ( ! di.shown || 'object' !== typeof di.shown || Object.entries( di.shown ).some( ( [ n, w ] ) => ! node.draftSlots[ `${ ITEM_SLOT }${ n }` ] || ! Array.isArray( w ) || ! w.length || w.some( ( x ) => ! Number.isFinite( x ) ) ) ) ) )
				&& problems.push( `${ label } draftItems must be { part (a class path), separator? (a class path), shown? ({ <item number>: [ widths ] } naming draftSlots '>item:<n>' targets) } on a node with '>item:<n>' draftSlots` );
		}
		for ( const [ slot, state ] of Object.entries( node.draftSlotStates || {} ) ) {
			if ( ! node.draftSlots?.[ slot ] || ! isStr( state ) ) {
				problems.push( `${ label } draftSlotStates "${ slot }" must name a draftSlots path and a state word` );
			}
		}
		for ( const slot of Object.keys( node.draftSlotGlyphs || {} ) ) {
			if ( ! node.draftSlots?.[ slot ] ) {
				problems.push( `${ label } draftSlotGlyphs "${ slot }" must name a draftSlots path` );
			}
		}
		for ( const [ slot, reveal ] of Object.entries( node.draftSlotReveals || {} ) ) {
			if ( ! node.draftSlots?.[ slot ] || ! isStr( reveal?.component ) || ! reveal.keys || 'object' !== typeof reveal.keys || ! Object.keys( reveal.keys ).length ) {
				problems.push( `${ label } draftSlotReveals "${ slot }" must name a draftSlots path and the state that shows it ({ component, keys })` );
			}
		}
		// `draftReveal`: the draft state ({ component, keys }) that shows this node's elements, all of them (a tab's panel the draft shows only
		// while that tab is chosen): each target of the node is read with the draft in it (lib/fill-read.mjs::readRevealed).
		if ( undefined !== node.draftReveal && ( ! isStr( node.draftReveal?.component ) || ! node.draftReveal.keys || 'object' !== typeof node.draftReveal.keys || ! Object.keys( node.draftReveal.keys ).length ) ) {
			problems.push( `${ label } draftReveal must be the state that shows it ({ component, keys })` );
		}
		if ( undefined !== node.draftFingerprint && ! ( node.draftFingerprint && 'object' === typeof node.draftFingerprint && isStr( node.draftFingerprint.tag ) ) ) {
			problems.push( `${ label } draftFingerprint must be { tag, cls, styleHash }` );
		}
		// `unmapped`: the settings a skeleton rule could not read from the draft ({ property, reason }), listed in Fill's UNMAPPED rows
		// for a node Fill cannot read (the basket count row, lib/template-piece-woo-layout.mjs::countRow).
		if ( undefined !== node.unmapped && ( ! Array.isArray( node.unmapped ) || node.unmapped.some( ( u ) => ! isStr( u?.property ) || ! isStr( u?.reason ) ) ) ) {
			problems.push( `${ label } unmapped must be a list of { property, reason }` );
		}
		problems.push( ...handoverProblems( node.handover, label ), ...rowProblems( node, label ) );
	}
	return problems;
}

// Fill's unread rows with a row for each target whose reveal state reached nothing at any width: its settings are kept, and the
// reason names the state. nodes: skeletonNodes; widths: the read's { width: { id: snapshot } }; blockOf( index ): { node, block }.
export function unreachedReveals( { nodes, widths, unread, blockOf } ) {
	const reads = Object.values( widths || {} );
	const rows = [ ...unread ];
	for ( const t of nodes.flatMap( ( n ) => n.targets ).filter( ( x ) => x.reveal && reads.every( ( w ) => ! w[ x.id ] || w[ x.id ].missing ) ) ) {
		const at = blockOf( t.index );
		const same = rows.findIndex( ( u ) => u.node === at.node && u.slot === t.slot );
		const reason = `the state that shows it (${ t.reveal.component } ${ JSON.stringify( t.reveal.keys ?? t.reveal.calls ) }) reached no element at any width, so it was not read`;
		const row = { kind: 'element', settings: [], ...( same < 0 ? {} : rows[ same ] ), ...at, slot: t.slot, reason };
		rows.splice( same < 0 ? rows.length : same, same < 0 ? 0 : 1, row );
	}
	return rows;
}

// `draftFingerprint` ({ tag, cls, styleHash }) is the skeleton writer's record of the draft element a tpl finder names;
// Fill moves it into the surface's origin map (originMap) and strips it with the other draft keys.
const DRAFT_KEYS = [ 'draftRef', 'draftSlotsOnly', 'draftSlots', 'draftSlotStates', 'draftSlotGlyphs', 'draftBandWrappers', 'draftSpaceAfter', 'draftRunEnd', 'draftHostWrappers', 'draftStage', 'draftFormBody', 'draftFormInset', 'draftFormHeader', 'draftFieldGrid', 'draftAbsorbed', 'draftSharedBox', 'draftFilter', 'draftUnrendered', 'draftOverlay', 'draftLinkRoot', 'draftSlotWrappers', 'draftRootApart', 'draftEdgeBorder', 'draftPieceParts', 'draftFingerprint', 'draftItems', 'draftItemTexts', 'draftSlotReveals', 'draftReveal', 'itemTemplate', 'draftLayers', 'loopItem', 'loopCell', 'eachRecord', 'widthAlternatives', 'handover', 'unmapped', ...ROW_KEYS ];
// The draft element holding a block's items (lib/part-derive.mjs): a draft key too, dropped from the tree Fill writes.
const ITEM_HOLDER_KEY = 'draftItemHolder';

// The origin map of a skeleton: for every node whose draftRef is a tpl finder, { [cr-ref]: { tpl, fingerprint, slots } }
// (slots: the slot path to the tpl key of each tpl slot finder). `refs[i]` is the cr-ref of node i (tree.mjs::refOf).
// A node with a selector or other finder is not in the map: only a tpl finder names one draft element for good.
export function originMap( nodes, refs ) {
	const out = {};
	for ( const n of nodes ) {
		const f = n.node.draftRef;
		// A block that reads its parts alone (draftSlotsOnly) has no element of its own: its parts are kept under `slotsOnly`, with no
		// `tpl`, so nothing pairs the block itself (lib/apply-chrome-state.mjs::openStatusTarget reads one part's element).
		if ( true === n.node.draftSlotsOnly && refs[ n.index ] ) {
			const own = Object.entries( n.node.draftSlots || {} ).filter( ( [ , sf ] ) => 'tpl' === finderKind( sf ) ).map( ( [ k, sf ] ) => [ k, sf.tpl ] );
			own.length && ( out[ refs[ n.index ] ] = { slotsOnly: Object.fromEntries( own ) } );
		}
		if ( 'tpl' !== finderKind( f ) || ! refs[ n.index ] ) {
			continue;
		}
		const slots = Object.fromEntries( Object.entries( n.node.draftSlots || {} ).filter( ( [ k, sf ] ) => ! k.startsWith( ITEM_SLOT ) && 'tpl' === finderKind( sf ) ).map( ( [ k, sf ] ) => [ k, sf.tpl ] ) );
		// The settings the skeleton decided from the draft (`decided`): Solve never writes over them (solve.mjs::writeRound `owned`).
		const decided = n.node.decided && Object.keys( n.node.decided ).length ? { decided: structuredClone( n.node.decided ) } : {};
		out[ refs[ n.index ] ] = { tpl: f.tpl, fingerprint: n.node.draftFingerprint || null, ...( Object.keys( slots ).length ? { slots } : {} ), ...( n.node.draftReveal ? { reveal: n.node.draftReveal } : {} ), ...( n.node.siteTrail ? { siteTrail: true } : {} ), ...decided };
	}
	return out;
}

// The skeleton with each Site Info row node expanded into its `sgs/icon` innerBlocks: `{ iconSource: 'brand', brandName,
// metadata.bindings.linkUrl -> sgs/site-info <registry siteInfoKey>, ...childAttributes }`. The Fill-only keys stay on the
// node (cleanTree strips them). Run skeletonProblems first: an unknown slug is a problem there. The input is not changed.
export function expandSiteInfoRows( tree ) {
	const brands = brandRegistry();
	const go = ( list ) => list.map( ( node ) => {
		const out = { ...node };
		if ( node.innerBlocks ) {
			out.innerBlocks = go( node.innerBlocks );
		}
		if ( hasRow( node ) ) {
			const slugs = node.siteInfoRow ?? brands.map( ( b ) => b.slug );
			out.innerBlocks = slugs.map( ( slug ) => {
				const brand = brands.find( ( b ) => b.slug === slug );
				const child = {
					name: 'sgs/icon',
					attributes: structuredClone( { iconSource: 'brand', brandName: slug, metadata: { bindings: { linkUrl: { source: 'sgs/site-info', args: { key: brand?.siteInfoKey } } } }, ...( node.childAttributes || {} ) } ),
				};
				if ( node.childRefs?.[ slug ] && isStr( node.draftRef ) ) {
					child.draftRef = `${ node.draftRef } ${ node.childRefs[ slug ] }`;
					child.draftSlots = { [ ROW_GLYPH_SLOT ]: ROW_GLYPH_FINDER };
				}
				return child;
			} );
		}
		return structuredClone( out );
	} );
	return go( tree );
}

// A copy of the tree without the draft keys: what Fill writes, and what wp-build-page.js receives.
export function cleanTree( tree ) {
	const go = ( list ) => list.map( ( n ) => {
		const out = Object.fromEntries( Object.entries( structuredClone( n ) ).filter( ( [ k ] ) => ! DRAFT_KEYS.includes( k ) && ITEM_HOLDER_KEY !== k ) );
		out.innerBlocks = go( n.innerBlocks || [] );
		return out;
	} );
	return go( tree );
}
