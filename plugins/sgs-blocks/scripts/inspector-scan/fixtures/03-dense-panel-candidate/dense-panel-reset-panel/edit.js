import { InspectorControls } from '@wordpress/block-editor';
import { PanelBody, TextControl } from '@wordpress/components';
import SgsResetPanel from '../../components/SgsResetPanel';

// SgsResetPanel stands where a reset-only ToolsPanel stood: the same rows, one small Reset.
export default function Edit( { attributes, setAttributes } ) {
	return (
		<InspectorControls>
			<PanelBody title="Reset panel inside">
				<SgsResetPanel label="Rows" resetAll={ setAttributes }>
					<TextControl label="A" onChange={ setAttributes } />
					<TextControl label="B" onChange={ setAttributes } />
					<TextControl label="C" onChange={ setAttributes } />
					<TextControl label="D" onChange={ setAttributes } />
					<TextControl label="E" onChange={ setAttributes } />
					<TextControl label="F" onChange={ setAttributes } />
					<TextControl label="G" onChange={ setAttributes } />
				</SgsResetPanel>
			</PanelBody>
		</InspectorControls>
	);
}
