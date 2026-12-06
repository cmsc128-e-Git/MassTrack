import { Directory } from "expo-file-system";
import { Platform } from "react-native";

// Android opens the folder picker in Downloads; picking a folder is the storage permission prompt.
const ANDROID_DOWNLOADS = "content://com.android.externalstorage.documents/tree/primary%3ADownload";

// Asks the user where to save (Android: grant folder access, iOS: Files picker) and writes the file there.
// Returns false when the user cancels the picker.
export async function saveFile(fileName: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(Platform.OS === "android" ? ANDROID_DOWNLOADS : undefined);
  } catch (error) {
    if (error instanceof Error && /cancelled by the user/i.test(error.message)) return false;
    throw error;
  }
  // Android renames to "name (1).csv" if the file already exists instead of overwriting.
  const file = folder.createFile(fileName, mimeType);
  await file.write(content);
  return true;
}
