import React, { useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Download, Sparkles, Upload, X } from 'lucide-react';
import { generateImage, IMAGE_MODELS, splitBatchPrompts, supportsImageReferences } from '../services/geminiService.ts';
import { loadPersistedState, savePersistedState } from '../utils/persistedState.ts';
import { addDataUrlToLibrary } from '../services/mediaLibrary.ts';
import { fileToBase64 } from '../utils.ts';
import type { FileData } from '../types.ts';

const ASPECT_RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'];
const IMAGE_STATE_KEY = 'omnigen.imageTool.v1';

type ImageResultGroup = {
  prompt: string;
  images: string[];
  status: 'idle' | 'running' | 'success' | 'error';
  error?: string;
};

export const ImageTool: React.FC = () => {
  const initialState = loadPersistedState(IMAGE_STATE_KEY, { model: IMAGE_MODELS[0].value, prompt: '', aspectRatio: '1:1', quantity: 1 });
  const [model, setModel] = useState(initialState.model);
  const [prompt, setPrompt] = useState(initialState.prompt);
  const [aspectRatio, setAspectRatio] = useState(initialState.aspectRatio);
  const [quantity, setQuantity] = useState(Number(initialState.quantity || 1));
  const [referenceImages, setReferenceImages] = useState<FileData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [resultGroups, setResultGroups] = useState<ImageResultGroup[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const prompts = useMemo(() => splitBatchPrompts(prompt), [prompt]);
  const canUseReferences = supportsImageReferences(model);
  const totalOutput = prompts.length * quantity;

  React.useEffect(() => {
    savePersistedState(IMAGE_STATE_KEY, { model, prompt, aspectRatio, quantity });
  }, [model, prompt, aspectRatio, quantity]);

  const handleReferenceUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    try {
      const nextImages = await Promise.all(files.map((file) => fileToBase64(file)));
      setReferenceImages((current) => [...current, ...nextImages].slice(0, 8));
      event.target.value = '';
    } catch {
      setError('Failed to read one or more reference images.');
    }
  };

  const removeReferenceImage = (index: number) => {
    setReferenceImages((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleGenerate = async () => {
    if (!prompts.length) return;
    if (referenceImages.length > 0 && !canUseReferences) {
      setError('Reference images require Nano Banana/Gemini image models.');
      return;
    }

    setIsLoading(true);
    setError(null);
    const groups: ImageResultGroup[] = prompts.map((item) => ({ prompt: item, images: [], status: 'idle' }));
    setResultGroups(groups);

    try {
      for (const [promptIndex, itemPrompt] of prompts.entries()) {
        groups[promptIndex] = { ...groups[promptIndex], status: 'running' };
        setResultGroups([...groups]);
        const images: string[] = [];
        for (let imageIndex = 0; imageIndex < quantity; imageIndex++) {
          const url = await generateImage(itemPrompt, aspectRatio, model, referenceImages);
          images.push(url);
          await addDataUrlToLibrary({
            kind: 'image',
            name: `omnigen-image-${new Date().toISOString().replace(/[:.]/g, '-')}-${promptIndex + 1}-${imageIndex + 1}.png`,
            mimeType: url.match(/^data:(.+);base64,/)?.[1] || 'image/png',
            dataUrl: url,
            source: 'Image Tool',
            prompt: itemPrompt,
            model,
          });
        }
        groups[promptIndex] = { ...groups[promptIndex], images, status: 'success' };
        setResultGroups([...groups]);
      }
    } catch (err: any) {
      const message = err.message || 'Failed to generate image';
      const runningIndex = groups.findIndex((group) => group.status === 'running');
      if (runningIndex >= 0) groups[runningIndex] = { ...groups[runningIndex], status: 'error', error: message };
      setResultGroups([...groups]);
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const downloadImage = (url: string, index: number) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `generated-image-${index + 1}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <div className="p-4 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <ImageIcon className="w-6 h-6 text-purple-400" />
            Image Generation
          </h2>
        </div>
        <select
          value={model}
          onChange={(event) => setModel(event.target.value)}
          className="bg-slate-800 border border-slate-700 text-slate-200 text-sm rounded-lg focus:ring-purple-500 focus:border-purple-500 block p-2 outline-none"
        >
          {IMAGE_MODELS.map((option) => (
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
              placeholder="One prompt per line..."
              className="w-full h-40 bg-slate-800 border border-slate-700 rounded-xl p-4 focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 resize-none"
            />
            <p className="mt-2 text-xs text-slate-500">{prompts.length || 0} prompt(s). Total output: {totalOutput || 0} image(s).</p>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="block text-sm font-medium text-slate-300">Reference images</label>
              <span className={`text-xs ${canUseReferences ? 'text-slate-500' : 'text-amber-300'}`}>
                {canUseReferences ? `${referenceImages.length}/8` : 'Nano Banana only'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={!canUseReferences}
              className="w-full rounded-xl border border-dashed border-slate-700 bg-slate-800/50 px-4 py-3 text-sm text-slate-300 hover:border-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload className="mr-2 inline h-4 w-4" />
              Upload reference images
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleReferenceUpload} />
            {referenceImages.length > 0 && (
              <div className="mt-3 grid grid-cols-4 gap-2">
                {referenceImages.map((image, index) => (
                  <div key={`${image.uri}-${index}`} className="relative overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
                    <img src={image.uri} alt={`Reference ${index + 1}`} className="h-16 w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeReferenceImage(index)}
                      className="absolute right-1 top-1 rounded bg-black/70 p-1 text-white"
                      title="Remove reference image"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Aspect Ratio</label>
            <div className="grid grid-cols-3 gap-2">
              {ASPECT_RATIOS.map((ratio) => (
                <button
                  key={ratio}
                  onClick={() => setAspectRatio(ratio)}
                  className={`py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                    aspectRatio === ratio ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Images per prompt</label>
            <select
              value={quantity}
              onChange={(event) => setQuantity(Number(event.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 p-2 text-sm text-slate-200 outline-none focus:border-purple-500"
            >
              {[1, 2, 3, 4].map((item) => <option key={item} value={item}>{item} image{item > 1 ? 's' : ''}</option>)}
            </select>
          </div>

          <button
            onClick={handleGenerate}
            disabled={!prompts.length || isLoading}
            className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl font-medium flex items-center justify-center gap-2 transition-colors"
          >
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            {isLoading ? 'Generating...' : 'Generate Images'}
          </button>

          {error && (
            <div className="p-4 bg-red-900/30 border border-red-800 rounded-xl text-red-400 text-sm">
              {error}
            </div>
          )}
        </div>

        <div className="w-full lg:w-2/3 overflow-y-auto bg-slate-950 rounded-2xl border border-slate-800 min-h-[400px] p-4">
          {isLoading && resultGroups.length === 0 ? (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-4 text-purple-400">
              <Loader2 className="w-12 h-12 animate-spin" />
              <p className="animate-pulse">Crafting your vision...</p>
            </div>
          ) : resultGroups.length ? (
            <div className="space-y-5">
              {resultGroups.map((group, groupIndex) => (
                <section key={`${group.prompt}-${groupIndex}`} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <p className="line-clamp-2 text-sm text-slate-200">{group.prompt}</p>
                    <span className={`shrink-0 rounded px-2 py-1 text-xs ${group.status === 'error' ? 'bg-red-500/15 text-red-300' : group.status === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>{group.status}</span>
                  </div>
                  {group.error && <p className="mb-3 text-xs text-red-300">{group.error}</p>}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {group.images.map((url, imageIndex) => (
                      <button
                        key={`${url}-${imageIndex}`}
                        onClick={() => downloadImage(url, imageIndex)}
                        className="group relative overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
                        title="Download image"
                      >
                        <img src={url} alt="Generated" className="h-72 w-full object-contain" />
                        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-xs font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                          <Download size={13} />
                          Save
                        </span>
                      </button>
                    ))}
                    {group.status === 'running' && (
                      <div className="flex h-72 items-center justify-center rounded-lg border border-dashed border-slate-700 text-purple-300">
                        <Loader2 className="h-6 w-6 animate-spin" />
                      </div>
                    )}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-2 text-slate-600">
              <ImageIcon className="w-16 h-16 opacity-20" />
              <p>Your generated images will appear here</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
