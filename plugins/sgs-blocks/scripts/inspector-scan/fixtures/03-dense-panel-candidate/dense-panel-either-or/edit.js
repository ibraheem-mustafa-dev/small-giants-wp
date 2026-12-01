import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, TextControl, ToggleControl, RangeControl, SelectControl, UnitControl } from '@wordpress/components';

// Eight controls are written, but each ternary shows one side: five are ever on screen.
export default function Edit( { attributes, setAttributes } ) {
	const { a, wide } = attributes;
	return (
		<InspectorControls>
			<PanelBody title="Either or">
				<TextControl label="A" value={ a } onChange={ setAttributes } />
				<ToggleControl label="Wide" checked={ wide } onChange={ setAttributes } />
				{ wide ? (
					<>
						<RangeControl label="B" onChange={ setAttributes } />
						<RangeControl label="C" onChange={ setAttributes } />
						<RangeControl label="D" onChange={ setAttributes } />
					</>
				) : (
					<>
						<SelectControl label="E" onChange={ setAttributes } />
						<SelectControl label="F" onChange={ setAttributes } />
						<UnitControl label="G" onChange={ setAttributes } />
					</>
				) }
			</PanelBody>
		</InspectorControls>
	);
}
