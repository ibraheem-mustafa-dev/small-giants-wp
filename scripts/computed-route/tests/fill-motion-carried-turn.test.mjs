// A turn the draft gives a round ring holding its toggle glyph is the turn of the part holding the glyph
// (lib/fill-motion-carried-turn.mjs). A planted draft modelled on an accordion's toggle: a 36px ring with a 2px border and a
// "+" typed inside, turned by a template value (`rotate({{ f.rot }})`, 0deg closed and 45deg open) on a 300ms springy
// transition, inside a button whose aria-expanded is bound to the same loop item.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { validateMotionWrite } from '../lib/motion-validate.mjs';
import { templateOf } from '../lib/motion-behaviour-settings.mjs';
import { carriedPart, carriedTurn, codeAnswers, turnOf, turnPoses, turnUnseen, boundStateAttrs } from '../lib/fill-motion-carried-turn.mjs';

const db = openDb();
const schema = loadMotionSchema();
const SPRING = 'cubic-bezier(.3,1.6,.5,1)';
const RING = '.sgs-container:nth-of-type(2) > .sgs-accordion-item__header > .sgs-accordion-item__icons';
const CAL = { settings: {
	iconColour: { slot: '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header > .sgs-accordion-item__icons > .sgs-accordion-item__icon-open' },
	iconCircleSize: { slot: '.sgs-container:nth-of-type(1) > .sgs-accordion-item__header > .sgs-accordion-item__icons' },
} };
const RING_STYLE = [ [ 'width', '36px' ], [ 'height', '36px' ], ...[ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '999px' ] ), ...[ 'top', 'right', 'bottom', 'left' ].flatMap( ( s ) => [ [ `border-${ s }-width`, '2px' ], [ `border-${ s }-style`, 'solid' ] ] ), [ 'background-color', 'rgb(255, 250, 240)' ] ];
const answers = ( list ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { v: list.map( ( v ) => ( { t: 'string', v } ) ), n: 4, loop: true } ] ) );
const template = ( { style = RING_STYLE, rot = [ '45deg', '0deg' ], expanded = 'f.open' } = {} ) => ( {
	elements: {
		'Draft/246': { tag: 'button', parentChain: [ 'Draft/245' ], holes: expanded ? [ { id: 'attr:aria-expanded#2', where: 'attr:aria-expanded', path: expanded } ] : [] },
		'Draft/247': { tag: 'span', parent: 'Draft/246', parentChain: [ 'Draft/246', 'Draft/245' ], words: '+', style: { static: style }, holes: [ { id: 'style:transform#0', where: 'style:transform', path: 'f.rot' } ] },
	},
	holeValues: { 'Draft/247': { 'style:transform#0': answers( rot ) } },
} );
const TURN = { id: 'TR-025', mechanism: 'css-transition', status: 'active', element: { dc: 'Draft', template_tpl_id: '247' }, trigger: { type: 'state', detail: 'state-bound inline value ({{ }})' }, properties: [ { property: 'transform', from: 'rotate({{ f.rot }})', to: null } ], duration_ms: 300, delay_ms: 0, easing: SPRING };
const NODES = [ { index: 0, name: 'sgs/accordion', targets: [ { id: '0:ring', slot: RING, finder: { tpl: 'Root/247#1' } } ] } ];
const reads = ( rest = 'rotate(0deg)' ) => ( { declared: { 1440: { '0:ring': { transform: rest } } }, widths: { 1440: { '0:ring': { styles: {} } } } } );
const raw = { settings: { custom: { duration: { medium: '300ms' } } } };
const run = ( { records = [ TURN ], tpl = template(), rd = reads(), cal = CAL } = {} ) => {
	const flat = [ { name: 'sgs/accordion', attributes: {}, ref: 'r0' } ];
	const out = motionWrites( { nodes: NODES, flat, refOf: ( x ) => x.ref, records, mdb: motionDb( db ), db, schema, rawSnapshot: raw, rootComponent: 'Draft', template: tpl, reads: rd, calFor: () => cal } );
	return { out, motion: flat[ 0 ].attributes.sgsMotion };
};

test( 'MUST FAIL: a round ring\'s state turn is the turning icon\'s expanded entrance with the draft\'s angle, duration and easing', () => {
	const { out, motion } = run();
	const base = motion?.elements?.[ 'turning-icon' ]?.entrance?.base;
	assert.ok( base, JSON.stringify( out.unmapped.filter( ( u ) => 'TR-025' === u.value ) ) );
	assert.deepEqual( [ base.trigger, base.state ], [ 'state', 'expanded' ] );
	assert.equal( base.values.to.rotate, 45 );
	assert.equal( base.values.from?.rotate ?? 0, 0 );
	assert.equal( base.values.duration, 'token:duration.medium', '300ms is the client\'s medium duration' );
	assert.equal( base.values.easing, SPRING );
	assert.deepEqual( base.close, { to: { rotate: 0 }, closeDuration: 'token:duration.medium', closeEasing: SPRING }, 'the transition plays back to rest on the same timing when the item closes' );
	assert.equal( validateMotionWrite( motion, schema ).valid, true );
	assert.equal( out.unmapped.filter( ( u ) => 'TR-025' === u.value ).length, 0 );
	assert.ok( out.notes.some( ( n ) => /36px circle, so the turn is the turn of what it holds, the turning-icon part, on the state its aria-expanded names/.test( n.text ) ) );
} );

test( 'MUST FAIL: a draft resting at the turned pose turns back on open (from 45 to 0)', () => {
	const { motion } = run( { rd: reads( 'matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)' ) } );
	const v = motion.elements[ 'turning-icon' ].entrance.base.values;
	assert.equal( v.from.rotate, 45 );
	assert.equal( v.to?.rotate ?? 0, 0 );
} );

test( 'negative controls: a turn that would show stays a named row', () => {
	const square = RING_STYLE.map( ( [ k, v ] ) => [ k, /radius/.test( k ) ? '4px' : v ] );
	for ( const [ label, opts, why ] of [
		[ 'a square box', { tpl: template( { style: square } ) }, /corners under half its size/ ],
		[ 'a shadowed circle', { tpl: template( { style: [ ...RING_STYLE, [ 'box-shadow', 'rgb(0, 0, 0) 4px 4px 0px 0px' ] ] } ) }, /casts a shadow/ ],
		[ 'a resting read that is neither answer', { rd: reads( 'rotate(10deg)' ) }, /neither of the bound answers/ ],
		[ 'three answers', { tpl: template( { rot: [ '45deg', '0deg', '90deg' ] } ) }, /same two answers/ ],
		[ 'no part holding the ring\'s content', { cal: { settings: {} } }, /no declared motion part holds/ ],
	] ) {
		const { out, motion } = run( opts );
		assert.equal( motion?.elements?.[ 'turning-icon' ], undefined, label );
		assert.ok( out.unmapped.some( ( u ) => 'TR-025' === u.value && why.test( u.reason ) ), `${ label }: ${ JSON.stringify( out.unmapped.filter( ( u ) => 'TR-025' === u.value ) ) }` );
	}
	// A translate on the ring is no turn: it is left as before.
	const slide = { ...TURN, properties: [ { ...TURN.properties[ 0 ], from: 'translateX(0px)', to: 'translateX(4px)', formula: null } ] };
	const { motion } = run( { records: [ slide ] } );
	assert.equal( motion?.elements?.[ 'turning-icon' ], undefined );
} );

test( 'MUST FAIL: the state comes from a vocabulary attribute bound to the same loop item; another item\'s binding names none', () => {
	const rows = [ { token: '[aria-expanded="true"]', state: 'open' } ];
	assert.deepEqual( boundStateAttrs( 'Draft/247', template(), 'f', rows ), [ 'aria-expanded' ] );
	assert.deepEqual( boundStateAttrs( 'Draft/247', template( { expanded: 'menu.open' } ), 'f', rows ), [] );
	assert.deepEqual( boundStateAttrs( 'Draft/247', template(), 'f', [] ), [], 'an attribute the vocabulary does not list names no state' );
} );

test( 'MUST FAIL: the helpers read turns, round boxes, poses and the carried part', () => {
	assert.deepEqual( [ turnOf( 'none' ), turnOf( 'rotate(45deg)' ), turnOf( 'rotate(0.125turn)' ), turnOf( 'matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)' ), turnOf( 'matrix(1, 0, 0, 1, 4, 0)' ), turnOf( 'scale(2)' ) ], [ 0, 45, 45, 45, null, null ] );
	assert.equal( turnUnseen( { style: { static: RING_STYLE } } ).unseen, true );
	assert.equal( turnUnseen( { style: { static: [ [ 'width', '20px' ], [ 'height', '30px' ] ] } } ).unseen, true, 'a box that paints nothing' );
	assert.equal( turnUnseen( { style: { static: [ ...RING_STYLE.filter( ( [ k ] ) => 'height' !== k ), [ 'height', '30px' ] ] } } ).unseen, false, 'a painted oval' );
	const p = TURN.properties[ 0 ];
	const el = template().elements[ 'Draft/247' ];
	assert.deepEqual( turnPoses( p, { element: el, holeValues: template().holeValues[ 'Draft/247' ], rest: 'none' } ), { from: 'rotate(0deg)', to: 'rotate(45deg)' } );
	const handoffShape = { property: 'transform', from: null, to: null, formula: 'state-bound: rotate({{ f.rot }}) (resolved in renderVals())' };
	assert.deepEqual( turnPoses( handoffShape, { element: el, holeValues: template().holeValues[ 'Draft/247' ], rest: 'none' } ), { from: 'rotate(0deg)', to: 'rotate(45deg)' }, 'the formula shape of the handoff record' );
	assert.ok( turnPoses( { ...handoffShape, formula: null }, { element: el, holeValues: template().holeValues[ 'Draft/247' ], rest: 'none' } ).refused );
	assert.deepEqual( turnPoses( { ...p, from: 'rotate(0deg)', to: 'rotate(180deg)' }, { element: el } ), { from: 'rotate(0deg)', to: 'rotate(180deg)' } );
	const targets = [ { target: 'turning-icon', cssElement: '.sgs-accordion-item__icon-open--rotates', kind: 'part' }, { target: 'answer', cssElement: '.sgs-accordion-item__content', kind: 'part' } ];
	assert.equal( carriedPart( RING, targets, CAL ), 'turning-icon' );
	assert.equal( carriedPart( '.sgs-accordion-item__header', targets, CAL ), null, 'the glyph sits in the ring, not straight in the header' );
	assert.equal( carriedPart( RING, [ ...targets, { target: 'other', cssElement: '.sgs-accordion-item__icon-open--other', kind: 'part' } ], CAL ), null, 'two candidate parts name none' );
} );

test( 'MUST FAIL: the fact record\'s answers per hole reach the template the motion pass reads', () => {
	const facts = { elements: { 'Draft/247': { template: { tag: 'span' }, logic: { holes: { 'style:transform#0': answers( [ '45deg', '0deg' ] ) } } }, 'Draft/246': { template: { tag: 'button' } } } };
	const t = templateOf( facts );
	assert.deepEqual( t.holeValues, { 'Draft/247': { 'style:transform#0': answers( [ '45deg', '0deg' ] ) } } );
	assert.deepEqual( t.elements[ 'Draft/246' ], { tag: 'button' } );
} );

test( 'MUST FAIL: a list drawn only in a surface\'s state gives the answers that state records', () => {
	const none = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { v: [], n: 0, loop: true, at: [] } ] ) );
	const facts = { elements: { 'Draft/247': { template: {}, logic: { holes: { 'style:transform#0': none }, holesByState: { 'S-1:default': { 'style:transform#0': answers( [ '0' ] ) } } } } } };
	assert.deepEqual( templateOf( facts ).holeValues[ 'Draft/247' ][ 'style:transform#0' ][ 1440 ], answers( [ '0' ] )[ 1440 ] );
} );

test( 'MUST FAIL: the ring read at the glyph\'s own slot gives its turn to the part that is that element', () => {
	const slot = `${ RING } > .sgs-accordion-item__icon-open`;
	const flat = [ { name: 'sgs/accordion', attributes: {}, ref: 'r0' } ];
	const nodes = [ { index: 0, name: 'sgs/accordion', targets: [ { id: '0:ring', slot, finder: { tpl: 'Root/247#1' } } ] } ];
	const out = motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [ TURN ], mdb: motionDb( db ), db, schema, rawSnapshot: raw, rootComponent: 'Draft', template: template(), reads: reads(), calFor: () => CAL } );
	assert.equal( flat[ 0 ].attributes.sgsMotion?.elements?.[ 'turning-icon' ]?.entrance?.base?.values?.to?.rotate, 45, JSON.stringify( out.unmapped.filter( ( u ) => 'TR-025' === u.value ) ) );
} );

// A draft whose list shows nothing open at rest, so the fact record holds the closed answer alone.
const DRAFT = `<!DOCTYPE html>
<html><head></head><body><x-dc>
<sc-for list="{{ rows }}" as="a"><button aria-expanded="{{ a.open }}"><span style="transition:transform .3s;transform: {{ a.rot }}">+</span></button></sc-for>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
	state = { open: {} };
	renderVals() {
		const S = this.state;
		const rows = [ 'a', 'b' ].map( ( t, i ) => ( { open: !! S.open[ i ], rot: S.open[ i ] ? 'rotate(45deg)' : 'none' } ) );
		return { rows };
	}
}
</script></body></html>
`;

test( 'MUST FAIL: with nothing open at rest, the draft\'s code names the open turn', () => {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'turn-' ) );
	fs.writeFileSync( path.join( folder, 'Draft.dc.html' ), DRAFT );
	const sources = { files: { 'Draft.dc.html': crypto.createHash( 'sha256' ).update( DRAFT ).digest( 'hex' ) } };
	const element = { component: 'Draft', membership: { scFor: [ { list: '{{ rows }}', as: 'a' } ] }, holes: [ { id: 'style:transform#0', where: 'style:transform', path: 'a.rot' } ] };
	const code = ( p ) => codeAnswers( { folder, sources }, element, p );
	assert.deepEqual( [ ...code( 'a.rot' ) ].sort(), [ 'none', 'rotate(45deg)' ] );
	const holeValues = { 'style:transform#0': answers( [ 'none' ] ) };
	const pose = { property: 'transform', from: '{{ a.rot }}', to: 'state-bound: a.rot' };
	assert.deepEqual( turnPoses( pose, { element, holeValues, rest: 'none', code } ), { from: 'none', to: 'rotate(45deg)' } );
	// A number the template completes (`rotate({{ a.deg }}deg)`, `deg: open ? 45 : 0`) is an answer too.
	const spun = DRAFT.replace( "rot: S.open[ i ] ? 'rotate(45deg)' : 'none'", 'rot: S.open[ i ] ? 45 : 0' );
	fs.writeFileSync( path.join( folder, 'Draft.dc.html' ), spun );
	const numbers = { files: { 'Draft.dc.html': crypto.createHash( 'sha256' ).update( spun ).digest( 'hex' ) } };
	assert.deepEqual( [ ...codeAnswers( { folder, sources: numbers }, element, 'a.rot' ) ].sort(), [ '0', '45' ] );
	// Without the code, or where the code holds no second answer of the read one, the turn stays a named row.
	assert.ok( turnPoses( pose, { element, holeValues, rest: 'none' } ).refused );
	for ( const other of [ [ 'rotate(45deg)', 'rotate(90deg)' ], [ 'none', 'rotate(45deg)', 'rotate(90deg)' ], [ 'none' ] ] ) {
		assert.ok( turnPoses( pose, { element, holeValues, rest: 'none', code: () => other } ).refused, other.join( ', ' ) );
	}
} );

test( 'MUST FAIL: a turn whose record also repaints the ring is carried, and only the turn', () => {
	const paint = ( property ) => ( { property, from: '{{ f.ringBg }}', to: null } );
	const { motion } = run( { records: [ { ...TURN, properties: [ ...TURN.properties, paint( 'background' ), paint( 'border-color' ) ] } ] } );
	assert.equal( motion?.elements?.[ 'turning-icon' ]?.entrance?.base?.values?.to?.rotate, 45 );
	// A record that also resizes or shadows the ring moves more than the turn and its colours.
	for ( const other of [ 'width', 'box-shadow' ] ) {
		assert.equal( run( { records: [ { ...TURN, properties: [ ...TURN.properties, paint( other ) ] } ] } ).motion?.elements?.[ 'turning-icon' ], undefined, other );
	}
} );

test( 'MUST FAIL: a disclosure draft that states no aria-expanded opens on the item\'s own click', () => {
	const tpl = template( { expanded: 'menu.open' } );
	tpl.elements[ 'Draft/246' ] = { ...( tpl.elements[ 'Draft/246' ] || {} ), events: [ { name: 'onClick', expr: 'f.toggle' } ] };
	tpl.elements[ 'Draft/247' ].parentChain = [ 'Draft/246' ];
	const call = ( disclosure ) => carriedTurn( TURN, { key: 'Draft/247', slot: RING, targets: motionDb( db ).targetsOf( 'sgs/accordion' ), cal: CAL, template: tpl, reads: reads(), targetId: '0:ring', rows: [ { token: '[aria-expanded="true"]', state: 'open' } ], disclosure } );
	assert.deepEqual( call( true ).record.trigger.state_keys, [ 'aria-expanded' ] );
	assert.deepEqual( call( false ).record.trigger.state_keys, [], 'a block that opens nothing keeps the record unstated' );
	tpl.elements[ 'Draft/246' ].events = [ { name: 'onClick', expr: 'menu.toggle' } ];
	assert.deepEqual( call( true ).record.trigger.state_keys, [], 'another item\'s click names no state' );
} );
