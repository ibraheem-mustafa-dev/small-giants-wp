import { __, sprintf } from '@wordpress/i18n';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import QuestionPreview, {
	OptionBadgePreview,
	OptionDescriptionPreview,
	OptionDescriptionStyle,
} from './QuestionPreview';
import { useSelect } from '@wordpress/data';
import {
	PanelBody,
	TextControl,
	TextareaControl,
	SelectControl,
	ToggleControl,
	Button,
} from '@wordpress/components';
import { VStack } from '../../components/primitives';
import MediaElementPanel from '../../components/MediaElementPanel';
import ItemSlotFields from '../../components/media/ItemSlotFields.js';
import ItemSlotPicture from '../../components/media/ItemSlotPicture.js';
import { hasFile } from '../../components/media/mediaSlotWrites.js';
import AddonPricingPanel from './AddonPricingPanel';
import AnswersPanel from './AnswersPanel';
import OptionCardsPanel from '../choice-flow/OptionCardsPanel';
import { mediaSizePreviewStyle } from '../choice-flow/preview-style';
import { usePreviewTier } from '../../utils';
import ProductAttributePanel from './ProductAttributePanel';
import TitlePanel from './TitlePanel';
import VariationCoverageNotice from './VariationCoverageNotice';
import OptionPolishFields, {
	OptionDescriptionPanel,
	optionDescriptionColourRows,
	optionBadgeColourRows,
} from './OptionPolishFields';
import { SgsColourPanel, textRow } from '../../components';
import {
	OptionCardPanel,
	OptionBadgeBoxPanel,
	OptionCheckPanel,
	OptionCardStyle,
	optionCardColourRows,
} from './OptionCardPanels';

import SgsFreeTextField from '../../components/SgsFreeTextField';
// Reserved sentinel (FR-43-2 / spec brief) — "jump straight to whichever
// result step is reachable" rather than a specific sibling sgs/form-step.
/** The block's one media slot: each option's picture (Spec 49 §10.4: Source, Fit, Focal point, Width, Shape). */
const OPTION_SLOT = { prefix: 'option', kinds: [ 'image' ], context: 'item' };

const TERMINAL_SENTINEL = '__terminal__';

/**
 * Slug an option label into a stable option `value` — mirrors
 * sanitize_title()'s common case (lowercase, non-alnum collapsed to a single
 * hyphen, trimmed) closely enough for editor-time value derivation. The
 * server never trusts this value as-is; it is just the option's identity.
 *
 * @param {string} label
 * @return {string}
 */
function slugifyLabel( label ) {
	return ( label || '' )
		.toString()
		.toLowerCase()
		.trim()
		.replace( /[^a-z0-9]+/g, '-' )
		.replace( /^-+|-+$/g, '' );
}

export default function Edit( {
	attributes,
	setAttributes,
	clientId,
	context,
} ) {
	const { question, options, layout, priceGroup } = attributes;

	const previewTier = usePreviewTier();
	const blockProps = useBlockProps( {
		className: 'sgs-choice-flow-question',
		style: mediaSizePreviewStyle( attributes.optionMediaSize, previewTier ),
	} );

	// Walk up from this question block to the nearest sgs/choice-flow
	// ancestor, then list its sgs/form-step children as step-picker choices.
	// Walking (rather than assuming exactly one level, i.e. straight to the
	// parent sgs/form-step's own parent) keeps this resilient if a future
	// wrapper block is ever inserted between choice-flow and form-step.
	const stepChoices = useSelect(
		( select ) => {
			const { getBlockRootClientId, getBlock, getBlocks } =
				select( 'core/block-editor' );

			let ancestorId = getBlockRootClientId( clientId );
			let flowId = '';
			while ( ancestorId ) {
				const ancestorBlock = getBlock( ancestorId );
				if (
					ancestorBlock &&
					ancestorBlock.name === 'sgs/choice-flow'
				) {
					flowId = ancestorId;
					break;
				}
				ancestorId = getBlockRootClientId( ancestorId );
			}

			if ( ! flowId ) {
				return [];
			}

			// value is the step's 0-based DOM-order position, NOT its
			// clientId. clientId is a React-editor-only concept — WordPress's
			// parse_blocks() never includes it in the parsed block tree that
			// render.php or a runtime store receives, so a stored clientId
			// could never be resolved back to a step at render/runtime.
			// choice-flow/view.js's step engine reads this same value
			// straight off `flowRoot.querySelectorAll('.sgs-form-step')[
			// index ]` — the identical DOM-order lookup sgs/form/view.js
			// already uses for its own step indexing, so a stringified
			// index is a stable, runtime-resolvable identifier.
			return getBlocks( flowId )
				.filter( ( block ) => block.name === 'sgs/form-step' )
				.map( ( block, index ) => ( {
					label: sprintf(
						/* translators: %d: step position within the flow. */
						__( 'Step %d', 'sgs-blocks' ),
						index + 1
					),
					value: String( index ),
				} ) );
		},
		[ clientId ]
	);

	const nextStepOptions = [
		{ label: __( 'Advance to next step', 'sgs-blocks' ), value: '' },
		...stepChoices,
		{ label: __( 'Show result', 'sgs-blocks' ), value: TERMINAL_SENTINEL },
	];

	const updateOption = ( index, key, value ) => {
		const newOptions = [ ...options ];
		newOptions[ index ] = { ...newOptions[ index ], [ key ]: value };
		setAttributes( { options: newOptions } );
	};

	const removeOption = ( index ) => {
		setAttributes( { options: options.filter( ( _, i ) => i !== index ) } );
	};

	const moveOption = ( index, direction ) => {
		const targetIndex = index + direction;
		if ( targetIndex < 0 || targetIndex >= options.length ) {
			return;
		}
		const newOptions = [ ...options ];
		const [ moved ] = newOptions.splice( index, 1 );
		newOptions.splice( targetIndex, 0, moved );
		setAttributes( { options: newOptions } );
	};

	const addOption = () => {
		const newIndex = options.length + 1;
		setAttributes( {
			options: [
				...options,
				{
					label: sprintf(
						/* translators: %d: option position. */
						__( 'Option %d', 'sgs-blocks' ),
						newIndex
					),
					value: `option-${ newIndex }`,
					nextStepId: '',
					tags: [],
					helpText: '',
					addToBagNow: false,
				},
			],
		} );
	};

	return (
		<>
			<SgsColourPanel
				rows={ [
					...( attributes.intro
						? [
								textRow( {
									key: 'intro',
									label: __( 'Intro text', 'sgs-blocks' ),
									attrs: { base: 'introColour' },
									attributes,
									setAttributes,
								} ),
						  ]
						: [] ),
					...optionDescriptionColourRows( {
						attributes,
						setAttributes,
					} ),
					...optionBadgeColourRows( { attributes, setAttributes } ),
					...optionCardColourRows( { attributes, setAttributes } ),
				] }
			/>
			<InspectorControls group="settings">
				<PanelBody
					title={ __( 'Layout', 'sgs-blocks' ) }
					initialOpen
				>
					<SelectControl
						label={ __( 'Options layout', 'sgs-blocks' ) }
						value={ layout || 'grid' }
						options={ [
							{
								label: __( 'Grid (cards)', 'sgs-blocks' ),
								value: 'grid',
							},
							{
								label: __(
									'List (stacked rows)',
									'sgs-blocks'
								),
								value: 'list',
							},
						] }
						onChange={ ( val ) => setAttributes( { layout: val } ) }
						help={ __(
							'List stacks every option full-width with a smaller side-by-side image, matching a reference quiz step that lists answers vertically rather than as a card grid.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __(
							"Open the chosen option's next step underneath",
							'sgs-blocks'
						) }
						help={ __(
							'The step an option leads to shows under the question on the same screen, with its own buttons in the footer, instead of after Continue.',
							'sgs-blocks'
						) }
						checked={ !! attributes.showNextStepInline }
						onChange={ ( v ) =>
							setAttributes( { showNextStepInline: v } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
				<ProductAttributePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					clientId={ clientId }
					context={ context }
				/>
				<AddonPricingPanel
					priceGroup={ priceGroup }
					options={ options }
					setAttributes={ setAttributes }
				/>
				<AnswersPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Options', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<VStack spacing={ 4 }>
						{ options.map( ( option, index ) => (
							<VStack
								key={ index }
								spacing={ 2 }
								className="sgs-choice-flow-question__option-row"
							>
								<TextControl
									label={ __( 'Label', 'sgs-blocks' ) }
									value={ option.label || '' }
									onChange={ ( val ) => {
										const newOptions = [ ...options ];
										const nextOption = {
											...newOptions[ index ],
											label: val,
										};
										// Only auto-derive the value while it still matches the
										// slug of the PREVIOUS label — once the operator edits
										// the value directly it stops tracking the label.
										if (
											! option.value ||
											option.value ===
												slugifyLabel( option.label )
										) {
											nextOption.value =
												slugifyLabel( val );
										}
										newOptions[ index ] = nextOption;
										setAttributes( {
											options: newOptions,
										} );
									} }
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
								<TextControl
									label={ __( 'Value', 'sgs-blocks' ) }
									value={ option.value || '' }
									onChange={ ( val ) =>
										updateOption( index, 'value', val )
									}
									help={ __(
										'Machine value used in submission data',
										'sgs-blocks'
									) }
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
								<SelectControl
									label={ __( 'Goes to', 'sgs-blocks' ) }
									value={ option.nextStepId || '' }
									options={ nextStepOptions }
									onChange={ ( val ) =>
										updateOption( index, 'nextStepId', val )
									}
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
								<TextControl
									label={ __( 'Tags', 'sgs-blocks' ) }
									value={ ( option.tags || [] ).join( ', ' ) }
									onChange={ ( val ) =>
										updateOption(
											index,
											'tags',
											val
												.split( ',' )
												.map( ( tag ) => tag.trim() )
												.filter( Boolean )
										)
									}
									help={ __(
										'Only needed if this flow has more than one possible result — comma-separated. Leave blank for a single-result flow.',
										'sgs-blocks'
									) }
									__nextHasNoMarginBottom
									__next40pxDefaultSize
								/>
								{ /* FR-43-15: optional per-option picture, printed by the shared media renderer in the option card's
								     preview zone (Spec 49 §8.3). Fit and Focal point are the option's own; Width and Shape are the
								     question's (Option pictures panel). */ }
								<ItemSlotFields
									item={ option }
									prefix="option"
									slot={ OPTION_SLOT }
									focal
									label={ __( 'Picture', 'sgs-blocks' ) }
									onChange={ ( next ) => {
										const newOptions = [ ...options ];
										newOptions[ index ] = next;
										setAttributes( {
											options: newOptions,
										} );
									} }
								/>
								{ /* FR-43-16 (v1.3.0): optional per-option help text, revealed
								     by a floating '?' toggle on the option card. */ }
								<TextareaControl
									label={ __( 'Help text', 'sgs-blocks' ) }
									value={ option.helpText || '' }
									onChange={ ( val ) =>
										updateOption( index, 'helpText', val )
									}
									help={ __(
										'Optional. Shown when a visitor taps the ‘?’ on this option — leave blank for no toggle at all.',
										'sgs-blocks'
									) }
									rows={ 3 }
									__nextHasNoMarginBottom
								/>
								<ToggleControl
									label={ __(
										'Add to bag now (no add-ons)',
										'sgs-blocks'
									) }
									checked={ !! option.addToBagNow }
									onChange={ ( val ) =>
										updateOption(
											index,
											'addToBagNow',
											val
										)
									}
									help={ __(
										'Ends the flow adding the product with no add-ons — e.g. “No prescription, keep the lenses they come with”. Still route this option to a result step below.',
										'sgs-blocks'
									) }
									__nextHasNoMarginBottom
								/>
								<OptionPolishFields
									option={ option }
									index={ index }
									onChange={ updateOption }
								/>
								<VStack
									spacing={ 1 }
									className="sgs-choice-flow-question__option-row-actions"
								>
									<Button
										isSmall
										variant="secondary"
										disabled={ index === 0 }
										onClick={ () =>
											moveOption( index, -1 )
										}
									>
										{ __( 'Move up', 'sgs-blocks' ) }
									</Button>
									<Button
										isSmall
										variant="secondary"
										disabled={
											index === options.length - 1
										}
										onClick={ () => moveOption( index, 1 ) }
									>
										{ __( 'Move down', 'sgs-blocks' ) }
									</Button>
									<Button
										isDestructive
										isSmall
										onClick={ () => removeOption( index ) }
									>
										{ __( 'Remove option', 'sgs-blocks' ) }
									</Button>
								</VStack>
							</VStack>
						) ) }
						<Button isPrimary onClick={ addOption }>
							{ __( 'Add option', 'sgs-blocks' ) }
						</Button>
					</VStack>
				</PanelBody>
			</InspectorControls>
			{ /* What every option's picture shares (Spec 49 §10.4): Fit, Width and Shape. */ }
			<MediaElementPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
				prefix="option"
				blockSlug="sgs/choice-flow-question"
				blockName="sgs/choice-flow-question"
				atoms={ [ 'object-fit', 'sizing', 'shape' ] }
				context="item"
			/>
			<InspectorControls group="styles">
				<TitlePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OptionCardsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
					title={ __( 'Option pictures', 'sgs-blocks' ) }
				/>
				<OptionDescriptionPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OptionCardPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OptionBadgeBoxPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<OptionCheckPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
			</InspectorControls>

			<div { ...blockProps }>
				<VariationCoverageNotice
					attributes={ attributes }
					clientId={ clientId }
					context={ context }
				/>
				<QuestionPreview attributes={ attributes } />
				<OptionDescriptionStyle
					attributes={ attributes }
					clientId={ clientId }
				/>
				<OptionCardStyle
					attributes={ attributes }
					clientId={ clientId }
				/>
				<SgsFreeTextField
					type="rich"
					noLink
					label={ __( 'Question', 'sgs-blocks' ) }
					value={ question }
					onChange={ ( val ) => setAttributes( { question: val } ) }
					placeholder={ __(
						'Which service suits you?',
						'sgs-blocks'
					) }
					className="sgs-choice-flow-question__title-input"
				/>
				<ul
					className={ `sgs-choice-flow-question__options-preview sgs-choice-flow-question__options-preview--${
						layout || 'grid'
					}` }
				>
					{ options.map( ( option, index ) => (
						<li
							key={ index }
							className={ `sgs-choice-flow-question__option-preview${
								option.isDefault
									? ' sgs-choice-flow-question__option-preview--selected'
									: ''
							}` }
						>
							{ attributes.optionCheckShow && (
								<span
									className="sgs-choice-flow-question__option-check"
									aria-hidden="true"
								/>
							) }
							{ /* The option's own picture, ahead of the label as render.php prints it. */ }
							{ [ 'desktop', 'tablet', 'mobile' ].some(
								( device ) =>
									hasFile( option.source?.[ device ] )
							) && (
								<span className="sgs-choice-flow-question__option-media">
									<ItemSlotPicture
										attributes={ attributes }
										item={ option }
										index={ index }
										prefix={ OPTION_SLOT.prefix }
										kinds={ OPTION_SLOT.kinds }
										context={ OPTION_SLOT.context }
										uid={ `sgs-cfq-${ clientId.slice(
											0,
											8
										) }` }
									/>
								</span>
							) }
							{ option.label ||
								__( '(empty option)', 'sgs-blocks' ) }
							<OptionDescriptionPreview
								description={ option.description }
								colour={ attributes.optionDescriptionColour }
							/>
							<OptionBadgePreview
								badge={ option.badge }
								fill={ attributes.optionBadgeColour }
								textColour={ attributes.optionBadgeTextColour }
							/>
						</li>
					) ) }
				</ul>
			</div>
		</>
	);
}
