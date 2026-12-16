// lib/skeleton-form-slots.mjs::formPartSlot and lib/skeleton-part-slots.mjs::{partSlots, codeItemPartSlot}: the slot a repeated
// part of a block is recorded at is the part's own exact slot (lib/fill-part-pairing.mjs::exactHome), never the first slot any
// setting of its loose twin is calibrated at. The form's Previous, Next and Submit buttons are one class at three :nth-of-type
// positions; the Next settings are listed first, so the loose pick gave the Submit button's look to `nextBorderRadius`,
// `nextShadow`, `navButton*` (the form prints --next buttons only on a multi-step form: saved, never painted).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, attrsFor } from '../lib/db.mjs';
import { formPartSlot } from '../lib/skeleton-form-slots.mjs';
import { partSlots, codeItemPartSlot } from '../lib/skeleton-part-slots.mjs';

const db = openDb();
const BUTTONS = '.sgs-form__inner > .sgs-form__actions > .sgs-form__button';
const at = ( n ) => `${ BUTTONS }:nth-of-type(${ n })`;
// The form's settings of one part, each calibrated at the part's own position. Next is listed first, as the Indus record lists it.
const OF = { 'prev-button': 1, 'next-button': 2, 'submit-button': 3 };
const cal = { settings: {} };
for ( const part of [ 'next-button', 'prev-button', 'submit-button' ] ) {
	attrsFor( db, 'sgs/form' ).filter( ( r ) => r.css_element === part && ! r.css_state ).forEach( ( r ) => ( cal.settings[ r.attr_name ] = { slot: at( OF[ part ] ) } ) );
}

test( 'MUST FAIL: the Submit button is recorded at its own :nth-of-type(3) slot, the Next button at (2), the Previous at (1)', () => {
	assert.equal( formPartSlot( db, cal.settings, 'submit-button' ), at( 3 ) );
	assert.equal( formPartSlot( db, cal.settings, 'next-button' ), at( 2 ) );
	assert.equal( formPartSlot( db, cal.settings, 'prev-button' ), at( 1 ) );
} );

test( 'MUST FAIL: partSlots and codeItemPartSlot give a repeated part its own slot too', () => {
	const m = { kids: () => [], isPart: () => false };
	const opener = { key: 'k' };
	const finder = ( e ) => ( { tpl: e.key } );
	const given = partSlots( { db, block: 'sgs/form', cal, part: 'submit-button', opener, m, finder } );
	assert.deepEqual( Object.keys( given.slots ), [ at( 3 ) ] );
	// A role the absorbing rule names (the form's actions row holding its Submit button) is read at the role part's own slot.
	const role = partSlots( { db, block: 'sgs/form', cal, part: 'prev-button', opener, m, finder, named: [ { part: 'submit-button', element: { key: 'e' } } ] } );
	assert.deepEqual( role.slots[ at( 3 ) ], { tpl: 'e' } );
	assert.deepEqual( role.slots[ at( 1 ) ], { tpl: 'k' } );
	const item = codeItemPartSlot( { db, block: 'sgs/form', cal, part: 'prev-button', at: [ 0, 1 ] } );
	assert.deepEqual( Object.keys( item.slots ), [ at( 1 ) ] );
} );

test( 'negative control: a part with no calibrated setting has no slot, no database has none, and a part calibrated at one slot keeps it', () => {
	assert.equal( formPartSlot( db, { ...cal.settings, ...Object.fromEntries( Object.keys( cal.settings ).map( ( k ) => [ k, {} ] ) ) }, 'submit-button' ), null );
	assert.equal( formPartSlot( null, cal.settings, 'submit-button' ), null );
	const once = { settings: { actionsFlexWrap: { slot: '.sgs-form__inner > .sgs-form__actions' } } };
	assert.equal( formPartSlot( db, once.settings, 'actions' ), '.sgs-form__inner > .sgs-form__actions' );
	assert.equal( partSlots( { db, block: 'sgs/form', cal: { settings: {} }, part: 'submit-button', opener: { key: 'k' }, m: { kids: () => [], isPart: () => false }, finder: () => ( {} ) } ).notes.length, 1 );
} );
