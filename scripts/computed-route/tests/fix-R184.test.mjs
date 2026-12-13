// R184: a hover indent's rest padding is not added twice. Run: node tools/run-tests.mjs tests/fix-R184.test.mjs
// Real case: Indus food-service list row Root/410 rests at 6px, indents to 16px on hover (TR-069), and the container's own
// padding setting already paints left 6px inside the root. restIndent must be the rest minus that painted padding (0, so unwritten).
import assert from 'node:assert/strict';
import test from 'node:test';
import { statemotion } from '../lib/apply-family-statemotion.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const at = ( f ) => ( { 1440: f } );
const target = { ref: 'cr-ref-x-1', key: 'cr-ref-x-1', tpl: 'Root/9#0', owns: [], reach: [] };
const rec = ( id, tpl, trigger, properties, o = {} ) => ( { id, element: { dc: 'D', template_tpl_id: String( tpl ) }, trigger: { type: trigger }, properties, ...o } );
const indentRec = rec( 'TR-069', 9, 'hover', [ { property: 'padding-left', from: null, to: '16px', duration_ms: 250, delay_ms: 0, easing: 'ease-out' } ], { mechanism: 'css-transition', duration_ms: 250 } );
const ctx = ( saved, block = 'sgs/container', rest = '6px' ) => ( { target, block, saved, draft: at( { styles: { 'padding-left': rest } } ), live: at( {} ), recordsIndex: recordIndex( [ indentRec ], 'D' ), db, rawSnapshot: null } );
const indent = ( c ) => statemotion.decide( c ).find( ( i ) => 'hover indent' === i.prop );

test( 'R184: rest padding already painted by the block padding setting is not repeated as restIndent', () => {
	const item = indent( ctx( { padding: { desktop: { top: '0px', right: '0px', bottom: '0px', left: '6px' } } } ) );
	assert.equal( item.status, 'op' );
	const values = item.writes[ 0 ].value.elements.root.hover.state.values;
	assert.equal( values.indent, 10 );
	assert.equal( values.restIndent, undefined, `expected no restIndent (6px rest minus 6px painted), got restIndent ${ values.restIndent }` );
} );

test( 'R184: with no padding setting painting the rest, restIndent is still the whole rest', () => {
	const values = indent( ctx( {} ) ).writes[ 0 ].value.elements.root.hover.state.values;
	assert.equal( values.restIndent, 6 );
} );

test( 'R184: the rest beyond the padding setting\'s painted left stays as restIndent (10px rest, 6px painted: 4)', () => {
	const item = indent( ctx( { padding: { desktop: { top: '0px', right: '0px', bottom: '0px', left: '6px' } } }, 'sgs/container', '10px' ) );
	const values = item.writes[ 0 ].value.elements.root.hover.state.values;
	assert.equal( values.restIndent, 4 );
	assert.equal( values.indent, 6 );
} );

test( 'R184: a padding setting that paints the root itself keeps the whole rest (the channel owns that property)', () => {
	const item = indent( ctx( { padding: { desktop: { top: '0px', right: '0px', bottom: '0px', left: '6px' } } }, 'sgs/audio' ) );
	assert.equal( item?.status, 'op', 'sgs/audio declares a root hover state with an Indent field' );
	assert.equal( item.writes[ 0 ].value.elements.root.hover.state.values.restIndent, 6 );
} );

test( 'R184: only the desktop left is taken off (a mobile padding does not change the desktop rest)', () => {
	const values = indent( ctx( { padding: { mobile: { top: '0px', right: '0px', bottom: '0px', left: '6px' } } } ) ).writes[ 0 ].value.elements.root.hover.state.values;
	assert.equal( values.restIndent, 6 );
} );
