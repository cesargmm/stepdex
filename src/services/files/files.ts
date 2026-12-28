import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface PickedFile {
  name: string;
  text: string;
}

/**
 * Lets the user choose a file and reads it whole. Null when the picker was cancelled.
 *
 * The file is read where it is (a content:// URI on Android), not copied first: the picker
 * copies into the app's shared cache folder, which Expo Go forbids reading ("Missing 'READ'
 * permission for accessing the file"), while a URI the user picked is always readable.
 */
export async function pickFile(): Promise<PickedFile | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: false, multiple: false });
  if (picked.canceled || picked.assets.length === 0) return null;
  const [asset] = picked.assets;
  const file = new File(asset.uri);
  return { name: asset.name, text: await file.text() };
}

/** Lets a spinner appear before a long synchronous task blocks the JavaScript thread. */
export function letTheScreenPaint(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 60));
}

/** Writes a file to the cache and opens the share sheet for it. False when sharing is not available. */
export async function shareFile(name: string, content: string, mimeType: string): Promise<boolean> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
  return true;
}
