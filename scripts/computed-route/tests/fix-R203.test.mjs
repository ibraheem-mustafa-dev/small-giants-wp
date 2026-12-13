// Fix card R203 (Mama's headings paint negative letter-spacing where the draft says normal): Fill's baseline for an inherited property
// on a heading whose `level` is unset must be the theme's heading element style (the snapshot's h2 letter-spacing -0.015em), ahead of
// the parent. lib/fill-resolve-state.mjs::tagOf reads the tag from `cal.elements[''][_tag]`, but the calibration record keeps `_tag`
// per width (`cal.elements[''][1440]._tag`, as lib/fill-derived-slots.mjs::elementTag reads it), so the tag is unknown, the theme step
// owns nothing, and the row is judged equal against the parent's 'normal' (the theme step then answers its initial 'normal').
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { baselineSourceFn } from '../lib/fill-resolve-state.mjs';
import { pageBaseline } from '../lib/fill-page.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const RAW = { settings: {}, styles: { typography: { fontSize: '16px' }, elements: { h2: { typography: { letterSpacing: '-0.015em', fontSize: '32px' } }, h1: { typography: { letterSpacing: '-0.025em' } } } } };
const paint = ( extra = {} ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'font-size': '32px', 'letter-spacing': 'normal', _tag: 'H2', ...extra } ] ) );
const cal = { block: 'sgs/heading', elements: { '': paint() }, settings: {}, discovered: {} };
const stubFor = ( attributes ) => ( {
	page: ( tag ) => pageBaseline( RAW, tag ),
	flat: [ { attributes } ], nodes: [ { index: 0, parent: null, name: 'sgs/heading' } ], db, fixtures: null,
} );
const ask = ( attributes ) => {
	const st = stubFor( attributes );
	return baselineSourceFn( st, st.nodes[ 0 ], cal, 'letter-spacing', () => 32 )( '', 1440 );
};

test( 'a heading with its level unset takes the theme heading element style as its letter-spacing baseline', () => {
	const r = ask( {} );
	assert.equal( r.source + ':' + r.value, 'theme:-0.48px', `baseline ${ JSON.stringify( r ) }` );
} );

test( 'control: a heading with its level set (h1) already takes the theme element style', () => {
	assert.equal( ask( { level: 'h1' } ).value, '-0.8px' );
} );
