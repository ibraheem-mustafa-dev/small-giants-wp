// A setting a content writer decided from the draft (lib/fill-prop.mjs::OWNED: the media writer's Height, an icon's source) is
// no answer of the property route: the resolver's main path, not only its discovered path, leaves it as decided. On Mama's shop
// (2026-12-01) the media writer wrote the gift photo's Height "fill" (Match its space) and the property route then answered the
// draft's `height: 100%` with sgs/media `height` { desktop: '100%' } over it, so the clone's <img> took the file's height (a 754px
// card for the draft's 204px). Run on the real framework DB with sgs/media's height setting on its element.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve } from '../lib/resolve.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const calibration = { settings: { height: { slot: '.sgs-media-el', property: 'height' } } };
const input = ( owned ) => ( { block: 'sgs/media', slot: '.sgs-media-el', prop: 'height', perWidth: { 375: '100%', 768: '100%', 1440: '100%' }, ...( owned ? { owned } : {} ) } );

test( 'MUST FAIL: the draft height 100% never overwrites the Height the media writer decided (Match its space)', () => {
	const r = resolve( input( { height: { desktop: 'fill' }, minHeight: { desktop: '200px' } } ), { db, snapshot, calibration } );
	assert.ok( ! ( r.writes || [] ).some( ( w ) => 'height' === w.attr ), JSON.stringify( r ) );
	assert.ok( r.gap, 'the draft value no other setting holds is a named gap' );
} );

test( 'negative control: with nothing owned the same draft height is written to the height setting', () => {
	const r = resolve( input( null ), { db, snapshot, calibration } );
	assert.deepEqual( ( r.writes || [] ).map( ( w ) => w.attr ), [ 'height' ] );
	// A setting owned under another name leaves height answerable.
	assert.deepEqual( ( resolve( input( { iconSource: 'custom' } ), { db, snapshot, calibration } ).writes || [] ).map( ( w ) => w.attr ), [ 'height' ] );
} );
