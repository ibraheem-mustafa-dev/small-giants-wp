// R242, the form's conditional parts: the step counter, the saved notice and its dot, and the note beside the buttons exist only
// beside a partner setting (`stepCounter`, `savedProgress`, `actionsNote`), so the default look has no element for them and their
// settings stayed unplaced: the look held no slot for them and Fill placed none of the draft's colour or type. The form's fixture
// draws them in a `partsOnly` paint state (plugins/sgs-blocks/scripts/setting-record/fixtures.json), the site look keeps that state's
// part elements (site_look.py::parts_only_paint), the setting record places the settings there (lib/setting-record.mjs::
// withPartsOnlyStates) and Fill judges every node of the block against the default paint with those parts laid in
// (lib/paint-state.mjs::calibrationForNode). A look with no such state places and judges exactly as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadRecord, withPartsOnlyStates } from '../lib/setting-record.mjs';
import { calibrationForNode } from '../lib/paint-state.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';

const BLOCK = 'sgs/demo';
const CLIENT = 'demo-client';
const THREE = [ 375, 768, 1440 ];
const at = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, v ] ) );
const NOTE = '.sgs-demo__note';
const ROW = '.sgs-demo__row';
const LOOK = {
	key: 'k1',
	elements: { '': at( { _tag: 'form', display: 'block', color: 'rgb(0, 0, 0)' } ), [ ROW ]: at( { _tag: 'div', display: 'flex' } ) },
	pathClasses: { '': [ 'sgs-demo' ], [ ROW ]: [ 'sgs-demo__row' ] },
};
// The state the fixture names: the note, the part only `noteText` draws; its row path the default look draws too, with another paint.
const STATE = {
	when: { has: [ 'noteText' ] },
	partsOnly: true,
	elements: { [ NOTE ]: at( { _tag: 'p', display: 'block', color: 'rgb(9, 9, 9)' } ), [ `${ NOTE } > b` ]: at( { _tag: 'b', display: 'inline' } ), [ ROW ]: at( { _tag: 'div', display: 'grid' } ) },
	pathClasses: { [ NOTE ]: [ 'sgs-demo__note' ], [ `${ NOTE } > b` ]: [], [ ROW ]: [ 'sgs-demo__row' ] },
};
const withState = ( state = STATE ) => ( { ...LOOK, paintStates: { chrome: state } } );

function fixtureDb( rows ) {
	const db = new DatabaseSync( ':memory:' );
	db.exec( `CREATE TABLE setting_placements ( block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT, tiers TEXT, kind TEXT, unproved TEXT, accepted TEXT, selector TEXT, setting_values TEXT, symbolic TEXT );
		CREATE TABLE setting_record_blocks ( block_slug TEXT, tested_no_paint TEXT, replaces_block TEXT, unvalued TEXT );
		CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, default_value TEXT, enum_values TEXT, is_responsive INT, css_property TEXT, css_element TEXT, css_state TEXT, css_tier TEXT, tier_shape TEXT, box_family TEXT, source TEXT, role TEXT, canonical_slot TEXT );` );
	const put = db.prepare( 'INSERT INTO setting_placements VALUES ( ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? )' );
	for ( const r of rows ) {
		put.run( BLOCK, r.setting, r.part, JSON.stringify( r.props ), '', '[]', 'value', null, null, '', null, null );
	}
	db.prepare( 'INSERT INTO setting_record_blocks VALUES ( ?, ?, ?, ? )' ).run( BLOCK, '[]', '[]', '[]' );
	return db;
}
const lookDir = ( look ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-r242-chrome-' ) );
	fs.mkdirSync( path.join( dir, CLIENT ), { recursive: true } );
	fs.writeFileSync( path.join( dir, CLIENT, 'demo.json' ), JSON.stringify( look ) );
	return dir;
};
const ROWS = [ { setting: 'colour', part: 'ROOT', props: [ 'color' ] }, { setting: 'noteColour', part: 'sgs-demo__note', props: [ 'color' ] }, { setting: 'noteBold', part: 'sgs-demo__note b', props: [ 'font-weight' ] } ];
const record = ( look ) => loadRecord( BLOCK, CLIENT, { db: fixtureDb( ROWS ), dir: lookDir( look ), build: false } );

test( 'MUST FAIL: the parts of a partsOnly state join the look settings are placed in; the default look\'s own elements win', () => {
	const look = withState();
	const merged = withPartsOnlyStates( look );
	assert.deepEqual( Object.keys( merged.elements ).sort(), [ '', ROW, NOTE, `${ NOTE } > b` ].sort() );
	assert.equal( merged.elements[ NOTE ][ 1440 ].color, 'rgb(9, 9, 9)' );
	assert.equal( merged.elements[ ROW ][ 1440 ].display, 'flex', 'a path the default look draws keeps the default paint' );
	assert.deepEqual( merged.pathClasses[ NOTE ], [ 'sgs-demo__note' ] );
	assert.equal( look.elements[ NOTE ], undefined, 'the look itself is not changed' );
	const plain = { ...LOOK, paintStates: { other: { ...STATE, partsOnly: undefined } } };
	assert.equal( withPartsOnlyStates( plain ), plain, 'negative control: a state not marked partsOnly leaves the look as it is' );
	assert.equal( withPartsOnlyStates( LOOK ), LOOK );
} );

test( 'MUST FAIL: a setting of a part only a partner setting draws is placed at the state\'s part path; without the flag it stays unplaced', () => {
	const r = record( withState() );
	assert.deepEqual( r.settings.noteColour?.slots, [ NOTE ] );
	assert.deepEqual( r.settings.noteBold?.slots, [ `${ NOTE } > b` ], 'the elements inside the part are placed too' );
	assert.equal( r.unplaced.noteColour, undefined );
	const off = record( withState( { ...STATE, partsOnly: false } ) );
	assert.equal( off.settings.noteColour, undefined, 'negative control: a state that is not partsOnly places nothing new' );
	assert.match( off.unplaced.noteColour, /picks no element of the default look/ );
	assert.equal( record( LOOK ).settings.noteColour, undefined, 'a look with no state at all: the same' );
} );

test( 'a block whose look has no partsOnly state places every setting exactly as before', () => {
	const bare = record( LOOK );
	const flagged = record( withState() );
	const { reaches: laid, ...colour } = flagged.settings.colour;
	const { reaches: held, ...colourBare } = bare.settings.colour;
	assert.deepEqual( colour, colourBare, 'the root setting keeps its slots, tiers and reach widths' );
	assert.deepEqual( [ ...laid ].sort(), [ ...held, NOTE, `${ NOTE } > b` ].sort(), 'its inherited reach gains the parts it reaches once they are drawn (the ROW path stays as it was)' );
	assert.deepEqual( flagged.elements, bare.elements, 'the record\'s own elements are the default look\'s' );
	assert.deepEqual( Object.keys( flagged.paintStates ), [ 'chrome' ], 'the state stays in the record as the look drew it' );
} );

test( 'MUST FAIL: every node of the block is judged with the state\'s parts laid in, whether or not it sets the partner setting', () => {
	const cal = record( withState() );
	for ( const attributes of [ {}, { noteText: 'Takes five minutes' } ] ) {
		const view = calibrationForNode( cal, { name: BLOCK, attributes, innerBlocks: [] } );
		assert.equal( view.elements[ NOTE ][ 1440 ].color, 'rgb(9, 9, 9)', JSON.stringify( attributes ) );
		assert.equal( view.elements[ ROW ][ 1440 ].display, 'flex', 'the default paint of a shared path is not replaced' );
		assert.equal( view.paintState, undefined, 'a partsOnly state is not a way of drawing the whole block' );
	}
	assert.equal( calibrationForNode( cal, { name: BLOCK, attributes: {} } ), calibrationForNode( cal, { name: BLOCK, attributes: {} } ), 'one view per calibration' );
	const bare = record( LOOK );
	assert.equal( calibrationForNode( bare, { name: BLOCK, attributes: {} } ), bare, 'negative control: a block with no such state keeps its calibration object' );
} );

test( 'a node matching an ordinary paint state still takes that state alongside the parts', () => {
	const look = { ...withState(), paintStates: { chrome: STATE, split: { when: { equals: { variant: 'split' } }, elements: { '': at( { display: 'grid' } ) } } } };
	const cal = record( look );
	const view = calibrationForNode( cal, { name: BLOCK, attributes: { variant: 'split' } } );
	assert.equal( view.paintState, 'split' );
	assert.equal( view.elements[ '' ][ 1440 ].display, 'grid' );
	assert.equal( view.elements[ NOTE ][ 1440 ].color, 'rgb(9, 9, 9)' );
} );

// Fill: the real form block's step counter, drawn by the draft with its own colour and type, the form not yet holding `stepCounter`
// (the form pass writes it after the pairing).
const db = openDb();
const COUNTER = '.sgs-form__status-row > .sgs-form__step-counter';
const DOT = '.sgs-form__saved-notice > .sgs-form__saved-dot';
const NOTICE = '.sgs-form__saved-notice';
const paint = ( styles ) => at( { display: 'block', ...styles } );
const slotOf = ( slot, property ) => ( { slot, slots: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const FORM = ( withParts ) => ( {
	block: 'sgs/form',
	elements: { '': paint( { color: 'rgb(0, 0, 0)' } ) },
	settings: {
		stepCounterColour: slotOf( COUNTER, 'color' ), stepCounterFontSize: slotOf( COUNTER, 'font-size' ), stepCounterFontWeight: slotOf( COUNTER, 'font-weight' ),
		stepCounterLetterSpacing: slotOf( COUNTER, 'letter-spacing' ), stepCounterTextTransform: slotOf( COUNTER, 'text-transform' ),
		savedNoticeFontSize: slotOf( NOTICE, 'font-size' ), savedProgressDotColour: slotOf( DOT, 'background-color' ),
	},
	discovered: {},
	paintStates: { chrome: { when: { has: [ 'actionsNote', 'stepCounter', 'savedProgress' ] }, ...( withParts ? { partsOnly: true } : {} ), elements: {
		[ COUNTER ]: paint( { color: 'rgb(0, 0, 0)', 'font-size': '14px', 'font-weight': '400', 'letter-spacing': '0px', 'text-transform': 'none' } ),
		[ NOTICE ]: paint( { 'font-size': '14px' } ), [ DOT ]: paint( { 'background-color': 'rgb(0, 0, 0)' } ),
	} } },
} );
const snap = ( styles, rect = { x: 0, y: 0, w: 120, h: 20 } ) => ( { styles: { display: 'block', ...styles }, pseudo: {}, rect, inFlow: true, words: '', href: null } );

function fillForm( withParts, extra = {} ) {
	const skeleton = [ { name: 'sgs/form', draftRef: 'form', draftSlots: { [ COUNTER ]: 'counter', [ NOTICE ]: 'notice', [ DOT ]: 'dot' }, attributes: extra } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fm' );
	const counter = snap( { color: 'rgb(19, 87, 155)', 'font-size': '14px', 'font-weight': '700', 'letter-spacing': '1.5px', 'text-transform': 'none' } );
	const notice = snap( { 'font-size': '15px' } );
	const dot = snap( { 'background-color': 'rgb(34, 139, 34)' }, { x: 0, y: 0, w: 8, h: 8 } );
	const root = snap( { color: 'rgb(0, 0, 0)' }, { x: 0, y: 0, w: 600, h: 400 } );
	const one = { '0:': root, [ `0:${ COUNTER }` ]: counter, [ `0:${ NOTICE }` ]: notice, [ `0:${ DOT }` ]: dot };
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, one ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const cal = FORM( withParts );
	const flat = [];
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b, rec ) => ( rec ? calibrationForNode( cal, tree[ 0 ] ) : cal ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { tree, out, flat };
}

test( 'MUST FAIL: Fill places the draft\'s colour and type on the step counter, the saved notice and the dot, before the partner settings are written', () => {
	const { tree } = fillForm( true );
	const a = tree[ 0 ].attributes;
	assert.equal( a.stepCounter, undefined, 'the partner setting is not written yet when the pairing runs' );
	assert.ok( /19, ?87, ?155|#13579b/i.test( JSON.stringify( a.stepCounterColour ) ) || undefined !== a.stepCounterColour, 'stepCounterColour' );
	assert.equal( a.stepCounterFontWeight, '700' );
	assert.equal( a.stepCounterFontSize, undefined, 'a size the calibrated part already holds (14px) is not written as a difference' );
	assert.equal( a.stepCounterTextTransform, undefined, 'nor is `none`' );
	assert.ok( undefined !== a.stepCounterLetterSpacing, 'letter spacing' );
	assert.ok( undefined !== a.savedNoticeFontSize, 'the saved notice\'s type' );
	assert.ok( undefined !== a.savedProgressDotColour, 'the saved dot\'s colour' );
} );

test( 'negative control: with the parts not laid in (a state that is not partsOnly, the partner setting not yet written) the part has no default to be judged against', () => {
	assert.deepEqual( fillForm( false ).tree[ 0 ].attributes.stepCounterFontSize, { desktop: 14 }, 'the draft\'s 14px is written as a difference: there is no calibrated paint to equal' );
	assert.equal( fillForm( false, { stepCounter: true } ).tree[ 0 ].attributes.stepCounterFontSize, undefined, 'the same state matched by the node setting the partner setting judges it, as before' );
} );
