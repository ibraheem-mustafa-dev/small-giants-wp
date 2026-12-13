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

function propose() {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: 'mamas-munches-redesign', repo: REPO } );
		return proposeSkeleton( { inventory: read( 'mamas-help.inventory.json' ), facts, surface: 'help', surfaceKind: 'page', surfaceName: 'Help', db, factRecord: read( 'mamas-help.record.json' ), motion: new Set(), openers: {}, rootComponent: 'Help' } );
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
test( 'R077: the accordion\'s chip settings are read at the draft\'s chips at the position each calibrated slot names', () => {
	const A = '.sgs-accordion__filter-chips > .sgs-accordion__filter-chip';
	const cal = { filterChipBackground: { slot: `${ A }:nth-of-type(2)` }, filterChipColour: { slot: `${ A }:nth-of-type(2)` }, filterChipColourPressed: { slot: `${ A }:nth-of-type(1)` }, filterChipsJustify: { slot: '' } };
	const r = runWidgets( page(), LOGIC(), { calSettings: ( slug ) => ( 'sgs/accordion' === slug ? cal : {} ) } );
	const slots = accOf( r ).draftSlots || {};
	const chipSlots = Object.entries( slots ).filter( ( [ k ] ) => k.includes( 'filter-chip' ) );
	assert.deepEqual( chipSlots.map( ( [ k ] ) => k ).sort(), [ `${ A }:nth-of-type(2)` ], 'the resting settings share the second chip\'s path; the selected-state setting is not a resting one' );
	assert.deepEqual( chipSlots[ 0 ][ 1 ], { tpl: 'Root/3#1' }, 'read at the second chip' );
	assert.equal( Object.keys( accOf( runWidgets( page(), LOGIC() ) ).draftSlots || {} ).filter( ( k ) => k.includes( 'filter-chip' ) ).length, 0, 'with no calibration no chip is read' );
} );

test( 'R077 control: a first chip beside chips that are not the items\' categories is no All chip, so no filterAllLabel', () => {
	const odd = N( 'section', {}, [ N( 'div', {}, [ N( 'button', { loop: { list: 'cats', as: 'c', copies: 3 }, click: 'c.pick', attrs: { 'aria-pressed': '{{ c.on }}' }, words: ( i ) => [ 'Everything', 'Orders', 'Bogus' ][ i ], text: 'c.label' } ) ] ), accordion() ] );
	const acc = accOf( runWidgets( odd, LOGIC() ) );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.equal( acc.attributes.filterAllLabel, undefined );
} );
test( 'R077: an accordion that shares its parent with a count line (no host element of its own) takes the filter and reads its chips too', () => {
	const A = '.sgs-accordion__filter-chips > .sgs-accordion__filter-chip';
	const shared = N( 'section', {}, [ chips(), accordion( N( 'p', { words: '3 answers' } ) ) ] );
	const r = runWidgets( shared, LOGIC(), { calSettings: ( slug ) => ( 'sgs/accordion' === slug ? { filterChipBackground: { slot: `${ A }:nth-of-type(2)` } } : {} ) } );
	const acc = accOf( r );
	assert.equal( acc.attributes.filterEnabled, true );
	assert.deepEqual( acc.draftSlots?.[ `${ A }:nth-of-type(2)` ], { tpl: 'Root/3#1' } );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/option-picker' === n.name ).length, 0 );
} );
