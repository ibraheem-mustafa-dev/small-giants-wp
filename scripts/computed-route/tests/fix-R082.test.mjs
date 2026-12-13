// Fix card R082: a glyph the draft builds at run time ({{ pinIcon }}, this.icon('pin', 14)) sits in the 'Birmingham B11' pill as an svg with no
// data-dc-tpl, so the inventory skips it and the sgs/label that draws the pill never gets its marker (dot, markerShape icon, the marker part
// finder). The chain is run for real: local markup in headless Chromium -> lib/skeleton-inventory.mjs::readInventory (the draft's own runtime
// stubbed to its two hooks) -> the skeleton proposal. The fix records the pill's unstamped leading svg, gives the label rule a leading-svg
// branch and names the marker part with the plain finder ':scope > svg' (no identity scheme).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadChromium } from '../lib/fill-read.mjs';
import { readInventory } from '../lib/skeleton-inventory.mjs';
import { propose, nodes } from './fix-skeleton-helper.mjs';

const PIN = '<svg width="14" height="14" viewBox="0 0 20 20" style="display: block;"><path d="M10 18s6-5.2 6-10a6 6 0 0 0-12 0c0 4.8 6 10 6 10z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"></path><circle cx="10" cy="8" r="2.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"></circle></svg>';
const PILL = 'display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;padding:6px 12px;border-radius:999px;background:#F2F5F7;color:#4A5563;';
const SRC = `<main data-dc-tpl="1"><div data-dc-tpl="2"><span data-dc-tpl="3" style="${ PILL }">{{ pinIcon }}Birmingham B11</span><h3 data-dc-tpl="4">Production operative</h3></div></main>`;
const page = ( pill ) => `<body style="margin:0"><div class="sc-host" data-sc-name="Root"><main data-dc-tpl="1"><div data-dc-tpl="2"><span data-dc-tpl="3" style="${ PILL }">${ pill }</span><h3 data-dc-tpl="4">Production operative</h3></div></main></div></body>`;

async function proposal( pill ) {
	const { chromium } = await loadChromium();
	const browser = await chromium.launch( { headless: true } );
	try {
		const p = await browser.newPage( { viewport: { width: 1440, height: 900 } } );
		await p.setContent( page( pill ) );
		await p.evaluate( ( src ) => { window.__dcAnnotatedTemplate = () => src; window.__dcRootName = () => 'Root'; }, SRC );
		const inventory = await readInventory( { page: p, root: 'main', url: 'about:fixture', shotsDir: null, settle: async () => {} } );
		return propose( inventory, { client: 'indus', surface: 'careers', surfaceName: 'Careers' } );
	} finally {
		await browser.close();
	}
}
const labelOf = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/label' === n.name && 'Root/3#0' === n.draftRef?.tpl );

test( 'MUST FAIL: a pill whose first child is an unstamped svg and whose words follow is an sgs/label with a leading icon marker named by \':scope > svg\'', async () => {
	const label = labelOf( await proposal( `${ PIN }Birmingham B11` ) );
	assert.ok( label, 'the pill is proposed as sgs/label' );
	assert.equal( label.attributes.dot, true, `dot is ${ label.attributes.dot } (attributes ${ JSON.stringify( label.attributes ) })` );
	assert.equal( label.attributes.markerShape, 'icon', `markerShape is ${ label.attributes.markerShape }` );
	assert.match( JSON.stringify( label.draftSlots || {} ), /:scope > svg/, `the marker part has no ':scope > svg' finder (draftSlots ${ JSON.stringify( label.draftSlots || {} ) })` );
} );

test( 'the draft\'s 20 by 20 pin, drawn from smooth curves, is named as the Lucide map-pin (outline match), not left to the default mark', async () => {
	const label = labelOf( await proposal( `${ PIN }Birmingham B11` ) );
	// markerIcon paints the marker (css:mask-image), so the skeleton holds it as a decided setting that Fill writes, not as an attribute.
	assert.equal( label.decided?.markerIcon, 'map-pin', `markerIcon is ${ label.decided?.markerIcon } (decided ${ JSON.stringify( label.decided ) }, attributes ${ JSON.stringify( label.attributes ) })` );
} );

test( 'negative control: a pill with a pin drawn as a plain box and dot names no marker icon', async () => {
	const box = '<svg width="14" height="14" viewBox="0 0 20 20"><path d="M2 2h16v16H2z" stroke="currentColor" fill="none"></path><circle cx="10" cy="10" r="1" stroke="currentColor" fill="none"></circle></svg>';
	const label = labelOf( await proposal( `${ box }Birmingham B11` ) );
	assert.equal( 'icon', label.attributes.markerShape, 'the marker is still an icon' );
	assert.equal( label.decided?.markerIcon, undefined, `a Lucide icon is named for a box: ${ JSON.stringify( label.decided ) }` );
} );

test( 'negative control: a pill with no svg child writes no marker', async () => {
	const label = labelOf( await proposal( 'Birmingham B11' ) );
	assert.ok( label, 'the pill is proposed as sgs/label' );
	assert.ok( ! label.attributes.dot && 'icon' !== label.attributes.markerShape, `a marker is written: ${ JSON.stringify( label.attributes ) }` );
} );

test( 'negative control: a pill whose svg trails the words writes no leading marker', async () => {
	const label = labelOf( await proposal( `Birmingham B11${ PIN }` ) );
	assert.ok( label, 'the pill is proposed as sgs/label' );
	assert.ok( 'icon' !== label.attributes.markerShape, `a leading marker is written for a trailing svg: ${ JSON.stringify( label.attributes ) }` );
} );
