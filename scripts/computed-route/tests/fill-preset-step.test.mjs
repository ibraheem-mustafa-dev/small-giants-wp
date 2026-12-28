// A font size is written by a preset's name only where the preset renders the draft's size at every width: the theme steps
// its display presets down on tablet and phone (theme/sgs-theme/assets/css/type-scale.css), never above the client's own
// size. Real cases: an order title of 28px written as `xx-large` (27px on a phone), an address title of 24px (`x-large`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenised } from '../lib/fill-residual-css.mjs';
import { traceRefs, presetSizeAt } from '../lib/fill-token-ref.mjs';

const snapshot = { palette: [], spacing: [], fontFamilies: [], fontSizes: [ { slug: 'regular', px: 16 }, { slug: 'x-large', px: 24 }, { slug: 'xx-large', px: 28 } ] };

test( 'MUST FAIL: a preset the theme steps below the draft\'s size is not named where the step renders', () => {
	assert.equal( tokenised( 'font-size', '28px', snapshot ).value, '28px' );
	assert.equal( tokenised( 'font-size', '24px', snapshot ).value, '24px' );
} );

test( 'a preset is named over the widths where it renders the size, and a reading size at every width', () => {
	assert.equal( tokenised( 'font-size', '28px', snapshot, [ 768, 1440 ] ).value, 'var(--wp--preset--font-size--xx-large)' );
	assert.equal( tokenised( 'font-size', '16px', snapshot ).value, 'var(--wp--preset--font-size--regular)' );
	assert.equal( presetSizeAt( 'xx-large', 36, 375 ), 27 );
	assert.equal( presetSizeAt( 'xx-large', 20, 768 ), 20 );
} );

const raw = { settings: { typography: { fontSizes: [ { slug: 'xx-large', size: '28px' }, { slug: 'regular', size: '16px' } ] }, custom: { presetTokens: { fontSizes: { 'xx-large': '--title', regular: '--body' } } } } };
const map = new Map( [ [ '--title', '28px' ], [ '--body', '16px' ] ] );
const trace = ( token, px ) => {
	const at = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, px ] ) );
	return traceRefs( { prop: 'font-size', draft: at, declaredAt: Object.fromEntries( Object.keys( at ).map( ( w ) => [ w, `var(${ token })` ] ) ), map, raw } );
};

test( 'MUST FAIL: a setting takes no size name a narrower width would step down', () => {
	const t = trace( '--title', '28px' );
	assert.deepEqual( t.widths, {} );
	assert.match( t.rows[ 0 ].reason, /steps the size xx-large to 27px/ );
	assert.deepEqual( Object.values( trace( '--body', '16px' ).widths ), Array( 3 ).fill( 'var(--wp--preset--font-size--regular)' ) );
} );
