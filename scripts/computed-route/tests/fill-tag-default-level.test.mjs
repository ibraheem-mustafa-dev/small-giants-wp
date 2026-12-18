// MM-177 (register G17): a heading with its level unset renders the schema's default `h2`, so the theme's h2 element style
// (-0.015em letter-spacing) is what the clone shows, but lib/fill-resolve-state.mjs::tagOf took the tag its calibration FIXTURE was
// measured at (`elements[''][w]._tag`, an h4 in Mama's record) when the node set no level. The theme step then owned nothing for the tag,
// the row was judged equal against the parent's 'normal', and 13 sub-headings drew -0.6 to -0.8px of tracking where the draft is normal.
// The node's own tag is its set level or tag name, else the block's default one, and only then what calibration saw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { baselineSourceFn } from '../lib/fill-resolve-state.mjs';
import { pageBaseline } from '../lib/fill-page.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const RAW = { settings: {}, styles: { typography: { fontSize: '16px' }, elements: { h2: { typography: { letterSpacing: '-0.015em', fontSize: '32px' } }, h4: { typography: { fontSize: '20px' } } } } };
const paint = ( tag ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', 'font-size': '32px', 'letter-spacing': 'normal', _tag: tag } ] ) );
const ask = ( block, attributes, tag ) => {
	const st = { page: ( t ) => pageBaseline( RAW, t ), flat: [ { attributes } ], nodes: [ { index: 0, parent: null, name: block } ], db, fixtures: null };
	return baselineSourceFn( st, st.nodes[ 0 ], { block, elements: { '': paint( tag ) }, settings: {}, discovered: {} }, 'letter-spacing', () => 32 )( '', 1440 );
};

test( 'MUST FAIL before the fix: a heading with its level unset takes the theme h2 style when its fixture was measured as an h4', () => {
	const r = ask( 'sgs/heading', {}, 'H4' );
	assert.equal( r.source + ':' + r.value, 'theme:-0.48px', `baseline ${ JSON.stringify( r ) }` );
} );

test( 'control: a heading with its level set takes that level\'s style whatever the fixture tag', () => {
	assert.equal( ask( 'sgs/heading', { level: 'h4' }, 'H2' ).value, 'normal' );
} );

test( 'control: a block with no level or tag default still takes the tag its calibration saw', () => {
	const r = ask( 'sgs/text', {}, 'H2' );
	assert.equal( r.value, '-0.48px', `baseline ${ JSON.stringify( r ) }` );
} );
