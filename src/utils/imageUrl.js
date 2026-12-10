import API_BASE_URL from '../config/apiConfig';

const LOCAL_UPLOAD_URL = /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3})(?::\d+)?(\/uploads\/.*)$/i;

export function resolveImageUrl(value, apiBaseUrl = API_BASE_URL) {
  const imageUrl = typeof value === 'string' ? value.trim() : '';
  if (!imageUrl) return '';

  const baseUrl = String(apiBaseUrl || '').replace(/\/$/, '');
  const localUpload = imageUrl.match(LOCAL_UPLOAD_URL);
  if (localUpload) return `${baseUrl}${localUpload[1]}`;
  if (imageUrl.startsWith('/uploads/')) return `${baseUrl}${imageUrl}`;
  return imageUrl;
}
