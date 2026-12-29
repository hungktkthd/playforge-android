import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { CustomGame, PlayerProfile } from '../types';
import { MapGamePlayer } from './MapGamePlayer';

interface CustomGameRunnerProps {
  game: CustomGame;
  profile: PlayerProfile;
  socket: Socket;
  inRoom?: boolean;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
}

function injectPlayForgeSdk(
  rawHtml: string,
  profile: PlayerProfile,
  initialSaved: any,
  gameInfo: { id: string; title: string; author: string; icon: string }
): string {
  const sdkScript = `<script>
(function(){
  const listeners = [];
  let cachedProgress = ${JSON.stringify(initialSaved ?? null)};
  window.PlayForge = {
    getPlayer: function(){ return ${JSON.stringify({ id: profile.id, name: profile.name, avatar: profile.avatar, email: profile.email || '' })}; },
    getGameInfo: function(){ return ${JSON.stringify(gameInfo)}; },
    submitScore: function(score){
      window.parent.postMessage({ __playforge: true, type: 'submitScore', score: Number(score) || 0 }, '*');
    },
    reportLiveScore: function(score){
      window.parent.postMessage({ __playforge: true, type: 'liveScore', score: Number(score) || 0 }, '*');
    },
    saveProgress: function(data, label){
      cachedProgress = data;
      window.parent.postMessage({ __playforge: true, type: 'saveProgress', data: data, label: label || 'Đã lưu tiến trình' }, '*');
      return Promise.resolve(true);
    },
    loadProgress: function(){
      return Promise.resolve(cachedProgress);
    },
    sendEvent: function(data){
      window.parent.postMessage({ __playforge: true, type: 'roomEvent', data: data }, '*');
    },
    onEvent: function(cb){ if (typeof cb === 'function') listeners.push(cb); }
  };
  window.addEventListener('message', function(ev){
    if (ev && ev.data && ev.data.__playforge && ev.data.type === 'roomEvent') {
      listeners.forEach(function(fn){ try { fn(ev.data.payload); } catch(e){} });
    }
  });
})();
</script>`;

  if (rawHtml.includes('</head>')) {
    return rawHtml.replace('</head>', `${sdkScript}</head>`);
  }
  return sdkScript + rawHtml;
}

export const CustomGameRunner: React.FC<CustomGameRunnerProps> = ({
  game,
  profile,
  socket,
  inRoom,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const srcDoc = useMemo(() => {
    if (game.type !== 'code') return '';
    return injectPlayForgeSdk(game.code || '', profile, savedCheckpoint, {
      id: game.id,
      title: game.title,
      author: game.author,
      icon: game.icon,
    });
  }, [game.type, game.code, game.id, game.title, game.author, game.icon, profile.id, profile.name, profile.avatar, reloadKey]);

  useEffect(() => {
    if (game.type === 'map') return;
    const onMessage = (ev: MessageEvent) => {
      const msg = ev.data;
      if (!msg || !msg.__playforge) return;
      if (msg.type === 'submitScore' && msg.score > 0) {
        onSubmitScore?.(msg.score);
        if (inRoom) socket.emit('custom:score', { score: msg.score });
      } else if (msg.type === 'liveScore' && msg.score > 0) {
        onLiveScore?.(msg.score);
        if (inRoom) socket.emit('custom:score', { score: msg.score });
      } else if (msg.type === 'saveProgress') {
        onSaveCheckpoint?.(msg.data, String(msg.label || 'Đã lưu tiến trình HTML5'));
      } else if (msg.type === 'roomEvent' && inRoom) {
        socket.emit('custom:event', msg.data);
      }
    };
    window.addEventListener('message', onMessage);

    const onSocketEvent = (payload: any) => {
      iframeRef.current?.contentWindow?.postMessage(
        { __playforge: true, type: 'roomEvent', payload },
        '*'
      );
    };
    socket.on('custom:event', onSocketEvent);

    return () => {
      window.removeEventListener('message', onMessage);
      socket.off('custom:event', onSocketEvent);
    };
  }, [game.type, inRoom, socket, onSubmitScore, onLiveScore, onSaveCheckpoint]);

  if (game.type === 'map' && game.mapData) {
    return (
      <MapGamePlayer
        title={game.title}
        mapData={game.mapData}
        savedCheckpoint={savedCheckpoint}
        onSaveCheckpoint={onSaveCheckpoint}
        onSubmitScore={onSubmitScore}
        onLiveScore={(sc) => {
          onLiveScore?.(sc);
          if (inRoom) socket.emit('custom:score', { score: sc });
        }}
      />
    );
  }

  return (
    <div className="relative w-full h-full flex flex-col bg-[#070B16]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/90 border-b border-slate-800/80 text-[11px] text-slate-400">
        <span className="truncate">
          {game.icon} {game.title} • {game.type === 'url' ? 'Web Embed' : 'PlayForge Cloud Save SDK'}
        </span>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
        >
          <RefreshCw className="w-3 h-3" /> Tải lại
        </button>
      </div>
      <div className="flex-1 w-full relative overflow-hidden">
        {game.type === 'url' ? (
          <iframe
            key={reloadKey}
            ref={iframeRef}
            src={game.url}
            title={game.title}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
            allow="autoplay; fullscreen; gamepad"
            className="w-full h-full border-0 bg-[#070B16]"
          />
        ) : (
          <iframe
            key={reloadKey}
            ref={iframeRef}
            srcDoc={srcDoc}
            title={game.title}
            sandbox="allow-scripts allow-pointer-lock allow-forms allow-same-origin"
            className="w-full h-full border-0 bg-[#070B16]"
          />
        )}
      </div>
    </div>
  );
};
