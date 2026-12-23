// Opened content (Spec 48 FR-48-78, Spec 38A §5.2): what a menu, drawer, modal, accordion or header-opened panel holds is opened
// content by definition, so an animation one of its opening keys starts, or one that starts as an element inside it mounts, is an
// `open` entrance whatever the key is called; a page's own state never is; and no element plays twice. The Fill cases run on a
// fixture DB; the applier cases read the framework DB, as their neighbours do. Run: node --test tests/fill-motion-opened.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema, enumerateFields } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { drawer } from '../lib/apply-family-drawer.mjs';
import { motion } from '../lib/apply-family-motion.mjs';
import { loadClientData } from '../lib/apply-chrome-data.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

// Loaded by name, so on a tree without them each test that needs them fails on its own.
const { openedContent } = await import( '../lib/fill-open.mjs' );
const { openingKeys } = await import( '../lib/state-openers.mjs' );
const schema = loadMotionSchema();
const FIELDS = enumerateFields( schema ).filter( ( f ) => 'entrance.base' === f.layer ).map( ( f ) => ( {
	def_name: f.node, field: f.path.split( '.' ).pop(), panel: f.layer.split( '.' )[ 0 ], layer: f.layer, effect: f.effect,
	field_path: `elements.<target>.${ f.layer }.${ f.path.replace( '[]', '' ) }`, field_type: f.fieldType, css_property: f.cssProperty, state: f.state, per_device: f.perDevice ? 1 : 0,
} ) );
const root = ( block ) => ( { block_slug: block, target: 'root', css_element: 'root', kind: 'root' } );
const mdb = motionDb( openDb( fixtureDb( { motion_targets: [ root( 'sgs/container' ), root( 'sgs/mega-panel' ) ], motion_fields: FIELDS } ) ) );
const VOCAB = [ { state: 'open', kind: 'class', token: 'is-open' } ];
const SNAPSHOT = { settings: { custom: {} } };

const rec = ( id, over = {} ) => ( {
	id, mechanism: 'waapi', status: 'active', element: { dc: 'Site', template_tpl_id: '20', description: 'animated element: ref setEl' },
	trigger: { type: 'state', detail: 'componentDidUpdate', state_keys: [ 'active' ] },
	properties: [ { property: 'opacity', from: 0, to: 1 }, { property: 'transform', from: 'translateY(14px)', to: 'none' } ],
	duration_ms: 460, delay_ms: 26, easing: 'ease', iterations: 1, ...over,
} );
const load = ( id, over = {} ) => rec( id, { mechanism: 'css-animation', trigger: { type: 'load', detail: '', state_keys: [] }, delay_ms: 0, ...over } );
const node = ( index, name, tpl, parent ) => ( { index, name, parent, targets: [ { id: `${ index }:`, slot: '', finder: { tpl: `Site/${ tpl }#0` } } ] } );
// A surface as a panel post holds it: its root on draft element 10, one card on element 20.
const surface = () => [ node( 0, 'sgs/mega-panel', 10, null ), node( 1, 'sgs/container', 20, 0 ) ];
const run = ( records, opened ) => {
	const nodes = surface();
	const flat = nodes.map( ( n ) => ( { name: n.name, attributes: {}, ref: `r${ n.index }` } ) );
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records, mdb, schema, rawSnapshot: SNAPSHOT, stateVocab: VOCAB, opened } );
	return { out, box: flat[ 0 ].attributes.sgsMotion?.elements?.root?.entrance?.base, card: flat[ 1 ].attributes.sgsMotion?.elements?.root?.entrance?.base };
};
const opened = ( over = {} ) => ( { keys: [ 'active' ], mounted: false, header: true, box: '10', menuPlays: false, ...over } );

test( 'MUST FAIL: on opened content an opening key is the opening, whatever it is called, with the draft delay and an instant close', () => {
	for ( const key of [ 'active', 'acc', 'peek' ] ) {
		const { card } = run( [ rec( 'a', { trigger: { type: 'state', detail: 'componentDidUpdate', state_keys: [ key ] } } ) ], opened( { keys: [ key ] } ) );
		assert.equal( card?.trigger, 'open', key );
		assert.equal( card.values.delay, 26 );
		assert.deepEqual( card.close, { closeDuration: 0 } );
	}
} );

test( 'MUST FAIL: the same record on a page, or under a key that does not open the surface, is never an open entrance', () => {
	assert.equal( run( [ rec( 'a' ) ], null ).card, undefined, 'a page state' );
	assert.equal( run( [ rec( 'a', { trigger: { type: 'state', detail: 'componentDidUpdate', state_keys: [ 'signedIn' ] } } ) ], opened() ).card, undefined, 'a signed-in state' );
	assert.equal( run( [ load( 'a' ) ], null ).card?.trigger, 'load', 'a page load stays a load' );
} );

test( 'MUST FAIL: an animation that starts as mounted content appears is an open entrance; content drawn while shut keeps its load', () => {
	assert.equal( run( [ load( 'a' ) ], opened( { mounted: true } ) ).card?.trigger, 'open' );
	assert.equal( run( [ load( 'a' ) ], opened( { mounted: false } ) ).card?.trigger, 'load' );
} );

test( 'MUST FAIL: the panel box plays once: left to the header menu where its panel part plays it, written where nothing does', () => {
	const box = rec( 'box', { element: { dc: 'Site', template_tpl_id: '10', description: 'animated element: ref setPanelEl' }, delay_ms: 0 } );
	const handed = run( [ box, rec( 'a' ) ], opened( { menuPlays: true } ) );
	assert.equal( handed.box, undefined );
	assert.equal( handed.card?.trigger, 'open', 'the card still plays' );
	assert.match( handed.out.notes.map( ( n ) => n.text ).join( ' ' ), /box: the header's menu plays this panel entrance/ );
	assert.equal( run( [ box ], opened( { menuPlays: false } ) ).box?.trigger, 'open' );
} );

test( 'MUST FAIL: the keys that open a surface are the ones a shut state holds empty; a width key opens nothing', () => {
	const states = ( list ) => ( { states: list.map( ( [ name, state_keys ] ) => ( { name, state_keys } ) ) } );
	assert.deepEqual( openingKeys( states( [ [ 'Closed', { active: null, scrolled: false } ], [ 'About', { active: 1, scrolled: false } ] ] ) ), [ 'active' ] );
	assert.deepEqual( openingKeys( states( [ [ 'collapsed', { acc: null } ], [ 'first', { acc: 0 } ] ] ) ), [ 'acc' ], 'index 0 is a value' );
	assert.deepEqual( openingKeys( states( [ [ 'open', { peek: true, mobile: true, _raf: 1 } ] ] ), new Set( [ 'mobile' ] ) ), [ 'peek' ] );
	assert.deepEqual( openingKeys( states( [ [ 'Closed', { active: null, ready: true } ], [ 'About', { active: 1, ready: true } ] ] ) ), [ 'active' ], 'a key shut and open hold alike opens nothing' );
	assert.deepEqual( openingKeys( states( [ [ 'Closed', { ready: true } ], [ 'About', { active: 1, ready: true } ] ] ) ), [ 'active' ] );
	assert.deepEqual( openingKeys( null ), [] );
} );

test( 'MUST FAIL: menus, drawers, modals, accordions and header-opened panels are opened content; a page and its tab panel are not', () => {
	const states = [ { name: 'closed', state_keys: { k: null } }, { name: 'on', state_keys: { k: 1 } } ];
	const record = ( kind, over = {} ) => ( { id: 'c', kind, parent: 'p', states, ...over } );
	for ( const kind of [ 'menu', 'drawer', 'modal', 'accordion' ] ) {
		assert.deepEqual( openedContent( { record: record( kind ) } )?.keys, [ 'k' ], kind );
	}
	assert.equal( openedContent( { record: record( 'panel' ), parent: { id: 'p', kind: 'header' } } )?.header, true );
	assert.equal( openedContent( { record: record( 'panel' ), parent: { id: 'p', kind: 'page' } } ), null, 'a tab panel' );
	assert.equal( openedContent( { record: record( 'page' ) } ), null );
	const accordion = openedContent( { record: record( 'accordion' ), parent: { id: 'p', kind: 'drawer', states: [ { name: 'on', state_keys: { drawerOpen: true } } ] } } );
	assert.deepEqual( accordion.keys, [ 'k', 'drawerOpen' ], 'an accordion row keeps the drawer keys' );
} );

test( 'MUST FAIL: the header menu plays the box only where the export records describe a panel on that element', () => {
	const record = { id: 'c', kind: 'menu', parent: 'p', states: [] };
	const parent = { id: 'p', kind: 'header' };
	const box = ( description ) => [ rec( 'A-1', { element: { template_tpl_id: '65', description }, trigger: { type: 'state', detail: 'state.open false → true', state_keys: [ 'open' ] } } ) ];
	assert.equal( openedContent( { record, parent, box: '65', animations: box( 'White panel under the header' ) } ).menuPlays, true );
	assert.equal( openedContent( { record, parent, box: '65', animations: box( 'White drawer panel' ) } ).menuPlays, false );
	assert.equal( openedContent( { record, parent, box: '51', animations: box( 'White panel under the header' ) } ).menuPlays, false );
	assert.equal( openedContent( { record, parent, box: '65', animations: [] } ).menuPlays, false );
} );

// The applier's side, on the framework DB.
const db = openDb();
const rawSnapshot = JSON.parse( fs.readFileSync( new URL( '../../../sites/indus-foods/theme-snapshot.json', import.meta.url ), 'utf8' ) );
const accordionItems = rec( 'R-9', { element: { dc: 'Main', template_tpl_id: [ '139', '151' ] }, trigger: { type: 'state', detail: 'state.acc changes to a non-null index while the drawer is open', state_keys: [ 'acc' ] }, delay_ms: 80, stagger: { ms: 45, base_ms: 80, cap_ms: 360 } } );
const drawerMenu = ( panelCarried ) => ( {
	surface: { name: 's' }, skeleton: [], animate: {}, aux: {}, db, rawSnapshot, records: [ accordionItems ], block: 'sgs/nav-drawer-menu', saved: {},
	target: { ref: 'x-1', tpl: 'Root/29#0', owns: [ 29 ], reach: [ 29, 139, 151 ], via: 'pair' }, recordsIndex: recordIndex( [ accordionItems ], 'Main' ), clientData: { panelCarried },
} );
const bodyWrite = ( items ) => items.filter( ( i ) => 'op' === i.status ).map( ( i ) => i.writes[ 0 ].value.elements[ 'mega-body' ] ).find( Boolean );

test( 'MUST FAIL: the drawer menu section body gives way where a panel post draws the animated items', () => {
	assert.ok( bodyWrite( drawer.decide( drawerMenu( new Set() ) ) ), 'with no panel post the body plays it' );
	const items = drawer.decide( drawerMenu( new Set( [ '139' ] ) ) );
	assert.equal( bodyWrite( items ), undefined );
	assert.match( items.map( ( i ) => i.why ).join( ' ' ), /the panel's own blocks carry R-9/ );
} );

test( 'MUST FAIL: a saved open entrance is left to the step that wrote it', () => {
	const r = rec( 'R-7', { element: { dc: 'Main', template_tpl_id: [ '20' ] } } );
	const call = { frames: [ { opacity: 0 }, { opacity: 1 } ], options: { duration: 460, delay: 26 }, tpl: '20', key: 'x-1', own: true };
	const saved = { sgsMotion: { v: 1, elements: { root: { entrance: { base: { trigger: 'open', values: { from: { opacity: 0 }, to: { opacity: 1 }, duration: 460 } } } } } } };
	const ctx = { surface: { name: 's', pairs: [] }, all: [], skeleton: [], aux: {}, db, rawSnapshot, records: [ r ], recordsIndex: recordIndex( [ r ], 'Main' ), block: 'sgs/container', saved, target: { ref: 'x-1', tpl: 'Root/20#0', key: 'x-1' }, animate: { 1440: [ call ], 768: [ call ], 375: [ call ] }, draft: {}, live: {}, input: {} };
	const ops = ( held ) => motion.decide( { ...ctx, saved: held } ).filter( ( i ) => 'op' === i.status );
	assert.equal( ops( {} ).length, 1, 'with nothing saved the call is written' );
	assert.deepEqual( ops( saved ), [] );
} );

test( 'MUST FAIL: the panel posts carry their own templates and their drawer copies\'', () => {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-panels-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( path.join( build, 'skeleton' ), { recursive: true } );
	const skeleton = ( key, name, tpl ) => fs.writeFileSync( path.join( build, 'skeleton', `${ key }.skeleton.json` ), JSON.stringify( [ { name, draftRef: { tpl: `Root/${ tpl }#0` } } ] ) );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( { home: {}, panel: { drawerTwin: 'panel-drawer' }, 'panel-drawer': { versionOf: 'panel' } } ) );
	skeleton( 'home', 'sgs/container', 5 );
	skeleton( 'panel', 'sgs/mega-panel', 65 );
	skeleton( 'panel-drawer', 'sgs/container', 139 );
	const data = loadClientData( repo, 'c' );
	assert.deepEqual( [ ...data.drawerCarried ], [ '139' ] );
	assert.deepEqual( [ ...data.panelCarried ].sort(), [ '139', '65' ] );
	fs.rmSync( repo, { recursive: true, force: true } );
} );
