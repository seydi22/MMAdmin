import { resolveImageUrl } from './imageUrl';

describe('resolveImageUrl', () => {
  it('rebases legacy localhost upload URLs to the configured API', () => {
    expect(resolveImageUrl('http://localhost:5000/uploads/enseigne.jpg', 'https://api.example.com'))
      .toBe('https://api.example.com/uploads/enseigne.jpg');
  });

  it('uses the same-origin upload route when no API base is configured', () => {
    expect(resolveImageUrl('http://localhost:5000/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
    expect(resolveImageUrl('/uploads/enseigne.jpg', ''))
      .toBe('/uploads/enseigne.jpg');
  });

  it('preserves public URLs and empty values', () => {
    expect(resolveImageUrl('https://cdn.example.com/enseigne.jpg'))
      .toBe('https://cdn.example.com/enseigne.jpg');
    expect(resolveImageUrl('')).toBe('');
    expect(resolveImageUrl(null)).toBe('');
  });
});
