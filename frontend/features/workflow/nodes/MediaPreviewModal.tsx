import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';

type MediaPreviewModalProps = {
  type: 'image' | 'video';
  src: string;
  title: string;
  onClose: () => void;
  onDownload?: () => void | Promise<void>;
};

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({ type, src, title, onClose, onDownload }) => {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div className="workflow-media-modal nodrag" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
      <button type="button" className="workflow-media-modal-backdrop" aria-label="Close preview" onClick={onClose} />
      <div className="workflow-media-modal-panel">
        <div className="workflow-media-modal-header">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-100">{title}</div>
            <div className="text-xs text-slate-500">Preview generated {type}</div>
          </div>
          <div className="flex items-center gap-2">
            {onDownload && (
              <button type="button" className="workflow-media-modal-action" onClick={onDownload} title={`Download ${type}`}>
                <Download size={15} />
                Download
              </button>
            )}
            <button type="button" className="workflow-media-modal-icon-btn" onClick={onClose} title="Close preview">
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="workflow-media-modal-body">
          {type === 'image' ? (
            <img src={src} alt={title} className="workflow-media-modal-image" />
          ) : (
            <video src={src} className="workflow-media-modal-video" controls autoPlay loop />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
