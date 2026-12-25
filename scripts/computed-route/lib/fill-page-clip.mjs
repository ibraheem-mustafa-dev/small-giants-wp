// The page's sideways clip for Fill (FR-48-8): a draft whose page wrapper clips sideways overflow (`overflow-x: clip` or
// `hidden` on an element covering the whole document) hides a row that runs a little past the screen. The clone has no
// element for that wrapper, so the value goes to the theme's page token (settings.custom.page.overflowX, painted on the site
// wrapper by the theme's core-blocks-critical.css), never to a block. It is always written as `clip`, which makes no scroll
// container, so sticky rows still stick. Returns { patch, entries, notes } in the shape of lib/fill-scrollbar.mjs.
import { createPatch } from './fill-state-tokens.mjs';

// reads: the draft reads ({ widths: { <width>: { <target id>: snapshot } } }). site: the client's settings.custom.page.
export function pageClipPatch( { reads, site } ) {
	const sink = createPatch();
	const notes = [];
	const clips = Object.values( reads?.widths || {} ).some( ( at ) => Object.values( at ).some( ( s ) => true === s?.pageClip ) );
	if ( clips && 'clip' === site?.overflowX ) {
		notes.push( 'the draft page wrapper clips sideways overflow: the theme\'s page overflowX token is clip already' );
	} else if ( clips ) {
		sink.set( [ 'settings', 'custom', 'page', 'overflowX' ], 'clip', { node: 'page', block: null, slot: '', state: 'page' } );
	}
	return { patch: sink.patch, entries: sink.entries, notes };
}
