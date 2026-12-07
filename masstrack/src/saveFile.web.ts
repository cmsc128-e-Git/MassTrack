// Web preview: the browser decides where downloads go, so there is no folder to choose.
const BROWSER_DOWNLOADS = "Browser downloads";

export const canChooseExportFolder = false;
export const exportFolderLabel = (): string | null => BROWSER_DOWNLOADS;
export const chooseExportFolder = async (): Promise<string | null> => BROWSER_DOWNLOADS;

export async function saveFile(fileName: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string): Promise<string | null> {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
  return BROWSER_DOWNLOADS;
}
