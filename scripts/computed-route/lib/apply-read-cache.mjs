// Where apply.mjs keeps its draft reads between runs: one folder per draft content and reading code, so a read taken from
// another export, or by other code, is never found.
import fs from 'node:fs';
import path from 'node:path';
import { hashTree } from '../../parity/lib/draft-cache.mjs';
import { readerCode } from './fill-read-reach.mjs';

export const applyReadDir = ( { base, handoff, route } ) => {
	const draft = fs.existsSync( handoff ) ? hashTree( handoff ).slice( 0, 12 ) : 'no-handoff';
	const code = readerCode( [ [ 'lib/apply-read.mjs', [ 'readSurface', 'readSide' ] ] ], route ? { route } : {} ).hash.slice( 0, 12 );
	return path.join( base, `${ draft }-${ code }` );
};

// A read that found none of its elements is a page that did not load as the draft: it is not kept.
export const keepable = ( read ) => Object.values( read?.facts ?? {} ).some( Boolean );
