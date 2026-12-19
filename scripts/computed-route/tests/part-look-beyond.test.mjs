// Looks no setting reaches in full (lib/part-look-beyond.mjs), and the views a tab opens in place (lib/part-look-signed-in.mjs::readOpenedViews).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLYPH, beyondLooks, glyphRule, oddOne } from '../lib/part-look-beyond.mjs';
import { partsOfView, readOpenedViews } from '../lib/part-look-signed-in.mjs';

const W = [ 1440, 768, 375 ];
const every = ( list ) => Object.fromEntries( W.map( ( w ) => [ w, list ] ) );
const inst = ( looks = {}, over = {} ) => ( { text: '', styles: {}, box: { x: 0, y: 0, w: 100, h: 30 }, looks, ...over } );
// A reader that gives each instance's planted looks, the first instance's value standing for the part.
const read = ( part, instances ) => {
	const names = new Set( Object.values( instances ).flat().flatMap( ( i ) => Object.keys( i.looks ) ) );
	return [ ...names ].map( ( property ) => ( { property, draft: Object.fromEntries( Object.entries( instances ).filter( ( [ , l ] ) => l.length ).map( ( [ w, l ] ) => [ w, l.find( ( i ) => property in i.looks )?.looks[ property ] ?? null ] ) ) } ) );
};
const looks = ( entry, reads, part = 'p' ) => beyondLooks( { part, entry, reads, read } );
const find = ( list, property, selector = null ) => list.find( ( l ) => l.property === property && ( ! selector || l.selector === selector ) );

test( 'a selector alone writes every look there, subject to the block\'s own stylesheet', () => {
	const [ l, ...more ] = looks( '.x', { p: every( [ inst( { color: '#111' } ) ] ) } );
	assert.deepEqual( [ l.selector, l.property, l.beyond, l.direct, more.length ], [ '.x', 'color', true, undefined, 0 ] );
	assert.deepEqual( looks( '.x', {} ), [], 'a part the draft does not draw says nothing' );
} );

test( 'a part beside another: only what differs is written, and what it takes off is written as nothing', () => {
	const got = looks( { selector: '.on', like: 'link' }, { p: every( [ inst( { color: '#111', 'background-color': '#fc0' } ) ] ), link: every( [ inst( { color: '#111', 'background-color': '#fff', 'box-shadow': '0 0 1px red' } ) ] ) } );
	assert.equal( find( got, 'color' ), undefined );
	assert.equal( find( got, 'background-color' ).draft[ 1440 ], '#fc0' );
	assert.equal( find( got, 'box-shadow' ).draft[ 1440 ], 'none' );
	assert.ok( got.every( ( l ) => l.direct && l.like ) );
	assert.equal( find( got, 'text-transform' ), undefined, 'a look neither draws is left alone' );
} );

test( 'a part wearing a look of the theme\'s is written whole', () => {
	const got = looks( { selector: '.b', whole: true }, { p: every( [ inst( { color: '#111' } ) ] ) } );
	assert.equal( find( got, 'background-color' ).draft[ 1440 ], 'transparent' );
	assert.equal( find( got, 'color' ).direct, true );
} );

test( 'stated sizes are written as drawn, an unstated one is not', () => {
	const stated = inst( {}, { styles: { 'decl:height': '8px' }, box: { x: 0, y: 0, w: 120, h: 8 } } );
	const got = looks( { selector: '.bar', sized: [ 'width', 'height' ] }, { p: every( [ stated ] ) } );
	assert.deepEqual( got.map( ( l ) => [ l.property, l.draft[ 1440 ] ] ), [ [ 'height', 8 ] ] );
	const lifted = { 1440: [ inst( {}, { styles: { transform: 'matrix(1, 0, 0, 1, -2, -2)' } } ) ], 375: [ inst() ] };
	assert.deepEqual( looks( { selector: '.bar', sized: [ 'transform' ] }, { p: lifted } )[ 0 ].draft, { 1440: 'matrix(1, 0, 0, 1, -2, -2)', 768: null, 375: 'none' } );
	assert.deepEqual( looks( { selector: '.bar', sized: [ 'transform' ] }, { p: every( [ inst() ] ) } ), [] );
} );

test( 'the one copy drawn apart keeps its look, and the others theirs', () => {
	assert.equal( oddOne( [ 1, 1, 2, 1 ] ), 2 );
	assert.equal( oddOne( [ 1, 2 ] ), -1 );
	assert.equal( oddOne( [ 1, 2, 3 ] ), -1 );
	const s = ( v ) => inst( v ? { 'box-shadow': v } : {} );
	const got = looks( { selector: '.step', odd: '.step.on', split: { color: '.step.done' } }, { p: every( [ s(), s(), s( '3px 3px red' ), s() ] ) } );
	assert.deepEqual( got.map( ( l ) => [ l.selector, l.draft[ 1440 ] ] ), [ [ '.step.on', '3px 3px red' ] ] );
	const taken = looks( { selector: '.step', odd: '.step.on' }, { p: every( [ s( 'a' ), s( 'a' ), s(), s( 'a' ) ] ) } );
	assert.equal( find( taken, 'box-shadow', '.step' ).draft[ 1440 ], 'a' );
	assert.equal( find( taken, 'box-shadow', '.step.on' ).draft[ 1440 ], 'none' );
	assert.equal( looks( { selector: '.step', split: { color: '.done' } }, { p: every( [ inst( { color: '#111' } ) ] ) } )[ 0 ].selector, '.done' );
} );

test( 'a part as wide as the part it fills is drawn right across at that width', () => {
	const at = ( w ) => [ inst( {}, { box: { x: 0, y: 0, w, h: 40 } } ) ];
	const got = looks( { selector: '.again', fills: 'room' }, { p: { 1440: at( 400 ), 768: at( 180 ), 375: at( 180 ) }, room: every( at( 400 ) ) } );
	assert.deepEqual( find( got, 'display' ).draft, { 1440: 'flex', 768: 'inline-flex', 375: 'inline-flex' } );
	assert.equal( find( got, 'justify-content' ).draft[ 1440 ], 'center' );
} );

test( 'the sign each copy holds is drawn in the same place; words and numbers are none', () => {
	const marks = [ '✓', '3', 'ok', '●' ].map( ( text ) => inst( {}, { text } ) );
	const got = looks( { selector: '.bar', glyphs: { of: 'mark', selector: '.step:nth-child({n}) .bar' } }, { mark: every( marks ) } );
	assert.deepEqual( got.map( ( l ) => [ l.property, l.selector, l.draft[ 1440 ] ] ), [ [ GLYPH, '.step:nth-child(1) .bar', '✓' ], [ GLYPH, '.step:nth-child(4) .bar', '●' ] ] );
	assert.match( glyphRule( '.bar', '✓' ), /\.bar::before \{ content: "\\2713"; \}/ );
} );

test( 'a view opened in place is read after the tab that holds its opener, and each part is read in its own view', async () => {
	const seen = [];
	const run = ( found, there = true ) => readOpenedViews( { opens: { edit: 'editLink' }, found, click: async ( key ) => ( seen.push( key ), there ), read: async ( v ) => seen.push( v ) } );
	assert.deepEqual( await run( { editLink: [ { key: 'a>b' }, { key: 'c' } ] } ), [ 'edit' ] );
	assert.deepEqual( seen, [ 'a>b', 'edit' ] );
	assert.deepEqual( await run( { editLink: [] } ), [] );
	assert.deepEqual( await run( { editLink: [ { key: 'z' } ] }, false ), [] );
	assert.deepEqual( seen, [ 'a>b', 'edit', 'z' ] );
	assert.deepEqual( await readOpenedViews( { opens: { edit: 'editLink' }, found: { editLink: [ { key: 'q' } ] }, kept: () => false, click: async ( key ) => seen.push( key ), read: async () => {} } ), [], 'a tab that does not keep the opener opens nothing' );
	assert.equal( seen.includes( 'q' ), false );
	const parts = { a: {}, b: { view: 'detail' }, c: { view: 'edit' } };
	assert.deepEqual( [ 'tab', 'detail', 'edit' ].map( ( v ) => partsOfView( parts, v ) ), [ [ 'a' ], [ 'b' ], [ 'c' ] ] );
} );

test( 'every entry beyond the settings names parts that have a locator, and every opened view has an opener', () => {
	const json = ( f ) => JSON.parse( fs.readFileSync( new URL( `../data/${ f }`, import.meta.url ) ) );
	const { groups } = json( 'part-locators.json' );
	const known = new Set( Object.values( groups ).flatMap( ( g ) => [ ...Object.keys( g.parts ), ...Object.keys( g.viewParts || {} ) ] ) );
	for ( const entries of Object.values( json( 'part-live-selectors.json' ).beyondSettings ) ) {
		for ( const [ part, e ] of Object.entries( entries ) ) {
			[ part, e.like, e.fills, e.glyphs?.of ].filter( Boolean ).forEach( ( p ) => assert.ok( known.has( p ), `${ p } has a locator` ) );
		}
	}
	for ( const g of Object.values( groups ) ) {
		const views = new Set( Object.values( g.parts ).map( ( p ) => p.view ?? 'tab' ) );
		Object.entries( g.opens || {} ).forEach( ( [ view, part ] ) => assert.ok( views.has( view ) && g.parts[ part ], `${ view } is opened by ${ part }` ) );
	}
} );
