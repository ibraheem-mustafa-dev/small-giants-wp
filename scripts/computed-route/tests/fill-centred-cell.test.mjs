// A repeated item a draft centres in its grid column (flex, justify-content: center), on a block with no setting for the item's
// own justify-content (lib/fill-centred-line.mjs::centredCellWidths).
import test from 'node:test';
import assert from 'node:assert/strict';
import { centredCellWidths } from '../lib/fill-centred-line.mjs';

const BADGE = ( n ) => ( { id: `b${ n }`, slot: `.sgs-trust-bar__badge:nth-of-type(${ n })` } );
const rec = { targets: [ { id: 'root', slot: '' }, { id: 'inner', slot: '.sgs-container__inner' }, BADGE( 1 ), BADGE( 2 ) ] };
const draft = { 375: 'center', 1440: 'center' };

const readsOf = ( over = {} ) => {
	const at = ( display, justify, more = {} ) => ( { styles: { display, 'justify-content': justify, ...more } } );
	return { widths: {
		375: { root: at( 'block', 'normal' ), inner: at( 'flex', 'normal' ), b1: at( 'inline-flex', 'center' ), b2: at( 'inline-flex', 'center' ) },
		1440: { root: at( 'block', 'normal' ), inner: at( 'grid', 'normal' ), b1: at( 'flex', 'center' ), b2: at( 'flex', 'center' ), ...over },
	} };
};

test( 'every copy centred in a grid column is the grid\'s justify-items at the widths the box is a grid', () => {
	assert.deepEqual( centredCellWidths( { reads: readsOf(), rec, target: BADGE( 1 ), draft } ), { slot: '.sgs-container__inner', widths: [ 1440 ] } );
} );

test( 'not where one copy is not centred, or an item paints a box of its own, or no box is a grid', () => {
	const flex = ( more ) => ( { styles: { display: 'flex', ...more } } );
	assert.equal( centredCellWidths( { reads: readsOf( { b2: flex( { 'justify-content': 'normal' } ) } ), rec, target: BADGE( 1 ), draft } ), null );
	assert.equal( centredCellWidths( { reads: readsOf( { b2: flex( { 'justify-content': 'center', 'background-color': 'rgb(255, 0, 0)' } ) } ), rec, target: BADGE( 1 ), draft } ), null );
	assert.equal( centredCellWidths( { reads: readsOf( { b1: flex( { 'justify-content': 'center', 'border-top-width': '2px' } ) } ), rec, target: BADGE( 1 ), draft } ), null );
	assert.equal( centredCellWidths( { reads: readsOf( { inner: flex( {} ) } ), rec, target: BADGE( 1 ), draft } ), null );
	assert.equal( centredCellWidths( { reads: readsOf(), rec, target: { id: 'root', slot: '' }, draft } ), null );
} );
