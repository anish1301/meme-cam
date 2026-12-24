// Isolated world: the page-side hook can't see extension URLs, so this opens the engine iframe for it.
addEventListener('message', (e) => {
  if (e.source !== window || e.data !== 'meme-cam:open' || !e.ports[0]) return;
  const [data, control] = e.ports;
  const frame = document.createElement('iframe');
  frame.src = chrome.runtime.getURL('src/bridge.html');
  frame.style.display = 'none';
  frame.allow = 'autoplay'; // lets meme sounds play
  frame.onload = () => frame.contentWindow.postMessage('meme-cam:port', new URL(frame.src).origin, [data]);
  control.onmessage = () => frame.remove();
  document.documentElement.append(frame);
});
