# n8n-nodes-renderly

This is an [n8n](https://n8n.io) community node for [Renderly](https://renderly.video), a video rendering API. Send a template and your data from a workflow, and get a finished MP4 back.

The package has two nodes:

- **Renderly** creates renders and reads their status.
- **Renderly Trigger** starts a workflow when a render completes or fails.

[Installation](#installation) | [Credentials](#credentials) | [Renderly node](#renderly-node) | [Renderly Trigger node](#renderly-trigger-node) | [Example workflow](#example-workflow) | [Compatibility](#compatibility) | [Resources](#resources)

## Installation

**Self-hosted n8n:** open **Settings > Community nodes**, select **Install**, and enter `n8n-nodes-renderly`. The [n8n installation guide](https://docs.n8n.io/integrations/community-nodes/installation-and-management) has the other methods.

From version 3.0, n8n turns community nodes from npm off by default. If you do not see **Install**, set the environment variable `N8N_UNVERIFIED_PACKAGES_ENABLED=true` and restart n8n.

**n8n Cloud:** n8n Cloud installs only the community nodes that n8n has verified. If you do not find Renderly in the nodes panel, call the [Renderly API](https://renderly.video/docs) with the HTTP Request node.

## Credentials

You need a Renderly account and an API key.

1. Sign in at [renderly.video](https://renderly.video).
2. Open **Settings > API Keys** and select **Generate Key**. Copy the key, because Renderly shows it only once.
3. In n8n, create a **Renderly API** credential and paste the key.

n8n sends the key as `Authorization: Bearer <key>`. The credential test calls `POST https://renderly.video/api/v1/auth/verify`, which is free.

## Renderly node

| Operation | What it does |
|-----------|--------------|
| Create Render | Starts a render from one of your projects or from a public template |
| Get Many Projects | Returns your projects that have variables |
| Get Many Templates | Returns the public templates and their variables |
| Get Render Status | Returns the status, the progress and the output URL of a render job |

### Create Render

Choose **My Project** or **System Template** in **Render From**. Pick the item from the list, or enter its ID.

Put your values in **Replacements** as a JSON object. Each name is a variable of the project or template. Get Many Projects and Get Many Templates return the variable names and their default values. A name that does not match a variable is ignored.

To use data from an earlier node, switch the field to **Expression** and wrap each value in `JSON.stringify`. Then quotes and line breaks in your data cannot break the JSON.

```
{
  "headline": {{ JSON.stringify($json.title) }},
  "background": {{ JSON.stringify($json.videoUrl) }}
}
```

Under **Additional Options** you can set the width, the height, the frame rate, the duration in frames, and a webhook URL for this one render.

The node returns the job ID at once and does not wait for the video. Renders use credits from your Renderly account.

### Get Render Status

Enter the job ID from Create Render. The status is `GENERATING`, `PENDING`, `PROCESSING`, `COMPLETED` or `FAILED`. A completed render has the video in `outputUrl`. A failed render has the reason in `errorMessage`.

**Simplify** returns the 10 most useful fields. Turn it off to get the full response.

## Renderly Trigger node

The trigger registers a webhook with Renderly when you publish (activate) the workflow. It removes the webhook when you unpublish (deactivate) the workflow. Your n8n instance must have a public URL, so that Renderly can reach it.

| Trigger on | Starts when |
|------------|-------------|
| Render Completed | A render completes |
| Render Failed | A render fails |

The output has `event`, `jobId`, `status`, `creditsUsed` and `completedAt`. A completed render also has `outputUrl`. A failed render also has `errorMessage` and `failedAt`.

The trigger starts for every render in your Renderly account. Each published trigger uses one webhook. An account can have 10 webhooks, or 25 on the Business plan.

## Example workflow

[render-and-receive.json](https://github.com/renderly-video/n8n-nodes-renderly/blob/main/examples/render-and-receive.json) has two parts:

1. **Start > Quote > Create Render** sends a quote and an author to the public template `social-card-daily-quote`. The video is 8 seconds long.
2. **Renderly Trigger > Video** receives the finished video and returns its URL.

To use it, copy the file content and paste it on the n8n canvas. Select your Renderly API credential in both Renderly nodes. Publish the workflow, then execute it from **Start**.

Replace **Start** with a Schedule Trigger, a Webhook or a spreadsheet node to render from your own data. Add a node after **Video** to post or store the video.

## Compatibility

The package needs n8n 1.85.0 or later. It was tested with n8n 1.85.0 and 3.7.6.

Version 1.1 of the Renderly node added Simplify. Nodes that you added before keep version 1 and return the full response.

## Resources

- [Renderly API documentation](https://renderly.video/docs)
- [Renderly and n8n](https://renderly.video/integrations/n8n)
- [Changelog](https://github.com/renderly-video/n8n-nodes-renderly/blob/main/CHANGELOG.md)
- Support: support@renderly.video

## Release

1. Change the version in `package.json` and add it to `CHANGELOG.md`.
2. Merge to `main`.
3. Push the tag `v<version>`, or create a GitHub release with that tag.

The [Publish workflow](https://github.com/renderly-video/n8n-nodes-renderly/blob/main/.github/workflows/publish.yml) then lints, builds and publishes the package to npm with a provenance statement.

## License

[MIT](LICENSE)
