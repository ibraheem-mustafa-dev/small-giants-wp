// lib/fill-part-pairing.mjs::unpairedPart: two parts that are one class at two positions (a multi-step form's Previous and
// Next buttons) are never filled from each other's element.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { unpairedPart } from '../lib/fill-part-pairing.mjs';

const db = openDb();
const ROW = '.sgs-form__inner > .sgs-form__actions > .sgs-form__button';
const [ PREV, NEXT ] = [ `${ ROW }:nth-of-type(1)`, `${ ROW }:nth-of-type(2)` ];
const colour = ( slot ) => ( { slot, slots: [ slot ], property: 'color' } );
const cal = { block: 'sgs/form', elements: { '': {}, [ PREV ]: {}, [ NEXT ]: {} }, settings: { prevColourText: colour( PREV ), nextColourText: colour( NEXT ) } };
const ask = ( attr, readSlot, settings = cal.settings ) => unpairedPart( { db, block: 'sgs/form', cal: { ...cal, settings }, attr, readSlot, prop: 'color', value: 'white', targets: [ { id: '0:next', slot: readSlot } ] } );

test( 'MUST FAIL: the Previous button\'s colour is never read from the Next button', () => {
	assert.match( ask( 'prevColourText', NEXT ), /^unpaired-part/ );
} );

test( 'MUST FAIL: the Next button\'s colour is never read from the Previous button', () => {
	assert.match( ask( 'nextColourText', PREV ), /^unpaired-part/ );
} );

test( 'negative control: each button\'s colour read from its own place is written', () => {
	assert.equal( ask( 'prevColourText', PREV ), null );
	assert.equal( ask( 'nextColourText', NEXT ), null );
} );

test( 'negative control: a repeated part no other part holds a place among is read at any position', () => {
	assert.equal( ask( 'prevColourText', NEXT, { prevColourText: colour( PREV ) } ), null );
} );
