// FR-47-4 step 5: nothing Fill leaves unjudged on a measured node is dropped silently. The 2026-10-09 footer Fill
// dropped five sgs/business-info settings with
// no row: addressLink and showIcon (presence; addressLink never calibrated, showIcon's icon element never read),
// hoursLayout (a layout enum calibration reads no presence for), hoursRowJustify and labelColour (their elements never
// named by a draftSlots finder). Calibration is shaped as the real cache/business-info.json (gitignored, copied here);
// the database is the real one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { unreadOf, unshownConditions } from '../lib/fill-unread.mjs';
import { parseTemplate } from '../lib/shop-parts-read.mjs';
import { below } from '../lib/template-piece-gift.mjs';
import { skeletonNodes, cleanTree, unreachedReveals } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { contentRowsFor } from '../lib/calibrate-content.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const ROW = '.sgs-business-info > .sgs-business-hours__row';
const DAY = `${ ROW } > .sgs-business-hours__day`;
const ICON = '.sgs-business-info > .sgs-business-info__link > .sgs-business-info__icon';
const PAINT = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '13px' };
const tiers = () => Object.fromEntries( THREE.map( ( w ) => [ w, { ...PAINT } ] ) );
const setting = ( slot, property ) => ( { slot, slots: [ slot ], reaches: [ slot ], property, state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const CAL = {
	block: 'sgs/business-info',
	elements: { '': tiers(), [ ROW ]: tiers(), [ DAY ]: tiers(), [ ICON ]: tiers() },
	settings: { textColour: setting( '', 'color' ), hoursRowJustify: setting( ROW, 'justify-content' ), labelColour: setting( DAY, 'color' ) },
	presence: { showIcon: { shows: [], hides: [ ICON ] } },
	text: { textBefore: {}, textAfter: {} },
	discovered: {},
};

const reads = ( ids ) => ( { widths: Object.fromEntries( FIVE.map( ( w ) => [ w, Object.fromEntries( ids.map( ( id ) => [ id, { styles: { ...PAINT }, pseudo: {}, rect: { x: 0, y: 0, w: 200, h: 20 }, inFlow: true, words: 'Mon to Sat 9.00 to 17.30', href: null } ] ) ) ] ) ), declared: {}, sweep: {}, sweepWidths: [], origin: 'http://127.0.0.1:1' } );

function run( node ) {
	const skeleton = [ node ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const nodes = skeletonNodes( skeleton );
	const ids = nodes.flatMap( ( n ) => n.targets.map( ( t ) => t.id ) );
	return fillTree( { tree, nodes, reads: reads( ids ), db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: () => CAL, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const settingsOf = ( out ) => out.unread.flatMap( ( u ) => u.settings );

test( 'MUST FAIL (2026-10-09 footer: five business-info settings dropped with no row): a draftRef-only node lists each unjudged setting with its reason', () => {
	const out = run( { name: 'sgs/business-info', draftRef: 'footer address', attributes: { displayType: 'hours' } } );
	assert.ok( Array.isArray( out.unread ), 'fillTree returns an unread list' );
	for ( const attr of [ 'addressLink', 'hoursLayout', 'showIcon', 'hoursRowJustify', 'labelColour' ] ) {
		assert.ok( settingsOf( out ).includes( attr ), `${ attr } is listed` );
	}
	const why = ( a ) => out.unread.find( ( u ) => u.settings.includes( a ) ).reason;
	assert.match( why( 'hoursRowJustify' ), /draftSlots/ );
	assert.match( why( 'addressLink' ), /no presence reading/ );
	assert.match( why( 'hoursLayout' ), /no presence reading for its values/ );
	assert.match( why( 'showIcon' ), /draftSlots/ );
} );

test( 'negative control: a setting the skeleton sets, a slot it names and a setting Fill wrote are never listed', () => {
	const out = run( { name: 'sgs/business-info', draftRef: 'footer address', draftSlots: { [ ROW ]: 'footer address .row', [ DAY ]: 'footer address .day', [ ICON ]: 'footer address .icon' }, attributes: { displayType: 'hours', hoursLayout: 'condensed', addressLink: true } } );
	const listed = settingsOf( out );
	for ( const attr of [ 'hoursLayout', 'addressLink', 'hoursRowJustify', 'labelColour', 'showIcon', 'displayType', 'textColour' ] ) {
		assert.ok( ! listed.includes( attr ), `${ attr } is not listed` );
	}
} );

test( 'unreadOf: the content settings come from the database roles, never a list of names', () => {
	const rows = contentRowsFor( db, 'sgs/business-info' );
	assert.ok( rows.presence.some( ( r ) => 'addressLink' === r.attr_name ) );
	const out = unreadOf( { db, block: 'sgs/business-info', cal: { ...CAL, presence: { ...CAL.presence, addressLink: { shows: [], hides: [] } } }, attributes: {}, slots: [ '' ], written: new Set() } );
	assert.ok( ! out.some( ( u ) => u.settings.includes( 'addressLink' ) && /no presence reading/.test( u.reason ) ) );
} );

test( 'MUST FAIL: a node that names no draft element is listed as a leftover, never skipped in silence', () => {
	const out = run( { name: 'sgs/container', attributes: { layout: 'stack' }, innerBlocks: [ { name: 'sgs/business-info', draftRef: 'footer address', attributes: {} } ] } );
	const bare = out.unread.filter( ( u ) => 'node' === u.kind );
	assert.deepEqual( bare.map( ( u ) => [ u.block, u.node, u.settings ] ), [ [ 'sgs/container', 'cr-ref-fx-0', [] ] ] );
	assert.match( bare[ 0 ].reason, /names no draft element/ );
} );

const DRAFT = `<html><body><x-dc>
<sc-if value="{{ narrow }}"><p>Swipe</p></sc-if>
<sc-if value="{{ showOffer }}"><div><span>One more?</span><sc-if value="{{ never }}"><b>x</b></sc-if></div></sc-if>
<sc-if value="{{ shown }}"><h2>Basket</h2></sc-if>
</x-dc>
<script type="text/x-dc" data-dc-script>
class Basket extends DCLogic { renderVals() { const items = []; return { narrow: true, shown: true, never: false, showOffer: ! items.some( ( x ) => 'trial' === x.id ) }; } }
</script></body></html>`;
const tplOf = ( tag ) => [ ...below( parseTemplate( DRAFT ) ) ].find( ( e ) => tag === e.tag ).tpl;
const element = ( tag, visible, template = 'Root' ) => ( { key: `${ template }/${ tplOf( tag ) }#0`, template, tpl: tplOf( tag ), visible } );

test( 'MUST FAIL: a draft condition no read ever showed is listed once, with the data that forces it', () => {
	const inventory = { elements: [ element( 'p', { 375: true, 1440: false } ), element( 'h2', { 1440: true } ) ] };
	const rows = unshownConditions( { source: DRAFT, inventory, component: 'Basket' } );
	assert.deepEqual( rows.map( ( r ) => [ r.kind, r.slot ] ), [ [ 'condition', '{{ showOffer }}' ] ], 'a width\'s condition is shown at that width; the box inside the unshown one is not listed again' );
	assert.match( rows[ 0 ].reason, /showOffer = ! items\.some/ );
} );

test( 'control: a condition a draft state showed (inventory.revealed) is not listed, the one still unshown inside it is, and elements under the component\'s own name are matched', () => {
	const inventory = { elements: [ element( 'p', { 375: true }, 'Basket' ), element( 'h2', { 1440: true }, 'Basket' ) ], revealed: [ element( 'span', { 1440: true }, 'Basket' ) ] };
	assert.deepEqual( unshownConditions( { source: DRAFT, inventory, component: 'Basket' } ).map( ( r ) => r.slot ), [ '{{ never }}' ] );
} );

test( 'the run ends by listing the parts never read, one line per block and part', async () => {
	const { unreadParts } = await import( '../lib/fill-unread.mjs' );
	const { default: fsx } = await import( 'node:fs' );
	const { default: osx } = await import( 'node:os' );
	const { default: px } = await import( 'node:path' );
	const dir = fsx.mkdtempSync( px.join( osx.tmpdir(), 'unread-' ) );
	const slot = '.sgs-form > .sgs-form-field__help';
	const run = ( key, unread ) => {
		fsx.mkdirSync( px.join( dir, key ) );
		fsx.writeFileSync( px.join( dir, key, 'fill-report.json' ), JSON.stringify( { unread, writes: [ { node: 'n', attr: 'fileIconSize' } ] } ) );
		return { key, out: px.join( dir, key ) };
	};
	const runs = [ run( 'a', [ { block: 'sgs/form', kind: 'element', slot, settings: [ 'helpTextFontSize' ] }, { node: 'n', block: 'sgs/form', kind: 'element', slot: '.sgs-form__file', settings: [ 'fileIconSize' ] }, { block: 'sgs/buybox', kind: 'text', slot: '' } ] ), run( 'b', [ { block: 'sgs/form', kind: 'element', slot, settings: [ 'helpTextFontSize' ] } ] ) ];
	const { rows, line } = unreadParts( { runs, file: px.join( dir, 'list.txt' ) } );
	assert.equal( rows.length, 1 );
	assert.match( line, /^parts never read: 1, the whole list in .*\n {2}sgs\/form \.sgs-form-field__help \(1 settings, a, b\)$/ );
	assert.match( fsx.readFileSync( px.join( dir, 'list.txt' ), 'utf8' ), /helpTextFontSize \| a b/ );
	assert.equal( unreadParts( { runs: [ run( 'c', [] ) ] } ).line, null );
} );

test( 'MUST FAIL: a reveal that reaches nothing at any width is a row naming the state, and one that reaches its element is not', () => {
	const reveal = { component: 'Product', keys: { on: true } };
	const nodes = [ { targets: [ { id: '0:a', index: 0, slot: 'a', reveal }, { id: '0:b', index: 0, slot: 'b', reveal }, { id: '0:c', index: 0, slot: 'c' } ] } ];
	const widths = { 1440: { '0:a': { missing: true }, '0:b': { styles: {} }, '0:c': { missing: true } }, 375: { '0:a': { missing: true }, '0:b': { missing: true } } };
	const rows = unreachedReveals( { nodes, widths, unread: [ { node: 'r', block: 'x/y', kind: 'element', slot: 'a', settings: [ 's' ], reason: 'no finder' } ], blockOf: () => ( { node: 'r', block: 'x/y' } ) } );
	assert.equal( rows.length, 1 );
	assert.deepEqual( rows[ 0 ].settings, [ 's' ] );
	assert.match( rows[ 0 ].reason, /Product \{"on":true\}/ );
} );

test( 'MUST FAIL: a finder that names a part by a path the block does not hold stops the run and names the right one', () => {
	const cal = { settings: { titleSize: { slots: [ '.x__text > .x__title' ] }, imageSize: { slots: [ '.x__image' ] } }, presence: {} };
	assert.throws( () => unreadOf( { db, block: 'sgs/label', cal, slots: [ '', '.x__title' ] } ), /"\.x__title" names no part.*"\.x__text > \.x__title"/ );
	assert.doesNotThrow( () => unreadOf( { db, block: 'sgs/label', cal, slots: [ '', '.x__text > .x__title' ] } ) );
	assert.doesNotThrow( () => unreadOf( { db, block: 'sgs/label', cal, slots: [ '', '.x__image:nth-of-type(2)' ] } ), 'another part left unread is only listed' );
	const held = { ...cal, elements: { '.x > .x__title': {} } };
	assert.doesNotThrow( () => unreadOf( { db, block: 'sgs/label', cal: held, slots: [ '', '.x > .x__title' ] } ), 'a part the block holds without a setting is a right name' );
} );
