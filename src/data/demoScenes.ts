import type { DemoScene } from '../types';

export const DEMO_SCENES: DemoScene[] = [
  {
    id: 'alpine-expedition',
    title: 'Above the Snow Line',
    genre: 'Documentary · 0:54',
    durationSec: 54,
    backdropUrl: '/src/assets/images/scene_alpine_expedition_1797946343947.jpg',
    description:
      'High-altitude mountaineering footage pairing everyday narration with B2–C2 endurance and weather vocabulary.',
    cues: [
      {
        id: 'alp-1',
        startSec: 0,
        endSec: 5.5,
        text: 'At this altitude, the expedition crossed a narrow ridge just before dusk.',
      },
      {
        id: 'alp-2',
        startSec: 5.8,
        endSec: 11.5,
        text: 'The climbers showed remarkable resilience despite the treacherous winds.',
      },
      {
        id: 'alp-3',
        startSec: 11.8,
        endSec: 17.5,
        text: 'Visibility began to deteriorate fast as a fierce blizzard rolled in.',
      },
      {
        id: 'alp-4',
        startSec: 17.8,
        endSec: 23.8,
        text: 'One careless step near the hidden crevasse could jeopardize the entire team.',
      },
      {
        id: 'alp-5',
        startSec: 24.2,
        endSec: 30.0,
        text: 'Severe exhaustion and freezing gusts will exacerbate the risk of hypothermia.',
      },
      {
        id: 'alp-6',
        startSec: 30.4,
        endSec: 36.2,
        text: 'Critics once dismissed this winter ascent as a completely quixotic dream.',
      },
      {
        id: 'alp-7',
        startSec: 36.6,
        endSec: 42.4,
        text: 'Yet with quiet equanimity and perseverance, they anchored the final rope.',
      },
      {
        id: 'alp-8',
        startSec: 42.8,
        endSec: 48.5,
        text: 'Nothing could stop the inexorable cold, so shelter became vital.',
      },
      {
        id: 'alp-9',
        startSec: 48.8,
        endSec: 54,
        text: 'When sunrise touched the summit, their stamina and courage felt unwavering.',
      },
    ],
  },
  {
    id: 'orbital-station',
    title: 'Helios Meridian',
    genre: 'Sci-Fi Drama · 0:52',
    durationSec: 52,
    backdropUrl: '/src/assets/images/scene_orbital_station_1797946342569.jpg',
    description:
      'Orbital observatory dialogue combining clear technical conversation with C1–C2 aerospace and scientific terminology.',
    cues: [
      {
        id: 'orb-1',
        startSec: 0,
        endSec: 5.5,
        text: 'Dawn along the horizon looks breathtakingly ephemeral from this observatory.',
      },
      {
        id: 'orb-2',
        startSec: 5.8,
        endSec: 11.8,
        text: 'Sensors just flagged an unprecedented thermal anomaly across the ionosphere.',
      },
      {
        id: 'orb-3',
        startSec: 12.2,
        endSec: 18.2,
        text: 'Our initial hypothesis cannot reconcile the sudden telemetry discrepancy.',
      },
      {
        id: 'orb-4',
        startSec: 18.6,
        endSec: 24.6,
        text: 'If we do not mitigate the propulsion drift, orbital decay is inevitable.',
      },
      {
        id: 'orb-5',
        startSec: 25.0,
        endSec: 31.2,
        text: 'A recalcitrant valve stalled the coolant loop and disrupted equilibrium.',
      },
      {
        id: 'orb-6',
        startSec: 31.6,
        endSec: 37.8,
        text: 'Orbital mechanics obey immutable laws; we need a pragmatic trajectory now.',
      },
      {
        id: 'orb-7',
        startSec: 38.2,
        endSec: 44.5,
        text: 'Despite the imminent debris field, the commander sounded oddly sanguine.',
      },
      {
        id: 'orb-8',
        startSec: 44.8,
        endSec: 52,
        text: 'An evanescent amber glow returned as the crew managed to salvage the link.',
      },
    ],
  },
  {
    id: 'courtroom-drama',
    title: 'The Archivist’s Ledger',
    genre: 'Mystery Drama · 0:52',
    durationSec: 52,
    backdropUrl: '/src/assets/images/scene_courtroom_drama_1797946347302.jpg',
    description:
      'Investigative library and legal drama featuring sharp reasoning and classic B2–C2 vocabulary.',
    cues: [
      {
        id: 'crt-1',
        startSec: 0,
        endSec: 5.8,
        text: 'Every page of the antique ledger fell under intense legal scrutiny tonight.',
      },
      {
        id: 'crt-2',
        startSec: 6.2,
        endSec: 12.2,
        text: 'The fastidious archivist noticed a conspicuous omission in the final chapter.',
      },
      {
        id: 'crt-3',
        startSec: 12.6,
        endSec: 18.8,
        text: 'Ostensibly a routine contract, the clause was deliberately ambiguous.',
      },
      {
        id: 'crt-4',
        startSec: 19.2,
        endSec: 25.4,
        text: 'This clandestine manuscript will corroborate the witness’s coherent account.',
      },
      {
        id: 'crt-5',
        startSec: 25.8,
        endSec: 32.0,
        text: 'Someone drafted that forgery to obfuscate the real financial repercussion.',
      },
      {
        id: 'crt-6',
        startSec: 32.4,
        endSec: 38.6,
        text: 'Even an intransigent magistrate cannot ignore such trenchant evidence.',
      },
      {
        id: 'crt-7',
        startSec: 39.0,
        endSec: 45.4,
        text: 'Her pellucid closing argument exposed the mendacious testimony instantly.',
      },
      {
        id: 'crt-8',
        startSec: 45.8,
        endSec: 52,
        text: 'A unanimous verdict will vindicate the scholar and set a lasting precedent.',
      },
    ],
  },
];
