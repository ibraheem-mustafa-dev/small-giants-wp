// A mega menu's drawer copy as a surface of its own (lib/mega-drawer-copy.mjs, Spec 36 FR-36-34): which handoff records are one,
// how intake lists it, how the manifest registers its twin, and how a run reaches it. No browser, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawerCopyOf, separateCode, twinKeyOf, accordionLabel, rowsOfSkeleton } from '../lib/mega-drawer-copy.mjs';
import { surfaceRoots } from '../lib/intake-skeletons.mjs';
import { buildManifest } from '../lib/manifest-build.mjs';
import { withParentKeys } from '../lib/state-openers.mjs';
import { keysInMap, runKeys } from '../site-run.mjs';
import { stateOpener } from '../lib/fill-open.mjs';

const rec = ( id, kind, name, extra = {} ) => ( { id, kind, name, dc: 'Site', states: [], ...extra } );
const DRAWER = rec( 'S-9', 'drawer', 'Mobile drawer', { template_tpl_id: '108', states: [ { name: 'closed', state_keys: { mobileOpen: false } }, { name: 'open', state_keys: { mobileOpen: true, acc: null } } ] } );
const MENU = rec( 'S-5', 'menu', 'Sectors mega menu', { template_tpl_id: '65', parent: 'S-3', states: [ { name: 'open', state_keys: { active: 2 } } ] } );
const ROW = rec( 'S-11', 'accordion', 'Drawer accordion: Sectors', { template_tpl_id: '134', parent: 'S-9', states: [ { name: 'collapsed', state_keys: { acc: null } }, { name: 'expanded', state_keys: { acc: 2 } } ] } );
const RECORDS = [ DRAWER, MENU, ROW, rec( 'S-3', 'header', 'Header', { template_tpl_id: '10' } ) ];
const skel = ( id, kind, root, tpls ) => ( { id, kind, root: { tpl: root }, rows: tpls.map( ( t ) => ( { key: `Site/${ t }#0` } ) ) } );

test( 'a drawer accordion row naming a mega menu is that menu\'s drawer copy', () => {
	assert.equal( accordionLabel( 'Drawer accordion: Sectors' ), 'sectors' );
	const copy = drawerCopyOf( ROW, RECORDS );
	assert.equal( copy.menu.id, 'S-5' );
	assert.equal( copy.parent.id, 'S-9' );
	assert.equal( twinKeyOf( 'mega-sectors' ), 'mega-sectors-drawer' );
} );

test( 'negative controls: an accordion of a page, one naming no menu or two, and any other kind are no drawer copy', () => {
	const faq = rec( 'S-20', 'accordion', 'FAQ accordion: Sectors', { parent: 'S-30' } );
	assert.equal( drawerCopyOf( faq, [ ...RECORDS, rec( 'S-30', 'page', 'FAQ page' ), faq ] ), null, 'its parent is a page, not the drawer' );
	assert.equal( drawerCopyOf( ROW, [ DRAWER, ROW ] ), null, 'no menu record of that label' );
	assert.equal( drawerCopyOf( ROW, [ ...RECORDS, rec( 'S-6', 'menu', 'Sectors mega menu 2' ) ] ), null, 'two menus start with the label: not one' );
	assert.equal( drawerCopyOf( MENU, RECORDS ), null, 'a menu is not an accordion' );
} );

test( 'a copy whose rows stand on other template numbers than the panel\'s is separate code; one reusing the panel\'s tree is not', () => {
	const panel = skel( 'S-5', 'menu', '65', [ '65', '85', '86', '87' ] );
	assert.equal( separateCode( { copy: skel( 'S-11', 'accordion', '134', [ '134', '135', '158', '160', '161' ] ), panel } ), true );
	assert.equal( separateCode( { copy: skel( 'S-11', 'accordion', '134', [ '134', '85', '86', '87' ] ), panel } ), false, 'the panel\'s own template numbers: one tree drawn twice' );
	assert.equal( separateCode( { copy: skel( 'S-11', 'accordion', '134', [ '134' ] ), panel } ), false, 'a root alone says nothing' );
	assert.equal( separateCode( { copy: skel( 'S-11', 'accordion', '134', [ '134', '85', '158' ] ), panel } ), false, 'half the rows shared is not separate' );
} );

test( 'MUST FAIL: a panel and a copy whose rows sit in another surface\'s (rowsIn) are judged by those rows: two items drawing the same templates twice', () => {
	const first = skel( 'S-1', 'menu', '65', [ '65', '67', '68' ] );
	const firstCopy = skel( 'S-2', 'accordion', '134', [ '134', '137', '139', '140' ] );
	const skeletons = { 'about-mega-menu': first, 'about-copy': firstCopy };
	const panel = { id: 'S-7', kind: 'menu', root: { tpl: '65' }, rows: [], rowsIn: [ 'about-mega-menu' ] };
	const copy = { id: 'S-13', kind: 'accordion', root: { tpl: '134' }, rows: [], rowsIn: [ 'about-copy' ] };
	assert.equal( rowsOfSkeleton( copy, skeletons ).length, 4 );
	assert.equal( separateCode( { copy, panel, skeletons } ), true, 'the rows are in the earlier surfaces and share no template number with the panel' );
	const same = { id: 'S-13', kind: 'accordion', root: { tpl: '134' }, rows: [], rowsIn: [ 'about-mega-menu' ] };
	assert.equal( separateCode( { copy: same, panel, skeletons } ), false, 'a copy that stands on the panel\'s own template numbers is one tree drawn twice' );
	assert.equal( separateCode( { copy: { ...copy, rowsIn: [] }, panel: { ...panel, rowsIn: [] }, skeletons } ), false, 'no rows anywhere says nothing' );
} );

// A census of the template elements the records name (lib/intake-skeletons.mjs::surfaceRoots checks each id against it).
const census = { rows: [ '108', '10', '65', '134' ].map( ( t ) => ( { kind: 'template-element', draftId: `Site:${ t }`, component: 'Site', detail: { tag: 'div', parent: null } } ) ) };

test( 'intake reads a mega item\'s drawer row as a surface of its own, opened inside the open drawer; any other accordion stays a part', () => {
	const { surfaces, parts } = surfaceRoots( { folder: 'x', census, records: RECORDS } );
	const copy = surfaces.find( ( s ) => 'accordion' === s.kind );
	assert.equal( copy.slug, 'sectors-mega-menu-drawer-copy' );
	assert.equal( copy.id, 'S-11' );
	const expanded = copy.states.find( ( s ) => 'expanded' === s.name );
	assert.deepEqual( expanded.state_keys, { mobileOpen: true, acc: 2 }, 'the row opens under its drawer\'s open keys' );
	assert.equal( parts.length, 0 );
	const faq = rec( 'S-20', 'accordion', 'FAQ accordion: Sectors', { template_tpl_id: '134', parent: 'S-9' } );
	const other = surfaceRoots( { folder: 'x', census, records: [ DRAWER, faq, rec( 'S-3', 'header', 'Header', { template_tpl_id: '10' } ) ] } );
	assert.equal( other.surfaces.some( ( s ) => 'accordion' === s.kind ), false, 'no menu record by that label' );
	assert.deepEqual( other.parts.map( ( p ) => p.id ), [ 'S-20' ] );
} );

test( 'withParentKeys lays the parent\'s open keys under a child state\'s own, and leaves the closed state and a parentless record alone', () => {
	const merged = withParentKeys( ROW.states, DRAWER );
	assert.deepEqual( merged.find( ( s ) => 'expanded' === s.name ).state_keys, { mobileOpen: true, acc: 2 } );
	const closed = withParentKeys( [ { name: 'closed', state_keys: { acc: null } } ], DRAWER );
	assert.deepEqual( closed[ 0 ].state_keys, { acc: null }, 'the closed state is not an open state: it keeps its own keys' );
	assert.equal( withParentKeys( ROW.states, null ), ROW.states );
	assert.equal( withParentKeys( ROW.states, rec( 'S-0', 'page', 'Page' ) ), ROW.states );
} );

test( 'a row state whose own keys are all null is the row at rest even when it is called "collapsed": it is no way to open the row', () => {
	const rest = { name: 'collapsed', state_keys: { acc: null } };
	const merged = withParentKeys( [ rest, ...ROW.states.filter( ( s ) => 'expanded' === s.name ) ], DRAWER );
	assert.deepEqual( merged.map( ( s ) => s.name ), [ 'expanded' ], 'the rest state is dropped; MUST FAIL if it stays, since the reader would open "collapsed" first and read the shut row' );
	assert.deepEqual( withParentKeys( [ { name: 'scrolled', state_keys: { y: 100 } } ], DRAWER ).map( ( s ) => s.name ), [ 'scrolled' ], 'a state with a real key stays' );
} );

test( 'Fill\'s opener for the drawer copy sets the drawer open and the row\'s key together', () => {
	const entry = { states: { expanded: null } };
	const skeleton = { id: 'S-11', root: { tpl: '134', viaState: true } };
	const opener = stateOpener( { entry, skeleton, record: ROW, parent: DRAWER, facts: null } );
	assert.deepEqual( opener.keys, { mobileOpen: true, acc: 2 } );
	const bare = stateOpener( { entry, skeleton, record: ROW, facts: null } );
	assert.deepEqual( bare.keys, { acc: 2 }, 'without the parent the row alone leaves the drawer shut (the case this fixes)' );
} );

// The manifest: a mega panel's row, the intake skeletons of the panel and its drawer row.
const vocab = [ { state: 'open', kind: 'class', token: '--open' } ];
const target = { envFile: '.claude/secrets/x.env', envKey: 'X' };
const megaRow = { postType: 'sgs_mega_menu', slug: 'sectors', title: 'Sectors mega menu', id: 157 };
const build = ( skeletons ) => buildManifest( { client: 'acme', site: 'x-test', rows: [ megaRow ], records: RECORDS, target, entryFile: 'Site.dc.html', vocab, intake: { skeletons } } );
const PANEL = skel( 'S-5', 'menu', '65', [ '65', '85', '86', '87' ] );

test( 'MUST FAIL: a drawer row drawing separate code gives the panel a drawer copy twin that reads the row and builds nothing of its own', () => {
	const out = build( { 'sectors-mega-menu': PANEL, 'sectors-mega-menu-drawer-copy': skel( 'S-11', 'accordion', '134', [ '134', '135', '158', '160' ] ) } );
	const panel = out.entries[ 'mega-sectors' ];
	const twin = out.entries[ 'mega-sectors-drawer' ];
	assert.equal( panel.drawerTwin, 'mega-sectors-drawer' );
	assert.equal( twin.versionOf, 'mega-sectors' );
	assert.equal( twin.intakeSurface, 'sectors-mega-menu-drawer-copy' );
	assert.equal( twin.tree, 'trees/sgs_mega_menu/sectors-drawer.json' );
	assert.deepEqual( Object.keys( twin.states ), [ 'expanded' ], 'the twin opens the row\'s own state' );
	assert.equal( twin.walker, undefined, 'a twin has no walker of its own' );
	assert.deepEqual( twin.target, panel.target, 'the twin names the panel\'s post' );
	assert.equal( out.sameCode.length, 0 );
} );

test( 'negative controls: a row drawing the panel\'s own code, or no drawer row at all, gives no twin', () => {
	const same = build( { 'sectors-mega-menu': PANEL, 'sectors-mega-menu-drawer-copy': skel( 'S-11', 'accordion', '134', [ '134', '85', '86', '87' ] ) } );
	assert.equal( same.entries[ 'mega-sectors-drawer' ], undefined );
	assert.equal( same.entries[ 'mega-sectors' ].drawerTwin, undefined );
	assert.deepEqual( same.sameCode.map( ( x ) => x.key ), [ 'mega-sectors' ] );
	const none = build( { 'sectors-mega-menu': PANEL } );
	assert.equal( none.entries[ 'mega-sectors-drawer' ], undefined );
	assert.equal( none.sameCode.length, 0 );
	const kept = buildManifest( { client: 'acme', site: 'x-test', rows: [ megaRow ], records: RECORDS, target, entryFile: 'Site.dc.html', vocab, intake: { skeletons: { 'sectors-mega-menu': PANEL } }, existing: { 'mega-sectors': { drawerTwin: 'mega-sectors-drawer' } } } );
	assert.equal( kept.entries[ 'mega-sectors' ].drawerTwin, undefined, 'a kept drawerTwin the draft no longer supports is dropped' );
} );

test( 'the twin is not stale beside its panel, is held by the panel\'s page-map row, and runs with the panel', () => {
	const out = buildManifest( { client: 'acme', site: 'x-test', rows: [ megaRow ], records: RECORDS, target, entryFile: 'Site.dc.html', vocab, intake: { skeletons: { 'sectors-mega-menu': PANEL, 'sectors-mega-menu-drawer-copy': skel( 'S-11', 'accordion', '134', [ '134', '158', '160' ] ) } }, existing: { 'mega-sectors-drawer': { versionOf: 'mega-sectors' }, 'old-key': {} } } );
	assert.deepEqual( out.stale, [ 'old-key' ], 'only the entry no row gives is stale' );
	const surfaces = out.entries;
	const rows = [ megaRow ];
	assert.deepEqual( keysInMap( [ 'mega-sectors', 'mega-sectors-drawer', 'gone' ], rows, surfaces ), { keys: [ 'mega-sectors', 'mega-sectors-drawer' ], gone: [ 'gone' ] } );
	assert.deepEqual( keysInMap( [ 'mega-sectors-drawer' ], rows, {} ).gone, [ 'mega-sectors-drawer' ], 'without the link it is a gone entry' );
	assert.deepEqual( runKeys( surfaces, [ 'mega-sectors' ], { copies: false } ).sort(), [ 'mega-sectors', 'mega-sectors-drawer' ] );
	assert.deepEqual( runKeys( surfaces, [ 'mega-sectors-drawer' ], { copies: false } ), [ 'mega-sectors-drawer' ], 'the twin alone does not pull its panel in' );
} );
