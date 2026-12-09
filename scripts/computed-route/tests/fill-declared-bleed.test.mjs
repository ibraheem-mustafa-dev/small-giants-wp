// A length the draft's code declares as a calc() with a viewport length among its terms (a full-bleed wrapper's
// `margin-left: calc(50% - 50vw)`) is written as that rule, whole, at the desktop tier, never as the pixels one width
// reads (-100px at 1440 inside a 1240px column), which sit the wrapper off the screen edge at every other width
// (Spec 48 FR-48-1 row 8). lib/resolve.mjs::fluidForm names the form and ::viewportCalcHeld says which setting holds it:
// a setting whose record lists the calc form, or a box of CSS length strings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { declaredFluid } from '../lib/fill-resolve-element.mjs';
import { fluidForm, viewportCalcHeld } from '../lib/resolve.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const BLEED = 'calc(50% - 50vw)';
const entry = ( property, extra = {} ) => ( { slot: '', slots: [ '' ], reaches: [ '' ], property, state: null, forms: [], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ], sides: [ 'device' ], ...extra } );
const cal = ( settings ) => ( { elements: { '': {} }, settings } );
const run = ( { block = 'sgs/container', prop = 'margin-left', draft = { 1440: '-100px' }, settings = { margin: entry( 'margin' ) }, declared = { 1440: BLEED } } = {} ) => resolveProperty( { node: { attributes: {} }, block, prop, draft, baseline: () => '0px', slots: [ '' ], calibration: cal( settings ), db, snapshot, log: [], fontPx: { 375: 16, 768: 16, 1440: 16 }, ...( declared ? { declaredFluid: declared } : {} ) } );

test( 'MUST FAIL WITHOUT THE CALC FORM: a full-bleed margin is written as its rule at the desktop tier, not as the 1440 pixels', () => {
	const r = run();
	assert.equal( r.status, 'written' );
	assert.deepEqual( r.writes, [ { attr: 'margin', value: { desktop: { left: BLEED } }, merge: 'deep' } ] );
	assert.equal( r.how, 'declared-fluid' );
} );

test( 'MUST FAIL WITHOUT THE CALC FORM: drawn at every width, the rule is written once at desktop, not per tier from each width\'s pixels', () => {
	const r = run( { draft: { 375: '-20px', 768: '-32px', 1440: '-100px' }, declared: { 375: BLEED, 768: BLEED, 1440: BLEED } } );
	assert.deepEqual( r.writes, [ { attr: 'margin', value: { desktop: { left: BLEED } }, merge: 'deep' } ] );
} );

test( 'MUST FAIL WITHOUT THE BOX RULE: a box of length strings holds the rule though its record lists no value forms', () => {
	assert.equal( viewportCalcHeld( 'calc', true, { type: 'object' }, { sides: [ 'device' ] } ), true );
} );

test( 'negative controls: the pixels stay where the code declares no viewport rule or the setting cannot hold one', () => {
	assert.deepEqual( run( { declared: null } ).writes, [ { attr: 'margin', value: { desktop: { left: '-100px' } }, merge: 'deep' } ], 'no declared value' );
	assert.deepEqual( run( { declared: { 1440: 'calc(20px - 120px)' } } ).writes[ 0 ].value, { desktop: { left: '-100px' } }, 'a calc() of fixed lengths is no viewport rule' );
	assert.equal( viewportCalcHeld( 'calc', true, { type: 'object' }, { leaves: 'number' } ), false, 'a box the record painted with bare numbers' );
	assert.equal( viewportCalcHeld( 'calc', false, { type: 'string' }, {} ), false, 'a string setting with no recorded calc form: its printer may read the string as a slug' );
	assert.equal( viewportCalcHeld( 'clamp', true, { type: 'object' }, {} ), false, 'the box rule speaks for calc() only; clamp keeps its recorded form' );
	assert.equal( viewportCalcHeld( 'calc', true, { type: 'object', enum: [ 'a' ] }, {} ), false, 'a box of listed choices' );
} );

test( 'fluidForm names a calc() by its viewport term, and declaredFluid keeps it only when every read width declares it', () => {
	assert.equal( fluidForm( BLEED ), 'calc' );
	assert.equal( fluidForm( 'calc(-84px + 100vh)' ), 'calc' );
	assert.equal( fluidForm( 'calc(100dvh - 2rem)' ), 'calc' );
	assert.equal( fluidForm( 'calc(50% - 20px)' ), null, 'a percentage and a length: no viewport term' );
	assert.equal( fluidForm( 'calc(1.5vwx)' ), null, 'no unit by that name' );
	assert.equal( fluidForm( '4vw' ), 'vw' );
	const st = ( by ) => ( { reads: { declared: Object.fromEntries( Object.entries( by ).map( ( [ w, v ] ) => [ w, { t: { 'margin-left': v } } ] ) ) } } );
	assert.deepEqual( declaredFluid( st( { 1440: BLEED } ), { id: 't' }, 'margin-left', { 1440: '-100px' } ), { 1440: BLEED } );
	assert.equal( declaredFluid( st( { 768: '0px', 1440: BLEED } ), { id: 't' }, 'margin-left', { 768: '0px', 1440: '-100px' } ), null );
} );
