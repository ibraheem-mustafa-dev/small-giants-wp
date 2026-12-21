// A read that equals the draft on the element it is read on is asked of the next slot that differs (lib/fill-prop.mjs::resolveOne), and that
// slot can belong to a setting of a part the draft element is no part of: Eye Care's header menu button reads its text colour #141414 (taken
// from its bars, lib/fill-colour-echo.mjs), the same colour the button inherits, and the next slot that differs is the menu link, whose colour
// setting (itemColour) the pairing rule refuses. lib/fill-part-pairing.mjs::reaskWithoutRefused asks the read again of the slots left once each
// refused setting's part is gone, until a setting that is paired answers or the read is equal. It used to ask again from the full list every
// time, and left a refused setting's reached slots (the link's text, where the setting resolved) in it, so the same refusal came back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reaskWithoutRefused, slotsWithoutRefused } from '../lib/fill-part-pairing.mjs';

const P = '.sgs-nav-bar-menu__';
const BURGER = `${ P }toggle-wrap > ${ P }burger`;
const BURGER_ICON = `${ BURGER } > ${ P }burger-icon`;
const LINK = `${ P }bar > ${ P }item:nth-of-type(1) > ${ P }link`;
const LINK_TEXT = `${ LINK } > ${ P }link-text`;
const SUBLINK = `${ P }bar > ${ P }item:nth-of-type(2) > ${ P }sublink`;
const cal = {
	settings: {
		burgerColour: { slot: BURGER, slots: [ BURGER ], reaches: [ BURGER, BURGER_ICON ] },
		itemColour: { slot: LINK, slots: [ LINK ], reaches: [ LINK, LINK_TEXT ] },
		subitemColour: { slot: SUBLINK, slots: [ SUBLINK ], reaches: [ SUBLINK ] },
	},
};
const slots = [ BURGER, BURGER_ICON, LINK_TEXT, LINK, SUBLINK ];
const refusedUnlessBurger = ( w ) => 'burgerColour' !== w.attr;

// A resolver that answers the first slot of the list that a setting paints or reaches, and `equal` when none is left.
const answers = { [ LINK_TEXT ]: 'itemColour', [ LINK ]: 'itemColour', [ SUBLINK ]: 'subitemColour' };
const ask = ( list ) => {
	const slot = list.find( ( s ) => answers[ s ] );
	return slot ? { status: 'written', slot, writes: [ { attr: answers[ slot ] } ] } : { status: 'equal', slot: list[ 0 ] };
};
const first = { status: 'written', slot: LINK_TEXT, writes: [ { attr: 'itemColour' } ] };
const reask = ( extra = {} ) => reaskWithoutRefused( { res: first, slots, cal, refuses: refusedUnlessBurger, ask, ...extra } );

test( 'MUST FAIL: the slots a refused setting only reaches are left out with the ones it paints', () => {
	assert.deepEqual( slotsWithoutRefused( { slots, writes: first.writes, cal, refuses: refusedUnlessBurger } ), [ BURGER, BURGER_ICON, SUBLINK ] );
} );

test( 'MUST FAIL: the slot a refused answer came from is left out even when calibration names no reach for it', () => {
	const bare = { settings: { ...cal.settings, itemColour: { slot: LINK, slots: [ LINK ] } } };
	assert.deepEqual( slotsWithoutRefused( { slots, writes: first.writes, at: LINK_TEXT, cal: bare, refuses: refusedUnlessBurger } ), [ BURGER, BURGER_ICON, SUBLINK ] );
	assert.deepEqual( slotsWithoutRefused( { slots, writes: first.writes, cal: bare, refuses: refusedUnlessBurger } ), [ BURGER, BURGER_ICON, LINK_TEXT, SUBLINK ], 'without it the slot stays' );
} );

test( 'MUST FAIL: a read is asked again until no refused setting answers, and ends equal when every part left is refused', () => {
	assert.deepEqual( reask(), { status: 'equal', slot: BURGER }, 'the menu link, then the sub-menu link, are refused in turn' );
} );

test( 'MUST FAIL: a refused answer\'s slot is left out of the next asking, so a setting with no reaches is not answered twice', () => {
	const bare = { settings: { ...cal.settings, itemColour: { slot: LINK, slots: [ LINK ] } } };
	assert.deepEqual( reask( { cal: bare } ), { status: 'equal', slot: BURGER } );
} );

test( 'a setting the pairing rule does not refuse ends the asking', () => {
	assert.deepEqual( reask( { refuses: ( w ) => 'itemColour' === w.attr } ), { status: 'written', slot: SUBLINK, writes: [ { attr: 'subitemColour' } ] } );
} );

test( 'negative controls: an answer that is not refused, a gap, or a read that is not a write is returned as it is', () => {
	assert.equal( reask( { refuses: () => false } ), first, 'nothing refused' );
	assert.equal( reask( { ask: () => ( { status: 'gap', gap: 'no-setting' } ) } ), first, 'a gap keeps the refused answer' );
	const equal = { status: 'equal', slot: BURGER };
	assert.equal( reaskWithoutRefused( { res: equal, slots, cal, refuses: () => true, ask } ), equal, 'an equal read is never asked again' );
	assert.equal( slotsWithoutRefused( { slots: [ LINK, BURGER ], writes: first.writes, at: LINK, cal, refuses: refusedUnlessBurger } ), null, 'the element\'s own slot stays, so nothing is left to ask' );
} );

test( 'a slot another setting of the block paints is kept when a refused setting only reaches it', () => {
	const owned = { settings: { ...cal.settings, linkTextWeight: { slot: LINK_TEXT, slots: [ LINK_TEXT ] } } };
	assert.deepEqual( slotsWithoutRefused( { slots, writes: first.writes, cal: owned, refuses: refusedUnlessBurger } ), [ BURGER, BURGER_ICON, LINK_TEXT, SUBLINK ] );
} );
