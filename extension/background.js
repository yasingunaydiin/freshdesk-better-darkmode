// Turn dark mode on for a custom helpdesk domain once the user grants access
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  for (const origin of origins) {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [origin] });
    if (!existing.length) {
      await chrome.scripting.registerContentScripts([{
        id: origin, matches: [origin], js: ['themes.js', 'content.js'],
        runAt: 'document_start', allFrames: true
      }]);
    }
    const tabs = await chrome.tabs.query({ url: origin });
    tabs.forEach(tab => chrome.tabs.reload(tab.id));
  }
});
