const status = document.querySelector("#assistant-status");
try {
  const { boot } = await import("./runtime/index.js");
  const siteBase = new URL("./", import.meta.url).href;
  await boot("#agent-app", {
    originUrl: siteBase,
    sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
  });
  if (status) status.textContent = "Assistant connected. Add your AI provider key in settings below, then ask for a piece.";
} catch (e) {
  if (status) status.textContent = "The assistant could not load. You can still use the shop directly.";
  console.error("Assistant startup failed", e);
}
