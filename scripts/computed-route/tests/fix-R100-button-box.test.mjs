// R100 (IN-079), the dot button's box: the block draws each dot as a ::before inside a 44px tap button, and its dot button size
// setting (dotButtonSize, the carousel dots kit's `buttonBox` row) is the place a draft's dot box lands. The framework's record
// places that setting at the button's own slot (the dot's slot with the pseudo-element left off), and controlSlots reads that slot
// at the draft's dot (tests/fix-R100.test.mjs), so Fill writes the draft's dot box into the setting. Inputs: Mama's real
// sgs/testimonial-slider record and rules.slider.controlSlots from data/skeleton-decisions.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCalibration } from '../lib/cache.mjs';
import { controlSlots } from '../lib/skeleton-current-slide.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const CFG = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) ).rules.slider.controlSlots;
const real = loadCalibration( FIXTURE_RECORDS, 'sgs/testimonial-slider', 'mamas-munches-redesign' );

const loop = [ { kind: 'sc-for' } ];
const dot = ( key, style ) => ( { key, tag: 'button', parentKey: 'row', membership: loop, attrs: { style } } );
const kids = { e: [ { key: 'row' } ], row: [ dot( 'Root/9#0', 'width:28px;background:#D8CA50' ), dot( 'Root/9#1', 'width:8px;background:#ccc' ), dot( 'Root/9#2', 'width:8px;background:#ccc' ) ] };
const m = { kids: ( x ) => kids[ x.key ] || [], isPart: () => false, byKey: { row: { key: 'row' } } };
const read = ( settings ) => controlSlots( { cfg: CFG, e: { key: 'e' }, card: { key: 'card' }, m, finder: ( x ) => ( { tpl: x.key } ), settings } );

test( 'R100 button box: the record holds a dot button size setting placed at the dot button itself (width and height), not at its ::before', () => {
	const box = real.settings.dotButtonSize;
	assert.ok( box, 'the record places dotButtonSize' );
	assert.equal( box.property, 'width' );
	assert.ok( box.effects.some( ( e ) => e.endsWith( '|height' ) ), 'it sets the height too' );
	assert.match( box.slot, /__dot:nth-of-type\(1\)$/ );
	assert.ok( ! box.slots.some( ( s ) => /::before$/.test( s ) ), 'no slot is the painted dot' );
	assert.ok( real.settings.dotSize.slots.every( ( s ) => /::before$/.test( s ) ), 'control: the painted dot size is still the ::before' );
} );

test( 'R100 button box: the setting\'s slot is read at the draft dot, so Fill reads the draft\'s dot box into it (MUST FAIL when the button\'s own slot is not read)', () => {
	const out = read( real.settings );
	const box = real.settings.dotButtonSize;
	assert.ok( out.slots[ box.slot ]?.js, `the setting's slot ${ box.slot } has a draft dot finder, got ${ Object.keys( out.slots ).join( ' | ' ) }` );
	const painted = Object.keys( out.slots ).filter( ( k ) => k !== box.slot && /::before$/.test( k ) );
	assert.ok( painted.some( ( k ) => JSON.stringify( out.slots[ k ] ) === JSON.stringify( out.slots[ box.slot ] ) ), 'the same draft dot as its resting painted layer (IN-079: not the wider current dot)' );
	assert.ok( ! out.states[ box.slot ], 'read at the resting dot, in no state' );
} );

test( 'R100 button box negative control: without the setting the button slot is not one a setting places, and the painted dot is read as before', () => {
	const { dotButtonSize, ...without } = real.settings;
	assert.ok( ! Object.values( without ).some( ( s ) => ( s.slots || [ s.slot ] ).includes( dotButtonSize.slot ) ), 'no other setting places the button slot' );
	const out = read( without );
	assert.ok( Object.keys( out.slots ).some( ( s ) => /::before$/.test( s ) ), 'the painted-dot slots are read' );
} );
