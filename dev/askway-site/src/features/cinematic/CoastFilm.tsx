import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Play, X } from 'lucide-react';
import { asset } from '../../site';
import { heroDesktopAsset, heroMobileAsset, heroMobileMedia } from './storyConfig';
import type { StoryController } from './useStoryProgress';

// A paused, short-GOP clip. During a seek keep only the newest scroll target.
export function ShellDetail({ controller }: { controller: StoryController }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !video.canPlayType('video/mp4')) return;
    let target = 0;
    let visible = false;
    const seek = () => {
      if (!visible || video.error || video.seeking || video.readyState < 1) return;
      if (Math.abs(video.currentTime - target) > 1 / 48) video.currentTime = target;
      else if (video.readyState >= 2) video.dataset.ready = 'true';
    };
    video.addEventListener('loadeddata', seek);
    video.addEventListener('seeked', seek);
    const unsubscribe = controller.subscribe(({ value, running, sticky }) => {
      visible = running && sticky && value > .42 && value < .79;
      if (!visible || video.error) return;
      if (!video.hasAttribute('src')) {
        video.preload = 'auto';
        video.src = asset('cinematic/shell.mp4');
      }
      const progress = Math.max(0,Math.min(1,(value-.56)/.22));
      target = Math.round(progress * 71) / 24;
      seek();
    });
    return () => {
      unsubscribe();
      video.removeEventListener('loadeddata', seek);
      video.removeEventListener('seeked', seek);
    };
  }, [controller]);
  return <video ref={ref} className="shell-detail" playsInline muted preload="none" tabIndex={-1}
    aria-hidden="true" disablePictureInPicture onError={event => { event.currentTarget.dataset.ready = 'false'; }}/>;
}

/** Use the same portrait query for the preload, photograph and movie. */
export function CoastBackdrop({ active, onLoad }: { active: boolean; onLoad: () => void }) {
  const posterRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [movie, setMovie] = useState('');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const poster = posterRef.current;
    if (!poster || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(poster);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const media = window.matchMedia(heroMobileMedia);
    const update = () => {
      setPlaying(false);
      setMovie(asset(media.matches ? 'cinematic/coast-portrait.mp4' : 'cinematic/coast.mp4'));
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    const poster = posterRef.current;
    if (!video || !poster || !active || !onScreen || !movie || !video.canPlayType('video/mp4')) return;
    let cancelled = false;
    let task = 0;
    const start = () => {
      if (cancelled || video.error) return;
      if (!video.hasAttribute('src')) video.src = movie;
      video.muted = true;
      video.play().catch(() => { if (!cancelled) setPlaying(false); });
    };
    // The poster has first use of the connection, including on mobile.
    const paintReady = poster.decode ? poster.decode().catch(() => {}) : Promise.resolve();
    paintReady.then(() => {
      if (!cancelled) task = window.setTimeout(start, video.hasAttribute('src') ? 0 : 280);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(task);
      video.pause();
    };
  }, [active, movie, onScreen]);

  return <div className="hero-image-wrap">
    <picture>
      <source media={heroMobileMedia} srcSet={asset(heroMobileAsset)} width="720" height="1280"/>
      <img ref={posterRef} data-hero-image src={asset(heroDesktopAsset)} width="1600" height="900"
        alt="珠海日月贝与海岸，夕阳和水面光影为摄影合成" fetchPriority="high" onLoad={onLoad}/>
    </picture>
    <video key={movie} ref={videoRef} className="coast-loop" aria-hidden="true" tabIndex={-1}
      muted playsInline loop preload="none" disablePictureInPicture data-ready={playing}
      onPlaying={() => setPlaying(true)} onError={() => setPlaying(false)}/>
  </div>;
}

export function CoastFilmLink({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const playerRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [film, setFilm] = useState(asset('cinematic/askway.mp4'));

  useEffect(() => {
    const player = playerRef.current;
    const suspend = () => { if (document.hidden) player?.pause(); };
    document.addEventListener('visibilitychange', suspend);
    return () => {
      document.removeEventListener('visibilitychange', suspend);
      player?.pause();
    };
  }, []);

  const openFilm = (event: MouseEvent<HTMLAnchorElement>) => {
    const dialog = dialogRef.current, video = playerRef.current;
    if (!dialog?.showModal || !video || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const portrait = window.matchMedia(heroMobileMedia).matches;
    const url = asset(portrait ? 'cinematic/askway-portrait.mp4' : 'cinematic/askway.mp4');
    setFailed(false);
    setFilm(url);
    onOpenChange(true);
    dialog.showModal();
    video.poster = asset(portrait ? heroMobileAsset : heroDesktopAsset);
    video.src = url;
    // Keep play inside the gesture. Native controls also work if play is declined.
    void video.play().catch(() => { if (dialog.open && video.error) setFailed(true); });
  };
  const closeFilm = () => {
    const video = playerRef.current;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    onOpenChange(false);
  };

  return <>
    <a className="coast-play" href={asset('cinematic/askway.mp4')} onClick={openFilm} aria-haspopup="dialog">
      <span className="coast-play-icon"><Play size={15} fill="currentColor" aria-hidden="true"/></span>
      观看短片<span className="coast-duration">00:16</span>
    </a>
    <dialog className="coast-cinema" ref={dialogRef} aria-label="问途短片《海岸之间》" onClose={closeFilm}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="coast-cinema-body">
        <div className="coast-cinema-bar"><span>问途 · 海岸之间</span>
          <button type="button" aria-label="关闭短片" onClick={() => dialogRef.current?.close()}><X aria-hidden="true"/></button>
        </div>
        <video ref={playerRef} controls playsInline preload="none" aria-label="珠海日月贝摄影合成短片"
          aria-describedby="coast-film-description" hidden={failed}
          onError={() => { if (dialogRef.current?.open) setFailed(true); }}>
          <track kind="captions" src={asset('cinematic/askway-zh.vtt')} srcLang="zh" label="简体中文"/>
        </video>
        <p id="coast-film-description" className="coast-description">钢琴与海浪声中，镜头从珠海海岸推近日月贝，掠过弧形玻璃和贝壳形外墙，再回到海面。片尾写着“让城市探索，自有方向。”</p>
        {failed && <div className="coast-error" role="alert">短片暂时无法播放。<a href={film}>直接打开视频</a></div>}
      </div>
    </dialog>
  </>;
}
