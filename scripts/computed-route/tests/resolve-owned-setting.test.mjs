// A setting a content writer decided from the draft (lib/fill-prop.mjs::OWNED: the media writer's Height, an icon's source) is
// no answer of the property route: the resolver's main path, not only its discovered path, leaves it as decided. On Mama's shop
// (2026-12-01) the media writer wrote the gift photo's Height "fill" (Match its space) and the property route then answered the
// draft's `height: 100%` with sgs/media `height` { desktop: '100%' } over it, so the clone's <img> took the file's height (a 754px
// card for the draft's 204px). Run on the real framework DB with sgs/media's height setting on its element.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { resolve, ownedClash } from '../lib/resolve.mjs';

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

// The guard judges a write by what lib/tree.mjs::setAttr leaves on the node: a deep write merges at every level, a value equal to
// the decided one is no clash whatever its key order, and a discovered answer carries its value as text ('true' for true).
test( 'MUST PASS: a write that leaves an owned setting as decided is no clash (nested deep write, key order, text form)', () => {
	const pad = { desktop: { top: '10px', right: '20px', bottom: '10px', left: '20px' } };
	assert.equal( ownedClash( { padding: pad }, [ { attr: 'padding', merge: 'deep', value: { desktop: { top: '10px' } } } ] ), null, 'a nested deep write of a decided side' );
	assert.equal( ownedClash( { minHeight: { mobile: '150px', desktop: '200px' } }, [ { attr: 'minHeight', merge: 'replace', value: { desktop: '200px', mobile: '150px' } } ] ), null, 'the same tiers in another order' );
	assert.equal( ownedClash( { showBadge: true, columns: 3 }, [ { attr: 'showBadge', merge: 'replace', value: 'true' }, { attr: 'columns', merge: 'replace', value: '3' } ] ), null, 'a discovered answer holds its value as text' );
} );

test( 'MUST FAIL: a write that changes a decided leaf, adds a tier the decision did not hold, or replaces the value is a clash', () => {
	const pad = { desktop: { top: '10px', right: '20px', bottom: '10px', left: '20px' } };
	assert.equal( ownedClash( { padding: pad }, [ { attr: 'padding', merge: 'deep', value: { desktop: { top: '12px' } } } ] )?.attr, 'padding' );
	assert.equal( ownedClash( { height: { desktop: 'fill' } }, [ { attr: 'height', merge: 'deep', value: { tablet: '100%' } } ] )?.attr, 'height', 'a narrower tier overrides the decided value there' );
	assert.equal( ownedClash( { showBadge: true }, [ { attr: 'showBadge', merge: 'replace', value: 'false' } ] )?.attr, 'showBadge' );
	assert.equal( ownedClash( { minHeight: { desktop: '200px', mobile: '150px' } }, [ { attr: 'minHeight', merge: 'replace', value: { desktop: '200px' } } ] )?.attr, 'minHeight', 'a replace write drops a decided tier' );
	assert.equal( ownedClash( { height: { desktop: 'fill' } }, [ { attr: 'width', merge: 'replace', value: '100%' } ] ), null, 'a setting nobody owns' );
} );

test( 'a refused answer carries the code `owned`, so a report tells it from a missing setting', () => {
	const r = resolve( input( { height: { desktop: 'fill' } } ), { db, snapshot, calibration } );
	assert.equal( r.code, 'owned', JSON.stringify( r ) );
} );
