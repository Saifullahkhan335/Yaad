import { Directory, File, Paths } from 'expo-file-system';

import type { MediaRef } from '@/core/models/types';
import { newId } from './id';
import { nowIso } from './time';

/**
 * Attachments are copied into the app's document directory on save.
 *
 * Image pickers and the recorder both hand back cache URIs, which the OS is
 * free to delete. Copying is the difference between a voice clip that is still
 * there next month and one that quietly vanished.
 */
const MEDIA_DIRECTORY = 'media';

function mediaDirectory(): Directory {
  const directory = new Directory(Paths.document, MEDIA_DIRECTORY);
  if (!directory.exists) directory.create({ intermediates: true });
  return directory;
}

function extensionOf(uri: string, fallback: string): string {
  const match = uri.split('?')[0].match(/\.([a-zA-Z0-9]{1,5})$/);
  return match ? match[1] : fallback;
}

/** Copies a picked or recorded file into permanent storage and describes it. */
export function persistMedia(
  sourceUri: string,
  kind: MediaRef['kind'],
  durationMs?: number,
): MediaRef {
  const id = newId(kind === 'image' ? 'img' : 'aud');
  const extension = extensionOf(sourceUri, kind === 'image' ? 'jpg' : 'm4a');

  try {
    const source = new File(sourceUri);
    const target = new File(mediaDirectory(), `${id}.${extension}`);
    source.copy(target);
    return { id, kind, uri: target.uri, durationMs, createdAt: nowIso() };
  } catch {
    // If the copy fails the original URI is still better than losing the
    // attachment outright; it may simply not survive a cache clear.
    return { id, kind, uri: sourceUri, durationMs, createdAt: nowIso() };
  }
}

export function deleteMedia(ref: MediaRef): void {
  try {
    const file = new File(ref.uri);
    if (file.exists) file.delete();
  } catch {
    /* already gone */
  }
}

/** Used by the privacy setting that removes audio once it has been transcribed. */
export function deleteAudioAt(uri: string | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    /* already gone */
  }
}
