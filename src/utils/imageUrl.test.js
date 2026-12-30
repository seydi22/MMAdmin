import { resolveImageUrl } from './imageUrl';

describe('resolveImageUrl', () => {
  it('rebases legacy localhost upload URLs to the configured API', () => {
    expect(resolveImageUrl('http://localhost:5000/uploads/enseigne.jpg', 'https://api.example.com'))
      .toBe('https://api.example.com/uploads/enseigne.jpg');
  });

  it('uses the same-origin upload route when no API base is configured', () => {
    expect(resolveImageUrl('http://localhost:5000/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
    expect(resolveImageUrl('https://api.example.com/uploads/enseigne.jpg?exp=1&sig=abc', ''))
      .toBe('/uploads/enseigne.jpg?exp=1&sig=abc');
    expect(resolveImageUrl('/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
  });

  it('rebases stored public upload URLs onto the page origin', () => {
    expect(resolveImageUrl('http://82.151.70.92/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
    expect(resolveImageUrl('https://enrolement-marchand.moov-money.mr/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
  });

  it('preserves public URLs and empty values', () => {
    expect(resolveImageUrl('https://cdn.example.com/enseigne.jpg'))
      .toBe('https://cdn.example.com/enseigne.jpg');
    expect(resolveImageUrl('')).toBe('');
    expect(resolveImageUrl(null)).toBe('');
  });
});
