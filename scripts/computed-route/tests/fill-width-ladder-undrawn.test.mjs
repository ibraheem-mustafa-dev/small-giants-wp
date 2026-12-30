// A width the draft does not draw an element at says nothing: it never replaces the value another element gave that device
// (a pinned timeline's cards are drawn on desktop, its swipe cards on a phone and a tablet).
import test from 'node:test';
import assert from 'node:assert/strict';
import { widthLadderWrites } from '../lib/fill-width-ladder.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/strip', title: 'Strip', category: 'sgs', type: 'dynamic' }, { slug: 'sgs/box', title: 'Box', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ { block_slug: 'sgs/strip', attr_name: 'stripBasis', attr_type: 'object', css_property: 'flex-basis', css_element: 'wrapper', tier_shape: 'tier_object', is_responsive: 1, role: 'layout' },
		{ block_slug: 'sgs/box', attr_name: 'padding', attr_type: 'object', css_property: 'padding', css_element: 'wrapper', tier_shape: 'tier_object', is_responsive: 1, role: 'layout' } ],
} ) );
const resolver = () => ( { status: 'gap', gap: 'shape', detail: 'cannot be held' } );
// One strip whose second card is drawn at `shown`; the first card's widths are saved already in `saved`.
const run = ( { shown, saved, value = '72vw', earlier = [] } ) => {
	const node = { name: 'sgs/strip', attributes: saved ? { stripBasis: saved } : {}, ref: 'n0' };
	const target = { id: '0:.s__card:nth-of-type(2)', index: 0, slot: '.s__card:nth-of-type(2)', finder: 'y' };
	const nodes = [ { index: 0, name: node.name, parent: null, node, children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' }, target ] } ];
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 300, h: 40 }, styles: {} }, [ target.id ]: shown.includes( w ) ? { rect: { x: 0, y: 0, w: 90, h: 40 }, styles: { 'flex-basis': value } } : { missing: true } } ] ) );
	const calFor = () => ( { settings: { stripBasis: { slot: '.s__card', slots: [ '.s__card:nth-of-type(1)', '.s__card:nth-of-type(2)' ], props: [ 'flex-basis' ], effects: [ 'flex-basis' ] } }, elements: { [ target.slot ]: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { 'flex-basis': '900px' } ] ) ) } } );
	widthLadderWrites( { nodes, flat: [ node ], refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped: [ { node: 'n0', block: 'sgs/strip', slot: target.slot, property: 'flex-basis', value, state: null, reason: `shape: ${ value } cannot be held` } ], calFor, scope: 'page', resolver, earlier, date: '2026-12-29' } );
	return node.attributes.stripBasis;
};
const swipe = { mobile: '84%', tablet: '56%', desktop: '72vw' };

test( 'MUST FAIL: a card drawn on desktop only leaves the phone and tablet widths another card gave', () => {
	assert.deepEqual( run( { shown: [ 1440 ], saved: { ...swipe } } ), swipe );
} );

test( 'second case: a card drawn on phones only leaves the tablet and desktop widths', () => {
	assert.deepEqual( run( { shown: [ 375 ], saved: { tablet: '56%', desktop: '72vw' }, value: '84%' } ), { mobile: '84%', tablet: '56%', desktop: '72vw' } );
} );

test( 'the opposite: a card drawn at every width keeps its own say at each', () => {
	assert.deepEqual( run( { shown: [ 375, 768, 1440 ], saved: { ...swipe }, value: '50%' } ), { mobile: '50%', tablet: '50%', desktop: '50%' } );
} );

// A box's padding is saved one side at a time into one setting: the side saved first is the box's own, so the others follow it.
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const sideResolver = ( { prop, draft } ) => {
	const widest = Math.max( ...Object.keys( draft ).map( Number ) );
	return { status: 'written', writes: [ { attr: 'padding', value: { [ TIER[ widest ] ]: { [ prop.replace( 'padding-', '' ) ]: draft[ widest ] } }, merge: 'deep' } ], included: draft };
};
// A box drawn at 375 and 768 only, its `sides` still to be saved; `saved` and `earlier`: what this Fill saved before the pass, and its writes.
const padded = ( { sides = SIDES, saved, earlier = [] } = {} ) => {
	const node = { name: 'sgs/box', attributes: saved ? { padding: saved } : {}, ref: 'n0' };
	const nodes = [ { index: 0, name: node.name, parent: null, node, children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] } ];
	const styles = Object.fromEntries( SIDES.map( ( s ) => [ `padding-${ s }`, '22px' ] ) );
	const widths = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { '0:': 1440 === w ? { missing: true } : { rect: { x: 0, y: 0, w: 300, h: 40 }, styles } } ] ) );
	const unmapped = sides.map( ( s ) => ( { node: 'n0', block: 'sgs/box', slot: '', property: `padding-${ s }`, value: '22px', state: null, reason: 'shape: 22px cannot be held' } ) );
	widthLadderWrites( { nodes, flat: [ node ], refOf: ( n ) => n.ref, reads: { widths, sweep: {} }, db, unmapped, scope: 'page', resolver: sideResolver, earlier, date: '2026-12-29' } );
	return node.attributes.padding;
};

test( 'the four sides of one box go under the same device', () => {
	assert.deepEqual( padded(), { desktop: { top: '22px', right: '22px', bottom: '22px', left: '22px' } } );
} );

test( 'a side an earlier step of this Fill gave the same box does not turn the others away', () => {
	const earlier = [ { index: 0, slot: '', attr: 'padding', widths: [ 1440, 768, 375 ] } ];
	assert.deepEqual( padded( { sides: [ 'right', 'left' ], saved: { desktop: { top: '22px' } }, earlier } ), { desktop: { top: '22px', right: '22px', left: '22px' } } );
} );

test( 'the opposite: a value another element gave, whether its write is known or not, still keeps its device', () => {
	const other = [ { index: 0, slot: '.s__card:nth-of-type(1)', attr: 'stripBasis', widths: [ 1440, 768, 375 ] } ];
	assert.deepEqual( run( { shown: [ 1440 ], saved: { ...swipe }, earlier: other } ), swipe );
	assert.deepEqual( padded( { sides: [ 'right' ], saved: { desktop: { top: '9px' } } } ), { desktop: { top: '9px' }, tablet: { right: '22px' } } );
} );
