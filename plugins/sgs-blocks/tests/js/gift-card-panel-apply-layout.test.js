/**
 * The gift card panel's Apply button keeps its own height beside a taller code field (assets/css/gift-card.css): the form is a flex
 * row, whose default stretch grows the button to the field. Run in a real browser engine with the real stylesheet.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const CSS = fs.readFileSync( path.join( __dirname, '..', '..', 'assets', 'css', 'gift-card.css' ), 'utf8' );

describe( 'gift card panel Apply layout', () => {
	test( 'the stylesheet stops the form stretching the button, and names no fixed height', () => {
		expect( CSS ).toMatch( /\.sgs-gift-card-panel__form\s*\{[^}]*align-items:\s*flex-start/ );
		expect( CSS ).toMatch( /\.sgs-gift-card-panel__apply\s*\{[^}]*align-self:\s*flex-start/ );
		expect( CSS ).not.toMatch( /\.sgs-gift-card-panel__apply\s*\{[^}]*\bheight:/ );
	} );
} );
