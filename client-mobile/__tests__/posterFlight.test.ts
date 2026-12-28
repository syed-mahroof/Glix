import type { GestureResponderEvent } from 'react-native';
import { flyPoster, listenForPoster } from '../lib/posterFlight';
import { prefersStill } from '../lib/motion';

jest.mock('../lib/motion', () => ({ prefersStill: jest.fn() }));

it('starts at the measured poster within a row, respects reduced motion and cleans up', () => {
  const present = jest.fn();
  const stop = listenForPoster(present);
  const event = { currentTarget: { measureInWindow: (cb: Function) => cb(20, 300, 330, 100) } } as unknown as GestureResponderEvent;
  flyPoster(event, '/poster', false, { width: 54, inset: 10 });
  expect(present).toHaveBeenCalledWith(expect.objectContaining({ x: 30, y: 309.5, width: 54, target: 220 }));
  (prefersStill as jest.Mock).mockReturnValueOnce(true);
  flyPoster(event, '/poster', true);
  flyPoster(event, null, true);
  stop();
  flyPoster(event, '/poster', true);
  expect(present).toHaveBeenCalledTimes(1);
});
