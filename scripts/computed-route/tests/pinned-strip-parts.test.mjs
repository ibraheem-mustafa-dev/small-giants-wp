// A pinned sideways track the draft swaps for a touch strip on narrow screens draws the same entries twice: the pinned cards (a
// sticky stage, drawn from 1024px) and the strip's cards (a scroll-snap row, drawn below it). The timeline block draws one form of
// both, so each part it styles (the year, the title, the photo's frame, the card, the row of cards) takes its look at tablet and
// mobile from the strip's own element and at desktop from the pinned one (Spec 48 FR-48-6, data/skeleton-decisions.json
// `rules.pinnedPanelRow`, `rules.itemFieldSlots`). Skeleton side: lib/skeleton-pinned-track.mjs::trackReads lists, in the width
// alternative, the strip's element for each part slot the pinned form reads (`widthAlternatives[].slots`). Read side:
// lib/fill-read-alternates.mjs::alternateJobs reads each part's alternative and mergeAlternates puts it on the part where the
// part's own element is not drawn. Before this the alternative held the strip's root only, so the year, photo, card and title
// read nothing at 375 and 768 and the strip drew the block's default look (2026-12-13, the Indus Our Story strip: a 96px year,
// a 396px photo, a 30px card radius against the draft's 56px, 190px and 24px).
// Pure functions, a temporary folder and a headless browser over a planted draft: no site. Mutation list: tests/pinned-strip-parts.mutations.json.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { N, run, find, REPO, facts as widgetFacts } from './fixtures/skeleton-widgets/build.mjs';
import { decisionsProblems } from '../lib/skeleton-facts.mjs';
import { skeletonProblems, skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { alternateJobs, mergeAlternates, isAbsent } from '../lib/fill-read-alternates.mjs';
import { serveDraft } from '../lib/draft.mjs';
import { readDraft } from '../lib/fill-read.mjs';

// ---- skeleton side ----
const LOGIC = `class Component { renderVals() { return { ms: [ { year: '1962', title: 'A shop', img: 'a' }, { year: '1972', title: 'Formed', img: 'b' }, { year: '1975', title: 'Packing', img: 'c' }, { year: 'Now', title: 'Customers', img: 'd' } ] }; } }`;
const PIN = 'window scroll (rAF-throttled) -> move(). p = clamp((stickyTop - stage.top) / (stage.offsetHeight - sticky.offsetHeight), 0, 1)';
const TRACK = { id: 'J-5', name: 'J-5', mechanism: 'js-style-write', status: 'active', element: { dc: 'Root', template_tpl_id: '3', selector: '' }, trigger: { type: 'scroll-position', detail: PIN }, source: { file: 'Root.dc.html', function: 'move' }, properties: [ { property: 'transform', from: 'translate3d(0px,0,0)', to: 'translate3d(-dist px,0,0)', formula: 'dist = max(0, track.scrollWidth - innerWidth); translate3d(−p × dist px, 0, 0)' } ] };
const WORDS = ( c ) => [ '1962', '1972', '1975', 'Now' ][ c ];
const TITLES = ( c ) => [ 'A shop', 'Formed', 'Packing', 'Customers' ][ c ];
const img = ( id, shown ) => N( 'img', { attrs: { alt: '' }, holes: [ { id: 'attr:src#0', where: 'attr:src', expr: 'm.img', path: 'm.img', whole: true } ], ...( shown ? { shown } : {} ), id } );
// A card of the loop `ms`: a frame holding the photo, the year and the title.
const card = ( shown, kind, extra = false, photo = true ) => N( 'article', { loop: { list: 'ms', as: 'm', copies: 4 }, row: true, box: [ 150, 100 ], shown, recordStyle: [ [ 'border-radius', kind ] ] }, [
	N( 'div', { shown, box: [ 150, 60 ] }, [ ...( photo ? [ img( 'p', shown ) ] : [] ), ...( extra ? [ N( 'span', { words: 'New', shown } ) ] : [] ) ] ),
	N( 'span', { words: WORDS, text: 'm.year', shown } ), N( 'span', { words: TITLES, text: 'm.title', shown } ),
] );
// Template numbers: section 1, stage 2, track 3, card 4, frame 5, photo 6, year 7, title 8, strip 9, strip card 10, frame 11, photo 12, year 13, title 14
// (`badge` puts a second element after the photo in each frame, which moves everything after it on by one).
const page = ( o = {} ) => N( 'section', { recordStyle: [ [ 'position', 'relative' ] ] }, [
	N( 'div', { recordStyle: [ [ 'position', 'sticky' ], [ 'overflow-x', 'hidden' ] ], shown: [ 1440 ] }, [
		N( 'div', { style: 'display:grid', shown: [ 1440 ] }, [ card( [ 1440 ], '30px', o.badge, ! o.pinnedNoPhoto ) ] ),
	] ),
	N( 'div', { recordStyle: [ [ 'overflow-x', 'auto' ], [ 'scroll-snap-type', 'x mandatory' ] ], shown: o.stripShown || [ 375, 768 ] }, [ o.noLoop ? N( 'div', { words: '1962 A shop' } ) : card( o.stripShown || [ 375, 768 ], '24px', o.badge ) ] ),
] );
const KEYS = { year: 'Root/7#0', title: 'Root/8#0', card: 'Root/4#0', frame: 'Root/5#0', track: 'Root/3#0' };
const SLOT = { date: '.sgs-timeline__date', title: '.sgs-timeline__title', card: '.sgs-timeline__card', image: '.sgs-timeline__image', strip: '.sgs-timeline__strip' };
const CAL = { dateFontSize: { slot: SLOT.date }, titleFontSize: { slot: SLOT.title }, cardBorderRadius: { slot: SLOT.card }, entryHeight: { slot: SLOT.image }, cardGap: { slot: SLOT.strip } };
const propose = ( o = {} ) => run( page( o ), LOGIC, { clientDecisions: { surfaces: { fixture: { [ KEYS.track ]: { block: 'sgs/timeline' } } } }, calSettings: () => o.cal ?? CAL, animations: 'animations' in o ? o.animations : { records: [ TRACK ] }, off: o.off || [] } );
const timelineOf = ( r ) => find( r.skeleton, ( x ) => 'sgs/timeline' === x.name )[ 0 ];

test( 'MUST FAIL: the width alternative names the strip\'s own element for each part the pinned form reads', () => {
	const t = timelineOf( propose() );
	assert.equal( t.widthAlternatives.length, 1 );
	const [ alt ] = t.widthAlternatives;
	assert.equal( alt.key, 'Root/9#0', 'the strip row' );
	assert.deepEqual( alt.shown, [ 375, 768 ] );
	assert.deepEqual( t.draftSlots[ SLOT.date ], { tpl: KEYS.year }, 'the pinned form reads the year at the pinned card' );
	assert.equal( alt.slots[ SLOT.date ], 'Root/13#0', 'the year at the strip\'s card' );
	assert.equal( alt.slots[ SLOT.title ], 'Root/14#0', 'the title' );
	assert.equal( alt.slots[ SLOT.card ], 'Root/10#0', 'the card box' );
	assert.equal( alt.slots[ SLOT.image ], 'Root/11#0', 'the photo\'s frame (the photo\'s only parent)' );
	assert.equal( alt.slots[ SLOT.strip ], 'Root/9#0', 'the row that lays out the cards' );
	assert.deepEqual( skeletonProblems( propose().skeleton ), [] );
} );

test( 'MUST FAIL: the pinned form reads the card and the photo\'s frame at its own first card (rules.itemFieldSlots copy and image)', () => {
	const t = timelineOf( propose() );
	assert.deepEqual( t.draftSlots[ SLOT.card ], { tpl: KEYS.card } );
	assert.deepEqual( t.draftSlots[ SLOT.image ], { tpl: KEYS.frame } );
} );

test( 'negative controls: a part the strip does not draw, a strip with no loop, a strip drawn where the pin is, the rule off', () => {
	const noLoop = timelineOf( propose( { noLoop: true } ) );
	assert.deepEqual( noLoop.widthAlternatives, [ { key: 'Root/9#0', shown: [ 375, 768 ] } ], 'a strip with no entries of its own is the root alternative only' );
	const wide = timelineOf( propose( { stripShown: [ 375, 768, 1440 ] } ) );
	assert.equal( wide.widthAlternatives, undefined, 'a strip drawn at the pin\'s width is no alternative' );
	const partial = timelineOf( propose( { cal: { dateFontSize: { slot: SLOT.date } } } ) );
	assert.deepEqual( Object.keys( partial.widthAlternatives[ 0 ].slots ), [ SLOT.date ], 'only the calibrated part has an alternative' );
	const bare = timelineOf( propose( { pinnedNoPhoto: true } ) );
	assert.equal( bare.draftSlots[ SLOT.image ], undefined, 'the pinned card prints no picture' );
	assert.equal( bare.widthAlternatives[ 0 ].slots[ SLOT.image ], undefined, 'a part the pinned form does not read has no alternative, whatever the strip draws' );
	assert.ok( bare.widthAlternatives[ 0 ].slots[ SLOT.date ], 'the parts it does read keep theirs' );
	assert.deepEqual( skeletonProblems( propose( { pinnedNoPhoto: true } ).skeleton ), [] );
	const none = timelineOf( propose( { off: [ 'itemFieldSlots' ] } ) );
	assert.equal( none.widthAlternatives[ 0 ].slots, undefined, 'no part is read at the pinned card, so none has an alternative' );
	assert.ok( ! JSON.stringify( cleanTree( structuredClone( propose().skeleton ) ) ).includes( 'widthAlternatives' ), 'the block tree Fill writes never carries it' );
} );

test( 'the rule names css_elements the timeline has for its card and its picture frame', () => {
	const bad = ( over ) => {
		const f = widgetFacts( REPO );
		const entry = f.decisions.rules.itemFieldSlots.blocks.find( ( b ) => 'sgs/timeline' === b.block );
		Object.assign( entry, over );
		return decisionsProblems( f ).filter( ( p ) => /itemFieldSlots/.test( p ) );
	};
	assert.deepEqual( bad( {} ), [], 'the shipped rule is valid' );
	assert.equal( bad( { image: { elements: [ 'noSuchPart' ] } } ).length, 1 );
	assert.equal( bad( { image: { elements: [] } } ).length, 1 );
	assert.equal( bad( { copy: { elements: [ 'noSuchPart' ] } } ).length, 1 );
} );

test( 'a frame that holds more than the picture is no photo frame: the picture itself is the part', () => {
	const t = timelineOf( propose( { badge: true } ) );
	assert.deepEqual( t.draftSlots[ SLOT.image ], { tpl: 'Root/6#0' }, 'the pinned card\'s picture' );
	assert.equal( t.widthAlternatives[ 0 ].slots[ SLOT.image ], 'Root/13#0', 'the strip card\'s picture' );
} );

test( 'skeletonProblems refuses an alternative\'s slot that the node does not read or that is no draft key', () => {
	const sk = [ { name: 'sgs/timeline', attributes: {}, draftRef: { tpl: 'Root/3#0' }, draftSlots: { '.a': { tpl: 'Root/7#0' } }, widthAlternatives: [ { key: 'Root/9#0', shown: [ 375 ], slots: { '.a': 'Root/13#0' } } ] } ];
	assert.deepEqual( skeletonProblems( sk ), [] );
	sk[ 0 ].widthAlternatives[ 0 ].slots = { '.b': 'Root/13#0' };
	assert.ok( skeletonProblems( sk ).some( ( p ) => /widthAlternatives slots/.test( p ) ), 'a slot the node has no draftSlots entry for' );
	sk[ 0 ].widthAlternatives[ 0 ].slots = { '.a': 'not a key' };
	assert.ok( skeletonProblems( sk ).some( ( p ) => /widthAlternatives slots/.test( p ) ), 'a value that is no draft key' );
} );

test( 'MUST FAIL: Fill reads each part\'s alternative: a job per part slot of an alternative that names it, none for a slot it does not', () => {
	const nodes = skeletonNodes( propose().skeleton.filter( ( n ) => 'sgs/timeline' === n.name || true ) );
	const jobs = alternateJobs( nodes );
	const timeline = nodes.find( ( n ) => 'sgs/timeline' === n.name );
	const date = timeline.targets.find( ( t ) => t.slot === SLOT.date );
	const root = timeline.targets.find( ( t ) => '' === t.slot );
	const mine = jobs.filter( ( j ) => j.owner === timeline.index );
	assert.deepEqual( mine.find( ( j ) => j.alt.of === date.id )?.finder, { tpl: 'Root/13#0' } );
	assert.equal( mine.find( ( j ) => j.alt.of === date.id )?.root, false );
	assert.equal( mine.find( ( j ) => j.alt.of === date.id )?.slot, SLOT.date );
	assert.deepEqual( mine.find( ( j ) => j.alt.of === root.id )?.finder, { tpl: 'Root/9#0' }, 'the root keeps its alternative' );
	assert.equal( mine.find( ( j ) => j.alt.of === root.id )?.root, true );
	const strip = timeline.targets.find( ( t ) => t.slot === SLOT.strip );
	assert.deepEqual( mine.find( ( j ) => j.alt.of === strip.id )?.finder, { tpl: 'Root/9#0' } );
	assert.equal( new Set( mine.map( ( j ) => j.id ) ).size, mine.length, 'every alternative job has its own id' );
	const bare = skeletonNodes( propose( { off: [ 'itemFieldSlots' ] } ).skeleton );
	assert.deepEqual( alternateJobs( bare ).map( ( j ) => j.alt.of ), [ bare.find( ( n ) => 'sgs/timeline' === n.name ).targets[ 0 ].id ], 'a slot the alternative names nothing for has no job' );
} );

// ---- the merge, with a result in the reader's shape ----
const snap = ( styles, box = { w: 50, h: 20 } ) => ( { styles, box } );
test( 'MUST FAIL: a part slot absent at a width takes its alternative\'s read there; a part drawn at a width keeps its own', () => {
	const jobs = [ { id: '0:.d>alt:0', alt: { of: '0:.d', key: 'Root/13#0' } }, { id: '0:.t>alt:0', alt: { of: '0:.t', key: 'Root/14#0' } } ];
	const result = {
		widths: {
			375: { '0:.d': { missing: true }, '0:.d>alt:0': snap( { 'font-size': '56px' } ), '0:.t': { missing: true }, '0:.t>alt:0': { missing: true } },
			1440: { '0:.d': snap( { 'font-size': '144px' } ), '0:.d>alt:0': { missing: true }, '0:.t': snap( { 'font-size': '28px' } ), '0:.t>alt:0': snap( { 'font-size': '21px' } ) },
		},
		declared: { 375: { '0:.d>alt:0': { 'font-size': '56px' } } },
	};
	mergeAlternates( result, jobs );
	assert.equal( result.widths[ 375 ][ '0:.d' ].styles[ 'font-size' ], '56px', 'the year at 375 is the strip\'s' );
	assert.deepEqual( result.declared[ 375 ][ '0:.d' ], { 'font-size': '56px' } );
	assert.equal( result.widths[ 1440 ][ '0:.d' ].styles[ 'font-size' ], '144px', 'the year at 1440 is the pinned card\'s' );
	assert.equal( result.widths[ 1440 ][ '0:.t' ].styles[ 'font-size' ], '28px', 'a title drawn at 1440 keeps its own read, whatever its alternative reads' );
	assert.equal( result.widths[ 375 ][ '0:.t' ].missing, true, 'a title with no strip element stays unread' );
	assert.ok( ! JSON.stringify( result ).includes( '>alt:' ), 'no alternative id is left' );
} );

// ---- read side: a real browser over a planted draft ----
const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
body { margin: 0 }
.pin { display: block }
.strip { display: none; gap: 16px; overflow-x: auto }
@media (max-width: 1023px) { .pin { display: none } .strip { display: flex } }
.pin article { border-radius: 30px; width: 300px } .pin .yr { font-size: 144px } .pin .tt { font-size: 28px } .pin .fr { height: 400px }
.strip article { border-radius: 24px; width: 260px } .strip .yr { font-size: 56px } .strip .tt { font-size: 21px } .strip .fr { height: 190px }
.lone { font-size: 17px }
</style></head><body><div class="sc-host" data-sc-name="Root">
<div class="pin" data-dc-tpl="3"><article data-dc-tpl="4"><div class="fr" data-dc-tpl="5"></div><span class="yr" data-dc-tpl="7">1962</span><h3 class="tt" data-dc-tpl="8">A shop</h3></article></div>
<div class="strip" data-dc-tpl="9"><article data-dc-tpl="10"><div class="fr" data-dc-tpl="11"></div><span class="yr" data-dc-tpl="13">1962</span><h3 class="tt" data-dc-tpl="14">A shop</h3></article></div>
<p class="lone" data-dc-tpl="20">Alone</p>
</div></body></html>`;
const TREE = [ { name: 'sgs/timeline', attributes: {}, innerBlocks: [], draftRef: { tpl: 'Root/3#0' },
	draftSlots: { [ SLOT.date ]: { tpl: 'Root/7#0' }, [ SLOT.title ]: { tpl: 'Root/8#0' }, [ SLOT.card ]: { tpl: 'Root/4#0' }, [ SLOT.image ]: { tpl: 'Root/5#0' } },
	widthAlternatives: [ { key: 'Root/9#0', shown: [ 375, 768 ], slots: { [ SLOT.date ]: 'Root/13#0', [ SLOT.card ]: 'Root/10#0', [ SLOT.image ]: 'Root/11#0' } } ] },
{ name: 'sgs/text', attributes: {}, innerBlocks: [], draftRef: { tpl: 'Root/20#0' } } ];
let served;
let read;
let plain;
let nodes;
before( async () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'strip-parts-' ) );
	fs.writeFileSync( path.join( dir, 'index.html' ), HTML );
	served = await serveDraft( dir );
	nodes = skeletonNodes( TREE );
	read = await readDraft( { url: served.url, nodes, headless: true, sweep: false } );
	plain = await readDraft( { url: served.url, nodes: skeletonNodes( [ { ...TREE[ 0 ], widthAlternatives: [ { key: 'Root/9#0', shown: [ 375, 768 ] } ] }, TREE[ 1 ] ] ), headless: true, sweep: false } );
} );
after( () => served?.close() );
const at = ( slot ) => nodes[ 0 ].targets.find( ( t ) => t.slot === slot ).id;
const px = ( r, w, id, prop ) => r.widths[ w ][ id ]?.styles?.[ prop ];

test( 'MUST FAIL: at 375 and 768 the year, the card and the photo\'s frame read the strip\'s elements; at 1440 the pinned ones', () => {
	for ( const w of [ 375, 768 ] ) {
		assert.equal( px( read, w, at( SLOT.date ), 'font-size' ), '56px', `the year at ${ w }` );
		assert.equal( px( read, w, at( SLOT.card ), 'border-radius' ), '24px', `the card at ${ w }` );
		assert.equal( px( read, w, at( SLOT.image ), 'height' ), '190px', `the frame at ${ w }` );
	}
	assert.equal( px( read, 1440, at( SLOT.date ), 'font-size' ), '144px' );
	assert.equal( px( read, 1440, at( SLOT.card ), 'border-radius' ), '30px' );
	assert.equal( px( read, 1440, at( SLOT.image ), 'height' ), '400px' );
} );

test( 'negative controls: a part the alternative names no element for reads nothing at 375; the root alternative alone leaves every part unread; nothing else is disturbed', () => {
	assert.ok( isAbsent( read.widths[ 375 ][ at( SLOT.title ) ] ), 'the title has no strip element in the alternative' );
	assert.equal( px( read, 1440, at( SLOT.title ), 'font-size' ), '28px' );
	for ( const slot of [ SLOT.date, SLOT.card, SLOT.image ] ) {
		assert.ok( isAbsent( plain.widths[ 375 ][ nodes[ 0 ].targets.find( ( t ) => t.slot === slot ).id ] ), `${ slot } with the root alternative alone` );
	}
	assert.equal( px( read, 375, nodes[ 1 ].targets[ 0 ].id, 'font-size' ), '17px' );
	assert.ok( ! JSON.stringify( [ read.widths, read.declared, read.failures ] ).includes( '>alt:' ), 'no alternative id is left in the read' );
	assert.deepEqual( Object.keys( read.widths[ 375 ] ).sort(), nodes.flatMap( ( n ) => n.targets.map( ( t ) => t.id ) ).sort() );
} );
