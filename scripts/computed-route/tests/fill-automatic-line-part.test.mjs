// An Automatic line height sits on a setting's unit companion, and every rule that judges a write knows the setting: a review card
// whose own line is its font's, holding a quote with a stated 1.6, must not hand its line to the quote.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { automaticLine, heldAs } from '../lib/fill-resolve-element.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const QUOTE = '.sgs-testimonial__quote';
const LINK = `${ QUOTE } > a`;
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'font-size': '16px', ...styles } ] ) );
const at = ( slots ) => ( { slot: slots[ 0 ], slots, property: 'line-height', state: null, forms: [ 'unitless' ], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/testimonial',
	elements: { '': paint( { 'line-height': '19px' } ), [ QUOTE ]: paint( { 'line-height': '25.6px' } ), [ LINK ]: paint( { 'line-height': '25.6px' } ) },
	settings: { quoteLineHeight: at( [ QUOTE, LINK ] ) },
	discovered: {},
};
const snap = ( styles ) => ( { styles: { display: 'block', 'font-size': '16px', ...styles }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null } );

function run( root, quote ) {
	const skeleton = [ { name: 'sgs/testimonial', draftRef: 'card', attributes: {}, innerBlocks: [], draftSlots: { [ QUOTE ]: 'quote' } } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'al' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( { 'line-height': root } ), [ `0:${ QUOTE }` ]: snap( { 'line-height': quote } ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	return { attrs: tree[ 0 ].attributes, out };
}

test( 'MUST FAIL WITHOUT THE RULE: a box left to its font never makes a part with a stated line Automatic', () => {
	const { attrs } = run( 'normal', '25.6px' );
	assert.equal( attrs.quoteLineHeightUnit, undefined, JSON.stringify( attrs ) );
} );

test( 'MUST FAIL WITHOUT THE RULE: a part the draft itself leaves to its font is written Automatic', () => {
	const { attrs, out } = run( 'normal', 'normal' );
	assert.equal( attrs.quoteLineHeightUnit, 'normal', JSON.stringify( out.unmapped.slice( 0, 3 ) ) );
	assert.equal( attrs.quoteLineHeight, undefined );
} );

test( 'an Automatic write is judged on the setting and saved on its companion, and a stated line takes its place', () => {
	const res = automaticLine( { status: 'written', writes: [ { attr: 'quoteLineHeightUnit', value: 'normal', merge: 'replace', unit: true } ] } );
	assert.equal( res.writes[ 0 ].attr, 'quoteLineHeight' );
	assert.deepEqual( heldAs( res.writes[ 0 ] ).map( ( w ) => [ w.attr, w.value ] ), [ [ 'quoteLineHeightUnit', 'normal' ] ] );
	const stated = { attr: 'quoteLineHeight', value: 1.6 };
	assert.deepEqual( heldAs( stated, { quoteLineHeightUnit: 'normal' } ).map( ( w ) => [ w.attr, w.value ] ), [ [ 'quoteLineHeight', 1.6 ], [ 'quoteLineHeightUnit', '' ] ] );
	assert.deepEqual( heldAs( stated, {} ), [ stated ] );
	assert.deepEqual( heldAs( stated, { quoteLineHeightUnit: 'normal' }, [ stated, { attr: 'quoteLineHeightUnit', value: 'px', unit: true } ] ), [ stated ], 'a number that brings its own unit needs no other' );
	const two = { writes: [ { attr: 'quoteLineHeight', value: 24 }, { attr: 'quoteLineHeightUnit', value: 'px', unit: true } ] };
	assert.equal( automaticLine( two ), two, 'a number with its unit is left as it is' );
} );

test( 'MUST FAIL WITHOUT THE RULE: a number is never counted in Automatic', () => {
	const draft = { 375: '25.6px', 768: '25.6px', 1440: '25.6px' };
	const r = resolveProperty( { node: { attributes: { quoteLineHeightUnit: 'normal' } }, block: 'sgs/testimonial', prop: 'line-height', draft, declared: {}, baseline: () => '19px', slots: [ QUOTE ], calibration: CAL, db, log: [], fontPx: { 375: 16, 768: 16, 1440: 16 } } );
	assert.equal( r.status, 'written', JSON.stringify( r ).slice( 0, 300 ) );
	assert.deepEqual( r.writes.filter( ( w ) => ! w.unit ).map( ( w ) => JSON.stringify( w.value ) ), [ '"1.6"' ], JSON.stringify( r.writes ) );
} );
