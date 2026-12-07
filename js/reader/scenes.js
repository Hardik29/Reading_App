// Scenes (short episodes, like Reels). The story is split into scenes of about 2-4 minutes.
// A scene ends at a paragraph end, and where the story's own scene changes, if the scene has enough words by then.
// Uses: window.STORY (data/story.js).
// Adds: AR.story, AR.words, AR.totalWords, AR.scenes, AR.sceneOfPara(para), AR.sceneFor(para), AR.sceneNames.
window.AR = window.AR || {};
(() => {
  const story = window.STORY;
  const words = story.paragraphs.map((p) => p.split(" "));
  const SCENE_WORDS = 650;     // ~3 minutes at 230 words a minute
  const MIN_SCENE_WORDS = 250;

  function buildScenes() {
    const starts = new Set(story.timeline.map((t) => t.from));
    const list = [];
    let from = 0, count = 0;
    words.forEach((w, i) => {
      const storyTurns = starts.has(i);
      if (i > from && ((storyTurns && count >= MIN_SCENE_WORDS) || count >= SCENE_WORDS)) {
        list.push({ from, to: i });
        from = i;
        count = 0;
      }
      count += w.length;
    });
    if (count < MIN_SCENE_WORDS && list.length) list[list.length - 1].to = words.length; // fold a tiny last bit in
    else list.push({ from, to: words.length });
    return list;
  }
  const scenes = buildScenes();

  AR.story = story;
  AR.words = words;
  AR.totalWords = words.reduce((n, w) => n + w.length, 0);
  AR.scenes = scenes;
  AR.sceneOfPara = (para) => scenes.findIndex((sc) => para >= sc.from && para < sc.to);
  // The story's scene entry for a paragraph. Only the current or earlier changes are used,
  // so nothing ahead is given away.
  AR.sceneFor = (paraIndex) => {
    let current = story.timeline[0];
    for (const t of story.timeline) if (t.from <= paraIndex) current = t;
    return current;
  };
  AR.sceneNames = [...new Set(story.timeline.map((t) => t.scene))];
})();
