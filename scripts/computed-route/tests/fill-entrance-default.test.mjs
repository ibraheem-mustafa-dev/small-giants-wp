// A Fill scroll entrance carries the draft's start line, and one the site reveal default already gives is not saved
// (lib/fill-entrance-default.mjs). Run: node --test scripts/computed-route/tests/fill-entrance-default.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropDefaultEntrances, startLine, startLineOf } from '../lib/fill-entrance-default.mjs';

const EASE = 'cubic-bezier(0.16, 0.84, 0.32, 1)';
const HEADING = { from: { opacity: 0, translateY: '22px', blur: '6px' }, duration: 850, easing: EASE };
const ITEM = { from: { opacity: 0, translateY: '40px', scale: 0.96 }, duration: 800, easing: EASE };
const raw = { settings: { custom: { entrance: { duration: '800ms', easing: EASE, start: 4, staggerStep: 80, staggerCap: 560, staggerEvery: 8, reveal: { heading: HEADING, item: ITEM } } } } };

const layer = ( rule, extra = {} ) => ( { trigger: 'scroll', values: { from: { ...rule.from }, duration: rule.duration, easing: rule.easing, start: 4, ...extra } } );
const moves = ( base ) => ( { v: 1, elements: { root: { entrance: { base } } } } );
let n = 0;
const block = ( name, attributes = {}, innerBlocks = [] ) => ( { ref: `n${ ++n }`, name, attributes, innerBlocks } );
const heading = ( extra ) => block( 'sgs/heading', { level: 'h2', sgsMotion: moves( layer( HEADING, extra ) ) } );
const card = ( extra ) => block( 'sgs/container', { sgsMotion: moves( layer( ITEM, extra ) ) } );
const run = ( tree, content = true ) => {
	const writes = [];
	const walk = ( list ) => list.forEach( ( b ) => {
		b.attributes.sgsMotion && writes.push( { node: b.ref, attr: 'sgsMotion', after: structuredClone( b.attributes.sgsMotion ) } );
		walk( b.innerBlocks );
	} );
	walk( tree );
	return dropDefaultEntrances( { tree, writes, rawSnapshot: raw, content, defaultsOf: () => ( {} ), refOf: ( b ) => b.ref } );
};
const page = () => {
	const first = heading();
	const title = heading();
	const lead = block( 'sgs/text', { sgsMotion: moves( layer( HEADING ) ) } );
	const cards = [ card(), card( { delay: 80 } ), card( { delay: 400 } ), card( { delay: 240, start: 6 } ) ];
	const slow = heading( { duration: 900 } );
	const main = block( 'sgs/container', { tagName: 'main' }, [
		block( 'sgs/container', {}, [ first ] ),
		block( 'sgs/container', {}, [ title, lead, block( 'sgs/container', { layout: 'grid' }, cards ), slow ] ),
	] );
	return { tree: [ main ], first, title, lead, cards, slow };
};

test( 'an entrance the site default gives the same block is not saved', () => {
	const p = page();
	const { writes, notes } = run( p.tree );
	const gone = [ p.title, p.lead, p.cards[ 0 ], p.cards[ 1 ] ];
	assert.deepEqual( gone.map( ( b ) => b.attributes.sgsMotion ), [ undefined, undefined, undefined, undefined ] );
	assert.equal( notes.length, 4 );
	assert.ok( gone.every( ( b ) => ! writes.some( ( w ) => w.node === b.ref ) ) );
} );

test( 'it stays where the default would not give it', () => {
	const p = page();
	run( p.tree );
	// The first section, a delay the child's place does not give, another start line and another duration.
	assert.ok( [ p.first, p.cards[ 2 ], p.cards[ 3 ], p.slow ].every( ( b ) => b.attributes.sgsMotion ) );
	const header = heading();
	run( [ block( 'sgs/container', {}, [] ), block( 'sgs/site-header', {}, [ header ] ) ] );
	assert.ok( header.attributes.sgsMotion );
	const part = page();
	run( part.tree, false );
	assert.ok( part.title.attributes.sgsMotion );
} );

test( 'a layer the entrance shares its block with stays', () => {
	const p = page();
	p.title.attributes.sgsMotion.elements.root.hover = { state: { values: { scale: 1.02 } } };
	const { writes } = run( p.tree );
	assert.deepEqual( Object.keys( p.title.attributes.sgsMotion.elements.root ), [ 'hover' ] );
	assert.deepEqual( Object.keys( writes.find( ( w ) => w.node === p.title.ref ).after.elements.root ), [ 'hover' ] );
} );

test( 'the start line is read from the observer in either form, and from the elements own records', () => {
	assert.equal( startLine( 'IntersectionObserver, rootMargin 0px 0px -4% 0px' ), 4 );
	assert.equal( startLine( "new IntersectionObserver(cb, { rootMargin:'0px 0px -6% 0px' })" ), 6 );
	assert.equal( startLine( 'IntersectionObserver callback' ), null );
	const seen = ( margin, reach = 'self' ) => ( { effects: [ { reach, trigger: { type: 'scroll-into-view', detail: `rootMargin 0px 0px -${ margin }% 0px` } } ] } );
	const facts = { elements: { 'Home/3': seen( 4 ), 'Home/4': seen( 4 ), 'Home/5': seen( 6 ), 'Home/6': seen( 8, 'descendant' ) } };
	assert.equal( startLineOf( facts, [ 'Home/3', 'Home/4' ] ), 4 );
	assert.equal( startLineOf( facts, [ 'Home/3', 'Home/5' ] ), null, 'two different lines give none' );
	assert.equal( startLineOf( facts, [ 'Home/6' ] ), null, "a line a descendant states is not this element's" );
} );
