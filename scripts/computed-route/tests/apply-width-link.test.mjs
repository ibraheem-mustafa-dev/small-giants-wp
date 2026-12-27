// The width and link families. Run: node --test tests/apply-width-link.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { width, fillOf, tokenCount } from '../lib/apply-family-width.mjs';
import { link } from '../lib/apply-family-link.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const at = ( f ) => ( { 1440: f, 768: f, 375: f } );
const box = ( x, y, w, h ) => ( { x, y, w, h } );
const target = { ref: 'cr-ref-x-1', tpl: 'Root/1#0' };
const f = ( o = {} ) => ( { tag: 'div', layout: box( 0, 0, 335, 100 ), styles: {}, ...o } );

test( 'width: a held entrance scale is not a difference (same layout box, no op)', () => {
	const draft = at( f( { styles: { 'max-width': 'none' } } ) );
	const live = at( f( { box: box( 7, 0, 322, 96 ), styles: { 'max-width': 'none' } } ) );
	assert.deepEqual( width.decide( { target, draft, live, saved: {}, block: 'sgs/container', db } ), [] );
} );

test( 'width: a limit the content band already holds leaves the root alone', () => {
	const draft = { 1440: f( { styles: { 'max-width': '1320px' } } ), 768: f( { styles: { 'max-width': '1320px' } } ), 375: f( { styles: { 'max-width': '1320px' } } ) };
	const live = at( f( { styles: { 'max-width': 'none' } } ) );
	const items = width.decide( { target: { ref: 'r', tpl: 'Root/1#0' }, draft, live, saved: { contentWidth: { desktop: '1320px' } }, block: 'sgs/site-header-row', db: null, widths: [ 1440, 768, 375 ] } );
	assert.deepEqual( items.filter( ( i ) => 'max-width' === i.prop ).map( ( i ) => i.status ), [ 'equal' ] );
} );

test( 'width: a different max-width writes the tier object, keeping saved tiers', () => {
	const draft = { 1440: f( { styles: { 'max-width': '1240px' } } ), 768: f( { styles: { 'max-width': 'none' } } ), 375: f( { styles: { 'max-width': 'none' } } ) };
	const live = at( f( { styles: { 'max-width': '1400px' } } ) );
	const [ item ] = width.decide( { target, draft, live, saved: { maxWidth: { tablet: '700px' } }, block: 'sgs/container', db } );
	assert.equal( item.status, 'op' );
	assert.deepEqual( item.writes[ 0 ].value, { tablet: '700px', desktop: '1240px' } );
	assert.deepEqual( item.checks, [ { width: 1440, prop: 'max-width', want: '1240px' } ] );
} );

test( 'width: a cap cut by the side padding a box above holds is the same look (Fill\'s 660px stays, not the draft box\'s 700px)', () => {
	const pad = ( cap, side, sizing = 'border-box' ) => at( f( { styles: { 'max-width': cap, 'padding-left': side, 'padding-right': side, 'box-sizing': sizing } } ) );
	const caps = ( draft, live ) => width.decide( { target, draft, live, saved: { maxWidth: { desktop: '660px' } }, block: 'sgs/text', db } ).filter( ( i ) => 'max-width' === i.prop );
	assert.deepEqual( caps( pad( '700px', '20px' ), pad( '660px', '0px' ) ).map( ( i ) => i.status ), [ 'equal' ] );
	assert.deepEqual( caps( pad( '700px', '20px' ), pad( '640px', '0px' ) ).map( ( i ) => i.status ), [ 'op' ], 'another room is a difference' );
	assert.deepEqual( caps( pad( '700px', '20px', 'content-box' ), pad( '660px', '0px' ) ).map( ( i ) => i.status ), [ 'op' ], 'a content box\'s cap holds no padding' );
	assert.deepEqual( caps( pad( '700px', '20px' ), pad( 'none', '0px' ) ).map( ( i ) => i.status ), [ 'op' ], 'no cap at all is a difference' );
} );

test( 'width: equal max-width writes nothing', () => {
	const same = at( f( { styles: { 'max-width': '1240px' } } ) );
	assert.deepEqual( width.decide( { target, draft: same, live: same, saved: {}, block: 'sgs/container', db } ), [] );
} );

test( 'width: an auto-fill post grid keeps its empty columns; auto-fit on a container writes the draft track list', () => {
	const fillDraft = at( f( { declared: 'repeat(auto-fill, minmax(290px, 1fr))' } ) );
	assert.deepEqual( width.decide( { target, draft: fillDraft, live: at( f() ), saved: {}, block: 'sgs/post-grid', db } )[ 0 ].writes, [ { attr: 'keepEmptyColumns', value: true } ] );
	assert.equal( width.decide( { target, draft: fillDraft, live: at( f() ), saved: { keepEmptyColumns: true }, block: 'sgs/post-grid', db } )[ 0 ].status, 'equal' );
	const fit = at( f( { declared: 'repeat(auto-fit, minmax(240px, 1fr))' } ) );
	const [ { writes } ] = width.decide( { target, draft: fit, live: at( f() ), saved: { minColumnWidth: { desktop: '240px' } }, block: 'sgs/container', db } );
	assert.equal( writes[ 0 ].attr, 'gridTemplateColumns' );
	assert.equal( writes[ 0 ].value.desktop, 'repeat(auto-fit, minmax(240px, 1fr))' );
	assert.deepEqual( writes[ 1 ], { attr: 'minColumnWidth', unset: true }, 'the setting that did nothing goes' );
} );

test( 'width: a stated track list with more columns than live goes to the track setting', () => {
	const draft = at( f( { declared: '40px minmax(0px, 1fr)', styles: { 'grid-template-columns': '40px 295px' } } ) );
	const live = at( f( { styles: { 'grid-template-columns': '335px' } } ) );
	assert.equal( tokenCount( '40px minmax(0px, 1fr)' ), 2 );
	assert.deepEqual( fillOf( 'repeat(auto-fit, minmax(100%, 1fr))' ), { mode: 'auto-fit', min: '100%' } );
	const [ item ] = width.decide( { target, draft, live, saved: {}, block: 'sgs/container', db } );
	assert.equal( item.writes[ 0 ].attr, 'gridTemplateColumns' );
} );

// A block whose root is not the grid (a header row's tracks sit on its content band) reads no tracks on the root the pair reads.
test( 'width: a block whose root lays out no tracks keeps the list its setting already holds for the draft track count (MUST FAIL: the declared list replaced it)', () => {
	const draft = { 1440: f( { declared: '1fr auto 1fr', styles: { 'grid-template-columns': '591px 170px 591px' } } ), 768: f( { declared: '1fr auto 1fr', styles: { 'grid-template-columns': '280px 170px 280px' } } ), 375: f( { declared: '1fr auto 1fr', styles: { 'grid-template-columns': '63px 170px 94px' } } ) };
	const live = at( f( { styles: { 'grid-template-columns': 'none' } } ) );
	const held = { gridTemplateColumns: { mobile: 'minmax(0, 1fr) minmax(0, 2.7fr) minmax(0, 1.49fr)', tablet: 'minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1.5fr)', desktop: 'minmax(0, 3.48fr) minmax(0, 1fr) minmax(0, 3.48fr)' } };
	const [ item ] = width.decide( { target, draft, live, saved: held, block: 'sgs/site-header-row', db } );
	assert.equal( item.status, 'equal' );
	assert.match( item.why, /inner part.*3 tracks/ );
	// A tier the setting leaves unset follows the wider one.
	const cascade = { gridTemplateColumns: { desktop: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)' } };
	assert.equal( width.decide( { target, draft, live, saved: cascade, block: 'sgs/site-header-row', db } )[ 0 ].status, 'equal' );
	// Negative controls: a list of another track count, an empty setting, and a root that does lay out tracks (wrongly) still write the declared list.
	const two = { gridTemplateColumns: { desktop: '1fr 1fr' } };
	assert.deepEqual( [ width.decide( { target, draft, live, saved: two, block: 'sgs/site-header-row', db } )[ 0 ].status, width.decide( { target, draft, live, saved: {}, block: 'sgs/site-header-row', db } )[ 0 ].status ], [ 'op', 'op' ] );
	const grid = at( f( { styles: { 'grid-template-columns': '335px' } } ) );
	assert.equal( width.decide( { target, draft, live: grid, saved: held, block: 'sgs/site-header-row', db } )[ 0 ].status, 'op' );
	// Only the width the setting does not hold is written.
	const part = { gridTemplateColumns: { desktop: '1fr 1fr 1fr', tablet: '1fr 1fr', mobile: '1fr' } };
	const [ some ] = width.decide( { target, draft, live, saved: part, block: 'sgs/site-header-row', db } );
	assert.equal( some.status, 'op' );
	assert.deepEqual( some.checks.map( ( c ) => c.width ).sort( ( a, b ) => a - b ), [ 375, 768 ], 'the held desktop width is not rewritten or re-checked' );
} );

const card = ( o = {} ) => f( { tag: 'a', href: '#/our-story', text: 'Our story Learn more', layout: box( 0, 0, 300, 200 ), styles: { cursor: 'pointer' }, ...o } );
const ctxFor = ( d, extra = {} ) => {
	const button = { tag: 'span', text: 'Learn more', layout: box( 10, 150, 100, 30 ), styles: {} };
	const lbtn = { tag: 'a', layout: box( 10, 150, 100, 30 ), styles: {} };
	const all = {
		blocks: { [ target.ref ]: { block: 'sgs/container', attrs: {} }, 'cr-ref-x-2': { block: 'sgs/button', attrs: { url: '#register-interest', ...( extra.button ?? {} ) } } },
		drafts: { 1440: { facts: { [ target.ref ]: d, 'cr-ref-x-2': button } } },
		lives: { 1440: { facts: { [ target.ref ]: f( { layout: box( 0, 0, 300, 200 ) } ), 'cr-ref-x-2': lbtn } } },
	};
	return { target, draft: at( d ), live: at( f( { layout: box( 0, 0, 300, 200 ) } ) ), saved: extra.saved ?? {}, block: 'sgs/container', db, links: null, all };
};
const live404 = { adapter: 'hash', rows: [ { route: 'our-story', slug: 'our-story', template: 'page', address: '/about/our-story/' } ], routeRow: new Map(), goRoutes: new Map(), catalogue: null, menuItems: [] };

test( 'link: an unresolvable draft hash is never written', () => {
	const [ item ] = link.decide( ctxFor( card() ) );
	assert.equal( item.status, 'no-setting' );
} );

test( 'link: a click row with no href takes the address its button already reaches; the button becomes visualOnly', () => {
	const items = link.decide( ctxFor( f( { tag: 'div', href: null, text: 'Row', layout: box( 0, 0, 300, 200 ), styles: { cursor: 'pointer' } } ) ) );
	assert.deepEqual( items[ 0 ].writes.map( ( w ) => w.attr ), [ 'sgsBlockLink', 'sgsBlockLinkLabel' ] );
	assert.equal( items[ 0 ].writes[ 0 ].value, '#register-interest' );
	assert.equal( items[ 1 ].ref, 'cr-ref-x-2' );
	assert.deepEqual( items[ 1 ].writes, [ { attr: 'visualOnly', value: true } ] );
} );

test( 'link: negative control, a plain container and an already linked card write nothing new', () => {
	assert.deepEqual( link.decide( ctxFor( f( { tag: 'div', href: null, styles: { cursor: 'auto' } } ) ) ), [] );
	const done = link.decide( ctxFor( f( { tag: 'div', href: null, text: 'Row', layout: box( 0, 0, 300, 200 ), styles: { cursor: 'pointer' } } ), { saved: { sgsBlockLink: '#register-interest' }, button: { visualOnly: true } } ) );
	assert.deepEqual( done.map( ( i ) => i.status ), [ 'equal' ] );
	const cue = link.decide( ctxFor( f( { tag: 'div', href: null, text: 'Row', layout: box( 0, 0, 300, 200 ), styles: { cursor: 'pointer' } } ), { saved: { sgsBlockLink: '#register-interest', sgsBlockLinkLabel: 'Register' }, button: { visualOnly: true } } ) );
	assert.equal( cue[ 0 ].writes.find( ( w ) => 'sgsBlockLinkLabel' === w.attr ).value, '', 'a card named by its cue takes the card text' );
	assert.equal( live404.rows.length, 1 );
} );

test( 'link: a post grid whose draft cards are anchors takes cardLink', () => {
	const ctx = { target, draft: at( f( { childAnchors: 6 } ) ), live: at( f() ), saved: {}, block: 'sgs/post-grid', db, all: {} };
	assert.deepEqual( link.decide( ctx )[ 0 ].writes, [ { attr: 'cardLink', value: true } ] );
	assert.deepEqual( link.decide( { ...ctx, draft: at( f( { childAnchors: 0 } ) ) } ), [] );
} );

test( 'width: a gallery whose tiles are shorter than the draft takes tileMinHeight; equal tiles write nothing', () => {
	const draft = at( f( { items: { n: 10, w: 134, h: 130, parentW: 300 } } ) );
	const live = at( f( { items: { n: 10, w: 97, h: 36, parentW: 300 } } ) );
	const [ item ] = width.decide( { target, draft, live, saved: {}, block: 'sgs/gallery', db } );
	assert.deepEqual( item.writes[ 0 ], { attr: 'tileMinHeight', value: { desktop: '130px' } } );
	assert.deepEqual( item.checks.find( ( c ) => 1440 === c.width ), { width: 1440, items: 'h', want: '130px' } );
	assert.deepEqual( width.decide( { target, draft, live: draft, saved: {}, block: 'sgs/gallery', db } ), [] );
} );

const sideways = { orientation: 'horizontal', mobileLayout: 'carousel', collapsePoint: 1024 };

test( 'width: a swipeable timeline card narrower than the track takes its share of the live swipe row as cardWidth', () => {
	const draft = { 1440: f(), 768: f( { items: { n: 5, w: 349, h: 200, parentW: 688 } } ), 375: f( { items: { n: 5, w: 281, h: 200, parentW: 335 } } ) };
	const live = { 1440: f(), 768: f( { items: { n: 5, w: 320, h: 200, parentW: 688 } } ), 375: f( { items: { n: 5, w: 285, h: 200, parentW: 335 } } ) };
	const [ item ] = width.decide( { target, draft, live, saved: sideways, block: 'sgs/timeline', db } );
	assert.deepEqual( item.writes[ 0 ].value, { tablet: 50.7, mobile: 83.9 } );
	assert.equal( width.decide( { target, draft, live: draft, saved: sideways, block: 'sgs/timeline', db } ).length, 0 );
} );

test( 'width: MUST FAIL on a share of the draft\'s own row, the tablet card is a share of the live row (draft 394 of 704, live row 748)', () => {
	const draft = { 1440: f(), 768: f( { items: { n: 5, w: 394, h: 200, parentW: 704 } } ), 375: f() };
	const live = { 1440: f(), 768: f( { items: { n: 5, w: 419, h: 200, parentW: 748 } } ), 375: f() };
	const [ item ] = width.decide( { target, draft, live, saved: sideways, block: 'sgs/timeline', db } );
	assert.deepEqual( item.writes[ 0 ].value, { tablet: 52.7 } );
	assert.equal( item.checks[ 0 ].want, '394px' );
} );

test( 'width: MUST FAIL on a share of the row at the wide width, the wide horizontal card is a share of the viewport', () => {
	const draft = { 1440: f( { items: { n: 5, w: 900, h: 500, parentW: 4500 } } ), 768: f(), 375: f() };
	const live = { 1440: f( { items: { n: 5, w: 1037, h: 500, parentW: 5200 } } ), 768: f(), 375: f() };
	const [ item ] = width.decide( { target, draft, live, saved: sideways, block: 'sgs/timeline', db } );
	assert.deepEqual( item.writes[ 0 ].value, { desktop: 62.5 } );
} );

test( 'width: negative control, a card as wide as the swipe row takes no share', () => {
	const draft = { 1440: f(), 768: f( { items: { n: 5, w: 688, h: 200, parentW: 688 } } ), 375: f() };
	const live = { 1440: f(), 768: f( { items: { n: 5, w: 600, h: 200, parentW: 688 } } ), 375: f() };
	assert.equal( width.decide( { target, draft, live, saved: sideways, block: 'sgs/timeline', db } ).length, 0 );
} );

test( 'width: negative control, a vertical timeline, a stacked narrow form and the default switch at 768 take no swipe-row share', () => {
	const draft = { 1440: f(), 768: f( { items: { n: 5, w: 349, h: 200, parentW: 688 } } ), 375: f( { items: { n: 5, w: 281, h: 200, parentW: 335 } } ) };
	const live = { 1440: f(), 768: f( { items: { n: 5, w: 320, h: 200, parentW: 688 } } ), 375: f( { items: { n: 5, w: 285, h: 200, parentW: 335 } } ) };
	assert.equal( width.decide( { target, draft, live, saved: {}, block: 'sgs/timeline', db } ).length, 0 );
	assert.equal( width.decide( { target, draft, live, saved: { orientation: 'horizontal', collapsePoint: 1024 }, block: 'sgs/timeline', db } ).filter( ( i ) => 'card-width' === i.prop && i.writes[ 0 ].value.mobile ).length, 0 );
	const [ item ] = width.decide( { target, draft, live, saved: { orientation: 'horizontal', mobileLayout: 'carousel' }, block: 'sgs/timeline', db } );
	assert.deepEqual( Object.keys( item.writes[ 0 ].value ), [ 'tablet', 'mobile' ] );
	assert.equal( item.writes[ 0 ].value.tablet, 45.4, 'at 768 with the default switch the timeline is in its wide form: a share of the viewport' );
} );

test( 'width: a fill op checks the live track count against the draft', () => {
	const draft = at( f( { declared: 'repeat(auto-fit, minmax(240px, 1fr))', styles: { 'grid-template-columns': '100px 100px 100px' } } ) );
	const [ item ] = width.decide( { target, draft, live: at( f() ), saved: {}, block: 'sgs/container', db } );
	assert.deepEqual( item.checks.find( ( c ) => 1440 === c.width ), { width: 1440, prop: 'grid-template-columns', tracks: 3 } );
} );

test( 'link: a card with its own hover and hover on its children, and no link, takes hoverAsCard', async () => {
	const { recordIndex } = await import( '../lib/apply-records.mjs' );
	const hover = ( id ) => ( { id: `R${ id }`, element: { dc: 'Main', template_tpl_id: String( id ) }, trigger: { type: 'hover' }, properties: [] } );
	const recordsIndex = recordIndex( [ hover( 5 ), hover( 7 ) ], 'Main' );
	const t = { ref: 'cr-ref-x-1', tpl: 'Root/5#0', reach: [ 5, 6, 7 ] };
	const base = { target: t, draft: at( f() ), live: at( f() ), saved: {}, block: 'sgs/container', db, links: null, all: {}, recordsIndex };
	assert.deepEqual( link.decide( base )[ 0 ].writes, [ { attr: 'hoverAsCard', value: true } ] );
	assert.deepEqual( link.decide( { ...base, recordsIndex: recordIndex( [ hover( 5 ) ], 'Main' ) } ), [] );
	assert.deepEqual( link.decide( { ...base, saved: { sgsBlockLink: '/x/' } } ), [] );
	assert.deepEqual( link.decide( { ...base, saved: { hoverAsCard: true } } ), [] );
} );

// A saved form's root stands on the page's grid of the form card and an aside (lib/skeleton-form-element.mjs); on Indus's
// 9 December clone the apply stage wrote that grid's `minmax(0px, 1fr) 340px` onto the trade form's root, so the form filled
// 512 of its 876px column beside an empty 340px track.
const formRoot = { ref: 'cr-ref-form-x-0', tpl: 'Root>Form@1#0/6#0' };
const gridDraft = { 1440: f( { declared: 'minmax(0px, 1fr) 340px', styles: { 'grid-template-columns': '876px 340px' } } ), 768: f( { styles: { 'grid-template-columns': '704px' } } ), 375: f( { styles: { 'grid-template-columns': '335px' } } ) };
const oneTrack = at( f( { styles: { 'grid-template-columns': '876px' } } ) );
const el = ( key, w1440, o = {} ) => ( { key, parentKey: 'Root>Form@1#0/6#0', position: { 1440: 'static' }, visible: { 1440: w1440 > 0 }, box: { 1440: { w: w1440 } }, ...o } );
const inventory = [ { key: 'Root>Form@1#0/6#0', parentKey: null }, el( 'Root>Form@1#0/7#0', 876 ), el( 'Root>Form@1#0/86#0', 340, { position: { 1440: 'sticky' } } ), el( 'Root>Form@1#0/103#0', 0 ) ];
const formCtx = ( o = {} ) => ( {
	target: formRoot, draft: gridDraft, live: oneTrack, saved: {}, block: 'sgs/container', db, surface: { name: 'form-x' },
	clientData: { inventories: { 'form-x': inventory } },
	all: { blocks: { 'cr-ref-form-x-0': { block: 'sgs/container', parent: null }, 'cr-ref-form-x-1': { block: 'sgs/form', parent: 'cr-ref-form-x-0' }, 'cr-ref-form-x-2': { block: 'sgs/form-field-text', parent: 'cr-ref-form-x-1' } } },
	...o,
} );
const trackItems = ( ctx ) => width.decide( ctx ).filter( ( i ) => 'columns' === i.prop );

test( 'MUST FAIL: a saved form root standing on the page grid of the form and an aside takes none of its tracks', () => {
	const [ item ] = trackItems( formCtx() );
	assert.equal( item.status, 'equal' );
	assert.match( item.why, /lays out 2 children in 2 tracks; this post's root holds 1 of them/ );
} );

test( 'negative controls: a form root holding every laid-out child, a root holding no form, a block inside its post and no inventory still write the tracks', () => {
	const op = ( ctx ) => trackItems( ctx )[ 0 ]?.status;
	const both = { ...formCtx().all.blocks, 'cr-ref-form-x-3': { block: 'sgs/container', parent: 'cr-ref-form-x-0' } };
	assert.equal( op( formCtx( { all: { blocks: both } } ) ), 'op' );
	const noForm = { 'cr-ref-form-x-0': { block: 'sgs/container', parent: null }, 'cr-ref-form-x-1': { block: 'sgs/container', parent: 'cr-ref-form-x-0' } };
	assert.equal( op( formCtx( { all: { blocks: noForm } } ) ), 'op' );
	const nested = { ...formCtx().all.blocks, 'cr-ref-form-x-0': { block: 'sgs/container', parent: 'cr-ref-form-x-9' } };
	assert.equal( op( formCtx( { all: { blocks: nested } } ) ), 'op' );
	assert.equal( op( formCtx( { clientData: {} } ) ), 'op' );
	// An absolutely placed child and one hidden at the width are not laid out: with the card alone the root holds all.
	const placed = [ inventory[ 0 ], inventory[ 1 ], el( 'Root>Form@1#0/86#0', 340, { position: { 1440: 'absolute' } } ), inventory[ 3 ] ];
	assert.equal( op( formCtx( { clientData: { inventories: { 'form-x': placed } } } ) ), 'op' );
} );

test( 'width: a gallery tile the draft gives a shape takes no fixed height', () => {
	const tile = ( h, ratio ) => at( f( { items: { n: 4, w: 147, h, parentW: 600, ratio } } ) );
	const decide = ( ratio ) => width.decide( { target, draft: tile( 147, ratio ), live: tile( 200, 'auto' ), saved: {}, block: 'sgs/gallery', db } ).filter( ( i ) => 'tile-height' === i.prop );
	assert.equal( decide( '1 / 1' ).length, 0 );
	assert.equal( decide( 'auto' ).length, 1 );
	assert.equal( decide( 'auto 4 / 3' ).length, 1 );
} );

test( 'width: a gallery\'s swipe row is no column count; a grid that flows by row still writes its columns', () => {
	const row = f( { styles: { 'grid-template-columns': '152px 152px 152px 152px 152px 152px', 'grid-auto-flow': 'column' } } );
	const three = f( { styles: { 'grid-template-columns': '200px 200px 200px', 'grid-auto-flow': 'row' } } );
	const live = at( f( { styles: { 'grid-template-columns': '49px 49px' } } ) );
	const cols = ( draft ) => width.decide( { target, draft, live, saved: {}, block: 'sgs/gallery', db } ).filter( ( i ) => 'columns' === i.prop );
	assert.deepEqual( cols( { 1440: three, 768: three, 375: row } )[ 0 ].writes[ 0 ].value, { desktop: 3 }, 'the row width writes no 6-column mobile tier' );
	assert.deepEqual( cols( at( row ) ), [], 'a row at every width has no column count to write' );
} );
