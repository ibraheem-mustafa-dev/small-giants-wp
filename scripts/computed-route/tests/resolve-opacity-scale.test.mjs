// An opacity setting is written on its own scale: an overlay's and a media atom's hold 0 to 100, a scrim's 0 to 1. The draft's
// computed opacity is 0 to 1, so writing it as it stands into a percentage setting draws the layer at a hundredth of its strength.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolve } from '../lib/resolve.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const every = ( v ) => ( { 375: v, 768: v, 1440: v } );
const ask = ( block, attr, slot, value ) => resolve(
	{ block, slot, prop: 'opacity', perWidth: every( value ), siblings: {} },
	{ db, snapshot: null, calibration: { settings: { [ attr ]: { slot, slots: [ slot ], property: 'opacity', leaves: 'number' } } } }
).writes?.[ 0 ]?.value;

test( 'MUST FAIL: a drawn overlay keeps its strength in the 0 to 100 setting, from a default or from the media atom', () => {
	assert.deepEqual( ask( 'sgs/hero', 'backgroundOverlayOpacity', '.sgs-bg-overlay', '1' ), { desktop: 100, tablet: 100, mobile: 100 } );
	assert.deepEqual( ask( 'sgs/container', 'backgroundOverlayOpacity', '.sgs-bg-overlay', '0.35' ), { desktop: 35, tablet: 35, mobile: 35 } );
	assert.deepEqual( ask( 'sgs/nav-drawer', 'backgroundOverlayOpacity', '.sgs-bg-overlay', '0.5' ), { desktop: 50, tablet: 50, mobile: 50 } );
} );

test( 'a setting on the 0 to 1 scale is written as drawn (negative control)', () => {
	assert.deepEqual( ask( 'sgs/cart', 'scrimOpacity', '.sgs-cart__scrim', '0.45' ), { desktop: 0.45, tablet: 0.45, mobile: 0.45 } );
} );
