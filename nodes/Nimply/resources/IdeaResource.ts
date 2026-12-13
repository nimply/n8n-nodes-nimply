import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { nimplyApiRequest, nimplyApiRequestAllItems } from '../GenericFunctions';

export const ideaProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: { resource: ['idea'] },
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get one idea card',
				action: 'Get an idea',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description:
					'List the cards on your Ideas boards, newest first, including the ones agents such as Trend Scout write',
				action: 'Get many ideas',
			},
		],
		default: 'getAll',
	},

	// idea:get
	{
		displayName: 'Idea ID',
		name: 'ideaId',
		type: 'string',
		required: true,
		default: '',
		displayOptions: {
			show: { resource: ['idea'], operation: ['get'] },
		},
		description: 'From Get Many, or from an agent run’s outputs.ideaIds',
	},

	// idea:getAll
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: {
			show: { resource: ['idea'], operation: ['getAll'] },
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
			show: { resource: ['idea'], operation: ['getAll'], returnAll: [false] },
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
			show: { resource: ['idea'], operation: ['getAll'] },
		},
		options: [
			{
				displayName: 'Agent Name or ID',
				name: 'agentId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getAgents' },
				default: '',
				description:
					'Only cards written by this agent. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Agent Run ID',
				name: 'agentRunId',
				type: 'string',
				default: '',
				description: 'Only cards written by this agent run',
			},
			{
				displayName: 'Board ID',
				name: 'boardId',
				type: 'string',
				default: '',
				description: 'Only cards on this Ideas board',
			},
		],
	},
];

export async function executeIdea(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'get') {
		const ideaId = this.getNodeParameter('ideaId', i) as string;
		return await nimplyApiRequest.call(this, 'GET', `/v1/ideas/${ideaId}`);
	}
	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', i) as IDataObject;
		const qs: IDataObject = {};
		for (const key of ['agentId', 'agentRunId', 'boardId']) {
			if (filters[key]) qs[key] = filters[key];
		}
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const limit = returnAll ? undefined : (this.getNodeParameter('limit', i) as number);
		return await nimplyApiRequestAllItems.call(this, '/v1/ideas', qs, limit);
	}

	throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
		itemIndex: i,
	});
}
