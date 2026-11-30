import { useEffect, useMemo, useRef, useState } from "react";
import { editorTiming } from "../../config/editor";
import { editorStartupUrl } from "./runtime";
import "./editor-frame.css";

export function EditorFrame({ source, folder }: { source: string; folder: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const startup = useMemo(() => editorStartupUrl(source, folder), [source, folder]);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setLoaded(false); setFailed(false);
  }, [source, folder, attempt]);

  useEffect(() => {
    if (loaded) return;
    const timer = window.setTimeout(() => setFailed(true), editorTiming.documentTimeoutMs);
    return () => window.clearTimeout(timer);
  }, [loaded, source, attempt]);

  const retry = () => setAttempt((value) => value + 1);
  return <div className="editor-frame">
    <iframe key={`${source}:${attempt}`} ref={frame} src={startup} title="Editor"
      className="editor-frame-document" allow="clipboard-read 'self'; clipboard-write 'self'"
      referrerPolicy="same-origin" allowFullScreen
      onLoad={() => {
        const type = frame.current?.contentDocument?.contentType;
        const errorDocument = type === "application/json" || type === "text/plain";
        setLoaded(!errorDocument); setFailed(errorDocument);
      }}
      onError={() => setFailed(true)} />
    {!loaded && !failed ? <div className="editor-frame-loading" role="status" aria-label="Editor wird geladen">
      <div className="editor-frame-skeleton" aria-hidden="true"><i /><i /><i /></div>
      <span>Editor wird geladen…</span>
    </div> : null}
    {failed ? <div className="editor-frame-failure" role="alert">
      <p>Der Editor konnte nicht geladen werden.</p>
      <div><button type="button" className="quiet-button-primary" onClick={retry}>Erneut versuchen</button>
        <a className="quiet-button" href={source} target="_blank" rel="noopener noreferrer">Separat öffnen</a></div>
    </div> : null}
  </div>;
}
