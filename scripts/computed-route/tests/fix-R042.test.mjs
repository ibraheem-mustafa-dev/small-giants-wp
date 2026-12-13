// Fix card R042: a mode setting (tab style) is written only when the draft's look matches that mode's measured paint (EC-122).
// Eye Care's product tabs draw the selected tab with `border-bottom: 2px solid <colour>` and no shadow (the draft's tab button:
// `background:none;border:0;padding:0 18px;min-height:52px;border-bottom:2px solid {{ t.line }}`), which is sgs/tabs's own default
// `underline` look. Fill wrote `tabStyle: boxed` (the white button look) because `boxed` and `pills` also paint box-shadow `none`
// on the tab, and the draft's tab computes box-shadow none: a match on the property alone. A mode value is written only when what the
// draft draws is what that mode measured drawing; the underline default needs no write.
// Inputs: the sgs/tabs record fixture of Eye Care's site look with its per-value readings (tests/fixtures/records/eye-care-ward-end/tabs.record.json.gz,
// --full) and a draft read of the two tab buttons (the real draft's computed values at 375, 768 and 1440), through fillTree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { loadCalibration } from '../lib/cache.mjs';
import { FIXTURE_RECORDS } from '../tools/record-fixtures.mjs';

const db = openDb();
const CAL = loadCalibration( FIXTURE_RECORDS, 'sgs/tabs', 'eye-care-ward-end' );
const T1 = '.sgs-tabs__nav > .sgs-tabs__tab:nth-of-type(1)';
const T2 = '.sgs-tabs__nav > .sgs-tabs__tab:nth-of-type(2)';
const INK = 'rgb(20, 20, 20)';

// The draft's tab button: no box, a 2px bottom border (the selected tab's drawn in ink, the other's transparent), no shadow.
const tab = ( selected ) => ( { display: 'block', color: selected ? INK : 'rgb(111, 97, 82)', 'font-size': '12.5px', 'box-shadow': 'none', 'border-bottom-width': '2px', 'border-bottom-style': 'solid', 'border-bottom-color': selected ? INK : 'rgba(0, 0, 0, 0)', 'background-color': 'rgba(0, 0, 0, 0)', 'padding-left': '18px', 'padding-right': '18px', 'min-height': '52px', 'margin-bottom': '-1px' } );

function run( shadow = 'none' ) {
	const sk = [ { name: 'sgs/tabs', draftRef: { tpl: 'Root/10#0' }, attributes: {}, draftSlots: { [ T1 ]: { tpl: 'Root/11#0' }, [ T2 ]: { tpl: 'Root/12#0' } }, innerBlocks: [] } ];
	const tree = cleanTree( sk );
	addRefs( tree, 'fx' );
	const el = ( styles, w, h ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w, h }, inFlow: true, words: '', href: null } );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': el( { display: 'block' }, 600, 60 ), [ `0:${ T1 }` ]: el( { ...tab( true ), 'box-shadow': shadow }, 120, 52 ), [ `0:${ T2 }` ]: el( { ...tab( false ), 'box-shadow': shadow }, 120, 52 ) } ] ) );
	fillTree( { tree, nodes: skeletonNodes( sk ), reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: () => CAL } );
	return tree[ 0 ].attributes;
}

test( 'MUST FAIL: tabs drawn with an underline and no shadow keep the underline style (tabStyle is not written boxed)', () => {
	const attrs = run();
	assert.ok( [ undefined, 'underline' ].includes( attrs.tabStyle ), `tabStyle written as ${ JSON.stringify( attrs.tabStyle ) } for a draft whose tabs draw a 2px bottom border and no box` );
} );

test( 'harness: the other tab settings of the draft are still read', () => {
	const attrs = run();
	assert.equal( attrs.tabMinHeight, '52px' );
	assert.equal( attrs.tabTextColour, '#141414' );
} );
