import { getStore } from '@netlify/blobs';

// Films are stored as numbered 4 MB parts because one function request cannot carry a whole video.
// The public URL holds everything needed to serve a file: /media/<id>-<size>.<ext>
export const PART = 4 * 1024 * 1024;
export const MAX_SIZE = 2 * 1024 ** 3;
export const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const partKey = (id, n) => `${id}/${String(n).padStart(4, '0')}`;
export const mediaStore = () => getStore({ name: 'johnt-media', consistency: 'strong' });

// iPhone .mov files use the same container as MP4 and play in more browsers when labelled as MP4.
export const EXT = { 'video/mp4': 'mp4', 'video/quicktime': 'mp4', 'video/x-m4v': 'mp4', 'video/webm': 'webm', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif' };
export const TYPE = { mp4: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };
