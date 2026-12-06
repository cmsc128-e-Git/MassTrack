// Web preview: the browser downloads the file, so there is no folder picker.
export async function saveCsv(fileName: string, csv: string): Promise<boolean> {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
  return true;
}
