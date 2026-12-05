'use client';
import { useEffect, useRef, useState } from 'react';
import { say, type Said } from '@/lib/i18n/client';

const offset = (seconds: number) => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds % 60)]
  .map(value => String(value).padStart(2, '0')).join(':');

// Player: captions as WebVTT, chapter jumps, playback speed and a resume point
// kept on the learner's own device, so a lesson watched on a weak connection
// starts again where it stopped.
export async function Player({ kind, src, captions, captionsLanguage, chapters, title, lessonId, offeringId, resumable = false, said }: {
  kind: string; src: string; captions: string | null; captionsLanguage: string; chapters: { at: number; title: string }[]; title: string;
  lessonId?: string; offeringId?: string; resumable?: boolean; said: Said;
}) {
  const t = say(said);
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [resume, setResume] = useState<number | null>(null);
  const [watched, setWatched] = useState(0);
  const key = resumable && lessonId ? `unoa.position.${offeringId ?? ''}.${lessonId}` : null;

  useEffect(() => {
    if (!key) return;
    try {
      const saved = Number(localStorage.getItem(key));
      if (Number.isFinite(saved) && saved > 5) setResume(saved);
    } catch { /* storage refused: the lesson simply starts at the beginning */ }
  }, [key]);

  const remember = () => {
    const node = media.current;
    if (!node || !key) return;
    setWatched(node.duration ? Math.min(100, Math.round(node.currentTime / node.duration * 100)) : 0);
    try {
      if (node.duration && node.currentTime > node.duration - 10) localStorage.removeItem(key);
      else if (node.currentTime > 5) localStorage.setItem(key, String(Math.floor(node.currentTime)));
    } catch { /* ignored */ }
  };

  const seek = (at: number) => {
    const node = media.current;
    if (!node) return;
    node.currentTime = at;
    void node.play().catch(() => undefined);
  };

  const track = captions ? <track kind="captions" src={captions} srcLang={captionsLanguage} label={t('player.captions')} default /> : null;
  const common = {
    ref: media, controls: true, preload: 'metadata' as const, src, 'aria-label': title, crossOrigin: 'anonymous' as const,
    onTimeUpdate: remember, onPause: remember, onEnded: remember,
  };
  return (
    <div className="player">
      {kind === 'video' ? <video {...common} playsInline>{track}</video> : <audio {...common}>{track}</audio>}
      <div className="player-bar">
        <label className="speed">{t('player.speed')}
          <select defaultValue="1" onChange={event => { if (media.current) media.current.playbackRate = Number(event.target.value); }}>
            {['0.75', '1', '1.25', '1.5', '2'].map(value => <option key={value} value={value}>{value}×</option>)}
          </select>
        </label>
        {resume !== null && (
          <button type="button" className="secondary" onClick={() => { seek(resume); setResume(null); }}>
            {t('player.resume_at', { at: offset(resume) })}
          </button>
        )}
        {watched > 0 && <span className="muted" role="status">{t('player.watched', { percent: watched })}</span>}
      </div>
      {chapters.length > 0 && (
        <nav aria-label={t('player.chapters')}><ol className="chapters">
          {chapters.map(item => <li key={item.at}><button type="button" className="secondary" onClick={() => seek(item.at)}>{offset(item.at)} · {item.title}</button></li>)}
        </ol></nav>
      )}
    </div>
  );
}
