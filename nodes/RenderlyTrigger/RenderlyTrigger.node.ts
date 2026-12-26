import type {
  IWebhookFunctions,
  INodeType,
  INodeTypeDescription,
  IWebhookResponseData,
  IHookFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { BASE_URL, renderlyApiError } from '../Renderly/GenericFunctions';

export class RenderlyTrigger implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Renderly Trigger',
    name: 'renderlyTrigger',
    icon: {
      light: 'file:../../icons/renderly.svg',
      dark: 'file:../../icons/renderly.dark.svg',
    },
    group: ['trigger'],
    version: 1,
    subtitle: '={{$parameter["event"]}}',
    description: 'Triggers when a Renderly video render completes or fails',
    defaults: {
      name: 'Renderly Trigger',
    },
    inputs: [],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'renderlyApi',
        required: true,
      },
    ],
    webhooks: [
      {
        name: 'default',
        httpMethod: 'POST',
        responseMode: 'onReceived',
        path: 'webhook',
      },
    ],
    properties: [
      {
        displayName: 'Trigger On',
        name: 'event',
        type: 'options',
        options: [
          {
            name: 'Render Completed',
            value: 'render.completed',
            description: 'Fires when a video render finishes successfully',
          },
          {
            name: 'Render Failed',
            value: 'render.failed',
            description: 'Fires when a video render fails',
          },
        ],
        default: 'render.completed',
        required: true,
      },
    ],
  };

  webhookMethods = {
    default: {
      async checkExists(this: IHookFunctions): Promise<boolean> {
        const webhookData = this.getWorkflowStaticData('node');
        if (!webhookData.webhookId) {
          return false;
        }

        const webhookUrl = this.getNodeWebhookUrl('default');
        const event = this.getNodeParameter('event') as string;

        // Verify the webhook still exists on Renderly's side, for the same URL and event
        try {
          const response = (await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'GET',
              url: `${BASE_URL}/webhooks`,
              json: true,
            },
          )) as { data: { webhooks: Array<{ id: string; url: string; events: string[] }> } };

          const exists = response.data.webhooks.some(
            (w) =>
              w.id === webhookData.webhookId && w.url === webhookUrl && w.events.includes(event),
          );

          if (!exists) {
            delete webhookData.webhookId;
            return false;
          }

          return true;
        } catch (error) {
          throw renderlyApiError(this.getNode(), error);
        }
      },

      async create(this: IHookFunctions): Promise<boolean> {
        const webhookUrl = this.getNodeWebhookUrl('default') as string;
        const event = this.getNodeParameter('event') as string;

        try {
          const response = (await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'POST',
              url: `${BASE_URL}/webhooks`,
              body: {
                url: webhookUrl,
                events: [event],
              },
              json: true,
            },
          )) as { data: { id: string } };

          const webhookData = this.getWorkflowStaticData('node');
          webhookData.webhookId = response.data.id;
        } catch (error) {
          throw renderlyApiError(this.getNode(), error);
        }
        return true;
      },

      async delete(this: IHookFunctions): Promise<boolean> {
        const webhookData = this.getWorkflowStaticData('node');

        if (!webhookData.webhookId) {
          return true;
        }

        try {
          await this.helpers.httpRequestWithAuthentication.call(
            this,
            'renderlyApi',
            {
              method: 'DELETE',
              url: `${BASE_URL}/webhooks`,
              qs: { id: webhookData.webhookId as string },
              json: true,
            },
          );
        } catch (error) {
          const apiError = renderlyApiError(this.getNode(), error);
          // 404: the webhook is already gone, so there is nothing to remove.
          if (apiError.httpCode !== '404') {
            this.logger.error('Could not remove the Renderly webhook', {
              webhookId: webhookData.webhookId,
              error: apiError.description ?? apiError.message,
            });
            return false;
          }
        }

        delete webhookData.webhookId;
        return true;
      },
    },
  };

  async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
    const body = this.getBodyData() as {
      event?: string;
      timestamp?: string;
      data?: {
        jobId?: string;
        status?: string;
        outputUrl?: string;
        outputSize?: number;
        errorMessage?: string;
        creditsUsed?: number;
        duration?: number;
        completedAt?: string;
      };
    };

    const data = body.data ?? {};

    return {
      workflowData: [
        this.helpers.returnJsonArray({
          event: body.event,
          timestamp: body.timestamp,
          jobId: data.jobId,
          status: data.status,
          outputUrl: data.outputUrl,
          errorMessage: data.errorMessage,
          creditsUsed: data.creditsUsed,
          duration: data.duration,
          fileSize: data.outputSize,
          completedAt: data.completedAt,
          // Renderly sends completedAt for both events. For a failed render it is the time of the failure.
          failedAt: body.event === 'render.failed' ? data.completedAt : undefined,
        }),
      ],
    };
  }
}
