// The gift switch inside the basket panel (Spec 27 FR-30-17; lib/skeleton-panel-gift.mjs): where the draft's drawer or flyout draws
// a tick box that shows a note box, the header's basket block takes one `sgs/gift-order` as an inner block, with the draft's words,
// and the basket's own gift box is written no setting (data/part-look-modes.json `innerReplaces`). Its look is part-look's surface
// `header-gift`: the basket page's gift parts read inside the panel (lib/part-locator-groups.mjs). Tests marked MUST FAIL fail
// without the code they name. Planted drafts; no site.
// Run: SGS_NO_SITE=1 node --test tests/skeleton-panel-gift.test.mjs (from scripts/computed-route)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { panelGiftPass, panelSwitches } from '../lib/skeleton-panel-gift.mjs';
import { expandGroups } from '../lib/part-locator-groups.mjs';
import { modeWrites, partLookSurfacesFor, readLocators } from '../lib/fill-part-look-modes.mjs';
import { READ_PROPS, findPartsInPage } from '../lib/fill-part-look.mjs';
import { readTick } from '../lib/part-look-tick.mjs';
import { livePathOf } from '../lib/part-look-address.mjs';
import { loadChromium } from '../lib/fill-read.mjs';
import { lintSkeleton } from '../lint.mjs';
import { openDb } from '../lib/db.mjs';

const line = '<sc-for list="{{ items }}" as="it"><div style="display:grid;grid-template-columns:72px 1fr auto"><span>{{ it.name }}</span><span>{{ it.variant }}</span><button onClick="{{ it.dec }}">−</button><button onClick="{{ it.inc }}">+</button><span>{{ it.total }}</span></div></sc-for>';
const script = ( vals ) => `<script type="text/x-dc" data-dc-script>
class P {
  renderVals() {
    const gift = this.state.gift;
    return { ${ vals } };
  }
}
</script>`;

// A drawer: order lines, the switch in their scroller with a note box and the characters left, then the total and the checkout.
const NOTE = '<textarea value="{{ gift.message }}" onChange="{{ onMsg }}" rows="3" placeholder="Well done!"></textarea><div style="font-size:13px;text-align:right">{{ msgLeft }} characters left</div>';
const drawer = ( { shows = NOTE, checkout = '<a href="Checkout.dc.html">Checkout</a>' } = {} ) => `<x-dc>
<header><button onClick="{{ open }}">Basket {{ count }}</button></header>
<aside aria-label="Basket" style="position:fixed;top:0;right:0">
  <div><span>Your basket</span><button onClick="{{ close }}">×</button></div>
  <div style="flex:1">${ line }
    <div style="margin-top:18px">
      <label style="display:flex;align-items:center"><input type="checkbox" checked="{{ gift.on }}" onChange="{{ toggleGift }}"><span><span>This is a gift</span><span>We leave the prices off.</span></span></label>
      <sc-if value="{{ gift.on }}">${ shows }</sc-if>
    </div>
  </div>
  <div><span>Subtotal {{ subText }}</span>${ checkout }</div>
</aside>
</x-dc>
${ script( 'gift, msgLeft: 200 - (gift.message || \'\').length, toggleGift: e => this.set(e.target.checked), onMsg: e => this.setState({ msg: e.target.value.slice(0, 200) })' ) }`;

// A flyout of another draft: the switch under the checkout link, a name field with the note, other words and another limit.
const FLYOUT = `<x-dc>
<div role="dialog" style="position:absolute">
  <ul>${ line }</ul>
  <a href="/checkout/">Pay now</a>
  <section>
    <label><input type="checkbox" checked="{{ wrap.on }}" onChange="{{ toggleWrap }}"><span><span>Wrap it up</span></span></label>
    <sc-if value="{{ wrap.on }}">
      <input type="text" value="{{ wrap.to }}" placeholder="Their name">
      <textarea value="{{ wrap.note }}" onChange="{{ onNote }}" placeholder="A few words"></textarea>
      <p>Room for {{ room }} more</p>
    </sc-if>
  </section>
</div>
</x-dc>
${ script( 'wrap: this.state.wrap, room: 90 - (this.state.wrap.note || \'\').length, toggleWrap: e => this.set(e.target.checked), onNote: e => this.setState({ note: e.target.value.slice(0, 90) })' ) }`;

let dir;
const draft = ( file, source ) => fs.writeFileSync( path.join( dir, file ), source );
before( () => ( dir = fs.mkdtempSync( path.join( os.tmpdir(), 'panel-gift-' ) ) ) );
after( () => fs.rmSync( dir, { recursive: true, force: true } ) );

const cart = ( mode = 'drawer', component = 'SiteHeader' ) => ( { name: 'sgs/cart', attributes: { displayMode: mode }, draftRef: { tpl: `Root>${ component }@7#0/28#0` }, innerBlocks: [] } );
const tree = ( ...carts ) => [ { name: 'sgs/container', attributes: {}, innerBlocks: carts } ];
const run = ( nodes, over = {} ) => panelGiftPass( { tree: nodes, records: [], draftDir: dir, mainFile: 'Home.dc.html', ...over } );
const giftsOf = ( nodes ) => nodes[ 0 ].innerBlocks.map( ( c ) => c.innerBlocks );

test( 'MUST FAIL: a drawer\'s tick with a note box places sgs/gift-order in the basket block, under the lines, with the draft\'s words, limit and counter', () => {
	draft( 'SiteHeader.dc.html', drawer() );
	const got = run( tree( cart(), cart() ) );
	const want = { name: 'sgs/gift-order', innerBlocks: [], attributes: { basketLabel: 'This is a gift', basketHelp: 'We leave the prices off.', messagePlaceholder: 'Well done!', messageLimit: 200, basketFields: 'note', characterCountText: '%3$d characters left' } };
	assert.deepEqual( giftsOf( got.tree ), [ [ want ], [ want ] ], 'each basket block of the tree takes it' );
	assert.deepEqual( got.tree[ 0 ].innerBlocks.map( ( c ) => c.attributes.panelExtrasPlacement ), [ 'after-items', 'after-items' ] );
	// The switch keeps its own distance from the last line, so the area round it adds none above.
	assert.deepEqual( got.tree[ 0 ].innerBlocks.map( ( c ) => c.decided.panelExtrasPadding ), [ { desktop: { top: '0px' } }, { desktop: { top: '0px' } } ] );
	assert.match( got.placed[ 0 ].at, /read in SiteHeader\.dc\.html/ );
	// Fill takes the tree: no node carries a look among its plain attributes.
	assert.deepEqual( lintSkeleton( got.tree, openDb() ), [] );
	// A second run places no second block.
	assert.deepEqual( giftsOf( run( got.tree ).tree ), [ [ want ], [ want ] ] );
} );

test( 'MUST FAIL: a flyout with a name field keeps both fields, takes its own words and sits by its side of the checkout', () => {
	draft( 'TopBar.dc.html', FLYOUT );
	const got = run( tree( cart( 'flyout', 'TopBar' ) ) );
	assert.deepEqual( giftsOf( got.tree )[ 0 ][ 0 ].attributes, { basketLabel: 'Wrap it up', messagePlaceholder: 'A few words', messageLimit: 90, characterCountText: 'Room for %3$d more' } );
	assert.equal( got.tree[ 0 ].innerBlocks[ 0 ].attributes.panelExtrasPlacement, 'below-totals' );
	assert.equal( 'panelExtrasPadding' in ( got.tree[ 0 ].innerBlocks[ 0 ].decided || {} ), false, 'below the totals the area keeps its own padding' );
} );

test( 'MUST FAIL: the panel is read from a surface record every page draws, where the basket block names no component', () => {
	draft( 'Panel.dc.html', drawer() );
	const bare = { name: 'sgs/cart', attributes: {}, innerBlocks: [] };
	const got = run( tree( bare ), { records: [ { kind: 'drawer', route: '*', dc: 'Panel' } ] } );
	assert.equal( giftsOf( got.tree )[ 0 ].length, 1 );
} );

test( 'no block: a tick with no note box, two such ticks, no tick, a tick outside a basket panel, a basket that opens no panel', () => {
	const none = ( source, node = cart() ) => {
		draft( 'SiteHeader.dc.html', source );
		const got = run( tree( node ) );
		assert.deepEqual( giftsOf( got.tree ), [ [] ] );
		assert.equal( got.tree[ 0 ].innerBlocks[ 0 ].attributes.panelExtrasPlacement, undefined );
		return got;
	};
	none( drawer( { shows: '<p>We wrap it for you.</p>' } ) );
	none( drawer().replace( '</aside>', '<div><label><input type="checkbox" checked="{{ b }}">Also</label><sc-if value="{{ b }}"><textarea></textarea></sc-if></div></aside>' ) );
	none( drawer().replace( /<input type="checkbox"[^>]*>/, '' ) );
	// A form's own tick with a note box: no panel, or no checkout in it.
	none( drawer().replace( '<aside aria-label="Basket" style="position:fixed;top:0;right:0">', '<section>' ).replace( '</aside>', '</section>' ) );
	none( drawer( { checkout: '<button>Send</button>' } ) );
	none( drawer(), cart( 'link' ) );
	assert.equal( panelSwitches( drawer() ).length, 1, 'the same draft with its switch is found' );
} );

test( 'MUST FAIL: a basket block holding the gift block is written none of its own gift box\'s settings; one without keeps them', () => {
	const mode = ( attr, value ) => ( { attr, value, mode: true, evidence: attr } );
	const results = { header: { block: 'sgs/cart', build: { writes: [ mode( 'panelGiftShow', true ), mode( 'panelGiftLabel', 'This is a gift' ), mode( 'panelTitle', 'Bag' ) ], gaps: [] } } };
	const write = ( innerBlocks ) => {
		const nodes = [ { index: 0, name: 'sgs/cart', node: {} } ];
		const flat = [ { name: 'sgs/cart', attributes: {}, innerBlocks } ];
		return modeWrites( { results, wanted: [ { surface: 'header', block: 'sgs/cart', cross: false } ], nodes, flat, refOf: () => 'cart', attrExists: () => true } );
	};
	const held = write( [ { name: 'sgs/gift-order' } ] );
	assert.deepEqual( held.writes.map( ( w ) => w.attr ), [ 'panelTitle' ] );
	assert.deepEqual( held.kept.map( ( k ) => [ k.setting, k.reason ] ), [ [ 'panelGiftShow', 'inner-block' ], [ 'panelGiftLabel', 'inner-block' ] ] );
	assert.deepEqual( held.lost, [] );
	assert.deepEqual( write( [] ).writes.map( ( w ) => w.attr ), [ 'panelGiftShow', 'panelGiftLabel', 'panelTitle' ] );
} );

test( 'MUST FAIL: the distance from the lines to the gift box is carried to the gift block\'s own margin, the top side alone, whichever surface was written first', () => {
	const box = ( t, b ) => ( { top: `${ t }px`, right: '0px', bottom: `${ b }px`, left: '0px' } );
	const margin = { attr: 'giftBoxMargin', value: { desktop: box( 2, 9 ), mobile: box( 4, 9 ) }, property: 'margin', mode: true, evidence: 'giftBoxMargin' };
	const results = { header: { block: 'sgs/cart', build: { writes: [ margin ], gaps: [] } } };
	const write = ( innerBlocks, writes = results ) => {
		const flat = [ { name: 'sgs/cart', attributes: {}, innerBlocks }, ...innerBlocks ];
		return modeWrites( { results: writes, wanted: [ { surface: 'header', block: 'sgs/cart', cross: false } ], nodes: [ { index: 0, name: 'sgs/cart', node: {} } ], flat, refOf: ( n ) => n.name, attrExists: () => true } );
	};
	const gift = { name: 'sgs/gift-order', attributes: { margin: { desktop: box( 18, 6 ) } } };
	const got = write( [ gift ] );
	assert.deepEqual( gift.attributes.margin, { desktop: box( 2, 6 ), mobile: { top: '4px' } }, 'the draft element\'s other sides stay' );
	assert.deepEqual( got.writes.map( ( w ) => [ w.block, w.attr ] ), [ [ 'sgs/gift-order', 'margin' ] ] );
	// Control: a basket block with no gift block inside takes the value itself and nothing is carried.
	assert.deepEqual( write( [] ).writes.map( ( w ) => w.attr ), [ 'giftBoxMargin' ] );
} );

test( 'MUST FAIL: the drawer\'s gift surface is read with the header, only where the tree holds the block, on the page a panel opens on', () => {
	const locators = readLocators();
	const loc = locators.surfaces[ 'header-gift' ];
	assert.deepEqual( [ loc.block, loc.entryOf, loc.group ], [ 'sgs/gift-order', 'header', 'drawer-gift' ] );
	assert.ok( loc.placedWhereDrawn );
	const nodes = [ { index: 0, name: 'sgs/cart', node: {} }, { index: 1, name: 'sgs/gift-order', node: {} } ];
	const read = ( n ) => partLookSurfacesFor( { locators, template: null, nodes: n, surfaceKey: 'header' } ).map( ( w ) => w.surface );
	assert.ok( read( nodes ).includes( 'header-gift' ) );
	assert.ok( ! read( nodes.slice( 0, 1 ) ).includes( 'header-gift' ) );
	assert.equal( livePathOf( { surface: 'header-gift', loc, rows: [], postId: 5, productPath: () => '/p/' } ), '/' );
	const cli = fs.readFileSync( new URL( '../part-look.mjs', import.meta.url ), 'utf8' );
	assert.match( cli, /const SURFACES = \[[^\]]*'header-gift'/ );
	assert.match( cli, /const locators = withRows \?\? expandGroups\(/ );
	assert.equal( cli.match( /openDrawer: 'header' === \( loc\.entryOf \?\? surface \),/g )?.length, 2 );
} );

// The panel drawn closed, off the screen, its note box added by the page's script once the tick box is ticked.
const CLOSED = `<!doctype html><body><header><button>Basket 2</button></header>
<main><label><input type="checkbox"> Email me</label><textarea></textarea></main>
<aside role="dialog" aria-modal="true" style="position:fixed;top:0;right:0;width:400px;height:100%;overflow:auto;transform:translateX(105%)">
	<div><h2>Your basket</h2><button>×</button></div>
	<div>
		${ [ 'Oat bites', 'Fig rolls' ].map( ( n ) => `<div style="display:grid"><span>${ n }</span><span>Box</span><button>−</button><button>+</button><span>£12.00</span></div>` ).join( '' ) }
		<div id="box" style="margin-top:18px;border:2px dashed #3A2A22;padding:10px 16px">
			<label style="display:flex;align-items:center;min-height:48px"><input id="t" type="checkbox"><span style="display:flex;flex-direction:column"><span>This is a gift</span><span style="font-size:14px">We leave the prices off.</span></span></label>
		</div>
	</div>
	<div><span>Subtotal £24.00</span><a href="/checkout/">Checkout</a></div>
</aside>
<script>
document.getElementById( 't' ).addEventListener( 'change', () => document.getElementById( 'box' ).insertAdjacentHTML( 'beforeend', '<textarea rows="3" style="border-radius:12px;font-size:22px"></textarea><div style="font-size:13px;text-align:right">200 characters left</div>' ) );
</script>`;

test( 'MUST FAIL: the gift parts are read inside the closed panel, never the page\'s own tick box, and the ticked parts with the characters left', async () => {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const page = await ( await browser.newContext( { viewport: { width: 1440, height: 900 } } ) ).newPage();
		await page.setContent( CLOSED );
		const group = readLocators().groups[ 'drawer-gift' ];
		const spec = { anchors: group.anchors, parts: group.parts, probe: group.probe, probePart: group.probePart };
		const names = Object.keys( group.parts );
		const found = await page.evaluate( findPartsInPage, { spec, names, props: READ_PROPS, pages: {} } );
		assert.equal( found.panel?.[ 0 ]?.styles?.[ 'border-top-style' ], 'dashed' );
		assert.equal( found.switch?.[ 0 ]?.styles?.[ 'align-items' ], 'center' );
		assert.equal( found.help?.[ 0 ]?.text, 'We leave the prices off.' );
		assert.equal( found.note?.length ?? 0, 0 );
		const added = await readTick( { page, found, spec, names, props: READ_PROPS, pages: {} } );
		assert.deepEqual( added.sort(), [ 'count', 'field', 'fields', 'note' ] );
		assert.equal( found.note[ 0 ].styles[ 'font-size' ], '22px' );
		assert.equal( found.count[ 0 ].text, '200 characters left' );
		assert.equal( found.count[ 0 ].styles[ 'text-align' ], 'right' );
	} finally {
		await browser.close();
	}
} );

test( 'a scoped group takes the other group\'s parts; a group without `partsOf` is unchanged', () => {
	const raw = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) );
	const made = expandGroups( raw ).groups;
	assert.deepEqual( made.gift, raw.groups.gift );
	assert.equal( made[ 'drawer-gift' ].anchors.tick.from, 'drawer' );
	assert.equal( made[ 'drawer-gift' ].anchors.tick.match.scope, undefined );
	assert.equal( made[ 'drawer-gift' ].anchors.tick.match.notInAnchor, 'lines' );
	assert.equal( made[ 'drawer-gift' ].probePart, 'switchTick' );
} );
