// A part of a block whose child blocks have no draft element reads the look of the words it holds (lib/fill-read.mjs::jobsFor,
// ::hasDrawnBlock, Spec 48 FR-48-62): the basket button keeps its own word when the gift note, which the draft draws in the panel, is
// placed inside the basket block. A child the draft draws keeps its words to itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasDrawnBlock, jobsFor } from '../lib/fill-read.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';

const basket = ( innerBlocks ) => skeletonNodes( [ { name: 'sgs/cart', draftRef: '.basket', draftSlots: { '.sgs-cart__trigger': '.basket button' }, attributes: {}, innerBlocks } ] );
const own = ( nodes, slot ) => jobsFor( nodes ).find( ( j ) => 0 === j.owner && slot === j.slot ).own;
const UNDRAWN = { name: 'sgs/gift-order', attributes: {}, innerBlocks: [] };

test( 'MUST FAIL WITHOUT THE RULE: a part reads its words the same with a child that has no draft element as with none', () => {
	assert.equal( own( basket( [] ), '.sgs-cart__trigger' ), false );
	assert.equal( own( basket( [ UNDRAWN ] ), '.sgs-cart__trigger' ), false );
} );

test( 'negative control: a child the draft draws, itself or through a wrapper of its own, keeps its words from the part', () => {
	const drawn = { name: 'sgs/text', draftRef: '.basket p', attributes: {} };
	assert.equal( own( basket( [ drawn ] ), '.sgs-cart__trigger' ), true );
	assert.equal( own( basket( [ { name: 'sgs/container', attributes: {}, innerBlocks: [ drawn ] } ] ), '.sgs-cart__trigger' ), true );
} );

test( 'the root of a block that holds blocks reads its own look whatever they are, and a child outside the list counts as drawn', () => {
	const plain = skeletonNodes( [ { name: 'sgs/container', draftRef: '.box', attributes: {}, innerBlocks: [ UNDRAWN ] } ] );
	assert.equal( own( plain, '' ), true );
	assert.equal( hasDrawnBlock( [], { children: [ 4 ] } ), true );
} );
