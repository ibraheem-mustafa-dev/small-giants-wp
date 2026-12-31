// The opened-view read (lib/composed-read.mjs) on made-up drafts: the browser is replaced by ctx.readView.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { composedValues, marked, viewHoles } from '../lib/composed-read.mjs';
import { cardOf } from '../lib/template-piece-account-mode-band.mjs';

const node = ( tag, style, children = [], attrs = {} ) => {
	const n = { tag, attrs: { ...attrs, ...( style ? { style } : {} ) }, children };
	children.forEach( ( c ) => ( c.parent = n ) );
	return n;
};
const at = ( a, b, c ) => ( { 375: a, 768: b, 1440: c } );
const DRAFT = fileURLToPath( import.meta.url );
const theme = { styles: { typography: { lineHeight: '1.6' }, elements: { h2: { typography: { lineHeight: '1.05' } } } } };

test( 'a filled size and an inherited line height that differs from the theme are read for each width', () => {
	const h = node( 'h2', 'font-size:{{ L.h2 }};font-weight:400;letter-spacing:0;text-transform:none' );
	node( 'sc-if', '', [ h ], { value: '{{ done }}' } );
	let asked = null;
	const readView = ( r ) => ( ( asked = r ), { values: { 0: { 'font-size': at( '28px', '32px', '36px' ), 'line-height': at( '42px', '48px', '54px' ) } } } );
	const { values, notes } = composedValues( { draftFile: DRAFT, theme, readView }, [ { element: h, kind: 'h2' } ] );
	assert.deepEqual( asked.holes, { done: true } );
	assert.deepEqual( values.get( h ), { 'font-size': at( '28px', '32px', '36px' ), 'line-height': at( '1.5', '1.5', '1.5' ) } );
	assert.deepEqual( notes, [] );
} );

test( 'an inherited value the theme already paints is not written', () => {
	const p = node( 'p', 'letter-spacing:0;font-weight:400;text-transform:none' );
	const readView = () => ( { values: { 0: { 'line-height': at( '25.6px', '25.6px', '25.6px' ), 'font-size': at( '16px', '16px', '16px' ) } } } );
	assert.equal( composedValues( { draftFile: DRAFT, theme, readView }, [ { element: p, kind: 'p' } ] ).values.size, 0 );
} );

test( 'a read that fails or misses an element is named', () => {
	const p = node( 'p', 'font-size:{{ L.size }}' );
	const failed = composedValues( { draftFile: DRAFT, theme, readView: () => ( { failed: 'TimeoutError: no page' } ) }, [ { element: p, kind: null } ] );
	assert.match( failed.notes[ 0 ], /could not be read \(TimeoutError: no page\)/ );
	const missed = composedValues( { draftFile: DRAFT, theme, readView: () => ( { values: {} } ) }, [ { element: p, kind: null } ] );
	assert.match( missed.notes[ 0 ], /was not found on the opened page/ );
} );

test( 'the marker goes on the counted element of the template, comments aside', () => {
	const source = '<p>out</p><x-dc><!-- <p> --><p>one</p><pre></pre><p style="a:b">two</p></x-dc>';
	assert.equal( marked( source, [ { id: 7, tag: 'p', nth: 1 } ] ), source.replace( '<p style', '<p data-sgs-read="7" style' ) );
	assert.deepEqual( viewHoles( node( 'sc-if', '', [], { value: '{{ a.b }}' } ) ), { 'a.b': true } );
} );

test( 'a link or button is asked what its style sheets change on hover', () => {
	const a = node( 'a', 'letter-spacing:0' );
	const hover = { color: at( 'rgb(0, 0, 170)', 'rgb(0, 0, 170)', 'rgb(0, 0, 170)' ) };
	const read = composedValues( { draftFile: DRAFT, theme, readView: ( r ) => ( assert.equal( r.marks[ 0 ].hover, true ), { values: { 0: {} }, hovers: { 0: hover } } ) }, [ { element: a, kind: null } ] );
	assert.deepEqual( read.hovers.get( a ), hover );
	const still = composedValues( { draftFile: DRAFT, theme, readView: () => ( { values: { 0: {} }, hovers: { 0: {} } } ) }, [ { element: a, kind: null } ] );
	assert.equal( still.hovers.size, 0 );
} );

const card = 'background:#fee;border:2px solid #000';
const page = ( ...inside ) => node( 'x-dc', '', [ node( 'div', 'background:#eee', [ node( 'main', '', inside ) ] ) ] );
const views = () => {
	const panel = node( 'div', 'display:flex' );
	return { panel, all: [ node( 'sc-if', '', [ panel ] ), node( 'sc-if', '' ) ] };
};

test( 'the card holding every view is found, with or without a heading or logo that stays on each', () => {
	const plain = views();
	const box = node( 'div', card, plain.all );
	page( box );
	assert.equal( cardOf( plain.panel, plain.all ), box );
	const headed = views();
	const withHeading = node( 'div', card, [ node( 'h2', '' ), node( 'dc-import', '' ), node( 'div', 'margin:0', headed.all ) ] );
	page( withHeading );
	assert.equal( cardOf( headed.panel, headed.all ), withHeading );
} );

test( 'a box holding one view alone is not the card, and a page that draws no card has none', () => {
	const split = views();
	const one = node( 'div', card, [ split.all[ 0 ] ] );
	page( node( 'section', '', [ one, split.all[ 1 ] ] ) );
	assert.equal( cardOf( split.panel, split.all ), null );
	const bare = views();
	page( node( 'section', 'padding:20px', bare.all ) );
	assert.equal( cardOf( bare.panel, bare.all ), null );
} );
