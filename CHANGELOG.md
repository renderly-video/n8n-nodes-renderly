# Changelog

## 1.1.0

Workflows that you made with an earlier version keep working. They keep node version 1 and its full output.

### Added

- **Simplify** on Get Render Status and Get Many Projects, in node version 1.1. It returns at most 10 fields.
- The Renderly node can be a tool for an AI Agent node.
- An SVG icon for the light and the dark theme, on both nodes and on the credential.
- Codex files, so that n8n finds the nodes by category and by search terms.
- An example workflow in `examples/`.

### Changed

- The labels List Projects and List Templates are now **Get Many Projects** and **Get Many Templates**. The stored values are the same.
- The label Event on the Renderly Trigger node is now **Trigger On**. The stored value is the same.
- The package needs n8n 1.85.0 or later.

### Fixed

- An error now shows the reason that Renderly sent, for example "Template not found" or "Insufficient credits".
- A value in Replacements that is not a JSON object now gives a clear message.
- The Job ID is encoded in the request URL, so it can no longer reach a different API endpoint.
- Output items are linked to their input items.
- Renderly Trigger: `fileSize` and `failedAt` are now read from the fields that Renderly sends.
- Renderly Trigger: a webhook that n8n could not check or remove is now reported.

## 1.0.1

- First version in this repository. It was not published to npm.

## 1.0.0

- First version on npm.
