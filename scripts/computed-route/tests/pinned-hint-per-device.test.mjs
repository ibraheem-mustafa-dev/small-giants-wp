// A pinned timeline's hint is words per device (panelHint { desktop, tablet, mobile }). The Indus Our Story draft prints "Scroll to explore" in the
// pinned row (drawn at 1440 only) and "Swipe through our story" beside its swipe strip (drawn at 768 and 375): the clone writes desktop
// "Scroll to explore" and tablet "Swipe through our story", and mobile only where it differs from tablet (2026-12-13). Pure functions over the saved
// inventory slice (tests/fixtures/fix-R067, the real draft's Our Story section). Mutation list: tests/pinned-hint-per-device.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { hintIcon, hintWords, stripElements, stripHints } from '../lib/skeleton-pinned-track.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const m = inventoryModel( JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R067', 'indus-story-heritage.inventory.json' ), 'utf8' ) ) );
const at = ( tpl ) => m.byKey[ `Root/${ tpl }#0` ];
const tplOf = ( x ) => x?.tpl ? `Root/${ x.tpl }#0` : null;
// The pinned stage (437, drawn at 1440 only), its row's hint (443), the swipe prompt (454) and the swipe strip (456), both drawn at 375 and 768.
const panel = { track: at( 437 ), pieces: { hint: at( 443 ) } };
const strips = stripElements( { pin: { strips: [ 'Root/456#0' ] }, m, tplOf } );

test( 'the Indus draft: the swipe prompt is found beside the strip, and only it', () => {
	assert.deepEqual( strips.map( ( x ) => x.key ), [ 'Root/456#0' ] );
	assert.deepEqual( stripHints( { panel, strips, own: m.shownAt( at( 437 ) ), m } ).map( ( x ) => x.key ), [ 'Root/454#0' ] );
	assert.deepEqual( [ 375, 768 ], m.shownAt( at( 454 ) ), 'the prompt is drawn where the strip is' );
	assert.deepEqual( [ 1440 ], m.shownAt( at( 443 ) ), 'the pinned hint is drawn at 1440 only' );
} );

test( 'MUST FAIL: the Indus hint is "Scroll to explore" for desktop and "Swipe through our story" for tablet, mobile taking tablet\'s', () => {
	const prompts = stripHints( { panel, strips, own: m.shownAt( at( 437 ) ), m } );
	const read = hintWords( { hint: at( 443 ), prompts, m } );
	assert.deepEqual( read.words, { desktop: 'Scroll to explore', tablet: 'Swipe through our story' } );
	assert.deepEqual( read.notes, [] );
} );

test( 'negative controls: no prompt leaves the pinned hint alone; no hint reads nothing; a prompt drawn at 375 only is the mobile words', () => {
	assert.deepEqual( hintWords( { hint: at( 443 ), prompts: [], m } ).words, { desktop: 'Scroll to explore' } );
	assert.deepEqual( hintWords( { hint: null, prompts: [ at( 454 ) ], m } ).words, {} );
	const phone = { ...at( 454 ), visible: { 375: true, 768: false, 1440: false } };
	const model = { ...m, shownAt: ( x ) => ( x === phone ? [ 375 ] : m.shownAt( x ) ), words: m.words };
	assert.deepEqual( hintWords( { hint: at( 443 ), prompts: [ phone ], m: model } ).words, { desktop: 'Scroll to explore', mobile: 'Swipe through our story' } );
	const same = { ...at( 454 ), words: 'Scroll to explore' };
	assert.deepEqual( hintWords( { hint: at( 443 ), prompts: [ same ], m: { ...m, words: ( x ) => x.words } } ).words, { desktop: 'Scroll to explore' }, 'the same words for a device are not written again' );
} );

test( 'MUST FAIL: the drawing the swipe prompt opens with is its icon; a prompt with no drawing, or one after its words, has none', () => {
	const prompts = stripHints( { panel, strips, own: m.shownAt( at( 437 ) ), m } );
	// The draft's arrow as the inventory records it: a wordless span inside the prompt, its drawing at the start.
	const arrow = { words: '', drawnLead: { svg: '<svg viewBox="0 0 16 16"></svg>', at: 0 } };
	const withKids = ( kids ) => ( { ...m, kids: () => kids } );
	assert.equal( hintIcon( { prompts, m: withKids( [ arrow ] ) } ), '<svg viewBox="0 0 16 16"></svg>' );
	assert.equal( hintIcon( { prompts, m: withKids( [] ) } ), '' );
	assert.equal( hintIcon( { prompts, m: withKids( [ { ...arrow, drawnLead: { ...arrow.drawnLead, at: 4 } } ] ) } ), '' );
	assert.equal( hintIcon( { prompts: [], m } ), '' );
} );
