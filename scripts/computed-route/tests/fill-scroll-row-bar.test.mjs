// A sideways row whose scrollbar the draft hides takes that in the block's Custom CSS, on the element that slides
// (lib/fill-scroll-row.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollRow } from '../lib/fill-scroll-row.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const ROW = { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'nowrap', 'overflow-x': 'auto', 'scroll-snap-type': 'x mandatory', 'scrollbar-width': 'none' };
const STILL = { display: 'grid', 'grid-auto-flow': 'row', 'overflow-x': 'visible', 'scrollbar-width': 'none' };
const run = ( block, by, { slot = '', attributes = {} } = {} ) => {
	const flat = [ { name: block, attributes, innerBlocks: [] } ];
	const rec = { index: 0, name: block, targets: [ { id: 't', slot } ], children: [] };
	const unmapped = [ { node: 'cr-ref-x-1', block, slot, property: 'scrollbar-width', value: 'none' } ];
	const st = { db, flat, nodes: [ rec ], reads: { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { t: by( w ) } ] ) ) }, out: { writes: [], unmapped, settled: [] } };
	scrollRow( st, rec, 'cr-ref-x-1', {} );
	return { css: flat[ 0 ].attributes.sgsCustomCss ?? '', left: st.out.unmapped.length };
};
const snap = ( styles, extra = {} ) => () => ( { styles, ...extra } );

test( 'MUST FAIL: a row that slides at every width gets the rule on the element that slides, and no rule is left for the outer box', () => {
	const out = run( 'sgs/timeline', snap( ROW ) );
	assert.equal( out.css, '& .sgs-timeline__list { scrollbar-width: none; } & .sgs-timeline__list::-webkit-scrollbar { display: none; }' );
	assert.equal( out.left, 0 );
} );

test( 'MUST FAIL: a row that slides on phones only is answered for phones only, on the switched-on container\'s own row', () => {
	const out = run( 'sgs/container', ( w ) => ( { styles: 375 === w ? ROW : STILL } ), { attributes: { scrollSideways: { mobile: 'on' } } } );
	assert.equal( out.css, '@media (max-width: 767px) { & > .sgs-container__inner { scrollbar-width: none; } & > .sgs-container__inner::-webkit-scrollbar { display: none; } }' );
} );

test( 'MUST FAIL: a bar hidden by the engine\'s own part counts as hidden', () => {
	assert.match( run( 'sgs/timeline', snap( { ...ROW, 'scrollbar-width': 'auto' }, { barHidden: true } ) ).css, /scrollbar-width: none/ );
} );

test( 'a row whose bar the draft shows, a box that does not slide, a container whose row is off and a block with a scrollbar setting get no rule', () => {
	assert.equal( run( 'sgs/timeline', snap( { ...ROW, 'scrollbar-width': 'auto' } ) ).css, '' );
	assert.equal( run( 'sgs/timeline', snap( STILL ) ).css, '' );
	assert.equal( run( 'sgs/container', snap( ROW ) ).css, '' );
	assert.equal( run( 'sgs/gallery', snap( ROW ) ).css, '' );
	// A vertical list that scrolls, with its bar hidden.
	assert.equal( run( 'sgs/timeline', snap( { display: 'block', 'overflow-x': 'auto', 'overflow-y': 'auto', 'scrollbar-width': 'none' } ) ).css, '' );
} );
