// Fill's root-down resolution (FR-47-4 steps 2 and 3): every node and slot of the skeleton, every property that differs
// from what the node already shows, written through the resolver; spacing ownership decided per tier from rendered
// gaps; presence, words and links from calibration; what no setting can hold listed as UNMAPPED, and what lives outside
// the tree as handover.
import { leadingGap } from './fill-leading-gap.mjs';
import { emGlyphSize } from './fill-em-glyph.mjs';
import { LEADING_LAYER } from './skeleton-conserve-slots.mjs';
import { blockSchema, LOOSE } from './resolve.mjs';
import { setAttr, refOf } from './tree.mjs';
import { knownPaths, OWNED, VETOED } from './fill-prop.mjs';
import { variantOf, withoutAbsent } from './fill-item-variant.mjs';
import { hidingValues, presenceDecisions, textDecisions, linkDecisions } from './fill-presence.mjs';
import { partPresenceDecisions } from './fill-appearing.mjs';
import { linkAttrDecisions, blockSupportsAnchor } from './fill-link-attrs.mjs';
import { mediaDecisions, mediaAt, captionOf, factImage, pictureSlotOf, pictureSettles, withSizing, pictureRects } from './fill-media.mjs';
import { loadLaterWrites } from './media/load-later.mjs';
import { blockMediaSlots } from './media/slots.mjs';
import { elementsInside, withoutHeldIcons, withoutPartDrawings } from './media/held-icon.mjs';
import { ownPartMedia } from './media/own-part.mjs';
import { mapDecisions } from './fill-map.mjs';
import { iconDecisions } from './fill-icon.mjs';
import { listMarkerDecisions } from './fill-list-marker.mjs';
import { GLYPH_SPACE, glyphSpace, trailingGlyph } from './fill-item-gate.mjs';
import { itemLineDecisions, linePitch, LINES, rowEdges } from './fill-item-lines.mjs';
import { liftedSlots } from './fill-slot-wrapper.mjs';
import { handoverEntry } from './fill-handover.mjs';
import { unreadOf } from './fill-unread.mjs';
import { ownedSwitches } from './fill-hover-cover.mjs';
import { fillBand } from './fill-band.mjs';
import { textShrink } from './fill-text-shrink.mjs';
import { fillVisibleCount } from './fill-visible-count.mjs';
import { scrollRow } from './fill-scroll-row.mjs';
import { carouselTrack } from './fill-carousel-track.mjs';
import { placeCapped } from './fill-capped-place.mjs';
import { placeStretched } from './fill-stretched-width.mjs';
import { placeSharedBox } from './fill-shared-box.mjs';
import { soleAxis } from './fill-sole-axis.mjs';
import { crossCentre, crossStart, crossStretch } from './fill-cross-start.mjs';
import { splitMediaAlign } from './fill-split-align.mjs';
import { lookValues } from './fill-look-values.mjs';
import { parseTemplateKey, templateKey, templateKeyOf } from './fact-key.mjs';
import { absentByDefault, withoutOmittedAbsences } from './fill-fixture.mjs';
import { hasRow } from './fill-skeleton.mjs';
import { liftRow } from './fill-row-lift.mjs';
import { brandGlyphRow } from './fill-brand-glyph.mjs';
import { json, makeState, snapsOf, planSpacing, listLostSpacing, baselineSourceFn } from './fill-resolve-state.mjs';
import { menuPaints } from './fill-host-paint.mjs';
import { MEGA_ALIGN } from './fill-mega-align.mjs';
import { fillElement, unmapped } from './fill-resolve-element.mjs';
import { partsAbove } from './fill-part-inherit.mjs';
import { completePaint } from './css-families.mjs';
import { makeSettle } from './fill-held.mjs';
import { hostFillWrites, partWideWrites } from './fill-ancestor.mjs';
import { childHeld, childHeldWrites, rootApartWrites } from './fill-child-held.mjs';
import { initialKeeps } from './fill-initial-keeps.mjs';
import { openCopyRest } from './fill-open-copy.mjs';
import { calibrationForNode, placedParts } from './paint-state.mjs';
import { withNamedParts } from './setting-record.mjs';

const PSEUDO_LAYERS = [ '::before', '::after' ];

// The width a node's content (presence, words, links, icon, image) is read at: 1440 where the node is drawn there, else the
// widest read width it is drawn at (an element shown only on phones, a width variant hidden from 768). Every part of the
// node is judged at that one width.
const CONTENT_WIDTHS = [ 1440, 768, 375 ];
export function contentWidth( st, rec ) {
	const root = rec.targets.find( ( t ) => '' === t.slot ) ?? rec.targets[ 0 ];
	return CONTENT_WIDTHS.find( ( w ) => {
		const s = root && st.reads.widths[ w ]?.[ root.id ];
		return !! s && ! s.missing;
	} ) ?? 1440;
}

// The characters a draft draws a star with when it draws no svg (a rating row typed as text). Only a star is a text glyph that stands for
// a block part: a tick, arrow, caret or phone sign typed into a label or list item's words is that element's own icon, which the block's
// own glyph would repeat, so it never withdraws the evidence that the block's glyph is absent.
const TEXT_STAR = /[\u2605\u2606\u2729-\u2735\u2B50-\u2B52\u{1F31F}\u{1F320}]/gu;
// A presence path of a rating's star part: the glyph a text star stands for.
const STAR_PART = /star|rating/i;

// The draft's evidence that a block's own glyph is absent: a presence path that is an inline svg or holds one (the icon a
// business line or a list item draws beside its words), named by no target of the node, is false when the draft's own element
// holds no glyph at any width it is drawn at: no inline svg, and, for a star part (STAR_PART), no text star (TEXT_STAR) in its words. An icon the draft draws beside the element, as a block of its own, is not this
// block's icon. Paths a target names keep their own evidence. cal: the block's calibration; readAt( target, width ): a read.
// others: the root targets of the surface's other nodes. A root element the node shares with other nodes (a menu half read at
// the group that also holds the phone, account and bag blocks) holds their glyphs too: the glyphs of the outermost other nodes
// drawn inside it (each another element, its box inside the root's) are theirs, not this block's.
// A node that reads only its slots (`draftSlotsOnly`: the right half of a split menu, whose group also holds the phone, account
// and bag) has no root target: the glyphs it holds are those of the elements its slots read (each less the other nodes' glyphs inside it),
// summed, and a slot read with no glyph count gives no evidence.
export function glyphEvidence( { cal, targets = [], readAt = () => null, others = [] } ) {
	const drawn = ownGlyphReads( { targets, readAt, others } );
	if ( ! drawn.length || drawn.some( ( s ) => ! Number.isInteger( s.glyphs ) || s.glyphs > 0 ) ) {
		return {};
	}
	const starsDrawn = drawn.some( ( s ) => s.stars > 0 );
	const named = new Set( targets.map( ( t ) => LOOSE( t.slot ?? '' ) ) );
	const paths = Object.values( cal?.presence || {} ).flatMap( ( e ) => [ ...( e.shows || [] ), ...( e.hides || [] ) ] );
	const glyph = ( p ) => / > svg(?: > |$)|^svg(?: > |$)/.test( LOOSE( p ) ) || paths.some( ( q ) => LOOSE( q ) === `${ LOOSE( p ) } > svg` );
	// A target on the box that directly holds the svg draws the glyph: whatever is in that box (a typed arrow, a shape) is the icon.
	const boxed = ( p ) => named.has( LOOSE( p ).replace( /( > |^)svg( > .*)?$/, '' ) );
	return Object.fromEntries( paths.filter( ( p ) => glyph( p ) && ! named.has( LOOSE( p ) ) && ! ( / > svg( > |$)/.test( LOOSE( p ) ) && boxed( p ) ) && ! ( starsDrawn && STAR_PART.test( p ) ) ).map( ( p ) => [ p, false ] ) );
}

// The image parts the block prints that the draft draws as an inline drawing: the part is missing at every width where the node's own
// element holds an inline svg (a logo that is a custom element whose script writes the svg into it, where the block prints an
// image). The drawing is that image, so its absence says nothing of the link or picture around it; the part's evidence is dropped
// (neither drawn nor lacking). Returns the slots. targets, readAt: as glyphEvidence.
const IMAGE_PART = /(?:^| > )\.sgs-media-el$/;
export function drawingForImage( { targets = [], readAt = () => null } ) {
	const root = targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const drawing = root && CONTENT_WIDTHS.some( ( w ) => {
		const s = readAt( root, w );
		return !! s && ! s.missing && Number.isInteger( s.glyphs ) && s.glyphs > 0;
	} );
	if ( ! drawing ) {
		return [];
	}
	return targets.filter( ( t ) => IMAGE_PART.test( LOOSE( t.slot ?? '' ) ) && CONTENT_WIDTHS.every( ( w ) => ! readAt( t, w ) || readAt( t, w ).missing ) ).map( ( t ) => t.slot );
}

// How many glyphs the draft's own element holds at its most (null when no read counts them): a row of stars is the count of its glyphs.
export function glyphsHeld( { targets = [], readAt = () => null, others = [] } ) {
	const counts = ownGlyphReads( { targets, readAt, others } ).map( ( s ) => s.glyphs + ( s.stars ?? 0 ) );
	return counts.length && counts.every( Number.isInteger ) ? Math.max( ...counts ) : null;
}

// The glyph count of the node's own element at each width it is drawn at (a read with a count; see glyphEvidence): `glyphs` its inline
// svgs, `stars` the text stars of its words.
function ownGlyphReads( { targets = [], readAt = () => null, others = [] } ) {
	// A star the draft draws as a text character is a star too: the element's words hold it, and no svg does.
	const textStars = ( s ) => ( String( s?.words ?? '' ).match( TEXT_STAR ) || [] ).length;
	const root = targets.find( ( t ) => '' === ( t.slot ?? '' ) );
	const inside = ( a, b ) => a && b && a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
	const sameElement = ( t, of ) => null != of.finder && JSON.stringify( t.finder ?? null ) === JSON.stringify( of.finder );
	// The glyphs one read holds that no other node's root holds.
	const ownOf = ( target, w ) => {
		const s = readAt( target, w );
		if ( ! s || s.missing ) {
			return null;
		}
		if ( ! Number.isInteger( s.glyphs ) ) {
			return s;
		}
		const kids = others.filter( ( t ) => ! sameElement( t, target ) ).map( ( t ) => readAt( t, w ) ).filter( ( k ) => k && ! k.missing && Number.isInteger( k.glyphs ) && k.rect && inside( k.rect, s.rect ) );
		const outer = kids.filter( ( k ) => ! kids.some( ( o ) => o !== k && inside( k.rect, o.rect ) && ! inside( o.rect, k.rect ) ) );
		return { ...s, glyphs: s.glyphs - outer.reduce( ( n, k ) => n + k.glyphs, 0 ), stars: textStars( s ) - outer.reduce( ( n, k ) => n + textStars( k ), 0 ) };
	};
	const slots = targets.filter( ( t ) => '' !== ( t.slot ?? '' ) );
	const own = ( w ) => {
		if ( root ) {
			return ownOf( root, w );
		}
		const reads = slots.map( ( t ) => ownOf( t, w ) ).filter( Boolean );
		return reads.length ? { glyphs: reads.reduce( ( n, s ) => n + s.glyphs, 0 ), stars: reads.reduce( ( n, s ) => n + ( s.stars ?? 0 ), 0 ) } : null; // a read with no count sums to NaN: no evidence
	};
	return root || slots.length ? CONTENT_WIDTHS.map( own ).filter( Boolean ) : [];
}

// The settings a node's styling answers never change: what the skeleton's rule chose from the draft's structure (its
// `decided`, a word-only item style) and what a content writer decided before (lib/fill-prop.mjs::OWNED). Registered on the node.
export function ownedSettings( node, skeletonNode ) {
	const owned = { ...( skeletonNode?.decided || {} ), ...( OWNED.get( node ) ?? {} ) };
	skeletonNode?.decided && OWNED.set( node, owned );
	return owned;
}

// A setting the skeleton's rule decided that paints a CSS property cannot sit among the skeleton's attributes (R-47-10,
// lint.mjs::lintSkeleton), so Fill writes it onto the node. It is written for every node the skeleton carries one on, read or not:
// a node with no draft element of its own (the basket count row), one the draft hides at every width and one with no calibration
// still hold the rule's decision, which no reader could supply.
function writeDecided( st, rec, ref ) {
	const node = st.flat[ rec.index ];
	const skeletonNode = st.nodes[ rec.index ].node;
	ownedSettings( node, skeletonNode );
	for ( const [ attr, value ] of Object.entries( skeletonNode?.decided || {} ) ) {
		if ( json( value ) !== json( node.attributes?.[ attr ] ) ) {
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(decided)', attr, before, after, widths: [], how: 'decided' } );
		}
	}
}

// A node Fill does not read (no draft element of its own, hidden at every width, uncalibrated) still hands over what its skeleton
// declared lives outside the tree: the draft has nothing to show for it, so the entry carries the declared detail as its evidence.
function carryHandover( st, rec, ref ) {
	for ( const h of st.nodes[ rec.index ].node?.handover || [] ) {
		st.out.handover.push( handoverEntry( { owner: h.owner, kind: h.kind, node: ref, block: rec.name, slot: h.slot ?? '', evidence: { key: h.kind, draft: h.detail, width: 1440 }, reason: h.detail } ) );
	}
}

// The settings a node's skeleton could not read from the draft (`unmapped`, [ { property, reason } ]) are UNMAPPED rows, for every
// node: the block has the setting, the draft did not give its value, and a node with no draft element (the basket count row) has
// no read to report it.
function carryUnmapped( st, rec, ref ) {
	for ( const u of st.nodes[ rec.index ].node?.unmapped || [] ) {
		unmapped( st, rec, ref, { property: u.property, value: '', reason: u.reason } );
	}
}

// The draft component a node's own element is written in, or null.
const componentOf = ( rec ) => parseTemplateKey( templateKeyOf( rec.node?.draftRef?.tpl ) )?.dc ?? null;

// The template keys of every element inside the draft elements another node's own filter draws (`draftFilter`).
function partsOfOthers( st, rec ) {
	const named = new Set( st.nodes.filter( ( r ) => r !== rec && r.node?.draftFilter ).flatMap( ( r ) => Object.values( r.node.draftFilter ).map( templateKey ) ) );
	return elementsInside( st.inventory?.elements ?? [], named );
}

// Presence, words and links for one node's elements, and its declared handover (step 5).
function fillContent( st, rec, ref, cal ) {
	const node = st.flat[ rec.index ];
	const skeletonNode = st.nodes[ rec.index ].node;
	const at = contentWidth( st, rec );
	const atDesktop = Object.fromEntries( rec.targets.map( ( t ) => [ t.slot, st.reads.widths[ at ]?.[ t.id ] ] ) );
	// A part is present when the draft draws it at any read width: which widths show it is the width gate's and the block's
	// own (a burger drawn only below the nav's collapse point is present).
	const drawn = Object.fromEntries( rec.targets.filter( ( t ) => '' !== t.slot ).map( ( t ) => [ t.slot, CONTENT_WIDTHS.some( ( w ) => {
		const s = st.reads.widths[ w ]?.[ t.id ];
		return !! s && ! s.missing;
	} ) ] ) );
	Object.assign( drawn, glyphEvidence( { cal, targets: rec.targets, readAt: ( t, w ) => st.reads.widths[ w ]?.[ t.id ], others: st.nodes.filter( ( r ) => r !== rec ).map( ( r ) => r.targets.find( ( t ) => '' === t.slot ) ).filter( Boolean ) } ) );
	// A part the block prints as an image that the draft draws as an inline drawing is not absent (the link or picture around it stays).
	for ( const slot of drawingForImage( { targets: rec.targets, readAt: ( t, w ) => st.reads.widths[ w ]?.[ t.id ] } ) ) {
		delete drawn[ slot ];
	}
	// The draft lacking a part the block already omits (the rating its showRating switch leaves off) says nothing for a setting that
	// would hide it: no variant is chosen for hiding what is not drawn.
	const evidence = st.db ? withoutOmittedAbsences( drawn, absentByDefault( st, rec.name, cal, blockSchema( rec.name ) || {}, node.attributes || {} ) ) : drawn;
	const words = Object.fromEntries( Object.entries( atDesktop ).filter( ( [ , s ] ) => s && ! s.missing ).map( ( [ slot, s ] ) => [ slot, s.words ] ) );
	const hrefs = Object.fromEntries( Object.entries( atDesktop ).filter( ( [ , s ] ) => s && ! s.missing ).map( ( [ slot, s ] ) => [ slot, s.href ] ) );
	const linkFacts = Object.fromEntries( Object.entries( atDesktop ).filter( ( [ , s ] ) => s && ! s.missing && ( s.target || s.rel || s.id || s.ariaLabel ) ).map( ( [ slot, s ] ) => [ slot, { target: s.target, rel: s.rel, id: s.id, ariaLabel: s.ariaLabel, imageName: s.imageName ?? null } ] ) );
	const local = [];
	// The settings a content writer decided from the draft (an icon's source from its mark) are this node's own: no styling
	// answer of the resolver may change them (lib/fill-prop.mjs::OWNED).
	const owned = ownedSettings( node, skeletonNode );
	const take = ( r ) => {
		Object.assign( owned, r.decided || {} );
		Object.keys( owned ).length && OWNED.set( node, owned );
		for ( const w of r.writes ) {
			if ( json( w.value ) !== json( node.attributes?.[ w.attr ] ) ) {
				const { before, after } = setAttr( node, w );
				st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(content)', attr: w.attr, before, after, widths: [], how: 'content' } );
			}
		}
		st.out.notes.push( ...r.notes.map( ( n ) => `${ ref } ${ rec.name }: ${ n }` ) );
		st.out.images.push( ...( r.checks || [] ).map( ( c ) => ( { node: ref, index: rec.index, block: rec.name, slot: '', draftId: null, ...c } ) ) );
		local.push( ...r.unmapped.map( ( u ) => ( { node: ref, block: rec.name, ...u } ) ) );
		// A link setting bound to Site Info: the draft address stays in the setting as the fallback, and Site Info is handed it.
		for ( const h of r.handover || [] ) {
			st.out.handover.push( handoverEntry( { owner: 'site-info', kind: 'link', node: ref, block: rec.name, slot: h.slot, evidence: { key: h.attr, draft: h.address, width: at, siteInfoKey: h.siteInfoKey }, reason: `${ h.attr } is bound to Site Info "${ h.siteInfoKey }"; the draft links to ${ h.address }, kept as the fallback. Fill Site Info "${ h.siteInfoKey }" from it` } ) );
		}
	};
	const absent = [ 'presence', 'text', 'link' ].filter( ( k ) => ! cal?.[ k ] );
	if ( absent.length && ! st.notedBlocks.has( rec.name ) ) {
		st.notedBlocks.add( rec.name );
		st.out.notes.push( `${ rec.name }: calibration has no ${ absent.join( ', ' ) } key, so those were not judged for this block (recalibrate it to read them)` );
	}
	// A setting the node owns (a loop card's variant, lib/fill-item-template.mjs) counts as held: presence evidence never changes it.
	take( presenceDecisions( { calibration: cal, schema: blockSchema( rec.name ), attributes: { ...owned, ...( node.attributes || {} ) }, evidence } ) );
	// A part that prints only under a boolean setting, drawn by the draft, switches that setting on (lib/fill-appearing.mjs::partPresenceDecisions).
	take( partPresenceDecisions( { calibration: cal, schema: blockSchema( rec.name ), attributes: { ...owned, ...( node.attributes || {} ) }, evidence } ) );
	// A value of a mode setting that hides a part the draft draws is never chosen for a look (a card's display picking the variant that drops its stars).
	const hiding = hidingValues( { calibration: cal, evidence, glyphs: glyphsHeld( { targets: rec.targets, readAt: ( t, w ) => st.reads.widths[ w ]?.[ t.id ], others: st.nodes.filter( ( r ) => r !== rec ).map( ( r ) => r.targets.find( ( t ) => '' === t.slot ) ).filter( Boolean ) } ) } );
	Object.keys( hiding ).length && VETOED.set( node, hiding );
	take( textDecisions( { calibration: cal, attributes: node.attributes || {}, slots: words, leaf: 0 === rec.children.length, schema: blockSchema( rec.name ) } ) );
	take( linkDecisions( { calibration: cal, attributes: node.attributes || {}, slots: hrefs, origin: st.origin, pages: st.pages, draftLink: st.draftLink ?? null } ) );
	take( linkAttrDecisions( { calibration: cal, schema: blockSchema( rec.name ) || {}, anchor: blockSupportsAnchor( rec.name ), attributes: node.attributes || {}, slots: linkFacts, imageAlts: blockMediaSlots( rec.name ).filter( ( s ) => 'content' === s.context && s.alt ).map( ( s ) => s.alt ), pictureSlot: pictureSlotOf( atDesktop ) } ) );
	// The fact record speaks for the element the image is drawn by: the target whose slot is the image's own (a nested image names its slot).
	// The node's own picture also carries the sizing its slot holds (the ratio and the height, lib/media/write.mjs).
	const rootId = rec.targets.find( ( t ) => '' === t.slot )?.id;
	const parentId = null === rec.parent ? null : st.nodes?.[ rec.parent ]?.targets.find( ( t ) => '' === t.slot )?.id;
	const icon = iconDecisions( { svg: atDesktop[ '' ]?.svg ?? null, schema: blockSchema( rec.name ), attributes: node.attributes || {}, href: hrefs[ '' ] ?? '' } );
	// A drawing the node's icon setting holds is no picture of the block (lib/media/held-icon.mjs).
	const held = [ ...Object.values( node.attributes || {} ), ...icon.writes.map( ( w ) => w.value ) ];
	// A drawing inside an accordion's search box that stands in this block is the accordion's (`draftFilter`), not this block's picture.
	const othersParts = partsOfOthers( st, rec );
	const reads = Object.fromEntries( CONTENT_WIDTHS.map( ( w ) => [ w, withoutHeldIcons( withoutPartDrawings( mediaAt( Object.fromEntries( rec.targets.map( ( t ) => [ t.slot, st.reads.widths[ w ]?.[ t.id ] ] ) ) ), componentOf( rec ), othersParts ), held ).map( ( entry ) => ( rootId ? withSizing( { entry, snap: st.reads.widths[ w ]?.[ rootId ], declared: st.reads.declared?.[ w ]?.[ rootId ], parentSnap: parentId ? st.reads.widths[ w ]?.[ parentId ] : null, parentDeclared: parentId ? st.reads.declared?.[ w ]?.[ parentId ] : null } ) : entry ) ) ] ) );
	// Where the node's element shows several pictures at a width, the block's one media setting drawn in a part of its own (a flow's
	// header logo beside its help note's icon) takes only that part's media (lib/media/own-part.mjs).
	const ownPart = Object.values( reads ).some( ( list ) => list.length > 1 ) && ownPartMedia( { slots: blockMediaSlots( rec.name ), settings: cal?.settings || {}, targets: rec.targets, readAt: ( t, w ) => st.reads.widths[ w ]?.[ t.id ], widths: CONTENT_WIDTHS } );
	ownPart && Object.keys( reads ).forEach( ( w ) => ( reads[ w ] = withoutHeldIcons( ownPart.reads[ w ] || [], held ) ) );
	const imageSlot = Object.entries( atDesktop ).find( ( [ , s ] ) => s && ! s.missing && s.img )?.[ 0 ] ?? '';
	const imageTarget = rec.targets.find( ( t ) => t.slot === imageSlot && t.finder?.tpl ) ?? rec.targets.find( ( t ) => t.finder?.tpl );
	const media = mediaDecisions( { slots: blockMediaSlots( rec.name ), attributes: node.attributes || {}, reads, caption: captionOf( atDesktop ), media: { ...st.media, origin: st.origin }, fact: factImage( st.facts, imageTarget?.finder.tpl, st.rootComponent ) } );
	take( media );
	// A picture the draft draws below the first screen at every width loads later (lib/media/load-later.mjs).
	take( loadLaterWrites( { slots: blockMediaSlots( rec.name ), attributes: node.attributes || {}, rects: pictureRects( { targets: rec.targets, readAt: ( t, w ) => st.reads.widths[ w ]?.[ t.id ], widths: CONTENT_WIDTHS, at } ) } ) );
	take( icon );
	// Each list item's own marker, read at the item's marker part, and the list's marker type (lib/fill-list-marker.mjs).
	st.db && take( listMarkerDecisions( { db: st.db, block: rec.name, cal, attributes: node.attributes || {}, reads: atDesktop, snapshot: st.snapshot } ) );
	// The lines the draft draws on each item's edge, written to the block's Separators setting (lib/fill-item-lines.mjs); what the
	// node now draws is kept so the residual pass settles the draft's border rows on the item as written.
	if ( st.db ) {
		const lines = itemLineDecisions( { db: st.db, block: rec.name, attributes: node.attributes || {}, rows: rowEdges( { inventory: st.inventory, finders: Object.values( rec.node?.draftSlots || {} ).map( ( f ) => f?.tpl ).filter( Boolean ) } ), lifted: liftedSlots( rec ), readsAt: Object.fromEntries( CONTENT_WIDTHS.map( ( w ) => [ w, Object.fromEntries( rec.targets.map( ( t ) => [ t.slot, st.reads.widths[ w ]?.[ t.id ] && { ...st.reads.widths[ w ][ t.id ], declared: st.reads.declared?.[ w ]?.[ t.id ] } ] ) ) ] ) ) } );
		take( lines );
		lines.line && LINES.set( node, { ...lines.line, drafts: rec.targets.filter( ( t ) => t.finder?.tpl && lines.line.slots.includes( t.slot ) ).map( ( t ) => t.finder.tpl ) } );
		const glyph = trailingGlyph( { attributes: node.attributes || {}, readsAt: st.reads.widths && Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, Object.fromEntries( rec.targets.map( ( t ) => [ t.slot, st.reads.widths[ w ]?.[ t.id ] ] ).filter( ( [ , r ] ) => r ) ) ] ) ) } );
		glyph && GLYPH_SPACE.set( node, glyph );
	}
	if ( 'map' === node.attributes?.displayType ) {
		const embeds = Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, st.reads.widths[ w ]?.[ rec.targets.find( ( t ) => '' === t.slot )?.id ]?.embed ] ).filter( ( [ , e ] ) => e ) );
		take( mapDecisions( { schema: blockSchema( rec.name ), attributes: node.attributes || {}, embeds } ) );
	}
	// A skeleton's own statement that something lives outside the tree turns the matching UNMAPPED row into handover.
	for ( const h of skeletonNode.handover || [] ) {
		const slot = h.slot ?? '';
		if ( pictureSettles( h, media.checks ) ) {
			st.out.notes.push( `${ ref } ${ rec.name }: the skeleton's handover "${ h.detail }" is settled: Fill wrote the draft's picture` );
			continue;
		}
		const draft = 'text' === h.kind ? words[ slot ] : 'link' === h.kind ? hrefs[ slot ] : 'presence' === h.kind ? ( '' === slot ? 'shown' : ( evidence[ slot ] ? 'shown' : 'hidden' ) ) : h.detail;
		st.out.handover.push( handoverEntry( { owner: h.owner, kind: h.kind, node: ref, block: rec.name, slot, evidence: { key: h.kind, draft: draft ?? '', width: 1440 }, reason: h.detail } ) );
	}
	const declared = ( u ) => ( skeletonNode.handover || [] ).some( ( h ) => h.kind === u.property && ( h.slot ?? '' ) === u.slot );
	st.out.unmapped.push( ...local.filter( ( u ) => ! declared( u ) ) );
	hasRow( skeletonNode ) && brandGlyphs( st, rec, ref );
}

// A Site Info row's brand icons take the colour mode their draft glyphs are painted in (lib/fill-brand-glyph.mjs): written on
// the row when every icon takes the same one, else on each icon, with the colours it owns registered so no styling answer
// writes the link's text colour over the brand's paint.
function brandGlyphs( st, rec, ref ) {
	const icons = rec.children.map( ( i ) => {
		const r = st.nodes[ i ];
		const root = r.targets.find( ( t ) => '' === t.slot );
		const w = root ? CONTENT_WIDTHS.find( ( x ) => st.reads.widths[ x ]?.[ root.id ] && ! st.reads.widths[ x ][ root.id ].missing ) : null;
		return { index: i, attributes: st.flat[ i ].attributes || {}, snap: w ? st.reads.widths[ w ][ root.id ] : null };
	} );
	const d = brandGlyphRow( { icons, schemas: { row: blockSchema( rec.name ), icon: blockSchema( 'sgs/icon' ) }, snapshot: st.snapshot, draftFolder: st.draftFolder, origin: st.reads.origin || st.origin } );
	const apply = ( index, block, nodeRef, { writes, owned } ) => {
		const node = st.flat[ index ];
		Object.keys( owned ).length && OWNED.set( node, { ...( OWNED.get( node ) ?? {} ), ...owned } );
		for ( const w of writes ) {
			const { before, after } = setAttr( node, { attr: w.attr, value: w.value, merge: 'replace' } );
			st.out.writes.push( { node: nodeRef, index, block, slot: '', prop: '(content)', attr: w.attr, before, after, widths: [], how: 'brand-glyph' } );
		}
	};
	apply( rec.index, rec.name, ref, d.row );
	for ( const [ index, look ] of d.icons ) {
		apply( index, st.flat[ index ].name, refOf( st.flat[ index ] ), look );
	}
	st.out.notes.push( ...d.notes.map( ( n ) => `${ ref } ${ rec.name }: ${ n }` ) );
}

// A calibration whose default paint carries every shorthand family both ways (lib/css-families.mjs::completePaint): the paint
// holds `border-radius` or its four corners, and Fill judges whichever property the draft states against the other's value.
const completed = new WeakMap();
function withFamilies( cal ) {
	if ( ! cal || ! cal.elements ) {
		return cal;
	}
	if ( ! completed.has( cal ) ) {
		completed.set( cal, { ...cal, elements: Object.fromEntries( Object.entries( cal.elements ).map( ( [ slot, widths ] ) => [ slot, Object.fromEntries( Object.entries( widths ).map( ( [ w, paint ] ) => [ w, paint && 'object' === typeof paint ? completePaint( paint ) : paint ] ) ) ] ) ) } );
	}
	return completed.get( cal );
}

// The calibration a node is judged against: `raw( block )` is the block's calibration, and the view for `rec` (the node's
// skeleton record) is its paint state's default paint, per read width where the node draws differently by device
// (lib/paint-state.mjs::calibrationForNode, lib/fill-device-mode.mjs), with the CSS families completed. `flatOf()` is the
// filled tree's flat node list, read when the view is asked for (a node's attributes change as Fill writes them); `fixtures`
// is the setting record's fixtures (lib/setting-record.mjs::recordFixtures; null reads every rest paint as the block's default). Without `rec` the block's own paint.
// Fill's own passes and every later pass that asks the resolver again (the width ladder, the size pass) take their
// calibration through this, so a node is never judged at one width against the paint of another width's mode. `draft`
// ({ nodes, reads }) leaves out the look-switching values the node's draft rules out (lib/fill-look-values.mjs::lookValues).
export function nodeCalFor( { raw, flatOf, fixtures = null, draft = null, db = null } ) {
	const looks = draft ? lookValues( draft ) : ( cal ) => cal;
	// A band the default look draws no element for (`undrawnBand`) is named by no draftSlots finder: lib/part-derive.mjs reads it at
	// the node's draft item holder, so the target names the part.
	const named = ( cal, rec ) => [ ...Object.keys( rec?.node?.draftSlots || {} ), ...( cal?.undrawnBand && rec?.targets?.some( ( t ) => t.slot === cal.undrawnBand ) ? [ cal.undrawnBand ] : [] ) ];
	// lib/paint-state.mjs::placedParts: a part drawn in two places is compared in the one the draft draws.
	const view = ( block, rec ) => calibrationForNode( withNamedParts( raw( block ), named( raw( block ), rec ) ), rec ? flatOf()[ rec.index ] : null, { fixture: fixtures?.[ block ] ?? null, schema: blockSchema( block ) } );
	// The settings of a part the node's variant leaves out are no setting of the node (lib/fill-item-variant.mjs::withoutAbsent).
	const drawn = ( cal, block, rec ) => ( db && rec && draft?.nodes ? withoutAbsent( cal, db, block, variantOf( db, rec, flatOf(), draft.nodes ) ) : cal );
	return ( block, rec = null ) => looks( drawn( withFamilies( placedParts( view( block, rec ), rec, draft?.reads ) ), block, rec ), rec );
}

// Fills the tree in place. tree: the cleaned skeleton (refs added, draft keys removed), nodes: skeletonNodes of the
// skeleton (same indices), reads: lib/fill-read.mjs::readDraft, calFor( block ): calibration or null (a node is judged
// against its paint state's default paint, lib/paint-state.mjs, through st.calFor( name, rec ), per read width where its
// way of drawing differs by device, lib/fill-device-mode.mjs), ledger: the
// divergence entries, ledgerStates: the walker states that are the rest state (the ledger's `state` names one),
// fixtures: the setting record's fixtures (lib/setting-record.mjs::recordFixtures; null reads every rest paint as the block's default).
// Returns { writes, unmapped, alreadyHeld, notes, handover, spacing, fluid, held, snaps, settleHeld } — `settleHeld( result )` moves
// every row of result.unmapped whose value the element already renders (lib/fill-held.mjs) into result.alreadyHeld, for the
// caller to run once all its writers have added their rows and writes.
export function fillTree( opts ) {
	const st = makeState( { ledger: [], ledgerStates: [], origin: '', fixtures: null, ...opts, calFor: nodeCalFor( { raw: opts.calFor, flatOf: () => st.flat, fixtures: opts.fixtures, draft: { nodes: opts.nodes, reads: opts.reads }, db: opts.db } ), snaps: [] } );
	const settle = makeSettle( st );
	// A node Fill reads: it has targets, a calibration and a visible draftRef element (each refusal is reported once).
	const readable = new Set();
	for ( const rec of st.nodes ) {
		const ref = refOf( st.flat[ rec.index ] );
		writeDecided( st, rec, ref );
		carryUnmapped( st, rec, ref );
		if ( ! rec.targets.length ) {
			// Listed, so a node built with no draft element is never silent: nothing of it was compared with the draft.
			st.out.unread.push( { node: ref, block: rec.name, kind: 'node', slot: '', settings: [], reason: 'the node names no draft element (no draftRef or draftSlots), so Fill\'s element read reached none of it' } );
			continue;
		}
		const cal = st.calFor( rec.name, rec );
		if ( ! cal ) {
			unmapped( st, rec, ref, { property: '(block)', value: '', reason: `uncalibrated: ${ rec.name } has no calibration file` } );
			continue;
		}
		// A node that reads only its slots (`draftSlotsOnly`) is readable where any of its slots is read.
		const roots = true === st.nodes[ rec.index ].node.draftSlotsOnly ? Object.assign( {}, ...rec.targets.map( ( t ) => snapsOf( st, t.id ) ) ) : snapsOf( st, `${ rec.index }:` );
		if ( ! Object.keys( roots ).length ) {
			unmapped( st, rec, ref, { property: '(element)', value: json( rec.targets[ 0 ].finder ), reason: 'the draftRef finder resolved no visible element at 375, 768 or 1440' } );
			continue;
		}
		readable.add( rec.index );
		// Every node's content (presence, words, links, icon, image) is decided before any node's look, so a look written
		// from a parent (a Site Info row lifting its icons) meets the content the draft settles, never a skeleton default.
		fillContent( st, rec, ref, cal );
	}
	for ( const rec of st.nodes.filter( ( r ) => ! readable.has( r.index ) ) ) {
		carryHandover( st, rec, refOf( st.flat[ rec.index ] ) );
	}
	for ( const rec of st.nodes ) {
		const ref = refOf( st.flat[ rec.index ] );
		planSpacing( st, rec );
		if ( ! readable.has( rec.index ) ) {
			continue;
		}
		const cal = st.calFor( rec.name, rec );
		// A generated Site Info icon's look belongs to its row (liftRow, run at the row): the icon keeps its content only.
		if ( null !== rec.parent && hasRow( st.nodes[ rec.parent ].node ) ) {
			continue;
		}
		// What each target is read as: its snaps, or null for a part that is not read or not calibrated (each is reported once).
		const prepared = new Map();
		const prepare = ( target ) => {
			if ( prepared.has( target ) ) {
				return prepared.get( target );
			}
			prepared.set( target, null );
			// The mark read at the block's leading layer takes the host's flex gap as its space to the words (lib/fill-leading-gap.mjs).
			const host = LEADING_LAYER === target.slot ? rec.targets.find( ( t ) => '' === t.slot ) : null;
			const asRead = host ? leadingGap( snapsOf( st, target.id ), snapsOf( st, host.id ) ) : snapsOf( st, target.id );
			if ( ! Object.keys( asRead ).length ) {
				return null;
			}
			// An em-box glyph part's font size is its drawn svg's width (lib/fill-em-glyph.mjs).
			const em = emGlyphSize( { block: rec.name, slot: target.slot, snaps: asRead } );
			st.out.notes?.push( ...em.notes.map( ( n ) => `${ ref } ${ rec.name } ${ target.slot }: ${ n }` ) );
			if ( ! knownPaths( cal ).map( LOOSE ).includes( LOOSE( target.slot ) ) ) {
				unmapped( st, rec, ref, { slot: target.slot, property: '(element)', value: json( target.finder ), reason: `unmapped-element: ${ rec.name } path "${ target.slot }" is not a calibrated element` } );
				return null;
			}
			prepared.set( target, em.snaps );
			return em.snaps;
		};
		// A part's inherited text properties are what the parts below it inherit (lib/fill-part-inherit.mjs), so they are judged before
		// any part below it is: a part the skeleton lists after a part below it takes its inherited pass ahead of that part's turn (the
		// shallowest first: every part above a part is above the part below it too), and its own turn then judges the rest. Every other
		// order is the skeleton's own.
		const ahead = new Set();
		const turned = new Set();
		const judgeAhead = ( target ) => {
			if ( turned.has( target ) || ahead.has( target ) || ! prepare( target ) ) {
				return;
			}
			ahead.add( target );
			fillElement( st, rec, ref, cal, target, prepare( target ), null, 'inherited' );
		};
		for ( const target of rec.targets ) {
			const snaps = prepare( target );
			if ( ! snaps ) {
				continue;
			}
			partsAbove( rec.targets, target ).filter( ( t ) => ! turned.has( t ) ).forEach( judgeAhead );
			fillElement( st, rec, ref, cal, target, snaps, null, ahead.has( target ) ? 'rest' : null );
			turned.add( target );
			for ( const layer of PSEUDO_LAYERS.filter( ( l ) => Object.values( snaps ).some( ( s ) => s.pseudo?.[ l ] ) ) ) {
				if ( ! knownPaths( cal ).map( LOOSE ).includes( LOOSE( `${ target.slot }${ layer }` ) ) ) {
					unmapped( st, rec, ref, { slot: `${ target.slot }${ layer }`, property: '(pseudo layer)', value: `content ${ Object.values( snaps ).find( ( s ) => s.pseudo?.[ layer ] ).pseudo[ layer ].content }`, reason: `unmapped-element: the draft paints ${ layer } on "${ target.slot }" and ${ rec.name } has no calibrated ${ layer } there` } );
					continue;
				}
				fillElement( st, rec, ref, cal, target, snaps, layer );
			}
		}
		if ( hasRow( st.nodes[ rec.index ].node ) ) {
			liftRow( st, rec, ref, cal, { fillElement, snapsOf } );
		}
		// A track's visible-item count (a slider's cards side by side), read from the draft's render (lib/fill-visible-count.mjs).
		const counted = fillVisibleCount( st, rec, ref, cal );
		// A row of items that scrolls sideways and snaps, switched on per device by the block's scroll setting (lib/fill-scroll-row.mjs).
		const scrolled = scrollRow( st, rec, ref, cal );
		// A slider the draft draws as one scrolling box: what belongs to its track and list (lib/fill-carousel-track.mjs).
		scrolled.push( ...carouselTrack( st, rec, ref ) );
		// A width cap that centres the box is answered with the place the draft gives it (lib/fill-capped-place.mjs).
		const placed = placeCapped( st, rec, ref, cal );
		// A box the draft stretches across its column where the block sizes itself to its content (lib/fill-stretched-width.mjs).
		placed.push( ...placeStretched( st, rec, ref, cal ) );
		// A part the draft draws as the same box as the root takes the size through its own setting (lib/fill-shared-box.mjs).
		placed.push( ...placeSharedBox( st, rec, ref, cal ) );
		// A one-item flex row the block draws as a column (lib/fill-sole-axis.mjs).
		placed.push( ...soleAxis( st, rec, ref, cal ) );
		// A label the draft cuts on one line shrinks to fit, where the block has that setting (lib/fill-text-shrink.mjs).
		placed.push( ...textShrink( st, rec, ref ) );
		// The content band no finder reads: its width from the draft's render (lib/fill-band.mjs).
		const band = fillBand( st, rec, ref, cal );
		// What this node's calibration knows and nothing read or judged, so no setting is skipped silently.
		const read = rec.targets.filter( ( t ) => Object.keys( snapsOf( st, t.id ) ).length ).map( ( t ) => t.slot );
		st.out.readSlots[ rec.index ] = read;
		const judged = new Set( [ ...st.out.writes.filter( ( w ) => w.index === rec.index ).map( ( w ) => w.attr ), ...( band ? [ band.attr ] : [] ), ...( counted ? [ counted.attr, counted.peek ].filter( Boolean ) : [] ), ...scrolled, ...placed ] );
		st.out.unread.push( ...unreadOf( { db: st.db, block: rec.name, cal, attributes: st.nodes[ rec.index ].node.attributes || {}, slots: read, written: judged, owned: ownedSwitches( st.db, rec.name ) } ).map( ( u ) => ( { node: ref, block: rec.name, ...u } ) ) );
	}
	// A flex column stretching a child the draft keeps at its own width starts its items (lib/fill-cross-start.mjs).
	crossStart( st, readable );
	// A flex column the draft starts, whose children fill the line by a declared 100% the block has no setting for, stretches (lib/fill-cross-start.mjs::crossStretch).
	crossStretch( st, readable );
	// The alignment a root read from an element whose width a part holds is taken back where the draft shows it at the start of its place (lib/fill-cross-start.mjs::crossCentre).
	crossCentre( st, readable );
	// A split block whose draft grid centres its items, where the block fills its media into the row unless align-items is set (lib/fill-split-align.mjs).
	splitMediaAlign( st, readable );
	// A property family the skeleton leaves to a part of the same draft element is the part's alone (lib/fill-child-held.mjs::rootApartWrites).
	rootApartWrites( st );
	listLostSpacing( st );
	// A host block's setting that paints the same part on every instance of a child block is written once (FR-48-14b).
	partWideWrites( st, opts.partWide );
	// A field's fill that its form already writes is the form's alone (lib/fill-ancestor.mjs::hostFillWrites).
	hostFillWrites( st );
	// A copy the draft shows open at rest takes its sibling copies' resting look where a block above holds the open look (lib/fill-open-copy.mjs).
	openCopyRest( st );
	// A parent's preset written for an element a block inside it writes itself is undone (lib/fill-child-held.mjs::childHeldWrites).
	childHeldWrites( st, ( rec, attr ) => st.calFor( rec.name, rec )?.settings?.[ attr ]?.effects, ( rec, attr, value ) => Object.entries( st.calFor( rec.name, rec )?.discovered?.[ attr ] || {} ).flatMap( ( [ prop, d ] ) => Object.entries( d.values?.[ value ] || {} ).map( ( [ slot, read ] ) => ( { slot, prop, read } ) ) ) );
	// A parent's row at an element a block inside it reads itself is that block's (lib/fill-child-held.mjs).
	childHeld( st );
	// An `auto` or `none` read from one slot never removes a size the setting holds elsewhere, or the block's floor (lib/fill-initial-keeps.mjs).
	initialKeeps( st );
	const settleHeld = ( result ) => {
		const r = settle( { unmapped: result.unmapped, writes: result.writes } );
		return { unmapped: r.unmapped, alreadyHeld: [ ...( result.alreadyHeld || [] ), ...r.alreadyHeld ] };
	};
	// A list whose lines take space in the draft keeps that space in its gap, after every writer of the gap has run.
	const linePitches = { ...keepLinePitch( st ), ...keepGlyphSpace( st ) };
	// What reaches a mega panel mounted in each of this surface's menu blocks, for the panel surfaces' own Fill (lib/fill-host-paint.mjs).
	const hostPaint = menuPaints( {
		nodes: st.nodes, flat: st.flat, refOf,
		isMenu: ( block ) => undefined !== blockSchema( block )?.[ MEGA_ALIGN ],
		// What the clone's menu element shows: the draft's value where Fill wrote it or found it equal (a colour the menu's own setting
		// paints), the baseline where nothing paints it (a case inherited from a container above the menu).
		valueAt: ( rec, prop, w ) => st.shown.get( `${ rec.index }|${ prop }` )?.[ w ] ?? baselineSourceFn( st, rec, st.calFor( rec.name, rec ), prop )( '', w ).value,
		itemAt: ( target, prop, w ) => st.reads.widths[ w ]?.[ target.id ]?.styles?.[ prop ],
	} );
	return { ...st.out, ...settleHeld( { unmapped: st.out.unmapped, writes: st.out.writes } ), snaps: st.snaps, settleHeld, hostPaint, linePitches };
}

// Each strip whose draft items end in their separator glyph gets the spaces either side of it (lib/fill-item-gate.mjs::glyphSpace).
// Returns the walker configs' entries in keepLinePitch's shape, the items' padding held under `items`.
function keepGlyphSpace( st ) {
	const out = {};
	for ( const rec of st.nodes ) {
		const node = st.flat[ rec.index ];
		const glyph = GLYPH_SPACE.get( node );
		const space = glyph && glyphSpace( { glyph, attributes: node.attributes || {} } );
		if ( ! space ) {
			continue;
		}
		const ref = refOf( node );
		const widths = Object.keys( space.widths ).map( Number );
		for ( const [ attr, prop, slot ] of [ [ 'gap', 'column-gap', '' ], [ 'itemPadding', 'padding-right', glyph.slot ] ] ) {
			const { before, after } = setAttr( node, { attr, value: space[ attr ], merge: 'replace' } );
			st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot, prop, attr, before, after, widths, how: 'glyph-space' } );
		}
		out[ ref ] = { attr: 'gap', widths: space.widths, why: "the gap keeps the draft's space either side of the separator glyph", items: { attr: 'itemPadding', widths: space.widths, props: [ 'padding-right', 'padding-left' ], slots: [ glyph.slot ], why: "the item padding leaves the space either side of the separator glyph to the strip's gap" } };
	}
	return out;
}

// Each node whose item lines take space gets the line's width added to its gap, or to its items' padding where it has no gap
// setting (lib/fill-item-lines.mjs::linePitch). Returns { <node ref>: { attr, widths: { <width>: the added px }, prop, slots } }
// for the walker configs (`prop` and `slots` for the padding form).
function keepLinePitch( st ) {
	const out = {};
	for ( const rec of st.nodes ) {
		const node = st.flat[ rec.index ];
		const line = LINES.get( node );
		const written = st.out.writes.some( ( w ) => w.index === rec.index && ( line?.pad ? w.attr === line.pad && w.prop === `padding-${ line.side }` : w.attr === line?.gap ) );
		const pitch = linePitch( { line, attributes: node.attributes || {}, written } );
		if ( ! pitch ) {
			continue;
		}
		const ref = refOf( node );
		const { before, after } = setAttr( node, { attr: pitch.attr, value: pitch.value, merge: 'replace' } );
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: pitch.slots?.[ 0 ] ?? '', prop: pitch.prop ?? 'row-gap', attr: pitch.attr, before, after, widths: Object.keys( pitch.widths ).map( Number ), how: 'line-pitch' } );
		out[ ref ] = { attr: pitch.attr, widths: pitch.widths, ...( pitch.slots ? { prop: pitch.prop, slots: pitch.slots } : {} ) };
	}
	return out;
}
