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

// A picture block with nothing set around it prints the picture alone: the picture is the block.
const alone = render( 'media', { source: { desktop: { url: 'data:,', width: 100, height: 100, type: 'image' } } } ).html.replace( /<style>[\s\S]*?<\/style>/g, '' );
const bare = ( id, extra = '' ) => alone.replace( /<img ([^>]*?)class="/, `<img id="${ id }" $1class="${ extra } ` );
const unboxed = `<div class="sgs-mega-aside wp-block-sgs-mega-aside" data-aside-format="feature">${ bare( 'bare' ) }<picture>${ bare( 'bare-source' ) }</picture>${ bare( 'bare-own', 'has-own' ) }
<div class="sgs-container">${ bare( 'bare-deep' ) }</div></div>`;

const panel = render( 'mega-panel', {}, { content: card + straight + invented + unboxed } );
const css = [ 'src/blocks/mega-panel/style.css', 'src/blocks/mega-aside/style.css' ].map( read ).join( '' ) +
	panel.css + '.has-own .sgs-media-el,img.has-own{border-radius:4px}';

const WANT = { 'about-feature': '0px', plain: '12px', own: '4px', film: '12px', deep: '0px', 'deep-own': '4px', bare: '12px', 'bare-source': '12px', 'bare-own': '4px', 'bare-deep': '0px' };

const browser = await chromium.launch();
const page = await open( browser, { css, html: panel.html } );
const got = await page.evaluate( ( ids ) => Object.fromEntries( ids.map( ( id ) => {
	const host = document.getElementById( id );
	const el = host.matches( 'video, img' ) ? host : host.querySelector( 'img' );
	return [ id, getComputedStyle( el ).borderTopLeftRadius ];
} ) ), Object.keys( WANT ) );
await browser.close();

report( 'mega aside corner', Object.entries( WANT ).filter( ( [ id, w ] ) => got[ id ] !== w ).map( ( [ id, w ] ) => `${ id }: corner ${ got[ id ] }, want ${ w }` ) );
