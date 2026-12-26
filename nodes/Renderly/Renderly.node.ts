import type {
  IExecuteFunctions,
  INodeType,
  INodeTypeDescription,
  INodeExecutionData,
  ILoadOptionsFunctions,
  INodeListSearchResult,
  IDataObject,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { BASE_URL, renderlyApiError } from './GenericFunctions';

// The fields that Simplify returns. n8n asks for at most 10.
const RENDER_FIELDS = [
  'jobId',
  'status',
  'progressPercentage',
  'outputUrl',
  'outputSize',
  'errorMessage',
  'creditsUsed',
  'projectId',
  'createdAt',
  'completedAt',
];
const PROJECT_FIELDS = [
  'id',
  'name',
  'description',
  'variables',
  'width',
  'height',
  'fps',
  'durationInFrames',
  'updatedAt',
];

function pick(data: IDataObject, fields: string[]): IDataObject {
  return Object.fromEntries(fields.map((field) => [field, data[field]]));
}

function parseReplacements(value: unknown): IDataObject | undefined {
  let parsed = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value.trim() || '{}');
    } catch {
      return undefined;
    }
  }
  const isObject = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  return isObject ? (parsed as IDataObject) : undefined;
}

export class Renderly implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Renderly',
    name: 'renderly',
    icon: {
      light: 'file:../../icons/renderly.svg',
      dark: 'file:../../icons/renderly.dark.svg',
    },
    group: ['transform'],
    // Version 1.1 adds Simplify. Nodes saved as version 1 keep the full response.
    version: [1, 1.1],
    subtitle: '={{$parameter["operation"]}}',
    description: 'Render videos from templates with Renderly',
    defaults: {
      name: 'Renderly',
    },
    usableAsTool: true,
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'renderlyApi',
        required: true,
      },
    ],
    properties: [
      // ------ Operation ------
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'Create Render',
            value: 'createRender',
            description: 'Start a new video render from a project or template',
            action: 'Create render',
          },
          {
            name: 'Get Many Projects',
            value: 'listProjects',
            description: 'Retrieve a list of your projects that have variables',
            action: 'Get many projects',
          },
          {
            name: 'Get Many Templates',
            value: 'listTemplates',
            description: 'Retrieve a list of the public system templates and their variables',
            action: 'Get many templates',
          },
          {
            name: 'Get Render Status',
            value: 'getRenderStatus',
            description: 'Retrieve the status and the output URL of a render job',
            action: 'Get render status',
          },
        ],
        default: 'createRender',
      },

      // ------ Create Render: Source ------
      {
        displayName: 'Render From',
        name: 'source',
        type: 'options',
        options: [
          { name: 'My Project', value: 'project' },
          { name: 'System Template', value: 'template' },
        ],
        default: 'project',
        required: true,
        description: 'Choose whether to render from your own project or a public system template',
        displayOptions: {
          show: { operation: ['createRender'] },
        },
      },

      // ------ Create Render: Project selector ------
      {
        displayName: 'Project',
        name: 'projectId',
        type: 'resourceLocator',
        default: { mode: 'list', value: '' },
        required: true,
        description: 'The project to render. The list shows your projects that have variables.',
        displayOptions: {
          show: { operation: ['createRender'], source: ['project'] },
        },
        modes: [
          {
            displayName: 'From List',
            name: 'list',
            type: 'list',
            typeOptions: {
              searchListMethod: 'listProjects',
              searchable: true,
            },
          },
          {
            displayName: 'By ID',
            name: 'id',
            type: 'string',
            placeholder: 'e.g. clx1abc123...',
            validation: [
              {
                type: 'regex',
                properties: {
                  regex: '.+',
                  errorMessage: 'Project ID is required',
                },
              },
            ],
          },
        ],
      },

      // ------ Create Render: Template selector ------
      {
        displayName: 'Template',
        name: 'templateId',
        type: 'resourceLocator',
        default: { mode: 'list', value: '' },
        required: true,
        description: 'The public system template to render',
        displayOptions: {
          show: { operation: ['createRender'], source: ['template'] },
        },
        modes: [
          {
            displayName: 'From List',
            name: 'list',
            type: 'list',
            typeOptions: {
              searchListMethod: 'listTemplates',
              searchable: true,
            },
          },
          {
            displayName: 'By ID',
            name: 'id',
            type: 'string',
            placeholder: 'e.g. wedding-invitation-named',
          },
        ],
      },

      // ------ Create Render: Replacements ------
      {
        displayName: 'Replacements',
        name: 'replacements',
        type: 'json',
        default: '{}',
        required: true,
        description:
          'The values for the variables of the project or template, as a JSON object. For example: {"headline": "My title", "background": "https://example.com/video.mp4"}. Leave it as {} to render the default values.',
        displayOptions: {
          show: { operation: ['createRender'] },
        },
      },

      // ------ Create Render: Additional Options ------
      {
        displayName: 'Additional Options',
        name: 'additionalOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: { operation: ['createRender'] },
        },
        options: [
          {
            displayName: 'Duration In Frames',
            name: 'durationInFrames',
            type: 'number',
            default: 0,
            description: 'Total duration in frames. Leave at 0 for project/template default.',
          },
          {
            displayName: 'FPS',
            name: 'fps',
            type: 'number',
            default: 0,
            description: 'Frames per second. Leave at 0 for project/template default.',
          },
          {
            displayName: 'Height',
            name: 'height',
            type: 'number',
            default: 0,
            description: 'Video height in pixels. Leave at 0 for project/template default.',
          },
          {
            displayName: 'Webhook URL',
            name: 'webhookUrl',
            type: 'string',
            default: '',
            placeholder: 'e.g. https://example.com/webhook',
            description:
              'A URL that Renderly calls once, when this render completes or fails. To start a workflow for every render, use the Renderly Trigger node instead.',
          },
          {
            displayName: 'Width',
            name: 'width',
            type: 'number',
            default: 0,
            description: 'Video width in pixels. Leave at 0 for project/template default.',
          },
        ],
      },

      // ------ Get Render Status: Job ID ------
      {
        displayName: 'Job ID',
        name: 'jobId',
        type: 'string',
        required: true,
        default: '',
        placeholder: 'e.g. cmwfzmcux0001cosqlzi0yu7y',
        description: 'The job ID that Create Render returned',
        displayOptions: {
          show: { operation: ['getRenderStatus'] },
        },
      },

      // ------ Simplify ------
      {
        displayName: 'Simplify',
        name: 'simplify',
        type: 'boolean',
        default: true,
        description:
          'Whether to return a simplified version of the response instead of the raw data',
        displayOptions: {
          show: {
            '@version': [{ _cnd: { gte: 1.1 } }],
            operation: ['getRenderStatus', 'listProjects'],
          },
        },
      },
    ],
  };

  methods = {
    listSearch: {
      async listProjects(
        this: ILoadOptionsFunctions,
        filter?: string,
      ): Promise<INodeListSearchResult> {
        const response = (await this.helpers.httpRequestWithAuthentication.call(
          this,
          'renderlyApi',
          {
            method: 'GET',
            url: `${BASE_URL}/projects`,
            qs: { dynamic: 'true' },
            json: true,
          },
        )) as { data: { projects: Array<{ id: string; name: string }> } };

        let projects = response.data.projects;
        if (filter) {
          const lowerFilter = filter.toLowerCase();
          projects = projects.filter((p) =>
            p.name.toLowerCase().includes(lowerFilter),
          );
        }

        return {
          results: projects.map((p) => ({
            name: p.name,
            value: p.id,
          })),
        };
      },

      async listTemplates(
        this: ILoadOptionsFunctions,
        filter?: string,
      ): Promise<INodeListSearchResult> {
        const response = (await this.helpers.httpRequestWithAuthentication.call(
          this,
          'renderlyApi',
          {
            method: 'GET',
            url: `${BASE_URL}/templates`,
            json: true,
          },
        )) as {
          data: {
            templates: Array<{
              id: string;
              name: string;
              category: string;
            }>;
          };
        };

        let templates = response.data.templates;
        if (filter) {
          const lowerFilter = filter.toLowerCase();
          templates = templates.filter(
            (t) =>
              t.name.toLowerCase().includes(lowerFilter) ||
              t.category.toLowerCase().includes(lowerFilter),
          );
        }

        return {
          results: templates.map((t) => ({
            name: `${t.name} (${t.category})`,
            value: t.id,
          })),
        };
      },
    },
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];
    const operation = this.getNodeParameter('operation', 0) as string;

    for (let i = 0; i < items.length; i++) {
      try {
        if (operation === 'createRender') {
          const source = this.getNodeParameter('source', i) as string;
          const replacements = parseReplacements(this.getNodeParameter('replacements', i, '{}'));
          if (!replacements) {
            throw new NodeOperationError(
              this.getNode(),
              "The value of 'Replacements' is not a JSON object",
              {
                itemIndex: i,
                description:
                  'Enter a JSON object such as {"headline": "My title"}. If a value comes from an expression, use {{ JSON.stringify($json.title) }} without quotes around it.',
              },
            );
          }
          const options = this.getNodeParameter(
            'additionalOptions',
            i,
            {},
          ) as {
            width?: number;
            height?: number;
            fps?: number;
            durationInFrames?: number;
            webhookUrl?: string;
          };

          const body: Record<string, unknown> = { replacements };

          if (source === 'project') {
            body.projectId = this.getNodeParameter('projectId', i, '', {
              extractValue: true,
            }) as string;
          } else {
            body.templateId = this.getNodeParameter('templateId', i, '', {
              extractValue: true,
            }) as string;
          }

          if (options.width) body.width = options.width;
          if (options.height) body.height = options.height;
          if (options.fps) body.fps = options.fps;
          if (options.durationInFrames)
            body.durationInFrames = options.durationInFrames;
          if (options.webhookUrl) body.webhookUrl = options.webhookUrl;

          const response = await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'POST',
              url: `${BASE_URL}/renders`,
              body,
              json: true,
            },
          );

          returnData.push({
            json: (response as { data: IDataObject }).data,
            pairedItem: { item: i },
          });
        } else if (operation === 'getRenderStatus') {
          const jobId = this.getNodeParameter('jobId', i) as string;
          const simplify = this.getNodeParameter('simplify', i, false) as boolean;

          const response = await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'GET',
              url: `${BASE_URL}/renders/${encodeURIComponent(jobId)}`,
              json: true,
            },
          );

          const render = (response as { data: IDataObject }).data;
          returnData.push({
            json: simplify ? pick(render, RENDER_FIELDS) : render,
            pairedItem: { item: i },
          });
        } else if (operation === 'listProjects') {
          const simplify = this.getNodeParameter('simplify', i, false) as boolean;
          const response = await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'GET',
              url: `${BASE_URL}/projects`,
              qs: { dynamic: 'true' },
              json: true,
            },
          );

          const projects = (
            response as { data: { projects: IDataObject[] } }
          ).data.projects;
          for (const project of projects) {
            returnData.push({
              json: simplify ? pick(project, PROJECT_FIELDS) : project,
              pairedItem: { item: i },
            });
          }
        } else if (operation === 'listTemplates') {
          const response = await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'GET',
              url: `${BASE_URL}/templates`,
              json: true,
            },
          );

          const templates = (
            response as { data: { templates: IDataObject[] } }
          ).data.templates;
          for (const template of templates) {
            returnData.push({ json: template, pairedItem: { item: i } });
          }
        }
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({
            json: { error: (error as Error).message },
            pairedItem: { item: i },
          });
          continue;
        }
        if (error instanceof NodeOperationError) {
          throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
        }
        throw renderlyApiError(this.getNode(), error, i);
      }
    }

    return [returnData];
  }
}
