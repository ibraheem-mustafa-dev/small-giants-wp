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

test( 'the card round a set of panels is found, and a plain wrapper is not one', () => {
	const panel = node( 'div', 'display:flex' );
	const card = node( 'div', 'background:#fee;border:2px solid #000', [ node( 'sc-if', '', [ panel ] ), node( 'sc-else', '' ) ] );
	assert.equal( cardOf( panel ), card );
	const other = node( 'div', '' );
	node( 'div', 'margin:0', [ node( 'sc-if', '', [ other ] ) ] );
	assert.equal( cardOf( other ), null );
} );
