// The framework DB as /sgs-update seeds it from this checkout, for a test that reads `block_attributes.owns_css`: a private copy
// whose `owns_css` column holds every setting's `sgs.ownsCss` from block.json, the seeder's own rule (sorted, unique;
// plugins/sgs-blocks/scripts/sgs-update-v2.py::_populate_owned_css). The shared DB is only copied, never opened for writing, so a
// test sees a block.json change before the shared DB is reseeded. The caller closes the returned handle.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { DB_PATH } from '../../lib/db.mjs';

const BLOCKS = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );

export function seededDb() {
	const file = path.join( process.env.TEMP || os.tmpdir(), `owns-css-${ process.pid }.db` );
	fs.copyFileSync( DB_PATH, file );
	const rw = new DatabaseSync( file );
	rw.exec( 'UPDATE block_attributes SET owns_css = NULL' );
	for ( const dir of fs.readdirSync( BLOCKS ) ) {
		const bj = path.join( BLOCKS, dir, 'block.json' );
		if ( ! fs.existsSync( bj ) ) {
			continue;
		}
		const j = JSON.parse( fs.readFileSync( bj, 'utf8' ) );
		for ( const [ attr, spec ] of Object.entries( j.attributes || {} ) ) {
			const owns = spec?.sgs?.ownsCss;
			Array.isArray( owns ) && owns.length && rw.prepare( 'UPDATE block_attributes SET owns_css = ? WHERE block_slug = ? AND attr_name = ?' ).run( JSON.stringify( [ ...new Set( owns ) ].sort() ), j.name, attr );
		}
	}
	rw.close();
	const handle = new DatabaseSync( file, { readOnly: true } );
	// The copy (about 75 MB) goes when the test process ends; Windows deletes it only once the handle is closed.
	process.once( 'exit', () => {
		try {
			handle.isOpen && handle.close();
			[ '', '-wal', '-shm' ].forEach( ( end ) => fs.rmSync( file + end, { force: true } ) );
		} catch {
			// Another open handle keeps it: the next run is not affected.
		}
	} );
	return handle;
}
