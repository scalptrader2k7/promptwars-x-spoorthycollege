import { useEffect, useRef } from "react";
import type { ScannerDraft } from "@/lib/scanner-client";
import { Icon, type IconName } from "../ui/icon";

const MODES = [{ value: "text", label: "Message" }, { value: "url", label: "Website URL" }, { value: "email", label: "Email" }, { value: "screenshot", label: "Screenshot" }] as const;
const modeIcons: Record<typeof MODES[number]["value"], IconName> = { text: "file", url: "globe", email: "mail", screenshot: "image" };

function ImagePreview({ file }: { file: File }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // A local blob preview must not pass through the Next.js image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={image} width={640} height={360} alt="Selected screenshot preview; review visible personal information before using Gemini" className="screenshot-preview" />;
}
export function ScannerInput({ draft, error, onChange, onFile }: { draft: ScannerDraft; error: string; onChange: (draft: ScannerDraft) => void; onFile: (file: File | null) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!draft.file && fileInput.current) fileInput.current.value = ""; }, [draft.file]);
  const describedBy = error ? "input-hint input-error" : "input-hint";
  return <div className="space-y-4">
    <fieldset className="mode-selector">
      <legend className="mb-2 font-semibold">What do you want to check?</legend>
      {MODES.map(mode => <label key={mode.value} className="mode-option"><input type="radio" name="input-mode" value={mode.value} checked={draft.mode === mode.value} onChange={() => onChange({ ...draft, mode: mode.value, file: null })} /><Icon name={modeIcons[mode.value]} /><span>{mode.label}</span></label>)}
    </fieldset>
    {draft.mode === "url" ? <div><label htmlFor="scan-url">Website URL</label><input className="scan-field" id="scan-url" name="url" type="text" inputMode="url" autoComplete="off" spellCheck={false} maxLength={2048} value={draft.url} aria-invalid={!!error} aria-describedby={describedBy} onChange={e => onChange({ ...draft, url: e.target.value })} /><p id="input-hint">Absolute http:// or https:// URL; up to 2,048 characters. We never open this website.</p></div>
      : draft.mode === "screenshot" ? <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length !== 1) onFile(null); else onFile(e.dataTransfer.files[0] ?? null); }} className="upload-zone space-y-3">
        <Icon name="image" />
        <label htmlFor="scan-image">Screenshot file</label>
        <input ref={fileInput} id="scan-image" name="image" className="scan-field" type="file" accept="image/png,image/jpeg,image/webp" aria-invalid={!!error} aria-describedby={describedBy} onChange={e => onFile(e.target.files?.[0] ?? null)} />
        <p id="input-hint">Choose or drop one PNG, JPEG or WebP, up to 3 MiB. Static images only; up to 4096 pixels per side and 12 million pixels. The server verifies the actual image.</p>
        {draft.file && <><p>{draft.file.name} ({(draft.file.size / 1024).toFixed(1)} KiB)</p><ImagePreview file={draft.file} /><button type="button" className="secondary-button" onClick={() => onChange({ ...draft, file: null })}>Remove screenshot</button></>}
        <label htmlFor="scan-context">Optional screenshot context</label><textarea id="scan-context" name="context" autoComplete="off" className="scan-field" rows={3} maxLength={8000} value={draft.context} onChange={e => onChange({ ...draft, context: e.target.value })} /><p>{draft.context.length.toLocaleString()} / 8,000 characters</p>
        <p>Without Gemini, image pixels cannot be interpreted. Only optional context is analyzed. Gemini transcription is AI inference and may be wrong.</p>
      </div> : <>
        {draft.mode === "email" && <div><label htmlFor="scan-sender">Optional sender</label><input id="scan-sender" name="sender" autoComplete="off" spellCheck={false} className="scan-field" maxLength={320} value={draft.sender} onChange={e => onChange({ ...draft, sender: e.target.value })} /><p>Up to 320 characters. Sender details do not authenticate identity.</p></div>}
        <div><label htmlFor="scan-content">{draft.mode === "email" ? "Email body" : "Message or suspicious text"}</label><textarea id="scan-content" name="content" autoComplete="off" className="scan-field" rows={7} maxLength={8000} value={draft.content} aria-invalid={!!error} aria-describedby={describedBy} onChange={e => onChange({ ...draft, content: e.target.value })} /><p id="input-hint">{draft.content.length.toLocaleString()} / 8,000 characters. Paste SMS, WhatsApp transcripts, offers or advertisements.</p></div>
      </>}
    {error && <p id="input-error" role="alert" tabIndex={-1} className="font-semibold text-error">{error}</p>}
  </div>;
}
