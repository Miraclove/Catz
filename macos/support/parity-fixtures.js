globalThis.catzParityCases = [
  "black-idle", "siamese-idle", "tabby-idle", "ragdoll-idle", "custom-idle",
  "typing-en", "typing-zh-CN", "wheel-en", "wheel-zh-CN", "wheel-live-zh-CN", "keycaps", "private-typing", "sleeping",
  "handover-enter", "handover-duel", "handover-takeover", "handover-settled",
  "black-portrait", "ragdoll-portrait", "custom-portrait",
  "studio-front", "studio-side", "studio-back",
];

globalThis.catzParityFixture = (name, pixelRatio, makeCanvas) => {
  const canvas = makeCanvas(564, 480);
  const scene = CatzDesktopRenderer.createDesktopScene(canvas, { pixelRatio });
  const clock = 100_000;
  const custom = {
    id: "fixture-cat", name: "Parity Cat", fur: "#ae8568", edge: "#67544e", iris: "#80a162",
    whisker: "#fff7ea", faceMask: "#463334", muzzle: "#fff6ed", ears: "#493a40",
    chest: "#f7e4d2", paws: "#f2dfce", blaze: true,
    faceMarkings: [{ kind: "patch", color: "#664e43", points: [[0.16, 0.4], [0.42, 0.44], [0.29, 0.67]] }],
  };
  const type = name.split("-")[0];
  const breed = { siamese: "siamese", tabby: "huangzongzi", ragdoll: "ragdoll", custom: "fixture-cat" }[type] || "black";
  if (type === "studio") {
    const studio = makeCanvas(380 * pixelRatio, 280 * pixelRatio);
    CatzDesktopRenderer.createCatStudioPreview(studio)(custom, name.split("-")[1]);
    return { canvas: studio, activeBreed: custom.id };
  }
  const preferences = {
    breed, customCats: [custom], language: name.endsWith("zh-CN") && !name.includes("-live-") ? "zh-CN" : "en",
    showKeyLabels: name === "keycaps", privacyMode: name === "private-typing",
    scale: name === "keycaps" ? 0.84 : 1,
  };
  scene.configure(preferences, 0);
  if (name.endsWith("-portrait")) {
    const portrait = makeCanvas(64 * pixelRatio, 64 * pixelRatio);
    scene.portrait(portrait);
    return { canvas: portrait, activeBreed: breed };
  }

  let sequence = 0;
  const update = (time, input = {}) => scene.receive({
    seq: ++sequence, keys: [], buttons: [], pulses: [], cursor: { x: -10_000, y: -10_000 },
    paused: false, systemPrivacy: false, privacy: false, typingActive: false, ...input,
  }, clock + time);
  update(0);
  const draw = (time, keep, step = 1 / 60) => {
    const activeBreed = scene.draw(time, clock + time, step);
    if (!keep) canvas.getContext("2d").takeCommands?.();
    return activeBreed;
  };
  for (let i = 0; i < 8; i++) draw(i * 1000 / 60, false);
  if (type === "typing") {
    update(150, { keys: ["KeyF", "Space"], pulses: [{ id: 1, code: "Space", atMs: clock + 150 }] });
  } else if (type === "wheel") {
    update(150, { cursor: { x: 395, y: 300 }, buttons: ["MouseLeft"],
      pulses: [{ id: 1, code: "WheelDown", atMs: clock + 150 }] });
    update(170, { cursor: { x: 420, y: 308 }, buttons: ["MouseLeft"] });
    if (name.includes("-live-")) {
      draw(180, false);
      scene.configure({ ...preferences, language: "zh-CN" }, 190);
    }
  } else if (name === "private-typing") {
    update(150, { typingActive: true });
  } else if (type === "handover") {
    scene.configure({ ...preferences, breed: "ragdoll" }, 150, true);
    const time = { enter: 1100, duel: 3740, takeover: 8350, settled: 10800 }[name.split("-")[1]];
    return { canvas, activeBreed: draw(150 + time, true) };
  } else if (name === "sleeping") {
    return { canvas, activeBreed: draw(25_050, true) };
  }
  for (let i = 9; i < 15; i++) draw(i * 1000 / 60, false);
  return { canvas, activeBreed: draw(250, true) };
};
