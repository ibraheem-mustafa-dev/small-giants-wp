// A surface whose blocks live in a saved block template and not in a post of their own: the applier (apply.mjs) reads and patches the
// template post, the way it always did for a posts page (shell `home`), through the same families a page's surface runs.
//   templateOfSurface( surface )          -> the template slug the surface's blocks live in, or null
//   ownTemplateOf( entry )                -> the slug of a surfaces.json entry that Fills and builds the whole template's tree, or null
//   templateReads( surfaces )             -> the `template:<slug>` names read-block-attrs.py takes for these surfaces
//   placeSurfaces( { surfaces, blocks } ) -> { placed, missing }: each surface's `postId` is its template's post id once the blocks are read
import { WHOLE_TREE } from './template-copies.mjs';

// A template copy whose own draft surface builds the copy's whole tree (`copy.from` fill or whole, in WHOLE_TREE), so each block of the
// surface is saved in the template. A copy made from its pages' shell or the page copy's has no draft of its own (its blocks are its pages'),
// and a template whose copy is only a shell around the post's content (`single`) holds none of the surface's blocks.
export function ownTemplateOf( entry ) {
	const slug = entry?.target?.template;
	return slug && WHOLE_TREE.includes( slug ) && [ 'fill', 'whole' ].includes( entry.copy?.from ) ? slug : null;
}

// The posts page renders through the `home` template, so a page whose shell is `home` has its blocks there.
export const templateOfSurface = ( surface ) => surface?.template ?? ( 'home' === surface?.shell ? 'home' : null );

export const templateReads = ( surfaces ) => [ ...new Set( surfaces.map( templateOfSurface ).filter( Boolean ) ) ].map( ( slug ) => `template:${ slug }` );

// `blocks` is what read-block-attrs.py returned for the posts and `templateReads( surfaces )`: `blocks.templates[ slug ]` is the saved
// template's post id (0 when the site holds none). A surface with a post keeps it when its template is not saved (as a posts page did);
// a template surface with none is listed in `missing` with the reason, and no run reads or writes it.
export function placeSurfaces( { surfaces, blocks } ) {
	const placed = [];
	const missing = [];
	for ( const surface of surfaces ) {
		const slug = templateOfSurface( surface );
		const id = slug ? blocks?.templates?.[ slug ] : 0;
		if ( id ) {
			surface.postId = id;
		}
		if ( surface.postId ) {
			placed.push( surface );
		} else {
			missing.push( { surface: surface.name, why: `the ${ slug } template is not saved on the site, so it holds none of this surface's blocks` } );
		}
	}
	return { placed, missing };
}
