// A border colour is settled as already shown only where the block paints that colour there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { borderColourShown } from '../lib/fill-part-css.mjs';

const snapshot = { palette: [ { slug: 'border', colour: { r: 230, g: 225, b: 218, a: 1 } } ], spacing: [], fontSizes: [], fontFamilies: [] };
const own = { 'border-bottom': '1px solid var(--wp--preset--color--border, currentColor)' };
const link = ( colour ) => borderColourShown( { calibration: { elements: {} }, sel: '.sgs-buybox__picker-label-link', cls: 'sgs-buybox__picker-label-link', own, values: { 1440: colour }, snapshot } );
const bar = ( colour ) => borderColourShown( {
	calibration: { pathClasses: { '.bar > button': [ 'buy' ], '.col > button': [ 'buy' ] }, elements: { '.bar > button': { 1440: { 'border-top-color': 'rgb(58, 42, 34)' } }, '.col > button': { 1440: { 'border-top-color': 'rgb(1, 1, 1)' } } } },
	sel: '.bar .buy', cls: 'buy', own: { border: '0' }, values: { 1440: colour }, snapshot,
} );

test( 'a line the stylesheet paints in another colour is written', () => assert.equal( link( '#C9C2B8' ), false ) );
test( 'a line the stylesheet already paints in that colour is not', () => assert.equal( link( '#E6E1DA' ), true ) );
test( 'the colour calibration measured on that box decides', () => {
	assert.equal( bar( '#3A2A22' ), true );
	assert.equal( bar( '#C9C2B8' ), false );
} );
test( 'a part whose paint is nowhere stated is written', () => assert.equal( borderColourShown( { cls: 'x', sel: '.x', own: {}, values: { 1440: '#C9C2B8' } } ), false ) );
