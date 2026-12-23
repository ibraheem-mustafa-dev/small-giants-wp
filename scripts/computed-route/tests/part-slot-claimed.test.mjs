// lib/skeleton-part-slots.mjs::partSlots: a draft element a named role claims (a header's basket count) is that part's alone.
// A button holding an inline glyph and a count has one non-glyph child, the count, which the walk for the icon's box took.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { partSlots } from '../lib/skeleton-part-slots.mjs';

const db = openDb();
const TRIGGER = '.sgs-cart__trigger';
const ICON = `${ TRIGGER } > .sgs-cart__icon`;
const BADGE = `${ TRIGGER } > .sgs-cart__badge`;
const cal = { settings: { pillBgColour: { slot: TRIGGER }, iconColour: { slot: ICON }, badgeColour: { slot: BADGE } } };
const finder = ( e ) => ( { tpl: e.key } );
const slotsOf = ( children, count ) => partSlots( { db, block: 'sgs/cart', cal, part: 'pill', opener: { key: 'button' }, finder, m: { kids: ( e ) => ( 'button' === e.key ? children : [] ), isPart: ( e ) => 'svg' === e.tag }, named: [ { part: 'badge', element: count } ] } );
const glyph = { key: 'glyph', tag: 'svg' };
const count = { key: 'count', tag: 'span' };

test( 'MUST FAIL: the count beside an inline glyph is the badge part only, never the icon box too', () => {
	const got = slotsOf( [ glyph, count ], count );
	assert.deepEqual( got.slots, { [ TRIGGER ]: { tpl: 'button' }, [ BADGE ]: { tpl: 'count' } } );
	assert.match( got.notes.join( ' ' ), /is the badge part/ );
} );

test( 'a box the draft draws for the icon keeps the icon slot when the button draws no count', () => {
	const box = { key: 'box', tag: 'span' };
	assert.deepEqual( slotsOf( [ box ], null ).slots[ ICON ], { tpl: 'box' } );
} );
