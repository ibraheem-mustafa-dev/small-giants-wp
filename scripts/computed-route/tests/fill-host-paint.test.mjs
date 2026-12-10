// FR-48-116: a surface mounted inside another surface (a header's mega panel, rendered inside the header's menu block) is judged
// against what the host passes to it, not against the theme (lib/fill-host-paint.mjs). The header Fill saves what reaches a
// panel in each menu block; the panel's Fill reads it as the `host` baseline of its top nodes.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { baselineSourceFn, equalBaseline, BASELINE_SOURCES } from '../lib/fill-resolve-state.mjs';
import { menuPaints, mountedMenu, hostValue, hostSurfaceKey, hostPaintFor, savedHostPaint, HOST_FILE } from '../lib/fill-host-paint.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const PAINT = { _parentDisplay: 'block', display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px' };
const calFor = ( paint = PAINT ) => ( {
	block: 'sgs/container',
	elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...paint } ] ) ) },
	settings: {},
	discovered: {},
} );
const THEME = { own: () => false, value: ( p ) => ( { 'text-transform': 'none', 'letter-spacing': 'normal', 'font-size': '16px', 'line-height': '24px' } )[ p ] };
const UPPER = { 'text-transform': { 375: 'uppercase', 768: 'uppercase', 1440: 'uppercase' }, 'letter-spacing': { 1440: '0.81px' }, 'font-size': { 1440: '13.5px' }, 'line-height': { 1440: '20.25px' } };
const stubWith = ( host, nodes, shown = [], page = THEME ) => ( {
	page: () => page,
	flat: nodes.map( () => ( { attributes: {} } ) ),
	nodes,
	shown: new Map( shown ),
	db,
	fixtures: null,
	host,
} );
const ROOT = [ { index: 0, parent: null, name: 'sgs/container' } ];
const hostOf = ( inherits ) => ( { from: 'header cr-ref-header-10', menu: { node: 'cr-ref-header-10', inherits } } );
const at = ( st, prop, slot = '', w = 1440 ) => baselineSourceFn( st, st.nodes[ st.nodes.length - 1 ], calFor(), prop )( slot, w );

test( 'MUST FAIL before the fix: the top node of a mounted surface is judged against what its host passes, not the theme', () => {
	const st = stubWith( hostOf( UPPER ), ROOT );
	// The theme shows `none`, so a draft `none` was settled equal and left unwritten; the host shows uppercase there.
	assert.deepEqual( at( st, 'text-transform' ), { value: 'uppercase', source: 'host' } );
	assert.deepEqual( at( st, 'letter-spacing' ), { value: '0.81px', source: 'host' } );
	assert.deepEqual( at( st, 'font-size' ), { value: '13.5px', source: 'host' } );
	// 1920 reads as 1440, every tier width reads its own value.
	assert.equal( at( st, 'text-transform', '', 1920 ).value, 'uppercase' );
	assert.equal( at( st, 'text-transform', '', 375 ).value, 'uppercase' );
	assert.ok( BASELINE_SOURCES.includes( 'host' ) );
} );

test( 'negative controls: no host, a property the host does not pass, a width it did not measure and a theme element style keep the old answer', () => {
	const none = stubWith( null, ROOT );
	assert.deepEqual( at( none, 'text-transform' ), { value: 'none', source: 'theme' }, 'a surface with no host is judged against the theme, as before' );
	const partial = stubWith( hostOf( UPPER ), ROOT );
	assert.notEqual( at( partial, 'font-weight' ).source, 'host', 'font-weight is not passed by the host' );
	assert.deepEqual( at( partial, 'letter-spacing', '', 768 ), { value: 'normal', source: 'theme' }, 'a width the host did not measure falls to the theme' );
	const element = stubWith( hostOf( UPPER ), ROOT, [], { own: ( p ) => 'text-transform' === p, value: () => 'capitalize' } );
	assert.deepEqual( at( element, 'text-transform' ), { value: 'capitalize', source: 'theme' }, 'a theme style on the element itself beats what it would inherit' );
} );

test( 'a value equal to what the host passes stays equal (FP-9: nothing written where nothing differs)', () => {
	const st = stubWith( hostOf( UPPER ), ROOT );
	const source = baselineSourceFn( st, st.nodes[ 0 ], calFor(), 'text-transform' );
	assert.equal( source( '', 1440 ).value, 'uppercase' );
	assert.equal( equalBaseline( source, ( slot, w ) => source( slot, w ).value, '', THREE ), 'host', 'a draft uppercase is equal, named by its host source' );
} );

test( 'a node below the top keeps its parent\'s shown value ahead of the host', () => {
	const nodes = [ { index: 0, parent: null, name: 'sgs/container' }, { index: 1, parent: 0, name: 'sgs/container' } ];
	// The top node was resolved: the clone shows `none` there (the draft's reset was written), so the child inherits `none`.
	const st = stubWith( hostOf( UPPER ), nodes, [ [ '0|text-transform', { 1440: 'none' } ] ] );
	assert.deepEqual( at( st, 'text-transform' ), { value: 'none', source: 'parent' } );
	// Where the top node's value is unresolved, what reaches the child is the host's.
	const unresolved = stubWith( hostOf( UPPER ), nodes );
	assert.deepEqual( at( unresolved, 'text-transform' ), { value: 'uppercase', source: 'host' } );
} );

test( 'a line height carries as its ratio of the host\'s font size', () => {
	const h = hostOf( UPPER );
	assert.equal( hostValue( h, 'line-height', 1440, 15 ), '22.5px', '20.25 / 13.5 = 1.5, at 15px' );
	assert.equal( hostValue( h, 'line-height', 1440, undefined ), '20.25px' );
	assert.equal( hostValue( null, 'line-height', 1440, 15 ), undefined );
} );

const MENU = ( node, side, afterItemId, inherits = {} ) => ( { node, side, afterItemId, inherits } );

test( 'menuPaints exports what reaches each menu block, and only the blocks that place panels', () => {
	const nodes = [ { index: 0, name: 'sgs/site-header' }, { index: 1, name: 'sgs/nav-bar-menu' }, { index: 2, name: 'sgs/nav-bar-menu' } ];
	const flat = [ { attributes: {} }, { attributes: { splitSide: 'before', splitAfterItemId: 'id:127' } }, { attributes: { splitSide: 'after', splitAfterItemId: 'id:127' } } ];
	const out = menuPaints( { nodes, flat, refOf: ( n ) => `ref-${ flat.indexOf( n ) }`, isMenu: ( b ) => 'sgs/nav-bar-menu' === b, valueAt: ( rec, prop, w ) => ( 2 === rec.index && 'text-transform' === prop && 1440 === w ? 'uppercase' : undefined ) } );
	assert.deepEqual( out, [
		{ node: 'ref-1', side: 'before', afterItemId: 'id:127', inherits: {}, items: {} },
		{ node: 'ref-2', side: 'after', afterItemId: 'id:127', inherits: { 'text-transform': { 1440: 'uppercase' } }, items: {} },
	] );
} );

const ITEM = ( n ) => `.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(${ n })`;

test( 'MUST FAIL before the fix: a menu item the draft draws in another case is the nearer host of the panel mounted in it', () => {
	const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', targets: [ { slot: '', id: 't0' }, { slot: ITEM( 2 ), id: 't2' }, { slot: `${ ITEM( 2 ) } > .sgs-nav-bar-menu__link`, id: 'tl' }, { slot: ITEM( 3 ), id: 't3' } ] } ];
	const flat = [ { attributes: { splitSide: 'before', splitAfterItemId: 'id:127' } } ];
	const styles = { t2: { 'text-transform': { 375: 'uppercase', 768: 'none', 1440: 'uppercase' }, 'font-size': { 1440: '13.5px' } }, tl: { 'text-transform': { 1440: 'capitalize' } }, t3: { 'text-transform': { 1440: undefined } } };
	const out = menuPaints( { nodes, flat, refOf: () => 'ref-0', isMenu: () => true, valueAt: () => 'none', itemAt: ( t, prop, w ) => styles[ t.id ]?.[ prop ]?.[ w ] } );
	assert.deepEqual( out[ 0 ].items, { 2: { 'text-transform': { 375: 'uppercase', 768: 'none', 1440: 'uppercase' }, 'font-size': { 1440: '13.5px' } } }, 'the item at position 2 only: the menu root, a part inside an item and an item with nothing read add nothing' );
	assert.equal( out[ 0 ].inherits[ 'text-transform' ][ 1440 ], 'none', 'the menu root keeps its own value' );
} );

test( 'hostPaintFor gives a panel the paint of the item it is mounted in, over the menu\'s own, and the menu\'s where that item adds nothing', () => {
	const pages = [ { slug: 'mega-menu-sunglasses', id: 123, menus: [ { menu: 'header', position: 1 } ] }, { slug: 'mega-menu-brands', id: 125, menus: [ { menu: 'header', position: 2 } ] }, { slug: 'mega-menu-lenses', id: 127, menus: [ { menu: 'header', position: 3 } ] }, { slug: 'mega-menu-help', id: 129, menus: [ { menu: 'header', position: 5 } ] }, { slug: 'about', id: 109, menus: [ { menu: 'header', position: 4 } ] } ];
	const before = { ...MENU( 'cr-ref-header-4', 'before', 'id:127', { 'text-transform': { 1440: 'none' }, 'font-size': { 1440: '16px' } } ), items: { 2: { 'text-transform': { 1440: 'uppercase' } } } };
	const after = { ...MENU( 'cr-ref-header-10', 'after', 'id:127', UPPER ), items: { 2: { 'text-transform': { 1440: 'none' } } } };
	const saved = { menus: [ before, after ] };
	const brands = hostPaintFor( { key: 'mega-menu-brands', hostKey: 'header', saved, pages } );
	assert.equal( hostValue( brands, 'text-transform', 1440 ), 'uppercase', 'item 2 of the first half is drawn uppercase in a menu that is not' );
	assert.equal( hostValue( brands, 'font-size', 1440 ), '16px', 'what the item does not state is the menu\'s' );
	assert.match( brands.from, /item 2/ );
	assert.equal( hostValue( hostPaintFor( { key: 'mega-menu-sunglasses', hostKey: 'header', saved, pages } ), 'text-transform', 1440 ), 'none', 'item 1 states nothing: the menu\'s own' );
	assert.equal( hostValue( hostPaintFor( { key: 'mega-menu-help', hostKey: 'header', saved, pages } ), 'text-transform', 1440 ), 'none', 'help is the second item of the second half (position 5 less the split\'s 3), not the fifth' );
	assert.equal( hostValue( hostPaintFor( { key: 'mega-menu-lenses', hostKey: 'header', saved, pages } ), 'text-transform', 1440 ), 'none', 'item 3 states nothing' );
} );

test( 'mountedMenu picks the menu half that holds a panel, and never guesses', () => {
	const halves = [ MENU( 'a', 'before', 'id:127' ), MENU( 'b', 'after', 'id:127' ) ];
	assert.equal( mountedMenu( { menus: halves, position: 3, afterPosition: 3 } ).node, 'a', 'at the split: the first half' );
	assert.equal( mountedMenu( { menus: halves, position: 1, afterPosition: 3 } ).node, 'a' );
	assert.equal( mountedMenu( { menus: halves, position: 5, afterPosition: 3 } ).node, 'b' );
	assert.equal( mountedMenu( { menus: [ halves[ 0 ] ], position: 5, afterPosition: 3 } ).node, 'a', 'one menu holds every panel' );
	assert.equal( mountedMenu( { menus: halves, position: undefined, afterPosition: 3 } ), null, 'no slot, no mount' );
	assert.equal( mountedMenu( { menus: halves, position: 5, afterPosition: NaN } ), null, 'no split position, no mount' );
	assert.equal( mountedMenu( { menus: [ MENU( 'a', null, null ), MENU( 'b', null, null ) ], position: 1, afterPosition: 1 } ), null, 'two menus with no halves are not told apart' );
	assert.equal( mountedMenu( { menus: [ halves[ 0 ], MENU( 'c', null, null ) ], position: 1, afterPosition: 3 } ), null, 'a menu that is neither half leaves the mount open' );
} );

test( 'hostSurfaceKey follows the fact record to the surface the panel is mounted in', () => {
	const surfaces = { header: { intakeSurface: 'header' }, 'mega-menu-help': { intakeSurface: 'mega-menu-help' }, home: { intakeSurface: 'home' } };
	const skeletons = { header: { id: 'S-03' }, 'mega-menu-help': { id: 'S-04' }, home: { id: 'S-08' } };
	const facts = { surfaces: { 'S-03': { kind: 'header', parent: 'S-01' }, 'S-04': { kind: 'menu', parent: 'S-03' }, 'S-08': { kind: 'page', parent: 'S-01' } } };
	assert.equal( hostSurfaceKey( { surfaces, skeletons, facts, key: 'mega-menu-help' } ), 'header' );
	assert.equal( hostSurfaceKey( { surfaces, skeletons, facts, key: 'home' } ), null, 'a page is not mounted in a menu' );
	assert.equal( hostSurfaceKey( { surfaces, skeletons, facts, key: 'header' } ), null );
	// Only a menu panel is placed in a menu block: a drawer whose parent is the header is not.
	const withDrawer = { surfaces: { ...surfaces, drawer: { intakeSurface: 'drawer' } }, skeletons: { ...skeletons, drawer: { id: 'S-05' } }, facts: { surfaces: { ...facts.surfaces, 'S-05': { kind: 'drawer', parent: 'S-03' } } } };
	assert.equal( hostSurfaceKey( { ...withDrawer, key: 'drawer' } ), null );
	assert.equal( hostSurfaceKey( { surfaces, skeletons, facts: null, key: 'mega-menu-help' } ), null, 'no fact record, no host' );
	assert.equal( hostSurfaceKey( { surfaces, skeletons, facts: { surfaces: { 'S-04': { kind: 'menu', parent: 'S-99' } } }, key: 'mega-menu-help' } ), null, 'a parent no surface of the client holds' );
} );

test( 'hostPaintFor reads the panel\'s slot and the split from the page map, and says why when it cannot place it', () => {
	const pages = [ { slug: 'mega-menu-lenses', id: 127, menus: [ { menu: 'header', position: 3 } ] }, { slug: 'mega-menu-help', id: 129, menus: [ { menu: 'header', position: 5 } ] }, { slug: 'mega-menu-sunglasses', id: 123, menus: [ { menu: 'header', position: 1 } ] } ];
	const saved = { menus: [ MENU( 'cr-ref-header-4', 'before', 'id:127', { 'text-transform': { 1440: 'none' } } ), MENU( 'cr-ref-header-10', 'after', 'id:127', UPPER ) ] };
	assert.equal( hostPaintFor( { key: 'mega-menu-help', hostKey: 'header', saved, pages } ).menu.node, 'cr-ref-header-10' );
	assert.equal( hostPaintFor( { key: 'mega-menu-sunglasses', hostKey: 'header', saved, pages } ).menu.node, 'cr-ref-header-4' );
	assert.equal( hostPaintFor( { key: 'mega-menu-help', hostKey: null, saved, pages } ), null, 'a surface with no host has nothing to say' );
	assert.match( hostPaintFor( { key: 'mega-menu-help', hostKey: 'header', saved: null, pages } ).note, /no saved Fill/ );
	assert.match( hostPaintFor( { key: 'mega-menu-help', hostKey: 'header', saved, pages: [] } ).note, /cannot be placed/ );
} );

test( 'savedHostPaint reads the newest saved file of the host surface', () => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'host-paint-' ) );
	try {
		const put = ( stamp, menus ) => {
			fs.mkdirSync( path.join( dir, 'qa', 'fill', 'header', stamp ), { recursive: true } );
			fs.writeFileSync( path.join( dir, 'qa', 'fill', 'header', stamp, HOST_FILE ), JSON.stringify( { menus } ) );
		};
		assert.equal( savedHostPaint( { buildDir: dir, surface: 'header' } ), null );
		put( '2026-12-09T09-39-13', [ MENU( 'old' ) ] );
		put( '2026-12-10T01-00-00', [ MENU( 'new' ) ] );
		fs.mkdirSync( path.join( dir, 'qa', 'fill', 'header', '2026-12-11T00-00-00' ), { recursive: true } );
		const got = savedHostPaint( { buildDir: dir, surface: 'header' } );
		assert.equal( got.menus[ 0 ].node, 'new', 'a stamp folder with no host-paint.json is skipped' );
		assert.equal( got.stamp, '2026-12-10T01-00-00' );
	} finally {
		fs.rmSync( dir, { recursive: true, force: true } );
	}
} );

// The whole Fill, both sides. A container root is the surface's top node.
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const CONTAINER = {
	block: 'sgs/container',
	elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT, 'text-transform': 'none' } ] ) ) },
	settings: { textTransform: { slot: '', slots: [ '' ], property: 'text-transform', state: null, reachedAt: THREE, effects: [] } },
	discovered: {},
};
const NAV = { block: 'sgs/nav-bar-menu', elements: { '': Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT, 'text-transform': 'none' } ] ) ) }, settings: {}, discovered: {} };
function run( skeleton, styleOf, { host = null, slotReads = {}, nav = NAV } = {} ) {
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( st ) => ( { styles: { ...PAINT, 'text-transform': 'none', ...st }, layoutDisplay: 'block', pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const count = JSON.stringify( skeleton ).split( 'draftRef' ).length - 1;
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { ...Object.fromEntries( Array.from( { length: count }, ( _, i ) => [ `${ i }:`, read( styleOf( i ) ) ] ) ), ...Object.fromEntries( Object.entries( slotReads ).map( ( [ id, st ] ) => [ id, read( st ) ] ) ) } ] ) );
	return fillTree( { tree, nodes: skeletonNodes( skeleton ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: ( b ) => ( 'sgs/nav-bar-menu' === b ? nav : CONTAINER ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1', host } );
}
const textWrites = ( out ) => out.writes.filter( ( w ) => 'textTransform' === w.attr );

test( 'MUST FAIL before the fix: the panel\'s draft `text-transform: none` is written where its host passes uppercase, and settled equal where it passes none', () => {
	const panel = [ { name: 'sgs/container', draftRef: '.p', attributes: {} } ];
	const reset = run( panel, () => ( { 'text-transform': 'none' } ), { host: hostOf( UPPER ) } );
	assert.deepEqual( textWrites( reset ).map( ( w ) => w.after ), [ 'none' ], 'written: the host shows uppercase' );
	// Negative control: the host shows none, so the draft's none is what the panel already shows.
	const same = run( panel, () => ( { 'text-transform': 'none' } ), { host: hostOf( { 'text-transform': { 375: 'none', 768: 'none', 1440: 'none' } } ) } );
	assert.equal( textWrites( same ).length, 0 );
	assert.equal( same.settled.find( ( r ) => 'equal' === r.reason && 'text-transform' === r.property ).baseline, 'host' );
	// Negative control: no host (a page surface): judged against the theme, as before.
	assert.equal( textWrites( run( panel, () => ( { 'text-transform': 'none' } ) ) ).length, 0 );
} );

test( 'a Fill saves what reaches a panel in each menu block: the container\'s uppercase reaches the menu inside it, not the one outside', () => {
	const skeleton = [
		{ name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [
			{ name: 'sgs/nav-bar-menu', draftRef: '.left', attributes: { splitSide: 'before', splitAfterItemId: 'id:127' } },
			{ name: 'sgs/container', draftRef: '.right', attributes: {}, innerBlocks: [ { name: 'sgs/nav-bar-menu', draftRef: '.help', attributes: { splitSide: 'after', splitAfterItemId: 'id:127' } } ] },
		] },
	];
	const out = run( skeleton, ( i ) => ( 2 === i ? { 'text-transform': 'uppercase' } : {} ) );
	assert.equal( out.hostPaint.length, 2, 'the two menu blocks, not the containers' );
	const [ before, after ] = out.hostPaint;
	assert.equal( before.side, 'before' );
	assert.equal( before.inherits[ 'text-transform' ][ 1440 ], 'none' );
	assert.equal( after.side, 'after' );
	assert.deepEqual( [ after.inherits[ 'text-transform' ][ 375 ], after.inherits[ 'text-transform' ][ 1440 ] ], [ 'uppercase', 'uppercase' ] );
} );

test( 'MUST FAIL before the fix: a Fill saves the draft\'s paint of each top-level menu item, read at the item\'s own element', () => {
	const skeleton = [
		{ name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [
			{ name: 'sgs/nav-bar-menu', draftRef: '.left', attributes: { splitSide: 'before', splitAfterItemId: 'id:127' }, draftSlots: { [ ITEM( 2 ) ]: '.item2', [ `${ ITEM( 2 ) } > .sgs-nav-bar-menu__link` ]: '.link2' } },
		] },
	];
	const out = run( skeleton, () => ( {} ), { slotReads: { [ `1:${ ITEM( 2 ) }` ]: { 'text-transform': 'uppercase', 'font-size': '13.5px' }, [ `1:${ ITEM( 2 ) } > .sgs-nav-bar-menu__link` ]: { 'text-transform': 'capitalize' } } } );
	assert.deepEqual( out.hostPaint[ 0 ].items[ 2 ][ 'text-transform' ], { 375: 'uppercase', 768: 'uppercase', 1440: 'uppercase' } );
	assert.equal( out.hostPaint[ 0 ].items[ 2 ][ 'font-size' ][ 1440 ], '13.5px' );
	assert.deepEqual( Object.keys( out.hostPaint[ 0 ].items ), [ '2' ], 'a part inside the item is no mount' );
	assert.equal( out.hostPaint[ 0 ].inherits[ 'text-transform' ][ 1440 ], 'none', 'the menu root keeps its own value' );
} );

test( 'MUST FAIL before the fix: a property the menu\'s own setting paints is passed to its panels as the draft shows it, not as the menu would show it unwritten', () => {
	const NAV_COLOUR = { ...NAV, settings: { navColour: { slot: '', slots: [ '' ], property: 'color', state: null, reachedAt: THREE, effects: [] } } };
	const skeleton = [ { name: 'sgs/container', draftRef: '.row', attributes: {}, innerBlocks: [ { name: 'sgs/nav-bar-menu', draftRef: '.left', attributes: { splitSide: 'before', splitAfterItemId: 'id:127' } } ] } ];
	const BLUE = 'rgb(10, 126, 168)';
	const out = run( skeleton, ( i ) => ( 1 === i ? { color: BLUE } : {} ), { nav: NAV_COLOUR } );
	assert.ok( out.writes.some( ( w ) => 'navColour' === w.attr ), 'the menu\'s colour is written (the clone\'s menu shows it)' );
	assert.equal( out.hostPaint[ 0 ].inherits.color[ 1440 ], BLUE, 'what a panel mounted in it inherits' );
	// Negative control: a menu whose colour equals the container\'s passes that colour, and a property nothing paints passes its baseline.
	const same = run( skeleton, () => ( {} ), { nav: NAV_COLOUR } );
	assert.equal( same.hostPaint[ 0 ].inherits.color[ 1440 ], PAINT.color );
	assert.equal( same.hostPaint[ 0 ].inherits[ 'text-transform' ][ 1440 ], 'none' );
} );
