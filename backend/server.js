
/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import dotenv from 'dotenv';
import express from 'express';
import { GoogleAuth } from 'google-auth-library';
import fetch from 'node-fetch';
import rateLimit from 'express-rate-limit';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env.local') });

const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-App-Proxy');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});
app.use(express.json({limit: process?.env?.API_PAYLOAD_MAX_SIZE || "256mb"}));

const PORT = process?.env?.API_BACKEND_PORT || 5000;
const API_BACKEND_HOST = process?.env?.API_BACKEND_HOST || "127.0.0.1";
const DEFAULT_PROXY_HEADER = '9zzFmC4kpzw5hlwbyC2KduPyQku8lB5u';

const CONFIG_DIR = process.env.OMNIGEN_CONFIG_DIR || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'OmniGen Studio');
const CONFIG_PATH = path.join(CONFIG_DIR, 'settings.json');
const PROXY_HEADER = process?.env?.PROXY_HEADER || DEFAULT_PROXY_HEADER;
const DEBUG_PROXY_LOGS = process.env.OMNIGEN_DEBUG_PROXY === '1';

function proxyDebug(...args) {
  if (DEBUG_PROXY_LOGS) {
    console.info(...args);
  }
}

app.set('trust proxy', 1 /* number of proxies between user and server */);

// IMPORTANT: Vertex AI Studio Rate Limiting
// This rate limiting configuration protects your backend APIs from abuse.
// Removing it exposes your service to DoS attacks and unexpected costs.
const proxyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // Set ratelimit window at 15min (in ms)
    max: 100, // Limit each IP to 100 requests per window 
    standardHeaders: true, // Return rate limit info in the "RateLimit-*" headers
    legacyHeaders: false, // no "X-RateLimit-*" headers
    message: {
      error: 'Too many requests',
      message: 'You have exceed the request limit, please try again later.'
    },
});
// Apply the rate limiter to the /api-proxy route before the main proxy logic
app.use('/api-proxy', proxyLimiter);

const API_CLIENT_MAP = [
 {
    name: "VertexGenAi:generateContent",
    patternForProxy: "https://{{endpoint}}/{{version}}/publishers/google/models/{{model}}:generateContent",
    getApiEndpoint: (context, params) => {
      return `https://aiplatform.clients6.google.com/${params['version']}/projects/${context.projectId}/locations/${getModelRegion(context, params)}/publishers/google/models/${params['model']}:generateContent`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "VertexGenAi:predict",
    patternForProxy: "https://{{endpoint}}/{{version}}/publishers/google/models/{{model}}:predict",
    getApiEndpoint: (context, params) => {
      return `https://aiplatform.clients6.google.com/${params['version']}/projects/${context.projectId}/locations/${getModelRegion(context, params)}/publishers/google/models/${params['model']}:predict`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "VertexGenAi:predictLongRunning",
    patternForProxy: "https://{{endpoint}}/{{version}}/publishers/google/models/{{model}}:predictLongRunning",
    getApiEndpoint: (context, params) => {
      return `https://aiplatform.clients6.google.com/${params['version']}/projects/${context.projectId}/locations/${getModelRegion(context, params)}/publishers/google/models/${params['model']}:predictLongRunning`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "VertexGenAi:fetchPredictOperation",
    patternForProxy: "https://{{endpoint}}/{{version}}/projects/{{project_id}}/locations/{{location_id}}/publishers/google/models/{{model}}:fetchPredictOperation",
    getApiEndpoint: (_context, params) => {
      return `https://${toVertexProxyEndpoint(params['endpoint'])}/${params['version']}/projects/${params['project_id']}/locations/${params['location_id']}/publishers/google/models/${params['model']}:fetchPredictOperation`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "VertexGenAi:fetchPredictOperationWithOperationPath",
    patternForProxy: "https://{{endpoint}}/{{version}}/projects/{{project_id}}/locations/{{location_id}}/publishers/google/models/{{model}}/operations/{{operation_id}}:fetchPredictOperation",
    getApiEndpoint: (_context, params) => {
      return `https://${toVertexProxyEndpoint(params['endpoint'])}/${params['version']}/projects/${params['project_id']}/locations/${params['location_id']}/publishers/google/models/${params['model']}/operations/${params['operation_id']}:fetchPredictOperation`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "VertexGenAi:streamGenerateContent",
    patternForProxy: "https://{{endpoint}}/{{version}}/publishers/google/models/{{model}}:streamGenerateContent",
    getApiEndpoint: (context, params) => {
      return `https://aiplatform.clients6.google.com/${params['version']}/projects/${context.projectId}/locations/${getModelRegion(context, params)}/publishers/google/models/${params['model']}:streamGenerateContent`;
    },
    isStreaming: true,
    transformFn: (response) => {
        let normalizedResponse = response.trim();
        while (normalizedResponse.startsWith(',') || normalizedResponse.startsWith('[')) {
          normalizedResponse = normalizedResponse.substring(1).trim();
        }
        while (normalizedResponse.endsWith(',') || normalizedResponse.endsWith(']')) {
          normalizedResponse = normalizedResponse.substring(0, normalizedResponse.length - 1).trim();
        }

        if (!normalizedResponse.length) {
          return {result: null, inProgress: false};
        }

        if (!normalizedResponse.endsWith('}')) {
          return {result: normalizedResponse, inProgress: true};
        }

        try {
          const parsedResponse = JSON.parse(`${normalizedResponse}`);
          const transformedResponse = `data: ${JSON.stringify(parsedResponse)}\n\n`;
          return {result: transformedResponse, inProgress: false};
        } catch (error) {
          throw new Error(`Failed to parse response: ${error}.`);
        }
    },
  },
 {
    name: "ReasoningEngine:query",
    patternForProxy: "https://{{endpoint_location}}-aiplatform.googleapis.com/{{version}}/projects/{{project_id}}/locations/{{location_id}}/reasoningEngines/{{engine_id}}:query",
    getApiEndpoint: (context, params) => {
      return `https://${params['endpoint_location']}-aiplatform.clients6.google.com/v1beta1/projects/${params['project_id']}/locations/${params['location_id']}/reasoningEngines/${params['engine_id']}:query`;
    },
    isStreaming: false,
    transformFn: null,
  },
 {
    name: "ReasoningEngine:streamQuery",
    patternForProxy: "https://{{endpoint_location}}-aiplatform.googleapis.com/{{version}}/projects/{{project_id}}/locations/{{location_id}}/reasoningEngines/{{engine_id}}:streamQuery",
    getApiEndpoint: (context, params) => {
      return `https://${params['endpoint_location']}-aiplatform.clients6.google.com/v1beta1/projects/${params['project_id']}/locations/${params['location_id']}/reasoningEngines/${params['engine_id']}:streamQuery`;
    },
    isStreaming: true,
    transformFn: null,
  },
].map((client) => ({ ...client, patternInfo: parsePattern(client.patternForProxy) }));

function getModelRegion(context, params) {
  if (params?.model?.startsWith('gemini-3-') || params?.model === 'gemini-2.5-flash-image') {
    return 'global';
  }
  return context.region;
}

function toVertexProxyEndpoint(endpoint) {
  if (endpoint === 'aiplatform.googleapis.com') return 'aiplatform.clients6.google.com';
  if (endpoint.endsWith('-aiplatform.googleapis.com')) {
    return endpoint.replace('-aiplatform.googleapis.com', '-aiplatform.clients6.google.com');
  }
  throw new Error(`Unsupported Vertex AI endpoint: ${endpoint}`);
}

function sanitizeSettings(input = {}) {
  return {
    apiKey: typeof input.apiKey === 'string' ? input.apiKey.trim() : '',
    projectId: typeof input.projectId === 'string' ? input.projectId.trim() : '',
    location: typeof input.location === 'string' ? input.location.trim() : '',
    serviceAccountPath: typeof input.serviceAccountPath === 'string' ? input.serviceAccountPath.trim() : '',
    videoOutputGcsUri: typeof input.videoOutputGcsUri === 'string' ? input.videoOutputGcsUri.trim() : '',
  };
}

async function readSettingsFile() {
  try {
    const raw = await fs.readFile(CONFIG_PATH, 'utf8');
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return {};
  }
}

async function hasSavedSettingsFile() {
  try {
    await fs.access(CONFIG_PATH);
    return true;
  } catch {
    return false;
  }
}

async function writeSettingsFile(settings) {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  await fs.writeFile(CONFIG_PATH, JSON.stringify(sanitizeSettings(settings), null, 2), 'utf8');
}

async function getRuntimeSettings() {
  const fileSettings = await readSettingsFile();
  return {
    apiKey: fileSettings.apiKey || process.env.API_KEY || '',
    projectId: fileSettings.projectId || process.env.GOOGLE_CLOUD_PROJECT || '',
    location: fileSettings.location || process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
    serviceAccountPath: fileSettings.serviceAccountPath || process.env.GOOGLE_APPLICATION_CREDENTIALS || '',
    videoOutputGcsUri: fileSettings.videoOutputGcsUri || process.env.VIDEO_OUTPUT_GCS_URI || '',
  };
}

function publicSettings(settings) {
  return {
    projectId: settings.projectId,
    location: settings.location,
    serviceAccountPath: settings.serviceAccountPath,
    videoOutputGcsUri: settings.videoOutputGcsUri,
    hasApiKey: Boolean(settings.apiKey),
    apiKeyLast4: settings.apiKey ? settings.apiKey.slice(-4) : '',
  };
}

function hasProxyHeader(req) {
  return req.headers['x-app-proxy'] === PROXY_HEADER;
}

function credentialSource(settings, hasSavedSettings) {
  if (settings.serviceAccountPath) return `service account: ${settings.serviceAccountPath}`;
  if (hasSavedSettings) return 'Application Default Credentials on this PC';
  return 'environment/default credentials';
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parsePattern(pattern) {
  const paramRegex = /\{\{(.*?)\}\}/g;
  const params = [];
  const parts = [];
  let lastIndex = 0;
  let match;

  while ((match = paramRegex.exec(pattern)) !== null) {
    params.push(match[1]);
    const literalPart = pattern.substring(lastIndex, match.index);
    parts.push(escapeRegex(literalPart));
    parts.push(`(?<${match[1]}>[^/]+)`);
    lastIndex = paramRegex.lastIndex;
  }
  parts.push(escapeRegex(pattern.substring(lastIndex)));
  const regexString = parts.join('');

  return {regex: new RegExp(`^${regexString}$`), params};
}

function extractParams(patternInfo, url) {
  const match = url.match(patternInfo.regex);
  if (!match) return null;
  const params = {};
  patternInfo.params.forEach((paramName, index) => {
    params[paramName] = match[index + 1];
  });
  if (params.endpoint && !(params.endpoint === 'aiplatform.googleapis.com' || params.endpoint.endsWith('-aiplatform.googleapis.com'))) {
    return null;
  }
  return params;
}

async function getAccessToken(res) {
  try {
    const settings = await getRuntimeSettings();
    const auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
      ...(settings.serviceAccountPath ? { keyFilename: settings.serviceAccountPath } : {}),
    });
    const authClient = await auth.getClient();
    const token = await authClient.getAccessToken();
    return token.token;
  } catch (error) {
    console.error('[Node Proxy] Authentication error:', error);
    if (!res) return null;
    if (error.code === 'ERR_GCLOUD_NOT_LOGGED_IN' || (error.message && error.message.includes('Could not load the default credentials'))) {
      res.status(401).json({
        error: 'Authentication Required',
        message: 'Google Cloud Application Default Credentials not found or invalid. Please run "gcloud auth application-default login" and try again.',
      });
    } else {
      res.status(500).json({ error: `Authentication failed: ${error.message}` });
    }
    return null;
  }
}

function getRequestHeaders(accessToken, settings) {
  return {
    'Authorization': `Bearer ${accessToken}`,
    'X-Goog-User-Project': settings.projectId,
    'Content-Type': 'application/json',
  };
}

app.get('/settings', async (req, res) => {
  if (!hasProxyHeader(req)) return res.status(403).send('Forbidden');
  const settings = await getRuntimeSettings();
  res.json(publicSettings(settings));
});

app.post('/settings', async (req, res) => {
  if (!hasProxyHeader(req)) return res.status(403).send('Forbidden');
  const current = await getRuntimeSettings();
  const incoming = sanitizeSettings(req.body);
  const nextSettings = {
    apiKey: incoming.apiKey || current.apiKey,
    projectId: incoming.projectId || current.projectId,
    location: incoming.location || current.location,
    serviceAccountPath: incoming.serviceAccountPath,
    videoOutputGcsUri: incoming.videoOutputGcsUri,
  };
  await writeSettingsFile(nextSettings);
  res.json(publicSettings(nextSettings));
});

app.get('/auth/status', async (req, res) => {
  if (!hasProxyHeader(req)) return res.status(403).send('Forbidden');
  const settings = await getRuntimeSettings();
  const hasSavedSettings = await hasSavedSettingsFile();
  if (!hasSavedSettings) {
    return res.status(428).json({
      error: 'Configuration not saved',
      message: 'Configuration has not been saved in this app yet. Enter Project ID or choose a service account, press Save Config, then check auth again.',
    });
  }
  if (!settings.projectId) {
    return res.status(400).json({ error: 'Missing project ID', message: 'Please enter Google Cloud Project ID first.' });
  }
  try {
    const token = await getAccessToken();
    if (!token) throw new Error('No access token returned.');
    const projectResponse = await fetch(`https://cloudresourcemanager.googleapis.com/v1/projects/${encodeURIComponent(settings.projectId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Goog-User-Project': settings.projectId,
      },
    });
    const projectPayload = await projectResponse.json().catch(() => ({}));
    if (!projectResponse.ok) {
      return res.status(projectResponse.status).json({
        error: projectPayload.error?.message || projectResponse.statusText,
        message: `Credentials were found, but they cannot access project "${settings.projectId}". ${projectPayload.error?.message || projectResponse.statusText}`,
      });
    }
    const vertexStatusResponse = await fetch(`https://aiplatform.googleapis.com/v1/projects/${encodeURIComponent(settings.projectId)}/locations/${encodeURIComponent(settings.location || 'us-central1')}/datasets?pageSize=1`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Goog-User-Project': settings.projectId,
      },
    });
    const vertexPayload = await vertexStatusResponse.json().catch(() => ({}));
    if (!vertexStatusResponse.ok) {
      return res.status(vertexStatusResponse.status).json({
        error: vertexPayload.error?.message || vertexStatusResponse.statusText,
        message: `Credentials can access project "${settings.projectId}", but Vertex AI is not ready in "${settings.location || 'us-central1'}". ${vertexPayload.error?.message || vertexStatusResponse.statusText}`,
      });
    }
    res.json({
      ok: true,
      message: `Credentials are valid for project "${settings.projectId}" and Vertex AI in "${settings.location || 'us-central1'}" using ${credentialSource(settings, hasSavedSettings)}.`,
    });
  } catch (error) {
    res.status(401).json({ error: 'Authentication failed', message: error.message || String(error) });
  }
});

// --- Proxy Endpoint ---
app.post('/api-proxy', async (req, res) => {

  // Check for the custom header added by the shim
  if (!hasProxyHeader(req)) {
    return res.status(403).send('Forbidden: Request must originate from the Vertex App shim.');
  }

  const { originalUrl, method, headers, body } = req.body;
  if (!originalUrl) {
    return res.status(400).send('Bad Request: originalUrl is required.');
  }

  // 1. Find the matching API client
  const apiClient = API_CLIENT_MAP.find(p => {
    // We store extractedParams on req for use later if needed, though getVertexUrl takes it as arg.
    req.extractedParams = extractParams(p.patternInfo, originalUrl);
    return req.extractedParams !== null;
  });

  if (!apiClient) {
    console.error(`[Node Proxy] No API client handler found for URL: ${originalUrl}`);
    return res.status(404).json({ error: `No proxy handler found for URL: ${originalUrl}` });
  }

  const extractedParams = req.extractedParams;
  proxyDebug(`[Node Proxy] Matched API client: ${apiClient.name}`);
  try {
    // 2. Get authenticated access token
    const settings = await getRuntimeSettings();
    if (!settings.projectId) {
      return res.status(400).json({ error: 'Missing Google Cloud Project ID. Open Configuration and set a project ID.' });
    }
    const accessToken = await getAccessToken(res);
    if (!accessToken) return;

    // 3. Construct the full API URL using env-set GOOGLE_CLOUD_PROJECT/LOCATION and extracted params
    const context = {projectId: settings.projectId, region: settings.location};
    const apiUrl = apiClient.getApiEndpoint(context, extractedParams);
    proxyDebug(`[Node Proxy] Forwarding to Vertex API: ${apiUrl}`);

    // 4. Prepare headers for the API call
    const apiHeaders = getRequestHeaders(accessToken, settings);

    const apiFetchOptions = {
      method: method || 'POST',
      headers: {...apiHeaders, ...headers},
      body: body ? body : undefined,
    };

    // 5. Make the call to the API
    const apiResponse = await fetch(apiUrl, apiFetchOptions);

    // 6. Respond to the client based on stream type
    if (apiClient.isStreaming) {
      proxyDebug(`[Node Proxy] Sending STREAMING response for ${apiClient.name}`);
      // Set headers for a streaming JSON response
      res.writeHead(apiResponse.status, {
        'Content-Type': 'text/event-stream',
        'Transfer-Encoding': 'chunked',
        'Connection': 'keep-alive',
      });
      // Immediately send headers
      res.flushHeaders();

      if (!apiResponse.body) {
        console.error('[Node Proxy] Streaming response has no body.');
        return res.end(JSON.stringify({ error: 'Streaming response body is null' }));
      }

      const decoder = new TextDecoder();
      let deltaChunk = '';
      apiResponse.body.on('data', (encodedChunk) => {
        if (res.writableEnded) return; // Prevent writing after res.end()

        try {
          if (!apiClient.transformFn) {
            res.write(encodedChunk);
          } else {
            const decodedChunk = decoder.decode(encodedChunk, { stream: true });
            deltaChunk = deltaChunk + decodedChunk;

            const {result, inProgress} = apiClient.transformFn(deltaChunk);
            if (result && !inProgress) {
              deltaChunk = '';
              res.write(new TextEncoder().encode(result));
            }
          }
        } catch (error) {
          console.error(`[Node Proxy] Error processing streaming response for ${apiClient.name}`);
          console.error(error);
        }
      });

      apiResponse.body.on('end', () => {
        deltaChunk = '';
        proxyDebug(`[Node Proxy] Vertex stream finished and all data processed for ${apiClient.name}`);
        res.end();
      });

      apiResponse.body.on('error', (streamError) => {
        console.error('[Node Proxy] Error from Vertex stream:', streamError);
        if (!res.writableEnded) {
          res.end(JSON.stringify({ proxyError: 'Stream error from Vertex AI', details: streamError.message }));
        }
      });

      res.on('error', (resError) => {
        console.error('[Node Proxy] Error writing to client response:', resError);
        // The source stream might need to be destroyed if an error occurs here.
        if (apiResponse.body && typeof apiResponse.body.destroy === 'function') {
             apiResponse.body.destroy(resError);
        }
      });
    } else {
      // Non-streaming response handling
      proxyDebug(`[Node Proxy] Sending JSON response for ${apiClient.name}`);
      const data = await apiResponse.json();
      res.status(apiResponse.status).json(data);
    }
  } catch (error) {
    console.error(`[Node Proxy] Error proxying request for ${apiClient.name}`);
    console.error(error)
    res.status(500).json({ error: error });
  }
});

app.post('/media-proxy', proxyLimiter, async (req, res) => {
  if (!hasProxyHeader(req)) {
    return res.status(403).send('Forbidden: Request must originate from the Vertex App shim.');
  }

  const { originalUrl } = req.body;
  if (!originalUrl) {
    return res.status(400).send('Bad Request: originalUrl is required.');
  }

  let mediaUrl = originalUrl;
  if (originalUrl.startsWith('gs://')) {
    const withoutScheme = originalUrl.slice('gs://'.length);
    const slashIndex = withoutScheme.indexOf('/');
    if (slashIndex <= 0) {
      return res.status(400).json({ error: 'Invalid GCS media URI' });
    }
    const bucket = withoutScheme.slice(0, slashIndex);
    const objectPath = withoutScheme.slice(slashIndex + 1).split('/').map(encodeURIComponent).join('/');
    mediaUrl = `https://storage.googleapis.com/${bucket}/${objectPath}`;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(mediaUrl);
  } catch (error) {
    return res.status(400).json({ error: 'Invalid media URL' });
  }

  const allowedHosts = ['aiplatform.googleapis.com', 'aiplatform.clients6.google.com', 'storage.googleapis.com'];
  if (!allowedHosts.some((host) => parsedUrl.hostname === host || parsedUrl.hostname.endsWith(`-${host}`))) {
    return res.status(403).json({ error: 'Media URL host is not allowed' });
  }

  try {
    const settings = await getRuntimeSettings();
    const accessToken = await getAccessToken(res);
    if (!accessToken) return;

    const apiResponse = await fetch(mediaUrl, {
      method: 'GET',
      headers: getRequestHeaders(accessToken, settings),
    });

    res.status(apiResponse.status);
    const contentType = apiResponse.headers.get('content-type');
    if (contentType) res.setHeader('Content-Type', contentType);

    if (!apiResponse.body) {
      return res.end();
    }
    apiResponse.body.pipe(res);
  } catch (error) {
    console.error('[Node Proxy] Error proxying media download');
    console.error(error);
    res.status(500).json({ error: error.message || String(error) });
  }
});

const server = app.listen(PORT, API_BACKEND_HOST, () => {
  console.info(`Vertex AI Backend listening at http://localhost:${PORT}`);
});


const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', async (request, socket, head) => {
  const url = new URL(request.url, `http://${request.headers.host}`);

  if (url.pathname === '/ws-proxy') {
    
    let targetUrl = url.searchParams.get('target');
    if (!targetUrl) {
      proxyDebug('[Node Proxy] Missing target URL');
      socket.destroy();
      return;
    }

    if (targetUrl === 'wss://aiplatform.googleapis.com//ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent') {
      const settings = await getRuntimeSettings();
      const location = settings.location === 'global' ? 'us-central1' : settings.location;
      targetUrl = `wss://${location}-aiplatform.googleapis.com//ws/google.cloud.aiplatform.v1beta1.LlmBidiService/BidiGenerateContent`;
    } else {
      proxyDebug('[Node Proxy] Invalid target URL');
      socket.destroy();
      return;
    }

    let accessToken;

    try {
      accessToken = await getAccessToken();
      if (!accessToken) throw new Error('No token');
    } catch (err) {
      proxyDebug('[Node Proxy] Authentication failed');
      socket.destroy();
      return;
    }

    proxyDebug(`[Node Proxy] Initiating upstream connection to: ${targetUrl}`);

    let upstreamWs;

    try {
      const settings = await getRuntimeSettings();
      upstreamWs = new WebSocket(targetUrl, {
        headers: getRequestHeaders(accessToken, settings)
      });
    } catch (e) {
      console.error('[Node Proxy] Invalid Upstream URL');
      socket.destroy();
      return;
    }

    const initialErrorHandler = (error) => {
      console.error('[Node Proxy] Upstream connection failed:', error);
      upstreamWs.removeEventListener('open', onUpstreamOpen);

      if (socket.writable) {
        socket.write('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        socket.destroy();
      }
    };

    upstreamWs.once('error', initialErrorHandler);

    // 5. Handle Successful Upstream Connection
    const onUpstreamOpen = () => {
      // Remove the "bootstrapping" error handler
      upstreamWs.removeListener('error', initialErrorHandler);

      // Perform the HTTP -> WebSocket upgrade for the Client
      wss.handleUpgrade(request, socket, head, (ws) => {

        upstreamWs.on('message', (data, isBinary) => {
          const logMsg = isBinary ? '<Binary Data>' : data.toString();
          proxyDebug(`[Upstream -> Client] [${new Date().toISOString()}]: ${logMsg}`);

          if (ws.readyState === WebSocket.OPEN) {
            if (data === undefined || data === null) {
              console.warn('[Node Proxy] Attempted to send undefined/null data to client');
              return;
            }
            ws.send(data, { binary: isBinary });
          }
        });

        ws.on('message', async (data, isBinary) => {
          const logMsg = isBinary ? '<Binary Data>' : data.toString();

          let dataJson = {};
          try {
            dataJson = JSON.parse(data.toString());
          } catch (error) {
            console.error('[Node Proxy] Failed to parse message from client:', error);
            ws.close(1011, 'Failed to parse message');
          }

          if (dataJson['setup']) {
            const settings = await getRuntimeSettings();
            dataJson['setup']['model'] = `projects/${settings.projectId}/locations/${settings.location}/${dataJson['setup']['model']}`;
          }

          if (upstreamWs.readyState === WebSocket.OPEN) {
            upstreamWs.send(JSON.stringify(dataJson), { binary: false });
          }
        });

        upstreamWs.on('error', (error) => {
          console.error('[Node Proxy] Upstream error:', error);
          ws.close(1011, error.message);
        });

        upstreamWs.on('close', (code, reason) => {
          proxyDebug(`[Node Proxy] Upstream closed: ${code} ${reason}`);
          if (ws.readyState === WebSocket.OPEN) {
            ws.close(code, reason);
          }
        });

        ws.on('error', (error) => {
          console.error('[Node Proxy] Client error:', error);
          upstreamWs.close(1011, error.message);
        });

        ws.on('close', (code, reason) => {
          proxyDebug(`[Node Proxy] Client closed: ${code} ${reason}`);
          if (upstreamWs.readyState === WebSocket.OPEN) {
            upstreamWs.close(1000, reason);
          }
        });

        wss.emit('connection', ws, request);
      });
    };

    upstreamWs.once('open', onUpstreamOpen);

  } else {
    // Path did not match
    socket.destroy();
  }
});
