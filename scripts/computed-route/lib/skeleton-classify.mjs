// Skeleton writer step 2a (Spec 48 §3.4): which block each draft element becomes, as scored candidates with their evidence.
// Evidence comes from the framework database (tag map, composition, capabilities, attribute enums), the brand registry, the
// Site Info placeholder map and the standing decisions data; a candidate's confidence is
// min(1, top) * top / (top + second), where a score is the sum of its evidence weights. A client decision or a finaliser
// pick overrides the scoring (Bean's recorded choice is the top evidence).
import { brandOwnsAddress } from './brand-registry.mjs';
import { specHit } from './skeleton-facts.mjs';
import { declared, makeRules, weightOf, lengthPx } from './skeleton-rules.mjs';
import { everyWidth, pxOf } from './element-facts.mjs';
import { paintsBox } from './skeleton-paint-conservation.mjs';
import { openItemOf } from './handoff-open-items.mjs';
import { headedRunOf } from './skeleton-panel-rules.mjs';
import { makeInlineFlow } from './skeleton-inline-flow.mjs';

export const W = { tag: 0.5, composition: 0.35, capability: 0.25, structure: 0.4, siteInfo: 0.3, pattern: 0.5, decision: 1, logo: 0.5, rule: 1 };

const add = ( C, block, kind, w, text, extra = {} ) => {
	const c = ( C[ block ] ||= { block, evidence: [] } );
	c.evidence.push( { kind, w, text } );
	Object.assign( c, extra );
	return c;
};

// Candidates ranked, with a share each and the overall confidence.
export function finish( C ) {
	const list = Object.values( C ).map( ( c ) => ( { ...c, score: +c.evidence.reduce( ( a, ev ) => a + ev.w, 0 ).toFixed( 3 ) } ) ).filter( ( c ) => c.score > 0 ).sort( ( a, b ) => b.score - a.score );
	const [ top, second ] = list;
	const total = list.reduce( ( a, x ) => a + x.score, 0 );
	list.forEach( ( c ) => {
		c.share = +( c.score / total ).toFixed( 3 );
	} );
	return { candidates: list, confidence: top ? +( Math.min( 1, top.score ) * ( top.score / ( top.score + ( second?.score || 0 ) ) ) ).toFixed( 2 ) : 0 };
}

// SGS bans core blocks: every core candidate, whatever proposed it (the tag map, a precedent tree, a decision, a
// finaliser pick), becomes its SGS replacement (replacedBy: lib/skeleton-facts.mjs, from blocks.replaces) with the
// rewrite as evidence, or is dropped and listed in `rejectedCore` when none exists, unless the decisions data names it
// as an exception (`rules.coreExceptions`, each with its reason). Candidates naming one block merge.
export function sgsOnly( result, replacedBy = {}, exceptions = [] ) {
	if ( ! result?.candidates?.some( ( c ) => c.block?.startsWith( 'core/' ) ) ) {
		return result;
	}
	const C = {};
	const rejectedCore = [];
	for ( const c of result.candidates ) {
		const kept = exceptions.find( ( x ) => x.block === c.block );
		const core = c.block.startsWith( 'core/' ) && ! kept;
		const block = core ? replacedBy[ c.block ] : c.block;
		if ( ! block ) {
			rejectedCore.push( c.block );
			continue;
		}
		const { score, share, evidence, ...rest } = c;
		const into = ( C[ block ] ||= { ...rest, block, evidence: [] } );
		into.evidence.push( ...evidence, ...( core ? [ { kind: 'db', w: 0, text: `blocks.replaces: ${ c.block } -> ${ block } (SGS bans core blocks)` } ] : [] ), ...( kept ? [ { kind: 'decision', w: 0, text: `rules.coreExceptions: ${ c.block } is kept (${ kept.reason })` } ] : [] ) );
	}
	return { ...result, ...finish( C ), ...( rejectedCore.length ? { rejectedCore } : {} ) };
}

// The decision (if any) that settles an element: a client decision for its key (kept only while the element still has the
// words and tag it had when decided), a finaliser pick, or a standing element decision from the data file.
export function overrideFor( e, { clientDecisions = {}, picks = {}, facts, surface, words } ) {
	const sig = `${ e.tag }|${ words }`;
	const own = clientDecisions.surfaces?.[ surface ]?.[ e.key ];
	if ( own ) {
		return own.signature && own.signature !== sig ? { stale: `decision for ${ e.key } was made for "${ own.signature }" and the element is now "${ sig }"` } : { ...own, source: 'client decision' };
	}
	if ( picks[ e.key ] ) {
		return { ...picks[ e.key ], source: 'finaliser pick' };
	}
	const hit = ( facts.decisions.elements || [] ).find( ( d ) => ( ! d.match.tag || d.match.tag === e.tag ) && ( ! d.match.wordsPattern || new RegExp( d.match.wordsPattern, 'i' ).test( words ) ) && ( ! d.match.classPattern || new RegExp( d.match.classPattern, 'i' ).test( e.attrs?.class || '' ) ) );
	return hit ? { block: hit.block || null, remove: 'remove' === hit.action, attributes: hit.attributes, reason: hit.reason, source: `standing decision ${ hit.id }` } : null;
}

export function makeClassifier( { m, facts, overrides, surface = {}, blockOfKey = () => null, motion = new Set(), view = undefined, scope = null, formLinkOf = () => null, siteLink = undefined, unwrapReads = undefined, absorbInto = undefined, overlayInto = undefined, wordRuns = () => null, settingText = () => null, oneLook = () => false } ) {
	const { composition, capsOf, tagMap, decisions } = facts;
	const minLinks = decisions.structural?.linkList?.minLinks ?? 2;
	const textBlock = tagMap.p?.core_block_slug || null;

	// Whether an element of words is a flex or grid box that centres them, and the evidence (decisions structural.centredBox): its
	// inline style states a centring (align-items, justify-content, place-items or place-content: center), or its content box is
	// at least `minLines` lines of its own text tall at some width (the box is larger than its words, which only a layout
	// setting places). Null for any other element.
	const centredBox = ( e ) => {
		const CB = decisions.structural?.centredBox;
		if ( ! CB || ! [ e.display, ...Object.values( e.displayAt || {} ) ].some( ( d ) => CB.boxDisplays.includes( d ) ) ) {
			return null;
		}
		const style = declared( e );
		const said = CB.centreProps.find( ( p ) => /^center(?:\s+center)?$/.test( String( style[ p ] ?? '' ).trim() ) );
		if ( said ) {
			return `${ said }: center is declared on the element`;
		}
		for ( const [ w, r ] of Object.entries( e.resolved || {} ) ) {
			const h = e.box?.[ w ]?.h ?? pxOf( r?.height );
			const fs = pxOf( r?.[ 'font-size' ] );
			if ( null === h || null === fs ) {
				continue;
			}
			const inset = [ 'padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width' ].reduce( ( n, p ) => n + ( pxOf( r[ p ] ) ?? 0 ), 0 );
			const lh = pxOf( r[ 'line-height' ] ) ?? ( Number.isFinite( Number( r[ 'line-height' ] ) ) ? Number( r[ 'line-height' ] ) * fs : CB.normalLineHeight * fs );
			if ( h - inset >= CB.minLines * lh ) {
				return `its ${ Math.round( h - inset ) }px box at ${ w }px is ${ Math.round( ( h - inset ) / lh * 10 ) / 10 } lines of its text tall`;
			}
		}
		return null;
	};
	const sectionRoots = Object.values( composition ).filter( ( r ) => 'section-root' === r.composition_role );

	// Brand-registry hits for an element: which brand's address it links to, which placeholder it is bound to, its label.
	const brandFor = ( e ) => {
		const href = e.attrs?.href || '';
		const label = `${ e.attrs?.[ 'aria-label' ] || '' } ${ e.attrs?.title || '' }`.toLowerCase();
		return facts.brands.map( ( b ) => {
			const why = [];
			if ( brandOwnsAddress( b, href ) ) {
				why.push( `brand-registry: ${ b.slug } owns ${ href }` );
			}
			m.placeholders( e ).forEach( ( ph ) => facts.mapEntry( ph )?.key === b.siteInfoKey && why.push( `site-info-placeholder-map: ${ ph } -> ${ b.siteInfoKey }` ) );
			const lbl = b.label.toLowerCase().replace( /\s*\(.*\)$/, '' );
			if ( new RegExp( `\\b${ lbl.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) }\\b` ).test( label ) ) {
				why.push( `brand-registry label "${ b.label }" in aria-label/title` );
			}
			return why.length ? { brand: b, why } : null;
		} ).filter( Boolean ).sort( ( a, b ) => b.why.length - a.why.length );
	};

	// The Site Info kinds an element stands for, each with the evidence: a placeholder the map binds, a contact scheme the
	// brand registry owns (tel:, mailto:), or a pattern from the decisions data.
	const siteInfoKinds = ( e ) => {
		const out = new Map();
		const put = ( kind, w, text ) => facts.displayTypes.includes( kind ) && ! out.has( kind ) && out.set( kind, { w, text } );
		m.placeholders( e ).forEach( ( ph ) => {
			const key = facts.mapEntry( ph )?.key;
			key && put( key, W.siteInfo, `site-info-placeholder-map: ${ ph } -> ${ key }` );
		} );
		facts.brands.filter( ( b ) => brandOwnsAddress( b, e.attrs?.href || '' ) ).forEach( ( b ) => put( b.slug, W.pattern, `brand-registry: ${ b.slug } owns ${ e.attrs.href }` ) );
		for ( const [ kind, spec ] of Object.entries( decisions.siteInfoPatterns || {} ) ) {
			specHit( spec, m.words( e ) ) && put( kind, W.pattern, `decisions: ${ kind } pattern (${ spec.reason })` );
		}
		specHit( decisions.addressLinkPatterns, e.attrs?.href || '' ) && put( 'address', W.pattern, `decisions: link to a maps host (${ e.attrs.href })` );
		return out;
	};

	const briefOnly = ( e ) => ( decisions.briefOnlyLines || [] ).find( ( d ) => specHit( d, m.words( e ) ) ) || null;
	// A column title: the first leaf of words in a column, followed by a run of text links among its own direct siblings; in a
	// header's disclosure panel also the first leaf that heads the column's first run of links, with at most one line of text
	// between (the same reading as the panel rule's headedRun, lib/skeleton-panel-rules.mjs, so a title the panel rule takes as a
	// column's head is a heading and never a label; a kicker with a later title between it and the run is not that head) and any
	// leaf of words directly above a run of text links, a run's container or bare links (the second title of a column of two runs).
	const headedRun = headedRunOf( { m, view, cfg: facts.decisions.rules?.megaGroup?.headedRun, minLinks } );
	// Inside a header's disclosure panel (a mega menu), where the panel rule reads columns, the two readings above that go beyond
	// direct sibling links apply; elsewhere a leaf above a link run is the draft's own text (a hero line above its buttons).
	const panel = !! scope?.headerDisclosure;
	// A leaf of words that is no link and holds no block.
	const leafOf = ( s ) => !! m.words( s ) && 'a' !== s.tag && ! m.blockKids( s ).length;
	// Whether the first leaf of a column is its title by the direct-links reading or, in a header panel, by heading the column's first run.
	const firstHeads = ( s, sibs ) => leafOf( s ) && sibs[ 0 ] === s && ( sibs.slice( 1 ).filter( m.isTextLink ).length >= minLinks || ( panel && headedRun.headsRun( s ) ) );
	// Whether a leaf reads as a title by its own declared style: capitals or a bold weight.
	const titleLike = ( s ) => {
		const st = view?.has?.( s ) ? view.declared( s ) : {};
		return /uppercase/.test( st[ 'text-transform' ] ?? '' ) || Number( st[ 'font-weight' ] ) >= 600 || /bold/.test( st[ 'font-weight' ] ?? '' );
	};
	// One heading per run. A column's first leaf can head the run below it (firstHeads) and the leaf directly above the run can too
	// (titlesRun), with only leaves of words between the two: a kicker and a title, a title and a line of text. Then one of them is
	// the heading: the one that reads as a title by its style when only one does, else the one nearest the run. A leaf with no such
	// rival is the heading by its own reading.
	const wins = ( e, sibs ) => {
		const first = sibs[ 0 ];
		const at = sibs.indexOf( e );
		const nearest = e === first ? sibs.find( ( n, i ) => i > at && sibs.slice( at + 1, i ).every( leafOf ) && leafOf( n ) && headedRun.titlesRun( n ) ) : e;
		const head = e === first ? e : first;
		if ( ! nearest || nearest === head || ! sibs.slice( 0, sibs.indexOf( nearest ) ).every( leafOf ) || ! firstHeads( head, sibs ) ) {
			return true;
		}
		const pickFirst = titleLike( head ) && ! titleLike( nearest );
		return e === head ? pickFirst : ! pickFirst;
	};
	const isColumnLabel = ( e ) => {
		const sibs = m.blockKids( m.byKey[ e.parentKey ] || { key: null } );
		return leafOf( e ) && ( ( firstHeads( e, sibs ) || ( panel && headedRun.titlesRun( e ) ) ) && ( ! panel || wins( e, sibs ) ) );
	};

	// Every element under an element, parts included (a br, an svg's own elements).
	const descOf = ( e ) => m.kids( e ).flatMap( ( k ) => [ k, ...descOf( k ) ] );
	// Whether every element under a heading is inline phrasing content (decisions structural.inlineHeading.phrasingTags).
	const inlineOnly = ( e, IH ) => descOf( e ).every( ( k ) => ( IH.phrasingTags || [] ).includes( k.tag ) );
	// Which of them are pieces of their own beside the text (lib/skeleton-inline-flow.mjs).
	const flow = makeInlineFlow( { m, view, siteLink, flowDisplays: decisions.structural?.inlineText?.flowDisplays ?? [], ownTypeProps: decisions.structural?.inlineHeading?.ownTypeProps ?? [] } );
	// Whether a child is a run of its parent's own words: inline phrasing content beside them, no line break or picture in it, no
	// piece of its own and no text size of its own.
	const runOfParent = ( k ) => {
		const IH = decisions.structural?.inlineHeading;
		const own = [ k, ...descOf( k ) ];
		return !! IH && !! m.words( m.byKey[ k.parentKey ] ?? {} ) && flow.worded( k ) && ! flow.piece( k ) && own.every( ( x ) => IH.phrasingTags.includes( x.tag ) && ! [ 'br', 'img' ].includes( x.tag ) && ! declared( x )[ 'font-size' ] );
	};

	// The handoff open item that names an element's words (lib/handoff-open-items.mjs), or null: such words are a note, so
	// no plain-words rule settles them as site copy.
	const openItem = ( e ) => ( facts.openItems?.length ? openItemOf( m.words( e ), facts.openItems, decisions.structural.handoffOpenItems ) : null );
	const rules = makeRules( { m, facts, surface, motion, view, scope, hooks: { openItem, runOfParent, settingText, siteInfoKinds, isColumnLabel, blockOfKey, formLinkOf, siteLink, unwrapReads, absorbInto, overlayInto, topBlock: ( k ) => classify( k, null ).candidates[ 0 ]?.block, brandOf: ( k ) => brandFor( k )[ 0 ]?.brand?.slug ?? null } } );
	// A rule verdict in the classifier's result shape (lib/skeleton-rules.mjs).
	const fromRule = ( r ) => {
		const base = { rule: r.rule, source: `rule ${ r.rule }`, reason: r.reason, confidence: 1, ...( r.handover ? { handover: r.handover } : {} ), ...( r.decided ? { decided: r.decided } : {} ), ...( r.decidedNote ? { decidedNote: r.decidedNote } : {} ), ...( r.separator ? { separator: r.separator } : {} ), ...( r.leadSvg ? { leadSvg: r.leadSvg } : {} ), ...( r.cite ? { cite: r.cite } : {} ), ...( r.handovers ? { handovers: r.handovers } : {} ), ...( r.inner ? { inner: r.inner, item: r.item, card: r.card } : {} ), ...( r.listing ? { listing: r.listing } : {} ), ...( r.closedInner ? { closedInner: r.closedInner } : {} ), ...( r.units ? { units: r.units } : {} ), ...( r.slides ? { slides: r.slides, slideFields: r.slideFields, slideRatings: r.slideRatings, controls: r.controls } : {} ), ...( r.codeItem ? { codeItem: r.codeItem } : {} ), ...( r.iconMode ? { iconMode: r.iconMode } : {} ), ...( r.firstItem ? { firstItem: r.firstItem } : {} ), ...( r.itemKeys ? { itemKeys: r.itemKeys, itemShown: r.itemShown } : {} ), ...( r.captionAt ? { captionAt: r.captionAt, captionTitleAt: r.captionTitleAt } : {} ), ...( r.itemPart ? { itemPart: r.itemPart } : {} ), ...( r.chips ? { chips: r.chips } : {} ), ...( r.optionKeys ? { optionKeys: r.optionKeys } : {} ), ...( r.filterParts ? { filterParts: r.filterParts, filterReads: r.filterReads } : {} ), ...( r.separatorAt ? { separatorAt: r.separatorAt } : {} ), ...( r.triggerParts ? { triggerParts: r.triggerParts } : {} ), ...( r.mediaFrame ? { mediaFrame: r.mediaFrame } : {} ), ...( r.partEls ? { partEls: r.partEls } : {} ), ...( r.partElements ? { partElements: r.partElements } : {} ), ...( r.conserve ? { conserve: r.conserve } : {} ), ...( r.split ? { split: r.split } : {} ), ...( r.anchor ? { anchor: r.anchor } : {} ), ...( r.wordsOwn ? { wordsOwn: true } : {} ), ...( r.drawsWords ? { drawsWords: true } : {} ), ...( r.ownAlternativeBelow ? { ownAlternativeBelow: r.ownAlternativeBelow } : {} ), ...( r.siteOptions ? { siteOptions: r.siteOptions } : {} ), ...( r.missingFeature ? { missingFeature: r.missingFeature } : {} ), ...( r.hoursRun ? { hoursRun: r.hoursRun } : {} ), ...( r.hoursExtras ? { hoursExtras: r.hoursExtras } : {} ) };
		if ( r.action ) {
			return { ...base, action: r.action, ...( r.into ? { into: r.into } : {} ), ...( r.hostSetting ? { hostSetting: r.hostSetting } : {} ), ...( r.parts ? { parts: r.parts, absentParts: r.absentParts || [] } : {} ), ...( r.keep ? { keep: r.keep } : {} ), ...( r.absorbedBy ? { absorbedBy: r.absorbedBy } : {} ), ...( r.overlay ? { overlay: r.overlay } : {} ), ...( r.edgeBorder ? { edgeBorder: r.edgeBorder } : {} ), ...( r.rootOf ? { rootOf: r.rootOf } : {} ), ...( r.heroWrapper ? { heroWrapper: r.heroWrapper } : {} ), candidates: [] };
		}
		const C = {};
		add( C, r.block, 'rule', W.rule, `rule ${ r.rule }: ${ r.reason }`, { attributes: r.attributes, ...( r.wordBound ? { wordBound: r.wordBound } : {} ), ...( r.menu ? { menu: r.menu } : {} ), ...( r.product ? { product: r.product } : {} ), ...( r.productAttribute ? { productAttribute: r.productAttribute } : {} ), ...( r.product && r.card ? { card: r.card } : {} ), ...( r.split ? { split: r.split } : {} ), ...( r.anchor ? { anchor: r.anchor } : {} ) } );
		return { ...finish( C ), ...base, absorb: !! r.absorb };
	};

	// A heading whose own words are one run beside a painted pill or a click control: the words are the heading and the piece a
	// block beside it, and so is a leading child in a type of its own (a coloured section number). Words on both sides of the piece stay one heading (two headings would split its sentence).
	const headingPiece = ( k ) => flow.piece( k, ( x ) => flow.pill( x ) || flow.control( x ) || flow.leadsInOwnType( x ) );
	const headingSplits = ( e ) => {
		const runs = m.words( e ) && m.blockKids( e ).some( headingPiece ) ? wordRuns( e, headingPiece ) : null;
		return 1 === runs?.filter( ( x ) => x.html ).length;
	};
	// A decision that names the heading block for a heading whose own words sit beside a piece of its own restates the block its words
	// take inside the row the rule builds; it settles nothing else, so the rule still builds the row and the piece.
	const restatesHeadingWords = ( e, block ) => /^h[1-6]$/.test( e.tag ) && block === ( facts.replacedBy?.[ tagMap[ e.tag ]?.core_block_slug ] ?? tagMap[ e.tag ]?.core_block_slug ) && headingSplits( e );
	// Where an element's words stop and a block of its own begins: a heading's pill or control, and beside any other words also
	// a wordless child, a child that is no phrasing content, one that leaves the line and a last line set in its own type.
	const wordBoundary = ( e ) => ( /^h[1-6]$/.test( e.tag ) ? headingPiece : ( k ) => ! flow.worded( k ) || flow.piece( k ) || flow.trailsInOwnType( k ) || ! [ k, ...descOf( k ) ].every( ( x ) => ( decisions.structural?.inlineHeading?.phrasingTags || [] ).includes( x.tag ) ) );

	// Whether words with no tag-map block are running text (decisions structural.bodyText): inside the generic wrapper, no font
	// family declared on them or on any element between them and the surface root (the inherited face), a weight under
	// belowWeight, no capitals or tracking (rules.label.minTrackingEm), at most maxSizePx at every width they render (the
	// browser's resolved values; an element read before they were recorded is judged by what it declares), and no fill,
	// border or shadow.
	const BT = decisions.structural?.bodyText;
	const minTrack = decisions.rules?.label?.minTrackingEm;
	const styleOf = ( s ) => ( { ...( view?.has?.( s ) ? view.declared( s ) : {} ), ...declared( s ) } );
	const bodyText = ( e, parentBlock ) => {
		if ( ! BT || null == BT.belowWeight || null == BT.maxSizePx || null == minTrack || ! parentBlock || ! facts.wrapperShells.includes( parentBlock ) ) {
			return false;
		}
		for ( let s = e; s && s.depth > 0; s = m.byKey[ s.parentKey ] ) {
			if ( styleOf( s )[ 'font-family' ] ) {
				return false;
			}
		}
		const st = styleOf( e );
		const plain = ( weight, transform, tracking, size ) => ( weight ?? 400 ) < BT.belowWeight && 'uppercase' !== transform && tracking < minTrack && null != size && size <= BT.maxSizePx;
		// Tracking in em: a computed px value over the computed size; a declared em value as written.
		const trackEm = ( v, size ) => ( /em$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) || 0 : ( pxOf( v ) ?? 0 ) / ( size || 16 ) );
		if ( ! everyWidth( e, ( r ) => plain( weightOf( r[ 'font-weight' ] ), r[ 'text-transform' ], trackEm( r[ 'letter-spacing' ], pxOf( r[ 'font-size' ] ) ), pxOf( r[ 'font-size' ] ) ), () => plain( weightOf( st[ 'font-weight' ] ), st[ 'text-transform' ], trackEm( st[ 'letter-spacing' ], lengthPx( st[ 'font-size' ] ) ), lengthPx( st[ 'font-size' ] ) ) ) ) {
			return false;
		}
		const looks = paintsBox( e, { declared: st, parent: m.byKey[ e.parentKey ] ?? null, children: m.kids( e ).length, uaPadding: m.uaPadding } );
		return ! [ 'background', 'border', 'shadow' ].some( ( l ) => looks[ l ] );
	};

	// The candidates for one element. ctx: { parentBlock, typedBrand (the element is part of a typed brand name) }.
	function classify( e, parentBlock = null, ctx = {} ) {
		const C = {};
		const words = m.words( e );
		const over = overrides( e, words );
		const verdict = ! ctx.typedBrand && 'client decision' !== over?.source ? rules.ruleFor( e, parentBlock ) : null;
		if ( verdict ) {
			return fromRule( verdict );
		}
		if ( over?.remove ) {
			return { action: 'remove', reason: over.reason || over.source, source: over.source, candidates: [], confidence: 1 };
		}
		if ( over?.block && ! restatesHeadingWords( e, over.block ) ) {
			add( C, over.block, 'decision', W.decision, `${ over.source }${ over.reason ? `: ${ over.reason }` : '' }`, { attributes: over.attributes } );
			const r = finish( C );
			return { ...r, confidence: over.confidence ?? 1, source: over.source };
		}
		const stale = over?.stale || null;
		const brief = briefOnly( e );
		if ( brief ) {
			return { action: 'remove', reason: `brief-only line (${ brief.id }): ${ brief.reason }`, source: `decisions ${ brief.id }`, candidates: [], confidence: 0.9, stale };
		}
		const bk = m.blockKids( e );
		const rootRule = 0 === e.depth ? sectionRoots.filter( ( r ) => capsOf( r.block_slug ).includes( e.tag ) ) : [];
		if ( rootRule.length ) {
			// What a root accepts must fit the root's own children: a content block accepted as a row fits a child that holds
			// blocks; any other accepted block fits a child whose tag maps to it.
			const fits = ( accepted ) => bk.some( ( c ) => ( 'content-block' === composition[ accepted ]?.composition_role && m.blockKids( c ).length ) || tagMap[ c.tag ]?.core_block_slug === accepted );
			rootRule.forEach( ( r ) => {
				add( C, r.block_slug, 'capability', W.capability * 2, `block_capabilities: ${ r.block_slug } lists "${ e.tag }" (the draft root tag)` );
				add( C, r.block_slug, 'db', W.composition, `block_composition: ${ r.block_slug } is a section-root accepting ${ r.accepts ? JSON.stringify( r.accepts ) : 'any block' }` );
				add( C, r.block_slug, 'structure', 0.15, 'the root of the surface' );
				// A null list is a declared "accepts any block" (edit.js sets no allowedBlocks): it names no accepted block to fit.
				const fit = r.accepts ? r.accepts.filter( fits ) : [];
				fit.length && add( C, r.block_slug, 'structure', W.structure, `the root's children fit what it accepts (${ fit.join( ', ' ) })` );
			} );
			return { ...finish( C ), stale };
		}
		const pc = parentBlock && composition[ parentBlock ];
		if ( bk.length && 'section-root' === pc?.composition_role && pc.accepts ) {
			pc.accepts.filter( ( b ) => 'content-block' === composition[ b ]?.composition_role ).forEach( ( b ) => {
				add( C, b, 'db', W.composition, `block_composition: ${ parentBlock } (section-root) accepts ${ JSON.stringify( pc.accepts ) }; ${ b } is a content-block` );
				add( C, b, 'capability', W.capability, `${ parentBlock } accepts ${ b } as ${ 1 === pc.accepts.length ? 'its only child' : 'a child' }` );
				add( C, b, 'structure', W.structure, `element holds ${ bk.length } block children` );
			} );
			if ( Object.keys( C ).length ) {
				return { ...finish( C ), stale };
			}
		}
		if ( 'img' === e.tag ) {
			const nameText = `${ e.attrs?.srcBasename || '' } ${ e.attrs?.alt || '' } ${ e.attrs?.class || '' }`;
			const named = !! specHit( decisions.logoImage, nameText );
			const altIsName = !! facts.siteName && facts.siteName.toLowerCase() === ( e.attrs?.alt || '' ).trim().toLowerCase();
			// The logo block draws the site's logo, so it is a candidate only when a fact names the picture as the brand mark: its
			// file name, alt text or class (decisions logoImage), the site name as its alt text, or a link to the home page round it
			// (rules.homeLink). With none the picture is the draft's own content, which the media block shows.
			const host = m.byKey[ e.parentKey ];
			const homeLinked = 'a' === host?.tag && !! specHit( decisions.rules?.homeLink, host.attrs?.href || '' );
			const logoFact = named || altIsName || homeLinked;
			const media = tagMap.img?.core_block_slug;
			! logoFact && media && 'leaf' === composition[ media ]?.composition_role && add( C, media, 'db', W.capability, `block_composition: ${ media } is a leaf; no logo fact names the picture (a logo file name, alt or class, the site name as alt, a home link round it), so no logo block draws it` );
			logoFact && facts.logoBlocks.forEach( ( b ) => {
				add( C, b, 'db', W.logo * 0.7, `block_capabilities: ${ b } lists "logo"; block_composition: leaf` );
				named && add( C, b, 'pattern', W.pattern, `logo image: ${ e.attrs?.srcBasename || '' } / alt "${ e.attrs?.alt || '' }" (${ decisions.logoImage.reason })` );
				altIsName && add( C, b, 'pattern', W.siteInfo, `the image's alt text is the site name "${ facts.siteName }"` );
			} );
			tagMap.img && add( C, tagMap.img.core_block_slug, 'db', W.tag * ( named || altIsName ? 0.5 : 1 ), `html_tag_to_core_block: img -> ${ tagMap.img.core_block_slug } ("${ tagMap.img.note }")${ named || altIsName ? ', halved: the image is named as a logo' : '' }` );
			return { ...finish( C ), stale };
		}
		if ( ctx.typedBrand ) {
			facts.logoBlocks.forEach( ( b ) => {
				add( C, b, 'db', W.logo, `block_capabilities: ${ b } lists "logo"; block_composition: leaf` );
				add( C, b, 'pattern', W.pattern, `typed brand name: the words equal the site name "${ facts.siteName }"` );
			} );
			textBlock && add( C, textBlock, 'db', W.tag * 0.5, `html_tag_to_core_block: p -> ${ textBlock }, halved: the words are a brand name` );
			return { ...finish( C ), stale };
		}
		// A heading whose children are all inline phrasing content (words, an inline photo, an emphasis, a decorated word) stays
		// the heading block at its level: its words in order and its inline photo are its own rich text
		// (lib/skeleton-write-content.mjs::inlineContent), never a wrapper holding loose pieces (Spec 48 FR-48-97).
		const IH = decisions.structural?.inlineHeading;
		if ( IH && bk.length && /^h[1-6]$/.test( e.tag ) && tagMap[ e.tag ] && inlineOnly( e, IH ) && ! headingSplits( e ) ) {
			const own = tagMap[ e.tag ].core_block_slug;
			add( C, own, 'db', W.tag, `html_tag_to_core_block: ${ e.tag } -> ${ own } ("${ tagMap[ e.tag ].note }")`, { inline: true } );
			add( C, own, 'structure', W.structure, `every descendant is inline phrasing content (${ [ ...new Set( descOf( e ).map( ( k ) => k.tag ) ) ].join( ', ' ) }): ${ IH.reason }` );
			'leaf' === composition[ own ]?.composition_role && add( C, own, 'db', W.composition, `block_composition: ${ own } is a leaf: the inline children are its own rich text` );
			return { ...finish( C ), stale };
		}
		// Words of an element's own that sit beside inline phrasing children (`<p><b>Vegan base:</b> no eggs…</p>`,
		// `<b>£3.95<br><span>Free over £35</span></b>`) are one text block holding them all as rich text in document order
		// (decisions structural.inlineText): as a wrapper it builds only its children and its own words are lost. Only an element
		// that is words (no tag-map block, or the paragraph's: a link or button is the button block's, a quote the quote's), and
		// never one whose children carry all the words (a wrapper of phrasing children with no words of its own stays a wrapper).
		const IT = decisions.structural?.inlineText;
		const tagOwn = tagMap[ e.tag ]?.core_block_slug;
		if ( IH && IT && textBlock && bk.length && ( words || oneLook( e ) ) && ( ! tagOwn || tagOwn === textBlock ) && inlineOnly( e, IH ) && ! m.blockKids( e ).some( ( k ) => flow.piece( k ) || flow.trailsInOwnType( k ) ) ) {
			add( C, textBlock, 'db', W.tag, `html_tag_to_core_block: p -> ${ textBlock }: the element's own words and its inline children are one text`, { inline: true } );
			add( C, textBlock, 'structure', W.structure, `own words beside inline phrasing content (${ [ ...new Set( descOf( e ).map( ( k ) => k.tag ) ) ].join( ', ' ) }): ${ IT.reason }` );
			return { ...finish( C ), stale };
		}
		// A link holding nothing but one image, whose address or label a brand of the registry owns (a social profile's icon
		// drawn as an <img>), is that brand's icon link, as one holding an svg is (decisions structural.brandImageLink).
		const brandImage = decisions.structural?.brandImageLink && 'a' === e.tag && ! words && 1 === bk.length && 'img' === bk[ 0 ].tag && ! m.blockKids( bk[ 0 ] ).length && brandFor( e ).length > 0;
		if ( bk.length && ! brandImage ) {
			const childTops = bk.map( ( k ) => classify( k, null ).candidates[ 0 ]?.block );
			const same = bk.length > 1 && childTops.every( ( b ) => b && b === childTops[ 0 ] ) ? childTops[ 0 ] : null;
			for ( const row of facts.rowBlocks.filter( ( r ) => same && r.child === same ) ) {
				add( C, row.slug, 'db', W.composition, `block_composition: ${ row.slug } is a content-block accepting exactly ["${ same }"]; all ${ bk.length } children propose ${ same }` );
				add( C, row.slug, 'structure', W.structure, `a row of ${ bk.length } ${ same }` );
				// The row block is the generic wrapper made for exactly these children, so the wrapper reading is the weaker one.
				const shell = composition[ row.slug ]?.wraps_block;
				facts.wrapperShells.includes( shell ) && add( C, row.slug, 'db', W.structure, `block_composition: ${ row.slug } wraps ${ shell } and accepts exactly ["${ same }"]: the ${ shell } made for a row of ${ same }` );
				const brandHits = bk.flatMap( ( k ) => brandFor( k ).slice( 0, 1 ).map( ( h ) => h.brand.slug ) ).filter( ( s ) => capsOf( row.slug ).includes( s ) );
				brandHits.length && add( C, row.slug, 'capability', W.capability, `block_capabilities: ${ row.slug } lists ${ brandHits.join( ', ' ) }` );
			}
			for ( const w of facts.wrapperShells ) {
				add( C, w, 'db', W.composition, `block_composition: ${ w } is a wrapper-shell; element has ${ bk.length } block children` );
				! Object.keys( C ).some( ( b ) => b !== w ) && add( C, w, 'structure', W.structure, 'no row block fits: a generic wrapper' );
				! facts.rowBlocks.some( ( r ) => same && r.child === same ) && capsOf( w ).includes( e.display ) && add( C, w, 'capability', W.capability, `block_capabilities: ${ w } lists "${ e.display }" (draft display)` );
			}
			return { ...finish( C ), stale };
		}
		if ( m.isIconLink( e ) || brandImage ) {
			const hit = brandFor( e )[ 0 ];
			facts.blocksWithCap( 'svg' ).filter( ( b ) => capsOf( b ).includes( 'icon' ) && 'leaf' === composition[ b ]?.composition_role ).forEach( ( b ) => {
				add( C, b, 'capability', W.capability * 2, `block_capabilities: ${ b } lists svg and icon; the element is a link holding only an svg` );
				hit && ( facts.enumOf( b, 'iconSource' ) || [] ).includes( 'brand' ) && add( C, b, 'siteInfo', W.siteInfo * Math.min( 1, hit.why.length / 2 ) + 0.1, hit.why.join( '; ' ), { brand: hit.brand } );
			} );
			return { ...finish( C ), stale };
		}
		// A text element: Site Info content, then the tag's own block, then the column label, then a generic text block.
		const kinds = siteInfoKinds( e );
		const own = tagMap[ e.tag ]?.core_block_slug;
		for ( const [ kind, ev ] of kinds ) {
			for ( const b of facts.blocksWithDisplayType( kind ) ) {
				add( C, b, 'db', W.capability, `block_attributes: ${ b }.displayType enum has "${ kind }"`, { siteInfoKind: kind } );
				add( C, b, 'siteInfo', ev.w, ev.text );
				capsOf( b ).includes( kind ) && add( C, b, 'capability', W.capability, `block_capabilities: ${ b } lists "${ kind }"` );
			}
			if ( own && ( facts.enumOf( own, 'linkSource' ) || [] ).includes( kind ) ) {
				add( C, own, 'db', W.tag * 0.5, `html_tag_to_core_block: ${ e.tag } -> ${ own }, halved: Site Info content`, { siteInfoKind: kind, linkSource: kind } );
				add( C, own, 'db', W.capability, `block_attributes: ${ own }.linkSource enum has "${ kind }"` );
			}
		}
		if ( own && ! C[ own ] ) {
			add( C, own, 'db', W.tag, `html_tag_to_core_block: ${ e.tag } -> ${ own } ("${ tagMap[ e.tag ].note }")` );
			'leaf' === composition[ own ]?.composition_role && add( C, own, 'db', W.capability, `block_composition: ${ own } is a leaf; the element holds words and no block children` );
		}
		if ( isColumnLabel( e ) && decisions.structural?.columnLabel?.block ) {
			const cl = decisions.structural.columnLabel;
			add( C, cl.block, 'decision', W.decision, `decisions: column label (${ cl.reason })` );
		}
		// Words in a flex or grid box that centres them (a numbered circle, a badge) are a wrapper holding one text block: the text
		// block has no align-items or justify-content setting, so the words would sit at the box's top left (decisions structural.centredBox).
		const centred = words && textBlock && ! own ? centredBox( e ) : null;
		if ( centred ) {
			const CB = decisions.structural.centredBox;
			for ( const w of facts.wrapperShells ) {
				add( C, w, 'db', W.composition, `block_composition: ${ w } is a wrapper-shell: it centres words through its layout settings` );
				add( C, w, 'decision', W.decision, `decisions: centred box (${ CB.reason }): ${ centred }` );
			}
		} else if ( words && textBlock && ! own ) {
			add( C, textBlock, 'db', W.tag * 0.5, `html_tag_to_core_block: p -> ${ textBlock }: the generic block for words in a ${ e.tag }` );
			if ( 1 === Object.keys( C ).length && bodyText( e, parentBlock ) ) {
				add( C, textBlock, 'db', W.capability, `block_composition: ${ parentBlock } is a wrapper-shell, so the words are its content; ${ textBlock } is a leaf (block_capabilities: text, body)` );
				add( C, textBlock, 'structure', W.structure, `set as running text at every width: ${ decisions.structural.bodyText.reason }` );
			}
		}
		// Words the client handoff's open items name (a designer's note, a placeholder, a value waiting on the client) are
		// never settled by scoring: the row goes to the finaliser with the open item as evidence, whatever its score.
		const item = words ? openItem( e ) : null;
		const top = item && finish( C ).candidates[ 0 ];
		top && add( C, top.block, 'handoff', 0, `handoff README.md line ${ item.line } lists "${ item.text }" as an open item (unfinished, placeholder or waiting on the client): sent to the finaliser whatever its score` );
		return { ...finish( C ), stale, ...( top ? { heldBy: { line: item.line, text: item.text } } : {} ) };
	}

	return { classify: ( ...a ) => sgsOnly( classify( ...a ), facts.replacedBy, facts.decisions.rules?.coreExceptions || [] ), brandFor, siteInfoKinds, isColumnLabel, briefOnly, wordBoundary, headingSplits, inLine: flow.inLine, trailsInOwnType: flow.trailsInOwnType, pill: flow.pill, control: flow.control, timedPopup: rules.timedPopup, drawsChildren: rules.drawsChildren, iconRun: rules.iconRun, inTopRow: rules.inTopRow, siteInfoBrand: rules.siteInfoBrand, commerceRegion: rules.commerceRegion, filterRail: rules.filterRail, productTiles: rules.productTiles, pickBuilders: rules.pickBuilders, reviewPlatforms: rules.reviewPlatforms, pictureTileGrids: rules.pictureTileGrids, choiceFlow: rules.choiceFlow, widgets: rules.widgets, accordionRun: rules.accordionRun };
}
