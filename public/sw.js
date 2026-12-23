const SHELL_CACHE = "sora-shell-v1";
const DB_NAME = "sora-vault-db";
const DB_VERSION = 1;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(["/icons/icon.svg"]))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function openStagingDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("multipartUploads")) {
        const s = db.createObjectStore("multipartUploads", { keyPath: "key" });
        s.createIndex("by-room", "roomCode");
      }
      if (!db.objectStoreNames.contains("shareStaging")) {
        db.createObjectStore("shareStaging", { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveStagedShare(payload) {
  const db = await openStagingDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("shareStaging", "readwrite");
    tx.objectStore("shareStaging").put(payload);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Intercept Android Web Share Target POST /share
  if (url.pathname === "/share" && event.request.method === "POST") {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const title = String(formData.get("title") || "");
          const text = String(formData.get("text") || "");
          const sharedUrl = String(formData.get("url") || "");
          const rawFiles = formData.getAll("files");
          const files = [];

          for (const item of rawFiles) {
            if (item instanceof File && item.size > 0) {
              files.push({
                name: item.name,
                type: item.type || "application/octet-stream",
                size: item.size,
                blob: item,
              });
            }
          }

          await saveStagedShare({
            id: `share-${Date.now()}`,
            title,
            text,
            url: sharedUrl,
            files,
            createdAt: Date.now(),
          });
        } catch {
          // Ignore malformed share payloads and still redirect
        }
        return Response.redirect("/share", 303);
      })()
    );
    return;
  }

  // Never cache API routes or external presigned R2 URLs
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }
});
