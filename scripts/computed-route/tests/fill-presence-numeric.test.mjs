// Spec 48 FR-48-10 (numeric words): the draft's score and count ("4.7", "15 reviews") go to the block's numeric content settings
// (role numeric-content: averageRating, reviewCount) as numbers, because the block prints them through its own wording
// (lib/fill-presence.mjs::textDecisions). Tests marked MUST FAIL fail before textDecisions knew a number setting.
import assert from 'node:assert/strict';
import test from 'node:test';
import { textDecisions } from '../lib/fill-presence.mjs';
import { TEXT_ROLES } from '../lib/calibrate-content.mjs';

const SCORE = '.sgs-reviews__aggregate > .sgs-reviews__score';
const COUNT = '.sgs-reviews__aggregate > .sgs-reviews__count';
const CAL = { text: { averageRating: { path: SCORE, reachedAt: [ 375, 768, 1440 ] }, reviewCount: { path: COUNT, reachedAt: [ 375, 768, 1440 ] }, sourceLabel: { path: '.sgs-reviews__source', reachedAt: [ 1440 ] } } };
const SCHEMA = { averageRating: { type: 'number', default: 0 }, reviewCount: { type: 'number', default: 0 }, sourceLabel: { type: 'string', default: '' } };
const run = ( slots, attributes = {}, over = {} ) => textDecisions( { calibration: CAL, schema: SCHEMA, attributes, slots, leaf: true, ...over } );
const written = ( r, attr ) => r.writes.find( ( w ) => w.attr === attr )?.value;

test( 'MUST FAIL: a score and a count the draft prints are written as numbers to the numeric settings that print them', () => {
	const r = run( { [ SCORE ]: '4.7', [ COUNT ]: '15 reviews' } );
	assert.strictEqual( written( r, 'averageRating' ), 4.7 );
	assert.strictEqual( written( r, 'reviewCount' ), 15 );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'MUST FAIL: a count with a thousands separator is the whole number', () => {
	assert.strictEqual( written( run( { [ COUNT ]: '1,204 reviews' } ), 'reviewCount' ), 1204 );
} );

test( 'a numeric setting at its default 0 is unset; one the page already sets is kept and a different draft number is a note', () => {
	assert.strictEqual( written( run( { [ COUNT ]: '15 reviews' }, { reviewCount: 0 } ), 'reviewCount' ), 15 );
	const kept = run( { [ COUNT ]: '15 reviews' }, { reviewCount: 15 } );
	assert.deepEqual( kept.writes, [] );
	assert.deepEqual( kept.notes, [] );
	const differs = run( { [ COUNT ]: '15 reviews' }, { reviewCount: 9 } );
	assert.deepEqual( differs.writes, [] );
	assert.equal( differs.notes.length, 1 );
} );

test( 'negative control: words with no number in them write nothing to a numeric setting and stay unmapped', () => {
	const r = run( { [ COUNT ]: 'No reviews yet' } );
	assert.equal( written( r, 'reviewCount' ), undefined );
	assert.equal( r.unmapped.length, 1 );
} );

test( 'negative control: a string setting still takes the draft words whole', () => {
	assert.strictEqual( written( run( { '.sgs-reviews__source': 'Google Reviews' } ), 'sourceLabel' ), 'Google Reviews' );
} );

test( 'MUST FAIL: the calibration reads numeric-content settings as text settings', () => {
	assert.ok( TEXT_ROLES.includes( 'numeric-content' ) );
} );
