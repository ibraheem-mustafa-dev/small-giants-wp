// intake.mjs --siteinfo (lib/intake-siteinfo-run.mjs): the Site Info rows read again replace intake.json's siteInfo block and
// only the Site Info review rows are carried over (lib/intake-review-carry.mjs::carrySection), so a refresh of one section
// never moves another section's mark. The record is the committed Indus intake, read only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteInfoIntoIntake, siteInfoChanges } from '../lib/intake-siteinfo-run.mjs';
import { carryOver, carrySection } from '../lib/intake-review.mjs';

const REPO = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );
const record = () => JSON.parse( fs.readFileSync( path.join( REPO, 'sites', 'indus-foods', 'build', 'intake', 'intake.json' ), 'utf8' ) );
const row = ( intake, id ) => intake.review.find( ( r ) => r.rowId === id );
// The record with Monday's hours read as the draft prints them.
const printedMonday = ( intake ) => {
	const siteInfo = structuredClone( intake.siteInfo );
	const mon = siteInfo.rows.find( ( r ) => 'hours.monday' === r.key );
	mon.value = mon.normalised = '9:30am – 5pm';
	return siteInfo;
};

test( 'MUST FAIL: a refreshed Site Info row loses its mark, an unchanged one keeps it, and no row of another section changes', () => {
	const intake = record();
	const next = siteInfoIntoIntake( intake, printedMonday( intake ) );
	assert.equal( next.siteInfo.rows.find( ( r ) => 'hours.monday' === r.key ).value, '9:30am – 5pm' );
	assert.equal( row( next, 'siteinfo:hours.monday' ).mark, null, 'the changed row waits for its mark again' );
	assert.equal( row( next, 'siteinfo:hours.tuesday' ).mark, row( intake, 'siteinfo:hours.tuesday' ).mark );
	const other = ( r ) => 'site-info' !== r.rowType;
	assert.deepEqual( next.review.filter( other ), intake.review.filter( other ), 'every review row outside Site Info is the record\'s own' );
	for ( const k of Object.keys( intake ).filter( ( k ) => ! [ 'siteInfo', 'review' ].includes( k ) ) ) {
		assert.deepEqual( next[ k ], intake[ k ], `${ k } is the record's own` );
	}
} );

test( 'negative control: carryOver over the whole record moves rows outside the section (why carrySection exists)', () => {
	const intake = record();
	const whole = carryOver( intake, { ...intake, siteInfo: printedMonday( intake ) } ).review.filter( ( r ) => 'site-info' !== r.rowType );
	assert.notDeepEqual( whole, intake.review.filter( ( r ) => 'site-info' !== r.rowType ) );
} );

test( 'carrySection drops a gone row of the section and adds a new one unmarked', () => {
	const intake = record();
	const siteInfo = structuredClone( intake.siteInfo );
	siteInfo.rows = siteInfo.rows.filter( ( r ) => 'hours.saturday' !== r.key );
	const review = carrySection( intake, { ...intake, siteInfo }, 'site-info' );
	assert.equal( review.find( ( r ) => 'siteinfo:hours.saturday' === r.rowId ), undefined );
	assert.equal( review.length, intake.review.length - 1 );
} );

test( 'siteInfoChanges lists the key=value lines added and removed', () => {
	const before = { rows: [ { key: 'hours.monday', value: '09:30–17:00' }, { key: 'phone', value: '0121' } ] };
	const after = { rows: [ { key: 'hours.monday', value: '9:30am – 5pm' }, { key: 'phone', value: '0121' } ] };
	assert.deepEqual( siteInfoChanges( before, after ), { added: [ 'hours.monday=9:30am – 5pm' ], removed: [ 'hours.monday=09:30–17:00' ] } );
} );
