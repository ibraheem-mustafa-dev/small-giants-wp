// A part-look value goes to the one reader that read it, node by node, and none is dropped in silence (lib/fill-part-look-modes.mjs):
// a calibrated setting is Fill's own pairing's only on a node where a finder read an element it paints (`slots`), so part-look writes
// the buy box's photo frame, and every look of the order's items and the basket's gift box, which Fill read nothing of. Turns red under
// tests/fill-part-look-unread.mutations.json (from scripts/computed-route: node tools/mutate.mjs . tests/fill-part-look-unread.mutations.json
// tests/fill-part-look-unread.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { answersOf, lostMessage, modeWrites, pairedByFill, unansweredByFill } from '../lib/fill-part-look-modes.mjs';
import { fillReport } from '../lib/fill-report.mjs';

const look = ( attr, value, part, property, extra = {} ) => ( { attr, value, part, property, draft: { 1440: value }, defaultNotRead: true, ...extra } );
const CAL = { settings: { mainBorderColour: { slot: '.frame', property: 'border-color' }, titleFontSize: { slot: '.title', property: 'font-size' }, pickerGap: { slots: [ '.box:nth-of-type(2)', '.row' ], property: 'gap' } } };
const wanted = [ { surface: 'product', block: 'sgs/buybox', cross: false } ];
const run = ( { writes, recs = [ 0 ], attrs = {}, readSlots = {}, ...over } ) => {
	const nodes = recs.map( ( index ) => ( { index, name: 'sgs/buybox', node: {} } ) );
	const flat = recs.map( ( i ) => ( { name: 'sgs/buybox', attributes: { ...( attrs[ i ] || {} ) } } ) );
	const out = modeWrites( { results: { product: { block: 'sgs/buybox', build: { writes, gaps: [] } } }, wanted, nodes, flat, refOf: ( n ) => `cr-ref-${ flat.indexOf( n ) }`, attrExists: () => true, pairedByFill: ( block, w, rec ) => pairedByFill( block, CAL, w, readSlots[ rec.index ] ), ...over } );
	return { out, flat };
};
const keptOf = ( out ) => out.kept.map( ( k ) => `${ k.node } ${ k.setting } ${ k.reason } holds ${ k.holds }` );

test( 'MUST FAIL: pairedByFill is true only for a calibrated setting whose element Fill read on the node', () => {
	const is = ( attr, slots, extra = {} ) => pairedByFill( 'sgs/buybox', CAL, { attr, ...extra }, slots );
	assert.equal( is( 'titleFontSize', [ '', '.title' ] ), true, 'read by Fill: Fill\'s own pairing\'s' );
	assert.equal( is( 'mainBorderColour', [ '', '.title' ] ), false, 'a part no finder read: part-look is the only reader' );
	assert.equal( is( 'mainBorderColourUnit', [ '.title' ], { companionOf: 'mainBorderColour' } ), false, 'and so is its companion' );
	assert.equal( is( 'titleFontSizeUnit', [ '.title' ], { companionOf: 'titleFontSize' } ), true, 'a companion follows its setting' );
	assert.equal( is( 'pickerGap', [ '.box' ] ), true, 'any of the setting\'s elements, whichever copy' );
	assert.equal( is( 'titleFontSize', [] ), false, 'a node Fill read nothing of' );
	assert.equal( is( 'titleFontSize' ), false, 'a node Fill never reached' );
	assert.equal( is( 'noEntry', [ '' ] ), false );
	assert.equal( pairedByFill( 'woocommerce/cart', CAL, { attr: 'titleFontSize' }, [ '.title' ] ), false, 'a WooCommerce host is never Fill\'s' );
} );

// The header basket's badge position (Mama's desktop pill): Fill's computed read has no `position`, so the setting was left to a reader that said nothing.
test( 'MUST FAIL: a setting of a property Fill reads only where the draft declares it is Fill\'s only where it answered', () => {
	const cal = { settings: { badgePosition: { slot: '.badge', property: 'position' }, badgeSize: { slot: '.badge', property: 'width' }, badgeAny: { slot: '.badge' } } };
	const is = ( attr, rows ) => pairedByFill( 'sgs/cart', cal, { attr }, [ '.badge' ], () => answersOf( { writes: [], rows, calOf: () => cal } )( { node: 'n1', block: 'sgs/cart', setting: attr, of: attr } ) );
	assert.equal( is( 'badgePosition', [] ), false, 'the draft declares no position: part-look\'s' );
	assert.equal( is( 'badgePosition', [ { node: 'n1', slot: '.badge', property: 'position' } ] ), true, 'declared, and answered by Fill' );
	assert.equal( is( 'badgePosition', [ { node: 'n2', slot: '.badge', property: 'position' } ] ), false, 'answered on another basket' );
	assert.deepEqual( [ is( 'badgeSize', [] ), is( 'badgeAny', [] ) ], [ true, true ], 'a property Fill reads, and a setting with none named' );
} );

test( 'MUST FAIL: each node\'s value goes to the reader that read it there, and the value Fill keeps is a row', () => {
	const writes = [ look( 'mainBorderColour', 'mm-cocoa', 'main-photo-frame', 'border-color' ), look( 'titleFontSize', { desktop: 20 }, 'title', 'font-size' ) ];
	const { out, flat } = run( { writes, recs: [ 0, 1 ], readSlots: { 0: [ '', '.title' ] } } );
	assert.deepEqual( out.writes.map( ( x ) => `${ x.node } ${ x.attr }` ), [ 'cr-ref-0 mainBorderColour', 'cr-ref-1 mainBorderColour', 'cr-ref-1 titleFontSize' ] );
	assert.deepEqual( keptOf( out ), [ 'cr-ref-0 titleFontSize main-reader holds null' ] );
	assert.equal( flat[ 0 ].attributes.titleFontSize, undefined );
	assert.deepEqual( out.lost, [] );
} );

test( 'MUST FAIL: an equal held value is a kept row and a built-in button\'s preset is written; a length held as its number is equal, a different one is a conflict', () => {
	const writes = [ look( 'titleFontSizeTablet', '16px', 'title', 'font-size' ), look( 'ctaStyle', 'secondary', 'cta', '(preset)', { preset: true, mode: true } ), look( 'titleColour', 'mm-cocoa', 'title', 'color' ) ];
	const { out } = run( { writes, attrs: { 0: { titleFontSizeTablet: 16, titleColour: 'mm-yellow' } }, attrType: ( b, a ) => ( 'titleFontSizeTablet' === a ? 'number' : 'string' ) } );
	assert.deepEqual( keptOf( out ), [ 'cr-ref-0 titleFontSizeTablet equal holds 16' ] );
	assert.deepEqual( out.unmapped.map( ( u ) => u.reason.split( ':' )[ 0 ] + u.property ), [ 'conflictcolor' ] );
	assert.deepEqual( [ out.writes.map( ( x ) => `${ x.attr }=${ x.after }` ), out.lost ], [ [ 'ctaStyle=secondary' ], [] ] );
} );

test( 'MUST FAIL: a value that ends in no write and no row is lost, and the run says which', () => {
	const writes = [ look( 'titleFontSize', { desktop: 20 }, 'title', 'font-size' ) ];
	const { out } = run( { writes, recs: [] } );
	assert.deepEqual( out.lost, [ { surface: 'product', block: 'sgs/buybox', setting: 'titleFontSize', part: 'title', value: '{"desktop":20}' } ], 'no node of the block on the page' );
	assert.match( lostMessage( 'template-cart', out.lost ), /^part-look-lost: fill template-cart: 1 value read from the draft .*: sgs\/buybox titleFontSize = \{"desktop":20\}$/ );
	assert.equal( lostMessage( 'template-cart', [] ), null );
} );

test( 'MUST FAIL: a value left to Fill\'s own pairing is answered by a write of the setting or a row on its element and property, else it is lost', () => {
	const kept = [ { node: 'n1', block: 'sgs/buybox', setting: 'mainBorderColour', of: 'mainBorderColour', reason: 'main-reader' } ];
	const un = ( over ) => unansweredByFill( { kept, writes: [], rows: [], calOf: () => CAL, ...over } ).length;
	assert.equal( un( {} ), 1, 'no record at all' );
	assert.equal( un( { writes: [ { node: 'n1', attr: 'mainBorderColour' } ] } ), 0 );
	assert.equal( un( { writes: [ { node: 'n2', attr: 'mainBorderColour' } ] } ), 1, 'another node\'s write' );
	assert.equal( un( { rows: [ { node: 'n1', slot: '.frame', property: 'border-top-color' } ] } ), 0, 'one side of the setting\'s property' );
	assert.equal( un( { rows: [ { node: 'x', nodes: [ 'x', 'n1' ], slot: '.frame', property: 'border-color' } ] } ), 0, 'a row several nodes share' );
	assert.equal( un( { rows: [ { node: 'n1', slot: '.frame', prop: 'border-top-color' } ] } ), 0, 'a held row names its property as prop' );
	assert.equal( un( { rows: [ { node: 'n1', slot: '.frame' } ] } ), 1, 'a row that names no property answers for none' );
	assert.equal( un( { rows: [ { node: 'n1', slot: '.title', property: 'border-top-color' } ] } ), 1, 'another element' );
	assert.equal( un( { rows: [ { node: 'n1', slot: '.frame', property: 'color' } ] } ), 1, 'another property' );
	assert.equal( un( { kept: [ { ...kept[ 0 ], reason: 'equal' } ] } ), 0, 'only what was left to Fill\'s pairing is asked' );
} );

test( 'MUST FAIL: a value equal on its element and written to the part that paints it over is answered by that write', () => {
	const kept = [ { node: 'n1', block: 'sgs/buybox', setting: 'mainBorderColour', of: 'mainBorderColour', value: '"accent"', reason: 'main-reader' } ];
	const moved = { node: 'n1', attr: 'linkColour', prop: 'border-color', readSlot: '.frame', slot: '.frame > a', after: 'accent' };
	const un = ( over ) => unansweredByFill( { kept, writes: [ { ...moved, ...over } ], rows: [], calOf: () => CAL } ).length;
	assert.equal( un( {} ), 0 );
	assert.equal( un( { after: 'primary' } ), 1, 'another value written: the read one is still lost' );
	assert.equal( un( { readSlot: '.title' } ), 1, 'read from another element' );
	assert.equal( un( { prop: 'color' } ), 1, 'another property' );
	assert.equal( un( { node: 'n2' } ), 1, 'another node' );
	assert.equal( un( { slot: '.frame' } ), 1, 'a write on the read element by another setting was not passed on' );
} );

test( 'MUST FAIL: the report lists the kept and lost values', () => {
	const r = { client: 'x', surface: 's', draft: 'd', nodes: 1, targets: 1, writes: [], unmapped: [], handover: [], notes: [], fluid: [], steps: [], held: [], spacing: [], entrances: [], snaps: [], partLook: { kept: [ { reason: 'equal' }, { reason: 'main-reader' } ], lost: [ { setting: 'a' } ] } };
	const { json, markdown } = fillReport( r );
	assert.deepEqual( json.partLook, r.partLook );
	assert.match( markdown, /kept by another reader .* \| 2 \(main-reader 1, equal 1, other-instance 0, rule 0\); lost 1 \|/ );
} );
