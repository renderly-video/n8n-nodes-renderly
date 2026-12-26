import type {
  IAuthenticateGeneric,
  Icon,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

export class RenderlyApi implements ICredentialType {
  name = 'renderlyApi';
  displayName = 'Renderly API';
  icon: Icon = {
    light: 'file:../icons/renderly.svg',
    dark: 'file:../icons/renderly.dark.svg',
  };
  documentationUrl = 'https://renderly.video/docs/guide/api-keys';

  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      placeholder: 'e.g. rnd_...',
      description: 'Your Renderly API key. Create one in your Renderly dashboard, under Settings > API Keys.',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        Authorization: '=Bearer {{$credentials.apiKey}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: 'https://renderly.video/api/v1',
      url: '/auth/verify',
      method: 'POST',
    },
  };
}
