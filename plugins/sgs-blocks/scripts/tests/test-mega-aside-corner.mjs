/**
 * Browser test: the mega menu side panel's 12px corner is a default for a picture placed straight in the panel. A
 * picture inside a card keeps its own corner, and a corner set on the picture wins.
 *
 * Run: node scripts/tests/test-mega-aside-corner.mjs
 */
import { chromium, read, render, open, report } from './lib/look.mjs';

const card = read( 'tests/fixtures/clone-looks/mega-aside-card.html' );
const picture = card.match( /<span [^>]*wp-block-sgs-media"[\s\S]*?<\/span>/ )[ 0 ];
const named = ( id, extra = '' ) => picture.replace( /id="[^"]*"/, `id="${ id }"` ).replace( /class="/, `class="${ extra } ` );
const straight = `<div class="sgs-mega-aside wp-block-sgs-mega-aside" data-aside-format="feature">${ named( 'plain' ) }${ named( 'own', 'has-own' ) }</div>`;
const invented = `<div class="sgs-mega-aside wp-block-sgs-mega-aside" data-aside-format="feature">
<span class="wp-block-sgs-media sgs-media"><video id="film" class="sgs-media-el"></video></span>
<div class="sgs-container"><div class="sgs-container"><div class="sgs-container">${ named( 'deep' ) }${ named( 'deep-own', 'has-own' ) }</div></div></div></div>`;

const panel = render( 'mega-panel', {}, { content: card + straight + invented } );
const css = [ 'src/blocks/mega-panel/style.css', 'src/blocks/mega-aside/style.css' ].map( read ).join( '' ) +
	panel.css + '.has-own .sgs-media-el{border-radius:4px}';

const WANT = { 'about-feature': '0px', plain: '12px', own: '4px', film: '12px', deep: '0px', 'deep-own': '4px' };

const browser = await chromium.launch();
const page = await open( browser, { css, html: panel.html } );
const got = await page.evaluate( ( ids ) => Object.fromEntries( ids.map( ( id ) => {
	const host = document.getElementById( id );
	const el = host.matches( 'video' ) ? host : host.querySelector( 'img' );
	return [ id, getComputedStyle( el ).borderTopLeftRadius ];
} ) ), Object.keys( WANT ) );
await browser.close();

report( 'mega aside corner', Object.entries( WANT ).filter( ( [ id, w ] ) => got[ id ] !== w ).map( ( [ id, w ] ) => `${ id }: corner ${ got[ id ] }, want ${ w }` ) );
