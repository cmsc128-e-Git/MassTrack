// Web preview only: expo-sqlite on web needs extra WASM setup, so use the browser's localStorage.
export const storage = {
  getAllKeysSync: () => Object.keys(localStorage),
  getItemSync: (key: string) => localStorage.getItem(key),
  removeItemSync: (key: string) => localStorage.removeItem(key),
  setItemSync: (key: string, value: string) => localStorage.setItem(key, value),
};
