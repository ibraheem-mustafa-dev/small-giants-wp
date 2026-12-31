// A behaviour on an element a block draws (a nav item's label inside the nav block, which has no target of its own) is
// written by the block that draws it: lib/fill-motion.mjs::adoptDrawnBehaviours keys the record under its nearest template
// ancestor that is a target, and a behaviour the block expresses as its own settings (the label magnet as the nav's item
// magnet) is written once, needing no declared part, however many of the block's slots it reaches. Only an element the
// surface's skeleton inventory draws is adopted: a progress bar a shared template holds for another page (inside a branch
// only that page takes) never puts its scroll-progress on a container of this page (IN-100: every Indus inner page's
// section container followed the page scroll and started squeezed to nothing).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites, adoptDrawnBehaviours, drawnKeys } from '../lib/fill-motion.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/container': [] } ) ) );
// A label (tpl 48) inside a link (tpl 47) that the nav block draws; the nav's targets are two item-link slots.
const LABEL_MAGNET = { id: 'M-1', mechanism: 'js-style-write', status: 'active', element: { dc: 'Site', template_tpl_id: '48', selector: '[data-label]' }, trigger: { type: 'pointer-move', detail: 'onMouseMove' }, properties: [ { property: 'transform', from: null, to: null, formula: 'translateX((e.clientX-(r.left+r.width/2))*0.14)' } ], source: { code: "el.style.transform = 'translateX(' + ((e.clientX-(r.left+r.width/2))*0.14) + 'px)'" } };
const template = { elements: { 'Site/48': { parent: 'Site/47' }, 'Site/47': { parent: 'Site/45' }, 'Site/45': { parent: null } } };
const slot = ( n ) => `.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(${ n }) > .sgs-nav-bar-menu__link`;
const nodes = [ { index: 0, name: 'sgs/nav-bar-menu', targets: [ { id: '0:a', slot: slot( 3 ), finder: { tpl: 'Site/47#0' } }, { id: '0:b', slot: slot( 7 ), finder: { tpl: 'Site/47#1' } } ] } ];
// The surface's skeleton inventory: the draft elements drawn on it (instance keys, as lib/fill-motion.mjs::drawnKeys reads them).
const DRAWS_LABEL = { elements: [ 'Site/45#0', 'Site/47#0', 'Site/47#1', 'Site/48#0', 'Site/48#1' ].map( ( key ) => ( { key } ) ) };
const run = ( hasAttr, inventory = DRAWS_LABEL ) => {
	const flat = [ { name: 'sgs/nav-bar-menu', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [ LABEL_MAGNET ], mdb, schema, rawSnapshot: { settings: { custom: {} } }, template, hasAttr, inventory } );
	return { out, flat };
};

test( 'MUST FAIL: a label magnet inside the nav block is written once as the nav\'s item magnet settings', () => {
	const { out, flat } = run( ( block, attr ) => 'sgs/nav-bar-menu' === block && /^itemMagnet/.test( attr ) );
	assert.equal( flat[ 0 ].attributes.itemMagnetEnabled, true );
	assert.equal( flat[ 0 ].attributes.itemMagnetStrength, 0.14 );
	assert.equal( out.writes.filter( ( w ) => 'itemMagnetEnabled' === w.attr ).length, 1, 'written once for both slots' );
	assert.ok( ! out.unmapped.some( ( u ) => 'M-1' === u.value ), 'the record is not raised' );
} );

test( 'MUST FAIL: with the nav declaring no item magnet, the record is raised, never silent', () => {
	const { out, flat } = run( () => false );
	assert.deepEqual( flat[ 0 ].attributes, {} );
	assert.ok( out.unmapped.some( ( u ) => 'M-1' === u.value ), 'the record is an UNMAPPED row' );
} );

test( 'MUST FAIL: adoption keys a behaviour under its nearest target ancestor only, and leaves other records where they are', () => {
	const other = { id: 'E-1', element: { dc: 'Site', template_tpl_id: '48' } };
	const by = new Map( [ [ 'Site/48', [ LABEL_MAGNET, other ] ] ] );
	adoptDrawnBehaviours( by, { targetKeys: new Set( [ 'Site/47' ] ), template, isBehaviour: ( r ) => r === LABEL_MAGNET, drawn: new Set( [ 'Site/48' ] ) } );
	assert.deepEqual( by.get( 'Site/47' ), [ LABEL_MAGNET ] );
	assert.deepEqual( by.get( 'Site/48' ), [ LABEL_MAGNET, other ], 'the original keying is kept' );
	const far = new Map( [ [ 'Site/48', [ LABEL_MAGNET ] ] ] );
	adoptDrawnBehaviours( far, { targetKeys: new Set( [ 'Site/45' ] ), template, isBehaviour: () => true, drawn: new Set( [ 'Site/48' ] ) } );
	assert.deepEqual( far.get( 'Site/45' ), [ LABEL_MAGNET ], 'the nearest target ancestor two levels up' );
} );

// A page-scroll progress bar (tpl 12) inside a section container (tpl 10, a target) of a template two surfaces share.
const BAR = { id: 'B-1', mechanism: 'js-style-write', status: 'active', element: { dc: 'Page', template_tpl_id: '12', selector: '[data-bar]' }, trigger: { type: 'scroll-position', detail: 'scroll listener on window' }, properties: [ { property: 'transform', from: null, to: null, formula: "'scaleX(' + ( window.scrollY / document.body.scrollHeight ) + ')'" } ], source: { code: "bar.style.transform = 'scaleX(' + ( window.scrollY / document.body.scrollHeight ) + ')'" } };
const pageTemplate = { elements: { 'Page/12': { parent: 'Page/11', parentChain: [ 'Page/11', 'Page/10' ] }, 'Page/11': { parent: 'Page/10', parentChain: [ 'Page/10' ] }, 'Page/10': { parent: null, parentChain: [] } } };
const barRun = ( keys ) => {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'c0' } ];
	const out = motionWrites( { nodes: [ { index: 0, name: 'sgs/container', targets: [ { id: '0:root', slot: '', finder: { tpl: 'Page/10#0' } } ] } ], flat, refOf: ( x ) => x.ref, records: [ BAR ], mdb, schema, rawSnapshot: { settings: { custom: {} } }, template: pageTemplate, inventory: keys ? { elements: keys.map( ( key ) => ( { key } ) ) } : null } );
	const effects = Object.values( flat[ 0 ].attributes.sgsMotion?.elements || {} ).flatMap( ( e ) => e.effects || [] ).map( ( e ) => e.effect );
	return { out, effects };
};

test( 'MUST FAIL: a bar the surface does not draw puts no scroll-progress on the container that would hold it on another page', () => {
	const { effects, out } = barRun( [ 'Page/10#0', 'Page/11#0' ] );
	assert.deepEqual( effects, [], 'the container keeps its own width as the page scrolls' );
	assert.ok( ! out.unmapped.some( ( u ) => 'B-1' === u.value ), 'the bar belongs to another page, so it raises no row here' );
} );

test( 'negative control: the same bar drawn on the surface is adopted by its container, as before', () => {
	const { effects, out } = barRun( [ 'Page/10#0', 'Page/11#0', 'Page/12#0' ] );
	assert.deepEqual( effects, [ 'scroll-progress' ] );
	assert.ok( ! out.unmapped.some( ( u ) => 'B-1' === u.value ) );
} );

test( 'MUST FAIL: a surface with no inventory adopts nothing, and each behaviour it would have adopted is a row', () => {
	assert.deepEqual( barRun( null ).effects, [] );
	const { out, flat } = run( ( block, attr ) => 'sgs/nav-bar-menu' === block && /^itemMagnet/.test( attr ), null );
	assert.equal( flat[ 0 ].attributes.itemMagnetEnabled, undefined );
	assert.ok( out.unmapped.some( ( u ) => 'M-1' === u.value && /no skeleton inventory/.test( u.reason ) ), 'the refused behaviour is a row, never silent' );
} );

test( 'MUST FAIL: the label magnet is adopted only where the surface draws the label', () => {
	const { flat } = run( ( block, attr ) => 'sgs/nav-bar-menu' === block && /^itemMagnet/.test( attr ), { elements: [ { key: 'Site/45#0' }, { key: 'Site/47#0' } ] } );
	assert.equal( flat[ 0 ].attributes.itemMagnetEnabled, undefined );
} );

test( 'negative control: an element the surface draws but no block holds is still a row at the target above it', () => {
	const out = motionWrites( { nodes: [ { index: 0, name: 'sgs/container', targets: [ { id: '0:root', slot: '', finder: { tpl: 'Page/10#0' } } ] } ], flat: [ { name: 'sgs/container', attributes: {}, ref: 'c0' } ], refOf: ( x ) => x.ref, records: [ { ...BAR, id: 'B-2', mechanism: 'js-style-write', trigger: { type: 'press' }, properties: [ { property: 'outline', from: null, to: '1px' } ] } ], mdb, schema, rawSnapshot: { settings: { custom: {} } }, template: pageTemplate, inventory: { elements: [ 'Page/10#0', 'Page/11#0', 'Page/12#0' ].map( ( key ) => ( { key } ) ) } } );
	assert.ok( out.unmapped.some( ( u ) => 'B-2' === u.value && 'c0' === u.node ), 'a drawn, dropped element is never silent' );
} );

test( 'drawnKeys reads the instance keys of the inventory as template keys, and null without an inventory', () => {
	assert.deepEqual( [ ...drawnKeys( { elements: [ { key: 'Root/442#0' }, { key: 'Root/442#1' }, { key: 'not a key' } ] }, 'Draft' ) ], [ 'Draft/442' ] );
	assert.equal( drawnKeys( null ), null );
} );

test( 'MUST FAIL: fill.mjs hands the skeleton inventory of the surface to the motion pass', () => {
	assert.match( fs.readFileSync( new URL( '../fill.mjs', import.meta.url ), 'utf8' ), /motionWrites\( \{[^\n]*\binventory \} \);/ );
} );

// A page that only refers to a form (sgs/form with formIsLinked) has no target inside it: the form is built on its own surface.
test( 'MUST FAIL: the movement of a form\'s button is never put on the section around a form built on another surface', () => {
	const formed = { elements: { 'Page/12': { tag: 'button', parent: 'Page/11' }, 'Page/11': { tag: 'form', parent: 'Page/10' }, 'Page/10': { tag: 'section', parent: null } } };
	const adopt = ( targets ) => {
		const by = new Map( [ [ 'Page/12', [ LABEL_MAGNET ] ] ] );
		adoptDrawnBehaviours( by, { targetKeys: new Set( targets ), template: formed, isBehaviour: () => true, drawn: new Set( [ 'Page/12' ] ) } );
		return by;
	};
	assert.equal( adopt( [ 'Page/10' ] ).has( 'Page/10' ), false, 'the section stays still' );
	assert.deepEqual( adopt( [ 'Page/10', 'Page/11' ] ).get( 'Page/11' ), [ LABEL_MAGNET ], 'a form built here takes its own button\'s movement' );
} );
