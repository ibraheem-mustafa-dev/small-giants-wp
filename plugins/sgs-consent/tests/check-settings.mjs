/**
 * Checks the settings page on a throwaway local copy of a site: it changes that site's banner settings.
 *
 *   SGS_USER=<admin> SGS_PASS=<password> node plugins/sgs-consent/tests/check-settings.mjs http://localhost:<port> [--shots <folder>]
 *
 * It ends by scanning the copy and holding back what the scan finds of the site's first outside embed.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire( path.resolve( process.env.SGS_PLAYWRIGHT_FROM || 'plugins/sgs-blocks/package.json' ) );
const { chromium } = require( 'playwright' );

const site = process.argv[ 2 ].replace( /\/$/, '' );
if ( ! [ 'localhost', '127.0.0.1' ].includes( new URL( site ).hostname ) ) {
	console.error( 'This changes settings, so it only runs on a local copy.' );
	process.exit( 2 );
}
const shots = process.argv.includes( '--shots' ) ? process.argv[ process.argv.indexOf( '--shots' ) + 1 ] : null;
const results = [];
const check = ( name, pass, detail = '' ) => results.push( { name, pass: !! pass, detail: String( detail ) } );

const browser = await chromium.launch();
const page = await browser.newPage();
const settings = site + '/wp-admin/options-general.php?page=sgs-consent';
const field = ( name ) => page.locator( `[name="sgs_consent_settings[${ name }]"]` );
const visitor = async () => {
	const context = await browser.newContext();
	const html = await ( await context.request.get( site + '/?' + Date.now() ) ).text();
	await context.close();
	return html;
};
async function save( values ) {
	await page.goto( settings );
	for ( const [ name, value ] of Object.entries( values ) ) {
		await ( typeof value === 'boolean' ? field( name ).setChecked( value ) : field( name ).fill( value ) );
	}
	await page.click( '#submit' );
	await page.waitForLoadState();
	return page.locator( '.wrap' ).innerText();
}

const blank = { heading: '', statistics_text: '', marketing_text: '', embedded_text: '', privacy_url: '', colour_background: '', colour_text: '' };
const rulesButton = '#sgs-consent-save-rules';
const holds = 'input[name^="sgs_consent_rules["][type="checkbox"]';

/* Nothing held to start with, so the banner follows the two tick boxes alone. */
async function releaseAll() {
	await page.goto( settings );
	if ( await page.locator( rulesButton ).count() ) {
		for ( const box of await page.locator( holds ).all() ) {
			await box.uncheck();
		}
		await page.click( rulesButton );
		await page.waitForLoadState();
	}
}

await page.goto( site + '/wp-login.php' );
await page.fill( '#user_login', process.env.SGS_USER );
await page.fill( '#user_pass', process.env.SGS_PASS );
await page.click( '#wp-submit', { timeout: 90000 } );
await page.waitForLoadState();

await releaseAll();
let text = await save( { ...blank, statistics: true, marketing: false, tag_id: 'gtm-abc1234' } );
check( 'a Google tag is saved in capitals', ( await field( 'tag_id' ).inputValue() ) === 'GTM-ABC1234' );
check( 'the page says it saved', /saved/i.test( await page.locator( '.notice-success, #setting-error-settings_updated' ).first().innerText() ) );

text = await save( { tag_id: '"><script>alert(1)</script>' } );
check( 'a bad Google tag is refused and the old one kept', ( await field( 'tag_id' ).inputValue() ) === 'GTM-ABC1234' && text.includes( 'should look like' ) );

text = await save( { colour_background: '#ffffff', colour_text: '#eeeeee' } );
check( 'an unreadable colour pair is refused', ( await field( 'colour_text' ).inputValue() ) === '' && text.includes( 'too hard to read' ) );

text = await save( { colour_background: '#0B3A3C', colour_text: '' } );
check( 'one colour without the other is refused', ( await field( 'colour_background' ).inputValue() ) === '' && text.includes( 'set both' ) );

await save( { heading: 'Biscuits & <b>cookies</b>?</script><img src=x>', colour_background: '#0B3A3C', colour_text: '#D5EAE5', privacy_url: 'javascript:alert(1)' } );
let html = await visitor();
check( 'custom wording shows as plain text', html.includes( 'Biscuits &amp; cookies?' ) && ! html.includes( '<img src=x>' ) );
check( 'custom colours reach the page', html.includes( '--sgs-consent-bg:#0b3a3c' ) || html.includes( '--sgs-consent-bg:#0B3A3C' ) );
check( 'a script address is not accepted as the privacy link', ! html.includes( 'javascript:alert' ) );

await save( { ...blank, statistics: false, marketing: false } );
html = await visitor();
check( 'with neither category ticked, no banner or script is on the site', ! html.includes( 'sgsConsentConfig' ) && ! html.includes( 'id="sgs-consent"' ) );
check( 'and the page says the tag is not loading', ( await page.locator( '.wrap' ).innerText() ).includes( 'not loading' ) );

await save( { ...blank, statistics: true, marketing: true, tag_id: 'G-TEST12345' } );
const waiting = page.waitForEvent( 'download' );
await page.click( 'form[action$="admin-post.php"] [type="submit"]' );
const csv = readFileSync( await ( await waiting ).path(), 'utf8' ).trim().split( '\n' );
check( 'the record downloads with its headings', csv[ 0 ].includes( 'Reference' ), csv[ 0 ] );
check( 'each record carries the words the visitor saw', csv.length === 1 || /cookies/.test( csv[ 1 ] ), csv[ 1 ] );
check( 'no record holds an address or email', ! /@|\b\d+\.\d+\.\d+\.\d+\b/.test( csv.slice( 1 ).join( '\n' ) ) );

const stranger = await browser.newContext();
const refused = await stranger.request.post( site + '/wp-admin/admin-post.php', { form: { action: 'sgs_consent_download' }, maxRedirects: 0 } );
check( 'a visitor cannot download the record', ! ( await refused.text() ).includes( 'Reference' ), refused.status() );

// The scan, as the owner runs it.
await save( { ...blank, statistics: true, marketing: false, tag_id: '' } );
const opened = [];
page.context().on( 'request', ( request ) => request.resourceType() === 'document' && opened.push( request.url() ) );
await page.goto( settings );
const config = await page.evaluate( () => window.sgsConsentScan );
check( 'the scan is given only this site’s own addresses', config.urls.length > 0 && config.urls.every( ( url ) => new URL( url ).origin === site ), config.urls );
const forged = { action: config.action, findings: JSON.stringify( { pages: 1, resources: [ { url: 'https://forged.example/x.js', type: 'script', page: '/', direct: true } ] } ) };
const noNonce = await page.context().request.post( site + '/wp-admin/admin-ajax.php', { form: forged } );
const noLogin = await stranger.request.post( site + '/wp-admin/admin-ajax.php', { form: { ...forged, _ajax_nonce: config.nonce } } );
await page.goto( settings );
check( 'results are refused without the nonce or without signing in', noNonce.status() >= 400 && noLogin.status() >= 400 && ! ( await page.locator( '.wrap' ).innerText() ).includes( 'forged.example' ), [ noNonce.status(), noLogin.status() ] );

const reloaded = page.waitForEvent( 'load', { timeout: 600000 } );
await page.click( '#sgs-consent-scan' );
await reloaded;
const rows = await page.locator( '.sgs-consent-table tbody tr' ).evaluateAll( ( all ) => all.map( ( row ) => ( { key: row.dataset.key, isNew: !! row.querySelector( '.sgs-consent-table__new' ), text: row.innerText.replace( /\s+/g, ' ' ) } ) ) );
console.log( 'scan found: ' + rows.map( ( row ) => row.key ).join( ', ' ) );
check( 'the scan lists what it found and flags it as new', rows.length > 0 && rows.filter( ( row ) => ! row.key.startsWith( 'cookie:' ) ).every( ( row ) => row.isNew ), JSON.stringify( rows ) );
check( 'no page of another site was opened as a page to scan', config.urls.every( ( url ) => url.startsWith( site ) ) );
html = await visitor();
check( 'nothing is held back before a decision', ! html.includes( 'data-sgs-hold="' ) );

const embeds = [ 'google-maps', 'youtube', 'google-analytics' ].filter( ( key ) => rows.some( ( row ) => row.key === key ) );
if ( shots ) {
	await page.setViewportSize( { width: 1440, height: 900 } );
	await page.screenshot( { path: shots + '/settings-1440-scanned.png', fullPage: true } );
}
for ( const key of embeds ) {
	await page.locator( `[name="sgs_consent_rules[${ key }][category]"]` ).selectOption( key === 'google-analytics' ? 'statistics' : 'embedded' );
	await page.locator( `[name="sgs_consent_rules[${ key }][hold]"]` ).check();
}
await page.click( rulesButton );
await page.waitForLoadState();
html = await visitor();
check( 'what the owner holds back is held on the site', embeds.length > 0 && embeds.every( ( key ) => html.includes( `data-sgs-hold="${ key }"` ) ), embeds );
check( 'the choices are shown again', embeds.length > 0 && ( await page.locator( `[name="sgs_consent_rules[${ embeds[ 0 ] }][hold]"]` ).isChecked() ) );
if ( shots ) {
	for ( const width of [ 375, 1440 ] ) {
		await page.setViewportSize( { width, height: 900 } );
		await page.screenshot( { path: `${ shots }/settings-${ width }.png`, fullPage: true } );
		check( `the settings screen does not scroll sideways at ${ width }px`, await page.evaluate( () => document.documentElement.scrollWidth <= window.innerWidth ) );
	}
}
// A second scan reads the held page and keeps the decisions.
const again = page.waitForEvent( 'load', { timeout: 600000 } );
await page.click( '#sgs-consent-scan' );
await again;
check( 'a second scan still lists what is held, with its choice', embeds.length > 0 && ( await page.locator( `[name="sgs_consent_rules[${ embeds[ 0 ] }][hold]"]` ).isChecked() ) && ! ( await page.locator( '.wrap' ).innerText() ).includes( 'Not seen in the last scan' ) );
await browser.close();

const failed = results.filter( ( result ) => ! result.pass );
failed.forEach( ( result ) => console.log( `FAIL  ${ result.name }  [${ result.detail }]` ) );
console.log( `${ site } settings: ${ results.length - failed.length } of ${ results.length } passed` );
process.exit( failed.length ? 1 : 0 );
