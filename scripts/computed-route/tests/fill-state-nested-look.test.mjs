// A part takes the hovered parent from the draft's own nesting (Spec 48 FR-48-81). A draft draws an icon inside its link, so the
// link's gold hover reaches the icon; the block prints the icon beside the link, where CSS inheritance cannot carry it, so the
// icon's own hover colour setting takes the parent's look. Against the real framework DB and a planted list calibration.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { stateDrafts, withNestedLooks } from '../lib/fill-state-reach.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const LINK = '.sgs-icon-list__item > .sgs-icon-list__text > .sgs-icon-list__item-link';
const ICON = '.sgs-icon-list__item > .sgs-icon-list__icon';
const WHITE = 'rgb(255, 255, 255)';
const GOLD = 'rgb(216, 202, 80)';
const RED = 'rgb(200, 0, 0)';
const snapshot = { palette: [ { slug: 'white', colour: { r: 255, g: 255, b: 255, a: 1 } }, { slug: 'gold', colour: { r: 216, g: 202, b: 80, a: 1 } }, { slug: 'red', colour: { r: 200, g: 0, b: 0, a: 1 } } ], spacing: [], fontSizes: [] };
const setting = ( slot, extra = {} ) => ( { slot, slots: [ slot ], property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = () => ( { elements: { '': {}, [ LINK ]: {}, [ ICON ]: {} }, settings: {
	iconColour: setting( ICON ),
	iconColourHover: setting( ICON, { state: 'hover', effects: [ `${ ICON }|color` ], look: { [ ICON ]: { color: Object.fromEntries( W.map( ( w ) => [ w, 'rgb(0, 0, 0)' ] ) ) } } } ),
	textColour: setting( LINK ),
	textColourHover: setting( LINK, { state: 'hover' } ),
} } );
const targets = () => [ { id: 'root', slot: '' }, { id: 'link', slot: LINK }, { id: 'icon', slot: ICON } ];
// iconEl: where the draft puts the icon. 1.0.0 is inside the link (1.0); 1.1 is beside it.
const reads = ( { iconEl = '1.0.0', iconRest = WHITE, iconDeclared = {} } = {} ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, {
		root: { el: '1', tag: 'ul', styles: {} },
		link: { el: '1.0', tag: 'a', text: 'Call us', styles: { color: WHITE } },
		icon: { el: iconEl, tag: 'svg', text: '', textless: 'svg', svg: { followsColour: true }, styles: { color: iconRest } },
	} ] ) ),
	declared: Object.fromEntries( W.map( ( w ) => [ w, { link: { color: WHITE }, icon: iconDeclared } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { link: [ { states: [ 'hover' ], declared: { color: GOLD }, rendered: { color: GOLD } } ] } } ] ) ),
} );
const run = ( opts ) => {
	const tree = [ { name: 'sgs/icon-list', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const rec = { index: 0, name: 'sgs/icon-list', targets: targets() };
	fillStates( { tree, nodes: [ rec ], reads: reads( opts ), calFor: () => cal(), db, snapshot } );
	return tree[ 0 ].attributes;
};
const look = ( opts, slot = ICON ) => {
	const rec = { targets: targets().map( ( t ) => ( 'icon' === t.id ? { ...t, slot } : t ) ) };
	const r = reads( opts );
	return withNestedLooks( r, rec, rec.targets[ 2 ], stateDrafts( r, 'icon' ) ).get( 'hover||color' )?.perWidth[ 1440 ];
};

test( 'MUST FAIL: an icon the draft draws inside its link turns gold with the link, so its hover colour is gold', () => {
	assert.equal( run().iconColourHover, 'gold' );
} );

test( 'negative control: an icon the draft draws beside the link takes no look from it', () => {
	assert.equal( look( { iconEl: '1.1' } ), undefined );
	assert.notEqual( run( { iconEl: '1.1' } ).iconColourHover, 'gold' );
} );

test( 'negative control: an icon with a colour of its own keeps it, whatever it sits inside', () => {
	assert.equal( look( { iconDeclared: { color: RED }, iconRest: RED } ), undefined );
} );

test( 'negative control: an icon that does not rest in the parent\'s colour did not inherit it', () => {
	assert.equal( look( { iconRest: RED } ), undefined );
} );

test( 'negative control: where the block itself nests the part in the parent, inheritance carries the look and no setting is added', () => {
	assert.equal( look( {}, `${ LINK } > .sgs-icon-list__icon` ), undefined );
} );
