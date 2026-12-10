// A glyph drawn as a character (an emoji, an arrow) is sized by font-size where a drawing is sized by width and height. The size
// setting paints both on one glyph box; the pieces that let Fill pair a draft character's font-size with it:
// lib/setting-record.mjs::sizesAGlyph (the size setting stays placed on the glyph box, not on every box the size reaches),
// ::partPaths (a part only a paint state draws is found on that state's paths), lib/fill-shared-element.mjs::rootTwinProps (a
// part naming `only` reads just those properties at the node's own element) and lib/resolve.mjs::otherSizeAgrees (the
// element's box width is its shape's, not the glyph's second size).
// Real case, Mama's gift card 2026-12-09 (MM-052): the draft's arrow is 16px, the clone's 32px.
// Run: node tools/run-tests.mjs tests/fill-glyph-text.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { partPaths, sizesAGlyph } from '../lib/setting-record.mjs';
import { rootTwinProps, rootDefersTo } from '../lib/fill-shared-element.mjs';

const GLYPH = '.sgs-icon__shape > .sgs-icon__glyph';
const look = {
	elements: { '': {}, '.sgs-icon__shape': {}, [ GLYPH ]: {}, [ `${ GLYPH } > svg` ]: {} },
	pathClasses: { '': [ 'sgs-icon' ], '.sgs-icon__shape': [ 'sgs-icon__shape' ], [ GLYPH ]: [ 'sgs-icon__glyph', 'sgs-icon__svg' ], [ `${ GLYPH } > svg` ]: [ 'lucide' ] },
	paintStates: { 'text-glyph': { when: { equals: { iconSource: 'emoji' } }, elements: {}, pathClasses: { [ GLYPH ]: [ 'sgs-icon__glyph', 'sgs-icon__emoji' ] } } },
};

test( 'MUST FAIL: a glyph size setting that paints font-size beside a width is a size setting; a font-size alone is not', () => {
	assert.equal( sizesAGlyph( [ 'font-size', 'width' ] ), true );
	assert.equal( sizesAGlyph( [ 'width', 'height' ] ), true );
	assert.equal( sizesAGlyph( [ 'font-size' ] ), false, 'a font-size with no box size is a text size' );
	assert.equal( sizesAGlyph( [ 'font-size', 'color' ] ), false );
	assert.equal( sizesAGlyph( [] ), true );
} );

test( 'MUST FAIL: a part only a paint state draws is found on that state\'s paths; a part the default look draws never reads a state\'s', () => {
	assert.deepEqual( partPaths( 'sgs-icon__emoji', look ), [ GLYPH ] );
	assert.deepEqual( partPaths( 'sgs-icon__svg', look ), [ GLYPH ], 'the default look\'s own class' );
	// Negative controls: a part no look or state draws has no path; a state's class never widens a part the default draws.
	assert.deepEqual( partPaths( 'sgs-icon__dashicon', look ), [] );
	const wider = { ...look, paintStates: { x: { pathClasses: { '.sgs-icon__shape': [ 'sgs-icon__svg' ] } } } };
	assert.deepEqual( partPaths( 'sgs-icon__svg', wider ), [ GLYPH ] );
	assert.deepEqual( partPaths( 'sgs-icon__emoji', { ...look, paintStates: undefined } ), [] );
} );

test( 'MUST FAIL: a part that names `only` reads just those properties at the node\'s own element, with or without parts below it', () => {
	const cal = { settings: { iconSize: { slot: GLYPH, slots: [ GLYPH ], property: 'font-size', properties: [ 'font-size', 'width' ] } } };
	const root = { id: '0:', slot: '', finder: { tpl: 'Root/1#0' } };
	const glyph = { id: `0:${ GLYPH }`, slot: GLYPH, finder: { tpl: 'Root/1#0' }, only: [ 'font-size' ] };
	const rec = { targets: [ root, glyph ] };
	assert.deepEqual( [ ...rootTwinProps( cal, rec, glyph ) ], [ 'font-size' ] );
	// The root defers only what the glyph reads; the element's width stays the root's.
	assert.deepEqual( [ ...rootDefersTo( cal, rec, root ).props ], [ 'font-size' ] );
	// Negative controls: the same part without `only` and with nothing below it is no twin; a part read at another element is none.
	const plain = { ...glyph };
	delete plain.only;
	assert.equal( rootTwinProps( cal, { targets: [ root, plain ] }, plain ), null );
	assert.equal( rootTwinProps( cal, { targets: [ root, { ...glyph, finder: { tpl: 'Root/2#0' } } ] }, { ...glyph, finder: { tpl: 'Root/2#0' } } ), null );
} );
