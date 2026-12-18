// Hours reach Site Info in the draft's own printed wording (Spec 48 FR-48-32). A draft whose code pairs a day or a day run with the
// times it prints ({ d: 'Monday – Thursday', t: '9:30am – 5pm' }) gives each day that text, which joins the same hours read from the
// minute pairs and replaces their 24-hour form, so the hours block prints what the draft prints with no format setting of its own.
// Fixture: tests/fixtures/intake-siteinfo/export-printed-hours. Mutation list: tests/intake-siteinfo-printed-hours.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposeSiteInfo, handoverFor } from '../lib/intake-siteinfo.mjs';
import { printedHoursRow, validate } from '../lib/intake-siteinfo-shape.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'intake-siteinfo' );
const PRINTED = proposeSiteInfo( { folder: path.join( FIX, 'export-printed-hours' ), syncPrint: false, routing: { links: [] } } );
const BARE = proposeSiteInfo( { folder: path.join( FIX, 'export-hours' ), syncPrint: false, routing: { links: [] } } );
const INDUS = path.resolve( HERE, '../../../sites/indus-foods/handoff' );
const row = ( id, r = PRINTED ) => r.rows.find( ( x ) => x.rowId === id );

test( 'MUST FAIL: each day takes the times as the draft prints them, one row per day joined with the minute pairs read from its code', () => {
	assert.deepEqual( PRINTED.gaps, [] );
	assert.deepEqual( PRINTED.refused.filter( ( x ) => x.key.startsWith( 'hours.' ) ), [], 'no per-day hours value is refused' );
	const printed = { monday: '9:30am – 5pm', tuesday: '9:30am – 5pm', wednesday: '9:30am – 5pm', thursday: '9:30am – 5pm', friday: '9:30am – 12pm, 2:30 – 5pm', saturday: '10am – 3pm', sunday: 'Closed' };
	for ( const [ day, value ] of Object.entries( printed ) ) {
		const r = row( `siteinfo:hours.${ day }` );
		assert.equal( r.value, value, day );
		assert.equal( r.sources.length, 2, `${ day }: the printed row and the minute pairs are one row` );
	}
	assert.equal( row( 'siteinfo:hours.friday' ).normalised, '09:30–12:00, 14:30–17:00', 'the split day reads as two ranges, the second afternoon' );
	assert.equal( row( 'siteinfo:hours.sunday' ).normalised, 'Closed' );
} );

test( 'MUST FAIL: the confirmed rows reach Site Info in the printed wording, never the 24-hour form', () => {
	const hours = PRINTED.rows.filter( ( x ) => x.key.startsWith( 'hours.' ) );
	const { entries, notApplied } = handoverFor( hours );
	assert.deepEqual( notApplied, [] );
	assert.deepEqual( Object.fromEntries( entries.map( ( e ) => [ e.key, e.address ] ) ), {
		'opening_hours.mon': '9:30am – 5pm',
		'opening_hours.tue': '9:30am – 5pm',
		'opening_hours.wed': '9:30am – 5pm',
		'opening_hours.thu': '9:30am – 5pm',
		'opening_hours.fri': '9:30am – 12pm, 2:30 – 5pm',
		'opening_hours.sat': '10am – 3pm',
		'opening_hours.sun': 'Closed',
	} );
	assert.ok( ! entries.some( ( e ) => /\d\d:\d\d/.test( e.address ) ) );
} );

test( 'printedHoursRow: a day or a run of days with its times, whatever the order the draft lists them in', () => {
	assert.deepEqual( printedHoursRow( 'Monday – Thursday', '9:30am – 5pm' ), { monday: '9:30am – 5pm', tuesday: '9:30am – 5pm', wednesday: '9:30am – 5pm', thursday: '9:30am – 5pm' } );
	assert.deepEqual( printedHoursRow( 'Fri', ' 9:30am – 12pm, 2:30 – 5pm ' ), { friday: '9:30am – 12pm, 2:30 – 5pm' } );
	assert.deepEqual( printedHoursRow( 'Sat to Sun', 'Closed' ), { saturday: 'Closed', sunday: 'Closed' } );
	assert.deepEqual( Object.keys( printedHoursRow( 'Fri-Mon', '10-4' ) ), [ 'friday', 'saturday', 'sunday', 'monday' ], 'a run that wraps the week' );
	assert.equal( validate( 'hours.friday', '9:30am – 12pm, 2:30 – 5pm' ).normalised, '09:30–12:00, 14:30–17:00' );
} );

test( 'negative controls: a pair that is not an hours row writes nothing', () => {
	assert.equal( printedHoursRow( 'Opening hours', '9am – 5pm' ), null, 'a label, not a day' );
	assert.equal( printedHoursRow( 'Monday', 'By appointment' ), null, 'no time range and not closed' );
	assert.equal( printedHoursRow( 'Monday', 'Full-time' ), null );
	assert.equal( printedHoursRow( 'Monday', 'Mon–Fri 9–5' ), null, 'times that name days are another format' );
	assert.equal( printedHoursRow( 'Monday', '' ), null );
	assert.equal( printedHoursRow( undefined, undefined ), null );
	const rows = PRINTED.rows.map( ( x ) => x.rowId );
	assert.ok( ! rows.some( ( id ) => /refused|#/.test( id ) ), 'the jobs and label objects add no hours rows' );
} );

test( 'negative control: hours the draft holds only as minute pairs stay in the normalised form', () => {
	assert.equal( row( 'siteinfo:hours.monday', BARE ).value, '9.30–17.30', 'a draft printing text keeps its own spelling' );
	const only = proposeSiteInfo( { folder: path.join( FIX, 'export' ), syncPrint: false, routing: { links: [] } } );
	assert.equal( row( 'siteinfo:hours.monday', only ).value, '09:00–17:30' );
} );

test( 'Indus (read-only): the footer hours reach Site Info as the page prints them', { skip: ! fs.existsSync( INDUS ) && 'no Indus export' }, () => {
	const r = proposeSiteInfo( { folder: INDUS, syncPrint: false, routing: { links: [] } } );
	assert.equal( row( 'siteinfo:hours.monday', r ).value, '9:30am – 5pm' );
	assert.equal( row( 'siteinfo:hours.friday', r ).value, '9:30am – 12pm, 2:30 – 5pm' );
	assert.equal( row( 'siteinfo:hours.sunday', r ).value, 'Closed' );
} );
