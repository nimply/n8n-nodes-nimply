import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { nimplyApiRequest, parseJsonParameter } from '../GenericFunctions';

const BLOCKS_EXAMPLE =
	'[\n  { "type": "TEXT", "config": { "content": "## 1. Water first\\nA full glass before coffee." } },\n  { "type": "LINK", "config": { "title": "The mat I use", "url": "https://example.com/mat" } }\n]';

const BLOCKS_DESCRIPTION =
	'The guide’s content, top to bottom (at most 60 blocks), e.g. [{"type":"TEXT","config":{"content":"## Step 1\\nDo this."}}]. Block types: TEXT (## and ### headings, **bold**, *italic*, [links](https://…) and "- " lists), LINK, SECTION, GALLERY, VIDEO, EMBED, FILE (a link to a file hosted elsewhere), FAQ, FORM, PRODUCT, PRICING, COUPON, BOOKING, EVENT, COUNTDOWN, TESTIMONIAL, STATS, MESSENGER_CTA, NOTICE_BAR and CODE ({"code":"…","language":"bash"}). Settings follow the page blocks: https://developer.nimply.io/docs/link-pages#guide-pages.';

/** Guide options shared by Create (Additional Fields) and Update (Update Fields), sorted by name. */
const guideOptionFields: INodeProperties[] = [
	{
		displayName: 'Ask for Email First',
		name: 'emailGate',
		type: 'boolean',
		default: false,
		description:
			'Whether to ask readers for their email before showing the guide. Each email is saved as a lead in People.',
	},
	{
		displayName: 'Cover Image URL',
		name: 'coverUrl',
		type: 'string',
		default: '',
		description: 'An https image, or a media URL from the Media resource',
	},
	{
		displayName: 'Description',
		name: 'description',
		type: 'string',
		default: '',
		description: 'One line under the title; also shown on the guide’s card and to search engines',
	},
	{
		displayName: 'Email Form Button',
		name: 'emailGateButton',
		type: 'string',
		default: '',
		description: 'Button text on the email form (with Ask for Email First)',
	},
	{
		displayName: 'Email Form Title',
		name: 'emailGateTitle',
		type: 'string',
		default: '',
		description: 'Heading on the email form (with Ask for Email First)',
	},
	{
		displayName: 'Hide From Search Engines',
		name: 'noindex',
		type: 'boolean',
		default: false,
		description: 'Whether to ask search engines not to list the guide',
	},
	{
		displayName: 'Pinned',
		name: 'pinned',
		type: 'boolean',
		default: false,
		description: 'Whether to show the guide first on the Guides page',
	},
	{
		displayName: 'Show AI Buttons',
		name: 'aiButtons',
		type: 'boolean',
		default: true,
		description:
			'Whether to show "Continue in ChatGPT" and "Continue in Claude" under the guide. They open the AI with the guide and ask it to explain each step.',
	},
	{
		displayName: 'Slug',
		name: 'slug',
		type: 'string',
		default: '',
		placeholder: 'cold-brew-at-home',
		description:
			'The address after /guides/: 3–60 lowercase letters, digits and dashes. Defaults to one made from the title.',
	},
];

const NULLABLE_FIELDS = ['description', 'coverUrl', 'emailGateTitle', 'emailGateButton'];

export const guideProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: { resource: ['guide'] },
		},
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a guide on a Nimply Page from blocks you write (saved as a draft)',
				action: 'Create a guide page',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a guide for good',
				action: 'Delete a guide page',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get a guide with its blocks',
				action: 'Get a guide page',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List the guides of a Nimply Page',
				action: 'Get many guide pages',
			},
			{
				name: 'Publish',
				value: 'publish',
				description: 'Put a guide live and add it to the page’s Guides grid',
				action: 'Publish a guide page',
			},
			{
				name: 'Unpublish',
				value: 'unpublish',
				description: 'Take a guide offline; it stays as a draft',
				action: 'Unpublish a guide page',
			},
			{
				name: 'Update',
				value: 'update',
				description: 'Change a guide. A published guide shows the changes after you publish it again.',
				action: 'Update a guide page',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Page Name or ID',
		name: 'pageId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getLinkPages' },
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['guide'] },
		},
		description:
			'The Nimply Page (nimply.link) the guide belongs to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Guide Name or ID',
		name: 'guideId',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getGuides',
			loadOptionsDependsOn: ['pageId'],
		},
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['guide'], operation: ['get', 'update', 'delete', 'publish', 'unpublish'] },
		},
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},

	// guide:create
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['guide'], operation: ['create'] },
		},
	},
	{
		displayName: 'Blocks (JSON)',
		name: 'blocks',
		type: 'json',
		default: BLOCKS_EXAMPLE,
		displayOptions: {
			show: { resource: ['guide'], operation: ['create'] },
		},
		description: BLOCKS_DESCRIPTION,
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { resource: ['guide'], operation: ['create'] },
		},
		options: guideOptionFields,
	},

	// guide:update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { resource: ['guide'], operation: ['update'] },
		},
		options: [
			...guideOptionFields.slice(0, 1),
			{
				displayName: 'Blocks (JSON)',
				name: 'blocks',
				type: 'json',
				default: '[]',
				description: `Replaces all blocks. ${BLOCKS_DESCRIPTION} Keep a block’s ID to change it in place.`,
			},
			...guideOptionFields.slice(1),
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
			},
		],
	},
];

function assignGuideFields(body: IDataObject, fields: IDataObject, clearEmpty: boolean): void {
	for (const [key, value] of Object.entries(fields)) {
		if (key === 'blocks') continue;
		if (value === '' || value === undefined) {
			// An empty text field on Update clears it.
			if (clearEmpty && NULLABLE_FIELDS.includes(key)) body[key] = null;
			continue;
		}
		body[key] = value;
	}
}

export async function executeGuide(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	const pageId = this.getNodeParameter('pageId', i) as string;
	const base = `/v1/link-pages/${pageId}/guides`;

	if (operation === 'getAll') {
		const response = (await nimplyApiRequest.call(this, 'GET', base)) as { data: IDataObject[] };
		return response.data;
	}
	if (operation === 'create') {
		const body: IDataObject = { title: this.getNodeParameter('title', i) as string };
		const blocks = parseJsonParameter.call(this, this.getNodeParameter('blocks', i), 'Blocks', i, []);
		if (Array.isArray(blocks) && blocks.length) body.blocks = blocks;
		assignGuideFields(body, this.getNodeParameter('additionalFields', i) as IDataObject, false);
		return await nimplyApiRequest.call(this, 'POST', base, body);
	}

	const guideId = this.getNodeParameter('guideId', i) as string;
	const guideUrl = `${base}/${guideId}`;

	if (operation === 'get') return await nimplyApiRequest.call(this, 'GET', guideUrl);
	if (operation === 'delete') return await nimplyApiRequest.call(this, 'DELETE', guideUrl);
	if (operation === 'publish') return await nimplyApiRequest.call(this, 'POST', `${guideUrl}/publish`);
	if (operation === 'unpublish') {
		return await nimplyApiRequest.call(this, 'POST', `${guideUrl}/unpublish`);
	}
	if (operation === 'update') {
		const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
		const body: IDataObject = {};
		assignGuideFields(body, updateFields, true);
		if (updateFields.blocks !== undefined) {
			const blocks = parseJsonParameter.call(this, updateFields.blocks, 'Blocks', i, []);
			if (!Array.isArray(blocks)) {
				throw new NodeOperationError(this.getNode(), 'Blocks must be a JSON array', {
					itemIndex: i,
				});
			}
			// An empty list would wipe the guide; leave the blocks as they are instead.
			if (blocks.length) body.blocks = blocks;
		}
		if (Object.keys(body).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Set at least one field to update', {
				itemIndex: i,
			});
		}
		return await nimplyApiRequest.call(this, 'PATCH', guideUrl, body);
	}

	throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
		itemIndex: i,
	});
}
