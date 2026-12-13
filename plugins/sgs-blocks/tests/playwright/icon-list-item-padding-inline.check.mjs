// Chromium check: the icon-list's `itemPaddingInline` rule (a scoped rule, 0,3,0) beats the mega panel `columns`
// preset's padding on its list items (a :where() rule, 0,0,0 plus the item class), and a list that sets none keeps the
// preset's 12px. The preset rule is read from the committed src/blocks/mega-panel/style.css; the list's rule has the shape
// render.php prints (tests/php/IconListItemPaddingInlineTest.php proves the printed text).
//
// A static fixture, no WordPress site and no credentials.
// Run: node tests/playwright/icon-list-item-padding-inline.check.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const pluginRoot = path.resolve( here, '..', '..' );
const require = createRequire( path.join( pluginRoot, 'package.json' ) );
const pw = require( 'playwright' );

const megaCss = readFileSync(
	path.join( pluginRoot, 'src/blocks/mega-panel/style.css' ),
	'utf8'
);
const html = `<!doctype html><style>${ megaCss }
.sgs-ilist-aaaaaaaa.wp-block-sgs-icon-list .sgs-icon-list__item{padding-inline:0;}</style>
<div class="wp-block-sgs-mega-panel" data-mega-style="columns"><div class="sgs-mega-group">
<ul class="sgs-ilist-aaaaaaaa wp-block-sgs-icon-list"><li class="sgs-icon-list__item" id="set">Ray-Ban</li></ul>
<ul class="sgs-ilist-bbbbbbbb wp-block-sgs-icon-list"><li class="sgs-icon-list__item" id="unset">Gucci</li></ul>
</div></div>`;

const browser = await pw.chromium.launch();
const page = await browser.newPage();
await page.setContent( html );
const pad = ( id ) =>
	page.$eval( `#${ id }`, ( el ) => {
		const s = getComputedStyle( el );
		return [ s.paddingLeft, s.paddingRight ].join( ' ' );
	} );
const got = { set: await pad( 'set' ), unset: await pad( 'unset' ) };
await browser.close();

const want = { set: '0px 0px', unset: '12px 12px' };
let failed = 0;
for ( const k of Object.keys( want ) ) {
	const ok = got[ k ] === want[ k ];
	failed += ok ? 0 : 1;
	console.log( `${ ok ? 'PASS' : 'FAIL' } ${ k }: ${ got[ k ] } (want ${ want[ k ] })` );
}
process.exit( failed ? 1 : 0 );
