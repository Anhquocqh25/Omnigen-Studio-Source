import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Video, Loader2, Upload, PlayCircle, Settings, Volume2, VolumeX, Download, X, Link2 } from 'lucide-react';
import { extendVideo, generateVideoWithMetadata, getVideoModelCapabilities, normalizeVideoSettings, splitBatchPrompts, VIDEO_MODELS } from '../services/geminiService.ts';
import { fileToBase64 } from '../utils.ts';
import { FileData } from '../types.ts';
import { loadPersistedState, savePersistedState } from '../utils/persistedState.ts';
import { addVideoBytesToLibrary } from '../services/mediaLibrary.ts';

const VIDEO_STATE_KEY = 'omnigen.videoTool.v1';

type StoryStrategy = 'independent' | 'sequential' | 'extend_previous';

type VideoResultGroup = {
  prompt: string;
  status: 'idle' | 'running' | 'success' | 'error';
  statusMessage?: string;
  videoUrl?: string;
  videoUri?: string;
  videoBytes?: string;
  mimeType?: string;
  error?: string;
};

export const VideoTool: React.FC = () => {
  const initialState = loadPersistedState(VIDEO_STATE_KEY, {
    model: VIDEO_MODELS[0].value,
    prompt: '',
    aspectRatio: '9:16',
    includeAudio: false,
    duration: 8,
    resolution: '720p',
    storyMode: false,
    storyStrategy: 'independent' as StoryStrategy,
  });
  const [model, setModel] = useState(initialState.model);
  const [prompt, setPrompt] = useState(initialState.prompt);
  const [sourceImage, setSourceImage] = useState<FileData | null>(null);
  const [endFrame, setEndFrame] = useState<FileData | null>(null);
  const [aspectRatio, setAspectRatio] = useState(initialState.aspectRatio);
  const [duration, setDuration] = useState(Number(initialState.duration || 8));
  const [resolution, setResolution] = useState<'720p' | '1080p'>(initialState.resolution || '720p');
  const [includeAudio, setIncludeAudio] = useState(Boolean(initialState.includeAudio));
  const [storyMode, setStoryMode] = useState(Boolean(initialState.storyMode));
  const [storyStrategy, setStoryStrategy] = useState<StoryStrategy>(initialState.storyStrategy || 'independent');
  const [isLoading, setIsLoading] = useState(false);
  const [videoResults, setVideoResults] = useState<VideoResultGroup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const startFrameInputRef = useRef<HTMLInputElement>(null);
  const endFrameInputRef = useRef<HTMLInputElement>(null);

  const prompts = useMemo(() => splitBatchPrompts(prompt), [prompt]);
  const selectedModel = useMemo(() => getVideoModelCapabilities(model), [model]);
  const normalizedSettings = useMemo(
    () => normalizeVideoSettings({ aspectRatio, durationSeconds: duration, resolution, includeAudio }, model),
    [aspectRatio, duration, resolution, includeAudio, model]
  );

  useEffect(() => {
    if (!selectedModel.supportsImageInput) setSourceImage(null);
    if (!selectedModel.supportsLastFrame) setEndFrame(null);
    if (!selectedModel.supportsAudio) setIncludeAudio(false);
    if (!selectedModel.aspectRatios.includes(aspectRatio)) setAspectRatio(selectedModel.aspectRatios[0]);
    if (!selectedModel.durationOptions.includes(duration)) setDuration(selectedModel.durationOptions[selectedModel.durationOptions.length - 1]);
    if (!selectedModel.supportsResolution) setResolution('720p');
    if (!selectedModel.supportsExtension && storyStrategy === 'extend_previous') setStoryStrategy('sequential');
  }, [selectedModel, aspectRatio, duration, storyStrategy]);

  useEffect(() => {
    savePersistedState(VIDEO_STATE_KEY, { model, prompt, aspectRatio, includeAudio, duration, resolution, storyMode, storyStrategy });
  }, [model, prompt, aspectRatio, includeAudio, duration, resolution, storyMode, storyStrategy]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>, target: 'start' | 'end') => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const fileData = await fileToBase64(file);
      if (target === 'start') setSourceImage(fileData);
      if (target === 'end') setEndFrame(fileData);
      event.target.value = '';
    } catch {
      setError('Failed to read image file.');
    }
  };

  const buildStoryPrompt = (basePrompt: string, index: number, total: number) => {
    if (!storyMode) return basePrompt;
    const strategyText =
      storyStrategy === 'extend_previous'
        ? 'Continue directly from the previous clip as one continuous sequence.'
        : storyStrategy === 'sequential'
          ? 'Treat this as one scene in a connected story sequence.'
          : 'Keep this clip visually consistent with the same campaign style.';
    return `${basePrompt}\n\nConsistent Scene: Keep the same character identity, outfit, location, lighting, camera style, color grading, and realism across all clips. Scene ${index + 1} of ${total}. ${strategyText}`;
  };

  const handleGenerate = async () => {
    if (!prompts.length) return;
    setIsLoading(true);
    setError(null);
    const groups: VideoResultGroup[] = prompts.map((item) => ({ prompt: item, status: 'idle' }));
    setVideoResults(groups);

    let previousResult: VideoResultGroup | null = null;
    try {
      for (const [index, itemPrompt] of prompts.entries()) {
        const finalPrompt = buildStoryPrompt(itemPrompt, index, prompts.length);
        groups[index] = { ...groups[index], status: 'running', statusMessage: 'Starting video job...' };
        setVideoResults([...groups]);

        const onProgress = (message: string) => {
          groups[index] = { ...groups[index], status: 'running', statusMessage: message };
          setVideoResults([...groups]);
        };

        const result = storyMode && storyStrategy === 'extend_previous' && previousResult
          ? await extendVideo(
              finalPrompt,
              previousResult.videoUri
                ? { uri: previousResult.videoUri, data: '', mimeType: previousResult.mimeType || 'video/mp4' }
                : { data: previousResult.videoBytes || '', mimeType: previousResult.mimeType || 'video/mp4' },
              onProgress,
              { aspectRatio, durationSeconds: 7, resolution: '720p', includeAudio, feature: 'extension' },
              model
            )
          : await generateVideoWithMetadata(
              finalPrompt,
              sourceImage || undefined,
              onProgress,
              {
                aspectRatio: normalizedSettings.aspectRatio,
                durationSeconds: normalizedSettings.durationSeconds,
                resolution: normalizedSettings.resolution,
                includeAudio: normalizedSettings.includeAudio,
              },
              model,
              endFrame || undefined
            );

        groups[index] = {
          ...groups[index],
          status: 'success',
          statusMessage: 'Video ready',
          videoUrl: result.previewUrl,
          videoUri: result.videoUri,
          videoBytes: result.videoBytes,
          mimeType: result.mimeType,
        };
        previousResult = groups[index];
        setVideoResults([...groups]);

        if (result.videoBytes) {
          await addVideoBytesToLibrary({
            kind: 'video',
            name: `omnigen-video-${new Date().toISOString().replace(/[:.]/g, '-')}-${index + 1}.mp4`,
            videoBytes: result.videoBytes,
            mimeType: result.mimeType,
            source: 'Video Tool',
            prompt: finalPrompt,
            model,
          });
        }
      }
    } catch (err: any) {
      const message = err.message || 'Failed to generate video';
      const runningIndex = groups.findIndex((group) => group.status === 'running');
      if (runningIndex >= 0) groups[runningIndex] = { ...groups[runningIndex], status: 'error', error: message, statusMessage: undefined };
      setVideoResults([...groups]);
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const downloadCurrentVideo = (videoUrl?: string) => {
    if (!videoUrl) return;
    const link = document.createElement('a');
    link.href = videoUrl;
    link.download = `omnigen-video-${new Date().toISOString().replace(/[:.]/g, '-')}.mp4`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const renderFramePicker = (label: string, image: FileData | null, target: 'start' | 'end') => {
    const disabled = target === 'start' ? !selectedModel.supportsImageInput : !selectedModel.supportsLastFrame;
    const ref = target === 'start' ? startFrameInputRef : endFrameInputRef;
    return (
      <div>
        <label className="block text-sm font-medium text-slate-300 mb-2">{label}</label>
        <div
          className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center min-h-[120px] transition-colors cursor-pointer ${
            disabled
              ? 'border-slate-800 bg-slate-800/30 opacity-60 cursor-not-allowed'
              : image ? 'border-orange-500/50 bg-orange-500/5' : 'border-slate-700 hover:border-slate-500 bg-slate-800/50'
          }`}
          onClick={() => !disabled && ref.current?.click()}
        >
          <input ref={ref} type="file" onChange={(event) => handleFileChange(event, target)} accept="image/*" className="hidden" />
          {image ? (
            <div className="relative w-full flex justify-center">
              <img src={image.uri} alt={label} className="max-h-[100px] object-contain rounded" />
              <button
                onClick={(event) => {
                  event.stopPropagation();
                  if (target === 'start') setSourceImage(null);
                  if (target === 'end') setEndFrame(null);
                }}
                className="absolute top-0 right-0 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs transform translate-x-2 -translate-y-2"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <div className="text-center text-slate-400 flex flex-col items-center">
              <Upload className="w-6 h-6 mb-1 opacity-50" />
              <span className="text-sm">{disabled ? 'Not supported by model' : 'Upload image'}</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Video className="w-6 h-6 text-orange-400" />
            Video Generation
          </h2>
        </div>
        <select
          value={model}
          onChange={(event) => setModel(event.target.value)}
          className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg focus:ring-orange-500 focus:border-orange-500 block p-2 outline-none"
        >
          {VIDEO_MODELS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-6 flex flex-col lg:flex-row gap-8">
        <div className="w-full lg:w-1/3 space-y-6">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Batch prompts</label>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="One video prompt per line..."
              className="w-full h-40 bg-slate-800 border border-slate-700 rounded-xl p-4 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 resize-none"
            />
            <p className="mt-2 text-xs text-slate-500">{prompts.length || 0} prompt(s). Total output: {prompts.length || 0} video job(s).</p>
          </div>

          {renderFramePicker('Starting Image (Optional)', sourceImage, 'start')}
          {renderFramePicker('End Frame (Optional)', endFrame, 'end')}

          <div className="space-y-4 bg-slate-800/50 p-4 rounded-xl border border-slate-700">
            <h3 className="text-sm font-medium text-slate-300 flex items-center gap-2">
              <Settings className="w-4 h-4" /> Model Settings
            </h3>

            <div>
              <label className="block text-xs text-slate-400 mb-2">Aspect Ratio</label>
              <div className="grid grid-cols-2 gap-2">
                {selectedModel.aspectRatios.map((ratio) => (
                  <button
                    key={ratio}
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                      aspectRatio === ratio ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">
                Duration
                <select value={duration} onChange={(event) => setDuration(Number(event.target.value))} className="mt-2 w-full rounded bg-slate-800 p-2 text-slate-200">
                  {selectedModel.durationOptions.map((item) => <option key={item} value={item}>{item}s</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400">
                Resolution
                <select
                  value={resolution}
                  onChange={(event) => setResolution(event.target.value as '720p' | '1080p')}
                  disabled={!selectedModel.supportsResolution}
                  className="mt-2 w-full rounded bg-slate-800 p-2 text-slate-200 disabled:opacity-50"
                >
                  <option value="720p">720p</option>
                  {selectedModel.supportsResolution && <option value="1080p">1080p</option>}
                </select>
              </label>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
              <label
                className={`text-xs flex items-center gap-2 ${selectedModel.supportsAudio ? 'text-slate-400 cursor-pointer' : 'text-slate-600 cursor-not-allowed'}`}
                onClick={() => selectedModel.supportsAudio && setIncludeAudio(!includeAudio)}
              >
                {includeAudio ? <Volume2 className="w-4 h-4 text-orange-400" /> : <VolumeX className="w-4 h-4" />}
                Include Audio
              </label>
              <button
                onClick={() => selectedModel.supportsAudio && setIncludeAudio(!includeAudio)}
                disabled={!selectedModel.supportsAudio}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none disabled:opacity-50 ${
                  includeAudio ? 'bg-orange-500' : 'bg-slate-600'
                }`}
              >
                <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${includeAudio ? 'translate-x-5' : 'translate-x-1'}`} />
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm font-medium text-cyan-100">
                <Link2 className="h-4 w-4" />
                Consistent Scene
              </label>
              <button
                onClick={() => setStoryMode(!storyMode)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${storyMode ? 'bg-cyan-500' : 'bg-slate-600'}`}
              >
                <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${storyMode ? 'translate-x-5' : 'translate-x-1'}`} />
              </button>
            </div>
            <select
              value={storyStrategy}
              onChange={(event) => setStoryStrategy(event.target.value as StoryStrategy)}
              disabled={!storyMode}
              className="w-full rounded bg-slate-800 p-2 text-sm text-slate-200 disabled:opacity-50"
            >
              <option value="independent">Independent clips</option>
              <option value="sequential">Sequential story</option>
              <option value="extend_previous" disabled={!selectedModel.supportsExtension}>Extend previous video</option>
            </select>
          </div>

          <button
            onClick={handleGenerate}
            disabled={!prompts.length || isLoading}
            className="w-full py-3 px-4 bg-orange-600 hover:bg-orange-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl font-medium flex items-center justify-center gap-2 transition-colors"
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <PlayCircle className="w-5 h-5" />}
            {isLoading ? 'Generating...' : 'Generate Video'}
          </button>

          {error && (
            <div className="p-4 bg-red-900/30 border border-red-800 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}
        </div>

        <div className="w-full lg:w-2/3 overflow-y-auto bg-slate-950 rounded-2xl border border-slate-800 min-h-[400px] p-4">
          {videoResults.length ? (
            <div className="space-y-5">
              {videoResults.map((result, index) => (
                <section key={`${result.prompt}-${index}`} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <p className="line-clamp-2 text-sm text-slate-200">{result.prompt}</p>
                    <span className={`shrink-0 rounded px-2 py-1 text-xs ${result.status === 'error' ? 'bg-red-500/15 text-red-300' : result.status === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>{result.status}</span>
                  </div>
                  {result.statusMessage && <p className="mb-3 text-xs text-orange-300">{result.statusMessage}</p>}
                  {result.error && <p className="mb-3 text-xs text-red-300">{result.error}</p>}
                  {result.videoUrl ? (
                    <div className="group relative flex justify-center rounded-lg bg-black p-3">
                      <video src={result.videoUrl} controls loop className="max-h-[520px] max-w-full rounded-lg bg-black" />
                      <button
                        onClick={() => downloadCurrentVideo(result.videoUrl)}
                        className="absolute right-6 top-6 inline-flex items-center gap-2 rounded-lg bg-black/60 px-3 py-2 text-sm font-semibold text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/80 group-hover:opacity-100"
                        title="Download Video"
                      >
                        <Download size={16} />
                        Download Video
                      </button>
                    </div>
                  ) : result.status === 'running' ? (
                    <div className="flex h-72 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-slate-700 text-orange-300">
                      <Loader2 className="h-8 w-8 animate-spin" />
                      <span className="text-sm">Rendering Video</span>
                    </div>
                  ) : null}
                </section>
              ))}
            </div>
          ) : (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-2 text-slate-600">
              <Video className="w-16 h-16 opacity-20" />
              <p>Your generated videos will appear here</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
