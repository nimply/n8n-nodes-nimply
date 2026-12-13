import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { nimplyApiRequest } from '../GenericFunctions';

const RULE_OPERATIONS = ['addRule', 'create'];

export const commentDmProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: { resource: ['commentDm'] },
		},
		options: [
			{
				name: 'Add Rule for a Video',
				value: 'addRule',
				description:
					'People who comment a keyword on this video get a DM. Works on automations that are already on, if they watch the video’s account.',
				action: 'Add a comment to DM rule for a video',
			},
			{
				name: 'Create for a Video',
				value: 'create',
				description:
					'Create a new Comment-to-DM automation for this video. It is saved as a draft: you switch it on in the Nimply app.',
				action: 'Create a comment to DM automation for a video',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					'Find Comment-to-DM automations. With a video’s post ID, the answer says what to do next (add a rule, create one, or use a first comment).',
				action: 'Get many comment to DM automations',
			},
			{
				name: 'Remove Rule',
				value: 'removeRule',
				description: 'Remove the rule for one keyword on one video',
				action: 'Remove a comment to DM rule',
			},
		],
		default: 'getAll',
	},
	{
		displayName: 'Notice',
		name: 'commentDmNotice',
		type: 'notice',
		default:
			'Comment-to-DM sends DMs on Instagram and Facebook videos. For the same video on YouTube or TikTok, Get Many with its post ID answers with next = "first_comment": put the link in that post’s First Comment instead (see otherPostsOfThisVideo).',
		displayOptions: {
			show: { resource: ['commentDm'] },
		},
	},

	// commentDm:addRule / removeRule
	{
		displayName: 'Automation Name or ID',
		name: 'automationId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getCommentDmAutomations' },
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['commentDm'], operation: ['addRule', 'removeRule'] },
		},
		description:
			'A Comment-to-DM automation that watches the video’s account (Get Many with the post ID shows which ones do). Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},

	// commentDm:addRule / create / removeRule
	{
		displayName: 'Post ID',
		name: 'postId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['commentDm'], operation: ['addRule', 'create', 'removeRule'] },
		},
		description:
			'The Nimply post ID of the video on an Instagram or Facebook account (from Create Post or Get Many Posts). It can still be scheduled: the rule starts working when it is published.',
	},
	{
		displayName: 'Keyword',
		name: 'keyword',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'GUIDE',
		displayOptions: {
			show: { resource: ['commentDm'], operation: ['addRule', 'create', 'removeRule'] },
		},
		description: 'The word people comment to get the DM. Matched as a whole word, in any case.',
	},
	{
		displayName: 'DM Message',
		name: 'dmMessage',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['commentDm'], operation: RULE_OPERATIONS },
		},
		description:
			'The DM. When you send a link or guide, this is the opening message with a button, and the link follows when they tap it.',
	},
	{
		displayName: 'Send',
		name: 'send',
		type: 'options',
		options: [
			{
				name: 'Message Only',
				value: 'message',
				description: 'Send just the DM message',
			},
			{
				name: 'A Link',
				value: 'link',
				description: 'Send a link after they tap the button (clicks are counted)',
			},
			{
				name: 'A Guide Page',
				value: 'guide',
				description: 'Send a guide page from your Nimply Page after they tap the button',
			},
		],
		default: 'message',
		displayOptions: {
			show: { resource: ['commentDm'], operation: RULE_OPERATIONS },
		},
	},
	{
		displayName: 'Link URL',
		name: 'linkUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://',
		displayOptions: {
			show: { resource: ['commentDm'], operation: RULE_OPERATIONS, send: ['link'] },
		},
	},
	{
		displayName: 'Guide Name or ID',
		name: 'guideId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getAllGuides' },
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['commentDm'], operation: RULE_OPERATIONS, send: ['guide'] },
		},
		description:
			'A guide page on your Nimply Page. Its address is worked out when the DM is sent; if it is not published then, the DM goes without it and you are notified. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: { resource: ['commentDm'], operation: RULE_OPERATIONS },
		},
		options: [
			{
				displayName: 'Ask For Contact Details',
				name: 'collect',
				type: 'options',
				options: [
					{ name: 'No', value: 'none' },
					{ name: 'Email Address', value: 'email' },
					{ name: 'Phone Number', value: 'phone' },
				],
				default: 'none',
				description:
					'With a link or guide: ask for an email or phone number before sending it. Answers are saved as leads in People.',
			},
			{
				displayName: 'Automation Name',
				name: 'name',
				type: 'string',
				default: '',
				displayOptions: {
					show: { '/operation': ['create'] },
				},
				description: 'Defaults to a name made from the keyword',
			},
			{
				displayName: 'Button Label',
				name: 'buttonLabel',
				type: 'string',
				default: '',
				placeholder: 'Send me the link',
				description: 'With a link or guide: the button on the opening DM (max 20 characters)',
			},
			{
				displayName: 'Extra Channel Names or IDs',
				name: 'channelIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getInstagramFacebookChannels' },
				default: [],
				displayOptions: {
					show: { '/operation': ['create'] },
				},
				description:
					'More Instagram or Facebook accounts to watch. The video’s own account is always included. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Followers Only',
				name: 'followGate',
				type: 'boolean',
				default: false,
				description:
					'Whether to ask people who do not follow the account to follow first (Instagram only, with a link or guide)',
			},
			{
				displayName: 'Link Message',
				name: 'linkMessage',
				type: 'string',
				default: '',
				description: 'With a link or guide: the message sent together with the link',
			},
			{
				displayName: 'No Public Reply',
				name: 'noPublicReply',
				type: 'boolean',
				default: false,
				description: 'Whether to skip the public reply under their comment',
			},
			{
				displayName: 'Public Reply',
				name: 'publicReply',
				type: 'string',
				default: '',
				description:
					'Reply posted under their comment. Leave out for the default ("Sent! Check your DMs 📬"). Turn on No Public Reply to post none.',
			},
			{
				displayName: 'Version',
				name: 'version',
				type: 'number',
				default: 0,
				displayOptions: {
					show: { '/operation': ['addRule'] },
				},
				description:
					'The automation version you last read. If it changed since, nothing is added and you get a conflict error.',
			},
		],
	},

	// commentDm:getAll
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: {
			show: { resource: ['commentDm'], operation: ['getAll'] },
		},
		options: [
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getInstagramFacebookChannels' },
				default: '',
				description:
					'Only automations that watch this account. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Guide Name or ID',
				name: 'guideId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getAllGuides' },
				default: '',
				description:
					'With Post ID: the guide the rule will send, so the answer can suggest the same link as a first comment for the video’s YouTube or TikTok posts. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Link URL',
				name: 'linkUrl',
				type: 'string',
				default: '',
				description: 'Like Guide, for a rule that sends a plain link',
			},
			{
				displayName: 'Post ID',
				name: 'postId',
				type: 'string',
				default: '',
				description:
					'A video’s Nimply post ID. The answer then says which automations watch its account (coversPost) and what to do next: add_rule, create_automation, or first_comment (for YouTube, TikTok and other networks without DMs).',
			},
		],
	},
];

export async function executeCommentDm(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = {};
		for (const key of ['postId', 'channelId', 'guideId', 'linkUrl']) {
			if (filters[key]) qs[key] = filters[key];
		}
		// Return the whole answer: with a post ID, `next`, `post`, `firstComment`
		// and `otherPostsOfThisVideo` sit next to the list.
		return await nimplyApiRequest.call(this, 'GET', '/v1/comment-dm-automations', {}, qs);
	}

	const postId = this.getNodeParameter('postId', i) as string;
	const keyword = this.getNodeParameter('keyword', i) as string;

	if (operation === 'removeRule') {
		const automationId = this.getNodeParameter('automationId', i) as string;
		return await nimplyApiRequest.call(
			this,
			'DELETE',
			`/v1/comment-dm-automations/${automationId}/rules`,
			{},
			{ postId, keyword },
		);
	}

	if (operation === 'addRule' || operation === 'create') {
		const body: IDataObject = {
			postId,
			keyword,
			dmMessage: this.getNodeParameter('dmMessage', i) as string,
		};
		const send = this.getNodeParameter('send', i) as string;
		if (send === 'link') body.linkUrl = this.getNodeParameter('linkUrl', i) as string;
		if (send === 'guide') body.guideId = this.getNodeParameter('guideId', i) as string;

		const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
		if (additionalFields.noPublicReply) {
			body.publicReply = '';
		} else if (additionalFields.publicReply) {
			body.publicReply = additionalFields.publicReply;
		}
		if (send !== 'message') {
			if (additionalFields.buttonLabel) body.buttonLabel = additionalFields.buttonLabel;
			if (additionalFields.linkMessage) body.linkMessage = additionalFields.linkMessage;
			if (additionalFields.followGate !== undefined) body.followGate = additionalFields.followGate;
			if (additionalFields.collect) body.collect = additionalFields.collect;
		}

		if (operation === 'create') {
			if (additionalFields.name) body.name = additionalFields.name;
			const channelIds = additionalFields.channelIds as string[] | undefined;
			if (Array.isArray(channelIds) && channelIds.length) body.channelIds = channelIds;
			return await nimplyApiRequest.call(this, 'POST', '/v1/comment-dm-automations', body);
		}

		if (additionalFields.version) body.version = additionalFields.version;
		const automationId = this.getNodeParameter('automationId', i) as string;
		return await nimplyApiRequest.call(
			this,
			'POST',
			`/v1/comment-dm-automations/${automationId}/rules`,
			body,
		);
	}

	throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
		itemIndex: i,
	});
}
