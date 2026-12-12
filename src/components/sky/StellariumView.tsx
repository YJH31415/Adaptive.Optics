import { useEffect, useRef, useState } from 'react';

type StellariumObject = { designations?: () => string[] };
type StellariumInstance = {
  core: {
    stars: { addDataSource: (source: { url: string }) => void };
    skycultures: { addDataSource: (source: { url: string; key: string }) => void };
    dsos: { addDataSource: (source: { url: string }) => void };
    landscapes: { addDataSource: (source: { url: string; key: string }) => void; visible: boolean };
    milkyway: { addDataSource: (source: { url: string }) => void };
    planets: { addDataSource: (source: { url: string; key: string }) => void };
    selection?: StellariumObject | null;
  };
  change: (callback: (object: unknown, attribute: string) => void) => void;
};
declare global {
  interface Window {
    StelWebEngine?: (options: {
      wasmFile: string;
      canvas: HTMLCanvasElement;
      onReady: (instance: StellariumInstance) => void;
    }) => unknown;
  }
}
type Props = { onTargetChange: (name: string) => void };
let engineScriptPromise: Promise<void> | null = null;

function loadEngineScript(src: string): Promise<void> {
  if (window.StelWebEngine) return Promise.resolve();
  if (!engineScriptPromise) {
    engineScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        engineScriptPromise = null;
        reject(new Error('Stellarium 엔진 JavaScript 파일을 불러오지 못했습니다.'));
      };
      document.head.appendChild(script);
    });
  }
  return engineScriptPromise;
}

export default function StellariumView({ onTargetChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState('엔진 파일을 불러오는 중');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const base = import.meta.env.BASE_URL;
    const engineBase = `${base}stellarium/`;
    const skyBase = `${base}skydata/`;

    async function initialize() {
      try {
        setStatus('STELLARIUM ENGINE LOADING');
        await loadEngineScript(`${engineBase}stellarium-web-engine.js`);
        if (!active || !canvasRef.current || !window.StelWebEngine) return;

        setStatus('LOADING SKY CATALOGS');
        window.StelWebEngine({
          wasmFile: `${engineBase}stellarium-web-engine.wasm`,
          canvas: canvasRef.current,
          onReady: (stel) => {
            if (!active) return;
            const core = stel.core;

            // Match the upstream Stellarium simple-html example.
            core.stars.addDataSource({ url: `${skyBase}stars` });
            core.skycultures.addDataSource({
              url: `${skyBase}skycultures/western`,
              key: 'western',
            });
            core.dsos.addDataSource({ url: `${skyBase}dso` });
            core.landscapes.addDataSource({
              url: `${skyBase}landscapes/guereins`,
              key: 'guereins',
            });
            core.landscapes.visible = true;
            core.milkyway.addDataSource({ url: `${skyBase}surveys/milkyway` });
            core.planets.addDataSource({ url: `${skyBase}surveys/sso/moon`, key: 'moon' });
            core.planets.addDataSource({ url: `${skyBase}surveys/sso/sun`, key: 'sun' });
            core.planets.addDataSource({ url: `${skyBase}surveys/sso/moon`, key: 'default' });

            setStatus('STELLARIUM READY · SKY DATA REGISTERED');
            stel.change((_object, attribute) => {
              if (!active || attribute === 'hovered') return;
              const designation = core.selection?.designations?.()[0];
              if (designation) onTargetChange(designation.replace(/^NAME /, ''));
            });
          },
        });
      } catch (cause) {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : '엔진 초기화에 실패했습니다.');
        setStatus('ENGINE UNAVAILABLE');
      }
    }

    void initialize();
    return () => { active = false; };
  }, [onTargetChange]);

  return (
    <div className="stellarium-stage">
      <canvas ref={canvasRef} className="stellarium-canvas" aria-label="실제 천체 하늘 지도" />
      {error ? (
        <div className="stellarium-message">
          <b>Stellarium을 시작할 수 없습니다.</b>
          <span>{error}</span>
          <small>브라우저 개발자 도구의 Console과 Network에서 실패한 skydata 요청을 확인하세요.</small>
        </div>
      ) : (
        <div className="stellarium-status">{status}</div>
      )}
      <div className="stellarium-hint">하늘을 드래그해 이동하고 천체를 클릭해 선택하세요.</div>
    </div>
  );
}
