// A setting that replaces the whole block is never chosen by presence (lib/setting-record.mjs::choosablePresence). The 9
// December Mama's clone: the site look of sgs/form reads `formIsLinked` as hiding every part of the form and showing the
// broken-reference notice (the setting record lists it in `replacesBlock`). The build-your-box form's draft lacks the
// progress bar and the honeypot of the look's default form, so Fill's presence decision scored formIsLinked=true as the best
// fit and wrote it on the saved flow's root form, which then named no saved form: the home page showed "This form isn't
// available right now" at every width, and the flow's Solve and walk found no element to compare.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadRecord, choosablePresence } from '../lib/setting-record.mjs';
import { presenceDecisions, presenceSettings } from '../lib/fill-presence.mjs';
import { unreadOf } from '../lib/fill-unread.mjs';
import { openDb } from '../lib/db.mjs';

const BLOCK = 'sgs/demo';
const CLIENT = 'demo-client';
const at = ( v ) => ( { 375: v, 768: v, 1440: v } );
const PROGRESS = '.sgs-demo__progress';
const HONEYPOT = '.sgs-demo__inner > .sgs-demo__honeypot';
const FIELD = '.sgs-demo__inner > .sgs-demo-field';
const NOTICE = '.sgs-demo__fallback-message';

// The look the builder writes for a form-like block: a reference switch that swaps the block for a notice, a visibility switch
// of one part, and a variant.
const LOOK = {
	key: 'k1',
	elements: { '': at( { _tag: 'div', display: 'block' } ), [ PROGRESS ]: at( { _tag: 'div', display: 'block' } ), [ HONEYPOT ]: at( { _tag: 'div', display: 'block' } ), [ FIELD ]: at( { _tag: 'div', display: 'block' } ) },
	pathClasses: { '': [ 'sgs-demo' ] },
	presence: {
		isLinked: { shows: [ NOTICE ], hides: [ PROGRESS, HONEYPOT, FIELD ] },
		honeypot: { shows: [], hides: [ HONEYPOT ] },
		'mode=bare': { shows: [], hides: [ PROGRESS ] },
		'gate=members': { shows: [ NOTICE ], hides: [ PROGRESS, HONEYPOT, FIELD ] },
	},
};
const SCHEMA = { isLinked: { type: 'boolean', default: false }, honeypot: { type: 'boolean', default: true }, mode: { type: 'string', default: 'full' }, gate: { type: 'string', default: 'all' } };

function fixtureDb( replacesBlock ) {
	const db = new DatabaseSync( ':memory:' );
	db.exec( `CREATE TABLE setting_placements ( block_slug TEXT, setting TEXT, part TEXT, props TEXT, state TEXT, tiers TEXT, kind TEXT, unproved TEXT, accepted TEXT, selector TEXT, setting_values TEXT, symbolic TEXT );
		CREATE TABLE setting_record_blocks ( block_slug TEXT, tested_no_paint TEXT, replaces_block TEXT, unvalued TEXT );
		CREATE TABLE block_attributes ( block_slug TEXT, attr_name TEXT, attr_type TEXT, default_value TEXT, enum_values TEXT, is_responsive INT, css_property TEXT, css_element TEXT, css_state TEXT, css_tier TEXT, tier_shape TEXT, box_family TEXT, source TEXT, role TEXT, canonical_slot TEXT );` );
	db.prepare( 'INSERT INTO setting_record_blocks VALUES ( ?, ?, ?, ? )' ).run( BLOCK, '[]', JSON.stringify( replacesBlock ), '[]' );
	return db;
}

function load( replacesBlock ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-replaces-block-' ) );
	fs.mkdirSync( path.join( dir, CLIENT ), { recursive: true } );
	fs.writeFileSync( path.join( dir, CLIENT, 'demo.json' ), JSON.stringify( LOOK ) );
	return loadRecord( BLOCK, CLIENT, { db: fixtureDb( replacesBlock ), dir, build: false } );
}

// The draft's form as the skeleton names its parts: its fields are drawn, the look's progress bar and honeypot are not (the
// notice is no part the skeleton names, so the draft says nothing of it).
const DRAFT = { [ FIELD ]: true, [ PROGRESS ]: false, [ HONEYPOT ]: false };
const written = ( cal ) => presenceDecisions( { calibration: cal, schema: SCHEMA, attributes: {}, evidence: DRAFT } ).writes;

test( 'MUST FAIL: a draft lacking a few default parts never switches on the setting that swaps the block for its broken-reference notice', () => {
	const cal = load( [ 'isLinked', 'gate' ] );
	assert.equal( cal.presence.isLinked, undefined, 'the record holds no presence reading for a setting that replaces the block' );
	assert.equal( cal.presence[ 'gate=members' ], undefined, 'nor for a value of one' );
	assert.equal( written( cal ).find( ( w ) => 'isLinked' === w.attr ), undefined );
	assert.equal( written( cal ).find( ( w ) => 'gate' === w.attr ), undefined );
	assert.deepEqual( presenceSettings( cal ).sort(), [ 'honeypot', 'mode' ], 'the writer and the coverage check name the same settings' );
} );

test( 'negative control: with no setting listed as replacing the block, the same draft scores the swap as the best fit (the fault)', () => {
	const cal = load( [] );
	assert.ok( cal.presence.isLinked );
	assert.equal( written( cal ).find( ( w ) => 'isLinked' === w.attr )?.value, true );
} );

test( 'negative control: the settings that only show or hide a part are still chosen from the draft', () => {
	const writes = written( load( [ 'isLinked', 'gate' ] ) );
	assert.equal( writes.find( ( w ) => 'honeypot' === w.attr )?.value, false, 'the draft lacks the honeypot, so the part is switched off' );
	assert.equal( writes.find( ( w ) => 'mode' === w.attr )?.value, 'bare', 'the draft lacks the progress bar, so the variant that hides it is chosen' );
} );

test( 'choosablePresence drops a replacing setting\'s plain key and its value keys, and keeps every other key', () => {
	assert.deepEqual( Object.keys( choosablePresence( LOOK.presence, [ 'isLinked', 'gate' ] ) ), [ 'honeypot', 'mode=bare' ] );
	assert.deepEqual( Object.keys( choosablePresence( LOOK.presence, [] ) ), Object.keys( LOOK.presence ) );
	assert.deepEqual( choosablePresence( undefined, [ 'isLinked' ] ), {} );
} );

// The real framework DB's sgs/form: formIsLinked is a visibility-role setting, so the unread list asks for its presence reading.
test( 'MUST FAIL: a setting that replaces the block is not listed as unread for want of a presence reading; any other visibility setting still is', () => {
	const db = openDb();
	const cal = { block: 'sgs/form', elements: { '': at( { display: 'block' } ) }, settings: {}, presence: {}, discovered: {}, replacesBlock: [ 'formIsLinked' ] };
	const unread = unreadOf( { db, block: 'sgs/form', cal, slots: [ '' ] } );
	const presenceRows = unread.filter( ( u ) => 'presence' === u.kind ).flatMap( ( u ) => u.settings );
	assert.equal( presenceRows.includes( 'formIsLinked' ), false );
	const plain = unreadOf( { db, block: 'sgs/form', cal: { ...cal, replacesBlock: [] }, slots: [ '' ] } );
	assert.ok( plain.some( ( u ) => 'presence' === u.kind && u.settings.includes( 'formIsLinked' ) ), 'without the record\'s list the setting is reported (the check can fail)' );
	assert.ok( presenceRows.length > 0, 'the form\'s other visibility settings are still reported' );
} );
