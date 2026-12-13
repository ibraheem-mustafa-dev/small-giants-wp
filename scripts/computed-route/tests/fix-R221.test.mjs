// R221: the Indus "Why choose" card turns its icon gold on hover in the draft (the card's :hover sets --ic: #D8CA50 and the icon
// span paints color: var(--ic)); the clone's icon stays rgb(10, 126, 168). The applier's chrome rule that writes the icon's hover
// colour from the draft's record (lib/apply-chrome-iconcolour.mjs::iconHoverColour, TR-053 on tpl 244) is gated on
// `'iconColourHover' in saved`, but `saved` is the block's attributes as stored in the post, and a stored block omits a setting
// that is unset: the clone's icon (cr-ref-home-48, post 90 on local-mediatest-in3 at 8179) saves no iconColourHover key, so the
// rule never fires and nothing writes the hover colour. Whether the block has the setting is the block's schema (the framework
// DB), not whether this post already holds a value.
// Fails on origin/main (the rule returns []); passes once the rule reads the setting from the schema.
import assert from 'node:assert/strict';
import test from 'node:test';
import { iconHoverColour } from '../lib/apply-chrome-iconcolour.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
// TR-053 as sites/indus-foods/handoff/animations.json holds it: the icon span's colour goes from var(--ic) to #D8CA50 under the card's hover.
const record = {
	id: 'TR-053',
	mechanism: 'css-transition',
	status: 'active',
	element: { dc: 'D', template_tpl_id: '244', description: 'span {{ w.icon }}' },
	trigger: { type: 'hover', detail: ':hover - parent-driven: --ic set by :hover on tpl 243' },
	duration_ms: 250,
	properties: [ { property: 'color', from: 'var(--ic)', to: '#D8CA50', duration_ms: 250, delay_ms: 0, easing: 'ease' }, { property: 'transform', from: 'var(--icT,none)', to: null, duration_ms: 500, delay_ms: 0, easing: 'cubic-bezier(.34,1.56,.64,1)' } ],
};
// The clone's saved attributes of the first Why choose icon, as scripts/local-wp/read-block-attrs.py reads them: no iconColourHover key.
const savedIcon = {
	iconSource: 'custom',
	iconSize: { desktop: '42px' },
	iconFill: true,
	shapeSize: { desktop: { width: '46px', height: '46px' } },
	shapeSizeLinked: false,
	className: 'cr-ref-home-48',
	sgsMotion: { v: 1, elements: { root: { hover: { state: { values: { translateY: -5, rotate: -10, scale: 1.15 }, source: 'group' } } } } },
};
const ctx = { db, block: 'sgs/icon', saved: savedIcon, target: { ref: 'cr-ref-home-48', tpl: 'Root/244#0' }, recordsIndex: recordIndex( [ record ], 'D' ), snapshot: { palette: [] } };

test( 'an icon the draft turns gold on its card\'s hover, with no iconColourHover saved yet, is written iconColourHover #D8CA50', () => {
	const items = iconHoverColour( ctx );
	assert.equal( items.length, 1, 'the rule must offer the write for an icon whose post saves no iconColourHover' );
	assert.equal( items[ 0 ].writes[ 0 ].attr, 'iconColourHover' );
	assert.equal( items[ 0 ].writes[ 0 ].value, '#D8CA50' );
} );

test( 'controls: no hover record writes nothing; an icon that already saves the colour is still judged from the record', () => {
	assert.deepEqual( iconHoverColour( { ...ctx, recordsIndex: recordIndex( [], 'D' ) } ), [] );
	assert.equal( iconHoverColour( { ...ctx, saved: { ...savedIcon, iconColourHover: 'primary' } } ).length, 1 );
} );
