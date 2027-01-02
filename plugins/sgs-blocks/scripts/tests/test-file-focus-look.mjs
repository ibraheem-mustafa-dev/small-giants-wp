/**
 * Browser test: a form's focused-field look lights the fields a visitor types in or picks from, and leaves the file
 * chooser as it rests. The file chooser keeps the keyboard ring.
 *
 * Run: node scripts/tests/test-file-focus-look.mjs
 */
import { chromium, read, open, render, report } from './lib/look.mjs';

const fields = [
	render( 'form-field-text', { fieldName: 'name', label: 'Name' } ),
	render( 'form-field-textarea', { fieldName: 'note', label: 'Note' } ),
	render( 'form-field-file', { fieldName: 'cv', label: 'CV', zoneStyle: 'native' } ),
];
const content = fields.map( ( f ) => f.html ).join( '' );
const CASES = {
	'a white ground and solid edge': { fieldFocusBackground: '#ffffff', fieldFocusBorderColour: '#0a7ea8' },
	'a dashed ground, thick edge and ring': { fieldFocusBackground: '#ffeeaa', fieldFocusBorderColour: '#aa0055', fieldFocusBorderWidth: { top: '4px', right: '4px', bottom: '4px', left: '4px' }, fieldFocusRingColour: '#118833', fieldFocusRingWidth: 5 },
};

const sheets = read( 'src/blocks/form/field-sheet/style.css' );
const browser = await chromium.launch();
const failures = [];
for ( const [ name, attrs ] of Object.entries( CASES ) ) {
	const form = render( 'form', { formId: 'apply', ...attrs }, { content } );
	const page = await open( browser, { css: `${ sheets }*{transition:none !important}`, html: `${ fields.map( ( f ) => f.css ).join( '' ) }${ form.css }${ form.html }` } );
	const look = ( selector, focused ) => page.$eval( selector, ( el, focus ) => {
		focus ? el.focus() : el.blur();
		const s = getComputedStyle( el );
		return `${ s.backgroundColor } ${ s.borderTopColor } ${ s.borderTopWidth }`;
	}, focused );
	for ( const [ selector, lights ] of [ [ 'input[type=text].sgs-form-field__input', true ], [ 'textarea.sgs-form-field__input', true ], [ 'input[type=file]', false ] ] ) {
		const rest = await look( selector, false );
		const focused = await look( selector, true );
		if ( ( rest !== focused ) !== lights ) {
			failures.push( `${ name }: ${ selector } ${ lights ? 'did not light' : `changed from "${ rest }" to "${ focused }"` }` );
		}
		await look( selector, false );
	}
	await page.close();
}
await browser.close();

report( 'file focus look', failures );
