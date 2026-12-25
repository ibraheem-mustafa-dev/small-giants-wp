// F-143: a lone header label the draft words differently by width ("Secure" on a phone, "Secure checkout" above it) is one
// trust-bar item per wording, each shown at its own widths (lib/skeleton-rules.mjs, rules.headerStripBar.loneLabel), and
// the bar still counts as holding one badge (lib/fill-equivalents.mjs::soleChild).
import test from 'node:test';
import assert from 'node:assert/strict';
import { soleChild } from '../lib/fill-equivalents.mjs';

test( 'wordings of one label are a sole child', () => {
	const items = [ { label: 'Secure checkout' }, { label: 'Secure' } ];
	assert.equal( soleChild( 0, { items }, { 1: [ 768, 1440 ], 2: [ 375 ] } ), true );
} );

test( 'two labels that show at the same width are not', () => {
	const items = [ { label: 'a' }, { label: 'b' } ];
	assert.equal( soleChild( 0, { items } ), false );
	assert.equal( soleChild( 0, { items }, { 1: [ 768, 1440 ] } ), false );
	assert.equal( soleChild( 0, { items: [ ...items, { label: 'c' } ] }, { 1: [ 768, 1440 ], 2: [ 375 ] } ), false );
	assert.equal( soleChild( 0, { items }, { 1: [ 375, 1440 ], 2: [ 375 ] } ), false );
} );
