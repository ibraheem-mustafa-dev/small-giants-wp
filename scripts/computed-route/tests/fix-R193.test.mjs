// R193: a header's nav-bar-menu has the caret turn settings (submenuCaretTurnDuration, submenuCaretTurnEasing), yet the Apply drawer family reads the draft's caret-turn transition only for
// sgs/nav-drawer-menu (lib/apply-family-drawer.mjs::drawer.decide gates menuSettings on that block), so the nav-bar-menu caret turn easing is never written.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { drawer } from '../lib/apply-family-drawer.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const rawSnapshot = JSON.parse( fs.readFileSync( new URL( '../../../sites/indus-foods/theme-snapshot.json', import.meta.url ), 'utf8' ) );
const caretTurn = { id: 'T-1', status: 'active', mechanism: 'css-transition', element: { dc: 'Main', template_tpl_id: [ '30' ] }, trigger: { type: 'state' }, properties: [ { property: 'transform', from: 'rotate({{ a }}deg)', to: null, duration_ms: 300, easing: 'cubic-bezier(0.16, 0.84, 0.32, 1)' } ], duration_ms: 300, easing: 'cubic-bezier(0.16, 0.84, 0.32, 1)' };
const base = { surface: { name: 's' }, skeleton: [], animate: {}, aux: {}, db, rawSnapshot, records: [], saved: {}, target: { ref: 'x-2', tpl: 'Root/29#0', owns: [ 29, 30 ], reach: [ 29, 30 ], via: 'pair' }, recordsIndex: recordIndex( [ caretTurn ], 'Main' ) };
const written = ( block ) => drawer.decide( { ...base, block } ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes || [] ).map( ( w ) => w.attr );

test( 'control: the drawer menu writes its caret turn duration from the draft transition', () => {
	assert.ok( written( 'sgs/nav-drawer-menu' ).includes( 'submenuCaretTurnDuration' ), 'the drawer menu already writes the caret turn' );
} );

test( 'R193: the header nav-bar-menu writes its caret turn duration and easing from the draft transition', () => {
	const got = written( 'sgs/nav-bar-menu' );
	assert.ok( got.includes( 'submenuCaretTurnDuration' ) && got.includes( 'submenuCaretTurnEasing' ), `expected submenuCaretTurnDuration and submenuCaretTurnEasing written for sgs/nav-bar-menu, got [${ got.join( ', ' ) }]` );
} );

test( 'R193: the nav-bar-menu caret turn takes the draft\'s values: 300ms and the client easing token that holds the draft curve', () => {
	const writes = drawer.decide( { ...base, block: 'sgs/nav-bar-menu' } ).filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes || [] );
	const at = ( a ) => writes.find( ( w ) => w.attr === a )?.value;
	assert.equal( at( 'submenuCaretTurnDuration' ), 300 );
	// Indus' snapshot names the draft's curve easing.emphasised, so the setting takes the token, not a custom curve.
	assert.equal( rawSnapshot.settings.custom.easing.emphasised.replace( /\s/g, '' ), 'cubic-bezier(0.16,0.84,0.32,1)' );
	assert.equal( at( 'submenuCaretTurnEasing' ), 'emphasised' );
	assert.equal( at( 'submenuCaretTurnEasingCustom' ), undefined );
} );

test( 'negative control: a block that lists none of the menu settings writes none of them', () => {
	const got = written( 'sgs/container' );
	assert.ok( ! got.some( ( a ) => /^submenu/.test( a ) ), `a container wrote ${ got.join( ', ' ) }` );
} );

test( 'negative control: nav-bar-menu has no section-growth settings, so none are written', () => {
	assert.ok( ! written( 'sgs/nav-bar-menu' ).some( ( a ) => /^submenu(Animation|Exit)/.test( a ) ) );
} );

test( 'negative control: a block that lists none of the menu settings gets no menu setting items at all (no no-setting noise)', () => {
	const items = drawer.decide( { ...base, block: 'sgs/container' } ).filter( ( i ) => /^submenu|section settings/.test( i.prop ) );
	assert.deepEqual( items, [] );
} );
