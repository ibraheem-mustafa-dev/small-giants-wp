// The saved-progress notice classified as a status label (a dot leads it) is still the form's own notice
// (lib/skeleton-form-step-parts.mjs::stepChrome; rules.formSteps.labelBlock).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stepChrome } from '../lib/skeleton-form-step-parts.mjs';

const rules = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) );
const find = ( n ) => ( n && 'object' === typeof n ? n.formSteps ?? Object.values( n ).map( find ).find( Boolean ) : null );

const roleIn = ( sibling ) => {
	const notice = { name: 'sgs/label', attributes: { text: 'Saves as you go', dot: true }, innerBlocks: [] };
	const row = { name: 'sgs/container', attributes: {}, innerBlocks: [ sibling, notice ] };
	const chrome = stepChrome( { steps: [ { label: 'One', fields: [] }, { label: 'Two', fields: [] } ], rules: find( rules ), parentOf: ( n ) => ( n === notice ? row : null ) } );
	return chrome.roleOf( notice );
};

test( 'a status label beside the step count is the saved-progress notice', () => {
	assert.equal( roleIn( { name: 'sgs/text', attributes: { text: 'Step 1 of 2' }, innerBlocks: [] } ), 'saved' );
} );

test( 'a status label in a row with no step count or button stays a label', () => {
	assert.equal( roleIn( { name: 'sgs/heading', attributes: { content: 'About you' }, innerBlocks: [] } ), null );
} );
