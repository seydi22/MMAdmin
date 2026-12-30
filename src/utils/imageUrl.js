import API_BASE_URL from '../config/apiConfig';

function uploadPath(imageUrl) {
  if (imageUrl.startsWith('/uploads/')) return imageUrl;
  try {
    const { pathname, search } = new URL(imageUrl);
    // La signature temporaire du lien doit être conservée.
    if (pathname.startsWith('/uploads/')) return `${pathname}${search}`;
  } catch (err) {
    return '';
  }
  return '';
}

export function resolveImageUrl(value, apiBaseUrl = API_BASE_URL) {
  const imageUrl = typeof value === 'string' ? value.trim() : '';
  if (!imageUrl) return '';

  const path = uploadPath(imageUrl);
  if (!path) return imageUrl;

  const baseUrl = String(apiBaseUrl || '').replace(/\/$/, '');
  return baseUrl ? `${baseUrl}${path}` : path;
}
