// lib/media/kind-per-width.mjs: the same file read at two widths is one picture even where one read lacks the natural size (an image that
// has not loaded at one width reports none); another file at a width is still its own tier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindPerWidth } from '../lib/media/index.mjs';

const read = ( src, natural = { w: 500, h: 327 } ) => ( { tag: 'img', src, alt: '', natural } );
const A = 'https://example.test/a.jpg';
const B = 'https://example.test/b.jpg';

test( 'MUST FAIL: a width whose read lacks the natural size of the same file writes no tier of its own', () => {
	const k = kindPerWidth( { 1440: read( A ), 768: read( A ), 375: read( A, null ) } );
	assert.deepEqual( Object.keys( k.source ), [ 'desktop' ] );
	assert.deepEqual( k.source.desktop.width, 500 );
} );

test( 'a size-less read between two sized reads of the file stays one picture all the way down', () => {
	const k = kindPerWidth( { 1440: read( A ), 768: read( A, null ), 375: read( A ) } );
	assert.deepEqual( Object.keys( k.source ), [ 'desktop' ] );
} );

test( 'NEGATIVE CONTROL: another file at 375 still writes its mobile tier, sized or not', () => {
	assert.deepEqual( Object.keys( kindPerWidth( { 1440: read( A ), 768: read( A ), 375: read( B, null ) } ).source ), [ 'desktop', 'mobile' ] );
	assert.deepEqual( Object.keys( kindPerWidth( { 1440: read( A ), 768: read( A ), 375: read( B ) } ).source ), [ 'desktop', 'mobile' ] );
} );

test( 'NEGATIVE CONTROL: two different sizes of the same file are two tiers; a picture hidden at 375 is still none', () => {
	assert.deepEqual( Object.keys( kindPerWidth( { 1440: read( A ), 768: read( A ), 375: read( A, { w: 250, h: 163 } ) } ).source ), [ 'desktop', 'mobile' ] );
	assert.deepEqual( kindPerWidth( { 1440: read( A ), 768: read( A ), 375: null } ).source.mobile, { kind: 'none' } );
} );

test( 'a first read with no natural size writes its tier without one, and a later sized read of the file is the same picture', () => {
	const k = kindPerWidth( { 1440: read( A, null ), 768: read( A ), 375: read( A ) } );
	assert.deepEqual( Object.keys( k.source ), [ 'desktop' ] );
	assert.equal( 'width' in k.source.desktop, false );
} );

test( 'a size-less read keeps the size of the picture it stands for, so a later different size is still its own tier', () => {
	const k = kindPerWidth( { 1440: read( A ), 768: read( A, null ), 375: read( A, { w: 250, h: 163 } ) } );
	assert.deepEqual( Object.keys( k.source ), [ 'desktop', 'mobile' ] );
} );
