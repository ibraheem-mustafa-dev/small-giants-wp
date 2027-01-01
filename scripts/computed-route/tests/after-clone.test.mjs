// The check after a clone (after-clone.mjs and lib/after-clone-*.mjs): the own-value rule, one row per fault, agreed differences, the walk's
// values joined to what is seen, what got worse, the state of the run's stages, and the register's items. The basket view is a real reading:
// an empty basket at 1440 whose picture is drawn 1,108px wide for 140, with everything under it lower and its card taller.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { choiceOf, measuresOf, ownFaults } from '../lib/after-clone-own.mjs';
import { roomOf } from '../lib/after-clone-room.mjs';
import { changed, shares } from '../lib/after-clone-act.mjs';
import { gapLines, gaps, noteGaps, stretchedSaid } from '../lib/after-clone-gaps.mjs';
import { actedFaults, agreed, drifts, noteGrowth, oneEach, viewFaults } from '../lib/after-clone-judge.mjs';
import { gotWorse, worsened } from '../lib/after-clone-worse.mjs';
import { joinWalk } from '../lib/after-clone-walk.mjs';
import { runHealth } from '../lib/after-clone-health.mjs';
import { checkStage, lastResult, ownReport } from '../lib/after-clone-stage.mjs';
import { judgeItems, leftOpen, note, unanswered } from '../lib/after-clone-register.mjs';
import { kindsOf, mapTies } from '../lib/after-clone-ties.mjs';
import { argsOf, brokenBy, emptyMain, judged, partBy, stampOf } from '../after-clone.mjs';
import { bagLeftShut, readView, saveView, siteSurfaces } from '../lib/after-clone-site.mjs';
import { absentViews, LIMITS, leftBy, limitsOf, counted, readAs, showing, toCheck, whyNotPressed } from '../lib/after-clone-reach.mjs';
import { neverSeen, standInFonts, unfit } from '../lib/after-clone-fit.mjs';
import { isBag, jobsOf } from '../lib/after-clone-surface.mjs';
import { listOf } from '../lib/after-clone-list.mjs';
import { agreedOn, everywhere, leftOut, ofSite, partsOut } from '../lib/after-clone-agreed.mjs';
import { isLook, ledApart, startIn } from '../lib/after-clone-scene.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const basket = () => readView( path.join( HERE, 'fixtures', 'after-clone', 'empty-basket.1440.json.gz' ) );
const copy = ( v ) => JSON.parse( JSON.stringify( v ) );
const said = ( rows ) => rows.map( ( r ) => `${ r.kind } ${ r.what } ${ r.draft } -> ${ r.clone }` );
const temp = ( t ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'after-clone-' ) );
	t.after( () => fs.rmSync( dir, { recursive: true, force: true } ) );
	return dir;
};
const write = ( file, v ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, JSON.stringify( v ) );
};

// A folder as a reading leaves it: { views: [ [ surface, width, state, view ] ], rows, missing }.
const folderOf = ( t, views, { rows = [], missing = [], reader } = {} ) => {
	const dir = temp( t );
	fs.mkdirSync( path.join( dir, 'views' ) );
	const index = views.map( ( [ surface, width, state, view ], i ) => {
		saveView( path.join( dir, 'views' ), `v${ i }`, { ...view, state } );
		return { file: `v${ i }`, surface, width, state, kind: 'rest', sign: view.sign };
	} );
	write( path.join( dir, 'read.json' ), { client: 'c', site: 's', when: '2026-12-30T00:00:00Z', seconds: 1, workers: 1, surfaces: [ ...new Set( views.map( ( v ) => v[ 0 ] ) ) ], index, rows, missing, reader, times: [] } );
	return dir;
};
const emptied = ( side ) => ( { ...side, items: [] } );

// --- whether a view can be judged at all

test( 'a view with nothing on it, on either side or both, is not checked: no fault, no thing met, not read', ( t ) => {
	const v = basket();
	for ( const [ view, why ] of [ [ { ...v, draft: emptied( v.draft ), clone: emptied( v.clone ) }, /nothing could be read on either side/ ], [ { ...v, clone: emptied( v.clone ) }, /nothing could be read on the clone/ ], [ { ...v, draft: emptied( v.draft ) }, /nothing could be read on the draft/ ] ] ) {
		const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', view ] ], { rows: [ { surface: 'basket', width: 1440, state: 'rest', name: 'x', kind: 'box', what: 'what pressing it opens', draft: 'a', clone: 'b' } ] } ), [] );
		assert.equal( r.faults.length, 0 );
		assert.equal( r.things.size, 0 );
		assert.deepEqual( r.index, [] );
		assert.match( r.notChecked[ 0 ].why, why );
	}
} );

test( 'a side that holds far fewer things than the other, or than last time, is not checked', ( t ) => {
	const v = basket();
	const part = ( side ) => ( { ...side, items: side.items.slice( 0, 3 ) } );
	assert.match( judged( folderOf( t, [ [ 'basket', 1440, 'rest', { ...v, clone: part( v.clone ) } ] ] ), [] ).notChecked[ 0 ].why, /too different an amount/ );
	const red = part( v.clone );
	red.items = copy( v.draft.items.slice( 0, 3 ) );
	const worded = red.items.find( ( i ) => 'words' === i.kind );
	worded.colour = 'rgb(255, 0, 0)';
	assert.deepEqual( judged( folderOf( t, [ [ 'basket', 1440, 'rest', { ...v, clone: red } ] ] ), [] ).faults.map( ( f ) => `${ f.what } ${ f.name }` ), [ `colour ${ worded.name }` ], 'what both hold is still told apart by its look, and nothing is called missing' );
	const both = folderOf( t, [ [ 'basket', 1440, 'rest', { ...v, draft: part( v.draft ), clone: part( v.clone ) } ] ] );
	assert.equal( judged( both, [] ).notChecked.length, 0 );
	const last = judged( folderOf( t, [ [ 'basket', 1440, 'rest', v ] ] ), [] );
	const now = judged( both, [], last.sizes );
	assert.match( now.notChecked[ 0 ].why, /far less was read than last time/ );
	const w = gotWorse( last, now );
	assert.equal( w.readingsCured, 0 );
	assert.equal( w.notCompared.length, 1 );
} );

// The basket view with words added to one or both sides, standing below what it holds: [ words, x, row ].
const withWords = ( draft, clone ) => {
	const v = copy( basket() );
	const add = ( side, list ) => ( { ...side, items: [ ...side.items, ...list.map( ( [ name, x, row ], i ) => ( { ...copy( side.items.find( ( it ) => 'words' === it.kind ) ), name, x, y: 1200 + ( 40 * row ), w: 60, h: 20, n: 900 + i } ) ) ] } );
	return { ...v, draft: add( v.draft, draft ), clone: add( v.clone, clone ) };
};
const why = ( t, view, more = [] ) => judged( folderOf( t, [ [ 'basket', 1440, 'rest', view ], ...more ] ), [] ).notChecked.map( ( m ) => m.why );

test( 'the two sides in different states are not compared: another sum, a filled basket beside an empty one, another number of lines, a sign-in', ( t ) => {
	assert.match( why( t, withWords( [ [ 'Total', 100, 0 ], [ '£0', 400, 0 ] ], [ [ 'Total', 100, 0 ], [ '£', 400, 0 ], [ '139.00', 410, 0 ] ] ) )[ 0 ], /baskets are not the same: total 0.00 on the draft, 139.00 on the clone/ );
	assert.match( why( t, withWords( [ [ 'Total', 100, 0 ], [ '£30.45', 400, 0 ] ], [] ) )[ 0 ], /30.45 in all on the draft, and no such sum on the clone/ );
	const line = ( row ) => [ [ '−', 60, row ], [ '1', 80, row ], [ '+', 150, row ] ];
	assert.match( why( t, withWords( [ ...line( 0 ), ...line( 1 ) ], line( 0 ) ) )[ 0 ], /2 lines on the draft, 1 on the clone/ );
	const sections = [ 2, 3, 4, 5 ].map( ( row ) => [ '+', 400, row ] );
	assert.deepEqual( why( t, withWords( [ ...sections, ...line( 0 ) ], line( 0 ) ) ), [], 'a plus that opens a section is no basket line' );
	assert.ok( ! why( t, withWords( sections, line( 0 ) ) ).some( ( w ) => /baskets/.test( w ) ), 'and a product page with its quantity beside one drawn without is compared' );
	assert.match( why( t, withWords( [ [ 'Password', 100, 0 ] ], [ [ 'Log out', 100, 0 ] ] ) )[ 0 ], /signed in on the clone and nobody is on the draft/ );
} );

test( 'what is pointed at goes by its page at rest, and is not judged where the page stands in another state', ( t ) => {
	const spot = [ [ 'basket', 1440, 'pointing at "Shop"', basket() ], [ 'basket', 375, 'pointing at "Shop"', basket() ] ];
	const got = judged( folderOf( t, [ [ 'basket', 1440, 'rest', withWords( [ [ 'Total', 100, 0 ], [ '£0', 400, 0 ] ], [ [ 'Total', 100, 0 ], [ '£9', 400, 0 ] ] ) ], ...spot ] ), [] );
	assert.deepEqual( got.index.map( ( v ) => v.width ), [ 375 ] );
	assert.equal( got.notChecked.length, 2 );
} );

test( 'NEGATIVE CONTROL: the same basket written another way, or one sum wrong beside an equal one, is compared', ( t ) => {
	assert.deepEqual( why( t, withWords( [ [ 'Total', 100, 0 ], [ '£139', 400, 0 ] ], [ [ 'Total', 100, 0 ], [ '£', 400, 0 ], [ '139.00', 410, 0 ] ] ) ), [] );
	assert.deepEqual( why( t, withWords( [ [ 'Subtotal', 100, 0 ], [ '£26.50', 400, 0 ], [ 'Total', 100, 1 ], [ '£30.45', 400, 1 ] ], [ [ 'Subtotal', 100, 0 ], [ '£26.50', 400, 0 ], [ 'Total', 100, 1 ], [ '£26.50', 400, 1 ] ] ) ), [] );
	assert.deepEqual( why( t, withWords( [ [ 'Email', 100, 0 ] ], [ [ 'Email', 100, 0 ], [ 'Password', 100, 1 ] ] ) ), [] );
} );

test( 'NEGATIVE CONTROL: a view missing one thing is judged, and the thing is said to be missing', ( t ) => {
	const v = basket();
	const words = v.clone.items.find( ( i ) => 'words' === i.kind && /^Nothing in here/.test( i.name ) );
	const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', { ...v, clone: { ...v.clone, items: v.clone.items.filter( ( i ) => i !== words ) } } ] ] ), [] );
	assert.equal( r.notChecked.length, 0 );
	assert.ok( r.faults.some( ( f ) => 'missing on the clone' === f.what && /^Nothing in here/.test( f.name ) ) );
} );

// --- the own-value rule

// --- what stands out of sight in a scrolling panel or sliding row

const lastWords = ( all ) => all.filter( ( i ) => 'words' === i.kind ).slice( -3 );
const beyond = ( view, side, more ) => ( { ...view, [ side ]: { ...view[ side ], items: view[ side ].items.map( ( i, n, all ) => ( lastWords( all ).includes( i ) ? { ...i, hidden: false, cut: '0 0 0 0', away: true, ...more } : i ) ) } } );
const same = () => { const v = basket(); return { ...v, clone: copy( v.draft ) }; };

test( 'a thing a visitor reaches by scrolling its panel is compared like any other', () => {
	const v = beyond( beyond( same(), 'draft' ), 'clone' );
	assert.deepEqual( ownFaults( v.draft, v.clone ).rows, [] );
	const words = v.clone.items.filter( ( i ) => i.away && 'words' === i.kind );
	assert.ok( words.length );
	words[ 0 ].colour = 'rgb(255, 0, 0)';
	assert.deepEqual( ownFaults( v.draft, v.clone ).rows.map( ( r ) => r.what ), [ 'colour' ] );
} );

test( 'words no scrolling brings into view, on one side or both, are listed as left out and never as missing', ( t ) => {
	for ( const v of [ beyond( beyond( same(), 'draft' ), 'clone', { away: undefined, cut: 'all' } ), beyond( beyond( same(), 'draft', { away: undefined, cut: 'all' } ), 'clone', { away: undefined, cut: 'all' } ) ] ) {
		const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', v ], [ 'basket', 768, 'rest', v ] ] ), [] );
		assert.deepEqual( r.faults.map( ( f ) => `${ f.what } ${ f.name }` ), [] );
		const line = r.notChecked.filter( ( n ) => 'out of sight' === n.state );
		assert.equal( line.length, 1 );
		assert.deepEqual( line[ 0 ].widths, [ 1440, 768 ] );
		assert.deepEqual( line[ 0 ].texts, lastWords( v.draft.items ).map( ( i ) => i.name ).sort() );
	}
} );

test( 'a card, picture or icon no scrolling brings into view is listed as left out, once for what its words say already', ( t ) => {
	const v = same();
	const at = { kind: 'picture', region: 'main', name: '', x: 10, y: 10, w: 48, h: 40, hidden: false, cut: 'all' };
	for ( const s of [ 'draft', 'clone' ] ) {
		const words = v[ s ].items.find( ( i ) => 'words' === i.kind && 'all' !== i.cut );
		v[ s ].items.push( { ...copy( words ), name: 'Free delivery', cut: 'all' }, { ...at }, { ...at, kind: 'box', name: 'Free delivery', w: 300 }, { ...at, kind: 'icon', name: 'Basket' } );
	}
	const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', v ] ] ), [] );
	assert.deepEqual( r.faults, [] );
	assert.deepEqual( r.notChecked.find( ( n ) => 'out of sight' === n.state )?.texts, [ 'Free delivery', 'a picture with no words, 48 x 40, in the main', 'an icon "Basket"' ] );
} );

test( 'NEGATIVE CONTROL: words kept for a screen reader alone are neither compared nor listed as left out', ( t ) => {
	const v = beyond( beyond( same(), 'draft', { away: undefined, kept: true, cut: 'all' } ), 'clone', { away: undefined, kept: true, cut: 'all' } );
	assert.deepEqual( judged( folderOf( t, [ [ 'basket', 1440, 'rest', v ] ] ), [] ).notChecked, [] );
} );

test( 'a picture drawn too large is one row; the words, buttons and card it pushes are none', () => {
	const f = viewFaults( basket() );
	assert.deepEqual( said( f.rows ), [ 'box space before 15.6 -> 17', 'picture size 140 x 133 -> 1108 x 1055' ] );
	assert.ok( f.knockOn >= 2, `the things it pushes are counted as knock-ons (${ f.knockOn })` );
} );

test( 'a reading compared with itself holds no difference', () => {
	const { draft } = basket();
	assert.deepEqual( ownFaults( draft, copy( draft ) ).rows, [] );
} );

test( 'a space with a wrong value of its own is said once, on the thing where the shift starts', () => {
	const { draft } = basket();
	const clone = copy( draft );
	const from = clone.items.find( ( i ) => i.name.startsWith( 'Build your own box, or' ) ).y;
	const card = clone.items.find( ( i ) => 'box' === i.kind && i.name.startsWith( 'Nothing in here yet' ) );
	clone.items.filter( ( i ) => i !== card && i.y >= from && i.region === card.region ).forEach( ( i ) => ( i.y += 20 ) );
	[ card, clone.root ].forEach( ( b ) => ( b.h += 20 ) );
	clone.height += 20;
	const { rows } = ownFaults( draft, clone );
	assert.equal( rows.length, 1, said( rows ).join( '; ' ) );
	assert.equal( rows[ 0 ].what, 'space above' );
	assert.match( rows[ 0 ].name, /^Build your own box, or/ );
} );

// Every line of words in turn is given 20px more above it, and everything below moves down with it, as a browser would lay it out.
test( 'a wrong space above any line of the page is said, once, near where it is', () => {
	const { draft } = readView( path.join( HERE, 'fixtures', 'after-clone', 'long-page.768.json.gz' ) );
	const page = draft.items.filter( ( i ) => ! i.held && ! i.moving && ! i.roughly && 'all' !== i.cut );
	const alone = ( t ) => page.every( ( o ) => o === t || o.y + o.h <= t.y + 0.5 || o.y >= t.y - 0.5 || ( o.x <= t.x + 1 && o.x + o.w >= t.x + t.w - 1 && o.y <= t.y && o.y + o.h >= t.y + t.h - 1 ) );
	const lines = page.filter( ( i ) => 'words' === i.kind && alone( i ) );
	assert.ok( lines.length > 10, `${ lines.length } lines to try` );
	const missed = lines.filter( ( t ) => {
		const clone = copy( draft );
		clone.items.filter( ( i ) => ! i.held ).forEach( ( i ) => ( i.y >= t.y - 0.5 ? ( i.y += 20 ) : i.y + i.h > t.y + 1 && ( i.h += 20 ) ) );
		clone.root.h += 20;
		clone.height += 20;
		const { rows } = ownFaults( draft, clone );
		return 1 !== rows.length || 'space above' !== rows[ 0 ].what || Math.abs( rows[ 0 ].at - t.y ) > 40;
	} );
	assert.ok( missed.length <= lines.length * 0.15, `${ missed.length } of ${ lines.length } missed: ${ missed.slice( 0, 5 ).map( ( i ) => i.name ).join( '; ' ) }` );
} );

test( 'NEGATIVE CONTROL: a thing with its own wrong look is still listed when something above pushes it', () => {
	const v = basket();
	v.clone.items.find( ( i ) => 'words' === i.kind && 'Build your box' === i.name ).colour = 'rgb(255, 0, 0)';
	assert.ok( viewFaults( v ).rows.some( ( r ) => 'colour' === r.what && 'Build your box' === r.name ) );
} );

test( 'a thing only one side draws is said, and which side', () => {
	const { draft } = basket();
	const clone = copy( draft );
	clone.items = clone.items.filter( ( i ) => 'Nothing in here yet' !== i.name );
	assert.ok( ownFaults( draft, clone ).rows.some( ( r ) => 'missing on the clone' === r.what && 'Nothing in here yet' === r.name ) );
	assert.ok( ownFaults( clone, draft ).rows.some( ( r ) => 'not in the draft' === r.what && 'Nothing in here yet' === r.name ) );
} );

// --- one row per fault

const row = ( o = {} ) => ( { kind: 'words', region: 'page', name: 'Total', what: 'colour', draft: 'rgb(1, 1, 1)', clone: 'rgb(2, 2, 2)', at: 10, ref: 'cr-ref-shop-4', block: 'sgs-text', part: 'sgs-text', surface: 'shop', width: 375, state: 'rest', ...o } );

test( 'the same fault at more widths and states is one row that lists every place', () => {
	const list = oneEach( [ row(), row( { width: 1440 } ), row( { state: 'after pressing "Filter"' } ) ] );
	assert.equal( list.length, 1 );
	assert.deepEqual( list[ 0 ].places.map( ( p ) => [ p.width, p.states ] ), [ [ 375, [ 'rest', 'after pressing "Filter"' ] ], [ 1440, [ 'rest' ] ] ] );
} );

test( 'NEGATIVE CONTROL: another property, or the same change on another block, is another row', () => {
	assert.equal( oneEach( [ row(), row( { what: 'weight', draft: '400', clone: '700' } ), row( { block: 'sgs-button', part: '', ref: 'cr-ref-shop-9', name: 'Buy' } ) ] ).length, 3 );
} );

// --- agreed differences

const entry = ( o ) => ( { id: 'D-1', node: '*', state: '*', expected: { rule: 'any' }, reason: 'agreed', ...o } );
const rest = { width: 1440, state: 'rest' };

test( 'an entry about one side of a box does not cover a size whose other side differs too', () => {
	const e = [ entry( { block: 'sgs/reviews', part: '*', property: 'height' } ) ];
	const size = ( draft, clone ) => row( { what: 'size', kind: 'icon', block: 'sgs-reviews', part: 'sgs-reviews__card', draft, clone } );
	assert.equal( agreed( e, size( '300 x 212', '300 x 210' ), rest )?.id, 'D-1' );
	assert.equal( agreed( e, size( '18 x 18', '20 x 20' ), rest ), null );
} );

test( 'a ruled value covers a row only while the clone shows that value, and only at the widths it names', () => {
	const e = [ entry( { node: 'cr-ref-shop-4', property: 'font-weight', expected: { value: '700' }, widths: [ 1440 ] } ) ];
	const w = ( clone ) => row( { what: 'weight', draft: '400', clone } );
	assert.equal( agreed( e, w( '700' ), rest )?.id, 'D-1' );
	assert.equal( agreed( e, w( '900' ), rest ), null );
	assert.equal( agreed( e, w( '700' ), { width: 375, state: 'rest' } ), null );
} );

test( 'an entry that names neither an element nor words covers no single thing', () => {
	assert.equal( agreed( [ entry( { property: '*' } ) ], row(), rest ), null );
} );

// --- the walk's values joined to what is seen

const walked = ( o ) => ( { ref: 'cr-ref-shop-4', kind: 'style', key: 'color', draft: 'rgb(1, 1, 1)', live: 'rgb(2, 2, 2)', block: 'sgs-text', path: '', ...o } );
const reportOf = ( ...diffs ) => ( { runs: [ { state: 'rest', width: 375, pairs: [ { ref: 'cr-ref-shop-4', diffs } ] } ] } );

test( 'a value the walk found on a thing already listed is its proof; a dropped value nothing shows is its own row; a box is only counted', async () => {
	const { openIssueRows } = await import( '../lib/site-run-rank.mjs' );
	const report = reportOf( walked(), walked( { key: 'box-shadow', draft: 'rgb(0, 0, 0) 0px 2px 4px 0px', live: 'none' } ), walked( { kind: 'box', key: 'h', draft: '20', live: '24' } ) );
	assert.equal( openIssueRows( report ).length, 3, 'the saved shape of a walk report is still what is read here' );
	const faults = oneEach( [ row() ] );
	const j = joinWalk( faults, { shop: report } );
	assert.equal( j.tied, 1 );
	assert.equal( faults[ 0 ].computed[ 0 ].key, 'color' );
	assert.equal( j.measures, 1 );
	assert.deepEqual( j.unseen.map( ( u ) => [ u.change, u.key ] ), [ [ 'dropped', 'box-shadow' ] ] );
} );

test( 'a gap set on another box than the draft sets it on is no dropped value: the space drawn between the things is what is compared', () => {
	const j = joinWalk( [], { shop: reportOf( ...[ 'gap', 'column-gap', 'row-gap', 'padding-left' ].map( ( key ) => walked( { key, draft: '30px', live: '0px' } ) ) ) } );
	assert.deepEqual( j.unseen.map( ( u ) => u.key ), [ 'padding-left' ] );
	assert.equal( j.measures, 3 );
} );

// --- what got worse

const sign = ( words = 100, first = [ 'a', 'b', 'c', 'd', 'e' ] ) => ( { draft: { words, first }, clone: { words, first } } );
const result = ( rows, { views = [ [ 'shop', 375, 'rest' ] ], agreed: list = [], notChecked = [], signs = {} } = {} ) => ( {
	when: 'x', site: 'http://localhost', from: 'x', faults: oneEach( rows ), surfaces: [ ...new Set( views.map( ( v ) => v[ 0 ] ) ) ], notChecked, agreed: list,
	index: views.map( ( [ surface, width, state ] ) => ( { surface, width, state, kind: 'rest' === state ? 'rest' : 'press', sign: signs[ state ] ?? sign() } ) ),
} );

test( 'further from the draft is worse, nearer is not, as far off on the other side is wrong in another way', () => {
	const at = ( clone ) => row( { what: 'height', draft: '50', clone } );
	assert.equal( worsened( at( '54' ), at( '60' ) ), 'worse' );
	assert.equal( worsened( at( '60' ), at( '54' ) ), null );
	assert.equal( worsened( at( '54' ), at( '46' ) ), 'other' );
	assert.equal( worsened( at( '54' ), at( '54' ) ), null );
	assert.equal( worsened( row( { clone: 'none' } ), row( { clone: 'solid' } ) ), 'other' );
	assert.equal( worsened( row( { what: 'missing on the clone', draft: 'words (2 things)', clone: '' } ), row( { what: 'missing on the clone', draft: 'words (5 things)', clone: '' } ) ), 'worse' );
} );

test( 'a new fault is said beside one that stayed, in every state read, not at rest alone', () => {
	const views = [ [ 'shop', 375, 'rest' ], [ 'shop', 375, 'after pressing "Filter"' ] ];
	const hidden = row( { state: 'after pressing "Filter"', name: 'Reset', ref: 'cr-ref-shop-8' } );
	const w = gotWorse( result( [ row() ], { views } ), result( [ row(), hidden ], { views } ) );
	assert.deepEqual( w.rows.map( ( r ) => [ r.name, r.change ] ), [ [ 'Reset', 'new' ] ] );
} );

test( 'one thing\'s old fault never answers for another thing\'s new one', () => {
	const w = gotWorse( result( [ row( { name: 'One', ref: 'cr-ref-shop-1', block: 'a' } ) ] ), result( [ row( { name: 'One', ref: 'cr-ref-shop-1', block: 'a' } ), row( { name: 'Two', ref: 'cr-ref-shop-2', block: 'a' } ) ] ) );
	assert.deepEqual( w.rows.map( ( r ) => r.name ), [ 'Two' ] );
} );

test( 'a page or state read last time and missing now is "not compared this time", with its reason', () => {
	const was = result( [ row() ], { views: [ [ 'shop', 375, 'rest' ], [ 'shop', 375, 'after pressing "Filter"' ], [ 'cart', 375, 'rest' ] ] } );
	const w = gotWorse( was, result( [], { notChecked: [ { surface: 'cart', state: 'every state', why: 'the clone answered 500' } ] } ) );
	assert.deepEqual( w.notCompared.map( ( n ) => n.surface ), [ 'shop', 'cart' ] );
	assert.deepEqual( w.notCompared[ 0 ].states, [ 'after pressing "Filter"' ] );
	assert.equal( w.notCompared[ 1 ].why, 'the clone answered 500' );
	assert.equal( w.readingsCured, 1, 'only what both read counts as cured' );
} );

test( 'a page read showing something else than last time is said so, and its rows are kept apart', () => {
	const w = gotWorse( result( [] ), result( [ row() ], { signs: { rest: sign( 40, [ 'v', 'w', 'x', 'y', 'z' ] ) } } ) );
	assert.equal( w.otherState.length, 1 );
	assert.equal( w.rows[ 0 ].inAnotherState, true );
	assert.equal( gotWorse( result( [] ), result( [ row() ] ) ).rows[ 0 ].inAnotherState, false );
} );

test( 'an agreed difference that covers more than last time is said; one on a page read for the first time is not', () => {
	const list = ( views ) => [ { id: 'D-1', pages: {}, views, examples: [] } ];
	const views = [ [ 'shop', 375, 'rest' ] ];
	assert.deepEqual( gotWorse( result( [], { views, agreed: list( { 'shop|375|rest': 2 } ) } ), result( [], { views, agreed: list( { 'shop|375|rest': 5 } ) } ) ).agreedRise.map( ( a ) => [ a.was, a.now ] ), [ [ 2, 5 ] ] );
	assert.deepEqual( gotWorse( result( [], { views, agreed: list( { 'shop|375|rest': 2 } ) } ), result( [], { views, agreed: list( { 'shop|375|rest': 2, 'cart|375|rest': 9 } ) } ) ).agreedRise, [] );
} );

// --- the run's stages

const ok = ( o ) => ( { ok: true, startedAt: '2026-01-02T10:00:00Z', ...o } );
const runOf = ( status, stages = [ 'fill', 'build', 'apply', 'walk' ] ) => [ { stamp: 's', run: { stages, surfaces: Object.keys( status ), endedAt: 'x' }, status } ];

test( 'a fault that appears while the clone draws the same is a changed reading, not a changed site; a clone that changed is still said', () => {
	const at = { surface: 'p', width: 1440, state: 'rest', kind: 'words', region: 'page', ref: '', block: '', part: '', at: 300 };
	const result = ( rows ) => ( { surfaces: [ 'p' ], index: [ { surface: 'p', width: 1440, state: 'rest', kind: 'rest' } ], notChecked: [], agreed: [], faults: oneEach( rows.map( ( r ) => ( { ...at, ...r } ) ) ) } );
	const [ was, now ] = [ result( [ { name: 'Old', what: 'colour', draft: 'red', clone: 'blue' } ] ), result( [ { name: 'Buy', what: 'height', draft: '20', clone: '24' } ] ) ];
	const run = ( changes ) => gotWorse( was, now, { changesIn: () => changes } );
	assert.deepEqual( [ run( [] ).rows.length, run( [] ).notTheSite.length, run( [] ).readingsCured ], [ 0, 1, 0 ] );
	const moved = run( [ { ...at, name: 'Buy', what: 'height', draft: '20', clone: '24' }, { ...at, name: 'Old', what: 'colour', draft: 'blue', clone: 'red' } ] );
	assert.deepEqual( [ moved.rows.length, moved.notTheSite.length, moved.readingsCured ], [ 1, 0, 1 ] );
	const pressed = [ result( [] ), result( [ { name: 'Menu', what: 'what pressing it opens', draft: 'opens a', clone: 'opens nothing' } ] ) ];
	assert.deepEqual( [ true, false ].map( ( sameRules ) => gotWorse( ...pressed, { changesIn: () => [], sameRules } ).rows.length ), [ 1, 0 ] );
} );

test( 'a stage that crashed, was refused or never ran is a row of its own, and names which', () => {
	const h = runHealth( runOf( { shop: { fill: ok(), build: ok(), apply: { ok: false, detail: 'refused: the page is not at rest' } }, cart: { fill: { ok: false, detail: 'TypeError: x is undefined' } } } ), () => null );
	const kinds = ( surface ) => h.rows.filter( ( r ) => r.surface === surface ).map( ( r ) => `${ r.stage }: ${ r.kind }` );
	assert.ok( kinds( 'shop' ).includes( 'apply: refused' ) );
	assert.ok( kinds( 'shop' ).includes( 'walk: never ran' ) );
	assert.ok( kinds( 'cart' ).includes( 'fill: crashed' ) );
	assert.ok( kinds( 'cart' ).includes( 'build, apply, walk: never ran' ) );
} );

test( 'a walk report older than its walk answers for nothing; this run\'s own does', () => {
	const status = { shop: { fill: ok(), build: ok(), apply: ok(), walk: ok() } };
	const old = runHealth( runOf( status ), () => ( { when: '2026-01-01T10:00:00Z', runs: [] } ) );
	assert.ok( old.rows.some( ( r ) => 'walk' === r.stage && 'never ran' === r.kind ) );
	assert.deepEqual( old.walks, {} );
	const own = runHealth( runOf( status ), () => ( { when: '2026-01-02T10:05:00Z', runs: [ { width: 1440, state: 'rest' } ] } ) );
	assert.ok( ! own.rows.some( ( r ) => 'walk' === r.stage ) );
	assert.ok( own.walks.shop );
} );

test( 'a walk report whose date nothing proves, or with no readings in it, is not known and answers for nothing', () => {
	const read = { when: '2026-01-02T10:05:00Z', runs: [ { width: 1440, state: 'rest' } ] };
	const of = ( walk, report ) => runHealth( runOf( { shop: { fill: ok(), build: ok(), apply: ok(), walk } } ), () => report );
	const { startedAt, ...undated } = ok();
	for ( const h of [ of( undated, read ), of( { ...undated, ok: false, detail: 'browser closed' }, read ), of( ok(), { runs: read.runs } ), of( ok(), { ...read, runs: [] } ) ] ) {
		assert.ok( h.rows.some( ( r ) => 'walk' === r.stage && 'not known' === r.kind ) );
		assert.deepEqual( h.walks, {} );
	}
	assert.ok( startedAt && of( ok(), read ).walks.shop );
} );

test( 'only a report written since the work began counts as its own', ( t ) => {
	const file = path.join( temp( t ), 'report.json' );
	assert.equal( ownReport( file, 0 ), false );
	fs.writeFileSync( file, '{}' );
	assert.equal( ownReport( file, Date.now() ), true );
	assert.equal( ownReport( file, Date.now() + 60000 ), false );
} );

test( 'a run is compared with the newest earlier result of the same site that read all its surfaces', ( t ) => {
	const root = temp( t );
	const put = ( stamp, site, surfaces ) => write( path.join( root, stamp, 'read.json' ), { site, surfaces } );
	put( '2026-01-01T00', 'http://a:1', [ 'shop', 'cart' ] );
	put( '2026-01-02T00', 'http://a:1', [ 'shop' ] );
	put( '2026-01-03T00', 'http://b:1', [ 'shop', 'cart' ] );
	const last = ( keys ) => path.basename( lastResult( root, { before: '2026-01-09T00', keys, site: 'http://a:1/' } ) );
	assert.equal( last( [ 'shop', 'cart' ] ), '2026-01-01T00' );
	assert.equal( last( [ 'shop' ] ), '2026-01-02T00' );
	assert.equal( lastResult( root, { before: '2026-01-01T00', keys: [ 'shop' ] } ), null );
} );

test( 'the stage fails when it writes no result of its own, and passes with differences on the page', async ( t ) => {
	const build = temp( t );
	const args = { repo: 'r', client: 'c', build, stamp: '2026-01-05T00', base: 'http://a:1', keys: [ 'shop' ], logFile: 'x' };
	const file = path.join( build, 'qa', 'after-clone', args.stamp, 'after-clone.json' );
	write( file, { counts: { faults: 0, notChecked: 0 }, unseen: [] } );
	fs.utimesSync( file, 1, 1 );
	assert.equal( ( await checkStage( { ...args, run: async () => ( { code: 0, tail: '' } ) } ) ).ok, false, 'a result left by an earlier run is not this run\'s' );
	const wrote = async () => {
		write( file, { counts: { faults: 7, notChecked: 2 }, unseen: [], worse: null } );
		return { code: 0, tail: '' };
	};
	const r = await checkStage( { ...args, run: wrote } );
	assert.equal( r.ok, true );
	assert.match( r.detail, /^7 things look different/ );
	assert.equal( ( await checkStage( { ...args, run: async () => ( await wrote(), { code: 1, tail: 'boom' } ) } ) ).ok, false );
} );

test( 'a check that leaves a stage, a view or a page without an answer says so, and is not a clean pass', async ( t ) => {
	const whole = { stages: { rows: [ { stage: 'x', kind: 'no such stage' } ] }, counts: { views: 9, viewsUnread: 0 }, notChecked: [ { surface: 'blog', width: null, why: 'left out by a ruling: x' } ] };
	assert.deepEqual( partBy( whole ), [] );
	assert.match( partBy( { ...whole, stages: { rows: [ { stage: 'walk', kind: 'crashed' } ] } } )[ 0 ], /^1 stage crashed/ );
	assert.match( partBy( { ...whole, counts: { views: 9, viewsUnread: 2 } } )[ 0 ], /^2 of 11 views/ );
	assert.match( partBy( { ...whole, notCompared: [ { surface: 'home', width: 1440, opening: true, why: 'fonts did not load: x' } ] } )[ 0 ], /1 opening: home at 1440/ );
	const args = { repo: 'r', client: 'c', build: temp( t ), stamp: '2026-01-05T00', base: 'http://a:1', keys: [ 'shop' ], logFile: 'x' };
	const r = await checkStage( { ...args, run: async ( cmd, argv ) => ( write( path.join( argv[ argv.indexOf( '--out' ) + 1 ], 'after-clone.json' ), { partly: [ '1 stage crashed' ], counts: { faults: 7, notChecked: 2 }, unseen: [], worse: null } ), { code: 3, tail: '' } ) } );
	assert.equal( r.ok, true );
	assert.match( r.detail, /^PARTLY CHECKED \(1 stage crashed\)\. 7 things/ );
} );

test( 'the number of pages at once is a whole number, or left to the machine', () => {
	const jobs = ( n ) => argsOf( [ 'c', '--out', 'o', '--jobs', n ] ).jobs;
	assert.equal( jobs( '4' ), 4 );
	assert.equal( jobs( 'auto' ), null );
	assert.throws( () => jobs( 'many' ) );
} );

test( 'two customers\' orders of other sums are still one page to compare; two guests\' baskets are not', () => {
	const v = same();
	const total = ( side, sum ) => {
		const w = side.items.find( ( i ) => 'words' === i.kind && 'all' !== i.cut );
		side.items.push( { ...copy( w ), name: 'Total', x: 100, y: 5000, w: 40, h: 20 }, { ...copy( w ), name: sum, x: 300, y: 5000, w: 60, h: 20 } );
	};
	total( v.draft, '£19.35' );
	total( v.clone, '£9.50' );
	assert.match( unfit( { ...v, state: 'rest' } ), /the baskets are not the same: total 19.35/ );
	assert.equal( unfit( { ...v, state: 'signed in, after pressing "View order"' } ), null );
} );

test( 'the check run by a site run signs a customer in, and keeps nothing of the sign-in', async ( t ) => {
	const args = { repo: 'r', client: 'c', build: temp( t ), stamp: '2026-01-05T00', base: 'http://a:1', keys: [ 'shop' ], logFile: 'x' };
	const said = 'wordpress_logged_in_ab12\tcustomer%7C1%7Cx';
	let [ given, held ] = [ null, null ];
	const run = async ( cmd, argv ) => {
		given = argv.includes( '--signed-in' ) ? argv[ argv.indexOf( '--signed-in' ) + 1 ] : null;
		held = given && fs.readFileSync( given, 'utf8' );
		return { code: 0, tail: '' };
	};
	await checkStage( { ...args, run, runPhp: () => `a notice\n${ said }` } );
	assert.equal( held, `${ said }\n` );
	await checkStage( { ...args, run, runPhp: () => `${ said }\norder\t/thanks/12/?key=k` } );
	assert.equal( held, `${ said }\norder\t/thanks/12/?key=k\n`, 'the address of the customer\'s own order goes with it' );
	assert.equal( fs.existsSync( given ), false );
	for ( const runPhp of [ null, () => '', () => 'PHP Fatal error', () => {
		throw new Error( 'no shell' );
	} ] ) {
		await checkStage( { ...args, run, runPhp } );
		assert.equal( given, null );
	}
} );

test( 'a check that could compare too little says it did not work, whatever it found; one with differences worked', async ( t ) => {
	const counts = ( views, viewsUnread ) => ( { counts: { views, viewsUnread, faults: 900 }, surfaces: [ 'shop', 'cart', 'home' ] } );
	const on = ( ...keys ) => keys.map( ( surface ) => ( { surface } ) );
	assert.equal( brokenBy( counts( 90, 10 ), on( 'shop', 'cart' ) ), null );
	assert.match( brokenBy( counts( 0, 100 ), [] ), /none of the 100 readings/ );
	assert.match( brokenBy( counts( 40, 60 ), on( 'shop', 'cart' ) ), /only 40 of 100/ );
	assert.match( brokenBy( counts( 90, 10 ), on( 'shop' ) ), /on 2 of 3 pages: cart, home/ );
	assert.match( brokenBy( { ...counts( 0, 0 ), surfaces: [] }, [] ), /no page was found/ );
	const args = { repo: 'r', client: 'c', build: temp( t ), stamp: '2026-01-05T00', base: 'http://a:1', keys: [ 'shop' ], logFile: 'x' };
	const r = await checkStage( { ...args, run: async ( cmd, argv ) => ( write( path.join( argv[ argv.indexOf( '--out' ) + 1 ], 'after-clone.json' ), { broken: 'none of the 9 readings' } ), { code: 2, tail: '' } ) } );
	assert.deepEqual( [ r.ok, /did not work: none of the 9/.test( r.detail ) ], [ false, true ] );
} );

// --- the register's items

// A thing as the readings gave it: what it measured on each side in every state it was met in, alike unless `seen` says otherwise.
const thing = ( { round, ...o } = {} ) => {
	const t = { surface: 'shop', name: 'Total', kind: 'words', ref: 'cr-ref-shop-4', block: 'sgs-text', part: 'sgs-text', seen: [], measured: new Map(), off: new Map(), ...o };
	const item = ( { height = 20, ...f } = {} ) => ( { kind: t.kind, x: 0, y: 0, w: 50, h: height, size: 16, weight: 400, colour: 'rgb(1, 1, 1)', ground: 'none', lead: 20, lines: 1, ...f } );
	for ( const state of t.states ?? [ 'rest' ] ) {
		const at = t.seen.find( ( s ) => s.state === state ) ?? { width: 375 };
		const { alike, apart } = measuresOf( [ item( at.d ), item( at.c ) ], undefined === round ? { 'space above': [ 14, 14 ], long: {} } : round );
		note( t, state, { alike, apart: Object.fromEntries( Object.entries( apart ).map( ( [ k, v ] ) => [ k, [ ...v, at.width ] ] ) ) } );
	}
	return t;
};
const judgeOne = ( ties, { rows = [], things = [ thing() ], states = { shop: [ 'rest' ] }, raw = 'the total', blank = [] } = {} ) => judgeItems( [ { id: 'X-1', list: 'register', raw, page: 'shop', state: '', ties, by: 'a tie a person wrote' } ], { things, faults: oneEach( rows ), states, surfaces: [ 'shop' ], unanswered: blank } )[ 0 ];
const tie = { surface: 'shop', name: '^total$', what: '^colour$' };

test( 'an item is not called cured while a view it was recorded in was not read or not compared, and the view is named', () => {
	const total = { name: 'Total', id: {} };
	const lost = ( state, width, { items = [ total ] } = {} ) => leftOpen( { surface: 'shop', state, width }, 'too much differs', { draft: { items }, clone: { items: [ { name: 'Menu', id: {} } ] } } );
	const nothing = ( state, surface = 'shop' ) => leftOpen( { surface, state, width: 375 }, 'a part of the page was still loading after 15 seconds' );
	const met = ( ...at ) => [ { ...thing(), at: new Set( at ) } ];
	const judged = ( blank, { things = met( 'rest|1440', 'rest|375' ), t = tie } = {} ) => judgeOne( [ t ], { things, blank: [ blank ], states: { shop: [ 'rest', 'after pressing "Show"' ] } } );
	const folded = judged( lost( 'after pressing "Show"', 375 ), { things: met( 'rest|1440' ) } );
	assert.equal( folded.verdict, 'could not be checked', 'at 375 it stands only in what that press opens' );
	assert.match( folded.why, /shop at 375, after pressing "Show" \(too much differs\)/ );
	assert.equal( judged( lost( 'after pressing "Show"', 375 ) ).verdict, 'could not be checked', 'compared at rest at 375, but it stands in this view too and nobody looked at it there' );
	assert.equal( judged( lost( 'after pressing "Show"', 375, { items: [ { name: 'Basket', id: {} } ] } ), { things: met( 'rest|1440' ) } ).verdict, 'cured', 'it does not stand there' );
	assert.equal( judged( lost( 'rest', 768 ) ).verdict, 'could not be checked' );
	assert.equal( judged( leftOpen( { surface: 'shop', state: 'rest', width: 768 }, 'the reading failed' ) ).verdict, 'could not be checked', 'nothing says what stood there' );
	assert.equal( judged( nothing( 'rest', 'home' ) ).verdict, 'cured', 'another page' );
	for ( const state of [ 'after pressing "Show"', 'pressing', 'pointing', 'by keyboard', 'form' ] ) {
		assert.equal( judged( nothing( state ) ).verdict, 'could not be checked', `its tie names no state, and nothing was read in: ${ state }` );
	}
	const pressing = { ...tie, state: 'after pressing' };
	const opened = [ { ...thing( { states: [ 'after pressing "Show"' ] } ), at: new Set( [ 'after pressing "Show"|1440' ] ), states: new Set( [ 'after pressing "Show"' ] ) } ];
	assert.equal( judged( lost( 'rest', 375 ), { things: opened, t: pressing } ).verdict, 'cured', 'it was not recorded at rest' );
	assert.equal( judged( lost( 'after pressing "Show"', 375 ), { things: opened, t: pressing } ).verdict, 'could not be checked' );
	assert.equal( judged( nothing( 'pressing' ), { things: opened, t: pressing } ).verdict, 'could not be checked', 'the whole opening its view belongs to gave nothing' );
	assert.equal( judged( nothing( 'pointing' ), { things: opened, t: pressing } ).verdict, 'cured', 'an opening that never shows its state' );
} );

test( 'every view that gave nothing to compare is on the one list, whatever reason the reader gave, and what was only left undone in a view is not', ( t ) => {
	const whys = [ 'a part of the page was still loading after 15 seconds', 'the page did not open: Timeout', 'fonts did not load: Inter', 'the draft did not open in this state: x', 'the reading failed: x', 'stopped part way: x', 'a reason nobody has thought of yet' ];
	const beside = [ 'not pressed: Save', 'not pressed, as it would order: Pay', 'not opened: menu', 'past the most things pointed at on one page: x' ];
	const missing = [ ...whys, ...beside ].map( ( w, i ) => ( { surface: 'basket', state: 'rest', width: 300 + i, why: w } ) );
	const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', basket() ] ], { missing } ), [] );
	assert.deepEqual( r.notCompared.map( ( m ) => m.why ), whys );
	assert.equal( r.counts.viewsUnread, whys.length );
	assert.match( partBy( { stages: { rows: [] }, ...r } ).join(), /^7 of 8 views were not compared/ );
} );

test( 'a tied item is cured when its thing was met with no open row, not cured while its difference stands, and cannot be checked while another row on that thing is open', () => {
	assert.equal( judgeOne( [ tie ] ).verdict, 'cured' );
	assert.equal( judgeOne( [ tie ], { rows: [ row() ] } ).verdict, 'not cured' );
	assert.equal( judgeOne( [ tie ], { rows: [ row( { what: 'weight' } ) ] } ).verdict, 'could not be checked' );
	assert.equal( judgeOne( [ tie, { ...tie, what: '^weight$' } ], { rows: [ row() ] } ).verdict, 'partly' );
} );

test( '"cured" needs the exact thing, page and kind of difference the item names', () => {
	const raw = 'the switch is lighter and its knob larger';
	assert.equal( judgeOne( [ { ...tie, what: '^size$' } ], { raw, things: [ thing( { kind: 'box' } ) ] } ).verdict, 'cured' );
	const lighter = judgeOne( [ { ...tie, what: '^size$' } ], { raw, things: [ thing( { kind: 'box' } ) ], rows: [ row( { kind: 'box', what: 'ground' } ) ] } );
	assert.equal( lighter.verdict, 'could not be checked' );
	assert.match( lighter.values[ 0 ], /^ground of "Total"/ );
	assert.equal( judgeOne( [ { ...tie, what: '^(height|size)' } ], { things: [ thing( { kind: 'words' } ) ] } ).verdict, 'could not be checked', 'the words in a box do not show how tall it is' );
	assert.equal( judgeOne( [ { name: '^total$', what: '^colour$' } ] ).verdict, 'could not be checked', 'a tie without a page' );
	assert.equal( judgeOne( [ { surface: 'shop', name: '^total$' } ] ).verdict, 'could not be checked', 'a tie without a kind of difference' );
} );

test( 'NEGATIVE CONTROL: a thing that still measures differently, was met only in another state, or never had the reported colour is not cured', () => {
	const box = ( d, c, states = [ 'after pressing "Filter"' ] ) => thing( { kind: 'box', states: new Set( states ), seen: [ { width: 375, state: states[ 0 ], d, c } ] } );
	const states = { shop: [ 'rest', 'after pressing "Filter"' ] };
	const on = { ...tie, what: '^(ground|height)', state: 'after pressing' };
	const grey = { height: 24, ground: 'rgb(9, 9, 9)' };
	assert.equal( judgeOne( [ on ], { states, things: [ box( grey, grey ) ] } ).verdict, 'cured' );
	const taller = judgeOne( [ on ], { states, things: [ box( grey, { ...grey, height: 27 } ) ] } );
	assert.equal( taller.verdict, 'could not be checked' );
	assert.match( taller.values[ 0 ], /draft 24, clone 27/ );
	assert.equal( judgeOne( [ on ], { states, things: [ box( grey, grey, [ 'rest' ] ) ] } ).verdict, 'could not be checked' );
	assert.equal( judgeOne( [ { ...on, was: [ [ 'rgb(9, 9, 9)', 'rgb(5, 5, 5)' ] ] } ], { states, things: [ box( grey, grey ) ] } ).verdict, 'cured' );
	assert.match( judgeOne( [ { ...on, was: [ [ 'rgb(7, 7, 7)', 'rgb(5, 5, 5)' ] ] } ], { states, things: [ box( grey, grey ) ] } ).why, /another thing/ );
} );

test( 'an item reported well out is cured when under a pixel of it is left, partly when more is, not cured when all of it is', () => {
	const space = ( draft, clone ) => judgeOne( [ { ...tie, what: '^space above', was: [ [ '14', '0' ] ] } ], { raw: 'no space above the total', rows: [ row( { what: 'space above', draft, clone } ) ] } ).verdict;
	assert.deepEqual( [ space( 14, 13.2 ), space( 14, 9 ), space( 14, 0 ) ], [ 'cured', 'partly', 'not cured' ] );
	assert.equal( judgeOne( [ { ...tie, what: '^space above', was: [ [ '14', '13' ] ] } ], { rows: [ row( { what: 'space above', draft: 14, clone: 13.2 } ) ] } ).verdict, 'not cured', 'a pixel is all it was reported with' );
} );

test( 'an item whose own words speak of a state is not cured by the thing met at rest', () => {
	const raw = 'the total turns grey when hovered';
	const met = ( ...states ) => judgeOne( [ tie ], { raw, states: { shop: [ 'rest', 'pointing at "Total"' ] }, things: [ thing( { states: new Set( states ) } ) ] } );
	assert.match( met( 'rest' ).why, /speak of a state/ );
	assert.equal( met( 'rest', 'pointing at "Total"' ).verdict, 'cured' );
} );

test( 'a check that did not work calls nothing cured, and keeps what it saw still differing', () => {
	const items = [ { id: 'X-1', verdict: 'cured', values: [ 'a' ] }, { id: 'X-2', verdict: 'not cured', values: [ 'b' ] } ];
	assert.equal( unanswered( items, null ), items );
	const [ one, two ] = unanswered( items, 'only 4 of 90 readings could be compared' );
	assert.deepEqual( [ one.verdict, one.values, two ], [ 'could not be checked', undefined, items[ 1 ] ] );
} );

test( 'an item is never guessed: a thing not met, a state not read, or no tie at all could not be checked', () => {
	assert.equal( judgeOne( [ tie ], { things: [] } ).verdict, 'could not be checked' );
	assert.equal( judgeOne( [ { ...tie, state: '^pointing' } ] ).verdict, 'could not be checked' );
	assert.equal( judgeOne( null ).verdict, 'could not be checked' );
} );

test( 'the register map ties an item to the words of the draft element it names', ( t ) => {
	const build = temp( t );
	write( path.join( build, 'skeleton', 'shop.inventory.json' ), { elements: [ { key: '12', words: 'Total' } ] } );
	const ties = mapTies( { build, map: { items: { 'X-1': { rows: [ { surface: 'shop', draftKey: '12', property: 'color', note: 'draft #111 -> clone #222' } ] } } } } );
	assert.deepEqual( [ ties[ 'X-1' ][ 0 ].words, ties[ 'X-1' ][ 0 ].was ], [ 'total', [ [ '#111', '#222' ] ] ] );
	assert.ok( kindsOf( 'color' ).includes( 'colour' ) );
} );

test( 'a tie that names no thing, or meets several, is for a person and never says "not cured"', () => {
	const things = [ 'Total', 'Total today', 'Total saved' ].map( ( name, i ) => thing( { name, ref: `cr-ref-shop-${ i }`, part: `part-${ i }` } ) );
	assert.equal( judgeOne( [ { surface: 'shop', what: '^colour$' } ], { rows: [ row() ] } ).verdict, 'could not be checked' );
	assert.equal( judgeOne( [ { ...tie, name: '^total' } ], { things, rows: things.map( ( t, i ) => row( { name: t.name, ref: t.ref, part: `part-${ i }`, clone: `rgb(${ i }, 9, 9)` } ) ) } ).verdict, 'could not be checked' );
} );

test( 'a box given another width says so where only what fills it changed with it', () => {
	const { draft } = basket();
	const item = ( o ) => ( { ...copy( draft.items.find( ( i ) => 'box' === i.kind ) ), roughly: false, moving: false, held: false, cut: '0 0 0 0', picture: '', ...o } );
	const side = ( w ) => ( { ...draft, root: { ...draft.root, x: 0, y: 0, w: 1000, h: 600 }, items: [ item( { n: 0, name: 'Summary Checkout', x: 600, y: 0, w, h: 300 } ), item( { n: 1, name: 'Checkout', x: 620, y: 20, w: w - 40, h: 50 } ), item( { n: 2, name: 'Keep looking', x: 620, y: 90, w: w - 40, h: 50 } ) ] } );
	assert.deepEqual( said( ownFaults( side( 360 ), side( 400 ) ).rows ), [ 'box width 360 -> 400' ] );
} );

test( 'a space between two lines set beside a picture is said, though the two together keep its middle', () => {
	const { draft } = basket();
	const words = copy( draft.items.find( ( i ) => 'words' === i.kind ) );
	const box = copy( draft.items.find( ( i ) => 'box' === i.kind ) );
	const item = ( base, o ) => ( { ...base, roughly: false, moving: false, held: false, cut: '0 0 0 0', picture: '', ...o } );
	const side = ( gap ) => ( { ...draft, root: { ...draft.root, x: 0, y: 0, w: 1000, h: 600 }, items: [
		item( box, { n: 0, name: '', x: 0, y: 0, w: 60, h: 100 } ),
		item( words, { n: 1, name: 'Choose a file', x: 80, y: 30 - gap / 2, w: 200, h: 20, lead: 20, lines: 1 } ),
		item( words, { n: 2, name: 'Up to ten', x: 80, y: 50 + gap / 2, w: 180, h: 20, lead: 20, lines: 1 } ),
	] } );
	assert.deepEqual( said( ownFaults( side( 2 ), side( 8 ) ).rows ), [ 'words space above 2 -> 8' ] );
} );

// --- after a press

const text = ( name, y, size = '16px' ) => ( { kind: 'words', name, region: 'page', x: 20, y, w: 200, h: 20, size, cut: '0 0 0 0', id: {} } );
const pageOf = ( title, ...rest ) => ( { items: [ text( title, 0, '40px' ), ...rest.map( ( w, i ) => text( w, 60 + i * 30 ) ) ] } );
const LEFT = [ 'Opening times', 'Where we are', 'Call the shop', 'Our story', 'Ask a question', 'Delivery costs', 'Returns' ];
const RIGHT = [ 'Every flavour', 'Box of six', 'Box of twelve', 'Pick a date', 'Gift message', 'Ribbon colour', 'Add to basket' ];
const pressed = ( draft, clone, state = 'after pressing "More"' ) => ( { state, draft, clone } );
const SAME = { alike: 1, title: true };

test( 'a press that leads to another page on each side is not compared, and both pages are named', () => {
	const said = ledApart( pressed( pageOf( 'About us', ...LEFT ), pageOf( 'Build a box', ...RIGHT ) ), SAME );
	assert.match( said.why, /"About us" on the draft, "Build a box" on the clone/ );
} );

test( 'a press that leaves other things on show on the same page is one row', () => {
	const said = ledApart( pressed( pageOf( 'Shop', ...LEFT ), pageOf( 'Shop', ...RIGHT ) ), SAME );
	assert.equal( said.row.what, 'what is shown after it' );
	assert.equal( said.row.name, 'More' );
	assert.match( said.row.draft, /Opening times/ );
	assert.match( said.row.clone, /Every flavour/ );
} );

test( 'a pressed view whose sides show other things counts as not compared: it answers no item and gives no "missing", but a switch of another colour in it is still told', ( t ) => {
	const button = ( ground ) => ( { ...boxed( 'Polarised', 0, 400, 200, 40 ), ground } );
	const rest = pageOf( 'Shop', ...LEFT );
	const after = ( list, ground ) => ( { ...pageOf( 'Shop', ...list ), items: [ ...pageOf( 'Shop', ...list ).items, text( 'Polarised', 410 ), button( ground ) ] } );
	const side = ( s ) => ( { ...page1( ...s.items ) } );
	const state = 'after pressing "Filter"';
	const r = judged( folderOf( t, [ [ 'shop', 375, 'rest', { draft: side( rest ), clone: side( rest ) } ], [ 'shop', 375, state, { draft: side( after( LEFT, 'rgb(9, 9, 9)' ) ), clone: side( after( RIGHT, 'rgb(90, 90, 90)' ) ) } ] ] ), [] );
	assert.deepEqual( [ r.index.map( ( v ) => v.state ), r.counts.views, r.counts.viewsUnread ], [ [ 'rest' ], 1, 1 ] );
	assert.match( r.notChecked.find( ( m ) => state === m.state ).why, /^NOT COMPARED: .*Opening times.* on the draft; .*Every flavour/ );
	assert.deepEqual( r.faults.map( ( f ) => f.what ).sort(), [ 'ground', 'what is shown after it' ] );
	assert.equal( [ ...r.things.values() ].some( ( x ) => 'Polarised' === x.name ), false );
	assert.equal( isLook( { what: 'ground', name: '', part: '' } ), false );
} );

test( 'NEGATIVE CONTROL: a press that changes a few words, a page at rest, or two sides that already differed as much, are compared as usual', () => {
	const near = [ ...LEFT.slice( 0, -1 ), 'Refunds' ];
	assert.equal( ledApart( pressed( pageOf( 'Shop', ...LEFT ), pageOf( 'Shop', ...near ) ), SAME ), null );
	assert.equal( ledApart( pressed( pageOf( 'About us', ...LEFT ), pageOf( 'Build a box', ...RIGHT ), 'rest' ), SAME ), null );
	const both = pressed( pageOf( 'Shop', ...LEFT ), pageOf( 'Shop', ...RIGHT ) );
	assert.equal( ledApart( both, startIn( both ) ), null );
} );

test( 'a pressed view of two different pages gives no fault and is listed as not checked', ( t ) => {
	const v = basket();
	const other = ( side ) => ( { ...side, items: side.items.map( ( i, n ) => ( 'words' === i.kind ? { ...i, name: `Another line ${ 'abcdefghijklmnopqrstuvwxyz'[ n % 26 ].repeat( 4 + n ) }` } : i ) ) } );
	const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', { ...v, clone: copy( v.draft ) } ], [ 'basket', 1440, 'after pressing "More"', { ...v, clone: other( v.draft ) } ] ] ), [] );
	assert.equal( r.faults.length, 0 );
	assert.match( r.notChecked.map( ( n ) => n.why ).join(), /led to another page or part/ );
} );

// --- the list a person works through

const fault = ( o ) => ( { kind: 'words', region: 'page', name: 'Order now', what: 'text size', draft: '16px', clone: '18px', ref: 'r1', block: 'sgs-button', part: 'sgs-button__label', rest: true, places: [ { surface: 'home', width: 1440, states: [ 'rest' ] } ], ...o } );
const named = ( name, what = 'missing on the clone', o = {} ) => fault( { name, what, ref: '', block: '', part: '', ...o } );

test( 'every value of one thing that differs is one row of the list, and says each value', () => {
	const list = listOf( [ fault(), fault( { what: 'weight', draft: '400', clone: '700' } ) ] );
	assert.equal( list.length, 1 );
	assert.deepEqual( list[ 0 ].values.map( ( v ) => v.what ), [ 'text size', 'weight' ] );
} );

test( 'a thing folded into the row of another, as the same change of the same part, is named there with its own values', () => {
	const at = ( name, ref, width, draft, clone ) => ( { kind: 'words', region: 'page', surface: 'home', state: 'rest', width, name, ref, block: 'sgs-label', part: '', what: 'space above', draft, clone, at: 0 } );
	const [ row, ...more ] = listOf( oneEach( [ at( 'Our story', 'a', 375, 88.3, 87.3 ), at( 'First steps', 'b', 375, 88.3, 87.3 ), at( 'First steps', 'b', 1440, 108.3, 107.3 ) ] ) );
	assert.equal( more.length, 0 );
	assert.deepEqual( row.things, [ 'Our story', 'First steps' ] );
	assert.deepEqual( row.values[ 0 ].also, [ { name: 'First steps', draft: 88.3, clone: 87.3 }, { name: 'First steps', draft: 108.3, clone: 107.3 } ] );
	assert.equal( 'also' in listOf( [ fault() ] )[ 0 ].values[ 0 ], false );
} );

test( 'words that went with the box they stand in are said by the box', () => {
	const list = listOf( [ named( 'Try our gift box Send one today', undefined, { kind: 'box' } ), named( 'Send one today' ), named( 'Try our gift box' ) ] );
	assert.equal( list.length, 1 );
	assert.equal( list[ 0 ].faults, 3 );
} );

test( 'five things or more that differ in one pressed view alone are one row for that view; four are four', () => {
	const at = ( n ) => named( `Line ${ 'abcdefgh'[ n ].repeat( 5 ) }`, 'colour', { rest: false, places: [ { surface: 'shop', width: 375, states: [ 'after pressing "Filter"' ] } ] } );
	const five = listOf( [ 0, 1, 2, 3, 4 ].map( at ) );
	assert.equal( five.length, 1 );
	assert.equal( five[ 0 ].kind, 'view' );
	assert.equal( five[ 0 ].faults, 5 );
	assert.equal( listOf( [ 0, 1, 2, 3 ].map( at ) ).length, 4 );
} );

test( 'NEGATIVE CONTROL: unlike things on one page stay apart, and no fault is lost', () => {
	const all = [ fault(), fault( { name: 'Our story', ref: 'r2', part: 'sgs-heading__text', block: 'sgs-heading' } ), named( 'Free delivery' ), named( 'Opening times', 'not in the draft' ), fault( { name: 'x', part: 'sgs-box__inner', ref: 'r3' } ), fault( { name: 'y', part: 'sgs-box__inner', ref: 'r4' } ) ];
	const list = listOf( all );
	assert.equal( list.length, all.length );
	assert.equal( list.reduce( ( n, r ) => n + r.faults, 0 ), all.length );
} );

// --- rows that move by themselves

const card = ( n, x, o = {} ) => ( { kind: 'box', name: `Card ${ 'abcd'[ n ] }`, region: 'page', x: x + n * 160, y: 100, w: 150, h: 150, cut: '0 0 0 0', id: { ref: 'row', block: 'row', part: 'row__item' }, ...o } );
const strip = ( x, o ) => ( { root: { x: 0, y: 0, w: 1440, h: 900 }, screen: { w: 1440, h: 900 }, height: 900, items: [ 0, 1, 2 ].map( ( n ) => card( n, x, o ) ) } );
const point = ( to ) => ( { state: 'pointing at "Card a"', draft: strip( 0 ), clone: to, base: { draft: strip( 0 ), clone: strip( 0 ) }, on: { name: 'Card a', ref: 'row', block: 'row', part: 'row__item' } } );

test( 'an item about what a press does is answered only where the control was pressed', () => {
	const tie = [ { surface: 'shop', what: 'what pressing', name: 'total' } ];
	assert.equal( judgeOne( tie ).verdict, 'could not be checked' );
	assert.match( judgeOne( tie ).why, /not pressed/ );
	assert.equal( judgeOne( tie, { states: { shop: [ 'rest', 'after pressing "Total"' ] } } ).verdict, 'cured' );
} );

test( 'a line one side writes in pieces reads as the line it draws: a comma that starts a piece belongs to the word before it', () => {
	const v = same();
	const line = v.clone.items.find( ( i ) => 'words' === i.kind && 'all' !== i.cut );
	const at = v.draft.items.find( ( i ) => 'words' === i.kind && i.name === line.name );
	line.name = 'Tinted lenses, category 3, 100% cover';
	const rest = { ...copy( at ), name: ', 100% cover', x: at.x + at.w * 0.6, w: at.w * 0.4 };
	Object.assign( at, { name: 'Tinted lenses, category 3', w: at.w * 0.6 } );
	v.draft.items.splice( v.draft.items.indexOf( at ) + 1, 0, rest );
	assert.deepEqual( ownFaults( v.draft, v.clone ).rows.filter( ( r ) => 'words' === r.what ), [] );
	const both = ownFaults( v.draft, { ...v.clone, items: v.clone.items.map( ( i ) => ( i === line ? { ...i, colour: 'rgb(255, 0, 0)' } : i ) ) } ).rows;
	assert.deepEqual( both.map( ( r ) => `${ r.what } ${ r.name }` ), [ 'colour Tinted lenses, category 3, 100% cover' ] );
} );

test( 'a heading that ends in another order\'s number is one line on both sides, whichever side writes it in pieces', () => {
	const v = same();
	const line = v.clone.items.find( ( i ) => 'words' === i.kind && 'all' !== i.cut );
	const at = v.draft.items.find( ( i ) => 'words' === i.kind && i.name === line.name );
	line.name = 'Order EC-2095';
	const number = { ...copy( at ), name: 'EC-10398', x: at.x + at.w * 0.4 + 4, w: at.w * 0.6 - 4 };
	Object.assign( at, { name: 'Order', w: at.w * 0.4 } );
	v.draft.items.splice( v.draft.items.indexOf( at ) + 1, 0, number );
	assert.deepEqual( ownFaults( v.draft, v.clone ).rows.map( ( r ) => `${ r.what } ${ r.name }` ), [ 'words Order EC-10398' ] );
} );

test( 'a page drawn in a stand-in font at one width is not compared there; a font that is wrong at every width is a difference', () => {
	const widths = [ 375, 768, 1200, 1440 ];
	const index = widths.map( ( width ) => ( { surface: 'about', state: 'rest', width } ) );
	const words = ( width, n ) => Array.from( { length: n }, () => ( { what: 'width of its words', surface: 'about', state: 'rest', width } ) );
	assert.deepEqual( [ ...standInFonts( [ ...words( 1200, 30 ), ...words( 1440, 1 ) ], index ) ], [ 'about|1200|rest' ] );
	assert.equal( standInFonts( widths.flatMap( ( w ) => words( w, 30 ) ), index ).size, 0 );
	assert.equal( standInFonts( words( 1200, 5 ), index ).size, 0 );
} );

test( 'a nameless part that grows by another amount each time it is looked at drifts by itself; one that grows the same is an answer to the mouse, whatever a larger one beside it does', () => {
	const disc = ( w, ref = 'd1' ) => ( { items: [ { kind: 'box', name: '', w, id: { ref, block: 'disc', part: 'disc__inner' } } ] } );
	const seen = new Map();
	const row = ( surface ) => ( { what: 'moves when pointed at', surface, ref: 'd1', block: 'disc', part: 'disc__inner', kind: 'box' } );
	for ( const [ surface, now ] of [ [ 'drift', 101.4 ], [ 'drift', 102.2 ], [ 'hover', 104 ], [ 'hover', 104 ], [ 'hover', 100 ] ] ) {
		noteGrowth( seen, surface, { base: { clone: disc( 100 ) }, clone: disc( now ) } );
	}
	noteGrowth( seen, 'hover', { base: { clone: disc( 200, 'd2' ) }, clone: disc( 208, 'd2' ) } );
	assert.equal( drifts( seen, row( 'drift' ) ), true );
	assert.equal( drifts( seen, row( 'hover' ) ), false );
	assert.equal( drifts( seen, { ...row( 'drift' ), what: 'size' } ), false );
} );

test( 'a row that steps along while one of its cards is pointed at does not say the card moves; a card that moves alone does', () => {
	assert.deepEqual( said( actedFaults( point( strip( 34 ) ) ).rows ?? actedFaults( point( strip( 34 ) ) ) ).filter( ( r ) => /moves/.test( r ) ), [] );
	const alone = strip( 0 );
	alone.items[ 0 ].x = 6;
	assert.equal( said( actedFaults( point( alone ) ).rows ?? actedFaults( point( alone ) ) ).filter( ( r ) => /moves/.test( r ) ).length, 1 );
} );

test( 'what drifts into view as the keyboard reaches another thing does not say it moves; the thing reached does', () => {
	const alone = strip( 0 );
	alone.items[ 0 ].x = 6;
	const v = point( alone );
	const moves = ( name ) => said( actedFaults( { ...v, state: `reaching "${ name }" by keyboard`, on: { ...v.on, name } } ) ).filter( ( r ) => /moves/.test( r ) ).length;
	assert.deepEqual( [ moves( 'some other link' ), moves( alone.items[ 0 ].name ) ], [ 0, 1 ] );
	// The other cards came in with it, by the same way: it drifted too.
	alone.items.forEach( ( i ) => ( i.y += 20 ) );
	alone.items[ 0 ].x = v.base.clone.items[ 0 ].x;
	assert.equal( moves( alone.items[ 0 ].name ), 0 );
} );

test( 'which cards of a moving row are in view is not said to be missing or added; a card of a row that stands still is', () => {
	const other = ( o ) => ( { ...strip( 0, o ), items: [ card( 0, 0, o ), card( 1, 0, o ) ] } );
	const gone = ( o ) => said( ownFaults( strip( 0, o ), other( o ) ).rows ).filter( ( r ) => /missing/.test( r ) ).length;
	assert.equal( gone( { moving: true } ), 0 );
	assert.equal( gone( {} ), 1 );
} );

// --- what is agreed to differ, and known false readings

const SITES = path.join( HERE, '..', '..', '..', 'sites' );
const lists = [ [ 'every site', everywhere() ], ...fs.readdirSync( SITES ).map( ( s ) => [ s, ofSite( path.join( SITES, s, 'build' ) ) ] ).filter( ( [ , l ] ) => l.length ) ];
// Reviews in a row: `reach`: the row has a scroll bar's reach to read; `cut`: how the cards past the edge are held.
const slid = ( reach, cut, w = 1400 ) => ( { root: { x: 0, y: 0, w, h: 600 }, screen: [ w, 900, 0 ], height: 600, sideways: 0, items: [
	{ ...text( 'What people say', 20, '40px' ), lead: 20, lines: 1 },
	...[ 'Quick and kind', 'Lovely glasses', 'Would go again', 'Helped my mother', 'Best in town' ].map( ( name, i ) => {
		const wraps = 'wraps' === cut && i > 2;
		return { ...text( name, wraps ? 320 : 140 ), x: 40 + ( wraps ? i - 3 : i ) * 460, lead: 20, lines: 1, ...( i > 2 && ! wraps ? cut : {} ) };
	} ),
	...( reach ? [ { kind: 'sliding row', name: 'Quick and kind Lovely glasses', region: 'page', x: 20, y: 100, w: 1360, h: 180, run: 2300, id: {} } ] : [] ),
] } );
test( 'a row the clone slides by moving its cards is not a missing row, and one that wraps instead is', () => {
	const missing = ( clone, draft = slid( true, { away: true } ) ) => ownFaults( draft, clone ).rows.filter( ( r ) => 'sliding row' === r.kind ).map( ( r ) => r.what );
	assert.deepEqual( missing( slid( false, { cut: 'all' } ) ), [] );
	assert.deepEqual( missing( slid( false, 'wraps' ) ), [ 'missing on the clone' ] );
	assert.deepEqual( missing( slid( true, { away: true } ), slid( false, { cut: 'all' } ) ), [] );
} );
test( 'the same row at another height of the page is one row, and a row of its own height says so', () => {
	const low = slid( true, { away: true } );
	low.items = low.items.map( ( i, n ) => ( n ? { ...i, y: i.y + 500, ...( 'sliding row' === i.kind ? { x: 500, w: 600, h: 420 } : {} ) } : i ) );
	const rows = ownFaults( slid( true, { away: true } ), low ).rows.filter( ( r ) => 'sliding row' === r.kind ).map( ( r ) => r.what );
	assert.ok( rows.length && ! rows.some( ( w ) => /missing|not in the draft/.test( w ) ), rows.join() );
} );

test( 'a line ruled as a box\'s edge and one drawn as a thin box are one line, compared as a line', () => {
	const page = ( ...items ) => ( { root: { x: 0, y: 0, w: 375, h: 600 }, screen: [ 375, 900, 0 ], height: 600, sideways: 0, items: [ { ...text( 'Order by phone', 140 ), lead: 20, lines: 1 }, ...items.map( ( i ) => ( { kind: 'box', region: 'page', x: 20, w: 335, cut: '0 0 0 0', id: {}, picture: '', shadow: 'none', corners: '0 0 0 0', opacity: '1.00', ...i } ) ) ] } );
	const edge = page( { name: 'Order by phone', y: 120, h: 51, ground: 'rgb(255, 255, 255)', border: '1 solid rgb(10, 126, 168) / 0 / 0 / 0' } );
	const thin = ( ground, y = 120, h = 1 ) => page( { name: '', y, h, ground, border: '0 / 0 / 0 / 0' } );
	const said = ( c ) => ownFaults( edge, c ).rows.filter( ( r ) => 'box' === r.kind ).map( ( r ) => r.what );
	assert.deepEqual( said( thin( 'rgb(10, 126, 168)' ) ), [] );
	assert.deepEqual( said( thin( 'rgb(200, 0, 0)' ) ), [ 'ground' ] );
	assert.deepEqual( said( thin( 'rgb(10, 126, 168)', 120, 3 ) ), [ 'height' ] );
	assert.ok( said( thin( 'rgb(10, 126, 168)', 300 ) ).includes( 'missing on the clone' ), 'a line somewhere else is another line' );
} );

const pageFor = ( e ) => [ 'home', 'header', 'template-cart', 'template-checkout', 'shop', 'product' ].find( ( s ) => ! e.surfaces || new RegExp( e.surfaces, 'iu' ).test( s ) );
const answers = ( e, x ) => {
	const on = agreedOn( [ e ], pageFor( e ) );
	const i = { region: 'page', x: 0, y: 0, w: 50, h: 20, ...x };
	return !! ( e.side ? on.thing( i, 'either' === e.side ? 'draft' : e.side, [ i ] ) : on.row( { ref: '', block: '', part: '', draft: '', clone: '', ...x } ) );
};
for ( const [ whose, entries ] of lists ) {
	for ( const e of entries.filter( ( x ) => ! x.whole && ! x.within ) ) {
		test( `agreed on ${ whose }: ${ e.id } takes out what it covers and nothing like it`, () => {
			assert.ok( e.reason && e.covers?.length && e.not?.length, 'a reason, and an example each way' );
			assert.ok( e.name || e.on || e.line, 'tied to a thing' );
			e.covers.forEach( ( x ) => assert.equal( answers( e, x ), true, JSON.stringify( x ) ) );
			e.not.forEach( ( x ) => assert.equal( answers( e, x ), false, JSON.stringify( x ) ) );
			if ( e.side && 'either' !== e.side ) {
				const i = { region: 'page', x: 0, y: 0, w: 50, h: 20, ...e.covers[ 0 ] };
				assert.equal( agreedOn( [ e ], pageFor( e ) ).thing( i, 'draft' === e.side ? 'clone' : 'draft', [ i ] ), null, 'the other side drawing it alone is a fault' );
			}
		} );
	}
}

const page1 = ( ...items ) => ( { root: { x: 0, y: 0, w: 1440, h: 900 }, screen: { w: 1440, h: 900 }, height: 900, sideways: 0, items: items.map( ( i ) => ( 'words' === i.kind ? { lead: 20, lines: 1, ...i } : i ) ) } );
const boxed = ( name, x, y, w, h, o = {} ) => ( { ...text( name, y ), kind: 'box', x, w, h, ...o } );
const none = ( e ) => ( i, side ) => ( e.side === side && new RegExp( e.name ).test( i.name ) ? e : null );

test( 'an agreed box goes with everything in it, so its price is not paired with another price; without the entry it is said to be missing', () => {
	const at = ( i, x, size ) => ( { ...i, x, w: 40, size } );
	const draft = page1( text( 'Our boxes', 10 ), boxed( 'One-off box£21.50', 0, 100, 400, 60 ), text( 'One-off box', 110 ), at( text( '£21.50', 112 ), 300, '13px' ) );
	const clone = page1( text( 'Our boxes', 10 ), at( text( '£21.50', 700 ), 16, '20px' ) );
	const e = { id: 'x', side: 'draft', apart: true, name: '^One-off box' };
	const r = ownFaults( draft, clone, none( e ) );
	assert.deepEqual( said( r.rows ).filter( ( v ) => /size/.test( v ) ), [] );
	assert.equal( r.left.length, 3 );
	assert.equal( r.rows.filter( ( v ) => 'not in the draft' === v.what ).length, 1 );
	assert.ok( ownFaults( draft, clone ).rows.some( ( v ) => /size/.test( v.what ) || 'missing on the clone' === v.what ) );
	const both = page1( ...clone.items, text( 'One-off box', 740 ) );
	assert.ok( ! ownFaults( draft, both, none( e ) ).left.some( ( l ) => 'One-off box' === l.name ), 'the clone has these words too: they are compared' );
} );

test( 'a price with and without its pence, and a line with and without its dot, are the same words; another price is not', () => {
	const pair = ( a, b ) => ownFaults( page1( text( 'Our boxes', 10 ), text( a, 100 ) ), page1( text( 'Our boxes', 10 ), text( b, 100 ) ) );
	assert.equal( pair( 'Add to basket · £21.50', 'Add to basket £21.50' ).rows.filter( ( r ) => /missing|not in/.test( r.what ) ).length, 0 );
	assert.deepEqual( pair( '£38.00', '£38' ).rows.map( ( r ) => [ r.what, r.draft, r.clone ] ), [ [ 'words', '£38.00', '£38' ] ] );
	const larger = ownFaults( page1( text( 'Our boxes', 10 ), text( '£38.00', 100 ) ), page1( text( 'Our boxes', 10 ), text( '£38', 100, '30px' ) ) ).rows;
	assert.ok( larger.some( ( r ) => 'size' === r.what ) && ! larger.some( ( r ) => /missing|not in/.test( r.what ) ), 'a price in another size is that price in another size, not one gone and one added' );
	assert.ok( pair( '£38.00', '£36' ).rows.length > 0 );
	assert.ok( ! pair( '£38.00', '£36' ).rows.some( ( r ) => 'words' === r.what && '£38' === r.clone ) );
} );

test( 'the space over a line is said by the slider dots that stand in it, when it is theirs', () => {
	const dots = ( y, o ) => [ 0, 1, 2 ].map( ( n ) => ( { ...boxed( '', 100 + n * 20, y, 12, 12 ), id: { ref: 'slides', block: 'slider', part: 'slider__dot' }, ...o } ) );
	const at = ( y, words ) => page1( text( 'What they say', 10 ), ...dots( y, { roughly: true } ), text( 'ask away', words ) );
	const r = ownFaults( at( 70, 142 ), at( 70, 166 ) ).rows;
	assert.deepEqual( r.map( ( v ) => [ v.what, v.part, v.draft, v.clone ] ), [ [ 'space below', 'slider__dot', 60, 84 ] ] );
	const short = ownFaults( at( 50, 82 ), at( 50, 96 ) ).rows;
	assert.deepEqual( short.map( ( v ) => [ v.what, v.part, v.draft, v.clone ] ), [ [ 'space below', 'slider__dot', 20, 34 ] ], 'a whole space under 100px too' );
	const lone = ( y, words ) => page1( text( 'What they say', 10 ), dots( y, { roughly: true } )[ 0 ], text( 'ask away', words ) );
	assert.deepEqual( ownFaults( lone( 70, 142 ), lone( 70, 166 ) ).rows.map( ( v ) => v.what ), [ 'space above' ], 'one mark is no row of dots' );
} );

test( 'a space kept inside the thing above is said on that thing; any other on the thing below', () => {
	const at = ( y, room ) => page1( { ...text( 'Where we are', 10 ), room: [ 0, room ] }, { ...text( 'Clinic', y ), room: [ 0, 0 ] } );
	assert.deepEqual( ownFaults( at( 60, 4 ), at( 66, 10 ) ).rows.map( ( r ) => [ r.name, r.what ] ), [ [ 'Where we are', 'space below' ] ] );
	assert.deepEqual( ownFaults( at( 60, 4 ), at( 66, 4 ) ).rows.map( ( r ) => [ r.name, r.what ] ), [ [ 'Clinic', 'space above' ] ] );
	const two = ( y, room ) => page1( { ...text( 'Phone', 10 ), w: 90, room: [ 0, room ] }, { ...text( 'Email', 10 ), x: 200, w: 90, room: [ 0, 2.5 ] }, { ...text( 'Clinic', y ), room: [ 0, 0 ] } );
	assert.deepEqual( ownFaults( two( 60, 0 ), two( 61, 3.5 ) ).rows.map( ( r ) => [ r.name, r.what, r.draft, r.clone ] ), [ [ 'Phone', 'space below', 2.5, 3.5 ] ], 'the thing that holds the row above open says it' );
} );

test( 'tabs as wide together as the field under them are not a fault of their own; tabs that end elsewhere are', () => {
	const form = ( w, tab ) => page1( text( 'Welcome', 10 ), boxed( 'Sign in', 40, 100, tab, 50 ), boxed( 'Create account', 40 + tab + 10, 100, tab, 50 ), { ...text( 'Sign in', 115 ), x: 60, w: 50 }, { ...text( 'Create account', 115 ), x: 60 + tab + 10, w: 70 }, { ...boxed( 'Email', 40, 200, w, 54 ), kind: 'field' } );
	const wide = ( r ) => r.rows.filter( ( v ) => 'width' === v.what ).map( ( v ) => v.name );
	assert.deepEqual( wide( ownFaults( form( 690, 340 ), form( 300, 145 ) ) ), [ 'Email' ] );
	assert.ok( wide( ownFaults( form( 690, 340 ), form( 690, 145 ) ) ).some( ( n ) => /Sign in|Create/.test( n ) ) );
} );

test( 'a press after which things are gone says how many differ', () => {
	const was = page1( text( 'Opening times', 10 ), text( 'Where we are', 60 ) );
	const now = page1( text( 'Opening times', 10 ) );
	const v = changed( was, now );
	assert.match( String( v ), /1 things/ );
	assert.doesNotMatch( String( v ), /\(0 things/ );
} );

test( 'a thing that moves by itself in one of the two readings is no answer to a press; what changed beside it is', () => {
	const strip = ( more ) => ( { ...text( 'Fresh when you order', 60 ), id: { block: 'strip', part: 'label' }, ...more } );
	const rest = page1( text( 'Opening times', 10 ), strip( {} ) );
	const drifts = page1( text( 'Opening times', 10 ), strip( { x: -200, moving: true } ) );
	assert.equal( changed( rest, drifts ), '' );
	assert.equal( changed( drifts, rest ), '' );
	assert.match( changed( rest, page1( text( 'Opening times', 10 ), text( 'Closed today', 40 ), strip( { x: -200, moving: true } ) ) ), /1 things look different, first: words "Closed today"/ );
	assert.match( changed( rest, page1( text( 'Opening times', 10 ), strip( { x: -200 } ) ) ), /1 things/, 'one that was moved by the press and rests is' );
} );

// --- what was not read

test( 'everything left unpressed is named, each once with its count, however many there are', () => {
	const said1 = counted( [ ...Array.from( { length: 14 }, ( _, i ) => `Colour ${ i }` ), 'Saved', 'Saved', '' ] );
	assert.match( said1, /Colour 13/ );
	assert.match( said1, /Saved \(2 of them\)/ );
	assert.match( said1, /a thing with no words/ );
} );

test( 'a control is spared for a reason that is said; a link to another page on both sides is no gap, nor is a button that is pressed', () => {
	const c = ( words, more = {} ) => ( { words, tag: 'BUTTON', ...more } );
	const why = ( d, k ) => whyNotPressed( { d, c: k }, /^remove/i );
	assert.match( why( c( 'Remove' ), c( 'Remove' ) ), /remove something/ );
	assert.match( why( c( 'Edit' ), c( 'Edit', { leaves: true } ) ), /link to another page on the clone only/ );
	assert.match( why( c( 'Next', { off: true } ), c( 'Next' ) ), /cannot be pressed on the draft/ );
	assert.match( why( c( 'Sort', { tag: 'SELECT', field: true } ), c( 'Sort', { tag: 'SELECT', field: true } ) ), /drawn by the browser/ );
	assert.equal( why( c( 'Shop', { leaves: true } ), c( 'Shop', { leaves: true } ) ), null );
	assert.equal( why( c( 'More' ), c( 'More' ) ), null );
} );

test( 'pages are pressed at the three widths, and a state the walker sets in the draft alone is looked for, never dropped', () => {
	const cfg = { states: [ { name: 'rest' }, { name: 'topic chosen', draft: async () => {}, live: async () => {} } ], auto: {} };
	const { jobs } = jobsOf( { key: 'help', cfg } );
	assert.deepEqual( jobs.filter( ( j ) => 'press' === j.kind ).map( ( j ) => j.width ), [ 1440, 768, 375 ] );
	assert.deepEqual( jobs.filter( ( j ) => 'alone' === j.kind ).map( ( j ) => j.state ), [ 'topic chosen' ] );
	assert.equal( jobsOf( { key: 'help', cfg, act: false } ).missing[ 0 ].state, 'topic chosen' );
} );

test( 'a run asked for the header alone says that the filled basket was not opened, and which page to add', async ( t ) => {
	const page = ( template, draftIndex = 'Shop.dc.html' ) => ( { walker: 'w.mjs', target: { template }, draftIndex } );
	const list = { header: { walker: 'w.mjs', tree: 'trees/sgs_header/header.json' }, home: page(), item: page( 'single-product' ), pay: page( 'checkout' ) };
	const [ line, ...more ] = bagLeftShut( list, [ 'header', 'home' ] );
	assert.deepEqual( [ line.surface, line.state, more.length ], [ 'header', 'with goods in the basket', 0 ] );
	assert.match( line.why, /Add pay to --surfaces/ );
	assert.match( toCheck( [ line ] )[ 0 ].why, /not opened with goods in it/ );
	assert.deepEqual( [ bagLeftShut( list, null ), bagLeftShut( list, [ 'header', 'pay' ] ), bagLeftShut( list, [ 'home' ] ), bagLeftShut( { ...list, pay: page( 'checkout', 'Checkout.dc.html' ) }, [ 'header' ] ) ], [ [], [], [], [] ] );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'after-clone-' ) );
	t.after( () => fs.rmSync( repo, { recursive: true } ) );
	fs.mkdirSync( path.join( repo, 'sites', 'acme', 'build' ), { recursive: true } );
	fs.writeFileSync( path.join( repo, 'sites', 'acme', 'build', 'surfaces.json' ), JSON.stringify( list ) );
	const { missing } = await siteSurfaces( { repo, client: 'acme', origin: 'http://acme.test', only: [ 'header' ] } );
	assert.ok( missing.some( ( m ) => m.why === line.why ) );
} );

test( 'the header\'s basket button is opened with goods in the basket too, at every pressed width, by its words, its label or its part', () => {
	const cfg = { states: [ { name: 'rest' } ], auto: {} };
	assert.deepEqual( jobsOf( { key: 'header', cfg, bag: true } ).jobs.filter( ( j ) => 'bag' === j.kind ).map( ( j ) => j.width ), [ 1440, 768, 375 ] );
	assert.equal( jobsOf( { key: 'header', cfg } ).jobs.filter( ( j ) => 'bag' === j.kind ).length, 0 );
	const c = ( o ) => ( { words: '1', label: '', cls: '', ...o } );
	assert.ok( isBag( { d: c( { words: 'BAG 1' } ), c: c(), part: '' } ) && isBag( { d: c(), c: c( { label: 'Open the basket' } ), part: '' } ) && isBag( { d: c(), c: c(), part: 'sgs-cart__toggle' } ) );
	assert.ok( ! isBag( { d: c( { words: 'Baggy jumpers' } ), c: c( { words: 'Menu' } ), part: 'sgs-button' } ) );
} );

test( 'a state set in the draft alone is found in the pressed view that shows it, and never taken for the page at rest when one line of it differs', () => {
	const lines = Array.from( { length: 20 }, ( _, i ) => text( `Line ${ i }`, 10 + ( 30 * i ) ) );
	const [ rest, pressed ] = [ page1( ...lines ), page1( ...lines, text( 'Thank you', 700 ) ) ];
	const index = [ [ 'rest', rest ], [ 'after pressing "Send"', pressed ] ].map( ( [ state, side ] ) => ( { surface: 'help', width: 1440, state, side } ) );
	const load = ( v ) => ( { draft: v.side } );
	const alone = ( side ) => ( { surface: 'help', width: 1440, state: 'sent', shows: showing( side ) } );
	assert.equal( readAs( alone( pressed ), index, load ), 'help|1440|after pressing "Send"' );
	assert.equal( readAs( alone( pressed ), index.slice( 0, 1 ), load ), null );
	assert.equal( readAs( alone( rest ), index, load ), 'help|1440|rest' );
} );

test( 'the list for a person has one row a page and reason, with every width and state', () => {
	const list = toCheck( [ ...[ 375, 768 ].map( ( width ) => ( { surface: 'blog', state: 'rest', width, why: 'no such page' } ) ), { surface: 'blog', state: 'pressing', width: 375, why: 'no such page' }, ...LIMITS ] );
	assert.deepEqual( list[ 0 ], { why: 'no such page', places: [ { surface: 'blog', states: [ 'rest', 'pressing' ], widths: [ 375, 768 ] } ] } );
	assert.equal( list.length, 1 + LIMITS.length );
	// One kind of reason is one row, each page keeping its own particulars; a reason met once is said whole.
	const kind = ( surface, n ) => ( { surface, state: 'rest', width: 375, why: `"Menu": the two sides show too different an amount: ${ n } on the draft` } );
	assert.deepEqual( toCheck( [ kind( 'a', 4 ), kind( 'b', 9 ) ] ), [ { why: 'the two sides show too different an amount', places: [ [ 'a', 4 ], [ 'b', 9 ] ].map( ( [ surface, n ] ) => ( { surface, states: [ 'rest' ], widths: [ 375 ], say: kind( surface, n ).why } ) ) } ] );
	assert.deepEqual( toCheck( [ kind( 'a', 4 ) ] ), [ { why: kind( 'a', 4 ).why, places: [ { surface: 'a', states: [ 'rest' ], widths: [ 375 ] } ] } ] );
} );

test( 'a press that leads both sides to another page read here is compared there, not twice', ( t ) => {
	const page = ( n, o = {} ) => page1( ...Array.from( { length: 12 }, ( _, i ) => text( `${ n } line ${ i }`, 10 + ( 30 * i ), i ? '16px' : o.size ) ) );
	const [ a, b ] = [ { draft: page( 'A' ), clone: page( 'A' ) }, { draft: page( 'B' ), clone: page( 'B', { size: '40px' } ) } ];
	const views = [ [ 'a', 1440, 'rest', a ], [ 'b', 1440, 'rest', b ], [ 'a', 1440, 'after pressing "Read our story"', b ] ];
	const r = judged( folderOf( t, views ), [] );
	assert.deepEqual( r.faults.map( ( f ) => [ f.what, f.places.map( ( p ) => p.surface ) ] ), [ [ 'size', [ 'b' ] ] ] );
	assert.deepEqual( r.readAs, [ { surface: 'a', state: 'after pressing "Read our story"', width: 1440, as: 'b|1440|rest' } ] );
	// Where the clone lands elsewhere, the press itself is what differs.
	assert.equal( judged( folderOf( t, [ ...views.slice( 0, 2 ), [ 'a', 1440, 'after pressing "Read our story"', { draft: b.draft, clone: a.clone } ] ] ), [] ).readAs.length, 0 );
} );

test( 'a form refused on one side and sent on the other, and a list empty on one side only, are other states, not faults', () => {
	const fields = ( ...w ) => page1( ...Array.from( { length: 9 }, ( _, i ) => text( `Line ${ i }`, 10 + ( 30 * i ) ) ), ...w );
	const asked = fields( { ...boxed( 'Email', 20, 400, 200, 40 ), kind: 'field' }, text( 'Please choose at least one topic', 450 ) );
	assert.match( unfit( { state: 'form sent', draft: asked, clone: fields( text( 'Message sent', 400 ) ) } ), /refused on the draft and went through on the clone/ );
	assert.equal( unfit( { state: 'form sent', draft: asked, clone: asked } ), null );
	assert.match( unfit( { state: 'rest', draft: fields( text( 'Nothing saved yet', 400 ) ), clone: fields( text( '1 frame', 400 ) ) } ), /the list is empty on the draft/ );
	assert.equal( unfit( { state: 'rest', draft: fields( text( 'Nothing saved yet', 400 ) ), clone: fields() } ), null );
} );

test( 'a button several cards say is not taken for one far away when its own place holds other words', () => {
	const at = ( name, x, y ) => ( { ...text( name, y ), x, w: 100 } );
	const row = ( name ) => [ 0, 400, 800 ].flatMap( ( x, i ) => [ at( `Card ${ i }`, x, 900 ), at( name, x, 940 ) ] );
	const { pairs } = ownFaults( page1( text( 'Box of six', 10 ), text( 'In your basket', 60 ), ...row( 'Add to basket' ) ), page1( text( 'Box of six', 10 ), at( 'Add to basket', 700, 60 ), ...row( 'Pick flavours' ) ) );
	assert.deepEqual( pairs.filter( ( [ d ] ) => 'Add to basket' === d.name ).map( ( [ , c ] ) => [ c.name, c.x ] ).sort(), [ [ 'Pick flavours', 0 ], [ 'Pick flavours', 400 ], [ 'Pick flavours', 800 ] ].sort() );
} );

test( 'words pushed under their neighbour by a narrower column above say nothing: the column does', () => {
	const at = ( i, x, w ) => ( { ...i, x, w } );
	const form = ( wide, under ) => page1( boxed( 'Sign in', 20, 0, 530, under ? 230 : 160 ), at( text( 'Your account', 10 ), 40, 120 ), { ...boxed( 'Email', 40, 50, wide, 50 ), kind: 'field' }, at( text( 'Send', 121 ), 40, 100 ), at( text( 'Forgotten your password?', under ? 191 : 121 ), under ? 40 : 340, 184 ) );
	assert.deepEqual( ownFaults( form( 490, false ), form( 295, true ) ).rows.map( ( r ) => `${ r.what } ${ r.name }` ), [ 'width Email' ] );
	assert.ok( ownFaults( form( 490, false ), form( 490, true ) ).rows.some( ( r ) => /space|how it stands/.test( r.what ) ), 'with no narrower column it is its own' );
} );

test( 'a tick one side draws as a picture and the other with the edges of a box is one row', () => {
	const tick = ( o ) => page1( text( 'Restaurant', 100 ), { ...boxed( '', 300, 103, 14, 14 ), ...o } );
	assert.deepEqual( ownFaults( tick( { kind: 'icon' } ), tick( { x: 304, w: 5, h: 11, border: '2px solid red' } ) ).rows.map( ( r ) => [ r.what, r.draft, r.clone ] ), [ [ 'drawing', 'an icon 14 x 14', 'a box 5 x 11' ] ] );
} );

test( 'a long space down the page is not said where things in it changed height themselves', () => {
	const tall = ( by, own ) => page1( { ...text( 'Left column', 0 ), w: 100 }, boxed( 'Card', 300, 100, 300, 200 + own, { ground: 'red' } ), { ...text( 'In the card', 120 ), x: 320 }, { ...text( 'Far below', 900 + by ), w: 100 } );
	const spaces = ( c ) => ownFaults( tall( 0, 0 ), c ).rows.filter( ( r ) => 'Far below' === r.name && 'space above' === r.what ).length;
	assert.deepEqual( [ spaces( tall( 20, 30 ) ), spaces( tall( 30, 0 ) ) ], [ 0, 1 ] );
} );

test( 'a thing pointed at whose surroundings held as many more before is judged; one that emptied while it was pointed at is not', () => {
	const of = ( n ) => page1( ...Array.from( { length: n }, ( _, i ) => text( `Line ${ i }`, 10 + ( 30 * i ) ) ) );
	const v = { state: 'pointing at "Email"', draft: of( 4 ), clone: of( 25 ), base: { draft: of( 4 ), clone: of( 25 ) } };
	assert.equal( unfit( v ), null );
	assert.match( unfit( { ...v, base: { draft: of( 25 ), clone: of( 25 ) } } ), /too different an amount/ );
} );

// A page of 20 lines, 12 boxes and 4 icons, with what the page itself counted (`count`) unless `counted` is false.
const wholePage = ( counted = true ) => {
	const items = [ ...Array.from( { length: 20 }, ( _, i ) => text( `Line number${ i }`, 10 + ( 30 * i ) ) ), ...Array.from( { length: 12 }, ( _, i ) => boxed( '', 0, 700 + ( 60 * i ), 400, 50 ) ), ...Array.from( { length: 4 }, ( _, i ) => ( { ...boxed( '', 0, 1500 + ( 40 * i ), 20, 20 ), kind: 'icon' } ) ) ];
	return { ...page1( ...items ), ...( counted ? { count: { words: [ 'line', ...Array.from( { length: 20 }, ( _, i ) => `number${ i }` ) ], boxes: 12, pictures: 0, icons: 4, fields: 0, wide: 1440 } } : {} ) };
};
const blinded = ( side, keep ) => ( { ...side, items: side.items.filter( keep ) } );

test( 'a reader blind to one kind of thing on both sides alike is told by the count of the page itself: the view is not judged, nor what is pointed at on that page', ( t ) => {
	const side = wholePage();
	assert.equal( unfit( { state: 'rest', draft: side, clone: side } ), null );
	for ( const [ keep, why ] of [ [ ( i ) => 'box' !== i.kind, /only 0 of the 12 boxes/ ], [ ( i ) => 'words' !== i.kind, /only 0 of the 21 words/ ], [ ( i ) => 'icon' !== i.kind, /only 0 of the 4 icons/ ], [ ( i, n ) => n % 2, /only 6 of the 12 boxes/ ] ] ) {
		const v = { state: 'rest', draft: blinded( side, keep ), clone: blinded( side, keep ) };
		assert.match( unfit( v ), why );
		const near = { ...v, state: 'pointing at "Line number1"', draft: blinded( wholePage( false ), keep ), clone: blinded( wholePage( false ), keep ) };
		const r = judged( folderOf( t, [ [ 'basket', 1440, 'rest', v ], [ 'basket', 1440, near.state, near ] ] ), [] );
		assert.deepEqual( [ r.index.length, r.counts.viewsUnread ], [ 0, 2 ] );
		assert.match( r.notChecked[ 1 ].why, /the whole of the page it is on/ );
	}
	const one = blinded( side, ( i ) => 'number3' !== i.name.slice( 5 ) );
	assert.equal( unfit( { state: 'rest', draft: one, clone: one } ), null, 'one line the two counts disagree on' );
} );

test( 'without that count, less of any kind read of the draft than last time is told, a thing the clone lost is not, and the result says the count is missing', ( t ) => {
	const side = wholePage( false );
	const last = judged( folderOf( t, [ [ 'basket', 1440, 'rest', { draft: side, clone: side } ] ] ), [] );
	assert.match( limitsOf( last.counted )[ 0 ].why, /no second count/ );
	const noIcons = blinded( side, ( i ) => 'icon' !== i.kind );
	const was = last.sizes.get( 'basket|1440|rest' );
	const blind = ( reader ) => judged( folderOf( t, [ [ 'basket', 1440, 'rest', { draft: noIcons, clone: noIcons } ] ], { reader } ), [], last.sizes ).notChecked.map( ( m ) => m.why );
	assert.match( blind( undefined )[ 0 ], /less was read of the draft/ );
	assert.deepEqual( blind( 'another reader' ), [], 'another reader sees another number of things' );
	assert.match( unfit( { state: 'rest', draft: noIcons, clone: noIcons }, { ...was, sameReader: true } ), /less was read of the draft, which has not changed, than last time: 0 icons, 4 then/ );
	assert.equal( unfit( { state: 'rest', draft: side, clone: noIcons }, was ), null );
	const whole = wholePage();
	assert.equal( limitsOf( judged( folderOf( t, [ [ 'basket', 1440, 'rest', { draft: whole, clone: whole } ] ] ), [] ).counted ), LIMITS );
} );

test( 'a part a ruling leaves out is left out of the reading on both sides, on its own page, and named', () => {
	const e = { id: 'maker', reason: 'set aside', surfaces: '^home$', within: { draft: '#maker', live: '.ref-9' } };
	const cfg = { states: [], auto: { root: { draft: 'main' }, exclude: { live: [ '.bar' ] } } };
	const r = partsOut( [ e ], 'home', cfg );
	assert.deepEqual( r.cfg, { states: [], auto: { root: { draft: 'main' }, exclude: { draft: [ '#maker' ], live: [ '.bar', '.ref-9' ] } } } );
	assert.deepEqual( r.missing.map( ( m ) => [ m.surface, m.agreed ] ), [ [ 'home', 'maker' ] ] );
	assert.deepEqual( cfg.auto.exclude, { live: [ '.bar' ] } );
	assert.deepEqual( partsOut( [ e ], 'basket', cfg ), { cfg, missing: [] } );
	assert.equal( leftOut( [ e ], 'home' ), null );
} );

test( 'what stays out of sight is one line a page: a nameless thing of another size at each width is one thing, and a thing at some widths says which', () => {
	const g = ( width, ...out ) => ( { surface: 'home', width, out: new Set( out ), met: new Set() } );
	const at = ( w ) => `a picture with no words, ${ w } x 40, in the main`;
	const r = neverSeen( new Map( [ [ 1, g( 375, at( 48 ), 'Free delivery' ) ], [ 2, g( 1440, at( 90 ) ) ] ] ) );
	assert.equal( r.length, 1 );
	assert.deepEqual( r[ 0 ].texts, [ 'Free delivery', at( 48 ) ] );
	assert.match( r[ 0 ].why, /Free delivery \(at 375\) \/ a picture with no words, 48 x 40, in the main$/ );
} );

test( 'a page a ruling leaves out is named once with the ruling, gives no fault and is no gap; another page is untouched', ( t ) => {
	const ruling = { id: 'diary', reason: 'the diary is not part of a run', whole: true, surfaces: '^diary' };
	assert.equal( leftOut( [ ruling ], 'diary-post' ), ruling );
	assert.equal( leftOut( [ ruling, { id: 'x', name: 'y' } ], 'basket' ), null );
	const bad = page1( text( 'Baked today', 100, { size: '20px' } ) );
	const v = { draft: page1( text( 'Baked today', 100 ) ), clone: bad };
	const missing = [ { surface: 'diary', state: 'pressing', width: 375, why: 'no such page' }, { surface: 'basket', state: 'pressing', width: 375, why: 'no button' } ];
	const r = judged( folderOf( t, [ [ 'diary', 1440, 'rest', v ], [ 'basket', 1440, 'rest', v ] ], { missing } ), [], null, [ ruling ] );
	assert.deepEqual( [ ...new Set( r.faults.map( ( f ) => f.surface ) ) ], [ 'basket' ] );
	assert.deepEqual( r.notChecked.map( ( m ) => [ m.surface, m.agreed ?? null ] ), [ [ 'basket', null ], [ 'diary', 'diary' ] ] );
} );

test( 'a thank-you page for an order this copy does not hold is told by its empty body', () => {
	assert.equal( emptyMain( '<style>/* <main> is a part */</style><main id="a"><style>.a{}</style><div> </div></main><footer>Shop</footer>' ), true );
	assert.equal( emptyMain( '<main id="a"><h1>Thank you</h1></main>' ), false );
} );

test( 'a page with many controls is split between openings that together press each of them once, what sends or closes last', () => {
	const keys = Array.from( { length: 20 }, ( _, i ) => `Colour ${ i }` );
	const lists = shares( [ ...keys, 'Colour 3', 'Send', 'Close' ] );
	assert.ok( lists.length > 1 );
	assert.deepEqual( lists.flat(), [ ...keys, 'Send', 'Close' ] );
	assert.deepEqual( lists.at( -1 ).slice( -2 ), [ 'Send', 'Close' ] );
	assert.equal( shares( keys.slice( 0, 5 ) ).length, 1 );
	assert.deepEqual( shares( [] ), [] );
	const many = Array.from( { length: 90 }, ( _, i ) => `Card ${ i }` );
	assert.deepEqual( shares( many ).flat(), many, 'those past the most pressed on a page stay with an opening that says so' );
} );

// --- what was still see-through when it was read

test( 'words the other side held see-through are not read there: neither they nor their card are missing, and the view says so', ( t ) => {
	const draft = page1( text( 'Careers', 10 ), boxed( '', 0, 300, 400, 120 ), text( 'Fresh every day', 320 ), text( 'Paid on time', 360 ), text( 'Our story', 700 ) );
	const clone = page1( text( 'Careers', 10 ) );
	const some = { ...clone, unread: [ [ 'Fresh every day', 'Paid on time' ] ] };
	const r = ownFaults( draft, some );
	assert.deepEqual( r.rows.map( ( v ) => [ v.what, v.name ] ), [ [ 'missing on the clone', 'Our story' ] ] );
	assert.deepEqual( r.unread, { draft: [], clone: [ 'Fresh every day', 'Paid on time' ] } );
	assert.ok( ownFaults( draft, clone ).rows.some( ( v ) => /Paid on time/.test( v.draft ) ), 'NEGATIVE CONTROL: words nobody saw see-through are missing' );
	assert.deepEqual( ownFaults( some, draft ).rows.map( ( v ) => [ v.what, v.name ] ), [ [ 'not in the draft', 'Our story' ] ], 'the same with the sides changed over' );
	const more = Array.from( { length: 9 }, ( _, i ) => text( `Line ${ i }`, 800 + i * 30 ) );
	const v = { draft: page1( ...draft.items, ...more ), clone: { ...page1( ...clone.items, ...more ), unread: some.unread } };
	const got = judged( folderOf( t, [ [ 'careers', 1440, 'rest', v ] ] ), [] ).notChecked.filter( ( m ) => /see-through/.test( m.why ) );
	assert.equal( got.length, 1 );
	assert.match( got[ 0 ].why, /clone.*Fresh every day; Paid on time/ );
} );

test( 'a box taller by more than what is in it says the room under it too; one that only follows its words does not', () => {
	const total = ( tall, foot ) => page1( text( 'Your order', 10 ), boxed( '', 0, 100, 400, 10 + tall + foot ), { ...text( 'Total', 110 ), h: tall, lead: tall } );
	const foot = ( r ) => r.rows.filter( ( v ) => 'space below what is in it' === v.what ).map( ( v ) => [ v.draft, v.clone ] );
	assert.deepEqual( foot( ownFaults( total( 20, 41 ), total( 40, 41 ) ) ), [] );
	assert.deepEqual( foot( ownFaults( total( 20, 41 ), total( 40, 55 ) ) ), [ [ 41, 55 ] ] );
	const beside = ( page, cut, y = 100 ) => ( { ...page, items: [ ...page.items, { ...boxed( 'Next', 420, y, 400, 105 ), cut }, { ...text( 'Its own words', y + 64 ), x: 440, cut } ].map( ( i ) => ( { lead: 20, lines: 1, ...i } ) ) } );
	assert.deepEqual( foot( ownFaults( total( 20, 41 ), beside( total( 40, 55 ), 'all' ) ) ), [ [ 41, 55 ] ], 'a card out of sight explains nothing to a visitor' );
	assert.deepEqual( foot( ownFaults( beside( total( 20, 41 ), undefined, 300 ), beside( total( 40, 55 ), undefined ) ) ), [], 'a card in sight and as tall, that the draft draws as tall under it, does' );
	assert.deepEqual( foot( ownFaults( total( 20, 41 ), beside( total( 40, 55 ), undefined ) ) ), [ [ 41, 55 ] ], 'one the draft does not draw cannot be told: it is listed' );
} );

const footSaid = ( r ) => r.rows.filter( ( v ) => 'space below what is in it' === v.what ).map( ( v ) => [ v.name.slice( 0, 34 ).trim(), v.draft, v.clone ] );
const heldBy = ( r ) => r.stretched.map( ( v ) => [ v.name.slice( 0, 16 ).trim(), v.draft, v.clone, v.by.slice( 0, 16 ).trim() ] );
const reading = ( name ) => { const v = readView( path.join( HERE, 'fixtures', 'after-clone', `${ name }.json.gz` ) ); return ownFaults( v.draft, v.clone ); };

test( 'room at the foot of a box is said whatever else in the box changed: three real readings with room added to them', () => {
	assert.deepEqual( footSaid( reading( 'sign-in.571' ) ), [ [ 'Sign in Create account Email Passw', 24, 94 ] ], 'a button that grew and a line that wrapped do not hide it' );
	assert.deepEqual( footSaid( reading( 'form-step.375' ) ), [ [ 'Step 1 of 5 · Business Saves as yo', 142.8, 202.8 ] ] );
	const cards = reading( 'product-cards.1100' );
	assert.deepEqual( footSaid( cards ).map( ( [ , ...v ] ) => v ), [ [ 19, 40.3 ], [ 19, 23.3 ] ], 'a card with room added, and one whose price no longer stands at the foot of it' );
} );

test( 'room a taller card in the row makes is no fault of the card: it is kept with the name of the card that made it', () => {
	const r = reading( 'gift-cards-rest.1440' );
	assert.deepEqual( footSaid( r ), [] );
	assert.deepEqual( heldBy( r ), [ [ 'Build your own Z', 17.7, 39.6, 'New? Start here' ], [ 'Gift favourite N', 18.6, 40.4, 'New? Start here' ], [ 'Most thoughtful', 17.3, 39.2, 'New? Start here' ] ], 'the card with the least room made the others taller, not the first one beside them' );
} );

test( 'room at the foot of a box is measured from the edge to the lowest thing, more or less of it, beside one card or several', () => {
	const at = ( name, x, y, h ) => ( { ...text( name, y ), x, w: 200, h, lead: h, lines: 1 } );
	const card = ( name, x, h, words = 20 ) => [ boxed( name, x, 100, 300, h ), at( `${ name } words`, x + 20, 120, words ) ];
	const page = ( ...cards ) => page1( text( 'Our plans', 10 ), ...cards.flat() );
	const tail = ( r ) => footSaid( r ).map( ( [ , ...v ] ) => v );
	const note = at( 'New this week', 20, 145, 30 );
	assert.deepEqual( tail( ownFaults( page( card( 'Plan', 0, 60 ) ), page( [ ...card( 'Plan', 0, 125 ), note ] ) ) ), [ [ 20, 50 ] ], 'a line only the clone has takes its own height and no more' );
	assert.deepEqual( tail( ownFaults( page( [ ...card( 'Plan', 0, 125 ), note ] ), page( card( 'Plan', 0, 50 ) ) ) ), [ [ 50, 10 ] ], 'room that went' );
	const grown = ownFaults( page( card( 'Plan', 0, 60 ), card( 'Next', 320, 60 ) ), page( card( 'Plan', 0, 90 ), card( 'Next', 320, 90, 50 ) ) );
	assert.deepEqual( [ tail( grown ), heldBy( grown ) ], [ [], [ [ 'Plan', 20, 50, 'Next' ] ] ] );
	const lone = ( cut, was, now ) => ownFaults( page( card( 'Plan', 0, 60 ), [ { ...at( 'Beside it', 320, ...was ), cut } ] ), page( card( 'Plan', 0, 90 ), [ { ...at( 'Beside it', 320, ...now ), cut } ] ) );
	assert.deepEqual( [ 'all', '0 0 0 0' ].map( ( cut ) => tail( lone( cut, [ 100, 60 ], [ 100, 90 ] ) ) ), [ [ [ 20, 50 ] ], [] ], 'words out of sight beside a box make nothing taller; words in sight, as tall as it on both sides, do' );
	const photo = ( cut, h ) => page( card( 'Plan', 0, h ), [ { ...boxed( 'Photo', 320, 100, h, h, { cut } ), kind: 'picture', ratio: 1 } ] );
	assert.deepEqual( [ 'all', '0 0 0 0' ].map( ( cut ) => heldBy( ownFaults( photo( cut, 60 ), photo( cut, 90 ) ) ).length ), [ 0, 1 ], 'nor does a photo out of sight' );
	assert.deepEqual( lone( undefined, [ 100, 60 ], [ 100, 90 ] ).rows.filter( ( r ) => 'Plan' === r.name ), [], 'nor is its height said instead' );
	assert.deepEqual( tail( lone( undefined, [ 140, 20 ], [ 170, 20 ] ) ), [ [ 20, 50 ] ], 'words that end where it ends but begin lower stand in another column, level by chance' );
	const both = ownFaults( page( card( 'Plan', 0, 60 ), card( 'Next', 320, 60, 30 ) ), page( card( 'Plan', 0, 90 ), card( 'Next', 320, 90, 30 ) ) );
	assert.deepEqual( [ tail( both ), heldBy( both ) ], [ [ [ 20, 50 ], [ 10, 40 ] ], [] ], 'a card that has as much more room itself made nothing taller' );
	const uneven = ownFaults( page( card( 'Plan', 0, 60 ), card( 'Next', 320, 80, 40 ) ), page( card( 'Plan', 0, 90 ), card( 'Next', 320, 90, 50 ) ) );
	assert.deepEqual( [ tail( uneven ), heldBy( uneven ) ], [ [ [ 20, 50 ] ], [] ], 'cards the draft does not make level are the clone\'s own doing' );
	const dealt = ( cols, h, tall ) => ownFaults( page( ...[ 0, 1, 2, 3 ].map( ( i ) => card( `Plan ${ i }`, 320 * i, 60 ) ) ), page( ...[ 0, 1, 2, 3 ].map( ( i ) => card( `Plan ${ i }`, 320 * ( i % cols ), h, 1 === i ? tall : 20 ).map( ( v ) => ( { ...v, y: v.y + ( i < cols ? 0 : h + 20 ) } ) ) ) ) );
	const named = ( r1 ) => r1.unmeasured.filter( ( v ) => 'foot' === v.end && 'Plan 0' === v.name ).map( ( v ) => v.why );
	assert.deepEqual( [ heldBy( dealt( 4, 90, 50 ) ).length, named( dealt( 4, 90, 50 ) ) ], [ 3, [] ] );
	assert.deepEqual( [ heldBy( dealt( 3, 90, 50 ) ), named( dealt( 3, 90, 50 ) ) ], [ [], [ 'its row stands in other columns' ] ], 'beside other cards than on the draft, a person looks' );
} );

test( 'a taller neighbour explains more room at the top of a box only where what is in the box is held to its foot', () => {
	const at = ( name, x, y, h ) => ( { ...text( name, y ), x, w: 200, h, lead: h, lines: 1 } );
	const page = ( h, y, next = h - 40 ) => page1( text( 'Our plans', 10 ), boxed( 'Plan', 0, 100, 300, h ), at( 'Plan words', 20, y, 20 ), boxed( 'Next', 320, 100, 300, h ), at( 'Next words', 340, 120, next ) );
	const top = ( r ) => [ r.rows.filter( ( v ) => /^space above/.test( v.what ) && /^Plan/.test( v.name ) ).map( ( v ) => [ v.draft, v.clone ] ), r.stretched.filter( ( v ) => 'top' === v.end ).map( ( v ) => [ v.name, v.by ] ) ];
	assert.deepEqual( top( ownFaults( page( 100, 160 ), page( 130, 190 ) ) ), [ [], [ [ 'Plan', 'Next' ] ] ], 'held to the foot of a box its neighbour made taller' );
	assert.deepEqual( top( ownFaults( page( 100, 110 ), page( 130, 125 ) ) ), [ [ [ 10, 25 ] ], [] ], 'nearer the top of it, the room is its own' );
	assert.deepEqual( top( ownFaults( page( 100, 160 ), page( 130, 190, 60 ) ) ), [ [ [ 60, 90 ] ], [] ], 'nor did a neighbour with room of its own to spare make it' );
	const menu = ( y ) => page1( text( 'Our plans', 10 ), ...[ 0, 320, 640 ].flatMap( ( x, i ) => [ boxed( `Brand ${ i }`, x, 100, 300, 100 ), at( `Brand ${ i } words`, x + 20, i ? 120 : y, 20 ) ] ) );
	assert.deepEqual( ownFaults( menu( 120 ), menu( 137 ) ).stretched, [], 'a card of one height whose words went down' );
	assert.ok( ownFaults( menu( 120 ), menu( 137 ) ).rows.length );
} );

test( 'a colour, a gradient and a clear layer are compared as what they paint, however they are written', () => {
	const box = ( o ) => page1( boxed( 'Card', 0, 0, 300, 200, o ) );
	const said = ( d, c ) => ownFaults( box( d ), box( c ) ).rows.map( ( r ) => r.what );
	const veil = 'rgba(20, 20, 20, 0.8)';
	assert.deepEqual( said( { ground: veil }, { ground: 'color(srgb 0.0784314 0.0784314 0.0784314 / 0.8)' } ), [] );
	assert.deepEqual( said( { picture: '' }, { picture: 'linear-gradient(rgba(0, 0, 0, 0), transparent)' } ), [] );
	assert.deepEqual( said( { picture: `linear-gradient(${ veil }, ${ veil })` }, { picture: `linear-gradient(90deg, ${ veil } 0%, ${ veil } 100%)` } ), [] );
	assert.deepEqual( said( { picture: `linear-gradient(${ veil }, ${ veil })` }, { picture: `linear-gradient(${ veil }, transparent)` } ), [ 'picture' ] );
	assert.deepEqual( said( { ground: veil }, { ground: 'color(srgb 0.0784314 0.0784314 0.0784314 / 0.7)' } ), [ 'ground' ] );
} );

test( 'a row about a thing without a name says which words stand nearest to it', () => {
	const at = ( w ) => page1( text( 'Vouchers', 0 ), { ...boxed( '', 0, 200, w, 100 ), kind: 'picture' }, text( 'Baby shower gift card', 320 ) );
	const { rows } = ownFaults( at( 200 ), at( 260 ) );
	const [ row ] = rows.filter( ( r ) => ! r.name );
	assert.equal( row?.near, 'Baby shower gift card', JSON.stringify( rows ) );
	assert.equal( listOf( oneEach( [ { ...row, surface: 'shop', width: 1440, state: 'rest' } ] ) )[ 0 ].near, 'Baby shower gift card' );
} );

// --- what stands where: rows, cards and presses

const at = ( i, x, w = i.w, h = i.h ) => ( { ...i, x, w, h } );
const kinds = ( draft, clone, of ) => ownFaults( draft, clone, of ).rows.map( ( r ) => `${ r.what } ${ r.name } ${ r.draft } > ${ r.clone }` );
const only = ( list, re ) => list.filter( ( v ) => re.test( v ) );

test( 'two things on one line on one side and one under the other on the other side are said once; a line that no longer fits is not', () => {
	const foot = ( under, first = 200 ) => page1( boxed( 'Foot', 0, 0, 400, 120, { ground: 'red' } ), at( text( 'Copyright 2026', 20 ), 20, first ), at( text( 'Back to top', under ? 48 : 20 ), under ? 20 : 280, 90 ) );
	assert.deepEqual( only( kinds( foot( false ), foot( true ) ), /how it stands/ ), [ 'how it stands Back to top beside "Copyright 2026" > under "Copyright 2026"' ] );
	assert.deepEqual( only( kinds( foot( true ), foot( false ) ), /how it stands/ ), [ 'how it stands Back to top under "Copyright 2026" > beside "Copyright 2026"' ] );
	assert.deepEqual( only( kinds( foot( false ), foot( true, 340 ) ), /how it stands/ ), [], 'the longer words before it leave it no room' );
	assert.deepEqual( only( kinds( foot( false ), foot( false ) ), /how it stands/ ), [] );
} );

test( 'where something agreed to be left out stood between two things that no longer share a line, a person says how they stand', () => {
	const foot = ( under, ...more ) => page1( boxed( 'Foot', 0, 0, 400, 160, { ground: 'red' } ), at( text( 'Copyright 2026', 20 ), 20, 200 ), ...more, at( text( 'Back to top', under ? 96 : 20 ), under ? 20 : 280, 90 ) );
	const left = at( text( 'Placeholder photos', 48 ), 20, 200 );
	const r = ownFaults( foot( true, left ), foot( false ), none( { side: 'draft', name: '^Placeholder' } ) );
	assert.deepEqual( r.rows.filter( ( v ) => 'how it stands' === v.what ), [] );
	assert.deepEqual( r.unsure, [ '"Back to top" stands under "Copyright 2026" on the draft and beside it on the clone, and "Placeholder photos" is left out there' ] );
	assert.deepEqual( ownFaults( foot( true ), foot( false ), none( { side: 'draft', name: '^Placeholder' } ) ).unsure, [] );
} );

test( 'a price that stands lower than the others in its row of cards is said; a row that moved together is not', () => {
	const card = ( n, y ) => [ boxed( `Card ${ n }`, 20 + 220 * n, 100, 200, 200, { ground: 'red' } ), at( text( `Name ${ n }`, 120 ), 40 + 220 * n, 100 ), at( { ...text( `£${ 40 + n }`, y ), size: '20px' }, 40 + 220 * n, 60 ) ];
	const row1 = ( rev, ...ys ) => page1( ...ys.flatMap( ( y, n ) => [ ...card( n, y ), ...( rev ? [ at( text( '6 reviews', 150 ), 40 + 220 * n, 80 ) ] : [] ) ] ) );
	const out = none( { side: 'draft', name: 'reviews$' } );
	assert.deepEqual( kinds( row1( true, 200, 200, 200, 200 ), row1( false, 170, 174, 170, 170 ), out ), [ 'level with the others in its row £41 0 > 4' ], 'the line agreed to be left out stood in the space of each' );
	assert.deepEqual( kinds( row1( true, 200, 200, 200, 200 ), row1( false, 170, 170, 170, 170 ), out ), [] );
	const tagged = ( page ) => ( { ...page, items: page.items.map( ( i, n ) => ( { ...i, id: { block: 'sgs-card', part: i.name.startsWith( '£' ) ? 'sgs-card__price' : '', ref: `ref-${ n }` } } ) ) } );
	assert.deepEqual( kinds( row1( true, 200, 200, 200, 200 ), tagged( row1( false, 170, 174, 170, 170 ) ), out ), [ 'level with the others in its row £41 0 > 4' ], 'each card carries its own mark' );
} );

test( 'a pressable thing that paints nothing says another height and width of its own, and the room round its words only once', () => {
	const step = ( h, pad = 12 ) => page1( text( 'Steps', 0 ), at( { ...text( 'Your order', 60 + ( h - 20 ) / 2 ), press: [ 20 - pad, 60, 100 + 2 * pad, h ] }, 20, 100 ) );
	assert.deepEqual( kinds( step( 44 ), step( 48 ) ), [ 'height of the part that is pressed Your order 44 > 48' ] );
	assert.deepEqual( only( kinds( step( 44 ), step( 44, 16 ) ), /pressed/ ), [ 'width of the part that is pressed Your order 124 > 132' ] );
	assert.deepEqual( kinds( step( 44 ), step( 44.5 ) ), [] );
} );

test( 'a box of another height is left out only where what is listed in it accounts for all of it, by its measured size', () => {
	const cardOf = ( h, ...more ) => page1( text( 'Choose', 0 ), boxed( 'Polarised', 0, 100, 400, h, { ground: 'white' } ), at( text( 'Cuts glare', 120 ), 20, 200 ), ...more );
	const small = ( h ) => at( { ...text( 'Popular', 150 ), h }, 20, 80 );
	const heights = ( d, c ) => only( kinds( d, c ), /^height/ );
	assert.deepEqual( heights( cardOf( 200 ), cardOf( 240, small( 15 ) ) ), [ 'height Polarised 200 > 240' ], 'the 15px word one side alone has does not make 40' );
	assert.deepEqual( heights( cardOf( 60 ), cardOf( 85, small( 25 ) ) ), [], 'a word of 25px does' );
	const beside = ( h ) => at( { ...text( 'Popular', 120 ), h }, 300, 80 );
	assert.equal( only( kinds( cardOf( 60 ), cardOf( 85, beside( 25 ) ) ), /^height Polarised 60 > 85/ ).length, 1, 'a thing beside what both sides draw takes up no height' );
	const cards = readView( path.join( HERE, 'fixtures', 'after-clone', 'gift-cards.1440.json.gz' ) );
	assert.ok( ownFaults( cards.draft, cards.clone ).rows.some( ( r ) => 'height' === r.what && /^289\.5/.test( r.draft ) && /^291\.5/.test( r.clone ) ), 'a picture that grew with nothing said about it does not answer for the box round it' );
	const nested = ( h, ...more ) => ( { ...cardOf( h, ...more ), items: [ ...cardOf( h, ...more ).items, boxed( 'All of them', 0, 90, 420, h + 20, { ground: 'grey' } ) ] } );
	assert.deepEqual( heights( nested( 60 ), nested( 85, small( 25 ) ) ), [], 'a box round a box whose height is accounted for is accounted for with it' );
} );

test( 'two things side by side are checked for standing level, and the pair is said once', () => {
	const pair = ( rev, ...ys ) => page1( ...ys.flatMap( ( y, n ) => [ boxed( `Card ${ n }`, 220 * n, 100, 200, 300, { ground: 'red' } ), at( text( `Name ${ n }`, 120 ), 20 + 220 * n, 100 ), at( text( `£4${ n }`, y ), 20 + 220 * n, 40 ), ...( rev ? [ at( text( '6 reviews', 150 ), 40 + 220 * n, 80 ) ] : [] ) ] ) );
	const said = ( d, c ) => only( kinds( d, c, none( { side: 'draft', name: 'reviews$' } ) ), /level/ );
	assert.deepEqual( said( pair( true, 200, 200 ), pair( false, 170, 190 ) ), [ 'level with the others in its row £40 0 > -20' ] );
	assert.deepEqual( said( pair( true, 200, 200 ), pair( false, 170, 170 ) ), [] );
	assert.deepEqual( said( pair( true, 200, 220 ), pair( false, 170, 190 ) ), [] );
} );

test( 'a part read as its whole page on one side and by itself on the other is not given the page\'s ground', () => {
	const part = ( root, look ) => ( { ...page1( boxed( '', 0, 0, 1440, 300, { ground: 'navy' } ), text( 'Contact us', 40 ) ), root: { ...root, look } } );
	const alone = part( { x: 0, y: 0, w: 1440, h: 300 }, { ground: 'navy' } );
	const whole = ( y, h ) => part( { x: 0, y, w: 1440, h }, { ground: 'white' } );
	const said = ( d ) => only( kinds( d, alone ), /the whole of this part/ );
	assert.deepEqual( said( whole( 0, 5000 ) ), [] );
	assert.equal( said( whole( 0, 300 ) ).length, 1, 'both by themselves' );
	const page = ( ground ) => ( { ...page1( boxed( '', 0, 4000, 1440, 330, { ground } ), text( 'Contact us', 4040 ) ), root: { x: 0, y: 0, w: 1440, h: 5000, look: { ground: 'white' } } } );
	const lone1 = { ...page1( text( 'Contact us', 40 ) ), root: { x: 0, y: 0, w: 1440, h: 300, look: { ground: 'navy' } } };
	assert.deepEqual( [ 'navy', 'red' ].map( ( g ) => only( kinds( page( g ), lone1 ), /the whole of this part/ ).length ), [ 0, 1 ], 'the part found in the page by its place and its look' );
} );

test( 'a box of another height with nothing in it that says why says it itself; not where what it grew by lies under a band both sides show', () => {
	const bar = ( y, h, ...more ) => page1( boxed( 'Bar', 0, y, 1400, h, { ground: 'red' } ), at( text( 'Shop', 64 ), 490, 39 ), ...more );
	assert.deepEqual( kinds( bar( 32, 85 ), bar( 0, 117 ) ), [ 'space above what is in it Bar 32 > 64' ] );
	const band = ( ground ) => ( { ...text( 'Free delivery', 8 ), h: 15, ground } );
	assert.deepEqual( kinds( bar( 32, 85, band( 'gold' ) ), bar( 0, 117, band( 'gold' ) ) ), [] );
	assert.ok( kinds( bar( 32, 85, band( 'red' ) ), bar( 0, 117, band( 'red' ) ) ).includes( 'height Bar 85 > 117' ) );
} );

// --- what is no difference of its own

test( 'a thing one side alone draws answers for the space only when the space changed by about its size', () => {
	const page = ( y, more = [] ) => page1( text( 'Price', 0 ), ...more, text( 'Save £32', y ) );
	const badge = { ...text( 'New in', 30 ), h: 20 };
	assert.deepEqual( only( kinds( page( 80, [ badge ] ), page( 81 ) ), /space above Save/ ), [ 'space above Save £32 60 > 61' ], 'one pixel is not the missing line' );
	assert.deepEqual( only( kinds( page( 80, [ badge ] ), page( 50 ) ), /space above Save/ ), [] );
} );

test( 'a long space with other things in it is said by them, one with none is said itself, and a hole on one side longer than the window too', () => {
	const page = ( y, ...more ) => page1( { ...text( 'Top', 0 ), w: 300 }, ...more, { ...text( 'Foot', y ), w: 300 } );
	assert.equal( only( kinds( page( 300 ), page( 340 ) ), /space above Foot/ ).length, 1 );
	assert.equal( only( kinds( page( 200 ), page( 1400 ) ), /space above Foot/ ).length, 1, 'a hole on one side alone' );
	const held = ( y ) => page( y, { ...text( 'Rolling', 1200 ), x: 700, w: 100 } );
	assert.equal( only( kinds( held( 1200 ), held( 1300 ) ), /space above Foot/ ).length, 0, 'both longer than the window' );
} );

test( 'two order numbers are the same words, and one thing: another length of the number is no difference, another weight is', () => {
	const ref = ( name, w, o = {} ) => page1( text( 'Thank you', 0 ), at( { ...text( name, 60 ), weight: '700', ...o }, 20, w ), at( text( 'is on its way', 60 ), 20 + w + 5, 90 ) );
	assert.deepEqual( kinds( ref( 'IND-550000', 90 ), ref( 'IND-1', 40 ) ), [] );
	assert.deepEqual( kinds( ref( 'IND-550000', 90 ), ref( 'IND-1', 40, { weight: '400' } ) ), [ 'weight IND-550000 700 > 400' ] );
} );

test( 'a price is never paired with a plain number, however alike they look', () => {
	const row1 = ( name ) => page1( text( 'Total', 0 ), at( text( name, 40 ), 20, 40 ) );
	assert.deepEqual( kinds( row1( '£30.00' ), row1( '12' ) ).map( ( v ) => v.split( ' ' )[ 0 ] ).sort(), [ 'missing', 'not' ] );
	assert.deepEqual( kinds( row1( '£30.00' ), row1( '£34.00' ) ).map( ( v ) => v.split( ' ' )[ 0 ] ), [ 'words' ] );
} );

test( 'in a panel that scrolls, how much shows of a thing is no difference; what must be scrolled to on one side only is said once', () => {
	const panel = ( o, away ) => page1( text( 'Basket', 0 ), { ...text( 'Almond', 100 ), rolls: true, cut: '0 0 0 0', ...o }, ...[ 200, 240 ].map( ( y, n ) => ( { ...text( `Item ${ n }`, y ), rolls: true, ...( away ? { away: true } : {} ) } ) ) );
	assert.deepEqual( kinds( panel( {} ), panel( { cut: '0 0 9 0' } ) ), [] );
	assert.deepEqual( kinds( panel( {} ), panel( { hidden: true } ) ), [] );
	assert.deepEqual( kinds( panel( {}, false ), panel( {}, true ) ), [ 'seen only by scrolling to it Item 0 false > true' ] );
} );

test( 'what is left of a space once an agreed thing is out of it is handed to a person where it is no space of the draft\'s', () => {
	const page = ( y, more = [] ) => page1( text( 'Name', 0 ), ...more, text( 'Price', y ) );
	const review = { ...text( '6 reviews', 30 ), h: 20 };
	const out = none( { id: 'r', side: 'draft', apart: true, name: '^6 reviews' } );
	assert.equal( ownFaults( page( 62, [ review ] ), page( 40 ), out ).unsure.length, 1 );
	assert.deepEqual( ownFaults( page( 62, [ review ] ), page( 32 ), out ).unsure, [], 'the space under it in the draft' );
	assert.deepEqual( ownFaults( page( 62, [ review ] ), page( 32 ) ).unsure, [] );
} );

test( 'the choices one side alone offers in a filter are one row of the list, and so are the presses that show other things', () => {
	const filter = [ boxed( 'Brand', 0, 0, 240, 300 ), at( text( 'Brand', 10 ), 10, 60 ), ...[ 'Ray', 'Oak', 'Gucci', 'Prada' ].flatMap( ( n, k ) => [ { ...boxed( n, 10, 50 + 30 * k, 16, 16 ), kind: 'field' }, at( text( n, 48 + 30 * k ), 34, 60 ) ] ) ];
	assert.equal( choiceOf( filter[ 3 ], filter ), 'Brand' );
	assert.equal( choiceOf( filter[ 1 ], filter ), '' );
	assert.equal( choiceOf( filter[ 3 ], filter.map( ( i ) => ( 'field' === i.kind ? { ...i, name: '' } : i ) ) ), '', 'ticks of a list of facts are no choices' );
	const gone = ( name, o = {} ) => row( { name, what: 'missing on the clone', draft: 'words', clone: '', block: '', part: '', ref: name, ...o } );
	const list = ( ...rows ) => listOf( oneEach( rows ) ).map( ( r ) => r.name );
	assert.deepEqual( list( gone( 'Ray', { group: 'Brand' } ), gone( 'Oak', { group: 'Brand', at: 90 } ) ), [ 'the choices under "Brand"' ] );
	assert.equal( list( gone( 'Ray' ), gone( 'Oak', { at: 90 } ) ).length, 2 );
	const shown = ( name ) => row( { kind: 'press', name, what: 'what is shown after it', draft: '3 things', clone: '40 things', block: '', part: '', ref: name, state: `after pressing "${ name }"` } );
	assert.deepEqual( list( shown( 'Ray' ), shown( 'Oak' ) ), [ 'what 2 presses show, each with its own values' ] );
} );

// --- what was not read, and what the result leaves to a person

test( 'a view that was taken and is no longer there is named: by its index entry, by its opening, and by what the opening said it read', () => {
	const v = ( state, width = 1440 ) => ( { surface: 'shop', width, state, kind: 'press' } );
	const got = { index: [ v( 'a' ), v( 'b' ) ], times: [ { surface: 'shop', kind: 'press', width: 1440, read: [ 'a', 'b' ], views: 2 } ], openings: [ { surface: 'shop', kind: 'press', width: 1440 } ] };
	assert.deepEqual( absentViews( got ), [] );
	assert.deepEqual( absentViews( got, ( x ) => 'b' !== x.state ).map( ( x ) => x.state ), [ 'b' ] );
	assert.deepEqual( absentViews( { ...got, index: [ v( 'a' ) ] } ), [ { surface: 'shop', state: 'b', width: 1440 } ] );
	assert.deepEqual( absentViews( { ...got, openings: [ ...got.openings, { surface: 'cart', kind: 'rest', width: 375 } ] } ), [ { surface: 'cart', state: 'rest', kind: 'rest', width: 375, whole: true } ] );
	assert.equal( absentViews( { ...got, index: [ v( 'a' ) ], times: [ { surface: 'shop', kind: 'press', width: 1440, views: 2 } ] } ).length, 1, 'a reading that kept only a count' );
	const listed = { ...got, surfaces: [ 'shop', 'cart', 'blog' ] };
	assert.deepEqual( absentViews( listed, undefined, ( x ) => 'blog' !== x ), [ { surface: 'cart', state: 'the whole page', width: null, unopened: true } ], 'a page of the list nothing opened; one a ruling leaves out is no gap' );
} );

test( 'the result hands a person what it could not say itself, each kind with its reason and count', () => {
	const list = toCheck( leftBy( { baskets: [ 'basket' ], items: [ { id: 'F1', verdict: 'could not be checked', why: 'no such thing' }, { id: 'F2', verdict: 'cured' } ], stages: { rows: [ { surface: 'home', stage: 'fill', kind: 'crashed', why: 'x' }, { surface: 'home', stage: 'solve', kind: 'no such stage' } ] }, agreed: [ { id: 'dot', reason: 'Bean, 28 December', rows: 3, taken: [ { surface: 'home', widths: [ 375 ], text: '"Total" (weight)' } ] } ], unseen: [ { change: 'dropped' }, { change: 'added' } ] } ) );
	const say = JSON.stringify( list );
	for ( const re of [ /filled anew each time/, /registers that could not be checked/, /crashed, refused or never ran/, /taken out as agreed[^"]*Bean, 28 December: ."Total." \(weight\)/, /2 computed values differ where nothing was seen to, 1 of them dropped/ ] ) {
		assert.match( say, re );
	}
	assert.doesNotMatch( say, /F2|solve/ );
	assert.deepEqual( leftBy( {} ), [] );
	const standing = LIMITS.map( ( l ) => l.why ).join( ' ' );
	for ( const re of [ /less than 0.75px/, /two filters at once/, /draws something between two things/, /see-through|lets it through/, /a label that is not drawn/, /reduced motion, dark mode, print/, /Chromium only/ ] ) {
		assert.match( standing, re );
	}
} );

test( 'the reader\'s stamp changes with any one of the files a reading comes from', () => {
	const files = [ [ 'a' ], [ 'b' ], [ 'c' ] ];
	const all = files.map( ( _, n ) => stampOf( files, ( f ) => ( f === files[ n ][ 0 ] ? 'new' : f ) ) );
	assert.equal( new Set( [ stampOf( files, ( f ) => f ), ...all ] ).size, 4 );
	const src = fs.readFileSync( path.join( HERE, '..', 'after-clone.mjs' ), 'utf8' );
	for ( const n of [ 'read', 'surface', 'count', 'reach', 'looks', 'site', 'steps' ] ) {
		assert.match( /const READ_BY = .*/.exec( src )[ 0 ], new RegExp( `'${ n }'` ) );
	}
} );

test( 'a thing left out because the clone holds nothing to draw it with is handed to a person, never counted as agreed', ( t ) => {
	const view = { state: 'rest', draft: page1( ...LEFT.map( ( w, n ) => text( w, 40 * n ) ), text( '(24)', 400 ) ), clone: page1( ...LEFT.map( ( w, n ) => text( w, 40 * n ) ) ) };
	const entry = { id: 'stock', reason: 'the shop holds less stock', side: 'draft', name: '^\\(\\d+\\)$', by: 'c' };
	const of = ( e ) => judged( folderOf( t, [ [ 'shop', 1440, 'rest', view ] ] ), [], null, [ e ] );
	assert.deepEqual( [ of( entry ).agreed.length, of( entry ).notChecked.filter( ( m ) => /unchecked: the shop/.test( m.why ) ).length ], [ 1, 0 ] );
	const waiting = of( { ...entry, unchecked: true } );
	assert.deepEqual( [ waiting.agreed.length, waiting.notChecked.filter( ( m ) => /unchecked: the shop/.test( m.why ) ).length ], [ 0, 1 ] );
} );

test( 'a ground that differs where the page shows none to differ is one of the values nobody sees', () => {
	const j = joinWalk( [], { shop: reportOf( walked( { key: 'background-color', draft: 'rgb(231, 215, 104)', live: 'rgb(255, 255, 255)' } ) ) } );
	assert.deepEqual( j.unseen.map( ( u ) => [ u.key, u.change ] ), [ [ 'background-color', 'changed' ] ] );
} );

test( 'a thing rolled far out to the side is given no space nobody can read, and one a little way out is', () => {
	const page = ( x ) => page1( text( 'Top', 0 ), at( text( 'Second card', 100 ), x, 40 ) );
	assert.deepEqual( only( kinds( page( 458 ), page( -383 ) ), /space before/ ), [] );
	assert.deepEqual( only( kinds( page( 20 ), page( -30 ) ), /space before/ ), [ 'space before Second card 20 > -30' ] );
} );

// --- what a rule leaves out is never silent, and never proof of a cure

const DOTS = ( y ) => [ 0, 1, 2 ].map( ( n ) => ( { ...boxed( '', 100 + n * 20, y, 12, 12 ), roughly: true, id: { ref: 'slides', block: 'slider', part: 'sgs-review-slider__dot' } } ) );
// A review card 100px high, its words, the slider's dots under them, and the heading `under` below the dots' foot.
const upTo = ( v ) => ( { ...v, root: { ...v.root, h: Math.max( ...v.items.map( ( i ) => i.y + i.h ) ) } } );
const reviews = ( under, room = 90 ) => upTo( page1( boxed( 'She loved it', 20, 40, 300, 60, { ground: 'white' } ), text( 'She loved it', 60 ), ...DOTS( 100 + room ), text( 'ask away', 112 + room + under ) ) );

test( 'a space over 100px with a slider\'s dots in it is counted from the dots, so it is said; other things in it still leave it out, and it is named', () => {
	for ( const [ d, c ] of [ [ 60, 84 ], [ 76, 100 ], [ 108, 132 ] ] ) {
		const f = ownFaults( reviews( d ), reviews( c ) );
		assert.deepEqual( f.rows.map( ( r ) => [ r.what, r.part, r.draft, r.clone ] ), [ [ 'space below', 'sgs-review-slider__dot', d, c ] ] );
		assert.deepEqual( f.far, [] );
	}
	// The draft's sliding row ends beside the dots and says nothing of what is under them; one that ends under them does.
	const rail = ( v, foot ) => ( { ...v, items: [ ...v.items, { ...boxed( 'Rail', 20, 30, 340, foot - 30 ), moving: true } ] } );
	assert.deepEqual( ownFaults( rail( reviews( 60 ), 110 ), rail( reviews( 84 ), 110 ) ).rows.map( ( r ) => r.what ), [ 'space below' ] );
	assert.deepEqual( ownFaults( rail( reviews( 108 ), 110 ), rail( reviews( 132 ), 110 ) ).rows.map( ( r ) => r.what ), [ 'space below' ] );
	const under = [ [ 60, 84 ], [ 108, 132 ] ].map( ( [ d, c ] ) => ownFaults( rail( reviews( d ), 230 ), rail( reviews( c ), 230 ) ) );
	assert.deepEqual( under.map( ( u ) => [ u.rows.map( ( r ) => r.what ), u.far.length ] ), [ [ [ 'space below' ], 0 ], [ [], 1 ] ], 'a short space is said whatever stands in it, a long one is named' );
	const crossed = ( y ) => page1( { ...text( 'Top', 0 ), w: 300 }, { ...text( 'Rolling', 200 ), x: 180, w: 300, moving: true }, { ...text( 'Foot', y ), w: 300 } );
	const f = ownFaults( crossed( 400 ), crossed( 460 ) );
	assert.deepEqual( f.rows.filter( ( r ) => 'space above' === r.what ), [] );
	assert.deepEqual( f.far.map( ( s ) => [ s.name, s.what, s.draft, s.clone, s.to ] ), [ [ 'Foot', 'space above', 380, 440, 'Top' ] ] );
} );

test( 'dots in the middle of a phone page own the space to a short heading at its edge; dots of another column do not', () => {
	const short = ( name, y, h = 28 ) => ( { ...text( name, y ), x: 20, w: 86, h, lead: h } );
	// The mark, a slider whose card is not read as one box, its dots clear of the heading, the heading and the line under it.
	const phone = ( card, under, more = [] ) => upTo( page1( short( '4.3', 20 ), ...DOTS( 60 + card ).map( ( i ) => ( { ...i, x: i.x + 40 } ) ), short( 'ask away', 72 + card + under ), { ...text( 'Questions we are asked', 112 + card + under ), x: 20, w: 280 }, ...more ) );
	const said = ( ...v ) => { const f = ownFaults( ...v ); return [ f.rows.filter( ( r ) => /^space (above|below)$/.test( r.what ) ).map( ( r ) => [ r.what, r.part, r.draft, r.clone ] ), f.far.map( ( r ) => [ r.what, r.draft, r.clone ] ) ]; };
	const dot = 'sgs-review-slider__dot';
	assert.deepEqual( said( phone( 440, 60 ), phone( 440, 84 ) ), [ [ [ 'space below', dot, 60, 84 ] ], [] ] );
	// The card is shorter by what the space grew: the whole space is the same, the one under the dots is not, and what is over them is named.
	assert.deepEqual( said( phone( 440, 60 ), phone( 416, 84 ) )[ 0 ], [] );
	assert.deepEqual( said( phone( 440, 60 ), phone( 437, 84 ) ), [ [ [ 'space below', dot, 60, 84 ] ], [ [ 'space above', 452, 449 ] ] ] );
	// A picture beside the heading with dots of its own, and a caption that ends under the dots: neither says what the heading has over it.
	const picture = ( under ) => [ { ...boxed( 'Shop front', 130, 100, 200, 600, { ground: 'red' } ), kind: 'picture', src: 'a.jpg' } ];
	assert.deepEqual( said( phone( 440, 60, picture() ), phone( 440, 84, picture() ) )[ 0 ].filter( ( r ) => dot === r[ 1 ] ), [] );
	const caption = ( y ) => [ { ...text( 'See them all', y ), x: 130, w: 90 } ];
	assert.deepEqual( said( phone( 440, 60, caption( 520 ) ), phone( 440, 84, caption( 520 ) ) )[ 0 ].filter( ( r ) => dot === r[ 1 ] ), [] );
} );

test( '"cured" is said only when what the item is about was measured on both sides and came out alike', () => {
	const space = { ...tie, what: '^space above$' };
	const cured = ( o ) => judgeOne( [ space ], { things: [ thing( o ) ] } );
	assert.equal( cured( {} ).verdict, 'cured' );
	assert.equal( cured( { round: { 'space above': [ 14, 40 ], long: {} } } ).verdict, 'could not be checked', 'it differs and no row says so' );
	const none = cured( { round: null } );
	assert.deepEqual( [ none.verdict, /not measured/.test( none.why ) ], [ 'could not be checked', true ] );
	assert.equal( judgeOne( [ { ...tie, what: '^corners$' } ] ).verdict, 'could not be checked', 'nothing read its corners' );
	assert.equal( judgeOne( [ { ...tie, what: null, kinds: [ 'letter spacing' ] } ], { things: [ thing( { seen: [ { state: 'rest', width: 375, d: { spacing: 1 }, c: { spacing: 1 } } ] } ) ] } ).verdict, 'cured', 'a kind goes by the name the walk gives it too' );
} );

test( 'a difference a ruling took out of the list is not one that is gone', () => {
	const of = ( dropped ) => judgeItems( [ { id: 'X-1', list: 'register', raw: 'the total', page: 'shop', state: '', ties: [ { ...tie, what: '^words$' } ], by: 'a tie a person wrote' } ], { things: [ thing() ], faults: [], states: { shop: [ 'rest' ] }, surfaces: [ 'shop' ], dropped } )[ 0 ];
	assert.equal( of( [] ).verdict, 'cured' );
	const r = of( [ row( { what: 'words', by: 'whole-pounds', draft: '£38.00', clone: '£38' } ) ] );
	assert.deepEqual( [ r.verdict, /whole-pounds/.test( r.why ), /£38.00/.test( String( r.values ) ) ], [ 'could not be checked', true, true ] );
} );

const gapsOf = ( t, views, rules = [] ) => judged( folderOf( t, views ), [], null, rules );
const linesOf = ( r, re ) => r.notChecked.filter( ( m ) => re.test( m.why ) );

test( 'the hand list names every long space and every estimated place that was left out, with its page and widths', ( t ) => {
	const crossed = ( y ) => page1( { ...text( 'Top', 0 ), w: 300 }, { ...text( 'Rolling', 200 ), x: 180, w: 300, moving: true }, ...DOTS( 300 ), { ...text( 'Foot', y ), w: 300, x: 700 }, { ...text( 'Head', 0 ), x: 700, w: 300 }, { ...text( 'Drift', 200 ), x: 900, w: 200, moving: true } );
	const view = ( width ) => [ 'home', width, 'rest', { state: 'rest', draft: crossed( 400 ), clone: crossed( 460 ) } ];
	const r = gapsOf( t, [ view( 375 ), view( 1440 ) ] );
	const [ far ] = linesOf( r, /long space with other things in it/ );
	assert.deepEqual( [ far?.surface, far?.widths ], [ 'home', [ 375, 1440 ] ] );
	assert.match( far.why, /"Foot" \(space above from "Head"\) 380 > 440/ );
	const [ rough ] = linesOf( r, /only estimated/ );
	assert.deepEqual( [ rough?.surface, rough?.widths, /review slider dot/.test( rough?.why ) ], [ 'home', [ 375, 1440 ], true ] );
} );

test( 'a shop part the draft does not draw is agreed for being there and not for its look: the hand list says it with its page, widths and colours', ( t ) => {
	const rule = everywhere().find( ( e ) => 'shop-features' === e.id );
	assert.equal( rule.look, true );
	const base = LEFT.map( ( w, n ) => text( w, 40 * n ) );
	const coupon = { ...text( 'Add coupons', 400, '13px' ), w: 74, colour: 'rgb(250, 248, 245)', ground: 'rgb(255, 255, 255)', id: { block: 'wc-block-components-totals-coupon', ref: '', part: '' } };
	const view = ( width, more ) => [ 'checkout', width, 'rest', { state: 'rest', draft: page1( ...base ), clone: page1( ...base, { ...coupon, ...more } ) } ];
	const mine = { id: 'mine', reason: 'a shop part stays', side: 'clone', name: '^Add coupons$', look: true, by: 'c' };
	const r = gapsOf( t, [ view( 375 ), view( 768 ), view( 1440, { colour: 'rgb(20, 20, 20)' } ) ], [ mine ] );
	assert.deepEqual( r.faults, [] );
	const [ look ] = linesOf( r, /its look is not/ );
	assert.deepEqual( [ look?.surface, look?.widths ], [ 'checkout', [ 375, 768, 1440 ] ] );
	assert.match( look.why, /words "Add coupons" 74 x 20, letters 13px rgb\(250, 248, 245\), ground rgb\(255, 255, 255\), HARD TO READ, contrast 1.06 to 1 at 375, 768/ );
	assert.equal( ( look.why.match( /HARD TO READ/g ) ?? [] ).length, 1 );
	assert.deepEqual( linesOf( gapsOf( t, [ view( 375 ) ], [ { ...mine, look: undefined } ] ), /its look is not/ ), [], 'an entry that agrees the look too says nothing' );
	assert.deepEqual( r.agreed[ 0 ].taken.map( ( p ) => [ p.surface, p.widths, p.text ] ), [ [ 'checkout', [ 375, 768, 1440 ], '"Add coupons" (not in the draft)' ] ] );
} );

test( 'every thing an agreed entry took out is named to a person, with the widths where they are not the page\'s own', ( t ) => {
	const at1 = ( width, more = [] ) => [ 'shop', width, 'rest', { state: 'rest', draft: page1( ...LEFT.map( ( w, n ) => text( w, 40 * n ) ), text( '(24)', 400 ), ...more ), clone: page1( ...LEFT.map( ( w, n ) => text( w, 40 * n ) ) ) } ];
	const r = gapsOf( t, [ at1( 375 ), at1( 1440, [ at( text( '(7)', 400 ), 600, 30 ) ] ) ], [ { id: 'stock', reason: 'less stock', side: 'draft', name: '^\\(\\d+\\)$', by: 'c' } ] );
	const say = JSON.stringify( toCheck( leftBy( r ) ) );
	assert.match( say, /less stock: .*\(24\).*\(missing on the clone\).*\(7\).*at 1440/ );
} );

// --- one fault said once

const dialog = ( i, o = {} ) => ( { ...i, region: 'dialog', ...o } );
// A menu panel with its own bar that stands still, and entries that roll under it: `by` is how far it stands scrolled, `gap` the space over the last entry.
const menu = ( by, gap = 20, roll = true ) => page1( text( 'Behind the panel', 10 ), dialog( boxed( 'Close', 10, 0, 40, 40, { ground: 'white' } ) ), dialog( { ...text( 'Our menu', 10 ), x: 80 } ), ...[ 'About', 'Trade', 'Sectors', 'Contact', 'Stores' ].map( ( w, n ) => {
	const y = 60 + 40 * n + ( 4 === n ? gap - 20 : 0 ) - by;
	return dialog( { ...text( w, y ), x: 80 }, { ...( roll ? { rolls: true } : {} ), ...( y + 20 < 50 ? { away: true } : {} ) } );
} ) );

test( 'a panel that stands scrolled further on one side is no list of moved entries; a space inside what rolls is still said', () => {
	assert.deepEqual( kinds( menu( 90 ), menu( 60 ) ), [] );
	assert.deepEqual( kinds( menu( 90 ), menu( 60, 36 ) ), [ 'space above Stores 20 > 36' ] );
	assert.ok( kinds( menu( 0 ), menu( 0, 36 ) ).includes( 'space above Stores 20 > 36' ), 'nothing scrolled: as before' );
	assert.ok( only( kinds( menu( 0 ), menu( -16, 20, false ) ), /space above/ ).length, 'entries that do not roll have moved' );
	// Just over a panel's edge on one side and under it on the other, at the same height.
	const over = ( m, name ) => ( { ...m, items: m.items.map( ( i ) => ( name === i.name ? { ...i, away: true } : i ) ) } );
	assert.deepEqual( kinds( menu( 90 ), over( menu( 90 ), 'Sectors' ) ), [] );
	assert.ok( only( kinds( menu( 0 ), over( menu( 0 ), 'Stores' ) ), /seen only by scrolling/ ).length, 'a panel at its top shows less of itself' );
	// A thing with no words that rolls is sought by how the entries moved, not by the bar over it.
	const rolling = ( i, o = {} ) => dialog( { ...i, x: 80 }, { rolls: true, ...o } );
	const badge = ( by, ground ) => page1( dialog( { ...text( 'Our menu', 10 ), x: 80 } ), rolling( text( 'About', 20 - by ), { away: true } ), rolling( boxed( '', 80, 86 - by, 24, 24, { ground } ) ), rolling( text( 'Trade', 200 - by ) ) );
	assert.deepEqual( only( kinds( badge( 50, 'red' ), badge( 0, 'blue' ) ), /ground|missing|not in/ ), [ 'ground  red > blue' ] );
} );

test( 'a panel one side marks as a dialog and the other writes into the page is compared with that panel, never with the goods beside it', () => {
	const names = [ 'Search brands', 'Gucci', 'Prada', 'Versace', '(6)' ];
	const goods = [ 'Gucci', 'Prada', 'Versace' ].map( ( w, n ) => ( { ...text( w, 60 + n * 200, '12px' ), x: 700, w: 60 } ) );
	const panel = ( wrap, list = names ) => list.map( ( w, n ) => wrap( { ...text( w, 60 + 30 * n ), w: 120, colour: 'black' } ) );
	const inPage = ( list, o ) => page1( ...panel( ( i ) => i, list ).map( ( i ) => ( { ...i, ...o } ) ), ...goods );
	const inDialog = ( list ) => page1( ...panel( dialog, list ), ...goods );
	assert.deepEqual( kinds( inPage(), inDialog() ), [] );
	assert.deepEqual( kinds( inDialog(), inPage() ), [] );
	const [ mine, theirs ] = [ page1( ...panel( ( i ) => i ) ), page1( ...panel( dialog ), { ...text( 'Gucci', 90 ), x: 700, w: 120, colour: 'black' } ) ];
	assert.deepEqual( kinds( mine, theirs ).map( ( k ) => k.slice( 0, 22 ) ), [ 'not in the draft Gucci' ], 'the goods alone are new' );
	assert.deepEqual( ownFaults( mine, theirs ).rows.map( ( r ) => r.box[ 1 ][ 0 ] ), [ 700 ] );
	const field = { ...boxed( 'The brands', 20, 230, 120, 40 ), kind: 'picture' };
	assert.deepEqual( kinds( page1( ...panel( ( i ) => i ), field ), page1( ...panel( dialog ), dialog( field ) ) ), [], 'a picture in the panel is that picture' );
	assert.deepEqual( only( kinds( inPage( names, { colour: 'red' } ), inDialog() ), /colour/ ).length > 0, true, 'and its own differences are said' );
	const written = inPage();
	ownFaults( written, inDialog() );
	assert.deepEqual( written.items.map( ( i ) => i.region ), [ ...names.map( () => 'dialog' ), ...goods.map( () => 'page' ) ], 'the whole panel is read as that part, and the goods stay the page' );
	const { draft } = ( () => {
		const [ d, c ] = [ inPage( [ 'Every flavour', 'Box of six', 'Gucci' ] ), inDialog( [ 'Search brands', 'Prada', 'Gucci' ] ) ];
		ownFaults( d, c );
		return { draft: d };
	} )();
	assert.ok( draft.items.every( ( i ) => 'page' === i.region ), 'too few of its words stand there' );
} );

test( 'a thing alone on both sides with the same words, kind and size is one thing wherever it was put; unequal counts and other paint are said', () => {
	const alone = ( ...things ) => page1( text( 'Top', 0 ), ...things );
	const box = ( y, name = 'Back', o = {} ) => boxed( name, 20, y, 300, 85, { ground: 'red', ...o } );
	const gone = ( d, c ) => only( kinds( d, c ), /missing|not in the draft/ );
	assert.deepEqual( gone( alone( box( 60 ) ), alone( box( 700 ) ) ), [] );
	assert.equal( gone( alone( box( 60 ), box( 160 ) ), alone( box( 700 ) ) ).length, 2, 'two here and one there are not matched by guess' );
	const blank = ( y, ground ) => boxed( '', 20, y, 30, 30, { ground } );
	assert.equal( gone( alone( blank( 60, 'red' ) ), alone( blank( 700, 'blue' ) ) ).length, 2, 'two boxes with nothing in common but their size' );
} );

test( 'words a band says over and over are not missing while the other side holds a copy out of sight, nor is the mark beside them; words said once are', () => {
	const words = ( x, o = {} ) => ( { ...text( 'Free delivery', 100 ), x, w: 100, ...o } );
	const mark = ( x ) => ( { ...boxed( '', x - 24, 101, 18, 18 ), kind: 'icon' } );
	const hidden = { cut: 'all' };
	const page = ( ...items ) => page1( text( 'Top', 0 ), ...items );
	assert.deepEqual( kinds( page( words( 60 ), mark( 60 ), words( 500, hidden ) ), page( words( 60, hidden ), words( 500, hidden ) ) ), [] );
	const once = kinds( page( words( 60 ), mark( 60 ) ), page( words( 60, hidden ) ) );
	assert.ok( once.some( ( r ) => /^missing on the clone Free delivery/.test( r ) ), JSON.stringify( once ) );
	assert.ok( kinds( page( words( 60 ), words( 500, hidden ), mark( 900 ) ), page( words( 60, hidden ), words( 500, hidden ) ) ).some( ( r ) => /icon 18 x 18/.test( r ) ), 'a mark elsewhere is its own' );
} );

test( 'a box with no words is not named by words that only lie over it on one side', () => {
	const side = ( over, ground ) => page1( text( 'Polarised only', 100 ), boxed( '', 230, 100, 42, 24, { ground } ), ...( over ? [ { ...text( '4', 102, '11px' ), x: 240, w: 8, h: 12 } ] : [] ) );
	const row = ownFaults( side( true, 'rgb(201, 194, 184)' ), side( false, 'rgb(230, 225, 218)' ) ).rows.find( ( r ) => 'ground' === r.what );
	assert.deepEqual( [ row?.name, row?.near ], [ '', 'Polarised only' ] );
} );

test( 'a list in another order is said once, with both orders and no spaces; the same order, a short list and a looser one are not', () => {
	const list = ( names, step = 30, counted = true ) => page1( { ...text( 'Brand', 0 ), x: 400 }, ...names.flatMap( ( w, n ) => [ { ...text( w, 60 + step * n ), w: 100 }, ...( counted ? [ { ...text( `(${ w.length })`, 60 + step * n ), x: 300, w: 20 } ] : [] ) ] ) );
	const [ was, now ] = [ [ 'Ray-Ban', 'Gucci', 'Oakley', 'Prada', 'Versace' ], [ 'Gucci', 'Oakley', 'Prada', 'Ray-Ban', 'Versace' ] ];
	assert.deepEqual( kinds( list( was ), list( now ) ), [ `the order they stand in Ray-Ban ${ was.join( ', ' ) } > ${ now.join( ', ' ) }` ] );
	assert.deepEqual( kinds( list( was ), list( was ) ), [] );
	assert.deepEqual( only( kinds( list( was.slice( 0, 3 ) ), list( [ 'Oakley', 'Gucci', 'Ray-Ban' ] ) ), /the order/ ), [] );
	const loose = kinds( list( was ), list( now, 44 ) );
	assert.ok( only( loose, /the order/ ).length && only( loose, /space above/ ).length, 'the wider steps are said too' );
	assert.ok( only( kinds( list( was, 30, false ), list( [ ...was ].reverse(), 44, false ) ), /space above/ ).length, 'also where no two are neighbours any more' );
} );

test( 'a bracket is never read as a sign the other side draws', () => {
	const side = ( thing ) => page1( text( 'Size', 0 ), { ...text( 'Small', 60 ), w: 60 }, thing );
	const icon = { ...boxed( '', 90, 65, 9, 5 ), kind: 'icon' };
	assert.deepEqual( kinds( side( icon ), side( { ...text( '(', 60 ), x: 92, w: 3, h: 16 } ) ), [ 'missing on the clone  icon 9 x 5 > ', 'not in the draft (  > words 3 x 16: (' ] );
	assert.deepEqual( kinds( side( icon ), side( { ...text( '+', 60 ), x: 92, w: 3, h: 16 } ) ), [], 'a plus is' );
} );

test( 'a choice of a filter that one view could not place joins its list; the same words elsewhere do not', () => {
	const gone = ( name, o ) => ( { kind: 'words', region: 'page', width: 1440, state: 'rest', surface: 'shop', name, ref: name, block: 'sgs-shop-layout', part: '', what: 'missing on the clone', draft: `words 40 x 19: ${ name }`, clone: '', at: 10, ...o } );
	const rows = ( ...l ) => listOf( oneEach( l ) ).map( ( r ) => [ r.name, r.faults ] );
	const two = [ gone( 'Gucci', { group: 'Brand' } ), gone( 'Farah', { group: 'Brand' } ) ];
	assert.deepEqual( rows( ...two, gone( 'Farah', { width: 1099, ref: 'other', draft: 'words 41 x 25: Farah' } ) ), [ [ 'the choices under "Brand"', 3 ] ] );
	assert.equal( rows( ...two, gone( 'Farah', { surface: 'product', ref: 'other', draft: 'words 41 x 25: Farah' } ) ).length, 2 );
} );

test( 'a thing with no words at the same place in the same box is one thing whatever stands nearer on one side, so its paint is compared', () => {
	const row = ( y, ground, x = 700 ) => [ boxed( 'Polarised only', 20, y, 740, 52, { ground: 'white' } ), text( 'Polarised only', y + 16 ), boxed( '', x, y + 14, 42, 24, { ground } ) ];
	const count = ( y ) => ( { ...text( 'Lens type', y ), x: 640, w: 40 } );
	const page = ( y, ground, x, near = y - 60 ) => page1( text( 'Top', 0 ), count( near ), ...row( y, ground, x ) );
	const rows = ownFaults( page( 600, 'grey' ), page( 555, 'cream', 700, 540 ) ).rows.filter( ( r ) => 'words' !== r.kind );
	assert.deepEqual( rows.filter( ( r ) => ! /space/.test( r.what ) ).map( ( r ) => [ r.what, r.near, r.draft, r.clone ] ), [ [ 'ground', 'Polarised only', 'grey', 'cream' ] ] );
	assert.equal( only( kinds( page( 600, 'grey' ), page( 555, 'cream', 400, 540 ) ), /missing|not in the draft|space before/ ).length > 0, true, 'elsewhere in the box it has moved' );
} );

const topSaid = ( r ) => r.rows.filter( ( v ) => /^space above/.test( v.what ) ).map( ( v ) => [ v.what, v.draft, v.clone ] );

test( 'room at the top of a box is said where its topmost thing is on one side only, and once: two real readings', () => {
	const door = reading( 'account-door.1023' );
	assert.deepEqual( topSaid( door ).filter( ( [ w ] ) => 'space above what is in it' === w ), [ [ 'space above what is in it', 23.6, 32 ] ], 'a heading in the draft, two tabs on the clone' );
	assert.deepEqual( footSaid( door ).map( ( [ , ...v ] ) => v ), [ [ 24, 34 ] ], 'and the room under it beside that' );
	assert.deepEqual( topSaid( reading( 'back-bar.768' ) ), [ [ 'space above what is in it', 17, 9 ] ] );
} );

test( 'room at the top of a box: more or less of it, and nothing said twice or for a thing one side alone draws', () => {
	const at = ( name, y, h = 20, x = 20 ) => ( { ...text( name, y ), x, w: 200, h, lead: h, lines: 1 } );
	const card = ( h, ...things ) => page1( text( 'Our plans', 10 ), { ...boxed( 'Plan', 0, 100, 300, h ) }, ...things );
	const words = ( top, badge ) => [ ...( badge ? [ at( badge, 100 + badge.length ) ] : [] ), at( 'Family plan', top ), at( 'Sent every month', top + 40 ) ];
	const said = ( d, c ) => topSaid( ownFaults( d, c ) );
	// The badge is 8 from the top; without it the words stand 40 from the top, or 20.
	assert.deepEqual( said( card( 120, ...words( 140, 'Popular!' ) ), card( 120, ...words( 140 ) ) ), [], 'the words stand where they did: only the badge went' );
	assert.deepEqual( said( card( 120, ...words( 140, 'Popular!' ) ), card( 130, ...words( 150 ) ) ), [ [ 'space above', 40, 50 ] ], 'the words went down with the box: the space above them says it, and the badge is listed itself' );
	assert.deepEqual( said( card( 110, ...words( 120 ) ), card( 130, ...words( 140 ) ) ), [ [ 'space above', 20, 40 ] ], 'where the space above the words says it, that row stands alone' );
	assert.deepEqual( said( card( 100, ...words( 120 ) ), card( 120, ...words( 130 ) ) ), [], 'things in the middle of a taller box: its height says it' );
	const onFoot = ( h, ...l ) => card( h, ...l );
	assert.deepEqual( said( onFoot( 200, at( 'Family plan', 220 ), at( 'Sent every month', 260 ) ), onFoot( 200, at( 'Family plan', 200 ), at( 'Sent every month', 220, 60 ) ) ).filter( ( [ w ] ) => 'space above what is in it' === w ), [], 'what stands on the foot of a box of one height leaves the rest over it' );
} );

const FIXTURES = path.join( HERE, 'fixtures', 'after-clone' );
const savedPage = ( name ) => readView( path.join( FIXTURES, `${ name }.json.gz` ) );
const boxCalled = ( view, name ) => ownFaults( view.draft, view.clone ).pairs.filter( ( [ d ] ) => 'box' === d.kind && d.name.startsWith( name ) ).sort( ( a, b ) => b[ 0 ].w * b[ 0 ].h - a[ 0 ].w * a[ 0 ].h )[ 0 ];

test( 'the room in a box with something that scrolls in it is measured to what shows of it: three real readings', () => {
	for ( const [ name, box, ...room ] of [ [ 'reviews-row.1280', 'Google Reviews', 29, 46 ], [ 'filter-list.1440', 'Material', 19.8, 36.8 ], [ 'filter-pills.375', 'fresh from', 30, 47 ] ] ) {
		const view = savedPage( name );
		const said = () => footSaid( ownFaults( view.draft, view.clone ) ).filter( ( [ n ] ) => n.startsWith( box ) ).map( ( [ , ...v ] ) => v );
		const [ , clone ] = boxCalled( view, box );
		assert.deepEqual( said(), [], `${ name } as it was read` );
		clone.h += 17;
		assert.deepEqual( said(), [ room ], `${ name } with 17 more under what is in it` );
	}
} );

// Every box both sides draw in full, with the answers it has.
const answersOf = ( view ) => {
	const f = ownFaults( view.draft, view.clone );
	return { f, boxes: f.pairs.filter( ( p ) => 'box' === p[ 0 ].kind && 'box' === p[ 1 ].kind && ! p.some( ( i ) => i.roughly || 'all' === i.cut ) ).map( ( pair ) => ( { pair, said: f.rooms.filter( ( r ) => r.n.pair[ 0 ] === pair[ 0 ] ) } ) ) };
};
const handList = ( f, view = {} ) => {
	const g = gaps();
	noteGaps( g, { surface: 'shop', width: 1440 }, view, f );
	return gapLines( g ).filter( ( l ) => 'the room in a box' === l.state ).map( ( l ) => l.why ).join( ' ' );
};

test( 'every box compared ends measured, stretched or named at its foot and at its top, whatever is in it', () => {
	let [ boxes, named ] = [ 0, 0 ];
	for ( const file of fs.readdirSync( FIXTURES ).filter( ( n ) => n.endsWith( '.json.gz' ) ) ) {
		const view = readView( path.join( FIXTURES, file ) );
		if ( ! view?.draft?.items || ! view.clone?.items ) {
			continue;
		}
		const all = answersOf( view );
		const list = handList( all.f );
		for ( const { pair, said } of all.boxes ) {
			boxes++;
			assert.deepEqual( said.map( ( r ) => r.end ).sort(), [ 'foot', 'top' ], `${ file }: "${ pair[ 0 ].name }" at ${ pair[ 0 ].y }` );
			for ( const r of said ) {
				assert.ok( [ 'same', 'own', 'stretched', 'unknown' ].includes( r.is ), `${ file }: "${ pair[ 0 ].name }" ends as ${ r.is }` );
				if ( 'unknown' === r.is ) {
					named++;
					const u = all.f.unmeasured.find( ( o ) => o.i === pair[ 1 ] && o.end === r.end );
					assert.ok( r.why && u && list.includes( `at its ${ r.end } (${ r.why })` ), `${ file }: "${ pair[ 0 ].name }" is on the hand list` );
				}
			}
		}
	}
	assert.ok( boxes > 100 && named > 0, `${ boxes } boxes, ${ named } named` );
} );

test( 'a box the check cannot measure is named on the hand list with its two heights, the page moving or a bar over it', () => {
	const card = ( h, ...over ) => page1( text( 'Our plans', 10 ), boxed( 'Plan', 0, 100, 300, h ), text( 'Family plan', 120 ), text( 'Sent every month', 200 ), ...over );
	const bar = ( h ) => [ boxed( 'Offer', 0, 190, 300, h, { ground: 'white' } ), text( 'Ends soon', 230 ) ];
	const f = ownFaults( card( 130, ...bar( 60 ) ), card( 160, ...bar( 90 ) ) );
	assert.match( handList( f ), /"Plan" at its foot \(something else lies over its edge\) height 130 > 160/ );
	const moving = ( h ) => { const p = card( h ); p.items[ 1 ].moving = true; return p; };
	assert.match( handList( ownFaults( moving( 130 ), moving( 160 ) ) ), /"Plan" at its foot \(it was moving\) height 130 > 160/ );
	// Pressed, the page is judged only for what is fixed over it: such a box is still named.
	const held = ( h ) => { const p = card( h, ...bar( h - 70 ) ); p.items.forEach( ( i ) => { i.held = true; } ); return p; };
	assert.match( handList( viewFaults( { state: 'rest', held: true, draft: held( 130 ), clone: held( 160 ) } ), { held: true } ), /"Plan" at its foot/ );
	assert.equal( handList( ownFaults( card( 130 ), card( 160 ) ) ), '', 'one that is measured is not' );
} );

test( 'a mark whose place is only estimated is what gives a box its height where it stands as near the foot as the other side\'s last thing', () => {
	const quotes = ( h, last, dots ) => page1( text( 'Our plans', 10 ), boxed( 'What people say', 0, 100, 600, h ), text( 'Lovely', 120 ), { ...text( last, 160 ) }, ...( dots ? [ { ...boxed( '', 280, dots, 40, 10 ), roughly: true } ] : [] ) );
	const f = ownFaults( quotes( 110, 'Read more' ), quotes( 160, 'Read more', 220 ) );
	assert.deepEqual( footSaid( f ), [] );
	assert.deepEqual( f.stretched.filter( ( s ) => 'foot' === s.end ).map( ( s ) => [ s.name, s.draft, s.clone, s.by ] ), [ [ 'What people say', 30, 80, 'box' ] ] );
	assert.deepEqual( footSaid( ownFaults( quotes( 110, 'Read more' ), quotes( 160, 'Read more', 190 ) ) ).map( ( [ , ...v ] ) => v ), [ [ 30, 80 ] ], 'dots further up do not account for it' );
} );

test( 'under a band one side alone has, the last thing in a box is in its middle only by chance: its room is said', () => {
	const bar = ( y, h, ...band ) => page1( ...band, boxed( 'Shop bar', 0, y, 1400, h ), { ...text( 'Bag', y + h - 55 ), x: 1300, h: 40, lead: 40, w: 40 } );
	const offer = { ...text( 'Free delivery', 12 ), h: 16, lead: 16 };
	assert.deepEqual( footSaid( ownFaults( bar( 40, 70 ), ( ( p ) => { p.items.find( ( i ) => 'box' === i.kind ).h += 40; return p; } )( bar( 0, 110, offer ) ) ) ).map( ( [ , ...v ] ) => v ), [ [ 15, 55 ] ] );
} );

test( 'words that run past the edge of a round shape are not in it, so a person looks', () => {
	const shape = ( y, corners, h = 240 ) => page1( text( 'Top', 0 ), boxed( '', 100, 100, 240, h, { ground: 'white', corners } ), { ...text( 'Trade partners', y ), x: 90, w: 290 }, { ...text( 'Trade', y - 40 ), x: 180, w: 60 } );
	const round = '120 120 120 120';
	assert.ok( ! topSaid( ownFaults( shape( 210, round ), shape( 202, round ) ) ).some( ( [ w ] ) => 'space above what is in it' === w ) );
	assert.match( handList( ownFaults( shape( 210, round ), shape( 202, round ) ) ), /at its top \(it is a round shape and the words on it run past its edge\)/ );
} );

test( 'a button that lifts when it is pressed is not more room under the row it stands alone in', () => {
	const pill = ( name, x, y, o = {} ) => [ boxed( name, x, y, 100, 44, { ground: 'white', ...o } ), { ...text( name, y + 12 ), x: x + 20, w: 60, ...o } ];
	const top = ( h, ...pills ) => page1( text( 'Top', 0 ), boxed( 'The shop', 0, 90, 375, h ), text( 'The shop', 110 ), ...pills.flat() );
	const wrapped = ( h ) => top( h, pill( 'All', 20, 146 ), pill( 'Gifts', 20, 194 ) );
	assert.deepEqual( footSaid( ownFaults( top( 130, pill( 'All', 20, 146 ), pill( 'Gifts', 130, 144 ) ), wrapped( 180 ) ) ), [] );
	assert.deepEqual( footSaid( ownFaults( top( 130, pill( 'All', 20, 146 ), pill( 'Gifts', 130, 144 ) ), wrapped( 190 ) ) ).map( ( [ , ...v ] ) => v ), [ [ 30, 42 ] ], 'more room is' );
} );

test( 'the summary says how many boxes only follow something else, each once a page', () => {
	const s = ( surface, name, width ) => ( { surface, name, width, end: 'foot', draft: 20, clone: 40, by: 'Plan' } );
	assert.match( stretchedSaid( [ s( 'home', 'A', 375 ), s( 'home', 'A', 767 ), s( 'shop', 'A', 375 ), s( 'home', 'B', 375 ) ] ), /^3 boxes .*\(stretched\)$/ );
	assert.match( fs.readFileSync( path.join( HERE, '..', 'after-clone.mjs' ), 'utf8' ), /log\( stretchedSaid\( result\.stretched \) \)/ );
} );

test( 'a box one side alone fills further is taller for that, and so is every box round it: none says its height', () => {
	const nest = ( h, ...more ) => page1( text( 'Our plans', 10 ), boxed( 'All plans', 0, 100, 600, h + 80 ), text( 'Pick one', 110 ), boxed( 'Plan', 20, 140, 400, h ), { ...text( 'Family plan', 150 ), x: 30 }, ...more );
	assert.deepEqual( kinds( nest( 40 ), nest( 70, { ...text( 'Sent every month', 180 ), x: 30 } ) ).filter( ( k ) => /height|room|what is in it/.test( k ) ), [] );
} );

test( 'a part read alone on one side is not given the ground of the whole page the other side was read as', () => {
	const drawer = () => [ boxed( 'Menu', 0, 0, 300, 400, { ground: 'white' } ), text( 'Shop', 20 ), text( 'About us', 60 ), text( 'Contact', 100 ) ];
	const read = ( h, ground, items ) => ( { ...page1( ...items ), root: { x: 0, y: 0, w: 1 < h / 400 ? 1440 : 300, h, look: { ground } } } );
	const whole = ( a, b ) => ownFaults( a, b ).rows.filter( ( r ) => 'the whole of this part' === r.name ).map( ( r ) => r.what );
	assert.deepEqual( whole( read( 400, 'rgb(255, 255, 255)', drawer() ), read( 3000, 'rgb(20, 20, 20)', drawer() ) ), [] );
	assert.deepEqual( whole( read( 400, 'rgb(255, 255, 255)', drawer() ), read( 400, 'rgb(20, 20, 20)', drawer() ) ), [ 'ground' ], 'both read alone' );
} );

test( 'a choice scrolled out of sight in a list, laid out below its window, is not what a box is measured to; nor is the part of a picture that does not show', () => {
	const left = ( ...items ) => { const box = boxed( 'Material', 0, 100, 300, 130 ); return roomOf( box, page1( box, text( 'Metal', 110 ), ...items ).items ).letters; };
	const list = [ text( 'Acetate', 150 ), { ...text( 'Titanium', 190 ), rolls: true, away: true } ];
	assert.equal( left( ...list ), 60 );
	assert.equal( left( { ...text( 'A frame', 150 ), kind: 'picture', h: 60, ratio: 200 / 60, cut: '0 0 0 20' } ), 40 );
} );
