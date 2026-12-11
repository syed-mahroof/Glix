// The three Box Office looks (mockup .mq, .mq.v2, .mq.v3): Lobby, Drive-in, Premiere Night.
export interface Pal {
  bg: [string, string]; bar: string; signBg: string; signLine: string; now: string; year: string; sub: string; flapBg: string; flapInk: string;
  board: string; boardLine: string; bulbOn: string; bulbOff: string; ticket: string; ticketInk: string; adm: string; small: string; stub: string;
}
export const PALS: readonly [Pal, Pal, Pal] = [
  { bg: ['#3a0a0e', '#1a0507'], bar: '#FFD27A', signBg: '#120304', signLine: '#5a1a12', now: '#fff3d6', year: '#fff3d6', sub: '#f3d9a8', flapBg: '#1d1d1d', flapInk: '#FFD27A',
    board: '#4a2c18', boardLine: '#1f1f1f', bulbOn: '#FFE2A0', bulbOff: '#4a2a14', ticket: '#f4ead2', ticketInk: '#2a0709', adm: '#8a1a1a', small: '#6e4e3f', stub: '#c9b994' },
  { bg: ['#0a1730', '#03060f'], bar: '#5CF2FF', signBg: '#081022', signLine: '#5CF2FF', now: '#5CF2FF', year: '#FF4FD8', sub: '#bfefff', flapBg: '#10203a', flapInk: '#5CF2FF',
    board: '#21365c', boardLine: '#1f2c44', bulbOn: '#FF4FD8', bulbOff: '#3a1440', ticket: '#FFE9F7', ticketInk: '#2a0709', adm: '#8a1a1a', small: '#6e4e3f', stub: '#c9b994' },
  { bg: ['#0d0d0d', '#000000'], bar: '#E8C766', signBg: '#000', signLine: '#E8C766', now: '#E8C766', year: '#fff', sub: '#e9dcb0', flapBg: '#1d1d1d', flapInk: '#E8C766',
    board: '#8a7330', boardLine: '#2a2412', bulbOn: '#fff6d8', bulbOff: '#6b5a2a', ticket: '#111', ticketInk: '#E8C766', adm: '#fff', small: '#a08a4a', stub: '#5a4a20' },
];
