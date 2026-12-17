import { chooseAiMoveSync } from './ai.js';

self.onmessage = event => {
  const { game, rankIndex } = event.data;
  self.postMessage(chooseAiMoveSync(game, rankIndex));
};
