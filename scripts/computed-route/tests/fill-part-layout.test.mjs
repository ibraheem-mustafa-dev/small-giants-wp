// The arrangement of a block's own printed parts (lib/fill-part-layout.mjs): written only where the draft places them differently from the block.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boxesAt, cardEdges, columnsOf, joinedIn, partLayouts, withoutExtra } from '../lib/fill-part-layout.mjs';
import { layoutProps, partCssWrites } from '../lib/fill-part-css.mjs';

const W = [ 1440, 768, 375 ];
const inst = ( key, x, y, w, h, styles = {} ) => ( { key, box: { x, y, w, h }, styles } );
const everyWidth = ( list ) => Object.fromEntries( W.map( ( w ) => [ w, list ] ) );
// A card of three parts: a name over a date, and a price. The block draws the two words as a column beside the price.
const LAYOUT = { id: 'card', root: '.sgs-x__card', rootPart: 'card', parts: { name: '.sgs-x__name', date: '.sgs-x__date', price: '.sgs-x__price' }, holders: [ { selector: '.sgs-x__words', parts: [ 'name', 'date' ] } ], own: { 1440: [ 'row', [ 'col', 'name', 'date' ], 'price' ], 375: [ 'col', 'name', 'date', 'price' ] } };
const CARD = { card: [ inst( 'c', 0, 0, 400, 60 ) ], name: [ inst( 'c>n', 0, 0, 200, 20 ) ], date: [ inst( 'c>d', 0, 26, 200, 20 ) ], price: [ inst( 'c>p', 340, 13, 60, 20 ) ] };
const reads = ( over = {}, at = {} ) => Object.fromEntries( Object.entries( { ...CARD, ...over } ).map( ( [ part, list ] ) => [ part, { ...everyWidth( list ), ...( at[ part ] || {} ) } ] ) );
const PHONE = { price: { 375: [ inst( 'c>p', 0, 52, 60, 20 ) ] } };
const ruleOf = ( got, sel ) => got.rules.find( ( r ) => r.sel === sel )?.css;

test( 'a draft that draws the block\'s own arrangement gets no rule', () => {
	assert.deepEqual( partLayouts( { layouts: [ LAYOUT ], reads: reads( {}, PHONE ) } ), { rules: [], notes: [], settings: {} } );
} );

test( 'one width drawn another way writes every width', () => {
	const got = partLayouts( { layouts: [ LAYOUT ], reads: reads() } );
	assert.equal( ruleOf( got, '.sgs-x__card' )[ 375 ].display, 'grid', 'the phone keeps the row' );
	assert.equal( ruleOf( got, '.sgs-x__card' )[ 1440 ].display, 'grid' );
	assert.equal( ruleOf( got, '.sgs-x__words' )[ 1440 ].display, 'flex', 'the two words stay in their own holder' );
	assert.match( got.notes[ 0 ], /places the parts differently/ );
} );

test( 'a holder whose parts the draft parts steps aside', () => {
	const got = partLayouts( { layouts: [ LAYOUT ], reads: reads( { date: [ inst( 'c>d', 340, 40, 60, 20 ) ], price: [ inst( 'c>p', 340, 0, 60, 20 ) ] } ) } );
	assert.deepEqual( ruleOf( got, '.sgs-x__words' )[ 1440 ], { display: 'contents' } );
	assert.ok( ruleOf( got, '.sgs-x__date' )[ 1440 ][ 'grid-area' ] );
} );

test( 'a part seated one way on a wide screen is let go where a narrower one seats it otherwise', () => {
	const got = partLayouts( { layouts: [ LAYOUT ], reads: reads( { price: [ inst( 'c>p', 340, 0, 60, 20 ) ], date: [ inst( 'c>d', 340, 40, 60, 20 ) ] }, { date: { 375: [ inst( 'c>d', 0, 26, 200, 20 ) ] } } ) } );
	assert.equal( ruleOf( got, '.sgs-x__date' )[ 375 ][ 'justify-self' ], 'auto' );
} );

test( 'a tilted part is placed by the box it holds in the layout, not by the bounds of its turned corners', () => {
	const tilted = { ...inst( 'c>d', -4, 12, 208, 48 ), flat: { x: 0, y: 26, w: 200, h: 20 } };
	assert.deepEqual( partLayouts( { layouts: [ LAYOUT ], reads: reads( { date: [ tilted ] }, PHONE ) } ), { rules: [], notes: [], settings: {} } );
	const untold = inst( 'c>d', -4, 12, 208, 48 );
	assert.notDeepEqual( partLayouts( { layouts: [ LAYOUT ], reads: reads( { date: [ untold ], name: [ inst( 'c>n', 0, 0, 200, 20 ) ] }, PHONE ) } ), { rules: [], notes: [], settings: {} }, 'drawn bounds that run into the name are another arrangement' );
} );

// A page of two columns: the lines beside an address, and a link under it; some orders hold a note between the two.
const PAGE = { id: 'page', root: '.sgs-x__page', parts: { lines: '.sgs-x__lines', address: '.sgs-x__address', link: '.sgs-x__page-link', note: '.sgs-x__note' }, extra: 'note', own: { 1440: [ 'col', 'lines', 'address', 'link', 'note' ] } };
const PAGED = ( note ) => ( { lines: [ inst( 'p>0', 0, 0, 200, 100 ) ], address: [ inst( 'p>1>0', 220, 0, 200, 60 ) ], ...( note ? { note: [ inst( 'p>1>1', 220, 70, 200, 30 ) ] } : {} ), link: [ inst( 'p>1>2', 220, note ? 110 : 70, 200, 10 ) ] } );
const pages = ( note ) => Object.fromEntries( Object.entries( PAGED( note ) ).map( ( [ part, list ] ) => [ part, everyWidth( list ) ] ) );

test( 'a part the block prints for some items only moves the others on the page that holds it and on no other', () => {
	const { note, ...plain } = withoutExtra( pages( true ), 'note' );
	assert.equal( note, undefined );
	assert.deepEqual( plain, pages( false ), 'the link stands where it would with no note' );
	const without = partLayouts( { layouts: [ PAGE ], reads: pages( false ) } ).rules;
	const got = partLayouts( { layouts: [ PAGE ], reads: pages( true ) } ).rules;
	assert.deepEqual( got.slice( 0, without.length ), without, 'every other page keeps its arrangement' );
	const more = got.slice( without.length );
	assert.ok( more.length && more.every( ( r ) => r.sel.startsWith( '.sgs-x__page:has(.sgs-x__note)' ) ), JSON.stringify( more.map( ( r ) => r.sel ) ) );
	const of = ( part ) => more.find( ( r ) => r.sel.endsWith( ` ${ PAGE.parts[ part ] }` ) )?.css[ 1440 ];
	assert.match( of( 'note' )[ 'grid-area' ], /^2 \/ 2/ );
	assert.match( of( 'link' )[ 'grid-area' ], /^3 \/ 2/ );
	assert.equal( of( 'note' ).margin, '10px 0 0 0' );
	assert.equal( more.some( ( r ) => Object.values( r.css ).some( ( d ) => 'display' in d ) ), false, 'what both say alike is said once' );
} );

test( 'a part drawn over another is a note and no rule', () => {
	const got = partLayouts( { layouts: [ LAYOUT ], reads: reads( { price: [ inst( 'c>p', 20, 5, 60, 30 ) ] } ) } );
	assert.deepEqual( got.rules, [] );
	assert.match( got.notes[ 0 ], /over another/ );
} );

test( 'the parts are read inside the root that holds most of them, and a part drawn as lines is the box round them', () => {
	const r = reads( { card: [ inst( 'e', 0, 500, 400, 60 ), inst( 'c', 0, 0, 400, 60 ) ], name: [ inst( 'e>n', 0, 500, 9, 9 ), inst( 'c>n', 0, 0, 200, 20 ) ], date: [ inst( 'c>d', 0, 26, 200, 20 ), inst( 'c>e', 0, 50, 220, 20 ) ] } );
	const { parts } = boxesAt( { layout: LAYOUT, reads: r, w: 1440 } );
	assert.deepEqual( parts.name.box, { x: 0, y: 0, w: 200, h: 20 } );
	assert.deepEqual( parts.date.box, { x: 0, y: 26, w: 220, h: 44 } );
	const joined = boxesAt( { layout: { ...LAYOUT, parts: { words: '.w' }, unions: { words: [ 'name', 'date' ] } }, reads: reads(), w: 1440 } );
	assert.deepEqual( joined.parts.words.box, { x: 0, y: 0, w: 200, h: 46 } );
} );

const PAINT = { 'border-top-width': '2px', 'border-top-style': 'solid', 'border-top-color': 'rgb(0, 0, 0)', 'border-right-width': '2px', 'border-right-style': 'solid', 'border-right-color': 'rgb(0, 0, 0)', 'border-bottom-width': '2px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgb(0, 0, 0)', 'border-left-width': '2px', 'border-left-style': 'solid', 'border-left-color': 'rgb(0, 0, 0)', 'border-top-left-radius': '24px', 'border-top-right-radius': '24px', 'border-bottom-right-radius': '24px', 'border-bottom-left-radius': '24px', 'background-color': 'rgb(255, 255, 255)', 'padding-top': '20px', 'padding-right': '20px', 'padding-bottom': '20px', 'padding-left': '20px', 'row-gap': '12px' };
test( 'boxes the draft draws in one card share its line, corners and ground', () => {
	const layout = { id: 'page', root: '.sgs-x__page', parts: { items: '.i', total: '.t', place: '.p' }, joins: [ 'items', 'total' ], own: { 1440: [ 'col', 'items', 'place', 'total' ] } };
	const r = { items: everyWidth( [ inst( 'card', 0, 0, 400, 200, PAINT ) ] ), total: everyWidth( [ inst( 'card>t', 20, 150, 360, 30 ) ] ), place: everyWidth( [ inst( 'place', 420, 0, 400, 100 ) ] ) };
	assert.deepEqual( joinedIn( { layout, parts: boxesAt( { layout, reads: r, w: 1440 } ).parts } ).members, [ 'items', 'total' ] );
	const got = partLayouts( { layouts: [ layout ], reads: r } );
	const [ first, last ] = [ ruleOf( got, '.i' )[ 1440 ], ruleOf( got, '.t' )[ 1440 ] ];
	assert.equal( first[ 'border-top' ], '2px solid #000000' );
	assert.equal( first[ 'border-bottom' ], '0' );
	assert.equal( first[ 'border-radius' ], '24px 24px 0 0' );
	assert.equal( last[ 'border-bottom' ], '2px solid #000000' );
	assert.equal( last.padding, '12px 20px 20px 20px' );
	assert.equal( last[ 'grid-area' ], '2 / 1 / span 1 / span 1', 'under the first, in the card\'s place' );
	const apart = { ...r, total: everyWidth( [ inst( 'total', 0, 220, 400, 30 ) ] ) };
	assert.equal( joinedIn( { layout, parts: boxesAt( { layout, reads: apart, w: 1440 } ).parts } ), null );
} );

test( 'MUST FAIL: a card whose last box the block prints only in some states is closed by the box before it where that one is absent', () => {
	const layout = { id: 'page', root: '.sgs-x__page', parts: { items: '.i', total: '.t', again: '.a' }, joins: [ 'items', 'total', 'again' ], own: { 1440: [ 'col', 'items', 'total', 'again' ] } };
	const r = { items: everyWidth( [ inst( 'card', 0, 0, 400, 300, PAINT ) ] ), total: everyWidth( [ inst( 'card>t', 20, 150, 360, 30 ) ] ), again: everyWidth( [ inst( 'card>a', 20, 200, 360, 50 ) ] ) };
	const beside = { ...r, place: everyWidth( [ inst( 'place', 420, 0, 400, 100 ) ] ) };
	const of = ( over ) => partLayouts( { layouts: [ { ...layout, ...over, parts: { ...layout.parts, place: '.p' }, own: { 1440: [ 'col', 'items', 'total', 'again', 'place' ] } } ], reads: beside } );
	const got = of( { sometimes: [ 'again' ] } );
	const closing = ruleOf( got, '.sgs-x__page:not(:has(.a)) .t' )[ 1440 ];
	assert.deepEqual( closing, { 'border-bottom': '2px solid #000000', 'border-radius': '0 0 24px 24px', padding: '12px 20px 20px 20px' } );
	assert.equal( ruleOf( got, '.t' )[ 1440 ][ 'border-bottom' ], '0', 'the button closes it where it is there' );
	assert.ok( ! of( {} ).rules.some( ( x ) => x.sel.startsWith( '.sgs-x__page ' ) ), 'a card whose boxes are always there needs no such rule' );
} );

test( 'a card with no ground is clear, and the middle box has no line of its own', () => {
	const mid = cardEdges( { card: inst( 'c', 0, 0, 1, 1, { ...PAINT, 'background-color': 'rgba(0, 0, 0, 0)' } ), count: 3 } )[ 1 ];
	assert.equal( mid[ 'background-color' ], 'transparent' );
	assert.equal( mid[ 'border-top' ], '0' );
	assert.equal( mid[ 'border-bottom' ], '0' );
	assert.equal( mid[ 'border-radius' ], '0 0 0 0' );
} );

test( 'a part the block prints and the draft leaves out is hidden, or kept for screen readers', () => {
	const layout = { ...LAYOUT, hide: { note: '.sgs-x__note' }, quiet: { words: '.sgs-x__said' } };
	const got = partLayouts( { layouts: [ layout ], reads: reads( {}, PHONE ) } );
	assert.deepEqual( ruleOf( got, '.sgs-x__note' ), { 1440: { display: 'none' } } );
	assert.equal( ruleOf( got, '.sgs-x__said' )[ 1440 ].position, 'absolute' );
	const drawn = partLayouts( { layouts: [ layout ], reads: { ...reads( {}, PHONE ), note: everyWidth( [ inst( 'c>z', 0, 0, 1, 1 ) ] ), words: { 375: [ inst( 'c>y', 0, 0, 1, 1 ) ] } } } );
	assert.deepEqual( drawn.rules, [], 'drawn at one width is drawn' );
	assert.deepEqual( partLayouts( { layouts: [ layout ], reads: {} } ), { rules: [], notes: [], settings: {} }, 'a draft that draws none of it says nothing' );
} );

test( 'a part the block gives a fixed width takes the draft\'s', () => {
	const layout = { ...LAYOUT, sized: { price: 90 } };
	assert.equal( ruleOf( partLayouts( { layouts: [ layout ], reads: reads( {}, PHONE ) } ), '.sgs-x__price' )[ 1440 ].width, '60px' );
	assert.deepEqual( partLayouts( { layouts: [ { ...LAYOUT, sized: { price: 60 } } ], reads: reads( {}, PHONE ) } ).rules, [] );
} );

test( 'equal boxes in rows take the draft\'s columns only where they differ', () => {
	const layout = { id: 'steps', root: '.sgs-x__steps', repeat: 'step', own: { 1440: { columns: 'all', gap: 12 }, 768: { columns: 1, gap: 6 } } };
	const row = [ inst( 'a', 0, 0, 100, 20 ), inst( 'b', 112, 0, 100, 20 ) ];
	const col = [ inst( 'a', 0, 0, 100, 20 ), inst( 'b', 0, 26, 100, 20 ) ];
	assert.deepEqual( partLayouts( { layouts: [ layout ], reads: { step: { 1440: row, 768: col, 375: col } } } ).rules, [] );
	const kept = partLayouts( { layouts: [ layout ], reads: { step: { 1440: row, 768: row, 375: col } } } ).rules[ 0 ].css[ 768 ];
	assert.deepEqual( [ kept[ 'grid-auto-flow' ], kept[ 'grid-template-columns' ] ], [ 'column', undefined ], 'every copy side by side: no number of columns' );
	const even = { ...layout, own: { 1440: { columns: 2, gap: 12 }, 375: { columns: 1, gap: 12 } } };
	assert.equal( partLayouts( { layouts: [ even ], reads: { step: { 375: row } } } ).rules.length, 1, 'the same space in other columns' );
} );

// The writer: a layout alone makes a rule on the block, each narrower width holding only what changes.
const db = { prepare: ( sql ) => ( { get: () => 1, all: () => [], run: () => {}, sql } ) };
const write = ( rules, cap ) => partCssWrites( { looks: [], layouts: [ { surface: 's', block: 'sgs/x', rules } ], nodes: [ { name: 'sgs/x', index: 0, parent: null, targets: [] } ], flat: [ { name: 'sgs/x', attributes: {} } ], refOf: () => 'n1', reads: { widths: {} }, db, unmapped: [], cap, sheet: () => [] } );
test( 'a layout is written as scoped Custom CSS, above the block\'s own rule for the class', () => {
	const got = write( [ { sel: '.sgs-x__card', css: { 1440: { display: 'grid', gap: '0' }, 375: { display: 'grid', gap: '4px' } } } ] );
	assert.match( got.rules[ 0 ].css, /^& \.sgs-x__card:where\(:not\(\[hidden\]\)\) \{ display: grid; gap: 0; \} @media [^{]+\{ ?& \.sgs-x__card:where\(:not\(\[hidden\]\)\) \{ gap: 4px; \} ?\}$/ );
	assert.equal( got.gaps[ 0 ].control[ 0 ], 'its place and arrangement on sgs/x .sgs-x__card' );
	assert.ok( got.writes.length );
} );
test( 'a property outside the layout list, an unsafe value and a full page write nothing', () => {
	assert.equal( write( [ { sel: '.a', css: { 1440: { transform: 'none' } } } ] ).writes.length, 0 );
	assert.equal( write( [ { sel: '.a', css: { 1440: { display: 'url(x)' } } } ] ).writes.length, 0 );
	assert.equal( write( [ { sel: '.a', css: { 1440: { display: 'grid' } } } ], 5 ).writes.length, 0 );
} );

test( 'every stated layout names its parts once and holds only parts it states', () => {
	const { blocks } = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ) ) );
	const { groups } = JSON.parse( fs.readFileSync( new URL( '../data/part-locators.json', import.meta.url ) ) );
	const known = new Set( Object.values( groups ).flatMap( ( g ) => [ ...Object.keys( g.parts ), ...Object.keys( g.viewParts || {} ) ] ) );
	const flat = ( t ) => ( Array.isArray( t ) ? t.slice( 1 ).flatMap( flat ) : [ t ] );
	for ( const layout of Object.values( blocks ).flat() ) {
		const names = Object.keys( layout.parts || {} );
		for ( const name of [ ...names.flatMap( ( p ) => layout.unions?.[ p ] || [ p ] ), layout.rootPart, layout.contentPart, layout.drawn, layout.row, layout.repeat, ...Object.keys( layout.hide || {} ), ...Object.keys( layout.quiet || {} ) ].filter( Boolean ) ) {
			assert.ok( known.has( name ), `${ layout.id }: ${ name } has a locator` );
		}
		const kind = [ 'repeat', 'stack', 'abreast', 'bleeds', 'wide', 'shows', 'gapFrom' ].find( ( k ) => layout[ k ] );
		[ kind && 'repeat' !== kind ? layout[ kind ] : [], layout.beside ?? [] ].flat().forEach( ( name ) => assert.ok( known.has( name ), `${ layout.id }: ${ name } has a locator` ) );
		if ( ! kind ) {
			Object.values( layout.own ).forEach( ( t ) => assert.deepEqual( flat( t ).sort(), [ ...names ].sort(), `${ layout.id }: each width places every part once` ) );
			[ ...( layout.holders || [] ).flatMap( ( h ) => h.parts ), ...( layout.joins || [] ), ...( layout.sometimes || [] ), ...Object.keys( layout.sized || {} ) ].forEach( ( p ) => assert.ok( names.includes( p ), `${ layout.id }: ${ p }` ) );
		}
	}
} );

// The draft's row of a title and a badge that may wrap, with a line under it that is no part of the row.
const HEAD = { id: 'head', root: '.h', row: 'row', drawn: 'all', parts: { title: '.h__t', placed: '.h__p', chip: '.h__c' }, holders: [ { selector: '.h > div', parts: [ 'title', 'placed' ] } ], own: { 1440: [ 'row', [ 'col', 'title', 'placed' ], 'chip' ], 375: [ 'col', 'title', 'placed', 'chip' ] } };
const headReads = ( wrap ) => {
	const row = ( h, w ) => [ inst( 'd>r', 0, 0, w, h, { display: 'flex', 'flex-direction': 'row', 'flex-wrap': wrap, 'align-items': 'center', 'row-gap': '12px', 'column-gap': '12px' } ) ];
	const wide = { row: row( 32, 600 ), title: [ inst( 'd>r>t', 0, 0, 240, 32 ) ], chip: [ inst( 'd>r>c', 252, 5, 105, 22 ) ], placed: [ inst( 'd>p', 0, 42, 600, 22 ) ] };
	const narrow = { row: row( 66, 335 ), title: [ inst( 'd>r>t', 0, 0, 240, 32 ) ], chip: [ inst( 'd>r>c', 0, 44, 105, 22 ) ], placed: [ inst( 'd>p', 0, 76, 335, 22 ) ] };
	return Object.fromEntries( Object.keys( wide ).map( ( p ) => [ p, { 1440: wide[ p ], 768: wide[ p ], 375: narrow[ p ] } ] ) );
};

test( 'parts in a wrapping draft row stay a wrapping row, and what stands outside it takes a line of its own', () => {
	const got = partLayouts( { layouts: [ HEAD ], reads: headReads( 'wrap' ) } );
	for ( const w of W ) {
		assert.deepEqual( ruleOf( got, '.h' )[ w ], { display: 'flex', 'flex-direction': 'row', 'flex-wrap': 'wrap', 'justify-content': 'flex-start', 'align-items': 'center', gap: '10px 12px' } );
		assert.deepEqual( ruleOf( got, '.h > div' )[ w ], { display: 'contents' } );
		assert.deepEqual( [ '.h__t', '.h__c', '.h__p' ].map( ( s ) => ruleOf( got, s )[ w ] ), [ { order: '1', margin: '0', 'flex-basis': 'auto' }, { order: '2', margin: '0', 'flex-basis': 'auto' }, { order: '3', margin: '0', 'flex-basis': '100%' } ] );
	}
} );

test( 'every declaration of the wrapping row is one the Custom CSS writer may write', () => {
	for ( const rule of partLayouts( { layouts: [ HEAD ], reads: headReads( 'wrap' ) } ).rules ) {
		const stated = new Set( Object.values( rule.css ).flatMap( Object.keys ) );
		assert.equal( layoutProps( rule ).length, stated.size, rule.sel );
	}
} );

test( 'a draft row that does not wrap is stated in cells as before', () => {
	const got = partLayouts( { layouts: [ HEAD ], reads: headReads( 'nowrap' ) } );
	assert.equal( ruleOf( got, '.h' )[ 1440 ].display, 'grid' );
} );

const STACK = { id: 'rows', stack: [ 'one', 'two' ], root: '.r', own: 8 };
const stackReads = ( gap ) => ( { one: everyWidth( [ inst( 'a', 0, 0, 100, 40 ) ] ), two: everyWidth( [ inst( 'b', 0, 40 + gap, 100, 40 ) ] ) } );
test( 'two parts one under the other give the space between rows, where the block keeps another', () => {
	assert.equal( ruleOf( partLayouts( { layouts: [ STACK ], reads: stackReads( 16.4 ) } ), '.r' )[ 1440 ].gap, '16px' );
	assert.deepEqual( partLayouts( { layouts: [ STACK ], reads: stackReads( 8 ) } ).rules, [] );
	assert.deepEqual( partLayouts( { layouts: [ STACK ], reads: stackReads( -40 ) } ).rules, [], 'parts side by side state no space between rows' );
	assert.deepEqual( partLayouts( { layouts: [ STACK ], reads: { one: stackReads( 16 ).one } } ).rules, [] );
} );

const WIDE_CARD = { id: 'open', wide: 'form', contentPart: 'room', beside: 'other', root: '.list', others: '.list > .other' };
test( 'a card drawn right across its room takes the whole row, and the cards beside it go where the draft draws none', () => {
	const r = ( w, more = {} ) => ( { form: everyWidth( [ inst( 'f', 0, 0, w, 300 ) ] ), room: everyWidth( [ inst( 'r', 0, 0, 800, 900 ) ] ), ...more } );
	const got = partLayouts( { layouts: [ WIDE_CARD ], reads: r( 800 ) } );
	assert.equal( ruleOf( got, '.list' )[ 1440 ][ 'grid-template-columns' ], 'minmax(0, 1fr)' );
	assert.equal( ruleOf( got, '.list > .other' )[ 1440 ].display, 'none' );
	assert.equal( ruleOf( partLayouts( { layouts: [ WIDE_CARD ], reads: r( 800, { other: everyWidth( [ inst( 'o', 0, 400, 800, 90 ) ] ) } ) } ), '.list > .other' ), undefined, 'a card the draft still draws stays' );
	assert.deepEqual( partLayouts( { layouts: [ WIDE_CARD ], reads: r( 390 ) } ).rules, [], 'a card in its own column stays there' );
} );

const SHOWN = { id: 'words', shows: 'field', tag: 'label', css: { '.l': { position: 'static' } } };
test( 'words kept for screen readers are shown where the draft draws them as a label, and not where it says them inside the field', () => {
	const r = ( tag ) => ( { field: everyWidth( [ { ...inst( 'f', 0, 0, 100, 20 ), tag } ] ) } );
	assert.equal( ruleOf( partLayouts( { layouts: [ SHOWN ], reads: r( 'label' ) } ), '.l' )[ 1440 ].position, 'static' );
	assert.deepEqual( partLayouts( { layouts: [ SHOWN ], reads: r( 'input' ) } ).rules, [] );
} );

const spaced = ( layout, r ) => partLayouts( { layouts: [ { id: 'space', root: '.r', own: 0, ...layout } ], reads: r } ).rules[ 0 ]?.css?.[ 1440 ] ?? null;
test( 'MUST FAIL: the space under a part is written as its margin, less the gap its holder already draws', () => {
	const r = { title: everyWidth( [ inst( 't', 0, 0, 200, 30 ) ] ), line: everyWidth( [ inst( 'l', 0, 42, 200, 20 ) ] ) };
	assert.deepEqual( spaced( { stack: [ 'title', 'line' ], as: 'margin-bottom' }, r ), { 'margin-bottom': '12px' } );
	assert.deepEqual( spaced( { stack: [ 'title', 'line' ], as: 'margin-bottom', base: 1 }, r ), { 'margin-bottom': '11px' } );
	assert.equal( spaced( { stack: [ 'title', 'line' ], as: 'margin-bottom', own: 12 }, r ), null, 'the block keeps that space already' );
	assert.equal( spaced( { stack: [ 'title', 'line' ], as: 'margin-bottom' }, { ...r, line: everyWidth( [ inst( 'l', 210, 0, 200, 20 ) ] ) } ), null, 'side by side' );
} );

test( 'MUST FAIL: a line nearer its field than the form spaces its rows is pulled up, by what the draft spaces two rows with', () => {
	const r = { field: everyWidth( [ inst( 'f', 0, 0, 200, 50 ) ] ), error: everyWidth( [ inst( 'e', 0, 58, 200, 16 ) ] ), row: everyWidth( [ inst( 'w', 0, 0, 200, 70 ) ] ), button: everyWidth( [ inst( 'b', 0, 86, 100, 50 ) ] ) };
	const layout = { stack: [ 'field', 'error' ], base: [ 'row', 'button' ], as: 'margin-top' };
	assert.deepEqual( spaced( layout, r ), { 'margin-top': '-8px' } );
	assert.equal( spaced( layout, { ...r, button: {} } ), null, 'no rows read: nothing to take the space from' );
} );

test( 'MUST FAIL: the gap above a total is read from the row just over it, without the margins that have settings of their own', () => {
	const rows = [ inst( 'a', 0, 0, 300, 20 ), inst( 'b', 0, 32, 300, 20 ) ];
	assert.deepEqual( spaced( { stack: [ 'fee', 'total' ], own: 6 }, { fee: everyWidth( rows ), total: everyWidth( [ inst( 'c', 0, 66, 300, 30, { 'margin-top': '2px' } ) ] ) } ), { gap: '12px' } );
} );

test( 'MUST FAIL: a card that holds its own words and a button spaces them by the gap of its column', () => {
	const r = { card: everyWidth( [ inst( 'c', 0, 0, 400, 110, { 'row-gap': '10px' } ) ] ), button: everyWidth( [ inst( 'c>b', 100, 60, 200, 20 ) ] ) };
	assert.deepEqual( spaced( { stack: [ 'card', 'button' ], as: 'margin-bottom', own: 20 }, r ), { 'margin-bottom': '10px' } );
} );

test( 'MUST FAIL: two fields side by side go one under the other at the widths the draft puts them so, and only there', () => {
	const layout = { id: 'fields', abreast: [ 'town', 'code' ], root: '.fields' };
	const beside = { town: everyWidth( [ inst( 't', 0, 0, 100, 40 ) ] ), code: everyWidth( [ inst( 'c', 110, 0, 100, 40 ) ] ) };
	const of = ( reads ) => partLayouts( { layouts: [ layout ], reads } ).rules.map( ( r ) => [ r.sel, Object.fromEntries( Object.entries( r.css ).map( ( [ w, d ] ) => [ w, d[ 'grid-template-columns' ] ] ) ) ] );
	assert.deepEqual( of( beside ), [] );
	const [ one, two ] = [ 'minmax(0, 1fr)', 'repeat(2, minmax(0, 1fr))' ];
	assert.deepEqual( of( { ...beside, code: { ...beside.code, 375: [ inst( 'c', 0, 54, 100, 40 ) ] } } ), [ [ '.fields', { 1440: two, 768: two, 375: one } ] ] );
	assert.deepEqual( of( { town: beside.town } ), [], 'a field the draft does not draw says nothing' );
} );

test( 'MUST FAIL: a row the draft runs past its column takes the draft\'s side margins at those widths and none at the others', () => {
	const layout = { id: 'row', bleeds: 'row', root: '.row' };
	const of = ( phone ) => partLayouts( { layouts: [ layout ], reads: { row: { ...everyWidth( [ inst( 'r', 0, 0, 100, 40, { 'margin-left': '0px', 'margin-right': '12px' } ) ] ), 375: [ inst( 'r', 0, 0, 100, 40, phone ) ] } } } ).rules;
	assert.deepEqual( of( { 'margin-left': '-20px', 'margin-right': '-20px' } ).map( ( r ) => [ r.sel, r.css[ 1440 ], r.css[ 375 ] ] ), [ [ '.row', { 'margin-left': '0', 'margin-right': '0' }, { 'margin-left': '-20px', 'margin-right': '-20px' } ] ], 'room outside it is not the row\'s to write' );
	assert.deepEqual( of( { 'margin-left': '0px', 'margin-right': '0px' } ), [] );
} );

// The block's own two columns: what was bought in one, what is about the order in the other, an address taller than the lines beside it.
const TWO = { id: 'page', root: '.sgs-x__page', parts: { head: '.h', lines: '.l', total: '.t', address: '.a', note: '.n', link: '.k' }, joins: [ 'lines', 'total' ], extra: 'note', columns: { setting: 'twoColumns', holder: '.cols', main: { selector: '.main', parts: [ 'lines', 'total' ] }, side: { selector: '.side', parts: [ 'address', 'note', 'link' ] } }, own: { 1440: [ 'col', 'head', 'lines', 'total', 'address', 'link', 'note' ] } };
const TWO_READS = ( { note = false, wide = 1 } = {} ) => {
	const side = ( x, y ) => ( { address: [ inst( 'p>s>a', x, y, 200, 60 ) ], ...( note ? { note: [ inst( 'p>s>n', x, y + 78, 200, 30 ) ] } : {} ), link: [ inst( 'p>s>k', x, y + ( note ? 126 : 78 ), 200, 20 ) ] } );
	const main = { head: [ inst( 'p>h', 0, 0, 420, 30 ) ], lines: [ inst( 'p>l', 0, 50, 200, 200, PAINT ) ], total: [ inst( 'p>l>t', 20, 200, 160, 30 ) ] };
	const at = { 1440: wide ? { ...main, ...side( 218, 50 ) } : { ...main, ...side( 0, 268 ) }, 768: { ...main, ...side( 0, 268 ) }, 375: { ...main, ...side( 0, 268 ) } };
	return Object.fromEntries( Object.keys( at[ 768 ] ).map( ( p ) => [ p, Object.fromEntries( W.map( ( w ) => [ w, at[ w ][ p ] ] ) ) ] ) );
};

test( 'MUST FAIL: two columns the draft draws are the block\'s own, each a line of its own parts, one after the other on a narrow screen', () => {
	const got = partLayouts( { layouts: [ TWO ], reads: TWO_READS(), known: [ 'twoColumns' ] } );
	assert.deepEqual( got.settings, { twoColumns: true } );
	const cols = ruleOf( got, '.cols' );
	assert.equal( cols[ 1440 ][ 'grid-template-columns' ], 'repeat(2, minmax(0, 1fr))' );
	assert.equal( cols[ 1440 ].gap, '0 18px' );
	assert.equal( cols[ 768 ][ 'grid-template-columns' ], 'minmax(0, 1fr)' );
	assert.equal( ruleOf( got, '.side' )[ 768 ].margin, '18px 0 0 0' );
	assert.equal( ruleOf( got, '.side' )[ 1440 ].gap, '18px' );
	assert.equal( ruleOf( got, '.main' )[ 1440 ].gap, '0', 'the joined card\'s boxes touch' );
	assert.equal( ruleOf( got, '.k' )[ 1440 ][ 'grid-area' ], undefined, 'the link stands in its column, on no line of the other one' );
	assert.equal( cols[ 1440 ].margin, '20px 0 0 0' );
	const held = partLayouts( { layouts: [ TWO ], reads: TWO_READS( { note: true } ), known: [ 'twoColumns' ] } );
	assert.equal( held.rules.filter( ( r ) => /:has\(\.n\)/.test( r.sel ) && /\.k$/.test( r.sel ) ).length, 0, 'a note in its column moves nothing' );
} );

test( 'a draft in one column, or a block that has no such setting, keeps the one arrangement', () => {
	assert.deepEqual( partLayouts( { layouts: [ TWO ], reads: TWO_READS( { wide: 0 } ), known: [ 'twoColumns' ] } ).settings, {} );
	const got = partLayouts( { layouts: [ TWO ], reads: TWO_READS() } );
	assert.deepEqual( got.settings, {} );
	assert.equal( ruleOf( got, '.cols' ), undefined );
} );

test( 'what is no pair of the block\'s columns is none', () => {
	const leaf = ( name, y = 0 ) => ( { name, box: { x: 0, y, w: 1, h: 1 } } );
	const { columns } = TWO;
	const row = ( a, b ) => ( { dir: 'row', kids: [ a, b ], box: { x: 0, y: 0, w: 1, h: 1 } } );
	assert.equal( columnsOf( { columns, tree: row( leaf( 'lines' ), leaf( 'address' ) ) } ).dir, 'row' );
	assert.equal( columnsOf( { columns, tree: row( leaf( 'address' ), leaf( 'lines' ) ) } ), null, 'the side one first' );
	assert.equal( columnsOf( { columns, tree: { dir: 'col', kids: [ leaf( 'lines' ), leaf( 'address' ), leaf( 'total' ) ] } } ), null, 'a main part under a side one' );
	assert.equal( columnsOf( { columns: undefined, tree: row( leaf( 'lines' ), leaf( 'address' ) ) } ), null );
} );

// A bag line: the draft's row stretches the brand's box to the price beside it, and the name stands 2px under that box.
test( 'MUST FAIL: a line of words its row stretches is measured from the foot of its words, for the bag line\'s name under its brand', () => {
	const { blocks } = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ) ) );
	const layouts = blocks[ 'sgs/cart' ].filter( ( l ) => 'itemBrand' === l.stack?.[ 0 ] );
	const r = ( h ) => ( { itemBrand: everyWidth( [ inst( 'row>b', 0, 0, 60, h, { 'line-height': '16.5px' } ) ] ), itemName: everyWidth( [ inst( 'n', 0, 23, 300, 22 ) ] ) } );
	const [ rule ] = partLayouts( { layouts, reads: r( 21 ) } ).rules;
	assert.equal( rule.sel, '.sgs-cart__item-top + .sgs-cart__item-name', 'a name with no brand above it keeps its place' );
	assert.deepEqual( rule.css[ 1440 ], { 'margin-top': '5px' } );
	assert.deepEqual( partLayouts( { layouts, reads: r( 33 ) } ).rules, [], 'two lines of words fill their box' );
	assert.deepEqual( partLayouts( { layouts, reads: { itemName: r( 21 ).itemName } } ).rules, [], 'no brand drawn' );
} );

test( 'MUST FAIL: the panel a folding order summary opens stands the draft\'s space below its bar, at the widths that fold', () => {
	const layouts = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ), 'utf8' ) ).blocks[ 'woocommerce/checkout' ];
	const folded = ( y ) => ( { 'summary-bar': { 375: [ inst( 'p>0', 0, 0, 340, 56 ) ] }, 'summary-panel': { 375: [ inst( 'p>1', 0, y, 340, 300 ) ] } } );
	const got = partLayouts( { layouts, reads: folded( 72 ) } );
	assert.deepEqual( got.rules.map( ( r ) => [ r.sel, r.css ] ), [ [ '.wc-block-components-checkout-order-summary__content.is-open', { 375: { 'margin-top': '16px' } } ] ] );
	assert.deepEqual( partLayouts( { layouts, reads: folded( 56 ) } ).rules, [], 'a panel drawn flush under its bar takes no margin' );
	assert.deepEqual( partLayouts( { layouts, reads: { 'summary-panel': { 1440: [ inst( 'p>1', 0, 0, 340, 300 ) ] } } } ).rules, [], 'a layout with no bar takes none' );
} );

// A part the block's stylesheet gives its holder's gap (`gapFrom`): the product card's price pair inside its price row.
const CARD_LAYOUTS = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ), 'utf8' ) ).blocks[ 'sgs/product-card' ];
const PAIR = JSON.parse( fs.readFileSync( new URL( './fixtures/price-pair-gap-reads.json', import.meta.url ), 'utf8' ) ).reads;
const PAIR_SEL = '.sgs-product-card__price-group';
// The price pair and the row it stands in, each a flex box with its own gap, at every width.
const box = ( key, row, column = row, display = 'flex' ) => inst( key, 0, 0, 100, 30, { display, 'row-gap': row, 'column-gap': column } );
const pairIn = ( part, holder ) => ( { 'price-group': everyWidth( [ part ] ), 'price-row': everyWidth( [ holder ] ) } );
const pairRules = ( read ) => partLayouts( { layouts: CARD_LAYOUTS, reads: read } ).rules;

test( 'a price pair the draft spaces apart from its row takes its own gap at every width, as the reader recorded it', () => {
	const rules = pairRules( PAIR );
	assert.equal( rules.length, 1 );
	assert.equal( rules[ 0 ].sel, PAIR_SEL );
	assert.deepEqual( rules[ 0 ].css, { 1440: { gap: '8px' }, 768: { gap: '8px' }, 375: { gap: '8px' } } );
	assert.equal( rules[ 0 ].perCard, true );
	assert.equal( layoutProps( rules[ 0 ] ).length, 1, 'the Custom CSS writer takes it' );
} );

test( 'a pair with its row\'s gap, or drawn as the row itself, gets no rule', () => {
	assert.deepEqual( pairRules( pairIn( box( 'r>g', '12px' ), box( 'r', '12px' ) ) ), [] );
	assert.deepEqual( pairRules( pairIn( box( 'r', '12px' ), box( 'r', '12px' ) ) ), [] );
} );

test( 'a row and a column gap of the pair\'s own are both stated, and a box that is not flex or grid states none', () => {
	assert.deepEqual( pairRules( pairIn( box( 'r>w>g', '4px', '10px', 'inline-flex' ), box( 'r', 'normal', '20px' ) ) )[ 0 ].css[ 375 ], { gap: '4px 10px' } );
	assert.deepEqual( pairRules( pairIn( box( 'r>g', 'normal', 'normal', 'block' ), box( 'r', '12px' ) ) ), [] );
} );

test( 'the gap rule of a loop-card read lands on the cards it was read for and on no other copy of the block', () => {
	const rules = pairRules( pairIn( box( 'r>g', '8px' ), box( 'r', '12px' ) ) );
	const nodes = [ { index: 0, name: 'sgs/product-card', parent: null, targets: [] }, { index: 1, name: 'sgs/product-card', parent: null, targets: [] } ];
	const flat = [ { name: 'sgs/product-card', attributes: {} }, { name: 'sgs/product-card', attributes: {} } ];
	const db = { prepare: () => ( { get: () => ( { 1: 1 } ), all: () => [] } ) };
	const got = partCssWrites( { looks: [], layouts: [ { surface: 's', block: 'sgs/product-card', rules, only: [ 1 ] } ], nodes, flat, refOf: () => 'r', reads: { widths: {} }, db, unmapped: [], sheet: () => [] } );
	assert.equal( flat[ 0 ].attributes.sgsCustomCss, undefined );
	assert.match( flat[ 1 ].attributes.sgsCustomCss, /\.sgs-product-card__price-group\s*\{[^}]*gap:\s*8px/ );
	assert.ok( got.writes.every( ( w ) => 1 === w.index ) );
} );
