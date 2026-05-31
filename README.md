# OmniGen Studio Desktop App

This repository contains a React frontend, a Node.js backend, and an Electron desktop shell.
The backend acts as a local proxy for Google Cloud Vertex AI calls.

This project is intended for demonstration and prototyping purposes only.
It is not intended for use in a production environment.

## Prerequisites

To run this application locally, you need:

* **Google Cloud SDK / gcloud CLI**
* **Application Default Credentials**

```bash
gcloud init
gcloud auth application-default login
```

* **Node.js and npm**

## Project Structure

* `frontend/`: React/Vite frontend application code.
* `backend/`: Node.js/Express server code for proxying Vertex AI requests.
* `electron/`: Electron desktop app entrypoint.

## Included Tools

The desktop app includes:

* Text generation
* Image generation
* Video generation

Image editing and live audio have been removed from this local desktop build.
Each included tool provides a model select box in its header.

## Backend Environment Variables

The `backend/.env.local` file contains:

* `API_BACKEND_HOST`
* `API_BACKEND_PORT`
* `API_PAYLOAD_MAX_SIZE`
* `GOOGLE_CLOUD_LOCATION`
* `GOOGLE_CLOUD_PROJECT`
* `PROXY_HEADER`

## Running Locally

```bash
npm install
npm run dev
```

## Building The Windows EXE

```bash
npm run dist
```

The generated update artifacts are written to:

```text
dist-desktop-final/
  OmniGen-Studio-Setup-0.1.0.exe
  OmniGen-Studio-Setup-0.1.0.exe.blockmap
  latest.yml
```

Keep all three files when uploading a GitHub Release. `latest.yml` and the
`.blockmap` file are required for Electron auto-update.

## GitHub Releases Auto-Update

The app is configured to read updates from:

```text
https://github.com/Anhquocqh25/Omnigen-Studio/releases
```

To publish a new update:

1. Create a GitHub repository named `omnigen-studio`.
2. Push this project to the repository.
3. Increase `version` in `package.json`, for example `0.1.0` to `0.1.1`.
4. Create and push a matching tag:

```bash
git tag v0.1.1
git push origin main --tags
```

The GitHub Actions release workflow builds the Windows installer and uploads
the release assets automatically. You can also publish from this PC with:

```bash
npm run dist:publish
```
