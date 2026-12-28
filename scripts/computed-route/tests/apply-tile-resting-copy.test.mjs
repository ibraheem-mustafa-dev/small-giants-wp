// A repeated item's resting look is read from a copy in its resting state, not from the first copy when that one is picked or
// current (lib/resting-copy.mjs::restingCopyIndex). Mama's contact form topic tiles: the first tile is pre-picked (aria-pressed
// true, yellow, 3px shadow, lifted 2px), so the apply stage's tile probe (lib/apply-probes.mjs::tileProbe, through the exported
// probeRead) took the picked tile's colour as the resting colour and agreed with Fill's own first-copy read, which wrote it as every
// tile's resting colour (MM-095). The probe reads rest and hover from the first tile that is not picked and the picked look from the
// drawn-picked tile as it stands; the skeleton's representative (lib/skeleton-state-copies.mjs::stateCopySlots) decides through the
// same function. Tested in headless Chromium on local HTML; the tile styles are Mama's, copied from the contact surface's inventory
// (build/skeleton/contact.inventory.json, Root/50#0 and Root/50#1).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { probeRead } from '../lib/apply-probes.mjs';
import { restingCopyIndex } from '../lib/resting-copy.mjs';
import { ariaStates, stateCopySlots } from '../lib/skeleton-state-copies.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { openDb, statesVocabulary } from '../lib/db.mjs';

const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => browser?.close() );

const PICKED = 'rgb(249, 207, 110)';
const CREAM = 'rgb(255, 250, 240)';
const SHADOW = 'rgb(58, 42, 34) 3px 3px 0px 0px';
// Mama's tile: the picked one draws the yellow, the 3px shadow and the 2px lift; an unpicked one lifts its shadow in on hover.
const css = ( attr ) => `body{margin:0}.row{display:flex;flex-wrap:wrap;gap:8px;padding:20px}
.t{min-height:44px;padding:0 16px;border-radius:999px;border:2px solid rgb(58,42,34);background:${ CREAM };font:700 15px Arial;cursor:pointer;box-shadow:rgb(58,42,34) 0 0 0;transform:none;transition:none}
.t[${ attr }=true]{background:${ PICKED };box-shadow:rgb(58,42,34) 3px 3px 0;transform:translate(-2px,-2px)}
.t:hover:not([${ attr }=true]){box-shadow:rgb(58,42,34) 3px 3px 0}`;
// mode 'single': a click picks that tile and releases the others; 'multi': a click toggles that tile only.
const page = ( picked, { attr = 'aria-pressed', mode = 'single', role = '' } = {} ) => `<!doctype html><style>${ css( attr ) }</style><div id="f" class="row">${ picked.map( ( p, i ) => `<button type="button" class="t" ${ role ? `role="${ role }"` : '' } ${ attr }="${ p }">Tile ${ i }</button>` ).join( '' ) }</div>
<script>document.querySelectorAll('.t').forEach(b=>b.addEventListener('click',()=>{const was=b.getAttribute('${ attr }')==='true';if('${ mode }'==='single'){document.querySelectorAll('.t').forEach(x=>x.setAttribute('${ attr }','false'));b.setAttribute('${ attr }','true');}else{b.setAttribute('${ attr }',was?'false':'true');}}));</script>`;
const RESOLVE = '(f) => document.querySelector(f)';
const VOCAB = ariaStates( statesVocabulary( openDb() ).rows ).map( ( { attr, value } ) => ( { attr, value } ) );

async function read( picked, opts = {}, matchers = undefined ) {
	const p = await browser.newPage( { viewport: { width: 900, height: 400 } } );
	await p.setContent( page( picked, opts ) );
	const out = await probeRead( p, { keys: [ 'k' ], finderOf: () => '#f', resolveSrc: RESOLVE, tpls: { k: 't' }, blocks: { k: 'sgs/form-field-tiles' }, side: 'clone', ...( matchers ? { matchers } : {} ) } );
	await p.close();
	return out.k;
}

test( 'the resting copy is the first one in no state, and none when every copy is in a state', () => {
	assert.equal( restingCopyIndex( [ 'current', null, null ] ), 1 );
	assert.equal( restingCopyIndex( [ null, 'current', null ] ), 0 );
	assert.equal( restingCopyIndex( [ false, false ] ), 0 );
	assert.equal( restingCopyIndex( [ 'current', 'current' ] ), -1 );
	assert.equal( restingCopyIndex( [] ), -1 );
} );

test( 'MUST FAIL: with the first tile pre-picked, the resting look is read from a tile that is not picked (colour, shadow, lift)', async () => {
	const t = await read( [ 'true', 'false', 'false' ] );
	assert.equal( t.rest.tile[ 'background-color' ], CREAM, `resting colour: ${ t.rest.tile[ 'background-color' ] }` );
	assert.equal( t.rest.tile[ 'box-shadow' ], 'rgb(58, 42, 34) 0px 0px 0px 0px', `resting shadow: ${ t.rest.tile[ 'box-shadow' ] }` );
	assert.equal( t.rest.tile.pose, 'matrix(1, 0, 0, 1, 0, 0)', `resting pose: ${ t.rest.tile.pose }` );
} );

test( 'MUST FAIL: with the first tile pre-picked, the hover look is read from an unselected tile (the 3px shadow it gains, not the picked one)', async () => {
	const t = await read( [ 'true', 'false', 'false' ] );
	assert.equal( t.hover?.tile?.[ 'box-shadow' ], SHADOW, `hover read: ${ JSON.stringify( t.hover?.tile ) }` );
	assert.equal( t.hover?.tile?.[ 'background-color' ], CREAM, 'the hovered tile is an unpicked one' );
	assert.equal( t.hover?.tile?.pose, 'matrix(1, 0, 0, 1, 0, 0)' );
} );

test( 'the picked look is the pre-picked tile as it stands: its colour, 3px shadow and 2px lift, with no click needed', async () => {
	const t = await read( [ 'true', 'false', 'false' ] );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
	assert.equal( t.selected.tile[ 'box-shadow' ], SHADOW );
	assert.equal( t.selected.tile.pose, 'matrix(1, 0, 0, 1, -2, -2)' );
} );

test( 'a picked tile that is not the first: the first tile is the resting read and the picked tile the selected read', async () => {
	const t = await read( [ 'false', 'true', 'false' ] );
	assert.equal( t.rest.tile[ 'background-color' ], CREAM );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
	assert.equal( t.selected.tile.pose, 'matrix(1, 0, 0, 1, -2, -2)' );
} );

test( 'whether choosing another tile keeps the chosen one is read from the pre-picked tile: one answer moves, several keep', async () => {
	assert.equal( ( await read( [ 'true', 'false', 'false' ], { mode: 'single' } ) ).multi, false );
	assert.equal( ( await read( [ 'true', 'false', 'false' ], { mode: 'multi' } ) ).multi, true );
} );

test( 'the picked state comes from the framework vocabulary: aria-checked on a radio tile is read the same way', async () => {
	const t = await read( [ 'true', 'false', 'false' ], { attr: 'aria-checked', role: 'radio' } );
	assert.equal( t.rest.tile[ 'background-color' ], CREAM );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
});

// A draft can mark its chosen tile with a state no matcher names. The tile painted unlike all the others is then the chosen one:
// reading it as resting would write the picked look on every tile.
test( 'with no state vocabulary the tile painted unlike all the others is still the chosen one, so the resting read is an unpicked tile\'s', async () => {
	const t = await read( [ 'true', 'false', 'false' ], {}, [] );
	assert.equal( t.rest.tile[ 'background-color' ], CREAM );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
} );

test( 'control: with no state vocabulary two tiles that differ say nothing about which is chosen, so the first is the resting read', async () => {
	const t = await read( [ 'true', 'false' ], {}, [] );
	assert.equal( t.rest.tile[ 'background-color' ], PICKED );
} );

test( 'every tile picked leaves no resting copy: the first tile is read, nothing throws', async () => {
	const t = await read( [ 'true', 'true', 'true' ] );
	assert.equal( t.rest.tile[ 'background-color' ], PICKED );
	assert.ok( t.selected );
} );

test( 'negative control: with no tile pre-picked the first tile is the resting read and the selected look is read from clicking it', async () => {
	const t = await read( [ 'false', 'false', 'false' ] );
	assert.equal( t.rest.tile[ 'background-color' ], CREAM );
	assert.equal( t.hover?.tile?.[ 'box-shadow' ], SHADOW );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
	assert.equal( t.selected.tile.pose, 'matrix(1, 0, 0, 1, -2, -2)' );
	assert.equal( t.multi, false );
} );

// The skeleton's representative decides through the same function (lib/skeleton-state-copies.mjs::stateCopySlots). Real input:
// Mama's contact tiles (Root/50#0 picked, #1 to #4 not; the inventory's `aria`), and Indus's header menu buttons (Root/47#0 to #5),
// which carry no ARIA state at all (the draft marks the current link by a bound colour), so the first copy stays the representative.
const el = ( key, parentKey, depth, extra = {} ) => ( { key, parentKey, depth, tag: 'button', attrs: {}, words: '', allText: '', box: { 1440: { x: 0, y: 0, w: 10, h: 10 } }, visible: { 1440: true }, ...extra } );
const SLOT = '.sgs-form-field__group > .sgs-container > .sgs-form-tile:nth-of-type(1)';
const SETTINGS = { tileBackgroundColour: { slot: SLOT, slots: [ SLOT ], state: null } };
const runSkeleton = ( aria ) => {
	const m = inventoryModel( { elements: [ el( 'Root/48#0', null, 0, { tag: 'div' } ), ...aria.map( ( a, i ) => el( `Root/50#${ i }`, 'Root/48#0', 1, a ? { aria: { 'aria-pressed': a } } : {} ) ) ] } );
	const node = { name: 'sgs/form-field-tiles', draftSlots: { [ SLOT ]: { tpl: 'Root/50#0' } } };
	stateCopySlots( { nodes: [ { key: 'Root/48#0', node } ], m, finder: ( e ) => ( { tpl: e.key } ), settings: () => SETTINGS, matchers: ariaStates( statesVocabulary( openDb() ).rows ) } );
	return node;
};

test( 'the skeleton reads Mama\'s contact tiles at the first tile that is not picked', () => {
	const node = runSkeleton( [ 'true', 'false', 'false', 'false', 'false' ] );
	assert.deepEqual( node.draftSlots[ SLOT ], { tpl: 'Root/50#1' } );
} );

test( 'control: Indus\'s header menu buttons carry no ARIA state, so the first copy stays the representative', () => {
	const node = runSkeleton( [ null, null, null, null, null, null ] );
	assert.deepEqual( node.draftSlots[ SLOT ], { tpl: 'Root/50#0' } );
	assert.equal( node.draftSlotStates, undefined );
} );

// A field whose tiles arrive late: `script` moves them after the probe first looks, `dead` tiles answer no click.
async function readMoving( html ) {
	const p = await browser.newPage( { viewport: { width: 900, height: 600 } } );
	try {
		await p.setContent( html );
		return ( await probeRead( p, { keys: [ 'k' ], finderOf: () => '#f', resolveSrc: RESOLVE, tpls: { k: 't' }, blocks: { k: 'sgs/form-field-tiles' }, side: 'clone', matchers: VOCAB } ) ).k;
	} finally {
		await p.close();
	}
}
const unpicked = () => page( [ 'false', 'false', 'false' ] );

test( 'MUST FAIL: tiles still arriving (a delayed entrance) are aimed at where they end up: the picked look is the picked tile', async () => {
	const t = await readMoving( `${ unpicked() }<style>@keyframes arrive{from{translate:0 220px}to{translate:0 0}}.row{animation:arrive .4s .9s both}</style>` );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
	assert.equal( t.hover?.hovered, true );
} );

test( 'MUST FAIL: a click that misses because the tiles moved is aimed again', async () => {
	// The tiles move away once the pointer first reaches them, before the click.
	const t = await readMoving( `${ unpicked() }<script>document.getElementById('f').addEventListener('mouseover',()=>{setTimeout(()=>{document.getElementById('f').style.marginTop='220px';},100);},{once:true});</script>` );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
} );

test( 'MUST FAIL: a tile no click picks is reported as not read, never given a picked look', async () => {
	const html = unpicked().replace( /<script>[\s\S]*<\/script>/, '' );
	await assert.rejects( readMoving( html ), /not read/ );
} );

test( 'plain buttons that say nothing are read picked from their paint', async () => {
	const html = `<!doctype html><style>${ css( 'data-none' ) }.t.on{background:${ PICKED }}</style><div id="f" class="row"><button type="button" class="t">A</button><button type="button" class="t">B</button></div><script>document.querySelectorAll('.t').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.t').forEach(x=>x.classList.remove('on'));b.classList.add('on');}));</script>`;
	const t = await readMoving( html );
	assert.equal( t.selected.tile[ 'background-color' ], PICKED );
} );
