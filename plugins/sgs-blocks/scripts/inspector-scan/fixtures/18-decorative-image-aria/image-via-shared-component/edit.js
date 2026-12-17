import FixtureImagePicker from '../../components/FixtureImagePicker';

// PLANTED DEFECT: this block has ZERO literal <img> of its own; the image comes entirely from a shared component that
// renders one. A rule that only greps its own text for <img> is blind to this. No decorative-image/ariaLabel attribute is
// declared, so this must be flagged.
//
// The shared component is a STAND-IN named in this fixture's `_components-map.json` (the harness seam for the component map),
// not a file in src/components: the media refactor (2026-11) deleted the last real image-wrapping component (MediaPicker), so
// the live tree has nothing for this branch of the rule to resolve against. If a real component that renders an <img> returns,
// this still tests the rule's own logic, and the live map is checked by the rule's live scan.
export default function Edit( { attributes, setAttributes } ) {
	const { imageId } = attributes;
	return (
		<FixtureImagePicker
			imageId={ imageId }
			onSelect={ ( id ) => setAttributes( { imageId: id } ) }
		/>
	);
}
