// EC-248: a margin the draft declares `auto` (a phone card pinned to the bottom of the drawer) computes to the free space the
// draft's box had. Fill writes `auto`; Solve then wrote the draft's pixels over it (169px at 768, 81px at 375), so the clone's
// card followed its links instead of the bottom of the panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { holdsAutoMargin } from '../lib/solve-rows.mjs';

test( 'MUST FAIL TO WRITE PIXELS OVER AUTO: a margin side held as auto at every device it sets is no value to write', () => {
	assert.equal( holdsAutoMargin( 'margin-top', { desktop: { top: 'auto' } } ), true );
	assert.equal( holdsAutoMargin( 'margin-bottom', { desktop: { bottom: 'auto' }, mobile: { bottom: 'auto' } } ), true );
	assert.equal( holdsAutoMargin( 'margin-left', { desktop: { left: ' auto ' } } ), true );
} );

test( 'a side that is a length at any device, or not set, is written as before', () => {
	assert.equal( holdsAutoMargin( 'margin-top', { desktop: { top: 'auto' }, mobile: { top: '81px' } } ), false );
	assert.equal( holdsAutoMargin( 'margin-top', { desktop: { top: '12px' } } ), false );
	assert.equal( holdsAutoMargin( 'margin-top', { desktop: {} } ), false );
	assert.equal( holdsAutoMargin( 'margin-top', undefined ), false );
} );

test( 'one side is judged on its own: auto on the bottom says nothing about the top', () => {
	assert.equal( holdsAutoMargin( 'margin-top', { desktop: { bottom: 'auto' } } ), false );
} );

test( 'only a margin is judged', () => {
	assert.equal( holdsAutoMargin( 'padding-top', { desktop: { top: 'auto' } } ), false );
	assert.equal( holdsAutoMargin( 'width', { desktop: { top: 'auto' } } ), false );
} );
