// The hover looks of a part that no setting holds (lib/part-look-hover-css.mjs). The account and sign-in clones had no hover on the View order
// pill, the Save buttons, the order cards, the menu tabs or the chat panel: a part was read hovered only where a hover setting exists for it, so a
// hover with no setting was neither written nor reported.
// Run: node --test tests/part-look-hover-css.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';
import { READ_PROPS, noSettingFor } from '../lib/fill-part-look.mjs';
import { readHover } from '../lib/part-look-hover.mjs';
import { heldHover, hoverLooks, sheetHovers, transformText } from '../lib/part-look-hover-css.mjs';

const VOCAB = statesVocabulary( openDb() ).rows;
const PAGE = `<!doctype html><html><head><style>
body{margin:0;font:16px sans-serif;color:#111}
button{border:0;background:#ffd;color:#111}
.pill{border:2px solid #111;transition:transform .2s,background .2s}
.pill:hover{background:#fc0;transform:translate(-2px,-2px);box-shadow:5px 5px 0 #111}
.pill:active{transform:translate(3px,3px);box-shadow:0 0 0 #111}
.lift:hover{transform:translate(0,-4px)}.lift:active{transform:none}
.tab:not(.on):hover{transform:translate(-2px,-2px)}
.tab.on{transform:translate(-1px,-1px)}
.row:hover .words{color:#b00020}
.odd:nth-child(2):hover{color:#b00020}.odd:hover{color:#00b020}
.line{text-decoration:underline}.line:hover{text-decoration:none;border-color:#b00020}
@media (min-width:100px){.deep:is(.deep,.x):hover{opacity:.5}}
</style></head><body><button class="pill">View</button><button class="tab">A</button><button class="tab on">B</button><div class="row"><p class="words">W</p></div><div><i class="odd">1</i><i class="odd">2</i></div><a class="line" href="#">L</a><p class="still">S</p><p class="deep">D</p><button class="lift">U</button></body></html>`;
const BASE = Object.fromEntries( READ_PROPS.map( ( p ) => [ p, '' ] ) );
let browser;
let found;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch( { headless: true } );
	const page = await ( await browser.newContext( { viewport: { width: 1200, height: 900 } } ) ).newPage();
	await page.setContent( PAGE );
	const at = async ( selector ) => page.evaluate( ( [ sel, props ] ) => [ ...document.querySelectorAll( sel ) ].map( ( el ) => {
		const path = [];
		for ( let e = el; e !== document.body; e = e.parentElement ) {
			path.unshift( `${ e.tagName.toLowerCase() }:${ [ ...e.parentElement.children ].indexOf( e ) }` );
		}
		const s = getComputedStyle( el );
		return { key: path.join( '>' ), tag: el.tagName.toLowerCase(), text: el.textContent, box: {}, styles: Object.fromEntries( props.map( ( p ) => [ p, s.getPropertyValue( p ) ] ) ) };
	} ), [ selector, [ ...Object.keys( BASE ), 'transform', 'opacity', 'border-top-color', 'border-top-width', 'border-top-style' ].filter( ( p ) => ! p.includes( ':' ) ) ] );
	found = {};
	for ( const [ part, selector ] of Object.entries( { pill: '.pill', tab: '.tab:not(.on)', tabOpen: '.tab.on', words: '.words', odd: '.odd', line: '.line', still: '.still', deep: '.deep', lift: '.lift' } ) ) {
		found[ part ] = await at( selector );
	}
	await readHover( { page, found, parts: [ 'words' ], rows: VOCAB } );
} );
after( () => browser?.close() );

const reads = ( ...parts ) => Object.fromEntries( parts.map( ( p ) => [ p, Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ w, found[ p ] ] ) ) ] ) );
const read = ( part, instances ) => noSettingFor( { block: 'sgs/account', part, partRows: [], instances, selector: null } );
const run = ( parts, over = {} ) => hoverLooks( { block: 'sgs/account', reads: reads( ...parts ), selectors: Object.fromEntries( parts.map( ( p ) => [ p, `.${ p }` ] ) ), read, ...over } );
const said = ( got ) => Object.fromEntries( got.looks.filter( ( l ) => 'hover' === l.state ).map( ( l ) => [ `${ l.part } ${ l.property }`, l.draft[ 1440 ] ] ) );

test( 'MUST FAIL: every located part is read under the pointer, with no list of parts, and each look its hover changes is written with its transition', () => {
	const got = run( [ 'pill' ] );
	assert.deepEqual( Object.keys( said( got ) ), [ 'pill background-color', 'pill box-shadow', 'pill transform' ] );
	assert.equal( said( got )[ 'pill background-color' ], '#FFCC00' );
	assert.equal( said( got )[ 'pill transform' ], 'translate(-2px, -2px)' );
	assert.equal( said( got )[ 'pill box-shadow' ].x, 5 );
	const [ timing ] = got.looks.filter( ( l ) => 'transition' === l.property );
	assert.deepEqual( [ timing.state, timing.draft[ 1440 ] ], [ 'rest', 'transform 0.2s, background 0.2s' ] );
	assert.equal( found.pill[ 0 ].hover, undefined, 'the whole hovered look stays with the parts that ask for it' );
} );

test( 'MUST FAIL: the part a hover does not move keeps its own place under the wider rule', () => {
	const got = run( [ 'tab', 'tabOpen' ], { selectors: { tab: '.tab', tabOpen: '.tab.on' } } );
	assert.deepEqual( said( got ), { 'tab transform': 'translate(-2px, -2px)', 'tabOpen transform': 'translate(-1px, -1px)' } );
	assert.deepEqual( got.looks.map( ( l ) => [ l.part, !! l.still ] ), [ [ 'tab', false ], [ 'tabOpen', true ] ] );
	assert.deepEqual( Object.keys( said( run( [ 'tab', 'tabOpen' ], { selectors: { tab: '.tab', tabOpen: '.other' }, beyond: { tabOpen: { selector: 'li.on > a', like: 'tab' } } } ) ) ), [ 'tab transform', 'tabOpen transform' ], 'a part beside another too' );
	assert.deepEqual( Object.keys( said( run( [ 'tab', 'tabOpen' ], { selectors: { tab: '.tab', tabOpen: '.table' } } ) ) ), [ 'tab transform' ], 'a class that only starts alike is another part' );
} );

test( 'a hover that belongs to an element round the part, and one its copies do not share, are not written as the part\'s', () => {
	assert.equal( found.words[ 0 ].hover.color, 'rgb(176, 0, 32)', 'the words do change under the pointer' );
	assert.equal( found.words[ 0 ].hovered, undefined );
	assert.deepEqual( run( [ 'words' ] ).looks, [] );
	const odd = run( [ 'odd' ] );
	assert.deepEqual( odd.looks, [] );
	assert.match( odd.notes[ 0 ], /^odd: its copies differ in color under the pointer/ );
} );

test( 'a look the hover takes off is written as nothing; a line with no width has no colour to change', () => {
	assert.deepEqual( said( run( [ 'line' ] ) ), { 'line text-decoration': 'none' } );
	assert.deepEqual( said( run( [ 'deep' ] ) ), { 'deep opacity': '0.5' }, 'a rule inside a query, with a list in its selector' );
} );

test( 'MUST FAIL: a part the draft leaves still and the block\'s stylesheet hovers is held still', () => {
	const sheet = [ { selectors: [ '.still:hover' ], body: 'text-decoration: underline; margin: 0' }, { selectors: [ '.still.is-on:hover' ], body: 'color: red' }, { selectors: [ '.stillness:hover', '.still:hover .x' ], body: 'opacity: 0' } ];
	assert.deepEqual( [ ...sheetHovers( sheet, 'still' ) ], [ 'text-decoration', 'color' ] );
	assert.deepEqual( said( run( [ 'still' ], { sheet } ) ), { 'still text-decoration': 'none', 'still color': '#111111' } );
	assert.deepEqual( run( [ 'still' ], { sheet, held: () => new Set( [ 'text-decoration', 'color' ] ) } ).looks, [] );
} );

test( 'MUST FAIL: a look a hover setting or a button preset holds is left to it', () => {
	const rows = [ { attr_name: 'pillBgHover', css_element: 'pill', css_state: 'hover', css_property: 'background-color' }, { attr_name: 'pillBg', css_element: 'pill', css_state: null, css_property: 'box-shadow' } ];
	const held = ( writes, buttons = [] ) => [ ...heldHover( { part: 'pill', rows, writes, buttons } ) ];
	assert.deepEqual( held( [ { attr: 'pillBgHover', part: 'pill', property: 'background-color' }, { attr: 'pillBg', part: 'pill', property: 'box-shadow' } ] ), [ 'background-color' ] );
	assert.deepEqual( held( [ { attr: 'pillHoverLiftDistance', part: 'pill', property: 'transform (hover)' }, { attr: 'x', part: 'other', property: 'color (hover)' } ] ), [ 'transform' ] );
	assert.deepEqual( held( [], [ { part: 'pill', preset: 'primary' } ] ), [ 'background-color', 'color', 'border-color', 'transform' ] );
	assert.deepEqual( held( [], [ { part: 'pill', preset: null } ] ), [] );
	assert.deepEqual( Object.keys( said( run( [ 'pill' ], { held: () => new Set( [ 'background-color' ] ) } ) ) ), [ 'pill box-shadow', 'pill transform' ] );
} );

test( 'MUST FAIL: parts read from one draft element share its one hover: an inner part leaves it to the outer, and what a setting of one holds is held for all', () => {
	const named = Object.fromEntries( Object.entries( reads( 'pill' ).pill ).map( ( [ w, l ] ) => [ w, l.map( ( i ) => ( { ...i, named: 'Root/9#0' } ) ) ] ) );
	const at = ( selectors, held = () => new Set(), boxed = () => false ) => said( hoverLooks( { block: 'sgs/account', read, held, boxed, selectors, reads: Object.fromEntries( Object.keys( selectors ).map( ( p ) => [ p, named ] ) ) } ) );
	assert.deepEqual( Object.keys( at( { row: 'table .row', cell: 'table .row > td' } ) ), [ 'row background-color', 'row box-shadow', 'row transform' ], 'a basket row and its cells' );
	assert.deepEqual( Object.keys( at( { row: '.row', rows: '.rows td' } ) ).length, 6, 'a class that only starts alike is no outer part' );
	const button = ( part ) => new Set( 'button' === part ? [ 'background-color', 'box-shadow', 'transform' ] : [] );
	assert.deepEqual( at( { button: '.button', wrap: '.actions', words: '.label' }, button ), {}, 'a button whose settings hold the hover, its wrapper and its words' );
	const by = ( selector ) => Object.keys( at( { button: selector, wrap: '.actions', words: '.label' }, () => new Set(), ( part ) => 'button' === part ) );
	assert.deepEqual( by( '.button' ), [ 'button background-color', 'button box-shadow', 'button transform' ], 'no setting holds it: the part that draws the box takes it' );
	assert.equal( by( null ).filter( ( k ) => /^wrap/.test( k ) ).length, 3, 'a part no rule can name takes nothing from the others' );
	assert.equal( Object.keys( at( { list: '.list .order', one: '.order' }, () => new Set(), ( part ) => 'list' === part ) ).length, 6, 'the same live element in two places keeps both' );
	const two = Object.fromEntries( Object.entries( named ).map( ( [ w, l ] ) => [ w, [ ...l, ...l.map( ( i ) => ( { ...i, named: 'Root/9#1' } ) ) ] ] ) );
	const card = said( hoverLooks( { block: 'sgs/account', read, boxed: ( p ) => 'body' === p, selectors: { card: '.card', body: '.body' }, reads: { card: two, body: named } } ) );
	assert.equal( Object.keys( card ).filter( ( k ) => /^card/.test( k ) ).length, 3, 'a part that stands for one copy only takes no hover from the cards' );
} );

test( 'a setting that shifts a part under the pointer holds its move', () => {
	const rows = [ [ 'pillX', 'translate' ], [ 'pillY', 'translate-y' ] ].map( ( [ attr_name, css_property ] ) => ( { attr_name, css_element: 'pill', css_state: 'hover', css_property } ) );
	assert.deepEqual( [ ...heldHover( { part: 'pill', rows, writes: [ { attr: 'pillX', part: 'pill', property: 'translate' } ] } ) ], [ 'transform' ] );
} );

test( 'a part that wears another\'s settings with the same hover keeps it through them', () => {
	const both = { ...reads( 'pill' ), reset: reads( 'pill' ).pill };
	const held = ( part ) => new Set( 'pill' === part ? [ 'background-color', 'box-shadow' ] : [] );
	const over = { reads: both, selectors: { pill: '.pill' }, held, beyond: { reset: { hover: '.reset', like: 'pill' } } };
	const got = hoverLooks( { block: 'sgs/account', read, ...over } );
	assert.deepEqual( got.looks.filter( ( l ) => 'hover' === l.state ).map( ( l ) => [ l.selector, l.property ] ), [ [ '.pill', 'transform' ], [ '.reset', 'transform' ] ] );
} );

test( 'MUST FAIL: a part that wears all of another\'s hover takes the draft\'s transition, unless that other\'s preset paints it', () => {
	const all = ( part ) => new Set( 'pill' === part ? [ 'background-color', 'box-shadow', 'transform' ] : [] );
	const over = { block: 'sgs/account', read, held: all, reads: { ...reads( 'pill' ), reset: reads( 'pill' ).pill }, selectors: { pill: '.pill' }, beyond: { reset: { hover: '.reset', like: 'pill' } } };
	const at = ( got ) => got.looks.filter( ( l ) => 'active' !== l.state ).map( ( l ) => `${ l.selector } ${ l.property } ${ l.state }` );
	assert.deepEqual( at( hoverLooks( over ) ), [ '.pill transition rest', '.reset transition rest' ] );
	assert.deepEqual( at( hoverLooks( { ...over, timed: ( part ) => 'pill' === part } ) ), [], 'a preset reaches both' );
} );

test( 'a pure move is written as one, anything else as the browser states it', () => {
	assert.deepEqual( [ 'none', 'matrix(1, 0, 0, 1, -2, 0)', 'matrix(1.02, 0, 0, 1.02, 0, 0)', 'matrix(1, 0, 0, 1, 0, 0)' ].map( transformText ), [ 'none', 'translate(-2px, 0px)', 'matrix(1.02, 0, 0, 1.02, 0, 0)', 'none' ] );
} );

test( 'MUST FAIL: a part whose hover its own setting holds still takes the draft\'s transition, unless the block paints that too', () => {
	const timing = ( over ) => run( [ 'pill' ], over ).looks.filter( ( l ) => 'transition' === l.property ).map( ( l ) => [ l.state, l.draft[ 1440 ] ] );
	const all = { held: () => new Set( [ 'background-color', 'box-shadow', 'transform' ] ) };
	assert.deepEqual( said( run( [ 'pill' ], all ) ), {} );
	assert.deepEqual( timing( all ), [ [ 'rest', 'transform 0.2s, background 0.2s' ] ] );
	assert.deepEqual( timing( { ...all, timed: () => true } ), [], 'a button preset or a transition setting' );
	assert.deepEqual( timing( { held: () => new Set( [ 'color' ] ) } ).length, 1, 'beside the looks it writes' );
	const shared = Object.fromEntries( Object.entries( reads( 'pill' ).pill ).map( ( [ w, l ] ) => [ w, l.map( ( i ) => ( { ...i, named: 'Root/9#0' } ) ) ] ) );
	const held = ( part ) => new Set( 'button' === part ? [ 'background-color', 'box-shadow', 'transform' ] : [] );
	assert.deepEqual( hoverLooks( { block: 'sgs/account', read, held, presses: () => true, selectors: { button: '.button', words: '.label' }, reads: { button: shared, words: shared } } ).looks.map( ( l ) => `${ l.part } ${ l.property }` ), [ 'button transition' ], 'on the button, not on its words' );
} );

const pressed = ( got ) => Object.fromEntries( got.looks.filter( ( l ) => 'active' === l.state ).map( ( l ) => [ `${ l.part } ${ l.property }`, l.draft[ 1440 ] ] ) );

test( 'MUST FAIL: a part the draft presses down is written pressed, and only what the press changes', () => {
	const got = pressed( run( [ 'pill' ] ) );
	assert.deepEqual( Object.keys( got ).sort(), [ 'pill box-shadow', 'pill transform' ] );
	assert.equal( got[ 'pill transform' ], 'translate(3px, 3px)' );
	assert.equal( got[ 'pill box-shadow' ].x, 0 );
} );

test( 'a press that puts back what the hover had moved is written, and a part with no press has none', () => {
	assert.deepEqual( pressed( run( [ 'lift' ] ) ), { 'lift transform': 'none' } );
	assert.deepEqual( pressed( run( [ 'tab', 'line' ] ) ), {} );
} );

test( 'a part whose block paints the preset press itself keeps it, with its hover still written', () => {
	const got = run( [ 'pill' ], { presses: ( part ) => 'pill' === part } );
	assert.deepEqual( pressed( got ), {} );
	assert.equal( said( got )[ 'pill transform' ], 'translate(-2px, -2px)' );
} );

test( 'MUST FAIL: a part that wears a pressing button\'s settings with the same press keeps it through them; another press is its own', () => {
	const selectors = { pill: '.pill', lift: '.lift' };
	const over = ( reset, like = 'pill' ) => ( { block: 'sgs/account', read, selectors, reads: { ...reads( 'pill' ), reset }, presses: ( part ) => 'pill' === part, beyond: { reset: { hover: '.reset', like } } } );
	assert.deepEqual( pressed( hoverLooks( over( reads( 'pill' ).pill ) ) ), {} );
	assert.deepEqual( Object.keys( pressed( hoverLooks( over( reads( 'lift' ).lift ) ) ) ), [ 'reset transform', 'reset box-shadow' ], 'a draft that presses it another way' );
	assert.deepEqual( Object.keys( pressed( hoverLooks( { ...over( reads( 'pill' ).pill ), presses: () => false } ) ) ).sort(), [ 'pill box-shadow', 'pill transform', 'reset box-shadow', 'reset transform' ], 'a button whose preset does not press gives it nothing' );
} );

test( 'MUST FAIL: a part the draft does not press holds its hovered look under the press of a button it wears or narrows', () => {
	const over = ( beyond, selector = '.reset' ) => ( { block: 'sgs/account', read, selectors: { pill: '.pill', reset: selector }, reads: { ...reads( 'pill' ), reset: reads( 'tab' ).tab }, presses: ( part ) => 'pill' === part, beyond } );
	const worn = pressed( hoverLooks( over( { reset: { hover: '.reset', like: 'pill' } } ) ) );
	assert.deepEqual( Object.keys( worn ).sort(), [ 'reset box-shadow', 'reset transform' ] );
	assert.equal( worn[ 'reset transform' ], 'translate(-2px, -2px)' );
	assert.deepEqual( Object.keys( pressed( hoverLooks( over( {}, '.pill.reset' ) ) ) ).sort(), [ 'reset box-shadow', 'reset transform' ], 'a narrower selector' );
	assert.deepEqual( pressed( hoverLooks( over( {} ) ) ), {}, 'a part the press does not reach' );
} );

test( 'MUST FAIL: a still part whose resting move a setting holds through translate is held with no transform, not moved again', () => {
	const moved = found.still.map( ( i ) => {
		const styles = { ...i.styles, transform: 'matrix(1, 0, 0, 1, -2, -2)' };
		return { ...i, styles, hovered: { styles, changed: [], transition: '' } };
	} );
	const over = { block: 'sgs/account', read, reads: { still: { 1440: moved } }, selectors: { still: '.still' }, sheet: [ { selectors: [ '.still:hover' ], body: 'transform:translateY(-2px)' } ] };
	const held = ( more ) => hoverLooks( { ...over, ...more } ).looks.map( ( l ) => [ l.property, l.draft[ 1440 ] ] );
	assert.deepEqual( held( {} ), [ [ 'transform', 'translate(-2px, -2px)' ] ], 'a part that rests through transform keeps that transform' );
	assert.deepEqual( held( { shifted: () => true } ), [ [ 'transform', 'none' ] ] );
} );
