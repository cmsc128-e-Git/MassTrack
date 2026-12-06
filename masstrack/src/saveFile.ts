import { Directory } from "expo-file-system";
import { Platform } from "react-native";
import { folderLabel } from "@/folderLabel";
import { storage } from "@/storage";

const FOLDER_KEY = "masstrack.export-folder";
// Android opens the folder picker in Downloads; picking a folder is the storage permission prompt.
const ANDROID_DOWNLOADS = "content://com.android.externalstorage.documents/tree/primary%3ADownload";

export const canChooseExportFolder = true;

// Name of the folder exports go to, or null before the user has chosen one.
export function exportFolderLabel(): string | null {
  const uri = storage.getItemSync(FOLDER_KEY);
  return uri ? folderLabel(uri) : null;
}

// Opens the folder picker (Android: grant folder access, iOS: Files) and remembers the choice.
// Returns the folder's name, or null when the user cancels.
export async function chooseExportFolder(): Promise<string | null> {
  try {
    const folder = await Directory.pickDirectoryAsync(Platform.OS === "android" ? ANDROID_DOWNLOADS : undefined);
    storage.setItemSync(FOLDER_KEY, folder.uri);
    return folderLabel(folder.uri);
  } catch (error) {
    if (error instanceof Error && /cancelled by the user/i.test(error.message)) return null;
    throw error;
  }
}

async function writeInto(folderUri: string, fileName: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string) {
  // Android renames to "name (1).csv" if the file already exists instead of overwriting.
  const file = new Directory(folderUri).createFile(fileName, mimeType);
  await file.write(content);
}

// Saves into the remembered folder, asking for one first when none is set or it can no longer be written
// (Android keeps folder access across restarts; iOS only until the app restarts).
// Returns the folder's name, or null when the user cancels the picker.
export async function saveFile(fileName: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string): Promise<string | null> {
  const saved = storage.getItemSync(FOLDER_KEY);
  if (saved) {
    try {
      await writeInto(saved, fileName, content, mimeType);
      return folderLabel(saved);
    } catch {
      storage.removeItemSync(FOLDER_KEY);
    }
  }
  const label = await chooseExportFolder();
  if (label === null) return null;
  await writeInto(storage.getItemSync(FOLDER_KEY) as string, fileName, content, mimeType);
  return label;
}
