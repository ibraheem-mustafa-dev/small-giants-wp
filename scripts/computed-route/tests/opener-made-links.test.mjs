// R153 and the walk (lib/opener-made-links.mjs, lib/opener-offered.mjs::widthsNotOffered). Eye Care's footer "All brands" link opens the
// brands panel in the draft at every width, so mega-menu-brands stayed applicable at 375, 768 and 1024 and its walk failed there ("the live
// page has no element for the surface's root"). Bean ruled on 12 December 2026 that this footer link is an ordinary link to the shop page
// (lib/intake-pagemap.mjs::linkMap), so no panel opens from it and the clone rightly shows none. The walk takes that rewrite as the draft
// no longer offering the panel through the link: a control the page map turns into a link is no control that opens the surface. The
// fixture is a header with a Brands panel whose links reach one page and a Frames panel whose links reach two, each with a footer link
// bound to the same click handler as its header opener.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { loadDraft } from '../lib/intake-ast.mjs';
import { controlsMadeLinks } from '../lib/opener-made-links.mjs';
import { widthsNotOffered } from '../lib/opener-offered.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FOLDER = path.join( HERE, 'fixtures', 'opener-made-links' );
const draft = loadDraft( FOLDER, 'Site.dc.html' );
// The template number of the n-th link whose text is `label` (the draft's own start tags, in order, as the runtime stamps them).
const tplOf = ( label, nth = 0 ) => {
	const at = draft.tags.flatMap( ( t, i ) => ( 'a' === t.name && draft.text.slice( t.end, t.end + label.length + 4 ).startsWith( label ) ? [ i ] : [] ) );
	return String( at[ nth ] );
};
const HEADER = { brands: tplOf( 'Brands' ), frames: tplOf( 'Frames' ) };
const FOOTER = { brands: tplOf( 'All brands' ), frames: tplOf( 'All frames', 1 ) };
const bind = ( tpl, name, shown ) => ( { tpl, bindings: [ `{{ ${ name } }}` ], shown } );
// The bar shows the header controls from 1060px; the footer links show at every width.
const controls = Object.fromEntries( [ 375, 768, 1024, 1440 ].map( ( w ) => [ w, [
	bind( HEADER.frames, 'toggleFrames', w > 1060 ), bind( HEADER.brands, 'toggleBrands', w > 1060 ),
	bind( FOOTER.brands, 'toggleBrands', true ), bind( FOOTER.frames, 'toggleFrames', true ),
] ] ) );
const opener = ( mega ) => ( { dc: 'Site', state: 'mega', ways: [ { via: 'state', keys: { mega }, bounds: [] } ] } );
const links = controlsMadeLinks( { folder: FOLDER, dc: 'Site' } );
const notOffered = ( mega, set = links ) => Object.keys( widthsNotOffered( { folder: FOLDER, opener: opener( mega ), controls, links: set } ) ).map( Number );

test( 'MUST FAIL WITHOUT THE RULE: a footer link the page map makes an ordinary link is no control that opens the brands panel, so 375, 768 and 1024 are not applicable', () => {
	assert.deepEqual( [ ...links ], [ FOOTER.brands ] );
	assert.deepEqual( notOffered( 'brands' ), [ 375, 768, 1024 ] );
	assert.deepEqual( notOffered( 'brands', new Set() ), [], 'without the rewrite the footer link keeps every width applicable (the walk the fault failed)' );
} );

test( 'MUST FAIL IF THE RULE IS LOOSENED: a footer link whose panel links reach two pages stays a control that opens the panel; a header opener always does', () => {
	assert.ok( ! links.has( FOOTER.frames ), 'R153 does not rewrite a link to a panel that reaches two pages' );
	assert.deepEqual( notOffered( 'frames' ), [], 'the Frames panel stays applicable at every width' );
	assert.ok( ! links.has( HEADER.brands ) && ! links.has( HEADER.frames ), 'a header opener is never made a link' );
	assert.ok( ! notOffered( 'brands' ).includes( 1440 ), 'the header opener keeps the panel applicable where the bar shows it' );
} );

test( 'a folder with no readable routing, or no such draft, makes no control a link', () => {
	assert.deepEqual( [ ...controlsMadeLinks( { folder: path.join( HERE, 'fixtures' ), dc: 'Site' } ) ], [] );
	assert.deepEqual( [ ...controlsMadeLinks( { folder: FOLDER, dc: 'Gone' } ) ], [] );
} );

test( 'MUST FAIL: a control is named by the number the runtime stamps, the place of its start tag among the template\'s (read by the browser\'s parser)', async () => {
	const template = draft.text.slice( draft.cut.templateStart, draft.cut.templateEnd );
	const browser = await chromium.launch();
	try {
		const page = await browser.newPage();
		const stamped = await page.evaluate( ( html ) => {
			const t = document.createElement( 'template' );
			t.innerHTML = html;
			return [ ...t.content.querySelectorAll( '*' ) ].map( ( e ) => `${ e.tagName.toLowerCase() }:${ e.textContent.trim().slice( 0, 12 ) }` );
		}, template );
		assert.equal( stamped.length, draft.tags.length );
		assert.match( stamped[ Number( FOOTER.brands ) ], /^a:All brands/ );
		assert.match( stamped[ Number( HEADER.brands ) ], /^a:Brands/ );
	} finally {
		await browser.close();
	}
} );

test( 'MUST FAIL: Fill passes the page map\'s decision to the walk', () => {
	const src = fs.readFileSync( path.join( HERE, '..', 'fill.mjs' ), 'utf8' );
	assert.match( src, /widthsNotOffered\( \{[^}]*controls: reads\.opener\?\.controls, links: controlsMadeLinks\( \{ folder: [^}]*dc: opener\.dc \} \) \} \)/ );
} );
