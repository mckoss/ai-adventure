import { expect, it } from 'vitest';
import { reviewTravel } from '../src/review-travel';

it('prefers directions over landmarks and keeps source order between directions', () => {
  expect(reviewTravel(15)).toEqual([
    { id: 18, directive: 'South' }, { id: 17, directive: 'West' },
    { id: 19, directive: 'Down' }, { id: 22, directive: 'Up' },
    { id: 14, directive: 'Up' }, { id: 34, directive: 'Y2' },
  ]);
});

it('labels forced transitions and the special chasm crossing', () => {
  expect(reviewTravel(31)).toEqual([
    { id: 89, directive: 'Automatic' }, { id: 90, directive: 'Automatic' },
  ]);
  expect(reviewTravel(117)).toContainEqual({ id: 122, directive: 'Over' });
  expect(reviewTravel(122)).toContainEqual({ id: 117, directive: 'Over' });
});
