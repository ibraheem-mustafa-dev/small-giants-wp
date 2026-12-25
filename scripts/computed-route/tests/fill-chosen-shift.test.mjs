// The look a chosen thumbnail takes is read from the draft's chosen element: how far it moves and how much it grows.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { openDb } from '../lib/db.mjs';
import { buildLook } from '../lib/fill-part-look.mjs';

const db = openDb();
const rows = db.prepare( "SELECT * FROM block_attributes WHERE block_slug = 'sgs/buybox' AND attr_name LIKE 'thumbSelected%'" ).all().map( ( r ) => ( { ...r } ) );
const group = Object.values( JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ), 'utf8' ) ).groups ).find( ( g ) => g.parts?.[ 'gallery-thumb-chosen' ] );
const thumb = ( styles ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, [ { key: 'button:0', tag: 'button', box: { w: 88, h: 88 }, text: '', styles } ] ] ) );
const look = ( chosen, names = rows.map( ( r ) => r.attr_name ) ) => Object.fromEntries( buildLook( {
	block: 'sgs/buybox', rows: rows.filter( ( r ) => names.includes( r.attr_name ) ), names: rows.map( ( r ) => r.attr_name ), locators: group,
	reads: { 'gallery-thumb': thumb( { transform: 'none' } ), 'gallery-thumb-chosen': thumb( chosen ) },
	// (a resolver that holds every setting and places none: what reaches it is never written here)
	resolver: { holds: () => true, resolve: () => ( { status: 'equal', writes: [] } ), placement: () => ( { slots: [] } ), paintsOwn: () => false, switchedOffBy: () => [], cal: { settings: {} } },
} ).writes.map( ( w ) => [ w.attr, w.value ] ) );

test( 'MUST FAIL: a picked thumbnail the draft does not scale is written at 100, over the block\'s own growth', () => {
	assert.equal( look( { transform: 'none' }, [ 'thumbSelectedScale' ] ).thumbSelectedScale, 100 );
	assert.equal( look( { transform: 'matrix(1, 0, 0, 1, -2, -2)' }, [ 'thumbSelectedScale' ] ).thumbSelectedScale, 100 );
} );

test( 'a picked thumbnail the draft scales is written at its percentage', () => {
	assert.equal( look( { transform: 'matrix(1.1, 0, 0, 1.1, 0, 0)' }, [ 'thumbSelectedScale' ] ).thumbSelectedScale, 110 );
	assert.equal( look( { transform: 'none', scale: '1.2' }, [ 'thumbSelectedScale' ] ).thumbSelectedScale, 120 );
} );

test( 'a picked thumbnail the draft turns has no percentage (negative control)', () => {
	assert.equal( look( { transform: 'matrix(0.99, 0.1, -0.1, 0.99, 0, 0)' }, [ 'thumbSelectedScale' ] ).thumbSelectedScale, undefined );
} );

test( 'MUST FAIL: a picked thumbnail\'s move down is written on its own setting', () => {
	assert.equal( look( { transform: 'matrix(1, 0, 0, 1, 0, -2)' }, [ 'thumbSelectedOffsetY' ] ).thumbSelectedOffsetY, '-2px' );
} );

test( 'a picked thumbnail that does not move gets no offset (negative control)', () => {
	assert.deepEqual( look( { transform: 'none' }, [ 'thumbSelectedOffsetX', 'thumbSelectedOffsetY' ] ), {} );
} );
