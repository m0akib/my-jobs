chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') void chrome.runtime.openOptionsPage();
});
// Content scripts can't open the profile page themselves.
chrome.runtime.onMessage.addListener((message) => {
  if ((message as { type?: string })?.type === 'edit') void chrome.runtime.openOptionsPage();
});
