// Web preview: the browser downloads the file, so there is no folder picker.
export async function saveFile(fileName: string, content: string | Uint8Array<ArrayBuffer>, mimeType: string): Promise<boolean> {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}
