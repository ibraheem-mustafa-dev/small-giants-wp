// A tier at a width the opened surface did not render at is dropped from the node and the write (lib/fill-unrendered-tiers.mjs), so it
// inherits: a mega panel's picture is not hidden and its number column not set to auto in the drawer's widths. Tests marked MUST FAIL fail
// before the pass; each carries its negative control. Mutation list: tests/fill-unrendered-tiers.mutations.json.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dropUnrendered } from '../lib/fill-unrendered-tiers.mjs';

const PANEL = { 375: { ok: false }, 768: { ok: false }, 1024: { ok: true }, 1440: { ok: true } };
const IMAGE = { kind: 'image', url: 'a.jpg' };
const setup = () => {
	const flat = [ { attributes: { source: { desktop: { ...IMAGE }, tablet: { kind: 'none' } } } }, { attributes: { sgsChildWidth: { desktop: '18px', tablet: 'auto', mobile: 'auto' }, gap: '12px' } } ];
	const writes = [
		{ node: 'n0', index: 0, attr: 'source', after: { desktop: { ...IMAGE }, tablet: { kind: 'none' } } },
		{ node: 'n1', index: 1, attr: 'sgsChildWidth', after: { desktop: '18px', tablet: 'auto', mobile: 'auto' } },
		{ node: 'n1', index: 1, attr: 'gap', after: '12px' },
	];
	return { flat, writes };
};

test( 'MUST FAIL: a tier at a width the surface did not render at leaves the node and the write; desktop stays', () => {
	const { flat, writes } = setup();
	const r = dropUnrendered( { rendered: PANEL, writes, flat } );
	assert.deepEqual( flat[ 0 ].attributes.source, { desktop: IMAGE } );
	assert.deepEqual( flat[ 1 ].attributes.sgsChildWidth, { desktop: '18px' } );
	assert.deepEqual( writes[ 1 ].after, { desktop: '18px' } );
	assert.deepEqual( r.dropped, [ { node: 'n0', attr: 'source', tiers: [ 'tablet' ] }, { node: 'n1', attr: 'sgsChildWidth', tiers: [ 'tablet', 'mobile' ] } ] );
	assert.equal( flat[ 1 ].attributes.gap, '12px', 'a flat value is no tier' );
	assert.match( r.notes[ 0 ], /n0 source tablet, n1 sgsChildWidth tablet\+mobile/ );
} );

test( 'NEGATIVE: a width the surface rendered at, a surface read at every width, no opener, or a desktop width not rendered keeps every tier', () => {
	for ( const rendered of [ { ...PANEL, 768: { ok: true }, 375: { ok: true } }, {}, { 375: { ok: false }, 768: { ok: false }, 1440: { ok: false } } ] ) {
		const { flat, writes } = setup();
		assert.deepEqual( dropUnrendered( { rendered, writes, flat } ).dropped, [] );
		assert.deepEqual( flat[ 1 ].attributes.sgsChildWidth, { desktop: '18px', tablet: 'auto', mobile: 'auto' } );
	}
	const { flat, writes } = setup();
	dropUnrendered( { rendered: { ...PANEL, 375: { ok: true } }, writes, flat } );
	assert.deepEqual( flat[ 1 ].attributes.sgsChildWidth, { desktop: '18px', mobile: 'auto' }, 'only the unrendered width goes' );
	const list = { flat: [ { attributes: { items: [ { tablet: 1 } ] } } ], writes: [ { node: 'n', index: 0, attr: 'items', after: [ { tablet: 1 } ] } ] };
	assert.deepEqual( dropUnrendered( { rendered: PANEL, ...list } ).dropped, [], 'a list is no tier object' );
} );

test( 'NEGATIVE: a width the opener never judged keeps its tier, a desktop width with no verdict drops nothing, and only a value keyed by devices is a tier', () => {
	const a = setup();
	dropUnrendered( { rendered: { 375: { ok: false }, 1440: { ok: true } }, ...a } );
	assert.deepEqual( a.flat[ 1 ].attributes.sgsChildWidth, { desktop: '18px', tablet: 'auto' }, 'no verdict at 768: the tablet tier stays' );
	const b = setup();
	assert.deepEqual( dropUnrendered( { rendered: { 375: { ok: false }, 768: { ok: false } }, ...b } ).dropped, [], 'the desktop width was never judged rendered' );
	const c = setup();
	assert.deepEqual( dropUnrendered( { rendered: { ...PANEL, 768: { reached: 0 } }, ...c } ).dropped.find( ( d ) => 'sgsChildWidth' === d.attr ).tiers, [ 'tablet', 'mobile' ], 'a verdict without ok is not rendered' );
	const mixed = { flat: [ { attributes: { motion: { v: 1, tablet: 'x' }, padding: { mobile: { right: '80px' } } } } ], writes: [ { node: 'n', index: 0, attr: 'motion', after: { v: 1, tablet: 'x' } }, { node: 'n', index: 0, attr: 'padding', after: { mobile: { right: '80px' } } } ] };
	assert.deepEqual( dropUnrendered( { rendered: PANEL, ...mixed } ).dropped, [ { node: 'n', attr: 'padding', tiers: [ 'mobile' ] } ], 'an object with other keys is no tier object; a mobile-only one is' );
} );
