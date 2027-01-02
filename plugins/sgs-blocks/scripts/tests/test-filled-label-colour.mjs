/**
 * Browser test: a floating label that has moved up because its field is filled keeps the Label colour the form or the
 * field sets, takes the theme text colour when neither does, and still takes the focus colour while typed in.
 *
 * Run: node scripts/tests/test-filled-label-colour.mjs
 */
import { chromium, read, open, render, report } from './lib/look.mjs';

const KINDS = [ 'text', 'email', 'textarea' ];
// [ form attributes, field attributes, the label's colour once the field is filled and left ].
const CASES = {
	'the form sets a Label colour': [ { labelColour: '#6b7784' }, {}, 'rgb(107, 119, 132)' ],
	'no Label colour anywhere': [ {}, {}, 'rgb(30, 30, 30)' ],
	'a field sets its own over the form': [ { labelColour: '#6b7784' }, { labelColour: '#aa0055' }, 'rgb(170, 0, 85)' ],
};

const sheets = read( 'src/blocks/form/field-sheet/style.css' );
const browser = await chromium.launch();
const failures = [];
for ( const [ name, [ formAttrs, fieldAttrs, want ] ] of Object.entries( CASES ) ) {
	const fields = KINDS.map( ( k ) => render( `form-field-${ k }`, { fieldName: k, label: k, ...fieldAttrs } ) );
	const form = render( 'form', { formId: 'contact', ...formAttrs }, { content: fields.map( ( f ) => f.html ).join( '' ) } );
	const page = await open( browser, { css: `${ sheets }*{transition:none !important}`, html: `${ form.css }${ fields.map( ( f ) => f.css ).join( '' ) }${ form.html }` } );
	for ( const k of KINDS ) {
		const field = page.locator( `.sgs-form-field--${ k } .sgs-form-field__input` );
		const label = page.locator( `.sgs-form-field--${ k } .sgs-form-field__label` );
		const colour = () => label.evaluate( ( el ) => getComputedStyle( el ).color );
		await field.fill( 'someone@example.org' );
		const focused = await colour();
		await field.blur();
		const filled = await colour();
		if ( filled !== want ) {
			failures.push( `${ name }: a filled ${ k } label is ${ filled }, want ${ want }` );
		}
		if ( focused === filled ) {
			failures.push( `${ name }: a focused ${ k } label lost its focus colour` );
		}
	}
	await page.close();
}
await browser.close();

report( 'filled label colour', failures );
