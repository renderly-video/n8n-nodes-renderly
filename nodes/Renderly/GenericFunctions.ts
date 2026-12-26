import type { INode, JsonObject } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const BASE_URL = 'https://renderly.video/api/v1';

/**
 * Renderly sends the reason of a failed request as { error, details? }. n8n does not read that
 * shape and shows only the status code, so copy the reason into the description.
 */
export function renderlyApiError(node: INode, error: unknown, itemIndex?: number): NodeApiError {
  const apiError = new NodeApiError(node, error as JsonObject);
  const { error: reason, details } = (apiError.context.data ?? {}) as {
    error?: unknown;
    details?: unknown;
  };
  if (typeof reason === 'string') {
    apiError.description = Array.isArray(details) ? `${reason}: ${details.join('; ')}` : reason;
  }
  if (itemIndex !== undefined) {
    apiError.context.itemIndex = itemIndex;
  }
  return apiError;
}
