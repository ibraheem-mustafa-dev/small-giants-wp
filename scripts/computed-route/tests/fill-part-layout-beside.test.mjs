// Two parts side by side (lib/fill-part-layout.mjs): where the block already stands them one under the other on its own, the draft's space between
// them is written where it differs from the block's. The readings are the part reader's, of a saved address's two buttons on two accounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partLayouts } from '../lib/fill-part-layout.mjs';
import { layoutProps } from '../lib/fill-part-css.mjs';

const read = ( file ) => JSON.parse( fs.readFileSync( new URL( file, import.meta.url ), 'utf8' ) );
const LAYOUTS = read( '../data/part-layouts.json' ).blocks[ 'sgs/account' ];
const of = ( id ) => LAYOUTS.find( ( l ) => id === l.id );
const READ = read( './fixtures/account-rows-read.json' );
const rules = ( layout, reads ) => partLayouts( { layouts: [ layout ], reads } ).rules.map( ( r ) => [ r.sel, r.css ] );
const everyWidth = ( px ) => ( { 1440: px, 768: px, 375: px } );
const box = ( x, y, w = 100, h = 40 ) => [ { key: `${ x },${ y }`, box: { x, y, w, h }, styles: {} } ];
const gapped = ( px ) => [ { key: 'form', box: { x: 0, y: 0, w: 400, h: 400 }, styles: { 'row-gap': px } } ];

test( 'MUST FAIL: two buttons the draft stands further apart than the block take the draft\'s space', () => {
	const layout = of( 'address-buttons' );
	assert.deepEqual( rules( layout, READ.fourSteps ), [ [ layout.root, everyWidth( { 'column-gap': '12px' } ) ] ] );
} );

test( 'two buttons the draft stands as far apart as the block does are left alone', () => {
	assert.deepEqual( rules( of( 'address-buttons' ), READ.fiveSteps ), [] );
} );

test( 'MUST FAIL: two fields the block spaces by another part\'s gap take the draft\'s space at the widths it draws them side by side, and no columns', () => {
	const layout = of( 'register-names' );
	const reads = {
		// Side by side and 22 apart on a wide screen, the last name drawn first; one under the other on a phone.
		registerFirstField: { 1440: box( 122, 0 ), 768: box( 0, 0 ), 375: box( 0, 0 ) },
		registerLastField: { 1440: box( 0, 0 ), 768: box( 109, 0 ), 375: box( 0, 54 ) },
		authForm: { 1440: gapped( '16px' ), 768: gapped( '16px' ), 375: gapped( '16px' ) },
	};
	assert.deepEqual( rules( layout, reads ), [ [ layout.root, { 1440: { 'column-gap': '22px' }, 768: { 'column-gap': '9px' } } ] ] );
	assert.deepEqual( rules( layout, { ...reads, registerFirstField: { 1440: box( 116, 0 ), 768: box( 0, 0 ) }, registerLastField: { 1440: box( 0, 0 ), 768: box( 116.6, 0 ) } } ), [], 'the other gap itself, to within a pixel' );
	assert.deepEqual( rules( layout, { registerFirstField: reads.registerFirstField, authForm: reads.authForm } ), [], 'a field the draft does not draw says nothing' );
} );

test( 'the style writer keeps the space', () => {
	assert.equal( layoutProps( { sel: of( 'register-names' ).root, css: everyWidth( { 'column-gap': '12px' } ) } ).length, 1 );
} );

test( 'MUST FAIL: a registration form whose names the draft stands 14 apart takes it where they stand side by side', () => {
	const layout = of( 'register-names' );
	assert.deepEqual( rules( layout, READ.nameFields ), [ [ layout.root, { 1440: { 'column-gap': '14px' }, 768: { 'column-gap': '14px' } } ] ] );
} );
