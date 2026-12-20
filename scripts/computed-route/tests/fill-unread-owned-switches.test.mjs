// A visibility switch that shows or hides no element (a hover lift, a pill that stays still on hover, the tick drawn inside its dot)
// has nothing for a presence reading to see, and another writer owns it: the hover switches (lib/fill-hover-cover.mjs), the mode rules
// (data/part-look-modes.json) and the lift distance (lib/fill-builtin-button.mjs). The 17 December register read the buy box's
// Not-read rows "the site look has no presence reading for addToCartHoverLift / pickerPillHoverStill / pickerDotTickInside" as a missing
// reading (items MM-160, MM-205, EC-298) and asked for fixture preconditions; those rows only listed switches the route already reads
// elsewhere, and hid the real gaps beside them. unreadOf (lib/fill-unread.mjs, given lib/fill-hover-cover.mjs::ownedSwitches by lib/fill-resolve.mjs) now lists a switch as unread only when no writer owns it.
// Run: SGS_NO_SITE=1 node --test tests/fill-unread-owned-switches.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { unreadOf } from '../lib/fill-unread.mjs';
import { ownedSwitches } from '../lib/fill-hover-cover.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const CAL = { settings: {}, presence: {} };
const presenceUnread = ( block, extra = {} ) => unreadOf( { db, block, cal: CAL, owned: ownedSwitches( db, block ), ...extra } ).filter( ( u ) => 'presence' === u.kind ).flatMap( ( u ) => u.settings );

test( 'MUST FAIL: the buy box\'s three switches another writer owns are not listed as having no presence reading', () => {
	const listed = presenceUnread( 'sgs/buybox' );
	for ( const attr of [ 'addToCartHoverLift', 'pickerPillHoverStill', 'pickerDotTickInside' ] ) {
		assert.ok( ! listed.includes( attr ), `${ attr } is owned by a writer and is no gap in the presence reading` );
	}
} );

test( 'each owner is named by where it comes from: hover switch, mode rule, lift distance', () => {
	const owned = ownedSwitches( db, 'sgs/buybox', { blocks: {} } );
	assert.ok( owned.has( 'pickerPillHoverStill' ), 'a hover switch with hover settings to place it' );
	assert.ok( owned.has( 'addToCartHoverLift' ), 'a lift-forcing switch beside its distance setting' );
	assert.ok( ! owned.has( 'pickerDotTickInside' ), 'a mode-rule setting is owned only when a rule names it' );
	assert.ok( ownedSwitches( db, 'sgs/buybox', { blocks: { 'sgs/buybox': { rules: [ { setting: 'pickerDotTickInside' } ] } } } ).has( 'pickerDotTickInside' ) );
	assert.ok( ownedSwitches( db, 'sgs/buybox' ).has( 'pickerDotTickInside' ), 'the shipped rules name it' );
	assert.ok( ! ownedSwitches( db, 'sgs/button', { blocks: {} } ).has( 'builtInHoverLift' ), 'a lift switch with no distance setting beside it is not the distance writer\'s' );
} );

test( 'negative control: a switch no writer owns is still listed, and an owned switch with a reading whose element nothing read is too', () => {
	assert.ok( presenceUnread( 'sgs/buybox' ).includes( 'pickerShowSelectedTick' ), 'nothing owns the selected tick' );
	const cal = { settings: {}, presence: { pickerPillHoverStill: { shows: [ '.sgs-buybox__pill' ], hides: [] } } };
	const out = unreadOf( { db, block: 'sgs/buybox', cal, owned: ownedSwitches( db, 'sgs/buybox' ) } ).filter( ( u ) => u.settings.includes( 'pickerPillHoverStill' ) );
	assert.equal( out.length, 1, 'a reading that exists keeps its own judgement' );
	assert.match( out[ 0 ].reason, /no draftSlots finder names an element it shows or hides/ );
} );

test( 'negative control: a switch Fill wrote is never listed, owned or not', () => {
	assert.ok( ! presenceUnread( 'sgs/buybox', { written: new Set( [ 'pickerShowSelectedTick' ] ) } ).includes( 'pickerShowSelectedTick' ) );
} );

test( 'MUST FAIL: Fill itself passes the owned switches, so a measured buy box lists none of the three', () => {
	const skeleton = [ { name: 'sgs/buybox', draftRef: 'product buy box', attributes: {} } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( skeleton );
	const ids = nodes.flatMap( ( n ) => n.targets.map( ( t ) => t.id ) );
	const reads = { widths: Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, Object.fromEntries( ids.map( ( id ) => [ id, { styles: { display: 'block' }, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 20 }, inFlow: true, words: 'x', href: null } ] ) ) ] ) ), states: {} };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: () => ( { block: 'sgs/buybox', elements: {}, settings: {}, presence: {}, text: {}, discovered: {} } ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const listed = out.unread.filter( ( u ) => 'presence' === u.kind ).flatMap( ( u ) => u.settings );
	assert.ok( listed.includes( 'pickerShowSelectedTick' ), 'the unowned switch is still listed, so the list is being read' );
	for ( const attr of [ 'addToCartHoverLift', 'pickerPillHoverStill', 'pickerDotTickInside' ] ) {
		assert.ok( ! listed.includes( attr ), attr );
	}
} );
