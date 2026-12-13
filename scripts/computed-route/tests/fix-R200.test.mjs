// R200 (IN-049): a mega panel's group padding must keep the draft's desktop padding. Fill saves groupPadding flat ({ top, right, bottom,
// left }, Indus mega-about: 24px 22px 10px 26px); the drawer-look rule then deep-merges { tablet, mobile } into it, and a setting that
// holds any tier key is read by tier only, so the flat desktop values never paint (the first link sits 1px below the top, the draft 25px).
// The saved value after the write must hold the desktop tier with the draft's values.
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawerLookRule } from '../lib/apply-chrome-drawer-look.mjs';
import { setAttr } from '../lib/tree.mjs';
import { deepMerge } from '../lib/deep-merge.mjs';
import { ctx } from './fixtures/fix-surface-drawer-look.mjs';

const FLAT = { top: '24px', right: '22px', bottom: '10px', left: '26px' };

test( 'after the drawer-look write, groupPadding holds the desktop tier with the draft\'s values and no flat sides beside tier keys', () => {
	const items = drawerLookRule( ctx( 'about', { saved: { groupPadding: FLAT } } ) );
	const item = items.find( ( i ) => 'groupPadding' === i.prop );
	assert.ok( item && 'op' === item.status, `groupPadding decision: ${ JSON.stringify( item ) }` );
	const node = { attributes: { groupPadding: structuredClone( FLAT ) } };
	item.writes.forEach( ( w ) => setAttr( node, w ) );
	const saved = node.attributes.groupPadding;
	assert.deepEqual( saved.desktop, FLAT, `saved groupPadding is ${ JSON.stringify( saved ) }; the desktop tier must hold ${ JSON.stringify( FLAT ) }` );
	assert.equal( 'top' in saved, false, 'flat sides must not sit beside tier keys' );
} );

test( 'the merge lifts flat sides into the desktop tier only for a box patched with tier keys', () => {
	assert.deepEqual( deepMerge( FLAT, { tablet: { top: '1px' } } ), { desktop: FLAT, tablet: { top: '1px' } } );
	assert.deepEqual( deepMerge( { ...FLAT, desktop: { top: '5px' } }, { mobile: { top: '2px' } } ), { desktop: { ...FLAT, top: '5px' }, mobile: { top: '2px' } }, 'a desktop tier already held wins over the flat side' );
	assert.deepEqual( deepMerge( { ...FLAT, tablet: { top: '3px' } }, { mobile: { top: '2px' } } ), { desktop: FLAT, tablet: { top: '3px' }, mobile: { top: '2px' } }, 'a tier already held is kept' );
	assert.deepEqual( deepMerge( FLAT, { top: '9px' } ), { ...FLAT, top: '9px' }, 'a patch with no tier key leaves the box flat' );
	assert.deepEqual( deepMerge( { kind: 'image', top: '1px' }, { tablet: { top: '1px' } } ), { kind: 'image', top: '1px', tablet: { top: '1px' } }, 'a base holding anything but sides is not lifted' );
	assert.deepEqual( deepMerge( { desktop: FLAT }, { tablet: { top: '1px' } } ), { desktop: FLAT, tablet: { top: '1px' } }, 'a tiered base is untouched' );
	assert.deepEqual( deepMerge( {}, { tablet: { top: '1px' } } ), { tablet: { top: '1px' } } );
} );

test( 'a second pass over the saved result is equal: no write', () => {
	const first = drawerLookRule( ctx( 'about', { saved: { groupPadding: FLAT } } ) ).find( ( i ) => 'groupPadding' === i.prop );
	const node = { attributes: { groupPadding: structuredClone( FLAT ) } };
	first.writes.forEach( ( w ) => setAttr( node, w ) );
	const again = drawerLookRule( ctx( 'about', { saved: { groupPadding: node.attributes.groupPadding } } ) ).find( ( i ) => 'groupPadding' === i.prop );
	assert.equal( again.status, 'equal' );
} );
