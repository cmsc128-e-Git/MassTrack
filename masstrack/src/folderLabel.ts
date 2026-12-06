// Readable name for a picked folder URI.
// Android tree URIs end in "<volume>:<path>" (content://…/tree/primary%3ADocuments%2FMassTrack → "Documents/MassTrack");
// iOS file URIs end in the folder name.
export function folderLabel(uri: string): string {
  const last = decodeURIComponent(uri.replace(/\/+$/, "").split("/").pop() ?? "");
  const colon = last.indexOf(":");
  return colon === -1 ? last : last.slice(colon + 1) || "Internal storage";
}
