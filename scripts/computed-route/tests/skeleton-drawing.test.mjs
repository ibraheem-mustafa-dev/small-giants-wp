// A drawing the draft names as a picture is content (lib/skeleton-model.mjs::isDrawing, sgs/media's inline SVG); an icon and a
// control's own glyph stay parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { drawnMarkup } from '../lib/media/write.mjs';

const shown = { 1440: true, 768: true, 375: true };
const at = ( w, h ) => ( { 1440: { w, h }, 768: { w, h }, 375: { w, h } } );
const el = ( key, parentKey, tag, attrs = {}, box = at( 800, 400 ) ) => ( { key, parentKey, depth: parentKey ? 1 : 0, tag, attrs, box, visible: shown } );
const named = { role: 'img', 'aria-label': 'Side view with the length marked' };

test( 'a large named svg is a block of its own, and what it holds are its parts', () => {
	const m = inventoryModel( { elements: [ el( 'a', null, 'div' ), el( 'b', 'a', 'svg', named, at( 648, 219 ) ), el( 'c', 'b', 'path' ) ] } );
	assert.equal( m.isPart( m.byKey.b ), false );
	assert.equal( m.isPart( m.byKey.c ), true );
	assert.deepEqual( m.blockKids( m.byKey.a ).map( ( e ) => e.key ), [ 'b' ] );
} );

test( 'an icon, an unnamed svg and a control\'s drawing stay parts', () => {
	const m = inventoryModel( { elements: [
		el( 'a', null, 'div' ),
		el( 'icon', 'a', 'svg', named, at( 24, 24 ) ),
		el( 'plain', 'a', 'svg', {}, at( 648, 219 ) ),
		el( 'link', 'a', 'a' ),
		el( 'linked', 'link', 'svg', named, at( 300, 300 ) ),
		el( 'press', 'a', 'div', { role: 'button' } ),
		el( 'pressed', 'press', 'svg', named, at( 300, 300 ) ),
	] } );
	for ( const k of [ 'icon', 'plain', 'linked', 'pressed' ] ) {
		assert.equal( m.isPart( m.byKey[ k ] ), true, k );
	}
} );

test( 'the drawing is saved without the draft\'s stamps and without an inline size', () => {
	const read = '<svg xmlns="http://www.w3.org/2000/svg" data-dc-tpl="4" viewBox="0 0 2 1" style="width: 100%; height: auto; display: block;"><path data-dc-tpl="5" d="M0 0h2" stroke="#141414"/></svg>';
	assert.equal( drawnMarkup( read ), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><path d="M0 0h2" stroke="#141414"/></svg>' );
	assert.equal( drawnMarkup( '<svg style="color: red; width: 40px"/>' ), '<svg style="color: red;"/>' );
} );
