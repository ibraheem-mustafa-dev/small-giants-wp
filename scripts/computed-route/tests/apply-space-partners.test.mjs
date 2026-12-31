// lib/apply-partners.mjs: a part with words of its own is paired by them; a part with none is paired by where it stands.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { closeSpaces, ruleText } from '../lib/apply-space.mjs';
import { lookDiffs } from '../lib/apply-looks.mjs';

let browser;
before( async () => {
	const { chromium } = await loadChromium();
	browser = await chromium.launch();
} );
after( async () => browser?.close() );

const page = async ( css, body ) => {
	const p = await browser.newPage( { viewport: { width: 1000, height: 800 } } );
	await p.setContent( `<style>body{margin:0;font:16px/20px Arial}*{box-sizing:border-box}p{margin:0}label,select{display:block;margin:0;width:200px;height:40px}label{height:20px}${ css }</style>${ body }` );
	return p;
};

test( 'MUST FAIL: a drop-down is paired with the draft\'s, whatever its first choice says, so its label\'s space is closed', async () => {
	const body = ( said ) => `<div class="root"><label class="sgs-x__label">Town</label><select class="sgs-x__pick"${ said }><option>Please select</option></select></div>`;
	const [ draft, live ] = [ await page( '.sgs-x__label{margin-bottom:8px}', body( '' ) ), await page( '.sgs-x__label{margin-bottom:6px}', body( ' aria-label="Please select"' ) ) ];
	const rules = [];
	await closeSpaces( { draft, live, roots: [ { key: 'r', draft: '.root', live: '.root' } ], rules } );
	await Promise.all( [ draft.close(), live.close() ] );
	assert.deepEqual( rules.map( ruleText ), [ '.sgs-x__label{margin-bottom:8px}' ] );
} );

test( 'MUST FAIL: a typed field with no placeholder is paired with one whose placeholder is blank, so its label\'s space is closed beside the drop-down\'s', async () => {
	const body = ( blank, said ) => `<div class="root"><div><label class="sgs-x__named">Name</label><input class="sgs-x__type" type="text"${ blank }></div><div><label class="sgs-x__label">Town</label><select class="sgs-x__pick"${ said }><option>Please select</option></select></div></div>`;
	const css = '.root{display:flex;gap:20px}input{display:block;margin:0;width:200px;height:40px}';
	const [ draft, live ] = [ await page( `${ css }.sgs-x__named,.sgs-x__label{margin-bottom:8px}`, body( '', '' ) ), await page( `${ css }.sgs-x__named,.sgs-x__label{margin-bottom:6px}`, body( ' placeholder=" "', ' placeholder="Please select"' ) ) ];
	const rules = [];
	await closeSpaces( { draft, live, roots: [ { key: 'r', draft: '.root', live: '.root' } ], rules } );
	const gaps = await live.evaluate( () => [ ...document.querySelectorAll( 'input,select' ) ].map( ( e ) => e.getBoundingClientRect().top ) );
	await Promise.all( [ draft.close(), live.close() ] );
	assert.deepEqual( rules.map( ruleText ).sort(), [ '.sgs-x__label{margin-bottom:8px}', '.sgs-x__named{margin-bottom:8px}' ] );
	assert.deepEqual( gaps, [ 28, 28 ] );
} );

test( 'MUST FAIL: a field whose type is the word on its label is still found with that label', async () => {
	const body = ( blank ) => `<div class="root"><label class="sgs-x__named">Email</label><input type="email"${ blank }></div>`;
	const css = 'input{display:block;margin:0;width:200px;height:40px}';
	const [ draft, live ] = [ await page( `${ css }.sgs-x__named{margin-bottom:8px}`, body( '' ) ), await page( `${ css }.sgs-x__named{margin-bottom:6px}`, body( ' placeholder=" "' ) ) ];
	const rules = [];
	// The draft's element for a field block is the box itself; the clone's holds the label too.
	await closeSpaces( { draft, live, roots: [ { key: 'r', draft: 'input', live: '.root' } ], rules } );
	await Promise.all( [ draft.close(), live.close() ] );
	assert.deepEqual( rules.map( ruleText ), [ '.sgs-x__named{margin-bottom:8px}' ] );
} );

// A reading of one block, as spaceRead returns it, from [ kind, name, x, width ].
const reading = ( list ) => ( { root: { x: 0, y: 0, w: 900, h: 60 }, items: list.map( ( [ kind, name, x, w ] ) => ( { kind, name, x, y: 10, w, h: 'words' === kind ? 20 : w, lh: 'words' === kind ? 20 : 0, nested: false, parked: false, top: false, tag: 'svg', sel: `.p${ x }`, chain: [], look: { width: `${ w }px`, height: `${ w }px`, color: 'rgb(0, 0, 0)' } } ) ) } );
const widths = ( found ) => found.fix.filter( ( f ) => 'width' === f.prop ).map( ( f ) => `${ f.item.sel } ${ f.value }` ).sort();

test( 'MUST FAIL: icons are paired by where they stand, whether the words are written before them or after', () => {
	const draft = reading( [ [ 'words', 'Baked', 40, 100 ], [ 'picture', '', 10, 20 ], [ 'words', 'Made', 340, 100 ], [ 'picture', '', 310, 24 ] ] );
	const clone = reading( [ [ 'picture', '', 11, 18 ], [ 'words', 'Baked', 40, 100 ], [ 'picture', '', 311, 18 ], [ 'words', 'Made', 340, 100 ] ] );
	assert.deepEqual( widths( lookDiffs( draft, clone ) ), [ '.p11 20px', '.p311 24px' ] );
} );

test( 'MUST FAIL: in a block with no words, an icon is paired with the one standing in the same place in the block, however far down the page each side\'s block is', () => {
	const at = ( read, y ) => ( { ...read, root: { ...read.root, y }, items: read.items.map( ( i ) => ( { ...i, y: i.y + y } ) ) } );
	const draft = reading( [ [ 'picture', '', 10, 40 ], [ 'picture', '', 310, 44 ] ] );
	const clone = at( reading( [ [ 'picture', '', 10, 38 ], [ 'picture', '', 310, 38 ] ] ), 146 );
	assert.deepEqual( widths( lookDiffs( draft, clone ) ), [ '.p10 40px', '.p310 44px' ] );
} );

test( 'MUST FAIL: an icon is found by the word above it when the space between it and the word below is of another height', () => {
	const down = ( read, ys ) => ( { ...read, items: read.items.map( ( i, n ) => ( { ...i, y: ys[ n ] } ) ) } );
	const list = [ [ 'words', 'Above', 40, 100 ], [ 'picture', '', 10, 40 ], [ 'words', 'Below', 40, 100 ] ];
	const draft = down( reading( list ), [ 0, 150, 260 ] );
	const clone = down( reading( [ list[ 0 ], [ 'picture', '', 10, 38 ], list[ 2 ] ] ), [ 30, 180, 230 ] );
	assert.deepEqual( widths( lookDiffs( draft, clone ) ), [ '.p10 40px' ] );
} );

test( 'MUST FAIL: an icon with nothing near it has no partner, however many are left over on each side', () => {
	const draft = reading( [ [ 'words', 'Said', 40, 100 ], [ 'picture', '', 800, 8 ] ] );
	const clone = reading( [ [ 'picture', '', 10, 58 ], [ 'words', 'Said', 40, 100 ] ] );
	assert.deepEqual( widths( lookDiffs( draft, clone ) ), [] );
} );

test( 'MUST FAIL: of two frames with the same words, the one in the same place is the partner', () => {
	const frame = ( name, y, h, ground, sel ) => ( { kind: 'box', name, x: 0, y, w: 400, h, lh: 0, nested: false, parked: false, top: false, tag: 'div', sel, chain: [], look: { 'background-color': ground } } );
	const [ map, bar ] = [ 'rgb(239, 234, 226)', 'rgb(250, 248, 245)' ];
	const of = ( ...items ) => ( { root: { x: 0, y: 0, w: 400, h: 340 }, items } );
	// The draft's outer frame also says what its drawn map says, so only the bar carries the bar's words; in the clone both frames do.
	const draft = of( frame( 'ParkLaneHighStreet', 0, 340, map, '.a' ), frame( 'HighStreet', 290, 50, bar, '.b' ) );
	const clone = of( frame( 'HighStreet', 0, 340, map, '.map' ), frame( 'HighStreet', 290, 50, bar, '.bar' ) );
	assert.deepEqual( lookDiffs( draft, clone ).fix, [] );
} );
