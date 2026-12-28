// Solve keeps a column list the block states where it already lays out the draft's tracks (lib/normalise.mjs::keepsStatedTracks).
import test from 'node:test';
import assert from 'node:assert/strict';
import { keepsStatedTracks } from '../lib/normalise.mjs';

const each = ( v ) => ( { mobile: v, tablet: v, desktop: v } );

test( 'a fixed column the list states is kept while the free column is off by the gap', () => {
	assert.equal( keepsStatedTracks( each( '36px 1fr' ), { 375: '36px 221px', 768: '36px 600px', 1440: '36px 446px' }, [ '375', '768', '1440' ] ), true );
} );

test( 'a content-sized column is kept when only the content in it differs', () => {
	const saved = { mobile: '1fr', tablet: '1fr auto', desktop: '1fr auto' };
	assert.equal( keepsStatedTracks( saved, { 375: '335px', 768: '457.141px 222.859px', 1440: '993.141px 222.859px' }, [ '768', '1440' ] ), true );
} );

test( 'an auto-fit list is kept, whatever count the draft shows at a width', () => {
	const saved = 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))';
	assert.equal( keepsStatedTracks( saved, { 375: '335px', 820: '232px 232px 232px', 1440: '243.281px 243.281px' }, [ '820' ] ), true );
} );

test( 'shares alone state nothing: Solve still writes them', () => {
	assert.equal( keepsStatedTracks( each( 'repeat(2, minmax(0, 1fr))' ), { 1440: '600px 300px' }, [ '1440' ] ), false );
	assert.equal( keepsStatedTracks( each( 'minmax(0, 2fr) minmax(0, 1fr)' ), { 1440: '500px 500px' }, [ '1440' ] ), false );
	assert.equal( keepsStatedTracks( undefined, { 1440: '36px 400px' }, [ '1440' ] ), false );
} );

test( 'a stated list the draft does not lay out is rewritten', () => {
	assert.equal( keepsStatedTracks( each( '36px 1fr' ), { 1440: '48px 400px' }, [ '1440' ] ), false );
	assert.equal( keepsStatedTracks( each( '36px 1fr' ), { 1440: '36px 200px 200px' }, [ '1440' ] ), false );
} );
