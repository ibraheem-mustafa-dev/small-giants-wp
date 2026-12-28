import { __, sprintf } from '@wordpress/i18n';
import {
	useBlockProps,
	useInnerBlocksProps,
	InspectorControls,
	useSettings,
} from '@wordpress/block-editor';
import {
	PanelBody,
	TextControl,
	SelectControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import {
	ResponsiveBoxControl,
	LinkPopoverField,
	resolveColourToken,
	SgsColourPanel,
	SgsLengthControl,
	fillRow,
	textRow,
	SgsBorderControl,
	TypographyControls,
	ResponsiveOverride,
	BOX_UNITS,
	normaliseResponsiveBox,
	SgsBoxControl,
	FlexWrapControl,
	IconPicker,
	ResponsiveBoxControls,
} from '../../components';
import { NumberControl } from '../../components/primitives';
import { hasOwnSubmit } from './form-own-submit';
import { LINK_SOURCES_PAGES } from '../../shared/link-source-options';
import ContainerWrapperControls from '../container/components/ContainerWrapperControls';
import {
	resolveTextColourPreviewStyle,
	backgroundPaintPreview,
	borderBoxPreview,
	borderWidthBoxForTier,
	sgsBorderPreview,
	typographyPreviewStyle,
	typographyPreviewCss,
	textIndentPreviewCss,
	usePreviewTier,
	BandWrap,
	wrapperPreview,
	isCssGradient,
	tierBoxLonghands,
	resolveShadowPreviewComposed,
	sgsLengthPreview,
	tierLengthPreview,
	tierValueOf,
} from '../../utils';
import FormEmbedEdit from './FormEmbedEdit';
import { FORM_CPT } from './SavedFormPicker';
import EmailSettingsPanel from './EmailSettingsPanel';
import SubmitMotionControls from './SubmitMotionControls';
import FormButtonShapeControls from './FormButtonShapeControls';
import SavedProgressPanel from './SavedProgressPanel';
import ArrivalRingPanel from './ArrivalRingPanel';
import StepSettingsPanel from './StepSettingsPanel';
import AddFieldControl, { FORM_FIELDS } from './AddFieldControl';
import metadata from './block.json';
import { spacingDefaultsFor } from '../../utils/spacing-defaults';
import ButtonLabelControls from './ButtonLabelControls';
import FieldMarksPanel from './FieldMarksPanel';
import UploadZonePanel from './UploadZonePanel';
import FieldFocusPanel from './FieldFocusPanel';
import {
	submitShadowPreviewStyle,
	submitLiftPreviewRule,
} from './submit-motion-preview';
import { formButtonShapePreviewStyle } from './button-shape-preview';
import FormButtonIconPreview, { formNavIcon } from './button-icon-preview';
import { cssLengthValue } from '../../utils/css-length';

import SgsFreeTextField from '../../components/SgsFreeTextField';
import FormSentPreview from './canvas-sent-view';
import SentViewLookPanel, { MessageLookControls } from './SentViewLookPanel';
import AuthoredText from '../../components/AuthoredText';
import { QUERY_MOBILE, QUERY_TABLET } from '../../utils/breakpoints';
import { ALL_BORDER_STYLES } from '../../components/BorderStyleControl';
import {
	borderColourStates,
	borderRadiusTiers,
	borderRadiusWriter,
	borderWidthBox,
} from '../../utils/border-control-props';
import {
	borderFirstValue,
	borderGradientForTier,
	borderPropertyList,
} from '../../utils/border-sides';
const SUBMIT_ALIGN_OPTIONS = [
	{ label: __( 'Right (default)', 'sgs-blocks' ), value: '' },
	{ label: __( 'Left', 'sgs-blocks' ), value: 'start' },
	{ label: __( 'Centre', 'sgs-blocks' ), value: 'center' },
	{ label: __( 'Right', 'sgs-blocks' ), value: 'end' },
	{
		label: __( 'Space between (note left, buttons right)', 'sgs-blocks' ),
		value: 'space-between',
	},
];

const VALIDATION_DISPLAY_OPTIONS = [
	{ label: __( 'Browser popup and inline messages', 'sgs-blocks' ), value: 'both' },
	{ label: __( 'Inline messages only', 'sgs-blocks' ), value: 'inline' },
	{ label: __( 'Browser popup only', 'sgs-blocks' ), value: 'browser' },
];

const VALID_FIELD_LOOK_OPTIONS = [
	{ label: __( 'Green border and tick', 'sgs-blocks' ), value: 'tick' },
	{ label: __( 'Keep the resting look', 'sgs-blocks' ), value: 'none' },
];

const FIELD_COLUMNS_FROM_OPTIONS = [
	{ label: __( '560px (default)', 'sgs-blocks' ), value: '560' },
	{ label: __( '480px', 'sgs-blocks' ), value: '480' },
	{ label: __( '400px', 'sgs-blocks' ), value: '400' },
	{ label: __( '320px', 'sgs-blocks' ), value: '320' },
];

const SUBMIT_STYLE_OPTIONS = [
	{ label: __( 'Primary', 'sgs-blocks' ), value: 'primary' },
	{ label: __( 'Accent', 'sgs-blocks' ), value: 'accent' },
	{ label: __( 'Success', 'sgs-blocks' ), value: 'success' },
];

/**
 * sgs/form's editor, chosen by where the block sits (Spec 42 §9): inside a
 * saved form (`sgs_form`) it is the field builder below; everywhere else it
 * embeds a saved form (FormEmbedEdit.js).
 *
 * @param {Object} props Block edit props.
 * @return {JSX.Element} The editor for this context.
 */
export default function Edit( props ) {
	const postType = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return editor && typeof editor.getCurrentPostType === 'function'
			? editor.getCurrentPostType()
			: null;
	}, [] );

	return FORM_CPT === postType ? (
		<FormDefinitionEdit { ...props } />
	) : (
		<FormEmbedEdit { ...props } />
	);
}

function FormDefinitionEdit( { attributes, setAttributes, clientId } ) {
	const {
		formId,
		formName,
		submitLabel,
		submitStyle,
		successMessage,
		successRedirect,
		honeypot,
		storeSubmissions,
		requireLogin,
		rateLimit,
		notifyEmail,
		confirmationEmail,
		confirmationSubject,
		confirmationMessage,
		submitColour,
		submitBackground,
		submitBackgroundHover,
		submitBackgroundHoverGradient,
		submitPadding,
		submitMinHeight,
		submitAlign,
		stretchButtonsNarrow,
		actionsFlexWrap,
		fieldBackground,
		fieldTextColour,
		fieldPlaceholderColour,
		fieldBorderColour,
		fieldBorderWidth,
		fieldBorderStyle,
		fieldBorderRadius,
		fieldPadding,
		fieldMinHeight,
		fieldTextareaMinHeight,
		progressBarColour,
		progressBarColourGradient,
		progressBarColourHover,
		progressBarColourHoverGradient,
		savedProgress,
		savedProgressDotColour,
		savedProgressLabel,
		fieldColumnsFrom,
		prevColourBackground,
		prevColourBackgroundHover,
		prevColourBackgroundGradient,
		prevColourBackgroundHoverGradient,
		nextColourBackground,
		nextColourBackgroundHover,
		nextColourBackgroundGradient,
		nextColourBackgroundHoverGradient,
		tileBorderColour,
		tileBorderColourGradient,
		fileLabelBorderColour,
		fileLabelBorderColourGradient,
		fileLabelBackgroundColour,
		fileLabelBackgroundColourHover,
		fileLabelBackgroundColourGradient,
		fileLabelBackgroundColourHoverGradient,
	} = attributes;
	const sentView = 'replace' === attributes.successDisplay;
	// The padding round what shows after a send: the sent view, or the message box when the form stays.
	const sentPaddingControl = ( label ) => (
		<ResponsiveBoxControl
			label={ label }
			defaults={ spacingDefaultsFor( 'sgs/form', 'successPadding' ) }
			presets
			values={ {
				base: attributes.successPadding?.desktop ?? {},
				tablet: attributes.successPadding?.tablet ?? {},
				mobile: attributes.successPadding?.mobile ?? {},
			} }
			onChange={ ( tier, next ) =>
				setAttributes( {
					successPadding: {
						...( attributes.successPadding ?? {} ),
						[ 'base' === tier ? 'desktop' : tier ]: next,
					},
				} )
			}
		/>
	);
	// render.php: validFieldLook "none" keeps a correctly filled field's resting look.
	const validPlain = 'none' === attributes.validFieldLook;

	// A form holding its own submit button (an sgs/button set as a submit button) shows no built-in one, as render.php.
	const ownSubmit = useSelect(
		( select ) =>
			hasOwnSubmit( select( 'core/block-editor' ).getBlocks( clientId ) ),
		[ clientId ]
	);

	const formSlug = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return editor && typeof editor.getEditedPostSlug === 'function'
			? editor.getEditedPostSlug()
			: '';
	}, [] );

	// Auto-generate formId from clientId on first insert.
	useEffect( () => {
		if ( ! formId ) {
			setAttributes( {
				formId: `form-${ clientId.substr( 0, 8 ) }`,
			} );
		}
	}, [ formId, clientId, setAttributes ] );

	// submitColour/submitBackground/progressBarColour's DesignTokenPickers
	// have no `linked` prop, so they always store a raw CSS value, never a
	// slug -- resolveColourToken() (not colourVar(), which is slug-only) is
	// the correct resolver. Mirrors render.php's scoped `.sgs-form__button
	// --submit`/`.sgs-form__progress` rules (render.php:211-241).
	const [ palette ] = useSettings( 'color.palette' );
	// submitColourGradient (gradient rollout finish, 2026-09-04) — the
	// gradient sibling wins over the flat submitColour when set+valid, same
	// precedence as render.php's sgs_resolve_text_colour_or_gradient().
	const submitTextPreviewStyle = resolveTextColourPreviewStyle(
		submitColour,
		attributes.submitColourGradient,
		( val ) => resolveColourToken( val, palette ) || undefined
	);
	// The device the canvas previews; every tier-aware preview below reads it.
	const previewTier = usePreviewTier();
	const navIconPresent = !! formNavIcon( attributes );
	const navIconClass = navIconPresent ? ' sgs-form__button--has-icon' : '';
	const progressSampleWidth =
		'completed' === attributes.progressFill ? '33%' : '67%';
	const submitButtonStyle = {
		...submitTextPreviewStyle,
		...backgroundPaintPreview(
			submitBackground,
			attributes.submitBackgroundGradient,
			palette
		),
		padding:
			submitPadding && Object.values( submitPadding ).some( Boolean )
				? [ 'top', 'right', 'bottom', 'left' ]
						.map( ( side ) => submitPadding[ side ] || '0' )
						.join( ' ' )
				: undefined,
		minHeight: submitMinHeight ? `${ submitMinHeight }px` : undefined,
		...submitShadowPreviewStyle( attributes, palette ),
		...formButtonShapePreviewStyle(
			attributes,
			'submit',
			palette,
			previewTier,
			{ full: false }
		),
	};
	const progressBarStyle = backgroundPaintPreview(
		progressBarColour,
		progressBarColourGradient,
		palette
	);

	// prevColourBackground(Gradient) canvas preview (2026-09-05) — CHECK A
	// finding. render.php's `.sgs-form__button--prev` mechanism
	// (sgs_button_element_style_css( $attributes, 'prev', … )) already paints
	// this correctly on the frontend; the editor canvas never rendered a
	// Previous-button element at all (multi-step "previous" state has no
	// natural moment to show without real step navigation), same gap the
	// Submit button preview below was built to close. Resting state only —
	// the Hover-suffixed siblings are already canvas-exempted, same doctrine
	// as every other hover value this session.
	const prevButtonStyle = {
		...backgroundPaintPreview(
			prevColourBackground,
			prevColourBackgroundGradient,
			palette
		),
		...formButtonShapePreviewStyle(
			attributes,
			'prev',
			palette,
			previewTier
		),
	};

	// Next-button canvas preview: the twin of the Previous preview above (resting state only).
	const nextButtonStyle = {
		...backgroundPaintPreview(
			nextColourBackground,
			nextColourBackgroundGradient,
			palette
		),
		...formButtonShapePreviewStyle(
			attributes,
			'next',
			palette,
			previewTier
		),
	};

	// GROUND-TRUTH: render.php's tile and upload-zone rules (sgs_border_element_decls() for
	// the borders, sgs_fill_states_css() for the zone fill). RESTING state only — the Hover-suffixed siblings are
	// already canvas-exempted. tileBorderColour(Gradient) paints
	// `.sgs-form-tile` and fileLabelBorderColour(Gradient)/
	// fileLabelBackgroundColour(Gradient) paint `.sgs-form-field__file-label` —
	// BOTH elements are rendered by CHILD blocks (sgs/form-field-tiles /
	// sgs/form-field-file) nested inside this block's own InnerBlocks tree, not
	// by sgs/form's own JSX. A plain inline `style` prop on this block's own
	// markup cannot reach a child block's DOM, so this mirrors render.php's
	// `.{uid} .sgs-form-tile{…}` scoped rule with a `clientId`-scoped `<style>`
	// tag instead — same shape as the frontend's own scoped `<style>` block,
	// just keyed to the editor's per-instance identity rather than the
	// render-time uid hash. Border-gradient mirroring is the same
	// `border-image` APPROXIMATION `borderPaintPreview()` documents (the real
	// frontend paints a masked `::before` ring via `sgs_border_gradient_css()`,
	// which a static `<style>` string can't reproduce faithfully).
	const formPreviewScope = `sgs-form-editor-${ clientId }`;

	// A border colour setting as the `border-color` value of the previewed device: one colour, or one per side.
	const borderColourOf = ( value, fill ) =>
		borderPropertyList(
			value,
			previewTier,
			( one ) => resolveColourToken( one, palette ),
			fill
		);
	const borderPaintDecl = ( colour, gradientValue ) => {
		const gradient = borderGradientForTier(
			gradientValue,
			previewTier,
			colour
		);
		if ( isCssGradient( gradient ) ) {
			return `border-image:${ gradient } 1;`;
		}
		const paint = borderColourOf( colour );
		return paint ? `border-color:${ paint };` : '';
	};
	const tileBorderPreviewDecl = borderPaintDecl(
		tileBorderColour,
		tileBorderColourGradient
	);
	const fileLabelBorderPreviewDecl = borderPaintDecl(
		fileLabelBorderColour,
		fileLabelBorderColourGradient
	);

	const fileLabelBackgroundPreviewDecl = isCssGradient(
		fileLabelBackgroundColourGradient
	)
		? `background-image:${ fileLabelBackgroundColourGradient };`
		: resolveColourToken( fileLabelBackgroundColour, palette )
		? `background-color:${ resolveColourToken(
				fileLabelBackgroundColour,
				palette
		  ) };`
		: '';

	const formPreviewCss = [
		tileBorderPreviewDecl &&
			`.${ formPreviewScope } .sgs-form-tile{${ tileBorderPreviewDecl }}`,
		( fileLabelBorderPreviewDecl || fileLabelBackgroundPreviewDecl ) &&
			`.${ formPreviewScope } .sgs-form-field__file-label{${ fileLabelBorderPreviewDecl }${ fileLabelBackgroundPreviewDecl }}`,
	]
		.filter( Boolean )
		.join( '' );

	/*
	 * submitBackgroundHover(Gradient) + progressBarColourHover(Gradient) canvas
	 * mirror (CHECK A, 2026-09-06). render.php:220-228/300-308 already paint
	 * both hover pairs on the frontend — submitBackgroundHover via
	 * sgs_fill_decls() feeding sgs_emit_state_colour_css()'s real
	 * `:hover`/`:focus-visible` rule, progressBarColourHover via
	 * sgs_custom_property_gradient_decls() feeding style.css's
	 * `.sgs-form__progress-bar:hover,:focus-visible` rule (style.css:567-571) —
	 * the editor canvas never showed either because nothing outside the two
	 * controls read the Hover attrs. Same shape as the tileBorder/fileLabel
	 * preview above: a formPreviewScope-scoped `<style>` tag with a real
	 * `:hover,:focus-visible` rule, resolved via the same resolveColourToken +
	 * isCssGradient() test already used throughout this file.
	 *
	 * `!important` is required here (and nowhere else in this file) because
	 * the RESTING preview above sets the SAME background-color/-image
	 * properties as an inline `style` prop on the same element
	 * (submitButtonStyle/progressBarStyle) — an inline declaration always
	 * out-ranks an external stylesheet rule for the same property regardless
	 * of `:hover` matching, so without it this rule would parse correctly and
	 * still never paint whenever a resting colour is also set (the common
	 * case).
	 */
	const submitBgHoverDecl = isCssGradient( submitBackgroundHoverGradient )
		? `background-image:${ submitBackgroundHoverGradient } !important;background-color:transparent !important;`
		: resolveColourToken( submitBackgroundHover, palette )
		? `background-color:${ resolveColourToken(
				submitBackgroundHover,
				palette
		  ) } !important;`
		: '';

	const progressBarHoverDecl = isCssGradient( progressBarColourHoverGradient )
		? `background-image:${ progressBarColourHoverGradient } !important;`
		: resolveColourToken( progressBarColourHover, palette )
		? `background-color:${ resolveColourToken(
				progressBarColourHover,
				palette
		  ) } !important;`
		: '';

	/*
	 * Field style group canvas mirror: render.php's `.uid .sgs-form-field__input`
	 * rules. The field controls are rendered by CHILD blocks, so (like the tile and
	 * file-label mirrors above) this is a formPreviewScope-scoped `<style>` tag, not
	 * an inline style. Border colour and placeholder colour ride as the same custom
	 * properties the frontend uses, so style.css's own rules read them. A set height
	 * is the height, even below 44px, as render.php prints it.
	 */
	const fieldTier = ( obj, tier ) =>
		obj && 'object' === typeof obj
			? obj[ tier ] ??
			  ( 'mobile' === tier
					? obj.tablet ?? obj.desktop
					: 'tablet' === tier
					? obj.desktop
					: undefined )
			: undefined;
	const hasValue = ( v ) => '' !== v && null !== v && undefined !== v;
	const fieldBox = ( box ) =>
		box && 'object' === typeof box && Object.values( box ).some( hasValue )
			? [ 'top', 'right', 'bottom', 'left' ]
					.map( ( side ) => box[ side ] || '0' )
					.join( ' ' )
			: '';
	const fieldCorners = ( box ) =>
		box && 'object' === typeof box && Object.values( box ).some( hasValue )
			? [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ]
					.map( ( c ) => box[ c ] || '0' )
					.join( ' ' )
			: '';
	// A stored value is a bare number (px) or a CSS length string; it is the height, as render.php prints it.
	const fieldPx = ( v ) =>
		hasValue( v )
			? Number.isFinite( Number( v ) )
				? `${ Number( v ) }px`
				: String( v )
			: '';
	const fieldHeight = fieldPx;
	const fieldBorderDecls = borderBoxPreview(
		fieldBorderWidth,
		fieldBorderStyle,
		previewTier
	);
	const fieldBackgroundValue = resolveColourToken( fieldBackground, palette );
	const fieldTextValue = resolveColourToken( fieldTextColour, palette );
	const labelColourValue = resolveColourToken(
		attributes.labelColour,
		palette
	);
	const legendColourValue = resolveColourToken(
		attributes.legendColour,
		palette
	);
	const consentColourValue = resolveColourToken(
		attributes.consentColour,
		palette
	);
	const requiredMarkValue = resolveColourToken(
		attributes.requiredMarkColour,
		palette
	);
	const optionalColourValue = resolveColourToken(
		attributes.optionalColour,
		palette
	);
	const fileIconBackgroundValue = resolveColourToken(
		attributes.fileIconBackground,
		palette
	);
	const fileIconColourValue = resolveColourToken(
		attributes.fileIconColour,
		palette
	);
	const stepCounterColourValue = resolveColourToken(
		attributes.stepCounterColour,
		palette
	);
	const actionsNoteColourValue = resolveColourToken(
		attributes.actionsNoteColour,
		palette
	);
	const helpTextColourCss = [
		[ attributes.helpTextColour, '' ],
		[ attributes.helpTextColourHover, ':hover' ],
	]
		.filter( ( [ colour ] ) => colour )
		.map( ( [ colour, state ] ) =>
			[ '.sgs-form-field__help', '.sgs-form-field__file-hint' ]
				.map(
					( target ) => `.${ formPreviewScope } ${ target }${ state }`
				)
				.join( ',' )
				.concat( `{color:${ resolveColourToken( colour, palette ) };}` )
		)
		.join( '' );
	const actionsNoteMarginValue = tierLengthPreview(
		attributes.actionsNoteMarginRight,
		previewTier
	);
	const actionsNoteMaxWidthValue = tierLengthPreview(
		attributes.actionsNoteMaxWidth,
		previewTier
	);
	const trackColourValue = resolveColourToken(
		attributes.progressTrackColour,
		palette
	);
	const stepNumberInactiveValue = resolveColourToken(
		attributes.stepNumberInactiveBackground,
		palette
	);
	const stepNumberInactiveColourValue = resolveColourToken(
		attributes.stepNumberInactiveColour,
		palette
	);
	const stepNumberDoneBg = resolveColourToken(
		attributes.stepNumberCompletedBackground,
		palette
	);
	const stepNumberDoneColour = resolveColourToken(
		attributes.stepNumberCompletedColour,
		palette
	);
	// The sticky buttons row at the previewed device, as render.php prints it where sticky is on.
	const stickyOn = !! tierValueOf( attributes.actionsSticky, previewTier );
	const stickyBg = resolveColourToken(
		attributes.actionsStickyBackground,
		palette
	);
	const stickyBorder = resolveColourToken(
		borderFirstValue(
			attributes.actionsStickyBorderColour,
			previewTier,
			'top'
		),
		palette
	);
	const stickyBleed = sgsLengthPreview( attributes.actionsStickyBleed );
	const markGapValue = tierLengthPreview(
		attributes.requiredMarkGap,
		previewTier
	);
	const fileIconBoxValue = tierLengthPreview(
		attributes.fileIconBoxSize,
		previewTier
	);
	const fileIconSizeValue = tierLengthPreview(
		attributes.fileIconSize,
		previewTier
	);
	const stickyShadow = resolveShadowPreviewComposed(
		attributes.actionsStickyShadow,
		attributes.actionsStickyShadowColour
	);
	const stickyPadding = Object.entries(
		tierBoxLonghands(
			attributes.actionsStickyPadding,
			previewTier,
			'padding'
		)
	)
		.map(
			( [ prop, val ] ) =>
				`${ prop.replace(
					/[A-Z]/g,
					( c ) => `-${ c.toLowerCase() }`
				) }:${ val };`
		)
		.join( '' );
	const stickyDecls = stickyOn
		? `position:sticky;bottom:0;z-index:5;background-color:${
				stickyBg || 'transparent'
		  };${ stickyBorder ? `border-top:1px solid ${ stickyBorder };` : '' }${
				stickyBleed ? `margin-inline:calc(-1 * ${ stickyBleed });` : ''
		  }${
				stickyShadow ? `box-shadow:${ stickyShadow };` : ''
		  }${ stickyPadding }`
		: '';
	const fieldEdgeValue = borderColourOf(
		fieldBorderColour,
		'var(--wp--preset--color--border, #ccc)'
	);
	const fieldHolderValue = resolveColourToken(
		fieldPlaceholderColour,
		palette
	);
	const errorColourValue = resolveColourToken( attributes.errorColour, palette );
	const errorTintValue = resolveColourToken( attributes.errorFieldBackground, palette );
	const fieldVars = [
		fieldEdgeValue && `--sgs-field-edge-colour:${ fieldEdgeValue };`,
		errorColourValue && `--sgs-error-border:${ errorColourValue };`,
		errorTintValue && `--sgs-error-bg:${ errorTintValue };`,
		fieldHolderValue &&
			`--sgs-field-placeholder-colour:${ fieldHolderValue };`,
	]
		.filter( Boolean )
		.join( '' );
	const fieldSel = `.${ formPreviewScope } .sgs-form-field__input`;
	// A floating label starts at the field's left padding plus its left border, as render.php prints it.
	const labelPadLeft = fieldPx(
		{
			desktop: [ 'desktop' ],
			tablet: [ 'tablet', 'desktop' ],
			mobile: [ 'mobile', 'tablet', 'desktop' ],
		}[ previewTier ]
			?.map( ( tier ) => fieldPadding?.[ tier ]?.left )
			.find( hasValue )
	);
	const labelEdgeBox = borderWidthBoxForTier( fieldBorderWidth, previewTier );
	const labelEdgeLeft = labelEdgeBox
		? fieldPx( labelEdgeBox.left ) || '0px'
		: '1px';
	const fieldTierDecls = ( tier ) =>
		[
			fieldBox( fieldTier( fieldPadding, tier ) ) &&
				`padding:${ fieldBox( fieldTier( fieldPadding, tier ) ) };`,
			fieldCorners( fieldTier( fieldBorderRadius, tier ) ) &&
				`border-radius:${ fieldCorners(
					fieldTier( fieldBorderRadius, tier )
				) };`,
		]
			.filter( Boolean )
			.join( '' );
	const fieldSingleSel = `.${ formPreviewScope } input.sgs-form-field__input,.${ formPreviewScope } select.sgs-form-field__input`;
	const fieldTextareaSel = `.${ formPreviewScope } textarea.sgs-form-field__input`;
	const fieldHeightRule = ( tier, selector, source ) =>
		fieldHeight( fieldTier( source, tier ) )
			? `${ selector }{min-height:${ fieldHeight(
					fieldTier( source, tier )
			  ) };}`
			: '';
	const fieldBaseDecls = [
		fieldBackgroundValue && `background-color:${ fieldBackgroundValue };`,
		fieldTextValue && `color:${ fieldTextValue };`,
		fieldBorderDecls.borderStyle &&
			`border-style:${ fieldBorderDecls.borderStyle };`,
		fieldBorderDecls.borderWidth &&
			`border-width:${ fieldBorderDecls.borderWidth };`,
		fieldTierDecls( 'desktop' ),
	]
		.filter( Boolean )
		.join( '' );
	const submitAlignValue = {
		start: 'flex-start',
		center: 'center',
		end: 'flex-end',
		'space-between': 'space-between',
	}[ submitAlign ];
	const fieldPreviewCss = [
		fieldVars && `.${ formPreviewScope }{${ fieldVars }}`,
		labelPadLeft &&
			`.${ formPreviewScope }{--sgs-form-label-rest-left:calc(${ labelPadLeft } + ${ labelEdgeLeft });}`,
		fieldBaseDecls && `${ fieldSel }{${ fieldBaseDecls }}`,
		fieldHeightRule( 'desktop', fieldSingleSel, fieldMinHeight ),
		fieldHeightRule( 'desktop', fieldTextareaSel, fieldTextareaMinHeight ),
		fieldTierDecls( 'tablet' ) !== fieldTierDecls( 'desktop' ) &&
			`@media${ QUERY_TABLET }{${ fieldSel }{${ fieldTierDecls(
				'tablet'
			) }}}`,
		fieldTierDecls( 'mobile' ) !== fieldTierDecls( 'tablet' ) &&
			`@media${ QUERY_MOBILE }{${ fieldSel }{${ fieldTierDecls(
				'mobile'
			) }}}`,
		fieldHeightRule( 'mobile', fieldSingleSel, fieldMinHeight ) !==
			fieldHeightRule( 'desktop', fieldSingleSel, fieldMinHeight ) &&
			`@media${ QUERY_MOBILE }{${ fieldHeightRule(
				'mobile',
				fieldSingleSel,
				fieldMinHeight
			) }}`,
		fieldHeightRule(
			'mobile',
			fieldTextareaSel,
			fieldTextareaMinHeight
		) !==
			fieldHeightRule(
				'desktop',
				fieldTextareaSel,
				fieldTextareaMinHeight
			) &&
			`@media${ QUERY_MOBILE }{${ fieldHeightRule(
				'mobile',
				fieldTextareaSel,
				fieldTextareaMinHeight
			) }}`,
		submitAlignValue &&
			`.${ formPreviewScope } .sgs-form__actions{justify-content:${ submitAlignValue };}`,
		actionsFlexWrap &&
			`.${ formPreviewScope } .sgs-form__actions{flex-wrap:${ actionsFlexWrap };}`,
	]
		.filter( Boolean )
		.join( '' );

	const formHoverPreviewCss = [
		submitLiftPreviewRule(
			`.${ formPreviewScope } .sgs-form__button--submit`,
			attributes
		),
		submitBgHoverDecl &&
			`.${ formPreviewScope } .sgs-form__button--submit:hover,.${ formPreviewScope } .sgs-form__button--submit:focus-visible{${ submitBgHoverDecl }}`,
		progressBarHoverDecl &&
			`.${ formPreviewScope } .sgs-form__progress-bar:hover,.${ formPreviewScope } .sgs-form__progress-bar:focus-visible{${ progressBarHoverDecl }}`,
	]
		.filter( Boolean )
		.join( '' );

	// Typography, spacing, border, radius, max-width, layout and the content band the wrapper paints on the form's outer element.
	const trackHeightValue = tierLengthPreview(
		attributes.progressTrackHeight,
		previewTier
	);
	const statusGapValue = tierLengthPreview(
		attributes.statusRowGap,
		previewTier
	);
	const actionsSpaceValue = tierLengthPreview(
		attributes.actionsTopPadding,
		previewTier
	);
	const actionsMarginValue = tierLengthPreview(
		attributes.actionsTopMargin,
		previewTier
	);
	// The divider above the buttons row: one length is its top line, a box or a per-device object gives the device's top side.
	const actionsBorderWidth = tierLengthPreview(
		{
			desktop: borderFirstValue(
				attributes.actionsBorderTopWidth,
				previewTier,
				'top'
			),
		},
		'desktop'
	);
	const actionsBorderColour =
		resolveColourToken(
			borderFirstValue(
				attributes.actionsBorderTopColour,
				previewTier,
				'top'
			),
			palette
		) || 'currentcolor';
	const actionsBorderStyle =
		borderFirstValue(
			attributes.actionsBorderTopStyle,
			previewTier,
			'top'
		) || 'solid';
	const actionsGapValue = tierLengthPreview(
		attributes.actionsGap,
		previewTier
	);
	const actionsAlignValue = tierValueOf(
		attributes.actionsAlignItems,
		previewTier
	);
	const indentPreviewCss = textIndentPreviewCss(
		attributes,
		'',
		`.${ formPreviewScope }`,
		previewTier
	);
	const wrapper = wrapperPreview( attributes, previewTier, palette );

	// Label and field typography on the canvas. Both elements are rendered by the
	// child field blocks, so (like the field style group above) the declarations
	// ride a formPreviewScope-scoped <style> rule at the same (0,2,0) specificity
	// render.php's scoped rule has. typographyPreviewStyle() is the twin of
	// sgs_typography_css_rule() for each prefix.
	const typographyDecls = ( style ) =>
		Object.entries( style )
			.map( ( [ prop, value ] ) => [
				prop.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` ),
				String( value ).replace( /[{}<>;]/g, '' ),
			] )
			.filter( ( [ , value ] ) => '' !== value )
			.map( ( [ prop, value ] ) => `${ prop }:${ value };` )
			.join( '' );
	// The upload zone's box and its icon holder's corners, as render.php prints them through sgs_border_element_decls()
	// and sgs_emit_responsive_css() (the zone's border colour is fileLabelBorderPreviewDecl above).
	const zoneBoxDecls = [
		typographyDecls(
			sgsBorderPreview(
				{
					widthValues: attributes.fileLabelBorderWidth,
					styleValue: attributes.fileLabelBorderStyle,
					radiusValues: attributes.fileLabelBorderRadius,
				},
				previewTier,
				palette
			)
		),
		typographyDecls(
			tierBoxLonghands(
				attributes.fileLabelPadding,
				previewTier,
				'padding'
			)
		),
		tierLengthPreview( attributes.fileLabelGap, previewTier ) &&
			`gap:${ tierLengthPreview(
				attributes.fileLabelGap,
				previewTier
			) };`,
	]
		.filter( Boolean )
		.join( '' );
	const zoneIconRadiusDecls = typographyDecls(
		sgsBorderPreview(
			{ radiusValues: attributes.fileIconRadius },
			previewTier,
			palette
		)
	);
	const labelTypographyDecls = typographyDecls(
		typographyPreviewStyle( attributes, 'label', previewTier )
	);
	const fieldTypographyDecls = typographyDecls(
		typographyPreviewStyle( attributes, 'field', previewTier )
	);
	// Tile icon, tile label, consent text, review term and answer, help, error,
	// file status, review heading and step label are emitted by child blocks,
	// field-render-helpers.php or by view.js, and the submit button is the canvas-only preview
	// below, so each gets a scoped rule through typographyPreviewCss().
	const sentIconRaw = tierValueOf( attributes.successIconSize, previewTier );
	const sentIconSize = Number.isFinite( Number( sentIconRaw ?? '' ) )
		? sentIconRaw && `${ Number( sentIconRaw ) }px`
		: cssLengthValue( sentIconRaw );
	const sentPadding = typographyDecls(
		tierBoxLonghands( attributes.successPadding, previewTier, 'padding' )
	);
	const sentAlign = tierValueOf(
		attributes.successHeadingTextAlign,
		previewTier
	);
	// The sent view's frames, spacing and widths, as includes/forms/sent-view.php prints them.
	// Only the values that are set.
	const sentDecls = ( style ) =>
		typographyDecls(
			Object.fromEntries(
				Object.entries( style ).filter( ( [ , value ] ) => value )
			)
		);
	const sentFrame = ( { width, style, colour, radius, shadow, tint } ) =>
		sentDecls( {
			...sgsBorderPreview(
				{
					widthValues: borderWidthBox( width ),
					styleValue: style,
					colourValue: colour,
					radiusValues: radius,
				},
				previewTier,
				palette
			),
			boxShadow: resolveShadowPreviewComposed( shadow, tint ),
		} );
	const sentSpace = ( value ) => tierLengthPreview( value, previewTier );
	const sentRules = [
		[
			'sent',
			sentFrame( {
				width: attributes.successBorderWidth,
				style: attributes.successBorderStyle,
				colour: attributes.successBorderColour,
				radius: attributes.successBorderRadius,
				shadow: attributes.successShadow,
				tint: attributes.successShadowColour,
			} ),
		],
		[
			'sent-icon',
			sentFrame( {
				width: attributes.successIconBorderWidth,
				style: attributes.successIconBorderStyle,
				colour: attributes.successIconBorderColour,
				radius: attributes.successIconBorderRadius,
				shadow: attributes.successIconShadow,
				tint: attributes.successIconShadowColour,
			} ),
		],
		[
			'sent',
			sentDecls( {
				backgroundColor: resolveColourToken(
					attributes.successBackground,
					palette
				),
				maxWidth: cssLengthValue( attributes.successMaxWidth ),
				marginInline: attributes.successMaxWidth ? 'auto' : undefined,
			} ),
		],
		[
			'sent-icon',
			attributes.successIconRotate
				? `rotate:${ Number( attributes.successIconRotate ) }deg;`
				: '',
		],
		[
			'sent-heading',
			sentDecls( {
				marginTop: sentSpace( attributes.successHeadingMarginTop ),
			} ),
		],
		[
			'message--success',
			sentDecls( {
				marginTop: sentSpace( attributes.successTextMarginTop ),
				maxWidth:
					'none' === attributes.successTextMaxWidth
						? 'none'
						: cssLengthValue( attributes.successTextMaxWidth ),
			} ),
		],
		[
			'button--reset',
			sentDecls( {
				marginTop: sentSpace( attributes.successResetMarginTop ),
				minHeight: attributes.successResetMinHeight
					? `${ attributes.successResetMinHeight }px`
					: undefined,
			} ),
		],
	].map(
		( [ part, decls ] ) =>
			decls && `.${ formPreviewScope } .sgs-form__${ part }{${ decls }}`
	);
	const typographyPreviewRules = [
		labelTypographyDecls &&
			`.${ formPreviewScope } .sgs-form-field__label{${ labelTypographyDecls }}`,
		fieldTypographyDecls && `${ fieldSel }{${ fieldTypographyDecls }}`,
		typographyPreviewCss(
			attributes,
			'tileIcon',
			`.${ formPreviewScope } .sgs-form-tile__icon`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'tileLabel',
			`.${ formPreviewScope } .sgs-form-tile__label`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'consent',
			`.${ formPreviewScope } .sgs-form-field__consent-text`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'reviewTerm',
			`.${ formPreviewScope } .sgs-form-review__term`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'submit',
			`.${ formPreviewScope } .sgs-form__button--submit`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'navButton',
			`.${ formPreviewScope } .sgs-form__button--prev,.${ formPreviewScope } .sgs-form__button--next`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'helpText',
			`.${ formPreviewScope } .sgs-form-field__help,.${ formPreviewScope } .sgs-form-field__file-hint`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'errorText',
			`.${ formPreviewScope } .sgs-form-field__error,.${ formPreviewScope } .sgs-form-field__error-message`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'fileStatus',
			`.${ formPreviewScope } .sgs-form-file__preview,.${ formPreviewScope } .sgs-form-file__progress`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'optional',
			`.${ formPreviewScope } .sgs-form-field__optional`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'fileButton',
			`.${ formPreviewScope } .sgs-form-field__file-button`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'filePrompt',
			`.${ formPreviewScope } .sgs-form-field__file-label`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'gridColHeading',
			`.${ formPreviewScope } .sgs-form-field__column-heading`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'gridRowHeading',
			`.${ formPreviewScope } .sgs-form-field__row-heading`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'stepNumber',
			`.${ formPreviewScope } .sgs-form__progress-step-number`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'reviewHeading',
			`.${ formPreviewScope } .sgs-form-review__heading`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'reviewDetail',
			`.${ formPreviewScope } .sgs-form-review__detail`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'stepLabel',
			`.${ formPreviewScope } .sgs-form__progress-step-label`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'stepCounter',
			`.${ formPreviewScope } .sgs-form__step-counter`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'savedNotice',
			`.${ formPreviewScope } .sgs-form__saved-notice`,
			previewTier
		),
		actionsNoteColourValue &&
			`.${ formPreviewScope } .sgs-form__actions-note{color:${ actionsNoteColourValue };}`,
		helpTextColourCss,
		typographyPreviewCss(
			attributes,
			'actionsNote',
			`.${ formPreviewScope } .sgs-form__actions-note`,
			previewTier
		),
		actionsNoteMarginValue &&
			`.${ formPreviewScope } .sgs-form__actions-note{margin-right:${ actionsNoteMarginValue };}`,
		actionsNoteMaxWidthValue &&
			`.${ formPreviewScope } .sgs-form__actions-note{max-width:${ actionsNoteMaxWidthValue };}`,
		labelColourValue &&
			`.${ formPreviewScope } .sgs-form-field__label{color:${ labelColourValue };}`,
		legendColourValue &&
			`.${ formPreviewScope } legend.sgs-form-field__label{color:${ legendColourValue };}`,
		typographyPreviewCss(
			attributes,
			'legend',
			`.${ formPreviewScope } legend.sgs-form-field__label`,
			previewTier
		),
		consentColourValue &&
			`.${ formPreviewScope } .sgs-form-field__consent-text{color:${ consentColourValue };}`,
		...[
			[
			'sgs-form-field__column-heading',
			'color',
			attributes.gridColHeadingColour,
		],
		[ 'sgs-form__saved-notice', 'color', attributes.savedNoticeColour ],
		[ 'sgs-form-file__progress', 'color', attributes.fileProgressColour ],
		[ 'sgs-form-field__file-button', 'color', attributes.fileButtonColour ],
		[
			'sgs-form-field__file-button',
			'border-color',
			attributes.fileButtonBorderColour,
		],
		].map( ( [ part, property, token ] ) => {
			const value = resolveColourToken( token, palette );
			return value
				? `.${ formPreviewScope } .${ part }{${ property }:${ value };}`
				: '';
		} ),
		// The sent view, as includes/forms/sent-view.php::sgs_form_sent_css() prints it.
		...[
			[ 'sent-heading', 'color', attributes.successHeadingColour ],
			[ 'message--success', 'color', attributes.successTextColour ],
			[ 'sent-icon', 'color', attributes.successIconColour ],
			[
				'sent-icon',
				'background-color',
				attributes.successIconBackground,
			],
		].map( ( [ part, property, token ] ) => {
			const colour = resolveColourToken( token, palette );
			return (
				colour &&
				`.${ formPreviewScope } .sgs-form__${ part }{${ property }:${ colour };}`
			);
		} ),
		sentPadding &&
			`.${ formPreviewScope } .sgs-form__sent{${ sentPadding }}`,
		sentIconSize &&
			`.${ formPreviewScope } .sgs-form__sent-icon{width:${ sentIconSize };height:${ sentIconSize };}`,
		sentAlign &&
			`.${ formPreviewScope } .sgs-form__sent{text-align:${ sentAlign };}.${ formPreviewScope } .sgs-form__sent-icon,.${ formPreviewScope } .sgs-form__message--success{margin-left:${
				'left' === sentAlign ? 0 : 'auto'
			};margin-right:${ 'right' === sentAlign ? 0 : 'auto' };}`,
		...sentRules,
		typographyPreviewCss(
			attributes,
			'successHeading',
			`.${ formPreviewScope } .sgs-form__sent-heading`,
			previewTier
		),
		typographyPreviewCss(
			attributes,
			'successText',
			`.${ formPreviewScope } .sgs-form__message--success`,
			previewTier
		),
		requiredMarkValue &&
			`.${ formPreviewScope } .sgs-form-field__required{color:${ requiredMarkValue };}`,
		optionalColourValue &&
			`.${ formPreviewScope } .sgs-form-field__optional{color:${ optionalColourValue };}`,
		markGapValue &&
			`.${ formPreviewScope } .sgs-form-field__required,.${ formPreviewScope } .sgs-form-field__optional{margin-inline-start:${ markGapValue };}`,
		fileIconBackgroundValue &&
			`.${ formPreviewScope } .sgs-form-field__file-icon{background-color:${ fileIconBackgroundValue };}`,
		fileIconColourValue &&
			`.${ formPreviewScope } .sgs-form-field__file-icon{color:${ fileIconColourValue };}`,
		fileIconBoxValue &&
			`.${ formPreviewScope } .sgs-form-field__file-icon{width:${ fileIconBoxValue };height:${ fileIconBoxValue };}`,
		fileIconSizeValue &&
			`.${ formPreviewScope } .sgs-form-field__file-icon svg{width:${ fileIconSizeValue };height:${ fileIconSizeValue };}`,
		zoneBoxDecls &&
			`.${ formPreviewScope } .sgs-form-field__file-label{${ zoneBoxDecls }}`,
		zoneIconRadiusDecls &&
			`.${ formPreviewScope } .sgs-form-field__file-icon{${ zoneIconRadiusDecls }}`,
		tierValueOf( attributes.requiredMarkHidden, previewTier ) &&
			`.${ formPreviewScope } .sgs-form-field__required{display:none;}`,
		stepCounterColourValue &&
			`.${ formPreviewScope } .sgs-form__step-counter{color:${ stepCounterColourValue };}`,
		trackColourValue &&
			`.${ formPreviewScope } .sgs-form__progress{background-color:${ trackColourValue };}`,
		( trackColourValue || trackHeightValue ) &&
			`.${ formPreviewScope } .sgs-form__progress{border-radius:999px;overflow:hidden;}`,
		trackHeightValue &&
			`.${ formPreviewScope } .sgs-form__progress{height:${ trackHeightValue };}.${ formPreviewScope } .sgs-form__progress-bar{height:100%;}`,
		stepNumberInactiveValue &&
			`.${ formPreviewScope } .sgs-form__progress-step:not(.sgs-form__progress-step--active):not(.sgs-form__progress-step--completed) .sgs-form__progress-step-number{background-color:${ stepNumberInactiveValue };}`,
		stepNumberInactiveColourValue &&
			`.${ formPreviewScope } .sgs-form__progress-step:not(.sgs-form__progress-step--active):not(.sgs-form__progress-step--completed) .sgs-form__progress-step-number{color:${ stepNumberInactiveColourValue };}`,
		attributes.stepNumberActiveBorderWidth &&
			`.${ formPreviewScope } .sgs-form__progress-step--active .sgs-form__progress-step-number,.${ formPreviewScope } .sgs-form__progress-step--completed .sgs-form__progress-step-number{border-width:${ attributes.stepNumberActiveBorderWidth };}`,
		( stepNumberDoneBg || stepNumberDoneColour ) &&
			`.${ formPreviewScope } .sgs-form__progress-step--completed .sgs-form__progress-step-number{${
				stepNumberDoneBg
					? `background-color:${ stepNumberDoneBg };border-color:${ stepNumberDoneBg };`
					: ''
			}${
				stepNumberDoneColour ? `color:${ stepNumberDoneColour };` : ''
			}}`,
		stickyDecls &&
			`.${ formPreviewScope } .sgs-form__actions{${ stickyDecls }}`,
		actionsMarginValue &&
			`.${ formPreviewScope } .sgs-form__actions{margin-top:${ actionsMarginValue };}`,
		// The same declarations and custom properties render.php prints (its sticky-off reset reads the properties).
		actionsBorderWidth &&
			`.${ formPreviewScope } .sgs-form__actions{border-top:${ actionsBorderWidth } ${ actionsBorderStyle } ${ actionsBorderColour };--sgs-form-actions-border-width:${ actionsBorderWidth };--sgs-form-actions-border-style:${ actionsBorderStyle };--sgs-form-actions-border-colour:${ actionsBorderColour };}`,
		actionsSpaceValue &&
			`.${ formPreviewScope } .sgs-form__actions{--sgs-form-actions-space:${ actionsSpaceValue };}`,
		statusGapValue &&
			`.${ formPreviewScope } .sgs-form__status-row{row-gap:${ statusGapValue };}`,
		attributes.statusRowMarginBottom &&
			`.${ formPreviewScope } .sgs-form__status-row{margin-bottom:${ attributes.statusRowMarginBottom };}`,
		tierValueOf( attributes.stepCounterNameHidden, previewTier ) &&
			`.${ formPreviewScope } .sgs-form__step-counter-name{display:none;}`,
		tierValueOf( attributes.stepNamesHidden, previewTier ) &&
			`.${ formPreviewScope } .sgs-form__progress-step-label{display:none;}`,
		attributes.statusRowWrap &&
			`.${ formPreviewScope } .sgs-form__status-row{flex-wrap:${ attributes.statusRowWrap };}`,
		resolveColourToken( attributes.stepLabelColour, palette ) &&
			`.${ formPreviewScope } .sgs-form__progress-step:not(.sgs-form__progress-step--active) .sgs-form__progress-step-label{color:${ resolveColourToken(
				attributes.stepLabelColour,
				palette
			) };}`,
		resolveColourToken( attributes.stepLabelColourActive, palette ) &&
			`.${ formPreviewScope } .sgs-form__progress-step--active .sgs-form__progress-step-label{color:${ resolveColourToken(
				attributes.stepLabelColourActive,
				palette
			) };}`,
		( resolveColourToken( attributes.stepLabelColourCompleted, palette ) ||
			attributes.stepLabelFontWeightCompleted ) &&
			`.${ formPreviewScope } .sgs-form__progress-step.sgs-form__progress-step--completed .sgs-form__progress-step-label{${
				resolveColourToken(
					attributes.stepLabelColourCompleted,
					palette
				)
					? `color:${ resolveColourToken(
							attributes.stepLabelColourCompleted,
							palette
					  ) };`
					: ''
			}${
				attributes.stepLabelFontWeightCompleted
					? `font-weight:${ attributes.stepLabelFontWeightCompleted };`
					: ''
			}}`,
		actionsGapValue &&
			`.${ formPreviewScope } .sgs-form__actions{gap:${ actionsGapValue };}`,
		[ 'flex-start', 'center', 'flex-end', 'stretch', 'baseline' ].includes(
			actionsAlignValue
		) &&
			`.${ formPreviewScope } .sgs-form__actions{align-items:${ actionsAlignValue };}`,
		tierValueOf( attributes.nextButtonFill, previewTier ) &&
			`.${ formPreviewScope } .sgs-form__button--next,.${ formPreviewScope } .sgs-form__button--submit{flex:1 1 0%;}`,
		attributes.navIconStrokeWidth > 0 &&
			`.${ formPreviewScope } .sgs-form__button-icon svg{stroke-width:${ attributes.navIconStrokeWidth };}`,
		navIconPresent &&
			`.${ formPreviewScope } .sgs-form__button--has-icon{gap:${
				cssLengthValue( attributes.navIconGap ) || '10px'
			};}`,
	]
		.filter( Boolean )
		.join( '' );

	const blockProps = useBlockProps( {
		style: {
			...wrapper.style,
			...typographyPreviewStyle( attributes, '', previewTier ),
			...tierBoxLonghands( attributes.margin, previewTier, 'margin' ),
		},
		className: `sgs-form ${ formPreviewScope }${
			fieldColumnsFrom && '560' !== fieldColumnsFrom
				? ` sgs-form--field-cols-${ fieldColumnsFrom }`
				: ''
		}${
			false === stretchButtonsNarrow ? ' sgs-form--no-narrow-stretch' : ''
		}${
			'inline' === attributes.stepLayout
				? ' sgs-form--stepper-inline'
				: ''
		}${ validPlain ? ' sgs-form--valid-plain' : '' }${
			false === attributes.errorRing ? ' sgs-form--no-error-ring' : ''
		}${
			attributes.gap &&
			Object.values( attributes.gap ).some(
				( v ) => '' !== String( v ?? '' ).trim()
			)
				? ' sgs-form--has-gap'
				: ''
		}`,
	} );

	// The blocks a form's own children may be: block.json's `allowedBlocks`, the one list. Unlike sgs/container it is
	// never relaxed to "no restriction": a form's children are always form-structural (steps, fields, review), and a stray sgs/hero dropped
	// into a form would break its step and field layout and its submission handling.
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'sgs-form__inner' },
		{
			allowedBlocks: metadata.allowedBlocks,
			template: [ [ 'sgs/form-step', { label: 'Step 1' } ] ],
			orientation: 'vertical',
			prioritizedInserterBlocks: FORM_FIELDS,
		}
	);
	// "Add field" adds to the last step (a field never sits beside the steps), or to the form when it has none.
	const fieldRoot = useSelect(
		( select ) => {
			const steps = select( 'core/block-editor' )
				.getBlocks( clientId )
				.filter( ( b ) => 'sgs/form-step' === b.name );
			return steps.length ? steps[ steps.length - 1 ].clientId : clientId;
		},
		[ clientId ]
	);

	return (
		<>
			<AddFieldControl rootClientId={ fieldRoot } />
			{ /* ONE grouped, SGS-OWNED colour panel, rendered FIRST so it
			   sits at the top of the inspector. Replaces the inline
			   `DesignTokenPicker` rows that used to sit in the "Submit
			   Button" / "Progress Bar" / "Focus State" panels below.
			   `supports.color` sub-flags are now false so WordPress
			   generates no native colour UI to overlap with this panel.
			   submitColour/submitBackground are TWO separate rows (different
			   CSS properties on the SAME element — text vs background — not
				   two states of one property). submitColour gained a hover pair
				   2026-09-07 (Task 1, colour-conformance); submitBackground still
				   has none. */ }
			<SgsColourPanel
				rows={ [
					textRow( {
						key: 'submit-text',
						label: __( 'Submit button text colour', 'sgs-blocks' ),
						attrs: {
							base: 'submitColour',
							hover: 'submitColourHover',
							gradient: 'submitColourGradient',
							hoverGradient: 'submitColourHoverGradient',
						},
						attributes,
						setAttributes,
					} ),
					{
						key: 'submit-icon',
						label: __( 'Submit button icon colour', 'sgs-blocks' ),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.submitIconColour,
								onChange: ( val ) =>
									setAttributes( {
										submitIconColour: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'submit-icon-circle',
						label: __(
							'Submit button icon circle fill',
							'sgs-blocks'
						),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: attributes.submitIconBackground,
								onChange: ( val ) =>
									setAttributes( {
										submitIconBackground: val ?? '',
									} ),
							},
						],
					},
					{
						key: 'submit-background',
						label: __(
							'Submit button background colour',
							'sgs-blocks'
						),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: submitBackground,
								onChange: ( val ) =>
									setAttributes( {
										submitBackground: val ?? '',
									} ),
								gradientValue:
									attributes.submitBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										submitBackgroundGradient: val ?? '',
									} ),
								linked: true,
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: submitBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										submitBackgroundHover: val ?? '',
									} ),
								linked: true,
								gradientValue: submitBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										submitBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'progress-bar',
						label: __( 'Progress bar colour', 'sgs-blocks' ),
						gradientCapable: true,
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: progressBarColour,
								onChange: ( val ) =>
									setAttributes( {
										progressBarColour: val ?? '',
									} ),
								linked: true,
								gradientValue: progressBarColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										progressBarColourGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: progressBarColourHover,
								onChange: ( val ) =>
									setAttributes( {
										progressBarColourHover: val ?? '',
									} ),
								linked: true,
								gradientValue: progressBarColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										progressBarColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					...( savedProgress
						? [
								{
									key: 'saved-dot',
									label: __(
										'Saved-progress dot colour',
										'sgs-blocks'
									),
									states: [
										{
											key: 'normal',
											label: __( 'Normal', 'sgs-blocks' ),
											value: savedProgressDotColour,
											onChange: ( val ) =>
												setAttributes( {
													savedProgressDotColour:
														val ?? '',
												} ),
											linked: true,
										},
									],
								},
						  ]
						: [] ),
					textRow( {
						key: 'success-text',
						label: __( 'Success message colour', 'sgs-blocks' ),
						attrs: { base: 'successTextColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'sent-panel-background',
						label: sentView
							? __( 'Sent view background colour', 'sgs-blocks' )
							: __( 'Success message background', 'sgs-blocks' ),
						attrs: { base: 'successBackground' },
						attributes,
						setAttributes,
					} ),
					...( sentView
						? [
								textRow( {
									key: 'success-heading',
									label: __(
										'Sent view heading colour',
										'sgs-blocks'
									),
									attrs: { base: 'successHeadingColour' },
									attributes,
									setAttributes,
								} ),
								textRow( {
									key: 'sent-icon',
									label: __(
										'Sent view icon colour',
										'sgs-blocks'
									),
									attrs: { base: 'successIconColour' },
									attributes,
									setAttributes,
								} ),
								fillRow( {
									key: 'sent-icon-background',
									label: __(
										'Sent view icon circle colour',
										'sgs-blocks'
									),
									attrs: { base: 'successIconBackground' },
									attributes,
									setAttributes,
								} ),
						  ]
						: [] ),
					textRow( {
						key: 'next-text',
						label: __( 'Next button text colour', 'sgs-blocks' ),
						attrs: {
							base: 'nextColourText',
							hover: 'nextColourTextHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'prev-text',
						label: __(
							'Previous button text colour',
							'sgs-blocks'
						),
						attrs: {
							base: 'prevColourText',
							hover: 'prevColourTextHover',
						},
						attributes,
						setAttributes,
					} ),
					{
						key: 'prev-button-background',
						label: __(
							'Previous button background colour',
							'sgs-blocks'
						),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: prevColourBackground,
								onChange: ( val ) =>
									setAttributes( {
										prevColourBackground: val ?? '',
									} ),
								linked: true,
								gradientValue: prevColourBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										prevColourBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: prevColourBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										prevColourBackgroundHover: val ?? '',
									} ),
								linked: true,
								gradientValue:
									prevColourBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										prevColourBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'next-button-background',
						label: __(
							'Next button background colour',
							'sgs-blocks'
						),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: nextColourBackground,
								onChange: ( val ) =>
									setAttributes( {
										nextColourBackground: val ?? '',
									} ),
								linked: true,
								gradientValue: nextColourBackgroundGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										nextColourBackgroundGradient: val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: nextColourBackgroundHover,
								onChange: ( val ) =>
									setAttributes( {
										nextColourBackgroundHover: val ?? '',
									} ),
								linked: true,
								gradientValue:
									nextColourBackgroundHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										nextColourBackgroundHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					{
						key: 'file-label-background',
						label: __(
							'File upload background colour',
							'sgs-blocks'
						),
						states: [
							{
								key: 'normal',
								label: __( 'Normal', 'sgs-blocks' ),
								value: fileLabelBackgroundColour,
								onChange: ( val ) =>
									setAttributes( {
										fileLabelBackgroundColour: val ?? '',
									} ),
								linked: true,
								gradientValue:
									fileLabelBackgroundColourGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										fileLabelBackgroundColourGradient:
											val ?? '',
									} ),
							},
							{
								key: 'hover',
								label: __( 'Hover', 'sgs-blocks' ),
								value: fileLabelBackgroundColourHover,
								onChange: ( val ) =>
									setAttributes( {
										fileLabelBackgroundColourHover:
											val ?? '',
									} ),
								linked: true,
								gradientValue:
									fileLabelBackgroundColourHoverGradient,
								onGradientChange: ( val ) =>
									setAttributes( {
										fileLabelBackgroundColourHoverGradient:
											val ?? '',
									} ),
							},
						],
					},
					fillRow( {
						key: 'field-background',
						label: __( 'Field background colour', 'sgs-blocks' ),
						attrs: { base: 'fieldBackground' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'field-focus-background',
						label: __(
							'Focused field background colour',
							'sgs-blocks'
						),
						attrs: { base: 'fieldFocusBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-focus-border',
						label: __(
							'Focused field border colour',
							'sgs-blocks'
						),
						attrs: { base: 'fieldFocusBorderColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-focus-ring',
						label: __( 'Focus ring colour', 'sgs-blocks' ),
						attrs: { base: 'fieldFocusRingColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-label-floated',
						label: __(
							'Floated label colour (focused)',
							'sgs-blocks'
						),
						attrs: { base: 'labelFloatedColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-text',
						label: __( 'Field text colour', 'sgs-blocks' ),
						attrs: { base: 'fieldTextColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-label',
						label: __( 'Field label colour', 'sgs-blocks' ),
						attrs: { base: 'labelColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-legend',
						label: __( 'Group heading colour', 'sgs-blocks' ),
						attrs: { base: 'legendColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'consent-text',
						label: __( 'Consent text colour', 'sgs-blocks' ),
						attrs: { base: 'consentColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'required-mark',
						label: __( 'Required mark colour', 'sgs-blocks' ),
						attrs: { base: 'requiredMarkColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'optional-tag',
						label: __( 'Optional tag colour', 'sgs-blocks' ),
						attrs: { base: 'optionalColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'file-icon-background',
						label: __(
							'Upload zone icon background',
							'sgs-blocks'
						),
						attrs: { base: 'fileIconBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'file-icon-colour',
						label: __( 'Upload zone icon colour', 'sgs-blocks' ),
						attrs: { base: 'fileIconColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-counter',
						label: __( 'Step counter colour', 'sgs-blocks' ),
						attrs: { base: 'stepCounterColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'help-text',
						label: __( 'Help text colour', 'sgs-blocks' ),
						attrs: {
							base: 'helpTextColour',
							hover: 'helpTextColourHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'column-heading',
						label: __( 'Grid column heading colour', 'sgs-blocks' ),
						attrs: {
							base: 'gridColHeadingColour',
							hover: 'gridColHeadingColourHover',
						},
						attributes,
						setAttributes,
					} ),
					...( savedProgress
						? [
								textRow( {
									key: 'saved-notice',
									label: __(
										'Saved-progress notice colour',
										'sgs-blocks'
									),
									attrs: {
										base: 'savedNoticeColour',
										hover: 'savedNoticeColourHover',
									},
									attributes,
									setAttributes,
								} ),
						  ]
						: [] ),
					textRow( {
						key: 'file-button-text',
						label: __( 'Choose file text colour', 'sgs-blocks' ),
						attrs: {
							base: 'fileButtonColour',
							hover: 'fileButtonColourHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'file-button-border',
						label: __( 'Choose file border colour', 'sgs-blocks' ),
						attrs: {
							base: 'fileButtonBorderColour',
							hover: 'fileButtonBorderColourHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'file-progress',
						label: __( 'Uploading message colour', 'sgs-blocks' ),
						attrs: {
							base: 'fileProgressColour',
							hover: 'fileProgressColourHover',
						},
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'actions-note',
						label: __( 'Note beside the buttons colour', 'sgs-blocks' ),
						attrs: { base: 'actionsNoteColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'progress-track',
						label: __( 'Progress track colour', 'sgs-blocks' ),
						attrs: { base: 'progressTrackColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-label-active',
						label: __( 'Active step label colour', 'sgs-blocks' ),
						attrs: { base: 'stepLabelColourActive' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-label-inactive',
						label: __( 'Inactive step label colour', 'sgs-blocks' ),
						attrs: { base: 'stepLabelColour' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-label-completed',
						label: __(
							'Completed step label colour',
							'sgs-blocks'
						),
						attrs: { base: 'stepLabelColourCompleted' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'step-number-inactive',
						label: __(
							'Inactive step number background',
							'sgs-blocks'
						),
						attrs: { base: 'stepNumberInactiveBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-number-inactive-colour',
						label: __(
							'Inactive step number colour',
							'sgs-blocks'
						),
						attrs: { base: 'stepNumberInactiveColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'step-number-completed-bg',
						label: __(
							'Completed step number background',
							'sgs-blocks'
						),
						attrs: { base: 'stepNumberCompletedBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'step-number-completed-colour',
						label: __(
							'Completed step number colour',
							'sgs-blocks'
						),
						attrs: { base: 'stepNumberCompletedColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'actions-sticky-bg',
						label: __(
							'Sticky buttons row background',
							'sgs-blocks'
						),
						attrs: { base: 'actionsStickyBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'error-colour',
						label: __( 'Error colour (border, label, message)', 'sgs-blocks' ),
						attrs: { base: 'errorColour' },
						attributes,
						setAttributes,
					} ),
					fillRow( {
						key: 'error-field-background',
						label: __( 'Wrong field tint', 'sgs-blocks' ),
						attrs: { base: 'errorFieldBackground' },
						attributes,
						setAttributes,
					} ),
					textRow( {
						key: 'field-placeholder',
						label: __( 'Field placeholder colour', 'sgs-blocks' ),
						attrs: { base: 'fieldPlaceholderColour' },
						attributes,
						setAttributes,
					} ),
				] }
			/>
			<InspectorControls>
				<PanelBody initialOpen={ false } title={ __( 'Form Settings', 'sgs-blocks' ) }>
					{ /* Inside a saved form the Form ID is the form's slug (Spec 42 §2);
					   render.php stamps it onto the form when a page embeds it. */ }
					<p className="sgs-form__identity">
						{ sprintf(
							/* translators: %s: the saved form's slug. */
							__(
								'Form ID: %s (the form’s URL slug; submissions are filed under it).',
								'sgs-blocks'
							),
							formSlug ||
								__( 'set when first published', 'sgs-blocks' )
						) }
					</p>
					<TextControl
						label={ __( 'Form Name', 'sgs-blocks' ) }
						value={ formName }
						onChange={ ( value ) =>
							setAttributes( { formName: value } )
						}
						help={ __(
							'Human-readable name for admin display.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __(
							'Put half-width fields side by side from a form width of',
							'sgs-blocks'
						) }
						value={ fieldColumnsFrom || '560' }
						options={ FIELD_COLUMNS_FROM_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { fieldColumnsFrom: value } )
						}
						help={ __(
							'The form’s own width, not the screen’s — lower this when the form sits in a narrow column (a two-column page split, a sidebar) so Half/Third fields still pair up there.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				<PanelBody
					title={ __( 'Validation', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SelectControl
						label={ __( 'Validation errors show', 'sgs-blocks' ) }
						value={ attributes.validationDisplay || 'both' }
						options={ VALIDATION_DISPLAY_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { validationDisplay: value } )
						}
						help={ __(
							'Both: the browser’s own popup and the form’s inline messages. Inline only: the form’s own messages, with focus moved to the first wrong field (use it when the design draws its own errors). Browser popup only: the browser’s own popup and nothing drawn by the form (use it when the design shows no errors of its own). It removes the persistent error text and aria-invalid, so screen-reader users get less than with inline messages.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __( 'Ring around a wrong field', 'sgs-blocks' ) }
						checked={ false !== attributes.errorRing }
						onChange={ ( value ) =>
							setAttributes( { errorRing: value } )
						}
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={ __( 'Correctly filled fields', 'sgs-blocks' ) }
						value={ attributes.validFieldLook || 'tick' }
						options={ VALID_FIELD_LOOK_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { validFieldLook: value } )
						}
						help={ __(
							'What a field looks like after the visitor fills it correctly and moves on.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
				</PanelBody>

				<PanelBody
					title={ __( 'After sending', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsFreeTextField
						type="rich"
						multiline
						label={ __( 'Success Message', 'sgs-blocks' ) }
						value={ successMessage }
						onChange={ ( value ) =>
							setAttributes( { successMessage: value } )
						}
						help={ __(
							'Can show what the visitor entered: {field:name} (the field’s name), {field:name|there} (a fallback when it was left empty), {field:name:lower} (in lower case).',
							'sgs-blocks'
						) }
					/>
					<SelectControl
						label={ __( 'After a successful send', 'sgs-blocks' ) }
						value={ attributes.successDisplay || '' }
						options={ [
							{
								label: __(
									'Message under the form',
									'sgs-blocks'
								),
								value: '',
							},
							{
								label: __(
									'Sent view in place of the form',
									'sgs-blocks'
								),
								value: 'replace',
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { successDisplay: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						label={ __(
							'Hide what sits beside the form once sent',
							'sgs-blocks'
						) }
						help={ __(
							'Whatever shares the form’s row, such as a side panel, goes and the form takes its place.',
							'sgs-blocks'
						) }
						checked={ !! attributes.successHidesBeside }
						onChange={ ( value ) =>
							setAttributes( { successHidesBeside: value } )
						}
					/>
					{ /* Spec 35 §2 LINK standard — replaces the superseded inline
					   `SgsLinkControl` mount. `successRedirect` is a plain
					   URL string with no target/rel concept, so `searchOnly`
					   matches its existing contract exactly. */ }
					<LinkPopoverField
						label={ __( 'Success Redirect URL', 'sgs-blocks' ) }
						help={ __(
							'Optional. Redirect to this URL after successful submission.',
							'sgs-blocks'
						) }
						value={ successRedirect || '' }
						searchOnly
						linkSource={ attributes.successRedirectSource || '' }
						linkSources={ LINK_SOURCES_PAGES }
						onChange={ ( url, extra ) =>
							setAttributes( {
								successRedirect: url,
								...( extra
									? {
											successRedirectSource:
												extra.linkSource,
									  }
									: {} ),
							} )
						}
					/>
				</PanelBody>
				{ ! sentView && (
					<PanelBody
						title={ __( 'Message after sending', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SelectControl
							label={ __( 'Where it shows', 'sgs-blocks' ) }
							value={ attributes.successMessagePlace || '' }
							options={ [
								{
									label: __( 'Below the form', 'sgs-blocks' ),
									value: '',
								},
								{
									label: __(
										'Beside the send button',
										'sgs-blocks'
									),
									value: 'beside',
								},
							] }
							onChange={ ( value ) =>
								setAttributes( { successMessagePlace: value } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
						{ sentPaddingControl(
							__( 'Message box padding', 'sgs-blocks' )
						) }
						<MessageLookControls
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					</PanelBody>
				) }
				{ sentView && (
					<PanelBody
						title={ __( 'Sent view', 'sgs-blocks' ) }
						initialOpen={ false }
					>
						<SgsFreeTextField
							type="rich"
							label={ __(
								'Sent view heading',
								'sgs-blocks'
							) }
							value={ attributes.successHeading ?? '' }
							onChange={ ( value ) =>
								setAttributes( { successHeading: value } )
							}
						/>
						<SgsFreeTextField
							type="rich"
							label={ __(
								'“Send another” button label',
								'sgs-blocks'
							) }
							help={ __(
								'Brings the empty form back. It wears the Previous button’s look. Empty draws no button.',
								'sgs-blocks'
							) }
							value={ attributes.successResetLabel ?? '' }
							onChange={ ( value ) =>
								setAttributes( {
									successResetLabel: value,
								} )
							}
						/>
						{ sentPaddingControl(
							__( 'Sent view padding', 'sgs-blocks' )
						) }
						<IconPicker
							label={ __( 'Sent view icon', 'sgs-blocks' ) }
							sources={ [ 'lucide', 'custom' ] }
							value={
								attributes.successIconSvg
									? {
											source: 'custom',
											svg: attributes.successIconSvg,
									  }
									: attributes.successIcon
									? {
											source: 'lucide',
											name: attributes.successIcon,
									  }
									: null
							}
							onChange={ ( val ) =>
								setAttributes(
									val && 'custom' === val.source
										? {
												successIcon: '',
												successIconSvg:
													val.svg || '',
										  }
										: {
												successIcon: val
													? val.name
													: '',
												successIconSvg: '',
										  }
								)
							}
						/>
						<ResponsiveOverride
							label={ __(
								'Sent view icon circle size',
								'sgs-blocks'
							) }
							value={ attributes.successIconSize }
							onChange={ ( obj ) =>
								setAttributes( { successIconSize: obj } )
							}
						>
							{ ( {
								ownValue,
								effectiveValue,
								inherited,
								setOwnValue,
							} ) => (
								<SgsLengthControl
									presets={ false }
									label={ __(
										'Sent view icon circle size',
										'sgs-blocks'
									) }
									hideLabelFromVision
									value={ ownValue ?? '' }
									placeholder={
										inherited ? effectiveValue : '64px'
									}
									onChange={ ( val ) =>
										setOwnValue( val || undefined )
									}
								/>
							) }
						</ResponsiveOverride>
						<SentViewLookPanel
							attributes={ attributes }
							setAttributes={ setAttributes }
						/>
					</PanelBody>
				) }

				<PanelBody
					title={ __( 'Submission', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<p className="components-base-control__help">
						{ __(
							'Webhook URL is configured in Settings → SGS Forms for security.',
							'sgs-blocks'
						) }
					</p>
					<ToggleControl
						label={ __( 'Store Submissions', 'sgs-blocks' ) }
						checked={ storeSubmissions }
						onChange={ ( value ) =>
							setAttributes( { storeSubmissions: value } )
						}
						help={ __(
							'Save submissions to the WordPress database.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={ __( 'Honeypot Protection', 'sgs-blocks' ) }
						checked={ honeypot }
						onChange={ ( value ) =>
							setAttributes( { honeypot: value } )
						}
						help={ __(
							'Add a hidden field to catch spam bots.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={ __( 'Require Login', 'sgs-blocks' ) }
						checked={ requireLogin }
						onChange={ ( value ) =>
							setAttributes( { requireLogin: value } )
						}
						help={ __(
							'Only allow logged-in users to submit this form.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					<NumberControl
						label={ __( 'Rate Limit', 'sgs-blocks' ) }
						value={ rateLimit }
						min={ 1 }
						onChange={ ( value ) =>
							setAttributes( {
								rateLimit: parseInt( value, 10 ) || 5,
							} )
						}
						help={ __(
							'Maximum submissions allowed per IP address, per hour.',
							'sgs-blocks'
						) }
						__next40pxDefaultSize
					/>
				</PanelBody>

				<StepSettingsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<SavedProgressPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				<ArrivalRingPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>

				<EmailSettingsPanel
					notifyEmail={ notifyEmail }
					confirmationEmail={ confirmationEmail }
					confirmationSubject={ confirmationSubject }
					confirmationMessage={ confirmationMessage }
					setAttributes={ setAttributes }
				/>

				<PanelBody
					title={ __( 'Submit Button', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<ButtonLabelControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
					<SelectControl
						label={ __( 'Button Style', 'sgs-blocks' ) }
						value={ submitStyle }
						options={ SUBMIT_STYLE_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { submitStyle: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SgsBoxControl
						label={ __( 'Button Padding', 'sgs-blocks' ) }
						values={
							submitPadding && typeof submitPadding === 'object'
								? submitPadding
								: {}
						}
						units={ BOX_UNITS }
						presets
						onChange={ ( next ) =>
							setAttributes( { submitPadding: next || {} } )
						}
					/>
					<NumberControl
						label={ __(
							'Button Minimum Height (px)',
							'sgs-blocks'
						) }
						value={ submitMinHeight || '' }
						min={ 0 }
						onChange={ ( value ) =>
							setAttributes( {
								submitMinHeight: value
									? parseInt( value, 10 )
									: 0,
							} )
						}
						help={ __(
							'Leave blank for the default 44px.',
							'sgs-blocks'
						) }
						__next40pxDefaultSize
					/>
					<SelectControl
						label={ __( 'Button alignment', 'sgs-blocks' ) }
						value={ submitAlign || '' }
						options={ SUBMIT_ALIGN_OPTIONS }
						onChange={ ( value ) =>
							setAttributes( { submitAlign: value } )
						}
						help={ __(
							'A narrow form stacks the button full width unless the toggle below is off.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<ToggleControl
						label={ __(
							'Full-width buttons in narrow spaces',
							'sgs-blocks'
						) }
						checked={ false !== stretchButtonsNarrow }
						onChange={ ( value ) =>
							setAttributes( { stretchButtonsNarrow: value } )
						}
						help={ __(
							'On: a form narrower than 400px stacks the buttons full width. Off: they keep their normal width and order.',
							'sgs-blocks'
						) }
						__nextHasNoMarginBottom
					/>
					<FlexWrapControl
						label={ __( 'Wrap buttons', 'sgs-blocks' ) }
						value={ actionsFlexWrap }
						onChange={ ( value ) =>
							setAttributes( { actionsFlexWrap: value } )
						}
					/>
					<SubmitMotionControls
						attributes={ attributes }
						setAttributes={ setAttributes }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Submit button border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<FormButtonShapeControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="submit"
						name={ __( 'Submit button', 'sgs-blocks' ) }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Next button shape', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<FormButtonShapeControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="next"
						name={ __( 'Next button', 'sgs-blocks' ) }
						withPadding
						withMotion
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Previous button shape', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<FormButtonShapeControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						prefix="prev"
						name={ __( 'Previous button', 'sgs-blocks' ) }
						withPadding
						withMotion
					/>
				</PanelBody>
			</InspectorControls>

			{ /* ── Styles tab ─────────────────────────────────────────────── */ }
			<InspectorControls group="styles">
				<PanelBody
					title={ __( 'Field style', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox(
							attributes.fieldBorderWidth
						) }
						onWidthChange={ ( next ) =>
							setAttributes( { fieldBorderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.fieldBorderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { fieldBorderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __(
							'Field border colour',
							'sgs-blocks'
						) }
						colourLinked={ true }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'fieldBorderColour',
								hover: 'fieldBorderColourHover',
							},
						} ) }
						radiusValues={ borderRadiusTiers(
							attributes.fieldBorderRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'fieldBorderRadius'
						) }
					/>
					<ResponsiveOverride
						label={ __( 'Field padding', 'sgs-blocks' ) }
						value={ fieldPadding }
						onChange={ ( obj ) =>
							setAttributes( { fieldPadding: obj } )
						}
					>
						{ ( { ownValue, setOwnValue } ) => (
							<SgsBoxControl
								label={ __( 'Field padding', 'sgs-blocks' ) }
								values={
									ownValue && typeof ownValue === 'object'
										? ownValue
										: {}
								}
								units={ BOX_UNITS }
								presets
								onChange={ ( next ) =>
									setOwnValue(
										normaliseResponsiveBox( next )
									)
								}
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __( 'Field minimum height', 'sgs-blocks' ) }
						value={ fieldMinHeight }
						onChange={ ( obj ) =>
							setAttributes( { fieldMinHeight: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsLengthControl
								presets={ false }
								label={ __(
									'Field minimum height',
									'sgs-blocks'
								) }
								hideLabelFromVision
								help={ __(
									'Inputs and selects. The height you set, even below 44px; empty keeps the default 44px.',
									'sgs-blocks'
								) }
								value={ ownValue ?? '' }
								placeholder={
									inherited ? effectiveValue : '44px'
								}
								onChange={ ( val ) =>
									setOwnValue( val || undefined )
								}
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __( 'Textarea minimum height', 'sgs-blocks' ) }
						value={ fieldTextareaMinHeight }
						onChange={ ( obj ) =>
							setAttributes( { fieldTextareaMinHeight: obj } )
						}
					>
						{ ( {
							ownValue,
							effectiveValue,
							inherited,
							setOwnValue,
						} ) => (
							<SgsLengthControl
								presets={ false }
								label={ __(
									'Textarea minimum height',
									'sgs-blocks'
								) }
								hideLabelFromVision
								help={ __(
									'The height you set, even below 44px; empty keeps the default 100px.',
									'sgs-blocks'
								) }
								value={ ownValue ?? '' }
								placeholder={
									inherited ? effectiveValue : '100px'
								}
								onChange={ ( val ) =>
									setOwnValue( val || undefined )
								}
							/>
						) }
					</ResponsiveOverride>
					<ResponsiveOverride
						label={ __( 'Hide the required mark', 'sgs-blocks' ) }
						value={ attributes.requiredMarkHidden }
						onChange={ ( obj ) =>
							setAttributes( { requiredMarkHidden: obj } )
						}
					>
						{ ( {
							tier,
							ownValue,
							effectiveValue,
							setOwnValue,
						} ) => (
							<ToggleControl
								label={ __(
									'Hide the required mark on this device',
									'sgs-blocks'
								) }
								help={ __(
									'The asterisk after a required field’s label. The field is still required and still announced as required.',
									'sgs-blocks'
								) }
								checked={
									true ===
									( '' === ownValue
										? effectiveValue
										: ownValue )
								}
								onChange={ ( value ) =>
									setOwnValue(
										value
											? true
											: 'desktop' === tier
											? undefined
											: false
									)
								}
								__nextHasNoMarginBottom
							/>
						) }
					</ResponsiveOverride>
				</PanelBody>
				<FieldMarksPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<UploadZonePanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<FieldFocusPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Typography', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					{ /* One Typography panel, one target per surface. 'All text' (prefix '')
					   paints the form root and is inherited by anything the other targets
					   do not style. The rest each own an element: label is
					   `.sgs-form-field__label` (a <label>, or a <legend> on checkbox, radio
					   and tiles); field is `.sgs-form-field__input` (input, select,
					   textarea); tile icon, tile label and consent text are emitted by the
					   child field blocks; review term and answer are the <dt> and <dd> view.js
					   creates; help text, error text, file upload status, review heading and
					   step label each own the element(s) their name says; submit is
					   `.sgs-form__button--submit`. render.php emits every target through
					   sgs_typography_css_rule(). */ }
					<TypographyControls
						attributes={ attributes }
						setAttributes={ setAttributes }
						targets={ [
							{
								key: 'root',
								label: __( 'All text', 'sgs-blocks' ),
								prefix: '',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showTextIndent: true,
								showWritingMode: true,
							},
							{
								key: 'label',
								label: __( 'Label', 'sgs-blocks' ),
								prefix: 'label',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'field',
								label: __( 'Field', 'sgs-blocks' ),
								prefix: 'field',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'tileIcon',
								label: __( 'Tile icon', 'sgs-blocks' ),
								prefix: 'tileIcon',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'tileLabel',
								label: __( 'Tile label', 'sgs-blocks' ),
								prefix: 'tileLabel',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'consent',
								label: __( 'Consent text', 'sgs-blocks' ),
								prefix: 'consent',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'reviewTerm',
								label: __( 'Review term', 'sgs-blocks' ),
								prefix: 'reviewTerm',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'submit',
								label: __( 'Submit button', 'sgs-blocks' ),
								prefix: 'submit',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'navButton',
								label: __( 'Step buttons', 'sgs-blocks' ),
								prefix: 'navButton',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'helpText',
								label: __( 'Help text', 'sgs-blocks' ),
								prefix: 'helpText',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'legend',
								label: __( 'Group heading', 'sgs-blocks' ),
								prefix: 'legend',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'errorText',
								label: __( 'Error text', 'sgs-blocks' ),
								prefix: 'errorText',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'successText',
								label: __( 'Success message', 'sgs-blocks' ),
								prefix: 'successText',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							...( sentView
								? [
										{
											key: 'successHeading',
											label: __( 'Sent view heading', 'sgs-blocks' ),
											prefix: 'successHeading',
											fontSizePresets: true,
											showFontFamily: true,
											showDecoration: true,
											showTransform: true,
											showLetterSpacing: true,
											showTextAlign: true,
											showTextWrap: true,
											showTextStroke: true,
											showTextColumns: true,
											showWritingMode: true,
										},
									]
								: [] ),
							{
								key: 'fileStatus',
								label: __( 'File upload status', 'sgs-blocks' ),
								prefix: 'fileStatus',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'optional',
								label: __( 'Optional tag', 'sgs-blocks' ),
								prefix: 'optional',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'fileButton',
								label: __( 'File upload button', 'sgs-blocks' ),
								prefix: 'fileButton',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'filePrompt',
								label: __( 'File upload prompt', 'sgs-blocks' ),
								prefix: 'filePrompt',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'gridColHeading',
								label: __(
									'Grid column heading',
									'sgs-blocks'
								),
								prefix: 'gridColHeading',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'gridRowHeading',
								label: __( 'Grid row heading', 'sgs-blocks' ),
								prefix: 'gridRowHeading',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'stepNumber',
								label: __(
									'Progress step number',
									'sgs-blocks'
								),
								prefix: 'stepNumber',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'reviewHeading',
								label: __( 'Review heading', 'sgs-blocks' ),
								prefix: 'reviewHeading',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'reviewDetail',
								label: __( 'Review answer', 'sgs-blocks' ),
								prefix: 'reviewDetail',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'stepCounter',
								label: __( 'Step counter', 'sgs-blocks' ),
								prefix: 'stepCounter',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'actionsNote',
								label: __(
									'Note beside the buttons',
									'sgs-blocks'
								),
								prefix: 'actionsNote',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'savedNotice',
								label: __(
									'Saved-progress notice',
									'sgs-blocks'
								),
								prefix: 'savedNotice',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
							{
								key: 'stepLabel',
								label: __( 'Step label', 'sgs-blocks' ),
								prefix: 'stepLabel',
								fontSizePresets: true,
								showFontFamily: true,
								showDecoration: true,
								showTransform: true,
								showLetterSpacing: true,
								showTextAlign: true,
								showTextWrap: true,
								showTextStroke: true,
								showTextColumns: true,
								showWritingMode: true,
							},
						] }
					/>
				</PanelBody>
				<ResponsiveBoxControls
					attributes={ attributes }
					setAttributes={ setAttributes }
				/>
				<PanelBody
					title={ __( 'Choice tile border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						showWidth={ false }
						colourLabel={ __( 'Tile border colour', 'sgs-blocks' ) }
						colourLinked={ true }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'tileBorderColour',
								hover: 'tileBorderColourHover',
								gradient: 'tileBorderColourGradient',
								hoverGradient: 'tileBorderColourHoverGradient',
							},
						} ) }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Border', 'sgs-blocks' ) }
					initialOpen={ false }
				>
					<SgsBorderControl
						widthValues={ borderWidthBox( attributes.borderWidth ) }
						onWidthChange={ ( next ) =>
							setAttributes( { borderWidth: next } )
						}
						widthPresets={ [ '10', '20', '30' ] }
						styleValue={ attributes.borderStyle }
						onStyleChange={ ( val ) =>
							setAttributes( { borderStyle: val } )
						}
						styleOptions={ ALL_BORDER_STYLES }
						colourLabel={ __( 'Border colour', 'sgs-blocks' ) }
						colourLinked={ true }
						colourStates={ borderColourStates( {
							attributes,
							setAttributes,
							names: {
								colour: 'borderColour',
								hover: 'borderColourHover',
								gradient: 'borderColourGradient',
								hoverGradient: 'borderColourHoverGradient',
							},
						} ) }
						radiusValues={ borderRadiusTiers(
							attributes.borderRadius
						) }
						onRadiusChange={ borderRadiusWriter(
							attributes,
							setAttributes,
							'borderRadius'
						) }
					/>
				</PanelBody>
			</InspectorControls>
			<ContainerWrapperControls
				attributes={ attributes }
				setAttributes={ setAttributes }
				kind="layout"
			/>

			<div { ...blockProps }>
				{ formPreviewCss && <style>{ formPreviewCss }</style> }
				{ formHoverPreviewCss && (
					<style>{ formHoverPreviewCss }</style>
				) }
				{ fieldPreviewCss && <style>{ fieldPreviewCss }</style> }
				{ typographyPreviewRules && (
					<style>{ typographyPreviewRules }</style>
				) }
				{ indentPreviewCss && <style>{ indentPreviewCss }</style> }
				<BandWrap
					hasBandProps={ wrapper.hasBandProps }
					bandStyle={ wrapper.bandStyle }
				>
					<div { ...innerBlocksProps } />
					{ /* Editor-canvas-only submit button preview — render.php mirror.
					There is no real <form> in the editor canvas, so without this
					element neither submitLabel nor submitStyle showed any visible
					effect while editing (see render.php:351-360 for the frontend
					equivalent). type="button" so it can never submit anything.
					submitColour/submitBackground added 2026-08-13 — render.php:
					211-228 emits a real, unconditional `color`/`background-color`
					rule on this exact element; the preview had never carried it. */ }
					{ /* Saved-progress notice preview: render.php prints the same notice on the frontend. */ }
					{ attributes.stepCounter && (
						<div className="sgs-form__status-row">
							<span className="sgs-form__step-counter">
								{ (
									attributes.stepCounterLabel ||
									__( 'Step %1$d of %2$d', 'sgs-blocks' )
								)
									.replace( '%1$d', '1' )
									.replace( '%2$d', '3' ) }
								{ String(
									attributes.stepCounterNameSuffix || ''
								).includes( '%3$s' ) && (
									<span className="sgs-form__step-counter-name">
										{ attributes.stepCounterNameSuffix.replace(
											'%3$s',
											__( 'Step 1', 'sgs-blocks' )
										) }
									</span>
								) }
							</span>
						</div>
					) }
					{ savedProgress && (
						<p className="sgs-form__saved-notice">
							<span
								className="sgs-form__saved-dot"
								aria-hidden="true"
								style={
									resolveColourToken(
										savedProgressDotColour,
										palette
									)
										? {
												backgroundColor:
													resolveColourToken(
														savedProgressDotColour,
														palette
													),
										  }
										: undefined
								}
							/>
							<span className="sgs-form__saved-text">
								{ savedProgressLabel ||
									__( 'Saves as you go', 'sgs-blocks' ) }
							</span>
						</p>
					) }
					<div className="sgs-form__actions">
						{ attributes.actionsNote && (
							<span className="sgs-form__actions-note">
								<AuthoredText
									value={ attributes.actionsNote }
								/>
							</span>
						) }
						{ /* Editor-canvas-only Previous-button preview (2026-09-05) — same
						reasoning as the Submit button preview above: no real multi-step
						navigation exists in the editor canvas, so without this element
						prevColourBackground(Gradient) showed no visible effect while
						editing, even though render.php already paints it correctly via
						`.sgs-form__button--prev` (sgs_button_element_style_css()). */ }
						<button
							type="button"
							className={ `sgs-form__button sgs-form__button--prev${ navIconClass }` }
							style={ prevButtonStyle }
						>
							<FormButtonIconPreview
								attributes={ attributes }
								palette={ palette }
								tier={ previewTier }
								mirror
							/>
							<AuthoredText
								value={
									attributes.prevLabel ||
									__( 'Previous', 'sgs-blocks' )
								}
							/>
						</button>
						<button
							type="button"
							className={ `sgs-form__button sgs-form__button--next${ navIconClass }` }
							style={ nextButtonStyle }
						>
							<AuthoredText
								value={
									attributes.nextLabel ||
									__( 'Next', 'sgs-blocks' )
								}
							/>
							<FormButtonIconPreview
								attributes={ attributes }
								palette={ palette }
								tier={ previewTier }
							/>
						</button>
						{ ! ownSubmit && (
							<button
								type="button"
								className={ `sgs-form__button sgs-form__button--submit sgs-form__button--${ submitStyle }${ navIconClass }` }
								style={ submitButtonStyle }
							>
								{ 'before' === attributes.submitIconPosition && (
									<FormButtonIconPreview
										attributes={ attributes }
										palette={ palette }
										tier={ previewTier }
										submit
									/>
								) }
								<AuthoredText
									value={
										submitLabel ||
										__( 'Submit', 'sgs-blocks' )
									}
								/>
								{ 'before' !== attributes.submitIconPosition && (
									<FormButtonIconPreview
										attributes={ attributes }
										palette={ palette }
										tier={ previewTier }
										submit
									/>
								) }
							</button>
						) }
					</div>
					{ /* progressBarColour preview (2026-08-13) — render.php:230-241
					drives `--sgs-progress-colour` on `.sgs-form__progress`, but the
					real progress bar only renders once real sgs/form-step
					InnerBlocks children resolve their step list (Interactivity-API
					state, frontend only). A REPRESENTATIVE sample swatch — not the
					full stepped UI — is the honest editor-canvas equivalent, same
					pattern as this session's table-of-contents active-link preview.
					The sample sits on step 2 of 3: progressFill "current" counts that
					step (two thirds), "completed" counts only the finished one (one third). */ }
					{ ( progressBarColour ||
						progressBarColourGradient ||
						'completed' === attributes.progressFill ) && (
						<div
							className="sgs-form__progress-wrapper"
							style={ { marginTop: '12px' } }
						>
							<div className="sgs-form__progress">
								<div
									className="sgs-form__progress-bar"
									style={ {
										...progressBarStyle,
										width: progressSampleWidth,
									} }
								/>
							</div>
						</div>
					) }
					{ sentView && (
						<FormSentPreview attributes={ attributes } />
					) }
				</BandWrap>
			</div>
		</>
	);
}
