// R152 (IN-014): a mega panel's drawer copy is matched to its desktop nodes. Indus Brands panel: the desktop panel draws an 'Our Brands'
// label (real record Root/97 of brands-mega-menu) that the drawer copy of the panel does not hold (the drawer draws its own element,
// Root/168 in the gold shell), so at tablet and mobile the clone shows the desktop label as well. A desktop node with no counterpart
// (same template key) inside its drawer copy is written with the hide flags for the drawer widths. Fixture: the drawer-look test's panel
// copies, plus the desktop label. Clone side unverified.
import assert from 'node:assert/strict';
import test from 'node:test';
import { chrome } from '../lib/apply-family-chrome.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { skeleton, inventory, el } from './fixtures/fix-surface-drawer-look.mjs';

const desktop = ( key, words ) => el( key, 'Root/99#0', 'div', { words } );
const inv = [ ...inventory, el( 'Root/99#0', null, 'div' ), desktop( 'Root/97#0', 'Our Brands' ), desktop( 'Root/175#0', 'Own Brands' ) ];
const run = ( tpl, block = 'sgs/label' ) => chrome.decide( { block, target: { tpl, key: 'k', ref: 'k', owns: [] }, skeleton, surface: { name: 'mega-brands' }, clientData: { inventory: inv }, saved: {}, snapshot: null, draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), all: { blocks: {} } } );

test( 'a desktop label with no counterpart in its drawer copy is hidden at tablet and mobile', () => {
	const attrs = run( 'Root/97#0' ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ).map( ( w ) => [ w.attr, w.value ] );
	assert.deepEqual( attrs.filter( ( [ a ] ) => /^sgsHideOn(Tablet|Mobile)$/.test( a ) ).sort(), [ [ 'sgsHideOnMobile', true ], [ 'sgsHideOnTablet', true ] ], `writes: ${ JSON.stringify( attrs ) }` );
} );

test( 'negative control: a desktop node whose template key is also in the drawer copy is not hidden', () => {
	const attrs = run( 'Root/175#0' ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ).map( ( w ) => w.attr );
	assert.deepEqual( attrs.filter( ( a ) => /^sgsHideOn/.test( a ) ), [] );
} );

test( 'negative control: a desktop text whose words the drawer copy draws as its own element is not hidden', () => {
	const withWords = [ ...inv, desktop( 'Root/168#0', 'Own Brands' ) ];
	const fresh = [ ...inventory, el( 'Root/99#0', null, 'div' ), desktop( 'Root/98#0', 'Own brands ' ) ];
	const attrs = chrome.decide( { block: 'sgs/label', target: { tpl: 'Root/98#0', key: 'k', ref: 'k', owns: [] }, skeleton, surface: { name: 'mega-brands' }, clientData: { inventory: fresh }, saved: {}, snapshot: null, draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), all: { blocks: {} } } ).flatMap( ( i ) => i.writes ?? [] ).map( ( w ) => w.attr );
	assert.deepEqual( attrs.filter( ( a ) => /^sgsHideOn/.test( a ) ), [], 'same words (case and spacing aside) is a counterpart' );
	assert.ok( withWords.length > inv.length );
} );

test( 'negative control: only a worded text block is hidden; a container, a wordless node, another surface, a slot, or saved flags write nothing', () => {
	const flags = ( o ) => chrome.decide( { block: 'sgs/label', target: { tpl: 'Root/97#0', key: 'k', ref: 'k', owns: [] }, skeleton, surface: { name: 'mega-brands' }, clientData: { inventory: inv }, saved: {}, snapshot: null, draft: {}, live: {}, aux: {}, recordsIndex: recordIndex( [], 'D' ), all: { blocks: {} }, ...o } ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ).filter( ( w ) => /^sgsHideOn/.test( w.attr ) );
	assert.equal( flags().length, 2, 'the control fires' );
	assert.deepEqual( flags( { block: 'sgs/container' } ), [] );
	assert.deepEqual( flags( { block: 'sgs/button' } ), [] );
	assert.deepEqual( flags( { surface: { name: 'about' } } ), [], 'a surface that owns no drawer panel' );
	assert.deepEqual( flags( { surface: { name: 'mega-nothing' } } ), [], 'a mega surface with no panel in the drawer' );
	assert.deepEqual( flags( { target: { tpl: 'Root/97#0', slot: 'x', key: 'k', ref: 'k', owns: [] } } ), [] );
	assert.deepEqual( flags( { clientData: { inventory: inv.map( ( e ) => ( 'Root/97#0' === e.key ? { ...e, words: '' } : e ) ) } } ), [], 'a wordless node' );
	assert.deepEqual( flags( { saved: { sgsHideOnTablet: true, sgsHideOnMobile: true } } ), [], 'already saved' );
} );
