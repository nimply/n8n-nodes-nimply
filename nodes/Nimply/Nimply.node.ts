import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { nimplyApiRequest, nimplyApiRequestAllItems, splitIds } from './GenericFunctions';
import { agentProperties, executeAgent } from './resources/AgentResource';
import { automationProperties, executeAutomation } from './resources/AutomationResource';
import { brandKitProperties, executeBrandKit } from './resources/BrandKitResource';
import { commentDmProperties, executeCommentDm } from './resources/CommentDmResource';
import { designProperties, executeDesign } from './resources/DesignResource';
import { executeGuide, guideProperties } from './resources/GuideResource';
import { executeIdea, ideaProperties } from './resources/IdeaResource';

async function loadChannelsByType(
	this: ILoadOptionsFunctions,
	types: string[],
): Promise<INodePropertyOptions[]> {
	const channels = (await nimplyApiRequest.call(this, 'GET', '/v1/channels')) as Array<{
		id: string;
		name: string;
		type: string;
	}>;
	return channels
		.filter((channel) => types.includes(channel.type))
		.map((channel) => ({
			name: types.length > 1 ? `${channel.name} (${channel.type})` : channel.name,
			value: channel.id,
		}));
}

/** Load a `{ data: [{ id, name, status? }] }` list endpoint as dropdown options. */
async function loadNamedList(
	this: ILoadOptionsFunctions,
	endpoint: string,
): Promise<INodePropertyOptions[]> {
	const response = (await nimplyApiRequest.call(this, 'GET', endpoint)) as {
		data?: Array<{ id: string; name?: string; label?: string; status?: string }>;
	};
	return (response.data ?? []).map((item) => {
		const name = item.name ?? item.label ?? item.id;
		return {
			name: item.status && item.status !== 'ACTIVE' ? `${name} (${item.status.toLowerCase()})` : name,
			value: item.id,
		};
	});
}

const FIRST_COMMENT_DESCRIPTION =
	'A comment the account posts on its own post a few seconds after it goes live, e.g. a link or your guide address. Works on Instagram, Facebook Pages, YouTube, LinkedIn Pages, Threads, X and TikTok; not on stories or other networks. Links show as plain text in YouTube Shorts and TikTok comments, and no network lets apps pin it, so pin it yourself in the app. Max 1,200 characters.';

const firstCommentField: INodeProperties = {
	displayName: 'First Comment',
	name: 'firstComment',
	type: 'string',
	typeOptions: { rows: 2 },
	default: '',
	description: FIRST_COMMENT_DESCRIPTION,
};

const clientTagField: INodeProperties = {
	displayName: 'Client Tag',
	name: 'client',
	type: 'string',
	default: '',
	placeholder: 'my-app',
	description:
		'A short label for the app or workflow that made the post (lowercase letters, digits and dashes, up to 40 characters). Get Many Posts can filter by it.',
};

const thumbnailField: INodeProperties = {
	displayName: 'Thumbnail Media ID',
	name: 'thumbnailMediaId',
	type: 'string',
	default: '',
	description:
		'Custom cover image for a video: the ID of an image uploaded with the Media resource. If the network refuses the image, the video still publishes.',
};

const coverFrameField: INodeProperties = {
	displayName: 'Cover Frame (Milliseconds)',
	name: 'coverTimestampMs',
	type: 'number',
	typeOptions: { minValue: 0 },
	default: 0,
	description:
		'The video frame to use as the cover, in milliseconds from the start. A Thumbnail Media ID wins over it.',
};

const TRIAL_REEL_DESCRIPTION =
	'Instagram reels only. A trial reel is shown only to people who do not follow the account. Needs one video and a public professional account with enough followers.';

const TRIAL_REEL_OPTIONS = [
	{
		name: 'Trial, I Decide in the Instagram App',
		value: 'manual',
		description: 'You share it with followers yourself in the Instagram app',
	},
	{
		name: 'Trial, Share if It Does Well',
		value: 'auto',
		description: 'Instagram shares it with followers if it does well',
	},
];

/** Copy collection fields into the body, skipping fields left empty. */
function assignSetFields(body: IDataObject, fields: IDataObject): void {
	for (const [key, value] of Object.entries(fields)) {
		if (value !== '' && value !== undefined) body[key] = value;
	}
}

export class Nimply implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nimply',
		name: 'nimply',
		icon: 'file:nimply.svg',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Run AI agents, automations and designs, and schedule, approve, publish and measure social media posts with Nimply.io',
		defaults: {
			name: 'Nimply',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'nimplyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Agent', value: 'agent' },
					{ name: 'Analytics', value: 'analytics' },
					{ name: 'Automation', value: 'automation' },
					{ name: 'Brand Kit', value: 'brandKit' },
					{ name: 'Channel', value: 'channel' },
					{ name: 'Comment-to-DM', value: 'commentDm' },
					{ name: 'Design', value: 'design' },
					{ name: 'Guide Page', value: 'guide' },
					{ name: 'Idea', value: 'idea' },
					{ name: 'Link Page', value: 'linkPage' },
					{ name: 'Media', value: 'media' },
					{ name: 'Post', value: 'post' },
					{ name: 'Workspace', value: 'workspace' },
				],
				default: 'post',
			},

			// ----------------------------------------------------------------
			//                             post
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['post'] },
				},
				options: [
					{
						name: 'Approve',
						value: 'approve',
						description: 'Approve a post that is waiting for approval',
						action: 'Approve a post',
					},
					{
						name: 'Create',
						value: 'create',
						description: 'Create a post on one or more channels',
						action: 'Create a post',
					},
					{
						name: 'Create Bulk',
						value: 'createBulk',
						description: 'Create up to 50 posts in one request',
						action: 'Create posts in bulk',
					},
					{
						name: 'Create LinkedIn Post',
						value: 'createLinkedIn',
						description: 'Post to a LinkedIn profile or company page with visibility control',
						action: 'Create a linked in post',
					},
					{
						name: 'Create Pinterest Pin',
						value: 'createPinterest',
						description: 'Create a pin on a specific board with link and alt text',
						action: 'Create a pinterest pin',
					},
					{
						name: 'Create TikTok Post',
						value: 'createTikTok',
						description: 'Post a video or photos to TikTok, or send it to TikTok drafts',
						action: 'Create a tiktok post',
					},
					{
						name: 'Create YouTube Video',
						value: 'createYouTube',
						description: 'Upload a video or Short with full YouTube options',
						action: 'Create a you tube video',
					},
					{
						name: 'Delete',
						value: 'delete',
						description: 'Delete a draft or scheduled post',
						action: 'Delete a post',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get a single post',
						action: 'Get a post',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List posts',
						action: 'Get many posts',
					},
					{
						name: 'Publish',
						value: 'publish',
						description: 'Queue a post for immediate publishing',
						action: 'Publish a post',
					},
					{
						name: 'Reject',
						value: 'reject',
						description: 'Send a post waiting for approval back with feedback',
						action: 'Reject a post',
					},
					{
						name: 'Request Approval',
						value: 'requestApproval',
						description: 'Send a draft for approval',
						action: 'Request approval for a post',
					},
					{
						name: 'Schedule',
						value: 'schedule',
						description: 'Set or change when a post will publish',
						action: 'Schedule a post',
					},
					{
						name: 'Unschedule',
						value: 'unschedule',
						description: 'Move a scheduled post back to draft and clear its publish time',
						action: 'Unschedule a post',
					},
					{
						name: 'Update',
						value: 'update',
						description: 'Change the text, title, first comment, thumbnail or tags of a post',
						action: 'Update a post',
					},
				],
				default: 'create',
			},

			// post:create
			{
				displayName: 'Channel Names or IDs',
				name: 'channelIds',
				type: 'multiOptions',
				typeOptions: {
					loadOptionsMethod: 'getChannels',
				},
				required: true,
				default: [],
				displayOptions: {
					show: { resource: ['post'], operation: ['create'] },
				},
				description:
					'Channels to publish to — one post is created per channel. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Content',
				name: 'content',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['create'] },
				},
				description: 'Post text/caption',
			},
			{
				displayName: 'Schedule',
				name: 'schedule',
				type: 'options',
				options: [
					{
						name: 'Draft',
						value: 'draft',
						description: 'Create the post as a draft (no publishing)',
					},
					{
						name: 'Next Free Slot',
						value: 'next_slot',
						description: "Publish at the next free slot of each channel's posting schedule",
					},
					{
						name: 'Now',
						value: 'now',
						description: 'Publish immediately',
					},
					{
						name: 'At a Specific Time',
						value: 'custom',
						description: 'Publish at the given date and time',
					},
				],
				default: 'draft',
				displayOptions: {
					show: {
						resource: ['post'],
						operation: ['create', 'createYouTube', 'createTikTok', 'createPinterest', 'createLinkedIn'],
					},
				},
				description:
					'When to publish. Anything except Draft requires an API key with the posts:publish scope.',
			},
			{
				displayName: 'Scheduled At',
				name: 'scheduledAt',
				type: 'dateTime',
				required: true,
				default: '',
				displayOptions: {
					show: {
						resource: ['post'],
						operation: ['create', 'createYouTube', 'createTikTok', 'createPinterest', 'createLinkedIn'],
						schedule: ['custom'],
					},
				},
				description: 'When to publish the post (must be in the future)',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['create'] },
				},
				options: [
					clientTagField,
					{
						displayName: 'Content Type',
						name: 'contentType',
						type: 'options',
						options: [
							{ name: 'Post', value: 'POST' },
							{ name: 'Reel', value: 'REEL' },
							{ name: 'Story', value: 'STORY' },
							{ name: 'Video', value: 'VIDEO' },
						],
						default: 'POST',
						description: 'Content type. Multiple media on a POST become a carousel.',
					},
					{
						...coverFrameField,
						description: `${coverFrameField.description} Used by TikTok, Instagram Reels and Pinterest video pins.`,
					},
					firstCommentField,
					{
						displayName: 'Made With AI',
						name: 'aiGenerated',
						type: 'boolean',
						default: false,
						description:
							'Whether to ask each network to show its own "made with AI" label. Applied on YouTube, TikTok videos, Instagram (not stories), Threads, and Facebook Page text or multi-photo posts. Other networks have no label.',
					},
					{
						displayName: 'Media IDs',
						name: 'mediaIds',
						type: 'string',
						default: '',
						description:
							'Comma-separated media asset IDs in display order (upload via the Media resource first)',
					},
					thumbnailField,
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						description: 'Title (used by YouTube and Pinterest)',
					},
					{
						displayName: 'Trial Reel (Instagram)',
						name: 'trialReel',
						type: 'options',
						options: TRIAL_REEL_OPTIONS,
						default: 'manual',
						description: `${TRIAL_REEL_DESCRIPTION} Other channels get a normal post. If Instagram refuses the trial, the post fails instead of going out to followers.`,
					},
				],
			},

			// post:createYouTube
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getYouTubeChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createYouTube'] },
				},
				description:
					'YouTube channel to upload to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createYouTube'] },
				},
				description: 'Video title (required by YouTube, max 100 characters)',
			},
			{
				displayName: 'Video Media ID',
				name: 'mediaId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createYouTube'] },
				},
				description: 'Media asset ID of the video (upload via the Media resource first)',
			},
			{
				displayName: 'Additional Fields',
				name: 'youtubeFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['createYouTube'] },
				},
				options: [
					{
						displayName: 'Allow Embedding',
						name: 'allowEmbedding',
						type: 'boolean',
						default: true,
						description: 'Whether the video can be embedded on other sites',
					},
					{
						displayName: 'Category',
						name: 'category',
						type: 'options',
						options: [
							{ name: 'Autos & Vehicles', value: '2' },
							{ name: 'Comedy', value: '23' },
							{ name: 'Education', value: '27' },
							{ name: 'Entertainment', value: '24' },
							{ name: 'Film & Animation', value: '1' },
							{ name: 'Gaming', value: '20' },
							{ name: 'Howto & Style', value: '26' },
							{ name: 'Music', value: '10' },
							{ name: 'News & Politics', value: '25' },
							{ name: 'People & Blogs', value: '22' },
							{ name: 'Pets & Animals', value: '15' },
							{ name: 'Science & Technology', value: '28' },
							{ name: 'Sports', value: '17' },
							{ name: 'Travel & Events', value: '19' },
						],
						default: '22',
						description: 'YouTube video category',
					},
					clientTagField,
					{
						displayName: 'Contains AI-Made Content',
						name: 'containsSyntheticMedia',
						type: 'boolean',
						default: false,
						description:
							"Whether to tell YouTube the video has realistic AI-made people or scenes (YouTube's altered or synthetic content label)",
					},
					{
						displayName: 'Description',
						name: 'description',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						description: 'Video description',
					},
					firstCommentField,
					{
						displayName: 'License',
						name: 'license',
						type: 'options',
						options: [
							{ name: 'Creative Commons', value: 'creativeCommon' },
							{ name: 'Standard YouTube License', value: 'youtube' },
						],
						default: 'youtube',
					},
					{
						displayName: 'Made for Kids',
						name: 'madeForKids',
						type: 'boolean',
						default: false,
						description: 'Whether to self-declare the video as made for kids (COPPA)',
					},
					{
						displayName: 'Notify Subscribers',
						name: 'notifySubscribers',
						type: 'boolean',
						default: true,
						description: 'Whether to notify channel subscribers about the new video',
					},
					{
						displayName: 'Tags',
						name: 'tags',
						type: 'string',
						default: '',
						placeholder: 'social media, marketing tips',
						description:
							'Comma-separated words people might search for. YouTube allows 500 characters for all tags together.',
					},
					{
						...thumbnailField,
						description:
							'Custom thumbnail: the ID of an image uploaded with the Media resource. YouTube only takes custom thumbnails on verified channels; if it refuses the image, the video still publishes.',
					},
					{
						displayName: 'Video Type',
						name: 'videoType',
						type: 'options',
						options: [
							{ name: 'Video', value: 'video' },
							{ name: 'Short', value: 'short' },
						],
						default: 'video',
						description: 'Regular video upload or a YouTube Short',
					},
					{
						displayName: 'Visibility',
						name: 'visibility',
						type: 'options',
						options: [
							{ name: 'Private', value: 'private' },
							{ name: 'Public', value: 'public' },
							{ name: 'Unlisted', value: 'unlisted' },
						],
						default: 'public',
						description: 'Who can see the video',
					},
				],
			},

			// post:createTikTok
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getTikTokChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createTikTok'] },
				},
				description:
					'TikTok channel to post to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Media IDs',
				name: 'mediaIds',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createTikTok'] },
				},
				description:
					'Comma-separated media asset IDs in display order: 1 video or up to 35 photos (upload via the Media resource first)',
			},
			{
				displayName: 'Additional Fields',
				name: 'tiktokFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['createTikTok'] },
				},
				options: [
					{
						displayName: 'AI-Generated Label',
						name: 'aiGenerated',
						type: 'boolean',
						default: false,
						description:
							"Whether to add TikTok's \"AI-generated\" label to the video (video posts only)",
					},
					{
						displayName: 'Allow Comments',
						name: 'allowComments',
						type: 'boolean',
						default: false,
						description: 'Whether viewers can comment on the post',
					},
					{
						displayName: 'Allow Duet',
						name: 'allowDuet',
						type: 'boolean',
						default: false,
						description: 'Whether viewers can Duet the video (video posts only)',
					},
					{
						displayName: 'Allow Stitch',
						name: 'allowStitch',
						type: 'boolean',
						default: false,
						description: 'Whether viewers can Stitch the video (video posts only)',
					},
					{
						displayName: 'Branded Content',
						name: 'brandContent',
						type: 'boolean',
						default: false,
						description:
							'Whether to disclose the post as branded content (a paid partnership with another brand)',
					},
					{
						displayName: 'Caption',
						name: 'content',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						description: 'Post caption',
					},
					clientTagField,
					coverFrameField,
					firstCommentField,
					{
						displayName: 'Send to TikTok Drafts',
						name: 'uploadToDraft',
						type: 'boolean',
						default: false,
						description:
							"Whether to send the post to the creator's TikTok inbox as a draft to finish in the TikTok app instead of publishing it. The only option for private TikTok accounts.",
					},
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						description: 'Post title (max 100 characters)',
					},
					thumbnailField,
					{
						displayName: 'Your Brand',
						name: 'brandOrganic',
						type: 'boolean',
						default: false,
						description: 'Whether to disclose the post as promoting your own brand or business',
					},
				],
			},

			// post:createPinterest
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getPinterestChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createPinterest'] },
				},
				description:
					'Pinterest channel to pin with. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Board Name or ID',
				name: 'boardId',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getPinterestBoards',
					loadOptionsDependsOn: ['channelId'],
				},
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createPinterest'] },
				},
				description:
					'Board to pin to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Media IDs',
				name: 'mediaIds',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createPinterest'] },
				},
				description:
					'Comma-separated media asset IDs in display order: up to 5 images (carousel) or 1 video (upload via the Media resource first)',
			},
			{
				displayName: 'Additional Fields',
				name: 'pinterestFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['createPinterest'] },
				},
				options: [
					{
						displayName: 'Alt Text',
						name: 'altText',
						type: 'string',
						default: '',
						description: 'Alt text for accessibility (max 500 characters)',
					},
					clientTagField,
					{
						...coverFrameField,
						description: 'Video pins: the frame to use as the cover, in milliseconds from the start',
					},
					{
						displayName: 'Description',
						name: 'content',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						description: 'Pin description',
					},
					{
						displayName: 'Destination Link',
						name: 'link',
						type: 'string',
						default: '',
						description: 'URL the pin links to',
					},
					{
						...firstCommentField,
						description: `${FIRST_COMMENT_DESCRIPTION} Pinterest is not one of these networks, so on a pin it is skipped.`,
					},
					{
						...thumbnailField,
						description: 'Video pins: the ID of an image uploaded with the Media resource to use as the cover',
					},
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						description: 'Pin title (max 100 characters)',
					},
				],
			},

			// post:createLinkedIn
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getLinkedInChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createLinkedIn'] },
				},
				description:
					'LinkedIn profile or company page to post to. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Content',
				name: 'content',
				type: 'string',
				typeOptions: { rows: 4 },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['createLinkedIn'] },
				},
				description: 'Post text (max 3000 characters)',
			},
			{
				displayName: 'Additional Fields',
				name: 'linkedinFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['createLinkedIn'] },
				},
				options: [
					clientTagField,
					{
						...firstCommentField,
						description: `${FIRST_COMMENT_DESCRIPTION} On LinkedIn it works on company pages.`,
					},
					{
						displayName: 'Media IDs',
						name: 'mediaIds',
						type: 'string',
						default: '',
						description:
							'Comma-separated media asset IDs in display order: up to 20 images or 1 video (upload via the Media resource first)',
					},
					{
						...thumbnailField,
						description: 'Custom thumbnail for a video post: the ID of an image uploaded with the Media resource',
					},
					{
						displayName: 'Visibility',
						name: 'visibility',
						type: 'options',
						options: [
							{ name: 'Public', value: 'PUBLIC' },
							{ name: 'Connections Only', value: 'CONNECTIONS' },
						],
						default: 'PUBLIC',
						description: 'Who can see the post (Connections Only works on personal profiles)',
					},
				],
			},

			// post:createBulk
			{
				displayName: 'Posts',
				name: 'posts',
				type: 'json',
				required: true,
				default:
					'[\n  {\n    "channelIds": ["<channel-id>"],\n    "content": "Hello from n8n",\n    "schedule": "draft"\n  }\n]',
				displayOptions: {
					show: { resource: ['post'], operation: ['createBulk'] },
				},
				description:
					'JSON array of 1–50 posts. Each item follows the create-post body (channelIds, content, title, contentType, mediaIds, schedule, firstComment, aiGenerated, trialReel, client, thumbnailMediaId, coverTimestampMs).',
			},

			// post:get / delete / publish / schedule / update
			{
				displayName: 'Post ID',
				name: 'postId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: {
						resource: ['post'],
						operation: [
							'approve',
							'delete',
							'get',
							'publish',
							'reject',
							'requestApproval',
							'schedule',
							'unschedule',
							'update',
						],
					},
				},
			},

			// post:approve / reject
			{
				displayName: 'Comment',
				name: 'comment',
				type: 'string',
				typeOptions: { rows: 2 },
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['approve', 'reject'] },
				},
				description: 'Optional feedback saved with the decision',
			},
			{
				displayName: 'Publish Now if Time Has Passed',
				name: 'confirmLatePublish',
				type: 'boolean',
				default: false,
				displayOptions: {
					show: { resource: ['post'], operation: ['approve'] },
				},
				description:
					'Whether to approve a post whose publish time has already passed, which publishes it at once. Off: such an approval fails so a person can decide first.',
			},

			// post:requestApproval
			{
				displayName: 'Options',
				name: 'approvalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['requestApproval'] },
				},
				options: [
					{
						displayName: 'Proposed Publish Time',
						name: 'scheduledAt',
						type: 'dateTime',
						default: '',
						description:
							'A future time to publish at. Approving the post in Nimply schedules it for this time; the approver can still change it.',
					},
				],
			},

			// post:schedule
			{
				displayName: 'Scheduled At',
				name: 'scheduledAt',
				type: 'dateTime',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['post'], operation: ['schedule'] },
				},
				description: 'When to publish the post (ISO 8601, must be in the future)',
			},

			// post:update
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['update'] },
				},
				options: [
					{
						displayName: 'Content',
						name: 'content',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						description: 'New post text/caption',
					},
					{
						...coverFrameField,
						description: 'New cover frame of the video, in milliseconds from the start',
					},
					{
						...firstCommentField,
						description: `${FIRST_COMMENT_DESCRIPTION} Can be changed until the post is published. Leave empty to remove it.`,
					},
					{
						displayName: 'Tags',
						name: 'tags',
						type: 'string',
						default: '',
						placeholder: 'social media, marketing tips',
						description:
							'YouTube posts only: comma-separated tags that replace the current ones. Leave empty to remove them.',
					},
					{
						...thumbnailField,
						description:
							'New custom video thumbnail: the ID of an image uploaded with the Media resource. Leave empty to remove it.',
					},
					{
						displayName: 'Title',
						name: 'title',
						type: 'string',
						default: '',
						description: 'New title (used by YouTube and Pinterest)',
					},
					{
						displayName: 'Trial Reel (Instagram)',
						name: 'trialReel',
						type: 'options',
						options: [
							{
								name: 'Off (Normal Reel)',
								value: 'off',
								description: 'Followers see it like any other reel',
							},
							...TRIAL_REEL_OPTIONS,
						],
						default: 'off',
						description: TRIAL_REEL_DESCRIPTION,
					},
				],
			},

			// post:getAll
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				displayOptions: {
					show: { resource: ['post'], operation: ['getAll'] },
				},
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				displayOptions: {
					show: { resource: ['post'], operation: ['getAll'], returnAll: [false] },
				},
				description: 'Max number of results to return',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: {
					show: { resource: ['post'], operation: ['getAll'] },
				},
				options: [
					{
						displayName: 'Channel Name or ID',
						name: 'channelId',
						type: 'options',
						typeOptions: { loadOptionsMethod: 'getChannels' },
						default: '',
						description:
							'Only return posts of this channel. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
					},
					{
						displayName: 'Client Tag',
						name: 'client',
						type: 'string',
						default: '',
						description: 'Only return posts made with this Client Tag',
					},
					{
						displayName: 'Source',
						name: 'source',
						type: 'options',
						options: [
							{
								name: 'Made in Nimply',
								value: 'nimply',
							},
							{
								name: 'Posted Outside Nimply',
								value: 'external',
								description: 'Posts published on the network itself, read only',
							},
							{
								name: 'Both',
								value: 'all',
							},
						],
						default: 'nimply',
						description: 'Which posts to list',
					},
					{
						displayName: 'Status',
						name: 'status',
						type: 'options',
						options: [
							{ name: 'Archived', value: 'ARCHIVED' },
							{ name: 'Draft', value: 'DRAFT' },
							{ name: 'Failed', value: 'FAILED' },
							{ name: 'Pending Approval', value: 'PENDING_APPROVAL' },
							{ name: 'Published', value: 'PUBLISHED' },
							{ name: 'Scheduled', value: 'SCHEDULED' },
						],
						default: 'DRAFT',
						description: 'Only return posts with this status',
					},
				],
			},

			// ----------------------------------------------------------------
			//                            channel
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['channel'] },
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get one connected channel',
						action: 'Get a channel',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List connected channels',
						action: 'Get many channels',
					},
					{
						name: 'Get Schedule',
						value: 'getSchedule',
						description: "Get a channel's posting time slots per weekday",
						action: 'Get a channel schedule',
					},
					{
						name: 'Get TikTok Creator Info',
						value: 'getTikTokCreatorInfo',
						description:
							'What a TikTok account allows before you post: who can see posts, whether comments, Duet and Stitch are available, and the longest video',
						action: 'Get tik tok creator info',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getTikTokChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['channel'], operation: ['getTikTokCreatorInfo'] },
				},
				description:
					'TikTok channel. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['channel'], operation: ['get', 'getSchedule'] },
				},
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},

			// ----------------------------------------------------------------
			//                           link page
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['linkPage'] },
				},
				options: [
					{
						name: 'Add Block',
						value: 'addBlock',
						description: 'Add a link, text, product, coupon, countdown, FAQ or testimonial block to a page',
						action: 'Add a block to a link page',
					},
					{
						name: 'Delete Block',
						value: 'deleteBlock',
						description: 'Remove a block from a page',
						action: 'Delete a link page block',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get a link page with its blocks',
						action: 'Get a link page',
					},
					{
						name: 'Get Analytics',
						value: 'getAnalytics',
						description: 'Views and clicks for a page',
						action: 'Get link page analytics',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the workspace link pages (nimply.link)',
						action: 'Get many link pages',
					},
					{
						name: 'Publish',
						value: 'publish',
						description: 'Publish the page draft so changes go live',
						action: 'Publish a link page',
					},
					{
						name: 'Update Block',
						value: 'updateBlock',
						description: 'Change a block config, switch it on or off, or set its schedule window',
						action: 'Update a link page block',
					},
				],
				default: 'addBlock',
			},
			{
				displayName: 'Page Name or ID',
				name: 'pageId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getLinkPages' },
				required: true,
				default: '',
				displayOptions: {
					show: {
						resource: ['linkPage'],
						operation: ['get', 'addBlock', 'updateBlock', 'deleteBlock', 'getAnalytics', 'publish'],
					},
				},
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Block Type',
				name: 'blockType',
				type: 'options',
				required: true,
				default: 'LINK',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['addBlock'] },
				},
				options: [
					{ name: 'Countdown', value: 'COUNTDOWN' },
					{ name: 'Coupon', value: 'COUPON' },
					{ name: 'FAQ', value: 'FAQ' },
					{ name: 'Link Button', value: 'LINK' },
					{ name: 'Notice Bar', value: 'NOTICE_BAR' },
					{ name: 'Post Card', value: 'POST_CARD' },
					{ name: 'Product', value: 'PRODUCT' },
					{ name: 'Section Title', value: 'SECTION' },
					{ name: 'Testimonial', value: 'TESTIMONIAL' },
					{ name: 'Text', value: 'TEXT' },
				],
			},
			{
				displayName: 'Title',
				name: 'linkTitle',
				type: 'string',
				default: '',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['addBlock'], blockType: ['LINK'] },
				},
				description: 'Button label',
			},
			{
				displayName: 'URL',
				name: 'linkUrl',
				type: 'string',
				default: '',
				placeholder: 'https://',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['addBlock'], blockType: ['LINK'] },
				},
				description: 'Destination the button opens',
			},
			{
				displayName: 'Config (JSON)',
				name: 'config',
				type: 'json',
				default: '{}',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['addBlock'] },
				},
				description:
					'Block config for the chosen type, e.g. for a countdown {"targetAt":"2026-10-03T18:00:00Z","label":"Drop in"}. For Link Button the Title/URL fields above are merged in. See https://developer.nimply.io/docs/link-pages.',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['addBlock'] },
				},
				options: [
					{
						displayName: 'Position',
						name: 'position',
						type: 'number',
						default: 0,
						description: '0-based position in the page; leave out to append at the end',
					},
					{
						displayName: 'Publish After Adding',
						name: 'publishAfter',
						type: 'boolean',
						default: false,
						description: 'Whether to publish the page right after adding the block',
					},
					{
						displayName: 'Scheduled End',
						name: 'scheduledEndAt',
						type: 'dateTime',
						default: '',
						description: 'Hide the block after this time',
					},
					{
						displayName: 'Scheduled Start',
						name: 'scheduledStartAt',
						type: 'dateTime',
						default: '',
						description: 'Show the block from this time',
					},
					{
						displayName: 'Style',
						name: 'style',
						type: 'options',
						default: 'solid',
						options: [
							{ name: 'Card', value: 'card' },
							{ name: 'Featured', value: 'featured' },
							{ name: 'Outline', value: 'outline' },
							{ name: 'Solid', value: 'solid' },
						],
						description: 'Link Button style',
					},
				],
			},
			{
				displayName: 'Block ID',
				name: 'blockId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['updateBlock', 'deleteBlock'] },
				},
				description: 'Block ID from the Get operation',
			},
			{
				displayName: 'Range',
				name: 'range',
				type: 'options',
				options: [
					{ name: 'Last 7 Days', value: '7d' },
					{ name: 'Last 28 Days', value: '28d' },
					{ name: 'Last 12 Months', value: '12m' },
				],
				default: '28d',
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['getAnalytics'] },
				},
			},
			{
				displayName: 'Update Fields',
				name: 'updateFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['linkPage'], operation: ['updateBlock'] },
				},
				options: [
					{
						displayName: 'Active',
						name: 'isActive',
						type: 'boolean',
						default: true,
						description: 'Whether the block is shown; off hides it without deleting',
					},
					{
						displayName: 'Config (JSON)',
						name: 'config',
						type: 'json',
						default: '{}',
						description: 'Full replacement config for the block',
					},
					{
						displayName: 'Publish After Updating',
						name: 'publishAfter',
						type: 'boolean',
						default: false,
						description: 'Whether to publish the page right after the change',
					},
					{
						displayName: 'Scheduled End',
						name: 'scheduledEndAt',
						type: 'dateTime',
						default: '',
						description: 'Hide the block after this time',
					},
					{
						displayName: 'Scheduled Start',
						name: 'scheduledStartAt',
						type: 'dateTime',
						default: '',
						description: 'Show the block from this time',
					},
				],
			},

			// ----------------------------------------------------------------
			//                             media
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['media'] },
				},
				options: [
					{
						name: 'Delete',
						value: 'delete',
						description: 'Delete a media asset that no post or design uses',
						action: 'Delete a media asset',
					},
					{
						name: 'Get',
						value: 'get',
						description: 'Get one media asset',
						action: 'Get a media asset',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List media assets',
						action: 'Get many media assets',
					},
					{
						name: 'Upload Binary',
						value: 'uploadBinary',
						description:
							'Upload binary data from a previous node (e.g. Google Drive, FTP) via a presigned URL',
						action: 'Upload binary media',
					},
					{
						name: 'Upload From URL',
						value: 'upload',
						description: 'Import a file from a public URL into workspace storage',
						action: 'Upload media from a URL',
					},
				],
				default: 'upload',
			},
			{
				displayName: 'Media ID',
				name: 'mediaId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['media'], operation: ['get', 'delete'] },
				},
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				required: true,
				default: 'data',
				hint: 'The name of the input field containing the binary file data',
				displayOptions: {
					show: { resource: ['media'], operation: ['uploadBinary'] },
				},
			},
			{
				displayName: 'URL',
				name: 'url',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'https://example.com/images/banner.png',
				displayOptions: {
					show: { resource: ['media'], operation: ['upload'] },
				},
				description: 'Publicly reachable http(s) URL of the file to import',
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: { resource: ['media'], operation: ['upload'] },
				},
				options: [
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'File name to store (defaults to the URL basename)',
					},
				],
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				displayOptions: {
					show: { resource: ['media'], operation: ['getAll'] },
				},
				description: 'Whether to return all results or only up to a given limit',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				displayOptions: {
					show: { resource: ['media'], operation: ['getAll'], returnAll: [false] },
				},
				description: 'Max number of results to return',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: {
					show: { resource: ['media'], operation: ['getAll'] },
				},
				options: [
					{
						displayName: 'Type',
						name: 'type',
						type: 'options',
						options: [
							{ name: 'Document', value: 'DOCUMENT' },
							{ name: 'GIF', value: 'GIF' },
							{ name: 'Image', value: 'IMAGE' },
							{ name: 'Video', value: 'VIDEO' },
						],
						default: 'IMAGE',
						description: 'Only return media assets of this type',
					},
				],
			},

			// ----------------------------------------------------------------
			//                           analytics
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['analytics'] },
				},
				options: [
					{
						name: 'Get Channel Analytics',
						value: 'channel',
						description: 'Daily profile metrics for one channel',
						action: 'Get channel analytics',
					},
					{
						name: 'Get Post Analytics',
						value: 'post',
						description: 'Daily metric snapshots for one post',
						action: 'Get post analytics',
					},
					{
						name: 'Get Workspace Analytics',
						value: 'workspace',
						description: 'Aggregated metrics across all channels',
						action: 'Get workspace analytics',
					},
				],
				default: 'workspace',
			},
			{
				displayName: 'Channel Name or ID',
				name: 'channelId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getChannels' },
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['analytics'], operation: ['channel'] },
				},
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Post ID',
				name: 'postId',
				type: 'string',
				required: true,
				default: '',
				displayOptions: {
					show: { resource: ['analytics'], operation: ['post'] },
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: { resource: ['analytics'], operation: ['workspace', 'channel'] },
				},
				options: [
					{
						displayName: 'From',
						name: 'from',
						type: 'dateTime',
						default: '',
						description: 'Range start. Defaults to 30 days ago.',
					},
					{
						displayName: 'To',
						name: 'to',
						type: 'dateTime',
						default: '',
						description: 'Range end. Defaults to now.',
					},
				],
			},

			// ----------------------------------------------------------------
			//                           workspace
			// ----------------------------------------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: { resource: ['workspace'] },
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get the workspace this API key belongs to',
						action: 'Get the workspace',
					},
				],
				default: 'get',
			},

			...agentProperties,
			...automationProperties,
			...designProperties,
			...brandKitProperties,
			...commentDmProperties,
			...guideProperties,
			...ideaProperties,
		],
	};

	methods = {
		loadOptions: {
			async getChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const channels = (await nimplyApiRequest.call(this, 'GET', '/v1/channels')) as Array<{
					id: string;
					name: string;
					type: string;
					capabilities?: { publish?: boolean };
				}>;
				// This dropdown feeds post creation — hide messaging-only channels
				// (capabilities.publish === false, e.g. WhatsApp).
				return channels
					.filter((channel) => channel.capabilities?.publish !== false)
					.map((channel) => ({
						name: `${channel.name} (${channel.type})`,
						value: channel.id,
					}));
			},

			async getAllChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const channels = (await nimplyApiRequest.call(this, 'GET', '/v1/channels')) as Array<{
					id: string;
					name: string;
					type: string;
				}>;
				return channels.map((channel) => ({
					name: `${channel.name} (${channel.type})`,
					value: channel.id,
				}));
			},

			async getAgentTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/agent-templates');
			},

			async getAgents(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/agents');
			},

			async getAutomations(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/automations');
			},

			async getAutomationRecipes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/automation-recipes');
			},

			async getBrandKits(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/brand-kits');
			},

			async getDesignSizes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/design-sizes');
			},

			async getLinkPages(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const response = (await nimplyApiRequest.call(this, 'GET', '/v1/link-pages')) as {
					data?: Array<{ id: string; handle: string; title?: string; status?: string }>;
				};
				return (response.data ?? []).map((page) => ({
					name: `${page.title || page.handle} (nimply.link/${page.handle}${page.status && page.status !== 'PUBLISHED' ? `, ${page.status.toLowerCase()}` : ''})`,
					value: page.id,
				}));
			},

			async getCommentDmAutomations(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadNamedList.call(this, '/v1/comment-dm-automations');
			},

			async getGuides(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const pageId = this.getCurrentNodeParameter('pageId') as string;
				if (!pageId) return [];
				const response = (await nimplyApiRequest.call(
					this,
					'GET',
					`/v1/link-pages/${pageId}/guides`,
				)) as { data?: Array<{ id: string; title: string; status: string }> };
				return (response.data ?? []).map((guide) => ({
					name: guide.status === 'PUBLISHED' ? guide.title : `${guide.title} (draft)`,
					value: guide.id,
				}));
			},

			async getAllGuides(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const pages = (await nimplyApiRequest.call(this, 'GET', '/v1/link-pages')) as {
					data?: Array<{ id: string; handle: string }>;
				};
				const options: INodePropertyOptions[] = [];
				for (const page of pages.data ?? []) {
					const response = (await nimplyApiRequest.call(
						this,
						'GET',
						`/v1/link-pages/${page.id}/guides`,
					)) as { data?: Array<{ id: string; title: string; status: string }> };
					for (const guide of response.data ?? []) {
						const draft = guide.status === 'PUBLISHED' ? '' : ', draft';
						options.push({
							name: `${guide.title} (nimply.link/${page.handle}${draft})`,
							value: guide.id,
						});
					}
				}
				return options;
			},

			async getInstagramFacebookChannels(
				this: ILoadOptionsFunctions,
			): Promise<INodePropertyOptions[]> {
				return loadChannelsByType.call(this, [
					'INSTAGRAM_PROFESSIONAL',
					'INSTAGRAM_PERSONAL',
					'FACEBOOK_PAGE',
				]);
			},

			async getYouTubeChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadChannelsByType.call(this, ['YOUTUBE']);
			},

			async getTikTokChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadChannelsByType.call(this, ['TIKTOK_BUSINESS', 'TIKTOK_PERSONAL']);
			},

			async getPinterestChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadChannelsByType.call(this, ['PINTEREST']);
			},

			async getLinkedInChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return loadChannelsByType.call(this, ['LINKEDIN_PROFILE', 'LINKEDIN_PAGE']);
			},

			async getPinterestBoards(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const channelId = this.getCurrentNodeParameter('channelId') as string;
				if (!channelId) return [];
				const boards = (await nimplyApiRequest.call(
					this,
					'GET',
					`/v1/channels/${channelId}/pinterest/boards`,
				)) as Array<{ id: string; name: string; privacy: string }>;
				return boards.map((board) => ({
					name: board.privacy === 'PUBLIC' ? board.name : `${board.name} (${board.privacy})`,
					value: board.id,
				}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const resource = this.getNodeParameter('resource', 0) as string;
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let responseData: IDataObject | IDataObject[];

				if (resource === 'post') {
					if (operation === 'create') {
						const body: IDataObject = {
							channelIds: this.getNodeParameter('channelIds', i) as string[],
						};

						const content = this.getNodeParameter('content', i) as string;
						if (content) body.content = content;

						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						const { mediaIds, ...otherFields } = additionalFields;
						assignSetFields(body, otherFields);
						if (mediaIds) body.mediaIds = splitIds(mediaIds as string);

						const schedule = this.getNodeParameter('schedule', i) as string;
						if (schedule === 'custom') {
							body.schedule = this.getNodeParameter('scheduledAt', i) as string;
						} else if (schedule !== 'draft') {
							body.schedule = schedule;
						}

						responseData = await nimplyApiRequest.call(this, 'POST', '/v1/posts', body);
					} else if (
						operation === 'createYouTube' ||
						operation === 'createTikTok' ||
						operation === 'createPinterest' ||
						operation === 'createLinkedIn'
					) {
						const body: IDataObject = {
							channelId: this.getNodeParameter('channelId', i) as string,
						};

						if (operation === 'createYouTube') {
							body.title = this.getNodeParameter('title', i) as string;
							body.mediaId = this.getNodeParameter('mediaId', i) as string;
							assignSetFields(body, this.getNodeParameter('youtubeFields', i) as IDataObject);
							// Tags are typed as one comma-separated line; the API takes a list.
							if (typeof body.tags === 'string') {
								const tags = body.tags
									.split(',')
									.map((t) => t.trim())
									.filter(Boolean);
								if (tags.length) body.tags = tags;
								else delete body.tags;
							}
						} else if (operation === 'createTikTok') {
							body.mediaIds = splitIds(this.getNodeParameter('mediaIds', i) as string);
							assignSetFields(body, this.getNodeParameter('tiktokFields', i) as IDataObject);
						} else if (operation === 'createPinterest') {
							body.boardId = this.getNodeParameter('boardId', i) as string;
							body.mediaIds = splitIds(this.getNodeParameter('mediaIds', i) as string);
							assignSetFields(body, this.getNodeParameter('pinterestFields', i) as IDataObject);
						} else {
							body.content = this.getNodeParameter('content', i) as string;
							const { mediaIds, ...linkedinFields } = this.getNodeParameter(
								'linkedinFields',
								i,
							) as IDataObject;
							assignSetFields(body, linkedinFields);
							if (mediaIds) body.mediaIds = splitIds(mediaIds as string);
						}

						const schedule = this.getNodeParameter('schedule', i) as string;
						if (schedule === 'custom') {
							body.schedule = this.getNodeParameter('scheduledAt', i) as string;
						} else if (schedule !== 'draft') {
							body.schedule = schedule;
						}

						const endpoints: Record<string, string> = {
							createYouTube: '/v1/posts/youtube',
							createTikTok: '/v1/posts/tiktok',
							createPinterest: '/v1/posts/pinterest',
							createLinkedIn: '/v1/posts/linkedin',
						};
						responseData = await nimplyApiRequest.call(this, 'POST', endpoints[operation], body);
					} else if (operation === 'createBulk') {
						const postsParameter = this.getNodeParameter('posts', i);
						let posts: IDataObject[];
						if (typeof postsParameter === 'string') {
							try {
								posts = JSON.parse(postsParameter);
							} catch {
								throw new NodeOperationError(this.getNode(), 'Posts must be valid JSON', {
									itemIndex: i,
								});
							}
						} else {
							posts = postsParameter as IDataObject[];
						}
						if (!Array.isArray(posts)) {
							throw new NodeOperationError(this.getNode(), 'Posts must be a JSON array', {
								itemIndex: i,
							});
						}

						responseData = await nimplyApiRequest.call(this, 'POST', '/v1/posts/bulk', { posts });
					} else if (operation === 'get') {
						const postId = this.getNodeParameter('postId', i) as string;
						responseData = await nimplyApiRequest.call(this, 'GET', `/v1/posts/${postId}`);
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;
						const qs: IDataObject = { ...filters };

						if (returnAll) {
							responseData = await nimplyApiRequestAllItems.call(this, '/v1/posts', qs);
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							responseData = await nimplyApiRequestAllItems.call(this, '/v1/posts', qs, limit);
						}
					} else if (operation === 'update') {
						const postId = this.getNodeParameter('postId', i) as string;
						const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
						const body: IDataObject = {};
						for (const [key, value] of Object.entries(updateFields)) {
							if (key === 'tags') {
								// One comma-separated line; empty removes the tags.
								body.tags = splitIds(value as string);
							} else if (key === 'trialReel') {
								body.trialReel = value === 'off' ? null : value;
							} else if (key === 'firstComment' || key === 'thumbnailMediaId') {
								// Empty clears it.
								body[key] = value === '' ? null : value;
							} else if (value !== '' && value !== undefined) {
								body[key] = value;
							}
						}
						if (Object.keys(body).length === 0) {
							throw new NodeOperationError(this.getNode(), 'Set at least one field to update', {
								itemIndex: i,
							});
						}
						responseData = await nimplyApiRequest.call(this, 'PATCH', `/v1/posts/${postId}`, body);
					} else if (operation === 'delete') {
						const postId = this.getNodeParameter('postId', i) as string;
						responseData = await nimplyApiRequest.call(this, 'DELETE', `/v1/posts/${postId}`);
					} else if (operation === 'schedule') {
						const postId = this.getNodeParameter('postId', i) as string;
						const scheduledAt = this.getNodeParameter('scheduledAt', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/posts/${postId}/schedule`,
							{ scheduledAt },
						);
					} else if (operation === 'unschedule') {
						const postId = this.getNodeParameter('postId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/posts/${postId}/unschedule`,
						);
					} else if (operation === 'publish') {
						const postId = this.getNodeParameter('postId', i) as string;
						responseData = await nimplyApiRequest.call(this, 'POST', `/v1/posts/${postId}/publish`);
					} else if (operation === 'approve' || operation === 'reject') {
						const postId = this.getNodeParameter('postId', i) as string;
						const comment = this.getNodeParameter('comment', i, '') as string;
						const body: IDataObject = comment ? { comment } : {};
						if (operation === 'approve' && this.getNodeParameter('confirmLatePublish', i, false)) {
							body.confirmLatePublish = true;
						}
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/posts/${postId}/${operation}`,
							body,
						);
					} else if (operation === 'requestApproval') {
						const postId = this.getNodeParameter('postId', i) as string;
						const approvalOptions = this.getNodeParameter('approvalOptions', i) as IDataObject;
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/posts/${postId}/request-approval`,
							approvalOptions.scheduledAt ? { scheduledAt: approvalOptions.scheduledAt } : {},
						);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
					}
				} else if (resource === 'channel') {
					if (operation === 'getAll') {
						responseData = await nimplyApiRequest.call(this, 'GET', '/v1/channels');
					} else if (operation === 'get') {
						const channelId = this.getNodeParameter('channelId', i) as string;
						responseData = await nimplyApiRequest.call(this, 'GET', `/v1/channels/${channelId}`);
					} else if (operation === 'getSchedule') {
						const channelId = this.getNodeParameter('channelId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							`/v1/channels/${channelId}/schedule`,
						);
					} else if (operation === 'getTikTokCreatorInfo') {
						const channelId = this.getNodeParameter('channelId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							`/v1/channels/${channelId}/tiktok/creator-info`,
						);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
					}
				} else if (resource === 'linkPage') {
					const parseJson = (raw: unknown, field: string): IDataObject => {
						if (raw === undefined || raw === null || raw === '') return {};
						if (typeof raw === 'object') return raw as IDataObject;
						try {
							return JSON.parse(raw as string) as IDataObject;
						} catch {
							throw new NodeOperationError(this.getNode(), `${field} must be valid JSON`, {
								itemIndex: i,
							});
						}
					};
					if (operation === 'getAll') {
						responseData = await nimplyApiRequest.call(this, 'GET', '/v1/link-pages');
						responseData = (responseData as { data?: IDataObject[] }).data ?? responseData;
					} else if (operation === 'get') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						responseData = await nimplyApiRequest.call(this, 'GET', `/v1/link-pages/${pageId}`);
					} else if (operation === 'publish') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/link-pages/${pageId}/publish`,
						);
					} else if (operation === 'deleteBlock') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						const blockId = this.getNodeParameter('blockId', i) as string;
						await nimplyApiRequest.call(
							this,
							'DELETE',
							`/v1/link-pages/${pageId}/blocks/${blockId}`,
						);
						responseData = { deleted: true, blockId };
					} else if (operation === 'getAnalytics') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						const range = this.getNodeParameter('range', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							`/v1/link-pages/${pageId}/analytics`,
							{},
							{ range },
						);
					} else if (operation === 'addBlock') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						const type = this.getNodeParameter('blockType', i) as string;
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						const config = parseJson(this.getNodeParameter('config', i), 'Config');
						if (type === 'LINK') {
							const title = this.getNodeParameter('linkTitle', i, '') as string;
							const url = this.getNodeParameter('linkUrl', i, '') as string;
							if (title) config.title = title;
							if (url) config.url = url;
							if (additionalFields.style) config.style = additionalFields.style;
						}
						const body: IDataObject = { type, config };
						if (additionalFields.position !== undefined && additionalFields.position !== '') {
							body.position = additionalFields.position;
						}
						if (additionalFields.scheduledStartAt) body.scheduledStartAt = additionalFields.scheduledStartAt;
						if (additionalFields.scheduledEndAt) body.scheduledEndAt = additionalFields.scheduledEndAt;
						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/link-pages/${pageId}/blocks`,
							body,
						);
						if (additionalFields.publishAfter) {
							const published = (await nimplyApiRequest.call(
								this,
								'POST',
								`/v1/link-pages/${pageId}/publish`,
							)) as IDataObject;
							responseData = { ...(responseData as IDataObject), published };
						}
					} else if (operation === 'updateBlock') {
						const pageId = this.getNodeParameter('pageId', i) as string;
						const blockId = this.getNodeParameter('blockId', i) as string;
						const updateFields = this.getNodeParameter('updateFields', i) as IDataObject;
						const body: IDataObject = {};
						if (updateFields.isActive !== undefined) body.isActive = updateFields.isActive;
						if (updateFields.config !== undefined && updateFields.config !== '' && updateFields.config !== '{}') {
							body.config = parseJson(updateFields.config, 'Config');
						}
						if (updateFields.scheduledStartAt) body.scheduledStartAt = updateFields.scheduledStartAt;
						if (updateFields.scheduledEndAt) body.scheduledEndAt = updateFields.scheduledEndAt;
						if (Object.keys(body).length === 0) {
							throw new NodeOperationError(this.getNode(), 'Set at least one field to update', {
								itemIndex: i,
							});
						}
						responseData = await nimplyApiRequest.call(
							this,
							'PATCH',
							`/v1/link-pages/${pageId}/blocks/${blockId}`,
							body,
						);
						if (updateFields.publishAfter) {
							const published = (await nimplyApiRequest.call(
								this,
								'POST',
								`/v1/link-pages/${pageId}/publish`,
							)) as IDataObject;
							responseData = { ...(responseData as IDataObject), published };
						}
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
					}
				} else if (resource === 'media') {
					if (operation === 'upload') {
						const body: IDataObject = {
							url: this.getNodeParameter('url', i) as string,
						};
						const additionalFields = this.getNodeParameter('additionalFields', i) as IDataObject;
						if (additionalFields.name) body.name = additionalFields.name;

						responseData = await nimplyApiRequest.call(this, 'POST', '/v1/media', body);
					} else if (operation === 'uploadBinary') {
						const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
						const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
						const buffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
						const contentType = binaryData.mimeType || 'application/octet-stream';
						const fileName = binaryData.fileName || 'upload';

						// Presigned flow: ticket → PUT the raw bytes → complete.
						const ticket = (await nimplyApiRequest.call(this, 'POST', '/v1/media/uploads', {
							fileName,
							contentType,
							sizeBytes: buffer.length,
						})) as IDataObject;

						await this.helpers.httpRequest({
							method: 'PUT',
							url: ticket.uploadUrl as string,
							body: buffer,
							headers: (ticket.headers as IDataObject) ?? { 'Content-Type': contentType },
						});

						responseData = await nimplyApiRequest.call(
							this,
							'POST',
							`/v1/media/uploads/${ticket.mediaId}/complete`,
							{ sizeBytes: buffer.length },
						);
					} else if (operation === 'get' || operation === 'delete') {
						const mediaId = this.getNodeParameter('mediaId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							operation === 'get' ? 'GET' : 'DELETE',
							`/v1/media/${mediaId}`,
						);
					} else if (operation === 'getAll') {
						const returnAll = this.getNodeParameter('returnAll', i) as boolean;
						const filters = this.getNodeParameter('filters', i) as IDataObject;
						const qs: IDataObject = { ...filters };

						if (returnAll) {
							responseData = await nimplyApiRequestAllItems.call(this, '/v1/media', qs);
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							responseData = await nimplyApiRequestAllItems.call(this, '/v1/media', qs, limit);
						}
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
					}
				} else if (resource === 'analytics') {
					if (operation === 'workspace') {
						const options = this.getNodeParameter('options', i) as IDataObject;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							'/v1/analytics/workspace',
							{},
							options,
						);
					} else if (operation === 'channel') {
						const channelId = this.getNodeParameter('channelId', i) as string;
						const options = this.getNodeParameter('options', i) as IDataObject;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							`/v1/analytics/channels/${channelId}`,
							{},
							options,
						);
					} else if (operation === 'post') {
						const postId = this.getNodeParameter('postId', i) as string;
						responseData = await nimplyApiRequest.call(
							this,
							'GET',
							`/v1/analytics/posts/${postId}`,
						);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation "${operation}" is not supported`,
							{ itemIndex: i },
						);
					}
				} else if (resource === 'agent') {
					responseData = await executeAgent.call(this, operation, i);
				} else if (resource === 'automation') {
					responseData = await executeAutomation.call(this, operation, i);
				} else if (resource === 'design') {
					responseData = await executeDesign.call(this, operation, i);
				} else if (resource === 'brandKit') {
					responseData = await executeBrandKit.call(this, operation, i);
				} else if (resource === 'commentDm') {
					responseData = await executeCommentDm.call(this, operation, i);
				} else if (resource === 'guide') {
					responseData = await executeGuide.call(this, operation, i);
				} else if (resource === 'idea') {
					responseData = await executeIdea.call(this, operation, i);
				} else if (resource === 'workspace') {
					responseData = await nimplyApiRequest.call(this, 'GET', '/v1/workspace');
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The resource "${resource}" is not supported`,
						{ itemIndex: i },
					);
				}

				const executionData = this.helpers.constructExecutionMetaData(
					this.helpers.returnJsonArray(responseData),
					{ itemData: { item: i } },
				);
				returnData.push(...executionData);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
