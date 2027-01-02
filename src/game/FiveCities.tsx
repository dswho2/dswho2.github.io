import { useEffect, useMemo, useRef, useState } from 'react';
import button from '../components/Button.module.css';
import type { Scene } from '../scene/Scene';
import { useSceneFrame } from '../scene/SceneContext';
import type { City } from './cities';
import { CountUp } from './CountUp';
import { untilTomorrow } from './daily';
import styles from './FiveCities.module.css';
import { inSentence } from './globe/Atlas';
import { GlobeTags, type Tag } from './GlobeTags';
import { investigate, revealTags, type Findings } from './reveal';
import { FULL_SCORE, ROUNDS, shareText, totalOf, WEIGHTS, type Result } from './score';
import { useFreePlay, type FreePlay } from './useFreePlay';
import { useGame, type Game, type Play } from './useGame';
import { useGlobeControls, useGlobeMap, useGlobeMarks } from './useGlobe';

interface FiveCitiesProps {
  scene: Scene;
  onClose(): void;
}

/** Find five cities on the globe. The same five for everyone, and a new set each day. After that, any others. */
export default function FiveCities({ scene, onClose }: FiveCitiesProps) {
  const game = useGame();
  const free = useFreePlay(game.day);
  const play: Play = free.isOn ? free : game;
  const { phase, round, results } = play;
  const [isUsingKeys, setIsUsingKeys] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const aimRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { globe } = scene.stages;
    scene.settleOn('globe');
    globe.setPlaying(true);
    return () => {
      globe.setPlaying(false);
      scene.invalidate();
    };
  }, [scene]);

  // Each step has its own button, so the focus returns to the panel, from where Enter works too.
  useEffect(() => panelRef.current!.focus({ preventScroll: true }), [phase, round, free.isOn]);

  const { map, atlas } = useGlobeMap(scene);
  const findings = useMemo(() => (atlas ? results.map((result) => investigate(atlas, result)) : []), [atlas, results]);
  useGlobeMarks(scene, map, play, findings);
  useGlobeControls(scene, {
    onPlace: play.movePin,
    onConfirm: phase === 'ask' ? play.lockIn : phase === 'reveal' ? play.next : () => undefined,
    onClose,
    onKeys: setIsUsingKeys,
  });
  useSceneFrame(({ stages }) => {
    const { x, y } = stages.globe.screen;
    aimRef.current!.style.transform = `translate(${x}px, ${y}px)`;
  });

  const zoomBy = (factor: number) => {
    scene.stages.globe.zoomBy(factor);
    scene.invalidate();
  };

  return (
    <div className={styles.game} data-phase={phase} role="region" aria-label="Five Cities game">
      <div className={styles.bar} data-no-drag data-keep-clear>
        <b>{free.isOn ? 'Free play' : 'Five Cities'}</b>
        <span>
          {free.isOn && (
            <button type="button" onClick={free.stop}>
              Today’s score
            </button>
          )}
          <button type="button" onClick={onClose}>
            Back to site
          </button>
        </span>
      </div>
      <GlobeTags key={`${phase} ${round}`} tags={tagsFor(play, findings)} />
      <div ref={aimRef} className={styles.aim} data-shown={isUsingKeys} aria-hidden="true" />
      <div ref={panelRef} className={styles.panel} tabIndex={-1} aria-live="polite" data-no-drag data-keep-clear>
        {free.isOn ? <Tally free={free} /> : phase !== 'end' && <Steps game={game} />}
        {phase === 'ask' && <Question city={play.cities[round]!} hasPin={play.pin !== null} onLockIn={play.lockIn} />}
        {phase === 'reveal' && (
          <Answer
            result={results[round]!}
            findings={findings[round]}
            isLast={!free.isOn && round === ROUNDS - 1}
            onNext={play.next}
          />
        )}
        {phase === 'end' && <Score game={game} onFreePlay={free.start} />}
      </div>
      <div className={styles.zoom} data-no-drag data-keep-clear>
        <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1.5)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}>
          −
        </button>
      </div>
    </div>
  );
}

function tagsFor({ phase, round, results }: Play, findings: readonly Findings[]): Tag[] {
  if (phase === 'ask') return [];
  if (phase === 'end') {
    return results.map(({ city }, i) => ({ label: city.name, kind: 'answer', place: city, delay: 1 + i * 0.35 }));
  }
  return revealTags(results[round]!, findings[round] ?? null);
}

function Steps({ game: { results, round } }: { game: Game }) {
  return (
    <ol className={styles.steps} aria-label="Progress" data-keep-clear>
      {WEIGHTS.map((weight, i) => {
        const result = results[i];
        return (
          <li key={i} data-state={result ? 'done' : i === round ? 'now' : undefined}>
            {result ? <b>{result.points}</b> : `×${weight}`}
          </li>
        );
      })}
    </ol>
  );
}

/** How free play goes so far. */
function Tally({ free: { count, average } }: { free: FreePlay }) {
  if (!count) return null;
  return (
    <p className={styles.tally} data-keep-clear>
      {count} {count === 1 ? 'city' : 'cities'}, average <b>{average}</b> out of 100
    </p>
  );
}

function Question({ city, hasPin, onLockIn }: { city: City; hasPin: boolean; onLockIn(): void }) {
  return (
    <>
      <p className={styles.label}>Find</p>
      <h2 className={styles.city}>{city.name}</h2>
      <LocalName city={city} />
      <p className={styles.country}>
        {city.region}, {city.country}
      </p>
      <p className={styles.actions}>
        <button type="button" className={button.button} disabled={!hasPin} onClick={onLockIn}>
          {hasPin ? 'Lock it in' : 'Tap the globe to guess'}
        </button>
      </p>
    </>
  );
}

/** What the city is called where it is. `bdi` lets Arabic and Hebrew run their own way without moving to the right. */
function LocalName({ city: { local, lang } }: { city: City }) {
  if (!local) return null;
  return (
    <p className={styles.local}>
      <bdi lang={lang}>{local}</bdi>
    </p>
  );
}

interface AnswerProps {
  result: Result;
  /** Missing until the map has loaded. */
  findings: Findings | undefined;
  isLast: boolean;
  onNext(): void;
}

function Answer({ result, findings, isLast, onNext }: AnswerProps) {
  const { city, miles, accuracy, weight, points } = result;
  return (
    <>
      <p className={styles.label}>
        {city.name}, {city.region}, {city.country}
      </p>
      <LocalName city={city} />
      <h2>
        <CountUp to={miles} duration={1500} suffix=" mi" /> away
      </h2>
      <p className={styles.points}>
        {weight !== 1 && `${accuracy} × ${weight} = `}
        <b>{points}</b> {points === 1 ? 'point' : 'points'}
      </p>
      {findings && (
        <p className={styles.guessed}>
          {findings.isRightCountry ? (
            'Right country.'
          ) : (
            <>
              You guessed <b>{inSentence(findings.guessed)}</b>.
            </>
          )}
        </p>
      )}
      <p className={styles.actions}>
        <button type="button" className={button.button} onClick={onNext}>
          {isLast ? 'See your score' : 'Next city'}
        </button>
      </p>
    </>
  );
}

interface ScoreProps {
  game: Game;
  onFreePlay(): void;
}

function Score({ game: { day, results, streak, newDay }, onFreePlay }: ScoreProps) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText(day, results, new URL('game/', document.baseURI).href));
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  };
  return (
    <>
      <p className={styles.total}>
        <CountUp to={totalOf(results)} duration={1400} />
      </p>
      <p className={styles.country}>
        out of {FULL_SCORE.toLocaleString('en-US')}
        {streak > 1 && `, ${streak} days in a row`}
      </p>
      <ol className={styles.rounds}>
        {results.map(({ city, miles, points }) => (
          <li key={`${city.name}, ${city.region}`}>
            <div>
              {city.name}
              <LocalName city={city} />
            </div>
            <span>{Math.round(miles).toLocaleString('en-US')} mi</span>
            <b>{points}</b>
          </li>
        ))}
      </ol>
      <Tomorrow onNewDay={newDay}>
        <button type="button" className={button.button} onClick={() => void copy()}>
          {{ no: 'Copy score', yes: 'Copied', failed: 'Copying is blocked here' }[copied]}
        </button>
        <button type="button" className={`${button.button} ${button.outline}`} onClick={onFreePlay}>
          Free play
        </button>
      </Tomorrow>
      <p className={styles.credit}>
        City data from{' '}
        <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">
          GeoNames
        </a>
        ,{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
          CC BY 4.0
        </a>
      </p>
    </>
  );
}

const clock = (milliseconds: number) => {
  const seconds = Math.ceil(milliseconds / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
};

/** Counts down to the next five, and offers them once they are there. */
function Tomorrow({ onNewDay, children }: { onNewDay(): void; children: React.ReactNode }) {
  const [midnight] = useState(() => Date.now() + untilTomorrow(new Date()));
  const [left, setLeft] = useState(() => midnight - Date.now());
  useEffect(() => {
    const timer = setInterval(() => setLeft(midnight - Date.now()), 1000);
    return () => clearInterval(timer);
  }, [midnight]);

  return (
    <>
      <p className={styles.actions}>
        {children}
        {left <= 0 && (
          <button type="button" className={button.button} onClick={onNewDay}>
            Play the next five
          </button>
        )}
      </p>
      {left > 0 && (
        <p className={styles.countdown} role="timer" aria-live="off">
          Next five in {clock(left)}
        </p>
      )}
    </>
  );
}
