// Fix card R077: chips that narrow an accordion become the accordion's own filter (MM-085).
// Mama's Help page: six category chips whose choice narrows the 12 questions the draft's logic filters by that state key. The rule
// optionSetFilter keeps them as an sgs/option-picker and hands the wiring to "the site build", which nothing carries out, while
// sgs/accordion has its own filter (filterEnabled, filterChips, filterSearch, each item's category).
// Inputs: Mama's saved Help inventory and the fact record's Help elements (the record is gitignored: the slice is copied to
// tests/fixtures/fix-R077/), proposed offline with the real facts, framework DB and the committed draft logic.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { N } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets } from './fix-skeleton-helper.mjs';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const FIX = path.join( HERE, 'fixtures', 'fix-R077' );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( FIX, f ), 'utf8' ) );
const db = openDb();
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );

function propose( edit ) {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: 'mamas-munches-redesign', repo: REPO } );
		const inventory = read( 'mamas-help.inventory.json' );
		edit?.( inventory );
		return proposeSkeleton( { inventory, facts, surface: 'help', surfaceKind: 'page', surfaceName: 'Help', db, factRecord: read( 'mamas-help.record.json' ), motion: new Set(), openers: {}, rootComponent: 'Help' } );
	} finally {
		console.log = log;
	}
}

test( 'harness: the help page builds one accordion of 12 items, each item carrying its category', () => {
	const r = propose();
	const acc = nodes( r.skeleton ).filter( ( n ) => 'sgs/accordion' === n.name );
	assert.equal( acc.length, 1 );
	assert.equal( acc[ 0 ].innerBlocks.length, 12 );
	assert.equal( acc[ 0 ].innerBlocks[ 0 ].attributes.category, 'Ordering & delivery' );
} );

test( 'MUST FAIL: the chips that narrow the accordion are the accordion\'s own filter, not a second option picker', () => {
	const r = propose();
	const acc = nodes( r.skeleton ).find( ( n ) => 'sgs/accordion' === n.name );
	assert.equal( acc.attributes.filterEnabled, true, `sgs/accordion filterEnabled is ${ JSON.stringify( acc.attributes.filterEnabled ) } (attributes ${ JSON.stringify( acc.attributes ) })` );
	const pickers = nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name );
	assert.equal( pickers.length, 0, `${ pickers.length } sgs/option-picker kept for the chips the accordion filters by` );
} );

// ---- the same rule on a synthetic draft: an accordion that is its parent's only content (a host element), chips above it ----
const LOGIC = ( filterBy = 'cat' ) => `class Component {
	state = { cat: 'All', open: {} };
	renderVals() {
		const { cat } = this.state;
		const all = [ { q: 'When?', a: 'Soon.', c: 'Orders' }, { q: 'Where?', a: 'Here.', c: 'Orders' }, { q: 'How?', a: 'Fast.', c: 'Payment' } ];
		const faqs = all.filter( ( f ) => 'All' === ${ filterBy } || f.c === ${ filterBy } ).map( ( f, i ) => ( { ...f, open: !! this.state.open[ i ], toggle: () => this.setState( { open: { ...this.state.open, [ i ]: ! this.state.open[ i ] } } ) } ) );
		const cats = [ 'All', 'Orders', 'Payment' ].map( ( c ) => ( { label: c, on: cat === c, pick: () => this.setState( { cat: c } ) } ) );
		return { faqs, cats };
	}
}`;
const WORDS = [ 'When?', 'Where?', 'How?' ];
const chips = ( first = 'All' ) => N( 'div', {}, [ N( 'button', { loop: { list: 'cats', as: 'c', copies: 3 }, click: 'c.pick', attrs: { 'aria-pressed': '{{ c.on }}' }, words: ( i ) => [ first, 'Orders', 'Payment' ][ i ], text: 'c.label' } ) ] );
const accordion = ( ...before ) => N( 'div', {}, [ ...before, N( 'div', { loop: { list: 'faqs', as: 'f', copies: 3 } }, [
	N( 'button', { click: 'f.toggle' }, [ N( 'span', { words: ( i ) => WORDS[ i ], text: 'f.q', style: 'font-size:18px;font-weight:700;display:block' } ), N( 'span', { words: ( i ) => [ 'Orders', 'Orders', 'Payment' ][ i ], text: 'f.c', style: 'font-size:12px;display:block' } ) ] ),
	N( 'div', { ifOn: '{{ f.open }}', shownIn: [ 0 ], words: ( i ) => [ 'Soon.', 'Here.', 'Fast.' ][ i ], text: 'f.a' } ),
] ) ] );
const page = ( first ) => N( 'section', {}, [ chips( first ), accordion() ] );
const accOf = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/accordion' === n.name );

test( 'R077: chips that narrow an accordion on its own host element are its filter; the chips are absorbed, the draft\'s All chip is the block\'s default', () => {
	const r = runWidgets( page(), LOGIC() );
	const acc = accOf( r );
	assert.ok( acc, 'no accordion' );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.equal( acc.attributes.filterSearch, false, 'the block\'s own search box stays off: the draft draws none for this list' );
	assert.equal( acc.attributes.filterAllLabel, undefined, 'All is the block\'s own default label' );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name ).length, 0 );
	assert.ok( r.proposal.rows.filter( ( x ) => 'button' === x.tag && x.rule === 'accordion' && x.action === 'absorbed' ).length >= 3, 'the chips are absorbed' );
} );
test( 'R077: a first chip that is not the block\'s "All" label becomes filterAllLabel', () => {
	assert.equal( accOf( runWidgets( page( 'Everything' ), LOGIC() ) ).attributes.filterAllLabel, 'Everything' );
} );
test( 'R077 control: chips whose choice narrows no accordion list stay an option picker, with the filter hand-over', () => {
	const r = runWidgets( page(), LOGIC( '\'All\'' ) );
	assert.equal( accOf( r ).attributes.filterEnabled, undefined );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name ).length, 1 );
} );
test( 'R077 control: with the rule removed the chips stay the option picker', () => {
	const r = runWidgets( page(), LOGIC(), { off: [ 'accordion.filter' ] } );
	assert.equal( accOf( r ).attributes.filterEnabled, undefined );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name ).length, 1 );
} );
test( 'R077: the accordion names its filter\'s draft elements for the surface that reads their look, and reads no chip itself', () => {
	const cal = { filterChipBackground: { slot: '.sgs-accordion__chips > .sgs-accordion__chip:nth-of-type(1)' } };
	const acc = accOf( runWidgets( page(), LOGIC(), { calSettings: ( slug ) => ( 'sgs/accordion' === slug ? cal : {} ) } ) );
	assert.deepEqual( acc.draftFilter, { 'accordion-filter-row': { dc: 'Root', tpl: '2' } } );
	assert.equal( Object.keys( acc.draftSlots || {} ).filter( ( k ) => k.includes( 'chip' ) ).length, 0, 'the first chip is the pressed one: it is never read as the resting look' );
} );

// ---- the filter's search box and count line ----
const SEARCH_LOGIC = ( { count = 'shown.length + \' answers\'' } = {} ) => `class Component {
	state = { q: '', email: '', cat: 'All', open: {} };
	renderVals() {
		const S = this.state, email = S.email;
		const q = S.q.trim().toLowerCase();
		const all = [ { q: 'When?', a: 'Soon.', c: 'Orders' }, { q: 'Where?', a: 'Here.', c: 'Orders' }, { q: 'How?', a: 'Fast.', c: 'Payment' } ];
		const shown = all.filter( ( f ) => ( 'All' === S.cat || f.c === S.cat ) && ( ! q || f.q.toLowerCase().includes( q ) ) );
		return {
			q: S.q, onQ: ( e ) => this.setState( { q: e.target.value } ), email, onEmail: ( e ) => this.setState( { email: e.target.value } ),
			countText: ${ count },
			faqs: shown.map( ( f, i ) => ( { ...f, open: !! S.open[ i ], toggle: () => this.setState( { open: { ...S.open, [ i ]: ! S.open[ i ] } } ) } ) ),
			cats: [ 'All', 'Orders', 'Payment' ].map( ( c ) => ( { label: c, on: S.cat === c, pick: () => this.setState( { cat: c } ) } ) ),
		};
	}
}`;
const field = ( handler = 'onQ' ) => N( 'label', { style: 'position:relative;display:block' }, [ N( 'input', { attrs: { onChange: `{{ ${ handler } }}`, placeholder: 'Search, e.g. delivery', 'aria-label': 'Search FAQs' } } ) ] );
const count = ( words = '3 answers' ) => N( 'div', { words, text: 'countText' } );
const searchPage = ( { before = [ field(), chips() ], line = count() } = {} ) => N( 'section', {}, [ N( 'div', {}, before ), accordion( line ) ] );
const names = ( r ) => nodes( r.skeleton ).map( ( n ) => n.name );

test( 'MUST FAIL: a search box that narrows the accordion and the line that counts it are the accordion\'s own filter', () => {
	const r = runWidgets( searchPage(), SEARCH_LOGIC() );
	const acc = accOf( r );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.equal( acc.attributes.filterSearch, true );
	assert.equal( acc.attributes.filterChips, undefined, 'the chips are drawn, the block\'s own default' );
	assert.equal( acc.attributes.filterSearchPlaceholder, 'Search, e.g. delivery' );
	assert.equal( acc.attributes.filterSearchLabel, 'Search FAQs' );
	assert.equal( acc.attributes.filterCountTemplate, undefined, '"3 answers" is the block\'s own default wording' );
	assert.equal( names( r ).filter( ( n ) => /^sgs\/form-field/.test( n ) ).length, 0, 'no second, unwired search box' );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => /answers/.test( JSON.stringify( n.attributes || {} ) ) ).length, 0, 'the count is printed once, by the accordion' );
	assert.deepEqual( Object.keys( acc.draftFilter ).sort(), [ 'accordion-filter-box', 'accordion-filter-count', 'accordion-filter-row', 'accordion-filter-search' ] );
} );
test( 'MUST FAIL: a search box with no chips is a filter with its chips off; a count worded its own way keeps its words', () => {
	const acc = accOf( runWidgets( searchPage( { before: [ field() ], line: count( '3 questions found' ) } ), SEARCH_LOGIC( { count: 'shown.length + \' questions found\'' } ) ) );
	assert.equal( acc.attributes.filterSearch, true );
	assert.equal( acc.attributes.filterChips, false );
	assert.equal( acc.attributes.filterCountTemplate, '{count} questions found' );
} );
test( 'control: a field whose typing narrows nothing stays a form field, and a number that counts another list stays text', () => {
	const r = runWidgets( searchPage( { before: [ field( 'onEmail' ), chips() ] } ), SEARCH_LOGIC( { count: 'all.length + \' answers\'' } ) );
	const acc = accOf( r );
	assert.equal( acc.attributes.filterEnabled, true, 'the chips still filter' );
	assert.equal( acc.attributes.filterSearch, false );
	assert.equal( names( r ).filter( ( n ) => /^sgs\/form-field/.test( n ) ).length, 1 );
	assert.deepEqual( Object.keys( acc.draftFilter ), [ 'accordion-filter-row' ] );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => /answers/.test( JSON.stringify( n.attributes || {} ) ) ).length, 1 );
} );
test( 'MUST FAIL: the real help page: its search box, its chips and its count are the accordion\'s filter', () => {
	const r = propose();
	const acc = nodes( r.skeleton ).find( ( n ) => 'sgs/accordion' === n.name );
	assert.equal( acc.attributes.filterSearch, true, JSON.stringify( acc.attributes ) );
	assert.equal( acc.attributes.filterSearchPlaceholder, 'Search, e.g. fenugreek, delivery, gift' );
	assert.equal( acc.attributes.filterSearchIcon, 'search' );
	assert.deepEqual( acc.draftFilter, { 'accordion-filter-row': { dc: 'Root', tpl: '19' }, 'accordion-filter-search': { dc: 'Root', tpl: '18' }, 'accordion-filter-box': { dc: 'Root', tpl: '13' }, 'accordion-filter-icon': { dc: 'Root', tpl: '14' }, 'accordion-filter-count': { dc: 'Root', tpl: '24' } } );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/form-field-text' === n.name ).length, 0 );
	assert.equal( acc.draftPieceParts[ 'accordion-filter-row' ].length, 7, 'the row and its six chips' );
	assert.deepEqual( r.problems.filter( ( p ) => /Help\/(13|14|18|19|21|24)#/.test( p ) ), [], 'the filter\'s elements count as read' );
} );
test( 'MUST FAIL: the search icon takes the size and inset at which the library glyph\'s ink matches the draft\'s own drawing', () => {
	const acc = nodes( propose().skeleton ).find( ( n ) => 'sgs/accordion' === n.name );
	// The draft: a 20px drawing 20px in, its ink 16 of 24 units from unit 4. The library's search glyph: 18 of 24 units from unit 3.
	// A setting that paints travels in the node's decided values, which Fill writes.
	assert.equal( acc.decided?.filterSearchIconSize, '17.8px' );
	assert.equal( acc.decided?.filterSearchIconOffset, '21.1px' );
} );

test( 'control: a drawing whose ink already matches the block\'s own search icon writes no size and no inset', () => {
	const drawnAsTheBlockDoes = ( { elements } ) => {
		const mark = elements.find( ( e ) => 'svg' === e.tag && 'Root/15#0' === e.key );
		const field = elements.find( ( e ) => 'Root/18#0' === e.key );
		mark.snippet = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>';
		Object.entries( mark.box ).forEach( ( [ w, box ] ) => ( box.x = field.box[ w ].x + 16 ) );
	};
	const acc = nodes( propose( drawnAsTheBlockDoes ).skeleton ).find( ( n ) => 'sgs/accordion' === n.name );
	assert.equal( acc.attributes.filterSearchIcon, 'search' );
	assert.equal( acc.decided?.filterSearchIconSize, undefined );
	assert.equal( acc.decided?.filterSearchIconOffset, undefined );
} );
test( 'R077 control: a first chip beside chips that are not the items\' categories is no All chip, so no filterAllLabel', () => {
	const odd = N( 'section', {}, [ N( 'div', {}, [ N( 'button', { loop: { list: 'cats', as: 'c', copies: 3 }, click: 'c.pick', attrs: { 'aria-pressed': '{{ c.on }}' }, words: ( i ) => [ 'Everything', 'Orders', 'Bogus' ][ i ], text: 'c.label' } ) ] ), accordion() ] );
	const acc = accOf( runWidgets( odd, LOGIC() ) );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.equal( acc.attributes.filterAllLabel, undefined );
} );
test( 'R077: an accordion that shares its parent with a count line (no host element of its own) takes the filter and names its chips too', () => {
	const shared = N( 'section', {}, [ chips(), accordion( N( 'p', { words: '3 answers' } ) ) ] );
	const r = runWidgets( shared, LOGIC() );
	const acc = accOf( r );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.deepEqual( acc.draftFilter, { 'accordion-filter-row': { dc: 'Root', tpl: '2' } } );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name ).length, 0 );
} );
