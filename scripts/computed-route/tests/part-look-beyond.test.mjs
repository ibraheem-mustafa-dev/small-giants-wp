// Looks no setting reaches in full (lib/part-look-beyond.mjs), and the views a tab opens in place (lib/part-look-signed-in.mjs::readOpenedViews).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partSelector } from '../lib/fill-part-css.mjs';
import { GLYPH, beyondLooks, glyphRules, oddOne } from '../lib/part-look-beyond.mjs';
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
	const kept = looks( { selector: '.on', like: 'link', leave: [ 'color', 'box-shadow' ] }, { p: every( [ inst( { color: '#222' } ) ] ), link: every( [ inst( { color: '#111', 'box-shadow': '0 0 1px red' } ) ] ) } );
	assert.deepEqual( kept, [], 'a look it leaves to that part is neither written nor taken off' );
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

test( 'MUST FAIL: what every copy of a part shares is the part\'s; what only the reached ones wear is that state\'s, and the others\' is the part\'s', () => {
	const entry = { selector: '.bar', reached: { of: 'mark', selector: '.done .bar' } };
	const same = looks( entry, { p: every( [ inst( { 'background-color': '#fff' } ) ] ), mark: every( [ inst( { 'background-color': '#fff' } ), inst( { 'background-color': '#fff' } ) ] ) } );
	assert.deepEqual( same.map( ( l ) => l.selector ), [ '.bar' ], 'an undone step\'s disc is drawn as a done one\'s' );
	const apart = looks( entry, { p: every( [ inst( { 'background-color': '#111' } ) ] ), mark: every( [ inst( { 'background-color': '#111' } ), inst( { 'background-color': '#ddd' } ) ] ) } );
	assert.equal( find( apart, 'background-color', '.done .bar' ).draft[ 1440 ], '#111' );
	assert.equal( find( apart, 'background-color', '.bar' ).draft[ 1440 ], '#ddd' );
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
	assert.equal( glyphRules( '.bar', '✓' )[ 0 ], '& .bar::before { content: "\\2713"; }' );
	assert.equal( glyphRules( '.step:nth-child(1) .bar', '✓' )[ 1 ], glyphRules( '.step:nth-child(2) .bar', '✦' )[ 1 ], 'the centring is one rule for every copy' );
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
			[ part, e.like, e.fills, e.glyphs?.of, e.reached?.of ].filter( Boolean ).forEach( ( p ) => assert.ok( known.has( p ), `${ p } has a locator` ) );
		}
	}
	for ( const g of Object.values( groups ) ) {
		const views = new Set( Object.values( g.parts ).map( ( p ) => p.view ?? 'tab' ) );
		Object.entries( g.opens || {} ).forEach( ( [ view, part ] ) => assert.ok( views.has( view ) && g.parts[ part ], `${ view } is opened by ${ part }` ) );
	}
} );

test( 'MUST FAIL: a part like another whose line runs on other sides has its line\'s style and colour written with its width', () => {
	const line = { 'border-style': 'solid', 'border-color': '#111', color: '#111' };
	const got = ( own, base ) => looks( { selector: '.x', like: 'q' }, { p: every( [ inst( own ) ] ), q: every( [ inst( base ) ] ) } ).map( ( l ) => l.property ).sort();
	assert.deepEqual( got( { ...line, 'border-width': 1 }, { ...line, 'border-bottom-width': 1 } ), [ 'border-color', 'border-style', 'border-width' ] );
	assert.deepEqual( got( { ...line, 'border-width': 1 }, { ...line, 'border-width': 1 } ), [], 'the same line is left to the settings' );
} );

test( 'MUST FAIL: every selector named beyond the settings is one the writer takes, as a refused one leaves its part\'s looks unwritten', () => {
	const refused = ( settings ) => Object.entries( settings ).flatMap( ( [ block, entries ] ) => Object.entries( entries ).flatMap( ( [ part, e ] ) => ( 'string' === typeof e ? [ e ] : [ e.selector, e.first, e.cap, e.odd, e.hover, e.glyphs?.selector, e.reached?.selector, e.itemColour?.selector, ...Object.values( e.split || {} ) ] )
		.filter( ( sel ) => 'string' === typeof sel && null === partSelector( { block, part, named: sel } ) ).map( ( sel ) => `${ block } ${ part }: ${ sel }` ) ) );
	const { beyondSettings } = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ) ) );
	assert.deepEqual( refused( beyondSettings ), [] );
	assert.deepEqual( refused( { 'sgs/x': { p: { selector: ':is(.a, .b) .c' }, q: { first: '.a, .b' }, r: '.a .b' } } ), [ 'sgs/x p: :is(.a, .b) .c', 'sgs/x q: .a, .b' ] );
} );

test( 'MUST FAIL: a look the first copy alone draws goes to the first copy, and an entry with no selector writes nothing else', () => {
	const s = ( v ) => inst( { color: '#111', ...( v ? { 'box-shadow': v } : {} ) } );
	const entry = { first: '.card:first-child' };
	assert.deepEqual( looks( entry, { p: every( [ s( '6px 6px red' ), s() ] ) } ).map( ( l ) => [ l.selector, l.property, l.draft[ 1440 ], l.direct ] ), [ [ '.card:first-child', 'box-shadow', '6px 6px red', true ] ] );
	assert.deepEqual( looks( entry, { p: every( [ s(), s( '6px 6px red' ) ] ) } ).map( ( l ) => l.draft[ 1440 ] ), [ 'none' ] );
	assert.deepEqual( looks( entry, { p: every( [ s( 'a' ), s( 'b' ), s( 'c' ) ] ) } ), [], 'others that differ between them say nothing of the first' );
	assert.deepEqual( looks( entry, { p: every( [ s( 'a' ) ] ) } ), [], 'one copy is no first of several' );
} );

test( 'a small mark of a stated height keeps its words where the draft centres them, and a least width stays one', () => {
	const mark = ( styles, over = {} ) => every( [ inst( {}, { text: '2', styles: { 'decl:min-width': '24px', 'decl:height': '24px', display: 'flex', 'align-items': 'center', 'justify-content': 'center', ...styles }, box: { x: 0, y: 0, w: 24, h: 24 }, ...over } ) ] );
	const got = ( p ) => looks( { selector: '.count', sized: [ 'width', 'height' ] }, { p } ).map( ( l ) => [ l.property, l.draft[ 1440 ] ] );
	assert.deepEqual( got( mark( {} ) ), [ [ 'display', 'flex' ], [ 'align-items', 'center' ], [ 'justify-content', 'center' ], [ 'min-width', 24 ], [ 'height', 24 ] ] );
	assert.deepEqual( got( mark( { 'decl:width': '24px' } ) ).at( -2 ), [ 'width', 24 ], 'a stated width is one' );
	assert.deepEqual( got( mark( { 'align-items': 'normal' } ) ).map( ( l ) => l[ 0 ] ), [ 'min-width', 'height' ], 'words the draft does not centre' );
	assert.deepEqual( got( mark( {}, { text: '' } ) ).map( ( l ) => l[ 0 ] ), [ 'min-width', 'height' ], 'a picture\'s frame has no words' );
} );

test( 'MUST FAIL: a control the draft gives no least height takes the theme\'s off', () => {
	const at = ( styles ) => beyondLooks( { part: 'link', entry: { selector: '.link', sized: [ 'min-height' ] }, reads: { link: { 1440: [ { text: 'Shop', box: { w: 90, h: 20 }, styles } ] } }, read: () => [] } ).find( ( l ) => 'min-height' === l.property )?.draft;
	assert.deepEqual( at( {} ), { 1440: 0 } );
	assert.equal( at( { 'decl:min-height': '44px' } )[ 1440 ], 20, 'a stated one is the box it draws' );
} );

test( 'MUST FAIL: a part whose every copy is read takes the reached look from its first copy and its own from the others', () => {
	const entry = { selector: '.step', split: { 'background-color': '.step.done' }, reached: { of: 'p', selector: '.step.done' } };
	const strict = ( part, instances ) => read( part, instances ).map( ( l ) => ( new Set( ( instances[ 1440 ] || [] ).map( ( i ) => i.looks[ l.property ] ) ).size > 1 ? { ...l, draft: { 1440: null }, conflicts: [ {} ] } : l ) );
	const steps = every( [ inst( { color: '#111' } ), inst( { color: '#111' } ), inst( { color: '#777' } ) ] );
	const out = beyondLooks( { part: 'p', entry, reads: { p: steps }, read: strict } );
	assert.deepEqual( [ find( out, 'color', '.step.done' ).draft[ 1440 ], find( out, 'color', '.step.done' ).conflicts ], [ '#111', undefined ] );
	assert.equal( find( out, 'color', '.step' ).draft[ 1440 ], '#777' );
	assert.deepEqual( out.filter( ( l ) => 'color' === l.property ).map( ( l ) => l.selector ), [ '.step', '.step.done' ], 'the reached rule is written after the others\', which it must override' );
	assert.equal( find( out, 'color', '.step.done' ).direct, true, 'the part\'s own rule now stands between it and the colour it would inherit' );
	const all = beyondLooks( { part: 'p', entry, reads: { p: every( [ inst( { 'background-color': '#ff0' } ), inst( { 'background-color': '#ff0' } ) ] ) }, read: strict } );
	assert.deepEqual( all.map( ( l ) => l.selector ), [ '.step.done' ], 'a draft with every step reached still says whose ground it is' );
} );

test( 'MUST FAIL: the length of line the block keeps a part to is the draft\'s: its own widest, or none', () => {
	const at = ( styles ) => looks( { cap: '.lost .intro' }, { p: every( [ inst( { color: '#111' }, { styles } ) ] ) } ).map( ( l ) => [ l.selector, l.property, l.draft[ 1440 ], l.direct, l.sized ] );
	assert.deepEqual( at( {} ), [ [ '.lost .intro', 'max-width', 'none', true, true ] ], 'its other looks are its settings\'' );
	assert.deepEqual( at( { 'decl:max-width': '480px' } )[ 0 ][ 2 ], '480px' );
	assert.deepEqual( looks( { cap: '.lost .intro' }, { p: {} } ), [], 'a part the draft does not draw' );
} );

test( 'MUST FAIL: a look the block paints from its own settings carries the family that yields it', () => {
	const out = looks( { selector: '.x', yields: { color: '^pillText' } }, { p: every( [ inst( { color: '#111', 'border-radius': '4px' } ) ] ) } );
	assert.equal( find( out, 'color' ).yields, '^pillText' );
	assert.equal( find( out, 'border-radius' ).yields, undefined );
} );

const tile = ( from, angle = '135deg', to = 'rgb(239, 234, 226)' ) => inst( {}, { styles: { 'background-image': `linear-gradient(${ angle }, ${ from }, ${ to })` } } );

test( 'MUST FAIL: tiles shaded from their own colour to one ground are written as one paint with the colour variable', () => {
	const entry = { itemColour: { selector: '.tile', variable: '--own' } };
	const [ l, ...more ] = looks( entry, { p: every( [ tile( 'rgb(198, 164, 105)' ), tile( 'rgb(27, 27, 27)' ) ] ) } );
	assert.deepEqual( [ l.selector, l.property, l.direct, l.itemPaint, l.conflicts, more.length ], [ '.tile', 'background-image', true, true, undefined, 0 ] );
	assert.equal( l.draft[ 1440 ], 'linear-gradient(135deg, var(--own), rgb(239, 234, 226))' );
	const [ other ] = looks( entry, { p: every( [ tile( 'rgb(1, 1, 1)', '135deg' ), tile( 'rgb(2, 2, 2)', '90deg' ) ] ) } );
	assert.ok( other.conflicts?.length, 'tiles that differ in more than their colour are reported' );
	assert.deepEqual( looks( entry, { p: every( [ tile( 'rgb(1, 1, 1)' ), tile( 'rgb(1, 1, 1)' ) ] ) } ), [], 'one shared paint is no item colour' );
	assert.deepEqual( looks( entry, { p: every( [ inst(), inst() ] ) } ), [], 'flat copies take nothing' );
	const photo = ( u ) => inst( {}, { styles: { 'background-image': `url("${ u }")` } } );
	assert.deepEqual( looks( entry, { p: every( [ photo( 'a.jpg' ), photo( 'b.jpg' ) ] ) } ), [], 'a photo is no paint to save' );
} );

// The buy box puts a flavour choice in a box of its own (`__pick-box`) and an ordinary colour row straight in its column: a tile's
// shaded paint belongs to the tile that carries the colour variable, in either place.
test( 'MUST FAIL: the shaded paint of a buy box colour tile is aimed at the tile itself, never at one container of it', () => {
	const beyond = JSON.parse( fs.readFileSync( new URL( '../data/part-live-selectors.json', import.meta.url ), 'utf8' ) ).beyondSettings;
	const { selector, variable } = beyond[ 'sgs/buybox' ][ 'pick-swatch' ].itemColour;
	assert.match( selector, /^\.[\w-]+$/, 'one class, no container' );
	const php = fs.readFileSync( new URL( '../../../plugins/sgs-blocks/src/blocks/option-picker/render.php', import.meta.url ), 'utf8' );
	assert.ok( php.includes( selector.slice( 1 ) ) && php.includes( variable ), 'the option picker prints that class and that variable' );
} );

test( 'a colour drawn twice in one paint stands as the variable both times', async () => {
	const { itemPaint } = await import( '../lib/part-look-beyond.mjs' );
	const stripe = ( c ) => `linear-gradient(135deg, ${ c } 50%, ${ c } 60%, rgb(0, 0, 0) 60%)`;
	assert.equal( itemPaint( [ stripe( '#aaaaaa' ), stripe( '#bbbbbb' ) ], '--own' ).value, stripe( 'var(--own)' ) );
	assert.deepEqual( itemPaint( [ 'linear-gradient(#111111, #222222)', 'linear-gradient(#333333, #444444)' ], '--own' ), { differs: true }, 'two colours that differ are not one item colour' );
} );
