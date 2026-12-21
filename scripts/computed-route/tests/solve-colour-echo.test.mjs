// Solve's half of the colour echo (Spec 48 FR-48-8): a burger's colour setting paints the button and, through currentColor, its bars. The
// draft's "Menu" word is black only because the browser colours a button's text so (no rule declares a colour), while the bars declare
// #141414. Fill took #141414 for the setting and recorded it in the origin map; Solve must judge the word against that choice, not write
// the browser's black over the bars.
// Run: node --test tests/solve-colour-echo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeRound } from '../solve.mjs';
import { echoesByRef } from '../lib/solve-loop-body.mjs';
import { echoedTarget } from '../lib/solve-colour-echo.mjs';
import { echoRecord, withEchoes } from '../lib/fill-colour-echo.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const BURGER = '.sgs-nav-bar-menu__toggle-wrap > .sgs-nav-bar-menu__burger';
const TEXT = `${ BURGER } > .sgs-nav-bar-menu__burger-text`;
const BAR = `${ BURGER } > .sgs-nav-bar-menu__burger-icon > .sgs-nav-bar-menu__burger-bar:nth-of-type(1)`;
const cal = () => ( { elements: { '': {}, [ BURGER ]: {}, [ TEXT ]: {}, [ BAR ]: {} }, settings: { burgerColour: { slot: BURGER, property: 'color', reaches: [ BAR, TEXT ] } } } );
const tree = () => [ { name: 'sgs/nav-bar-menu', attributes: { className: 'cr-ref-h-4' } } ];
const row = { kind: 'style', key: 'color', draft: 'rgb(0, 0, 0)', live: 'rgb(20, 20, 20)', ref: 'cr-ref-h-4', path: TEXT };
const runAt = ( width, diffs, declared = {} ) => ( { state: 'top', width, pairs: { word: { draft: { styles: { color: 'rgb(0, 0, 0)' }, declared }, diffs } } } );
// The burger is drawn at 768 only: the other widths read no draft element for the word.
const gone = ( width ) => ( { state: 'top', width, pairs: { word: { draft: { missing: true }, diffs: [] } } } );
const report = ( declared ) => ( { runs: [ gone( 375 ), runAt( 768, [ { ...row } ], declared ), gone( 1440 ) ] } );
const echoes = { 'cr-ref-h-4': [ { slot: BURGER, prop: 'color', at: { 768: 'rgb(20, 20, 20)' } } ] };
const opts = { db, snapshot, log: [], stateMap: { top: null }, calFor: cal, round: 1 };

test( 'MUST FAIL: the browser-default black of the word is not written over the bars; negative control: with no echo it is', () => {
	const kept = tree();
	const r = writeRound( report(), kept, { ...opts, echoes } );
	assert.deepEqual( r.writes, [], 'nothing written' );
	assert.equal( kept[ 0 ].attributes.burgerColour, undefined, 'the setting is not given the browser black' );
	assert.deepEqual( Object.values( r.gaps ).map( ( g ) => g.gap ), [ 'ua-default' ], 'reported as the browser default' );
	const free = tree();
	const w = writeRound( report(), free, opts );
	assert.deepEqual( w.writes.map( ( x ) => x.attr ), [ 'burgerColour' ], 'negative control: with no echo Solve writes the draft read' );
	assert.match( String( free[ 0 ].attributes.burgerColour ), /000000/i );
} );

test( 'MUST FAIL: a colour the word\'s own draft element declares is the draft\'s value, whatever the echo says', () => {
	const kept = tree();
	const r = writeRound( report( { color: '#000000' } ), kept, { ...opts, echoes } );
	assert.deepEqual( r.writes.map( ( x ) => x.attr ), [ 'burgerColour' ] );
	assert.match( String( kept[ 0 ].attributes.burgerColour ), /000000/i );
} );

test( 'MUST FAIL: where the page does not yet paint the declared colour, that colour is written, not the browser default', () => {
	const kept = tree();
	const rep = report();
	rep.runs[ 1 ].pairs.word.diffs[ 0 ].live = 'rgb(200, 0, 0)';
	const r = writeRound( rep, kept, { ...opts, echoes } );
	assert.deepEqual( r.writes.map( ( x ) => x.attr ), [ 'burgerColour' ] );
	assert.match( String( kept[ 0 ].attributes.burgerColour ), /141414/i, 'the bars\' declared colour' );
	assert.doesNotMatch( String( kept[ 0 ].attributes.burgerColour ), /000000/i );
} );

test( 'an echo on another element, or a colour that is not the echoed property, does not touch the row', () => {
	const other = writeRound( report(), tree(), { ...opts, echoes: { 'cr-ref-h-9': echoes[ 'cr-ref-h-4' ] } } );
	assert.deepEqual( other.writes.map( ( x ) => x.attr ), [ 'burgerColour' ], 'another node\'s echo' );
	const elsewhere = { 'cr-ref-h-4': [ { slot: '.sgs-nav-bar-menu__bar', prop: 'color', at: { 768: 'rgb(20, 20, 20)' } } ] };
	assert.deepEqual( writeRound( report(), tree(), { ...opts, echoes: elsewhere } ).writes.map( ( x ) => x.attr ), [ 'burgerColour' ], 'a part the setting does not reach' );
	const hover = { 'cr-ref-h-4': [ { slot: BURGER, prop: 'background-color', at: { 768: 'rgb(20, 20, 20)' } } ] };
	assert.deepEqual( writeRound( report(), tree(), { ...opts, echoes: hover } ).writes.map( ( x ) => x.attr ), [ 'burgerColour' ], 'another property' );
} );

test( 'echoedTarget takes the echo only at widths the draft read exists, and reports the widths the page already paints', () => {
	const t = echoedTarget( { echoes: echoes[ 'cr-ref-h-4' ], cal: cal(), group: { path: BURGER, prop: 'color', state: null }, perWidth: { 768: 'rgb(0, 0, 0)', 1440: 'rgb(0, 0, 0)' }, declared: {}, rows: [ { width: 768, live: 'rgb(20,20,20)' } ] } );
	assert.deepEqual( t.perWidth, { 768: 'rgb(20, 20, 20)', 1440: 'rgb(0, 0, 0)' }, 'the echo replaces its own width only' );
	assert.deepEqual( t.taken, [ '768' ] );
	assert.deepEqual( t.met, [ '768' ], 'compared without the spaces of a computed colour' );
	assert.equal( echoedTarget( { echoes: [ { slot: BURGER, prop: 'color', at: { 375: 'rgb(20, 20, 20)' } } ], cal: cal(), group: { path: BURGER, prop: 'color', state: null }, perWidth: { 768: 'rgb(0, 0, 0)' }, declared: {}, rows: [] } ), null, 'a width the group has no read at' );
	assert.equal( echoedTarget( { echoes: echoes[ 'cr-ref-h-4' ], cal: cal(), group: { path: BURGER, prop: 'color', state: 'hover' }, perWidth: { 768: 'rgb(0, 0, 0)' }, declared: {}, rows: [] } ), null, 'a hover group' );
} );

test( 'MUST FAIL: the origin map carries the echo and Solve reads it by ref', () => {
	const origin = { 'cr-ref-h-4': { tpl: 'Root/15#0' }, 'cr-ref-h-5': { tpl: 'Root/16#0' } };
	const rec = echoRecord( { node: 'cr-ref-h-4', slot: BURGER, prop: 'color', taken: [ { width: 768, value: 'rgb(20, 20, 20)', was: 'rgb(0, 0, 0)', from: [ 'bar background-color' ] } ] } );
	assert.deepEqual( rec, { node: 'cr-ref-h-4', slot: BURGER, prop: 'color', at: { 768: 'rgb(20, 20, 20)' } } );
	withEchoes( origin, [ rec, { ...rec, node: 'cr-ref-h-9' } ] );
	withEchoes( origin, [ { ...rec, at: { 768: 'rgb(20, 20, 20)', 1440: 'rgb(20, 20, 20)' } } ] );
	assert.deepEqual( origin[ 'cr-ref-h-4' ].echo, [ { slot: BURGER, prop: 'color', at: { 768: 'rgb(20, 20, 20)', 1440: 'rgb(20, 20, 20)' } } ], 'one entry per element and property' );
	assert.equal( Object.hasOwn( origin[ 'cr-ref-h-5' ], 'echo' ), false );
	assert.equal( Object.hasOwn( origin, 'cr-ref-h-9' ), false, 'a node the map does not name gets none' );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'solve-echo-' ) );
	fs.mkdirSync( path.join( repo, 'sites', 'c', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'c', 'build', 'header.origin.json' ), JSON.stringify( origin ) );
	assert.deepEqual( echoesByRef( { repo, client: 'c', surface: 'header' } ), { 'cr-ref-h-4': origin[ 'cr-ref-h-4' ].echo } );
	assert.deepEqual( echoesByRef( { repo, client: 'c', surface: 'footer' } ), {}, 'no origin map, no echo' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'MUST FAIL: one width the page already paints does not excuse another width it does not', () => {
	const rep = { runs: [ runAt( 375, [ { ...row, live: 'rgb(200, 0, 0)' } ] ), runAt( 768, [ { ...row } ] ), gone( 1440 ) ] };
	const both = { 'cr-ref-h-4': [ { slot: BURGER, prop: 'color', at: { 375: 'rgb(20, 20, 20)', 768: 'rgb(20, 20, 20)' } } ] };
	const kept = tree();
	const r = writeRound( rep, kept, { ...opts, echoes: both } );
	assert.deepEqual( r.writes.map( ( x ) => x.attr ), [ 'burgerColour' ], 'the width still off is written' );
	assert.match( String( kept[ 0 ].attributes.burgerColour ), /141414/i );
} );

test( 'the run wires the echo through: Fill records what it took, writes it into the origin map, and Solve reads it from there', () => {
	const src = ( f ) => fs.readFileSync( new URL( `../${ f }`, import.meta.url ), 'utf8' );
	assert.match( src( 'lib/fill-resolve-element.mjs' ), /echo\.taken\.length && st\.out\.echoes\.push\( echoRecord\( \{ node: ref, slot: target\.slot, prop, taken: echo\.taken \} \) \);/, 'the element pass records the echo' );
	assert.match( src( 'lib/fill-resolve-state.mjs' ), /echoes: \[\] \}/, 'the run state holds the list' );
	assert.match( src( 'fill.mjs' ), /withEchoes\( origin, echoes \);/, 'fill.mjs adds them to the origin map it writes' );
	assert.match( src( 'fill.mjs' ), /writeOrigin\( result\.writes, result\.echoes \);/, 'and hands the run\'s echoes to it' );
	assert.match( src( 'solve.mjs' ), /echoes: echoesByRef\( \{ repo: REPO, client, surface \} \)/, 'Solve\'s run reads them from the origin map' );
} );
