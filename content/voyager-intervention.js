(() => {
  const ROOT_ID = "nasa-voyager-intervention";

  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const asset = (path) => chrome.runtime.getURL(path);
  const TEST_CURRENT_STAGE = null;
  function createRecordAudioPlayer(src) {
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.loop = false;
    audio.muted = false;
    audio.defaultMuted = false;
    audio.playsInline = true;
    audio.crossOrigin = "anonymous";
    audio.load();
    return audio;
  }

  const voices = [
    {
      title: "Voyager Greeting 01",
      sourceLabel: "Golden Record Archive",
      file: "music/Chimpanzee.wav",
    },
    {
      title: "Voyager Greeting 02",
      sourceLabel: "Golden Record Archive",
      file: "music/Kiss, Mother and Child.wav",
    },
    {
      title: "Voyager Greeting 03",
      sourceLabel: "Golden Record Archive",
      file: "music/Footsteps, Heartbeat, Laughter.wav",
    },
    {
      title: "Voyager Greeting 04",
      sourceLabel: "Golden Record Archive",
      file: "music/Birds, Hyena, Elephant.wav",
    },
    {
      title: "Voyager Greeting 05",
      sourceLabel: "Golden Record Archive",
      file: "music/Music of the Spheres.wav",
    },
  ].map((voiceData) => ({
    ...voiceData,
    audio: createRecordAudioPlayer(asset(voiceData.file)),
  }));

  function createStaticNoiseDataUri() {
    const sampleRate = 11025;
    const durationSeconds = 0.82;
    const frameCount = Math.floor(sampleRate * durationSeconds);
    const buffer = new ArrayBuffer(44 + frameCount * 2);
    const view = new DataView(buffer);
    const writeString = (offset, value) => {
      for (let index = 0; index < value.length; index += 1) {
        view.setUint8(offset + index, value.charCodeAt(index));
      }
    };
    const writeUint16 = (offset, value) => view.setUint16(offset, value, true);
    const writeUint32 = (offset, value) => view.setUint32(offset, value, true);

    writeString(0, "RIFF");
    writeUint32(4, 36 + frameCount * 2);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    writeUint32(16, 16);
    writeUint16(20, 1);
    writeUint16(22, 1);
    writeUint32(24, sampleRate);
    writeUint32(28, sampleRate * 2);
    writeUint16(32, 2);
    writeUint16(34, 16);
    writeString(36, "data");
    writeUint32(40, frameCount * 2);

    for (let index = 0; index < frameCount; index += 1) {
      const t = index / sampleRate;
      const burst = Math.sin(2 * Math.PI * 28 * t) * 0.35 + 0.65;
      const grain = (Math.random() * 2 - 1) * burst;
      const hiss = Math.sin(2 * Math.PI * 3100 * t) * 0.12;
      const crackle = index % 137 < 4 ? (Math.random() * 2 - 1) * 0.9 : 0;
      const value = clamp((grain + hiss + crackle) * 0.48, -1, 1);
      view.setInt16(44 + index * 2, value * 32767, true);
    }

    let binary = "";
    const bytes = new Uint8Array(buffer);
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index]);
    }
    return `data:audio/wav;base64,${btoa(binary)}`;
  }

  const staticNoise = createRecordAudioPlayer(createStaticNoiseDataUri());
  let currentVoice = null;
  let currentVoiceIndex = -1;
  let voiceSwitchTimer = null;
  let staticNoiseTimer = null;
  let recordAudioSystemActive = false;
  let isSwitchingVoice = false;
  let recordAudioFadeLevel = 1;
  let pendingRecordVoiceData = null;
  let recordAudioStartedAt = 0;
  let recordAudioPrimed = false;

  const CHARACTER_SCORE_COLUMNS = [
    "score",
    "id",
    "image",
    "entity",
    "type",
    "speed",
    "scale",
    "count",
    "entry",
    "interval",
    "duration",
    "probability",
    "description",
  ];

  const CHARACTER_SCORE_ROWS = [
    {
      score: "score1",
      id: 1,
      image: "astroaut.png",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "M",
      count: 2,
      entry: "slide-random",
      interval: "2s",
      duration: "6s",
      probability: "80%",
      description: "초기 외계 침투",
    },
    {
      score: "score1",
      id: 2,
      image: "cat.png",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "S",
      count: 3,
      entry: "overlap",
      interval: "2s",
      duration: "6s",
      probability: "70%",
      description: "기존 요소 위 겹침",
    },
    {
      score: "score1",
      id: 3,
      image: "runner.png",
      entity: "Alien",
      type: "B",
      speed: "F",
      scale: "M",
      count: 2,
      entry: "slide-left",
      interval: "1.5s",
      duration: "5s",
      probability: "80%",
      description: "빠른 외부 개입",
    },
    {
      score: "score2",
      id: 4,
      image: "ant.png",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "S",
      count: 5,
      entry: "grid-fade",
      interval: "2s",
      duration: "6s",
      probability: "80%",
      description: "정렬된 복구 시도",
    },
    {
      score: "score2",
      id: 5,
      image: "plant.png",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "M",
      count: 3,
      entry: "fade",
      interval: "3s",
      duration: "8s",
      probability: "70%",
      description: "안정적 복구",
    },
    {
      score: "score2",
      id: 6,
      image: "tree.png",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "L",
      count: 1,
      entry: "center-fade",
      interval: "5s",
      duration: "10s",
      probability: "100%",
      description: "중심축 회복",
    },
    {
      score: "score2",
      id: 7,
      image: "fish.png",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "S",
      count: 4,
      entry: "grid-slide",
      interval: "2s",
      duration: "6s",
      probability: "60%",
      description: "질서 회복 흐름",
    },
    {
      score: "score2",
      id: 8,
      image: "bird.png",
      entity: "Earth",
      type: "A",
      speed: "M",
      scale: "S",
      count: 3,
      entry: "slide-top",
      interval: "2s",
      duration: "5s",
      probability: "60%",
      description: "위에서 정렬된 개입",
    },
    {
      score: "score3",
      id: 9,
      image: "astroaut.png",
      entity: "Alien",
      type: "B",
      speed: "F",
      scale: "M",
      count: 4,
      entry: "slide-random",
      interval: "1s",
      duration: "5s",
      probability: "90%",
      description: "충돌 심화",
    },
    {
      score: "score3",
      id: 10,
      image: "cat.png",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "S",
      count: 5,
      entry: "overlap",
      interval: "1s",
      duration: "6s",
      probability: "80%",
      description: "침투 강화",
    },
    {
      score: "score3",
      id: 11,
      image: "fish.png",
      entity: "Earth",
      type: "B",
      speed: "S",
      scale: "S",
      count: 2,
      entry: "slide-away",
      interval: "2s",
      duration: "5s",
      probability: "50%",
      description: "복구 실패",
    },
    {
      score: "score3",
      id: 12,
      image: "child.png",
      entity: "Earth",
      type: "B",
      speed: "S",
      scale: "S",
      count: 1,
      entry: "fade-out",
      interval: "3s",
      duration: "5s",
      probability: "40%",
      description: "점점 사라짐",
    },
    {
      score: "score3",
      id: 13,
      image: "dog_01.png",
      entity: "Earth",
      type: "B",
      speed: "M",
      scale: "M",
      count: 2,
      entry: "misaligned",
      interval: "2s",
      duration: "6s",
      probability: "60%",
      description: "어긋난 복구",
    },
    {
      score: "score4",
      id: 14,
      image: "violet.png",
      entity: "Alien",
      type: "C",
      speed: "F",
      scale: "L",
      count: 6,
      entry: "glitch-burst",
      interval: "0.5s",
      duration: "6s",
      probability: "90%",
      description: "붕괴 폭발",
    },
    {
      score: "score4",
      id: 15,
      image: "astroaut.png",
      entity: "Alien",
      type: "C",
      speed: "F",
      scale: "L",
      count: 5,
      entry: "flicker",
      interval: "0.5s",
      duration: "5s",
      probability: "90%",
      description: "불안정한 잔상",
    },
    {
      score: "score4",
      id: 16,
      image: "cat.png",
      entity: "Alien",
      type: "C",
      speed: "F",
      scale: "M",
      count: 5,
      entry: "glitch",
      interval: "0.5s",
      duration: "6s",
      probability: "85%",
      description: "붕괴 지속",
    },
    {
      score: "score4",
      id: 17,
      image: "tree.png",
      entity: "Earth",
      type: "C",
      speed: "S",
      scale: "S",
      count: 1,
      entry: "dissolve",
      interval: "3s",
      duration: "5s",
      probability: "20%",
      description: "해체됨",
    },
    {
      score: "score4",
      id: 18,
      image: "plant.png",
      entity: "Earth",
      type: "C",
      speed: "S",
      scale: "S",
      count: 1,
      entry: "fade-out",
      interval: "3s",
      duration: "5s",
      probability: "20%",
      description: "소멸",
    },
    {
      score: "score4",
      id: 19,
      image: "record.png",
      entity: "Record",
      type: "A",
      speed: "S",
      scale: "L",
      count: 1,
      entry: "center-rotate",
      interval: "trigger",
      duration: "6s",
      probability: "100%",
      description: "마지막 중재 장치",
    },
  ];

  const characterScores = {
    score1: [
      {
        image: "astroaut.png",
        entry: "slide-random",
        speed: "M",
        scale: "M",
        interval: 2000,
      },
      {
        image: "cat.png",
        entry: "overlap",
        speed: "M",
        scale: "S",
        interval: 2000,
      },
      {
        image: "runner.png",
        entry: "slide-left",
        speed: "F",
        scale: "M",
        interval: 1500,
      },
    ],
    score2: [
      {
        image: "ant.png",
        entry: "grid-fade",
        speed: "S",
        scale: "S",
        interval: 2000,
      },
      {
        image: "plant.png",
        entry: "fade",
        speed: "S",
        scale: "M",
        interval: 3000,
      },
      {
        image: "tree.png",
        entry: "center-fade",
        speed: "S",
        scale: "L",
        interval: 5000,
      },
      {
        image: "fish.png",
        entry: "grid-slide",
        speed: "S",
        scale: "S",
        interval: 2000,
      },
      {
        image: "bird.png",
        entry: "slide-top",
        speed: "M",
        scale: "S",
        interval: 2000,
      },
    ],
    score3: [
      {
        image: "astroaut.png",
        entry: "slide-random",
        speed: "F",
        scale: "M",
        interval: 1000,
      },
      {
        image: "cat.png",
        entry: "overlap",
        speed: "M",
        scale: "S",
        interval: 1000,
      },
      {
        image: "fish.png",
        entry: "slide-away",
        speed: "S",
        scale: "S",
        interval: 2000,
      },
      {
        image: "child.png",
        entry: "fade-out",
        speed: "S",
        scale: "S",
        interval: 3000,
      },
      {
        image: "dog_01.png",
        entry: "misaligned",
        speed: "M",
        scale: "M",
        interval: 2000,
      },
    ],
    score4: [
      {
        image: "violet.png",
        entry: "glitch-burst",
        speed: "F",
        scale: "L",
        interval: 500,
      },
      {
        image: "astroaut.png",
        entry: "flicker",
        speed: "F",
        scale: "L",
        interval: 500,
      },
      {
        image: "cat.png",
        entry: "glitch",
        speed: "F",
        scale: "M",
        interval: 500,
      },
      {
        image: "tree.png",
        entry: "dissolve",
        speed: "S",
        scale: "S",
        interval: 3000,
      },
      {
        image: "plant.png",
        entry: "fade-out",
        speed: "S",
        scale: "S",
        interval: 3000,
      },
    ],
  };

  const FLOW_SCORE_ROWS = [
    {
      score: "score1",
      id: "s1-language",
      image: "language",
      entity: "Alien",
      type: "B",
      speed: "S",
      scale: "S",
      count: 1,
      entry: "fade",
      interval: "0.2s",
      duration: "1.8s",
      probability: "100%",
      description: "언어 체계 이상 시작",
      action: "language-start",
      delay: "0.2s",
    },
    {
      score: "score1",
      id: "s1-structure",
      image: "structure",
      entity: "Alien",
      type: "B",
      speed: "S",
      scale: "S",
      count: 1,
      entry: "fade",
      interval: "1.1s",
      duration: "1.8s",
      probability: "100%",
      description: "구조 흔들림 전조",
      action: "structure-start",
      delay: "1.1s",
    },
    {
      score: "score2",
      id: "s2-repair",
      image: "repair",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "M",
      count: 1,
      entry: "grid-fade",
      interval: "0.4s",
      duration: "2.8s",
      probability: "100%",
      description: "정리된 회복 창 형성",
      action: "repair-window",
      delay: "0.4s",
    },
    {
      score: "score2",
      id: "s2-stabilize",
      image: "structure",
      entity: "Earth",
      type: "A",
      speed: "S",
      scale: "M",
      count: 1,
      entry: "center-fade",
      interval: "1.5s",
      duration: "2.4s",
      probability: "100%",
      description: "정렬과 안정화",
      action: "stabilize-structure",
      delay: "1.5s",
    },
    {
      score: "score3",
      id: "s3-language",
      image: "language",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "S",
      count: 1,
      entry: "fade",
      interval: "0.4s",
      duration: "2s",
      probability: "100%",
      description: "언어 충돌 심화",
      action: "language-conflict",
      delay: "0.4s",
    },
    {
      score: "score3",
      id: "s3-structure",
      image: "structure",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "S",
      count: 1,
      entry: "misaligned",
      interval: "1.6s",
      duration: "2.2s",
      probability: "100%",
      description: "정렬 붕괴 시작",
      action: "structure-conflict",
      delay: "1.6s",
    },
    {
      score: "score3",
      id: "s3-image",
      image: "image",
      entity: "Alien",
      type: "B",
      speed: "M",
      scale: "M",
      count: 1,
      entry: "overlap",
      interval: "3.1s",
      duration: "2.4s",
      probability: "100%",
      description: "이미지 및 사진 개입 증가",
      action: "image-conflict",
      delay: "3.1s",
    },
    {
      score: "score4",
      id: "s4-structure",
      image: "structure",
      entity: "Alien",
      type: "C",
      speed: "M",
      scale: "M",
      count: 1,
      entry: "glitch",
      interval: "0.4s",
      duration: "2.4s",
      probability: "100%",
      description: "구조 붕괴 본격화",
      action: "collapse-structure",
      delay: "0.4s",
    },
    {
      score: "score4",
      id: "s4-image",
      image: "image",
      entity: "Alien",
      type: "C",
      speed: "F",
      scale: "L",
      count: 1,
      entry: "glitch-burst",
      interval: "1.6s",
      duration: "2.4s",
      probability: "100%",
      description: "이미지 개입과 글리치 증폭",
      action: "collapse-image",
      delay: "1.6s",
    },
    {
      score: "score4",
      id: "s4-record",
      image: "record.png",
      entity: "Record",
      type: "A",
      speed: "S",
      scale: "L",
      count: 1,
      entry: "center-rotate",
      interval: "3.2s",
      duration: "6s",
      probability: "100%",
      description: "레코드 중재",
      action: "record-intervene",
      delay: "3.2s",
    },
    {
      score: "score4",
      id: "s4-record-decay",
      image: "record.png",
      entity: "Record",
      type: "A",
      speed: "S",
      scale: "M",
      count: 1,
      entry: "center-shrink-fade",
      interval: "4.6s",
      duration: "3.4s",
      probability: "100%",
      description: "레코드 약화",
      action: "record-weaken",
      delay: "4.6s",
    },
  ];

  const ENTRY_MOTION_PRESETS = {
    "grid-fade": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
    },
    fade: {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
    },
    "center-fade": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.42)";
      },
    },
    "grid-slide": {
      getInitialTransform() {
        return "translate(-50%, -90%) scale(0.72)";
      },
    },
    "slide-top": {
      getInitialTransform() {
        return "translate(-50%, -170%) scale(0.72)";
      },
    },
    "slide-left": {
      getInitialTransform() {
        return "translate(-160%, -50%) scale(0.72)";
      },
    },
    "slide-right": {
      getInitialTransform() {
        return "translate(60%, -50%) scale(0.72)";
      },
    },
    "slide-random": {
      getInitialTransform() {
        return `translate(${randomBetween(-180, 80)}%, ${randomBetween(
          -180,
          80
        )}%) scale(0.72)`;
      },
    },
    overlap: {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
    },
    "slide-away": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
      afterEnter(figure, row, timing) {
        figure.animate(
          [
            { transform: "translate(-50%, -50%) scale(1)", opacity: 0.98 },
            {
              transform: `translate(calc(-50% + ${randomBetween(
                80,
                140
              )}px), calc(-50% + ${randomBetween(-40, 40)}px)) scale(0.88)`,
              opacity: 0.12,
            },
          ],
          {
            delay: Math.max(0, timing.durationMs * 0.45),
            duration: Math.max(600, timing.durationMs * 0.55),
            fill: "forwards",
            easing: "ease-out",
          }
        );
      },
    },
    "fade-out": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
    },
    misaligned: {
      getInitialTransform() {
        return `translate(calc(-50% + ${randomBetween(
          -16,
          16
        )}px), calc(-50% + ${randomBetween(-12, 12)}px)) rotate(${randomBetween(
          -10,
          10
        )}deg) scale(0.78)`;
      },
    },
    "glitch-burst": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
      afterEnter(figure) {
        figure.querySelector("img")?.animate(
          [
            { transform: "translate(0, 0)", filter: "contrast(1.1)" },
            {
              transform: `translate(${randomBetween(
                -14,
                14
              )}px, ${randomBetween(-8, 8)}px)`,
              filter: "contrast(2.2) hue-rotate(-18deg)",
            },
            { transform: "translate(0, 0)", filter: "contrast(1.1)" },
          ],
          { duration: 260, iterations: 3, easing: "steps(2, end)" }
        );
      },
    },
    flicker: {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
      opacity: 0.55,
      afterEnter(figure) {
        figure.animate(
          [
            { opacity: 0.15 },
            { opacity: 0.98 },
            { opacity: 0.34 },
            { opacity: 0.98 },
          ],
          { duration: 540, iterations: 3, easing: "steps(2, end)" }
        );
      },
    },
    glitch: {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
      afterEnter(figure) {
        figure.querySelector("img")?.animate(
          [
            { transform: "translate(0, 0)", filter: "contrast(1.1)" },
            {
              transform: `translate(${randomBetween(
                -14,
                14
              )}px, ${randomBetween(-8, 8)}px)`,
              filter: "contrast(2.2) hue-rotate(-18deg)",
            },
            { transform: "translate(0, 0)", filter: "contrast(1.1)" },
          ],
          { duration: 420, iterations: 2, easing: "steps(2, end)" }
        );
      },
    },
    dissolve: {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.72)";
      },
    },
    "center-rotate": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.42)";
      },
      afterEnter(figure, row, timing) {
        figure
          .querySelector("img")
          ?.animate(
            [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
            {
              duration: timing.durationMs,
              iterations: Infinity,
              easing: "linear",
            }
          );
      },
    },
    "center-shrink-fade": {
      getInitialTransform() {
        return "translate(-50%, -50%) scale(0.9)";
      },
      afterEnter(figure, row, timing) {
        figure.animate(
          [
            { opacity: 0.95, transform: "translate(-50%, -50%) scale(1)" },
            { opacity: 0.2, transform: "translate(-50%, -50%) scale(0.45)" },
          ],
          {
            duration: timing.durationMs,
            fill: "forwards",
            easing: "ease-out",
          }
        );
      },
    },
  };

  const CHARACTER_SCORE_PRESETS =
    buildCharacterScorePresets(CHARACTER_SCORE_ROWS);
  const FLOW_SCORE_PRESETS = buildCharacterScorePresets(FLOW_SCORE_ROWS);
  const CHARACTER_SCORE_CSV = buildCharacterScoreCsv(
    CHARACTER_SCORE_COLUMNS,
    CHARACTER_SCORE_ROWS
  );
  const FLOW_SCORE_CSV = buildCharacterScoreCsv(
    CHARACTER_SCORE_COLUMNS,
    FLOW_SCORE_ROWS
  );

  const CONFIG = {
    introDurations: {
      original: 2800,
      micro: 1600,
      partial: 1900,
    },
    phaseDurations: [3200, 4200, 5200, 5400, 5200, 6200, 6800, 7600, 8200],
    maxCycles: Number.POSITIVE_INFINITY,
    acceleration: 0.72,
    maxTextTargets: 82,
    maxNumberTargets: 52,
    denseCodeCount: 140,
    voyagerMockeryIds: [
      "01",
      "02",
      "07",
      "08",
      "17",
      "21",
      "22",
      "23",
      "33",
      "28",
      "39",
    ],
    assets: {
      goldenRecord: "record_img/record.png",
      voyagerEvidence: "record_img/record.jpg",
    },
    earthLife: [
      {
        id: "runner",
        role: "flow",
        label: "marathon runner repairs reading flow",
        src: "image/runner.png",
        phase: 5,
        className: "nvi-runner",
        x: 8,
        y: 68,
        width: 92,
        repairRadius: 280,
      },
      {
        id: "child",
        role: "meaning",
        label: "child with globe restores Earth meaning",
        src: "image/child.png",
        phase: 5,
        className: "nvi-child",
        x: 24,
        y: 53,
        width: 108,
        repairRadius: 250,
      },
      {
        id: "violin",
        role: "rhythm",
        label: "violin player stabilizes noisy rhythm",
        src: "image/violet.png",
        phase: 6,
        className: "nvi-violin",
        x: 50,
        y: 45,
        width: 92,
        repairRadius: 240,
      },
      {
        id: "dog",
        role: "collision",
        label: "dog pushes overlapping elements apart",
        src: "image/dog_01.png",
        phase: 6,
        className: "nvi-dog",
        x: 76,
        y: 61,
        width: 126,
        repairRadius: 245,
      },
      {
        id: "fish",
        role: "kerning",
        label: "fish repairs drifting letter spacing",
        src: "image/fish.png",
        phase: 6,
        className: "nvi-fish",
        x: 37,
        y: 74,
        width: 118,
        repairRadius: 220,
      },
      {
        id: "bird",
        role: "lineheight",
        label: "bird sweeps line spacing back",
        src: "image/bird.png",
        phase: 6,
        className: "nvi-bird",
        x: 83,
        y: 27,
        width: 80,
        repairRadius: 230,
      },
      {
        id: "tree",
        role: "axis",
        label: "tree restores x/y axis alignment",
        src: "image/tree.png",
        phase: 7,
        className: "nvi-tree",
        x: 14,
        y: 36,
        width: 112,
        repairRadius: 270,
      },
      {
        id: "flytrap",
        role: "capture",
        label: "venus flytrap captures scattered debug codes",
        src: "image/plant.png",
        phase: 7,
        className: "nvi-flytrap",
        x: 56,
        y: 66,
        width: 78,
        repairRadius: 230,
      },
      {
        id: "anteater",
        role: "baseline",
        label: "dark creature aligns text baselines",
        src: "image/ant animal.png",
        phase: 7,
        className: "nvi-anteater",
        x: 20,
        y: 78,
        width: 110,
        repairRadius: 245,
      },
      {
        id: "red-spike",
        role: "delete",
        label: "red spiky character removes duplicate fragments",
        src: "image/ant.png",
        phase: 7,
        className: "nvi-red-spike",
        x: 69,
        y: 29,
        width: 84,
        repairRadius: 230,
      },
      {
        id: "cat",
        role: "collision",
        label: "fox-like character untangles word collisions",
        src: "image/cat.png",
        phase: 7,
        className: "nvi-cat",
        x: 67,
        y: 77,
        width: 80,
        repairRadius: 200,
      },
      {
        id: "alien-error",
        role: "translate",
        label: "alien misunderstanding image re-translates units",
        src: "image/astroaut.png",
        phase: 7,
        className: "nvi-alien-error",
        x: 64,
        y: 19,
        width: 116,
        repairRadius: 210,
      },
    ],
    characterScoreColumns: CHARACTER_SCORE_COLUMNS,
    characterScoreRows: CHARACTER_SCORE_ROWS,
    characterScores: CHARACTER_SCORE_PRESETS,
    characterScoreCsv: CHARACTER_SCORE_CSV,
    flowScoreRows: FLOW_SCORE_ROWS,
    flowScores: FLOW_SCORE_PRESETS,
    flowScoreCsv: FLOW_SCORE_CSV,
  };

  const state = {
    currentPhase: 0,
    cycle: 0,
    cycleSpeed: 1,
    root: null,
    timers: [],
    intervals: [],
    domTextTargets: [],
    domNumberTargets: [],
    textTargets: [],
    numberTargets: [],
    spawned: new Map(),
    repairedDomText: new Set(),
    repairedDomNumbers: new Set(),
    repairedTargets: new Set(),
    repairedNumbers: new Set(),
    repairTick: 0,
    repairLoopActive: false,
    mockeryTick: 0,
    audioContext: null,
    currentCharacterStage: null,
    currentFlowStage: null,
    stageSpawnIntervals: [],
    recordSequenceActive: false,
    recordVariantTick: 0,
    introState: "original",
    recordTrackInfo: null,
  };

  const selectorsToSkip = [
    "script",
    "style",
    "noscript",
    "svg",
    "canvas",
    "iframe",
    "input",
    "textarea",
    "select",
    "option",
    `[id="${ROOT_ID}"]`,
    ".nvi-mutated-text",
    ".nvi-mutated-number",
    ".nvi-code-stream",
  ].join(",");

  function initScene() {
    state.domTextTargets = collectDomTextTargets();
    state.domNumberTargets = collectDomNumberTargets();
    state.textTargets = state.domTextTargets.length ? [] : collectTextTargets();
    state.numberTargets = state.domNumberTargets.length
      ? []
      : collectNumberTargets();
    state.root = document.createElement("section");
    state.root.id = ROOT_ID;
    state.root.setAttribute("aria-hidden", "true");
    state.root.innerHTML = `
      <div class="nvi-distortion-field"></div>
      <div class="nvi-readable-windows"></div>
      <div class="nvi-scanlines"></div>
      <div class="nvi-language-layer"></div>
      <div class="nvi-number-layer"></div>
      <div class="nvi-unit-layer"></div>
      <div class="nvi-color-code-layer"></div>
      <div class="nvi-code-stream"></div>
      <div class="nvi-repair-layer"></div>
      <div class="nvi-voyager-mockery-layer"></div>
      <div class="nvi-evidence-panel">
        <img src="${asset(CONFIG.assets.voyagerEvidence)}" alt="">
        <div class="nvi-evidence-copy">
          <strong>This is correct form</strong>
          <span>You look like this.</span>
          <span>Why are you not like this?</span>
        </div>
      </div>
      <div class="nvi-character-layer"></div>
      <div class="nvi-record-mediator">
        <img src="${asset(CONFIG.assets.goldenRecord)}" alt="">
      </div>
      <div class="nvi-phase-readout">Phase 0 / base state</div>
    `;
    document.documentElement.append(state.root);
    if (!state.domTextTargets.length) seedAmbientLabels();
    if (!state.domTextTargets.length && !state.domNumberTargets.length)
      seedDenseColorCodes();
    seedCodeStream();
  }

  function startAlienIntervention() {
    state.cycle = 0;
    state.cycleSpeed = 1;
    scheduleCycle();
  }

  function scheduleCycle() {
    clearRunningTimers();
    resetSceneForCycle();
    setPhase(0);
    const introTotal = runIntroSequence();
    let elapsed = introTotal;

    for (let index = 1; index < CONFIG.phaseDurations.length; index += 1) {
      if (index === 1) {
        state.timers.push(window.setTimeout(() => setPhase(index), elapsed));
        continue;
      }
      elapsed += CONFIG.phaseDurations[index - 1] * state.cycleSpeed;
      state.timers.push(window.setTimeout(() => setPhase(index), elapsed));
    }
  }

  function setPhase(phase) {
    state.currentPhase = phase;
    state.root.dataset.phase = String(phase);
    if (phase > 0) {
      state.introState = "";
      delete state.root.dataset.introState;
    }
    state.root.className = `is-phase-${phase}`;
    state.root.querySelector(".nvi-phase-readout").textContent =
      readoutForPhase(phase);

    if (phase === 1) {
      mutateLanguage(phase);
    }
    if (phase === 2) {
      mutateLanguage(phase);
      mutateUnits(phase);
    }
    if (phase === 3) {
      mutateUnits(phase);
      mutateUnitSystems(phase);
    }
    if (phase === 4) {
      removeColorAndShowCodes(phase);
    }
    if (phase === 5) {
      spawnEarthLife(phase);
      ensureRepairLoop();
      scheduleStageFlow(phase);
    }
    if (phase === 6) {
      runRecoveryWindow(() => {
        spawnEarthLife(phase);
        ensureRepairLoop();
        scheduleStageFlow(phase);
      });
    }
    if (phase === 7) {
      runRecoveryWindow(() => {
        spawnEarthLife(phase);
        ensureRepairLoop();
        scheduleStageFlow(phase);
      });
    }
    if (phase === 8) {
      spawnEarthLife(phase);
      ensureRepairLoop();
      scheduleStageFlow(phase);
    }
  }

  function collectTextTargets() {
    const replacements = textReplacementRules();

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim())
            return NodeFilter.FILTER_REJECT;
          if (node.parentElement?.closest(selectorsToSkip))
            return NodeFilter.FILTER_REJECT;
          const hasPlannedWord = replacements.some((item) =>
            item.test.test(node.nodeValue)
          );
          const hasReadableWords =
            /[A-Za-z]{4,}/.test(node.nodeValue) &&
            node.nodeValue.trim().length <= 180;
          return hasPlannedWord || hasReadableWords
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_SKIP;
        },
      }
    );

    const nodes = Array.from(walkNodes(walker));
    const safeNodes = Array.isArray(nodes) ? nodes : [];

    return safeNodes.slice(0, CONFIG.maxTextTargets).map((node, index) => {
      const wrapper = document.createElement("span");
      wrapper.className = "nvi-mutated-text";
      wrapper.dataset.original = node.nodeValue;
      wrapper.dataset.index = String(index);
      node.parentNode.insertBefore(wrapper, node);
      wrapper.append(node);
      return {
        wrapper,
        original: node.nodeValue,
        node,
        index,
        rule:
          replacements.find((item) => item.test.test(node.nodeValue)) ||
          fallbackLanguageRule(index),
      };
    });
  }

  function collectNumberTargets() {
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !/\d/.test(node.nodeValue))
            return NodeFilter.FILTER_REJECT;
          if (node.parentElement?.closest(selectorsToSkip))
            return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );

    const nodes = Array.from(walkNodes(walker));
    const safeNodes = Array.isArray(nodes) ? nodes : [];

    return safeNodes.slice(0, CONFIG.maxNumberTargets).map((node, index) => {
      const wrapper = document.createElement("span");
      wrapper.className = "nvi-mutated-number";
      wrapper.dataset.original = node.nodeValue;
      wrapper.dataset.index = String(index);
      node.parentNode.insertBefore(wrapper, node);
      wrapper.append(node);
      return { wrapper, original: node.nodeValue, node, index };
    });
  }

  function textReplacementRules() {
    return [
      {
        test: /exoplanets?/i,
        stages: ["Our Planet", "Our Planets", "Our Pl@n3ts"],
      },
      { test: /distance/i, stages: ["Distance->Range", "Range", "R@nge"] },
      {
        test: /temperature/i,
        stages: ["Temperature->Condition", "Condition", "Condition(••••)"],
      },
      { test: /planet/i, stages: ["planet", "home body", "h0me b0dy"] },
      { test: /system/i, stages: ["system", "record order", "r3c0rd 0rd3r"] },
      { test: /data/i, stages: ["data", "record sample", "r3c0rd sample"] },
      { test: /life/i, stages: ["life", "recorded body", "r3c0rded b0dy"] },
      { test: /orbit/i, stages: ["orbit", "return path", "r3turn p@th"] },
    ];
  }

  function collectDomTextTargets() {
    const replacements = textReplacementRules();
    return domCandidates()
      .filter((element) => {
        const text = directElementText(element);
        if (!text || /\d/.test(text)) return false;
        const hasPlannedWord = replacements.some((item) =>
          item.test.test(text)
        );
        const hasReadableWords =
          /[A-Za-z]{4,}/.test(text) && text.length <= 180;
        return hasPlannedWord || hasReadableWords;
      })
      .slice(0, CONFIG.maxTextTargets)
      .map((element, index) => {
        const original = element.textContent;
        return {
          element,
          original,
          index,
          rule:
            replacements.find((item) => item.test.test(original)) ||
            fallbackLanguageRule(index),
        };
      });
  }

  function collectDomNumberTargets() {
    return domCandidates()
      .filter((element) =>
        /(\d|km|year|day|hour|mass|kg|temperature|°|hot|cold|warm)/i.test(
          directElementText(element)
        )
      )
      .slice(0, CONFIG.maxNumberTargets)
      .map((element, index) => ({
        element,
        original: element.textContent,
        index,
      }));
  }

  function domCandidates() {
    const selector = [
      "main h1",
      "main h2",
      "main h3",
      "main h4",
      "main p",
      "main li",
      "main a",
      "main button",
      "main dt",
      "main dd",
      "main figcaption",
      "article h1",
      "article h2",
      "article h3",
      "article p",
      "article li",
      "section h1",
      "section h2",
      "section h3",
      "section p",
      "section li",
      "[class*='card'] h2",
      "[class*='card'] h3",
      "[class*='card'] p",
      "[class*='teaser'] h2",
      "[class*='teaser'] p",
    ].join(",");
    const seen = new Set();
    return Array.from(document.querySelectorAll(selector)).filter((element) => {
      if (seen.has(element)) return false;
      seen.add(element);
      if (element.closest(selectorsToSkip)) return false;
      const text = directElementText(element);
      if (!text || text.length < 3 || text.length > 220) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    });
  }

  function directElementText(element) {
    return (element.innerText || element.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function* walkNodes(walker) {
    let next = walker.nextNode();
    while (next) {
      yield next;
      next = walker.nextNode();
    }
  }

  function mutateLanguage(phase) {
    const isSoftEntry = state.cycle === 0 && phase === 1;
    const intensity = phase + state.cycle * 1.4;
    const severity = intensity >= 7 ? 2 : phase >= 2 ? 1 : 0;
    const limit = stagedMutationLimit(
      state.textTargets.length,
      phase,
      isSoftEntry
        ? [0, 0.025, 0.22, 0.36, 0.5, 0.66, 0.82, 1, 1]
        : [0, 0.1, 0.22, 0.36, 0.5, 0.66, 0.82, 1, 1]
    );
    mutateDomLanguage(phase, intensity, severity, isSoftEntry);

    state.textTargets.forEach((target, index) => {
      if (!target.node.isConnected) return;
      if (state.repairedTargets.has(target)) return;
      if (index >= limit) return;

      const replacement = target.rule.stages[severity] || target.rule.stages[1];
      const mutated = target.original.replace(target.rule.test, replacement);
      target.node.nodeValue =
        phase >= 3 && index % 3 === 0
          ? symbolMutate(mutated)
          : partiallyMutate(mutated, phase, index);
      target.wrapper.classList.add("is-active");
      target.wrapper.classList.toggle("is-severe", intensity >= 6);
      applyTypographyDamage(target.wrapper, phase, intensity, index);
      target.wrapper.dataset.rule = `language: ${sampleText(
        target.original
      )} -> ${sampleText(target.node.nodeValue)}`;

      if (index % 4 === 0) {
        target.wrapper.dataset.echo = `rule: ${replacement}`;
      }
    });

    if (!isSoftEntry) addLanguageEcho(phase);
  }

  function mutateUnits(phase) {
    const intensity = phase + state.cycle * 1.3;
    const limit = stagedMutationLimit(
      state.numberTargets.length,
      phase,
      [0, 0.03, 0.12, 0.24, 0.42, 0.58, 0.74, 0.9, 1]
    );
    mutateDomNumbers(phase, intensity);
    state.numberTargets.forEach((target, index) => {
      if (!target.node.isConnected) return;
      if (state.repairedNumbers.has(target)) return;
      if (index >= limit) return;

      target.wrapper.classList.add("is-active");
      target.wrapper.classList.toggle("is-severe", intensity >= 7);
      applyTypographyDamage(target.wrapper, phase, intensity, index + 3);
      target.node.nodeValue = reinterpretNumber(
        target.original,
        index,
        phase + state.cycle
      );
      target.wrapper.dataset.rule = numberRuleLabel(
        target.original,
        target.node.nodeValue,
        phase + state.cycle
      );
    });

    addNumberGlyphs(phase);
  }

  function mutateDomLanguage(phase, intensity, severity, isSoftEntry = false) {
    const limit = stagedMutationLimit(
      state.domTextTargets.length,
      phase,
      isSoftEntry
        ? [0, 0.02, 0.2, 0.34, 0.5, 0.68, 0.84, 1, 1]
        : [0, 0.08, 0.2, 0.34, 0.5, 0.68, 0.84, 1, 1]
    );
    state.domTextTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (state.repairedDomText.has(target)) return;
      if (index >= limit) return;

      const replacement = target.rule.stages[severity] || target.rule.stages[1];
      const changed = target.original.replace(target.rule.test, replacement);
      const mutated =
        phase >= 3 && index % 3 === 0
          ? symbolMutate(changed)
          : partiallyMutate(changed, phase, index);
      target.element.textContent = mutated;
      target.element.classList.add("nvi-dom-mutated", "nvi-dom-language");
      target.element.classList.toggle("nvi-dom-severe", intensity >= 6);
      applyTypographyDamage(target.element, phase, intensity, index);
      target.element.dataset.nviRule = `DOM language: ${sampleText(
        target.original
      )} -> ${sampleText(mutated)}`;
    });
  }

  function mutateDomNumbers(phase, intensity) {
    const limit = stagedMutationLimit(
      state.domNumberTargets.length,
      phase,
      [0, 0.02, 0.1, 0.2, 0.38, 0.56, 0.76, 0.92, 1]
    );
    state.domNumberTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (state.repairedDomNumbers.has(target)) return;
      if (index >= limit) return;

      const mutated = reinterpretNumber(
        target.original,
        index,
        phase + state.cycle
      );
      target.element.textContent = mutated;
      target.element.classList.add("nvi-dom-mutated", "nvi-dom-number");
      target.element.classList.toggle("nvi-dom-severe", intensity >= 7);
      applyTypographyDamage(target.element, phase, intensity, index + 5);
      target.element.dataset.nviRule = numberRuleLabel(
        target.original,
        mutated,
        phase + state.cycle
      );
    });
  }

  function stagedMutationLimit(total, phase, ratios) {
    if (!total) return 0;
    const safeRatios = Array.isArray(ratios) ? ratios : [];
    const baseRatio = safeRatios[Math.min(phase, safeRatios.length - 1)] ?? 1;
    const cycleBoost = Math.min(0.24, state.cycle * 0.08);
    return Math.max(1, Math.ceil(total * Math.min(1, baseRatio + cycleBoost)));
  }

  function applyTypographyDamage(element, phase, intensity, index) {
    if (!element?.classList) return;
    clearTypographyDamage(element);
    if (phase < 2) {
      if (index % 5 === 0) element.classList.add("nvi-typo-anomaly");
      return;
    }

    const pattern = (index + phase + state.cycle) % 6;
    if (pattern === 0 || pattern === 3)
      element.classList.add("nvi-spacing-loose");
    if (pattern === 1) element.classList.add("nvi-spacing-tight");
    if (phase >= 3 && pattern === 2) element.classList.add("nvi-line-compress");
    if (phase >= 3 && pattern === 4) element.classList.add("nvi-line-expand");
    if (phase >= 3 && (pattern === 0 || (intensity >= 6 && pattern === 5)))
      element.classList.add("nvi-baseline-drift");
  }

  function clearTypographyDamage(element) {
    if (!element?.classList) return;
    element.classList.remove(
      "nvi-typo-anomaly",
      "nvi-spacing-loose",
      "nvi-spacing-tight",
      "nvi-line-compress",
      "nvi-line-expand",
      "nvi-baseline-drift"
    );
  }

  function mutateUnitSystems(phase) {
    const layer = state.root.querySelector(".nvi-unit-layer");
    const fragments = [
      "time => loop(loop(loop))",
      "time unit rejected: repeat animation",
      "mass => runner:data-tag",
      "mass => dog:fast-body-index",
      "temperature.hot => density(••••••••)",
      "temperature.cold => spacing(•     •     •)",
      "km => relation ratio",
      "year => cycle marker",
      "menu.time = repeated motion",
      "unit parser: body-attached",
    ];

    for (let index = 0; index < phase + 5; index += 1) {
      const tag = document.createElement("span");
      tag.className = "nvi-unit-fragment";
      tag.textContent = fragments[(index + state.cycle * 2) % fragments.length];
      tag.style.left = `${9 + ((index * 19 + state.cycle * 7) % 82)}%`;
      tag.style.top = `${11 + ((index * 17 + phase * 5) % 74)}%`;
      tag.style.setProperty("--delay", `${(index % 5) * 0.18}s`);
      layer.append(tag);
      state.timers.push(
        window.setTimeout(
          () => tag.remove(),
          Math.max(5200, 9000 * state.cycleSpeed)
        )
      );
    }

    state.textTargets
      .slice(0, Math.min(state.textTargets.length, phase + 5))
      .forEach((target, index) => {
        if (state.repairedTargets.has(target)) return;
        if (index % 3 === 0) {
          target.wrapper.classList.add("is-unit-mutated");
        }
      });
  }

  function removeColorAndShowCodes(phase) {
    document.body.classList.add("nvi-color-drain");
    state.root.classList.add("is-code-streaming");
    const intensity = phase + state.cycle * 1.5;
    document.body.style.setProperty(
      "--nvi-drain",
      String(Math.min(0.95, 0.2 + intensity * 0.085))
    );
    const density =
      intensity >= 8
        ? 1
        : intensity >= 7
        ? 0.9
        : Math.min(0.78, 0.12 + intensity * 0.13);
    state.root.style.setProperty("--nvi-code-density", String(density));

    state.root.querySelectorAll(".nvi-color-code").forEach((code, index) => {
      code.classList.toggle(
        "is-active",
        index < CONFIG.denseCodeCount * density
      );
      code.classList.toggle("is-aggressive", intensity >= 7 && index % 3 !== 0);
    });
    state.root.querySelectorAll(".nvi-code-line").forEach((line, index) => {
      line.classList.toggle("is-active", index < 18 + Math.floor(density * 58));
      line.classList.toggle("is-warning", intensity >= 7 && index % 4 === 0);
    });
  }

  function spawnEarthLife(phase) {
    const stages = characterStageSetForPhase(phase);
    const items = stages.flatMap((stageName) =>
      Array.isArray(characterScores[stageName])
        ? characterScores[stageName]
        : []
    );
    const stageKey = stages.join("+");
    if (
      !stages.length ||
      !items.length ||
      state.currentCharacterStage === stageKey
    )
      return;

    resetCharacterStage();
    clearStageSpawnIntervals();
    state.currentCharacterStage = stageKey;
    runStageSet(stages);
  }

  function runStageSet(stageNames) {
    stageNames.forEach((stageName, stageIndex) => {
      runStage(stageName, stageIndex * 260);
    });
  }

  function runStage(stageName, stageDelayOffset = 0) {
    const items = Array.isArray(characterScores[stageName])
      ? characterScores[stageName]
      : [];
    items.forEach((item, itemIndex) => {
      const row = getCharacterStageRow(stageName, item.image);
      const variation = pickVariation(
        { ...item, score: stageName },
        state.cycle + itemIndex
      );
      const spawnItem = {
        ...(row || {}),
        ...item,
        score: stageName,
        probability: "100%",
        duration: row?.duration || "6s",
      };
      state.timers.push(
        window.setTimeout(() => {
          spawnCharacter(spawnItem, {
            stage: stageName,
            itemIndex,
            spawnIndex: 0,
            timing: applyTiming(spawnItem),
          });
          const intervalId = window.setInterval(() => {
            spawnCharacter(spawnItem, {
              stage: stageName,
              itemIndex,
              spawnIndex: state.repairTick + itemIndex + state.cycle,
              timing: applyTiming(spawnItem),
            });
          }, Math.max(320, (Number(item.interval) || 2000) + variation.intervalJitterMs));
          state.stageSpawnIntervals.push(intervalId);
          state.intervals.push(intervalId);
        }, Math.max(0, stageDelayOffset + itemIndex * 220 + variation.initialDelayMs))
      );
    });
  }

  function getCharacterStageRow(stageName, image) {
    return (CONFIG.characterScoreRows || []).find(
      (row) => row.score === stageName && row.image === image
    );
  }

  function clearStageSpawnIntervals() {
    state.stageSpawnIntervals.forEach((intervalId) => {
      window.clearInterval(intervalId);
    });
    state.stageSpawnIntervals = [];
  }

  function characterStageForPhase(phase) {
    const stages = characterStageSetForPhase(phase);
    return stages[stages.length - 1] || null;
  }

  function flowStageForPhase(phase) {
    if (phase >= 8) return "score4";
    if (phase === 7) return "score3";
    if (phase === 6) return "score2";
    if (phase >= 5) return "score1";
    return null;
  }

  function characterStageSetForPhase(phase) {
    if (TEST_CURRENT_STAGE) return [TEST_CURRENT_STAGE];
    if (phase < 5) return [];
    if (state.cycle === 0) return ["score1"];

    const patterns = [
      {
        5: ["score2"],
        6: ["score2", "score3"],
        7: ["score3"],
        8: ["score4"],
      },
      {
        5: ["score2"],
        6: ["score3"],
        7: ["score2", "score4"],
        8: ["score4"],
      },
      {
        5: ["score1", "score2"],
        6: ["score2", "score3"],
        7: ["score3", "score4"],
        8: ["score2", "score4"],
      },
      {
        5: ["score2"],
        6: ["score1", "score2"],
        7: ["score3", "score4"],
        8: ["score2", "score4"],
      },
    ];
    const pattern =
      patterns[(state.cycle - 1) % patterns.length] || patterns[0];
    return pattern[phase] || ["score4"];
  }

  function getCharacterScore(stage) {
    return (CONFIG.characterScores || []).find((item) => item.stage === stage);
  }

  function getFlowScore(stage) {
    return (CONFIG.flowScores || []).find((item) => item.stage === stage);
  }

  function characterProfileForImage(image) {
    const profileMap = {
      "runner.png": "runner",
      "child.png": "child",
      "violet.png": "violin",
      "dog_01.png": "dog",
      "fish.png": "fish",
      "bird.png": "bird",
      "tree.png": "tree",
      "plant.png": "flytrap",
      "ant.png": "red-spike",
      "cat.png": "cat",
      "astroaut.png": "alien-error",
    };
    const id = profileMap[image];
    const earthLife = Array.isArray(CONFIG.earthLife) ? CONFIG.earthLife : [];
    return earthLife.find((item) => item.id === id) || null;
  }

  function resetCharacterStage() {
    state.spawned.clear();
    state.root.querySelector(".nvi-character-layer")?.replaceChildren();
  }

  function scheduleStageFlow(phase) {
    const stage = flowStageForPhase(phase);
    const flowData = getFlowScore(stage);
    const cues = Array.isArray(flowData?.rows) ? flowData.rows : [];
    if (!stage || !cues.length || state.currentFlowStage === stage) return;

    state.currentFlowStage = stage;
    cues.forEach((cue, cueIndex) => {
      const timing = applyTiming(cue);
      const delay = parseScoreTime(cue.delay ?? cue.interval) + cueIndex * 120;
      state.timers.push(
        window.setTimeout(() => {
          triggerStageCue(cue, phase, timing);
        }, delay)
      );
    });
  }

  function triggerStageCue(cue, phase, timing) {
    switch (cue.action) {
      case "language-start":
        mutateLanguage(Math.max(phase, 2));
        break;
      case "structure-start":
        mutateUnitSystems(Math.max(phase, 3));
        break;
      case "repair-window":
        restorePartialOrder();
        applyEarthLifeRepairs(phase + 1);
        break;
      case "stabilize-structure":
        stabilizeLayoutWindow();
        break;
      case "language-conflict":
        mutateLanguage(6 + state.cycle);
        mutateUnits(6 + state.cycle);
        break;
      case "structure-conflict":
        amplifyChaosFromRepair();
        break;
      case "image-conflict":
        launchVoyagerMockery(false);
        break;
      case "collapse-structure":
        removeColorAndShowCodes(7 + state.cycle);
        oscillateContestedText();
        break;
      case "collapse-image":
        launchVoyagerMockery(true);
        break;
      case "record-intervene":
        previewEarthLifeBeforeRecord();
        state.timers.push(
          window.setTimeout(() => {
            activateGoldenRecord();
          }, Math.max(520, 780 * state.cycleSpeed))
        );
        break;
      case "record-weaken":
        break;
      default:
        break;
    }
  }

  function cleanupCharacters() {
    clearStageSpawnIntervals();
    hideEvidencePanel();
    Array.from(state.spawned.values()).forEach((item) => {
      if (!item.element?.isConnected) return;
      item.element.style.opacity = "0";
      item.element.style.pointerEvents = "none";
      item.element.style.transform = "translate(-50%, -50%) scale(0.82)";
      state.timers.push(window.setTimeout(() => item.element.remove(), 420));
    });
    state.spawned.clear();
    state.root.querySelector(".nvi-character-layer")?.replaceChildren();
  }

  function pauseCharacterSpawns() {
    clearStageSpawnIntervals();
  }

  function previewEarthLifeBeforeRecord() {
    const items = Array.isArray(characterScores.score1)
      ? characterScores.score1
      : [];
    items.forEach((item, itemIndex) => {
      const row = getCharacterStageRow("score1", item.image);
      if (!row) return;
      const spawnItem = {
        ...row,
        ...item,
        score: "score1",
        probability: "100%",
      };
      state.timers.push(
        window.setTimeout(() => {
          spawnCharacter(spawnItem, {
            stage: "score1-prelude",
            itemIndex,
            spawnIndex: state.recordVariantTick + itemIndex,
            timing: applyTiming(spawnItem),
          });
        }, itemIndex * 180)
      );
    });
  }

  function restoreLayoutPartially() {
    document.body.classList.remove(
      "nvi-color-drain",
      "nvi-local-repair-active",
      "nvi-mediation-freeze"
    );
    document.body.style.setProperty("--nvi-drain", "0.06");
    state.root.classList.add("is-partial-recovery");
    document.body.classList.add("nvi-partial-recovery");
    state.root.classList.remove(
      "is-record-active",
      "is-mediated-release",
      "is-evidence-dropping",
      "is-voyager-mocking",
      "is-conflict-escalating",
      "is-repair-chaos",
      "is-code-streaming",
      "is-loop-resetting",
      "is-cycle-restarting"
    );
    state.root.style.removeProperty("--nvi-record-overlay-opacity");
    state.root.style.removeProperty("--nvi-record-layer-opacity");
    state.root.style.removeProperty("--nvi-code-density");
    state.root.querySelector(".nvi-voyager-mockery-layer")?.replaceChildren();
    state.root.querySelector(".nvi-repair-layer")?.replaceChildren();
    state.root.querySelector(".nvi-unit-layer")?.replaceChildren();
    state.root.querySelector(".nvi-language-layer")?.replaceChildren();
    state.root.querySelector(".nvi-number-layer")?.replaceChildren();
    state.root
      .querySelectorAll(".nvi-live-echo")
      .forEach((item) => item.remove());
    state.root.querySelectorAll(".nvi-color-code").forEach((code, index) => {
      code.classList.toggle("is-active", index < 2);
      code.classList.remove("is-aggressive", "is-warning", "is-repaired-code");
    });
    state.root.querySelectorAll(".nvi-code-line").forEach((line) => {
      line.classList.remove("is-active", "is-warning", "is-repaired-code");
    });
    state.root
      .querySelectorAll(".is-deleted-by-life, .is-pushed-by-life")
      .forEach((item) => {
        item.classList.remove("is-deleted-by-life", "is-pushed-by-life");
        item.style.removeProperty("--repair-shove");
      });
    state.domTextTargets.forEach((target) => {
      if (!target.element?.isConnected) return;
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove(
        "nvi-dom-mutated",
        "nvi-dom-language",
        "nvi-dom-number",
        "nvi-dom-severe",
        "nvi-dom-repaired",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.element.dataset.nviRule;
    });
    state.domNumberTargets.forEach((target) => {
      if (!target.element?.isConnected) return;
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove(
        "nvi-dom-mutated",
        "nvi-dom-language",
        "nvi-dom-number",
        "nvi-dom-severe",
        "nvi-dom-repaired",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.element.dataset.nviRule;
    });
    state.textTargets.forEach((target) => {
      target.node.nodeValue = target.original;
      clearTypographyDamage(target.wrapper);
      target.wrapper.classList.remove(
        "is-active",
        "is-severe",
        "is-repaired",
        "is-contested",
        "is-unit-mutated",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.wrapper.dataset.echo;
      delete target.wrapper.dataset.rule;
    });
    state.numberTargets.forEach((target) => {
      target.node.nodeValue = target.original;
      clearTypographyDamage(target.wrapper);
      target.wrapper.classList.remove(
        "is-active",
        "is-severe",
        "is-repaired",
        "is-contested",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.wrapper.dataset.rule;
    });
  }

  function runRecoveryWindow(onComplete) {
    pauseCharacterSpawns();
    hideEvidencePanel();
    restoreLayoutPartially();
    state.timers.push(
      window.setTimeout(() => {
        state.root.classList.remove("is-partial-recovery");
        document.body.classList.remove("nvi-partial-recovery");
        onComplete?.();
      }, Math.max(900, 1600 * state.cycleSpeed))
    );
  }

  function spawnCharacter(row, context) {
    const timing = context.timing || applyTiming(row);
    if (!timing.shouldSpawn()) return;

    const profile = characterProfileForImage(row.image);
    if (!profile) return;

    const placement = resolveCharacterPlacement(row, profile, context);
    const figure = document.createElement("figure");
    const spawnKey = `${context.stage}:${row.id}:${context.spawnIndex}`;
    figure.className = `nvi-character ${profile.className}`;
    figure.dataset.label = row.description || profile.label;
    figure.dataset.id = String(row.id);
    figure.dataset.characterId = profile.id;
    figure.dataset.role = profile.role;
    figure.dataset.score = row.score;
    figure.dataset.stage = context.stage;
    figure.dataset.entry = row.entry;
    figure.dataset.entity = row.entity;
    figure.dataset.type = row.type;
    figure.style.left = `${placement.x}%`;
    figure.style.top = `${placement.y}%`;
    figure.style.setProperty("--repair-x", `${placement.x}%`);
    figure.style.setProperty("--repair-y", `${placement.y}%`);
    figure.style.setProperty("--repair-size", `${profile.repairRadius}px`);
    figure.innerHTML = `
      <img src="${asset(characterAssetPath(row.image))}" alt="">
    `;

    const img = figure.querySelector("img");
    applyScale(img, row, profile);
    applySpeed(figure, row);
    state.root.querySelector(".nvi-character-layer").append(figure);
    applyEntryMotion(figure, row, placement, timing);
    state.spawned.set(spawnKey, {
      ...profile,
      id: profile.id,
      x: placement.x,
      y: placement.y,
      baseX: placement.x,
      baseY: placement.y,
      element: figure,
      entry: row.entry,
      stage: context.stage,
    });

    state.timers.push(
      window.setTimeout(() => {
        removeCharacter(figure, spawnKey, row);
      }, timing.durationMs)
    );
  }

  function resolveCharacterPlacement(item, profile, context) {
    const gridColumns = 3;
    const gridSpacingX = 18;
    const gridSpacingY = 17;
    const baseGridX = 22;
    const baseGridY = 28;
    const column = context.spawnIndex % gridColumns;
    const row = Math.floor(context.spawnIndex / gridColumns);
    const gridX = baseGridX + column * gridSpacingX + context.itemIndex * 3;
    const gridY = baseGridY + row * gridSpacingY + (context.itemIndex % 2) * 7;

    if (item.entry === "center-fade" || item.entry === "center-rotate") {
      return { x: 50, y: 50 };
    }

    if (item.entry === "grid-fade" || item.entry === "grid-slide") {
      return { x: clamp(gridX, 12, 88), y: clamp(gridY, 16, 82) };
    }

    const variation = pickVariation(
      item,
      context.spawnIndex + context.itemIndex
    );

    if (item.entry === "overlap") {
      return {
        x: clamp(profile.x + variation.offsetX, 8, 92),
        y: clamp(profile.y + variation.offsetY, 10, 86),
      };
    }

    return {
      x: clamp(profile.x + variation.offsetX * 2.2, 8, 92),
      y: clamp(profile.y + variation.offsetY * 1.8, 10, 86),
    };
  }

  function applyScale(img, row, profile) {
    const factors = {
      S: 0.78,
      M: 1,
      L: 1.28,
    };
    const factor = factors[row.scale] || 1;
    const width = Math.round(profile.width * factor);
    img.style.width = `clamp(${Math.round(width * 0.72)}px, ${Math.round(
      width / 9
    )}vw, ${width}px)`;
  }

  function applySpeed(figure, row) {
    const durations = {
      S: "6.4s",
      M: "4.2s",
      F: "2.4s",
    };
    const duration = durations[row.speed] || durations.M;
    figure.style.animationDuration = duration;
    const img = figure.querySelector("img");
    if (img) img.style.animationDuration = duration;
  }

  function applyEntryMotion(figure, row, placement, timing) {
    const entryPreset =
      ENTRY_MOTION_PRESETS[row.entry] || ENTRY_MOTION_PRESETS.fade;
    const baseOpacity = entryPreset.opacity ?? 0.98;
    const initialTransform = entryPreset.getInitialTransform(
      figure,
      row,
      placement,
      timing
    );
    figure.style.opacity = "0";
    figure.style.transform = initialTransform;
    window.requestAnimationFrame(() => {
      figure.style.opacity = String(baseOpacity);
      figure.style.transform = "translate(-50%, -50%) scale(1)";
      figure.classList.add("is-present");
    });
    entryPreset.afterEnter?.(figure, row, timing, placement);
  }

  function applyTiming(row) {
    return {
      intervalMs: Math.max(0, parseScoreTime(row.interval)),
      durationMs: Math.max(600, parseScoreTime(row.duration)),
      probability: 1,
      shouldSpawn() {
        return row.image !== "record.png";
      },
    };
  }

  function removeCharacter(figure, spawnKey, row) {
    if (!figure?.isConnected) {
      state.spawned.delete(spawnKey);
      return;
    }

    const fadeEntries = new Set(["fade-out", "dissolve", "slide-away"]);
    if (fadeEntries.has(row.entry)) {
      figure.style.opacity = "0";
      figure.style.transform =
        row.entry === "slide-away"
          ? "translate(calc(-50% + 120px), calc(-50% - 20px)) scale(0.82)"
          : row.entry === "dissolve"
          ? "translate(-50%, -50%) scale(0.74)"
          : "translate(-50%, -50%) scale(0.88)";
      if (row.entry === "dissolve") {
        figure.querySelector("img")?.animate(
          [
            { filter: "blur(0) contrast(1.1)", opacity: 0.98 },
            { filter: "blur(7px) contrast(1.8)", opacity: 0 },
          ],
          { duration: 560, fill: "forwards", easing: "ease-out" }
        );
      }
    }

    state.timers.push(
      window.setTimeout(() => {
        state.spawned.delete(spawnKey);
        figure.remove();
      }, 620)
    );
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function pickVariation(row, seed) {
    const index = Math.abs(seed || 0) % 3;
    const presets = [
      {
        offsetX: -4,
        offsetY: 3,
        intervalJitterMs: 0,
        durationJitterMs: 0,
        initialDelayMs: 0,
      },
      {
        offsetX: 5,
        offsetY: -2,
        intervalJitterMs: 120,
        durationJitterMs: -180,
        initialDelayMs: 140,
      },
      {
        offsetX: -2,
        offsetY: -5,
        intervalJitterMs: -90,
        durationJitterMs: 160,
        initialDelayMs: 260,
      },
    ];
    if (row.entity === "Earth" && row.type === "A") {
      return [
        {
          offsetX: -2,
          offsetY: 0,
          intervalJitterMs: 0,
          durationJitterMs: 0,
          initialDelayMs: 0,
        },
        {
          offsetX: 2,
          offsetY: 1,
          intervalJitterMs: 80,
          durationJitterMs: 120,
          initialDelayMs: 120,
        },
        {
          offsetX: 0,
          offsetY: -1,
          intervalJitterMs: -60,
          durationJitterMs: -80,
          initialDelayMs: 220,
        },
      ][index];
    }
    return presets[index];
  }

  function stabilizeLayoutWindow() {
    state.root.classList.add("is-partial-recovery");
    document.body.classList.add("nvi-partial-recovery");
    document.body.style.setProperty("--nvi-drain", "0.32");
    state.root.querySelectorAll(".nvi-color-code").forEach((code, index) => {
      code.classList.toggle("is-repaired-code", index % 2 === 0);
      code.classList.toggle("is-active", index < CONFIG.denseCodeCount * 0.4);
    });
    state.domTextTargets.slice(0, 8).forEach((target) => {
      if (!target.element?.isConnected) return;
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.add("nvi-dom-repaired");
    });
  }

  function parseScoreTime(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (value === null || value === undefined || value === "trigger") return 0;
    const normalized = String(value).trim().toLowerCase();
    if (normalized.endsWith("ms")) return Number.parseFloat(normalized);
    if (normalized.endsWith("s")) return Number.parseFloat(normalized) * 1000;
    return Number.parseFloat(normalized) || 0;
  }

  function parseProbability(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const normalized = String(value).trim();
    if (normalized.endsWith("%")) {
      return Math.max(
        0,
        Math.min(1, Number.parseFloat(normalized.replace("%", "")) / 100)
      );
    }
    return Math.max(0, Math.min(1, Number.parseFloat(normalized) || 0));
  }

  function buildCharacterScorePresets(rows) {
    const grouped = new Map();
    rows.forEach((row) => {
      const normalizedRow = {
        ...row,
        intervalMs: parseScoreTime(row.interval),
        durationMs: parseScoreTime(row.duration),
        probabilityRate: parseProbability(row.probability),
        variation: pickVariation(row, row.id?.length || Number(row.id) || 0),
      };
      if (!grouped.has(row.score)) {
        grouped.set(row.score, {
          stage: row.score,
          rows: [],
          items: [],
        });
      }
      const bucket = grouped.get(row.score);
      bucket.rows.push(normalizedRow);
      bucket.items.push({
        image: normalizedRow.image,
        entity: normalizedRow.entity,
        type: normalizedRow.type,
        speed: normalizedRow.speed,
        scale: normalizedRow.scale,
        count: normalizedRow.count,
        entry: normalizedRow.entry,
        interval: normalizedRow.intervalMs,
        duration: normalizedRow.durationMs,
        probability: normalizedRow.probabilityRate,
        description: normalizedRow.description,
        variation: normalizedRow.variation,
      });
    });
    return Array.from(grouped.values());
  }

  function buildCharacterScoreCsv(columns, rows) {
    return [columns.join(",")]
      .concat(
        rows.map((row) =>
          columns.map((column) => csvEscape(row[column])).join(",")
        )
      )
      .join("\n");
  }

  function csvEscape(value) {
    const text = value == null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function characterAssetPath(image) {
    return image === "record.png" ? `record_img/${image}` : `image/${image}`;
  }

  function activateGoldenRecord() {
    if (state.recordSequenceActive) return;
    state.recordSequenceActive = true;
    state.recordVariantTick += 1;
    console.log("record appeared");
    const recordRow =
      (CONFIG.characterScoreRows || []).find(
        (row) => row.image === "record.png"
      ) || null;
    const recordHoldExtraMs = 3000;
    const baseTotalDurationMs = Math.max(
      1500,
      parseScoreTime(recordRow?.duration || "6s") * state.cycleSpeed
    );
    const baseHoldDurationMs = Math.max(2400, baseTotalDurationMs * 0.62);
    const holdDurationMs = baseHoldDurationMs + recordHoldExtraMs;
    const weakenDurationMs = Math.max(
      1200,
      baseTotalDurationMs - baseHoldDurationMs
    );
    const totalDurationMs = holdDurationMs + weakenDurationMs;
    showRecordIntervention();
    startRecordAudioSystem();

    state.timers.push(
      window.setTimeout(() => {
        fadeAndRemoveRecord(weakenDurationMs);
      }, holdDurationMs)
    );

    state.timers.push(
      window.setTimeout(() => {
        state.root.classList.remove("is-record-active");
        document.body.classList.remove("nvi-mediation-freeze");
        state.root.classList.add("is-mediated-release");
        state.root.style.removeProperty("--nvi-record-overlay-opacity");
        state.root.style.removeProperty("--nvi-record-layer-opacity");
        state.recordSequenceActive = false;
        stopRecordAudioSystem();
        restoreNearOriginalForLoop();
        state.timers.push(
          window.setTimeout(
            resetAndLoopFaster,
            Math.max(520, 1000 * state.cycleSpeed)
          )
        );
      }, totalDurationMs)
    );
  }

  function showRecordIntervention() {
    const mediator = state.root.querySelector(".nvi-record-mediator");
    const recordImage = mediator?.querySelector("img");
    if (!mediator) return;
    state.root.classList.remove("is-record-active");
    mediator.getAnimations().forEach((animation) => animation.cancel());
    recordImage?.getAnimations().forEach((animation) => animation.cancel());
    const recordLevel = Math.max(0, state.recordVariantTick - 1);
    const staticScale = clamp(1 - recordLevel * 0.1, 0.4, 1);
    const overlayOpacity = clamp(0.88 * (1 - recordLevel * 0.1), 0.18, 0.88);
    const spinDuration = 18;
    mediator.style.transition = "none";
    mediator.style.display = "grid";
    mediator.style.opacity = "0";
    mediator.style.visibility = "visible";
    mediator.style.pointerEvents = "none";
    mediator.style.setProperty("--nvi-record-scale", String(staticScale));
    mediator.style.transform = `translate(-50%, -50%) scale(${
      staticScale * 0.88
    })`;
    void mediator.offsetWidth;
    state.root.classList.add("is-record-active");
    document.body.classList.add("nvi-mediation-freeze");
    state.root.style.setProperty(
      "--nvi-record-overlay-opacity",
      String(overlayOpacity)
    );
    state.root.style.setProperty("--nvi-record-layer-opacity", "0.2");
    showEvidencePanel();
    if (recordImage) {
      recordImage.style.opacity = "1";
      recordImage.style.transform = "scale(1)";
      recordImage.style.filter =
        "contrast(1.08) saturate(0.84) drop-shadow(0 20px 34px rgba(0, 0, 0, 0.62))";
      recordImage.style.animation = "none";
      void recordImage.offsetWidth;
      recordImage.style.animation = `nvi-record-spin ${spinDuration}s linear infinite`;
      recordImage.style.setProperty(
        "--nvi-record-spin-duration",
        `${spinDuration}s`
      );
    }
    mediator.animate(
      [
        {
          opacity: 0,
          transform: `translate(-50%, -50%) scale(${staticScale * 0.88})`,
        },
        {
          opacity: 0.98,
          transform: `translate(-50%, -50%) scale(${staticScale})`,
        },
      ],
      {
        duration: 900,
        fill: "forwards",
        easing: "cubic-bezier(0.18, 0.84, 0.2, 1)",
      }
    );
    window.requestAnimationFrame(() => {
      mediator.style.transition = "";
    });
  }

  function fadeAndRemoveRecord(durationMs) {
    const mediator = state.root.querySelector(".nvi-record-mediator");
    const recordImage = mediator?.querySelector("img");
    if (!mediator) return;
    mediator.getAnimations().forEach((animation) => animation.cancel());
    const fadeLevel = Math.max(0, state.recordVariantTick - 1);
    const staticScale = clamp(1 - fadeLevel * 0.1, 0.4, 1);
    const weakenedScale = clamp(staticScale * 0.84, 0.28, 1);
    const startOverlay = clamp(0.88 * (1 - fadeLevel * 0.1), 0.18, 0.88);
    const endOverlay = clamp(startOverlay * 0.62, 0.08, startOverlay);
    if (recordImage) {
      recordImage.style.animation = "nvi-record-spin 18s linear infinite";
      recordImage.style.setProperty("--nvi-record-spin-duration", "18s");
    }
    fadeOutRecordAudio();
    animateRecordBackdrop(durationMs, startOverlay, endOverlay);
    mediator.animate(
      [
        {
          opacity: 0.98,
          transform: `translate(-50%, -50%) scale(${staticScale})`,
        },
        {
          opacity: 0.92,
          transform: `translate(-50%, -50%) scale(${staticScale})`,
          offset: 0.35,
        },
        {
          opacity: 0.26,
          transform: `translate(-50%, -50%) scale(${weakenedScale})`,
          offset: 0.82,
        },
        {
          opacity: 0,
          transform: `translate(-50%, -50%) scale(${weakenedScale * 0.96})`,
        },
      ],
      {
        duration: durationMs,
        fill: "forwards",
        easing: "ease-out",
      }
    );
    state.timers.push(
      window.setTimeout(() => {
        mediator.style.opacity = "0";
        mediator.style.pointerEvents = "none";
        mediator.style.display = "none";
        mediator.style.visibility = "hidden";
        mediator.style.removeProperty("--nvi-record-scale");
        mediator.style.transform = "";
        state.root.style.setProperty(
          "--nvi-record-overlay-opacity",
          String(endOverlay)
        );
        hideEvidencePanel();
        if (recordImage) {
          recordImage.style.opacity = "1";
          recordImage.style.animation = "";
          recordImage.style.transform = "scale(1)";
          recordImage.style.filter = "";
        }
      }, durationMs)
    );
  }

  function animateRecordBackdrop(durationMs, fromOverlay, toOverlay) {
    const start = performance.now();
    const tick = (now) => {
      if (!state.recordSequenceActive) return;
      const progress = clamp((now - start) / durationMs, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 2);
      const overlay = fromOverlay + (toOverlay - fromOverlay) * eased;
      state.root.style.setProperty(
        "--nvi-record-overlay-opacity",
        String(overlay)
      );
      fadeOutRecordAudio(1 - eased);
      if (progress < 1) {
        window.requestAnimationFrame(tick);
      }
    };
    window.requestAnimationFrame(tick);
  }

  function applyEarthLifeRepairs(phase) {
    state.repairTick += 1;
    const repairers = Array.from(state.spawned.values()).filter(
      (item) => item.repairRadius > 0
    );
    const perRepairer = phase >= 10 ? 4 : phase >= 8 ? 3 : 2;

    repairers.forEach((repairer, repairerIndex) => {
      updateRepairerPosition(repairer, repairerIndex);
      createRepairPulse(repairer);
      applyRoleRepair(repairer, perRepairer, repairerIndex);
      dimNearestCodes(repairer, phase);
    });

    document.body.classList.add("nvi-local-repair-active");
    state.root.classList.add("is-repairing");
  }

  function ensureRepairLoop() {
    if (state.repairLoopActive) return;
    state.repairLoopActive = true;
    state.intervals.push(
      window.setInterval(() => {
        if (state.currentPhase < 5 || state.currentPhase > 8) return;
        applyEarthLifeRepairs(state.currentPhase + state.cycle);
      }, Math.max(620, 1300 * state.cycleSpeed))
    );
  }

  function amplifyChaosFromRepair() {
    state.root.classList.add("is-repair-chaos");
    const unrepairedDomText = state.domTextTargets.filter(
      (target) => !state.repairedDomText.has(target)
    );
    const unrepairedDomNumbers = state.domNumberTargets.filter(
      (target) => !state.repairedDomNumbers.has(target)
    );
    const unrepairedText = state.textTargets.filter(
      (target) => !state.repairedTargets.has(target)
    );
    const unrepairedNumbers = state.numberTargets.filter(
      (target) => !state.repairedNumbers.has(target)
    );

    unrepairedDomText.slice(0, 5 + state.cycle * 3).forEach((target, index) => {
      if (!target.element.isConnected) return;
      target.element.classList.add("nvi-dom-severe");
      target.element.textContent =
        index % 2 === 0
          ? symbolMutate(target.element.textContent)
          : target.element.textContent;
      target.element.dataset.nviRule =
        "DOM repair spillover: readable order destabilized";
    });

    unrepairedDomNumbers
      .slice(0, 4 + state.cycle * 2)
      .forEach((target, index) => {
        if (!target.element.isConnected) return;
        target.element.classList.add("nvi-dom-severe");
        target.element.textContent = index % 2 === 0 ? "••• || •" : "loop:loop";
        target.element.dataset.nviRule =
          "DOM number spillover: value becomes pattern";
      });

    unrepairedText.slice(0, 8 + state.cycle * 4).forEach((target, index) => {
      target.wrapper.classList.add("is-contested", "is-severe");
      if (index % 2 === 0) {
        target.node.nodeValue = symbolMutate(target.node.nodeValue);
      }
    });

    unrepairedNumbers.slice(0, 7 + state.cycle * 3).forEach((target, index) => {
      target.wrapper.classList.add("is-contested", "is-severe");
      if (index % 2 === 0) {
        target.node.nodeValue = index % 4 === 0 ? "••• || •" : "loop:loop";
      }
    });

    addNumberGlyphs(6 + state.cycle);
    removeColorAndShowCodes(6 + state.cycle);
  }

  function repairNearestText(repairer, count, seed) {
    nearestTargets(state.textTargets, repairer, count, seed).forEach(
      (target) => {
        state.repairedTargets.add(target);
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.remove("is-severe");
        target.wrapper.classList.add("is-repaired", "is-active");
        target.wrapper.classList.add(roleClassFor(repairer.role));
        target.wrapper.dataset.echo = repairLabelFor(repairer.role);
        target.wrapper.dataset.rule = `human repair: ${sampleText(
          target.original
        )}`;
      }
    );
  }

  function repairNearestNumbers(repairer, count, seed) {
    nearestTargets(state.numberTargets, repairer, count, seed).forEach(
      (target) => {
        state.repairedNumbers.add(target);
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.remove("is-severe");
        target.wrapper.classList.add("is-repaired", "is-active");
        target.wrapper.classList.add(roleClassFor(repairer.role));
        target.wrapper.dataset.rule = "human repair: numeric value restored";
      }
    );
  }

  function repairNearestDomText(repairer, count, seed) {
    nearestDomTargets(
      state.domTextTargets,
      repairer,
      count,
      seed,
      state.repairedDomText
    ).forEach((target) => {
      state.repairedDomText.add(target);
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove("nvi-dom-severe");
      target.element.classList.add(
        "nvi-dom-repaired",
        roleClassFor(repairer.role)
      );
      target.element.dataset.nviRule = `human repair: ${repairLabelFor(
        repairer.role
      )}`;
    });
  }

  function repairNearestDomNumbers(repairer, count, seed) {
    nearestDomTargets(
      state.domNumberTargets,
      repairer,
      count,
      seed,
      state.repairedDomNumbers
    ).forEach((target) => {
      state.repairedDomNumbers.add(target);
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove("nvi-dom-severe");
      target.element.classList.add(
        "nvi-dom-repaired",
        roleClassFor(repairer.role)
      );
      target.element.dataset.nviRule = `human repair: ${repairLabelFor(
        repairer.role
      )}`;
    });
  }

  function applyRoleRepair(repairer, count, seed) {
    const stronger =
      repairer.role === "delete" ||
      repairer.role === "meaning" ||
      repairer.role === "translate";
    const textCount = stronger ? count + 1 : count;
    const numberCount =
      repairer.role === "kerning" || repairer.role === "translate"
        ? count
        : Math.max(1, count - 1);

    repairNearestDomText(repairer, textCount + 1, seed);
    repairNearestDomNumbers(repairer, numberCount + 1, seed);
    repairNearestText(repairer, textCount, seed);
    repairNearestNumbers(repairer, numberCount, seed);
    createRepairActionLabel(repairer);

    if (repairer.role === "delete" || repairer.role === "capture")
      removeNearbyEchoes(repairer, 4);
    if (repairer.role === "rhythm") reduceCodeStreamNoise(6);
    if (repairer.role === "collision" || repairer.role === "flow")
      pushNearbyOverlays(repairer);
    if (state.repairTick % 2 === 0) destabilizeElsewhere(repairer, seed);
  }

  function updateRepairerPosition(repairer, index) {
    const tick = state.repairTick + index * 2 + state.cycle;
    const patterns = {
      runner: [18, -5, 0.9],
      dog: [-26, 6, 1.65],
      bird: [-16, -14, 1.35],
      fish: [12, -10, 0.8],
      "alien-error": [7, -12, 0.45],
      tree: [3, -4, 0.35],
      flytrap: [-5, 7, 0.6],
    };
    const [dx, dy, speed] = patterns[repairer.id] || [8, 6, 0.55];
    repairer.x = clamp(repairer.baseX + Math.sin(tick * speed) * dx, 6, 94);
    repairer.y = clamp(
      repairer.baseY + Math.cos(tick * speed * 0.78) * dy,
      9,
      88
    );
    repairer.element.style.left = `${repairer.x}%`;
    repairer.element.style.top = `${repairer.y}%`;
    repairer.element.style.setProperty("--repair-x", `${repairer.x}%`);
    repairer.element.style.setProperty("--repair-y", `${repairer.y}%`);
  }

  function nearestTargets(targets, repairer, count, seed) {
    const safeTargets = Array.isArray(targets) ? targets : [];
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);

    return safeTargets
      .filter(
        (target) =>
          target?.wrapper && !target.wrapper.classList.contains("is-repaired")
      )
      .map((target, index) => {
        const rect = target.wrapper.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.hypot(centerX - viewportX, centerY - viewportY);
        return { target, distance: distance + ((index + seed) % 5) * 18 };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, count)
      .map((item) => item.target);
  }

  function nearestDomTargets(targets, repairer, count, seed, repairedSet) {
    const safeTargets = Array.isArray(targets) ? targets : [];
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    return safeTargets
      .filter(
        (target) => target?.element?.isConnected && !repairedSet.has(target)
      )
      .map((target, index) => {
        const rect = target.element.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.hypot(centerX - viewportX, centerY - viewportY);
        return { target, distance: distance + ((index + seed) % 5) * 18 };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, count)
      .map((item) => item.target);
  }

  function dimNearestCodes(repairer, phase) {
    const codes = Array.from(
      state.root.querySelectorAll(
        ".nvi-color-code.is-active:not(.is-repaired-code)"
      )
    );
    const safeCodes = Array.isArray(codes) ? codes : [];
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    safeCodes
      .map((code) => {
        const x = window.innerWidth * (Number(code.dataset.x) / 100);
        const y = window.innerHeight * (Number(code.dataset.y) / 100);
        return { code, distance: Math.hypot(x - viewportX, y - viewportY) };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, phase >= 8 ? 5 : 3)
      .forEach(({ code }) => code.classList.add("is-repaired-code"));
  }

  function removeNearbyEchoes(repairer, count) {
    const echoes = Array.from(
      state.root.querySelectorAll(".nvi-live-echo, .nvi-unit-fragment")
    );
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    echoes
      .map((echo) => {
        const rect = echo.getBoundingClientRect();
        return {
          echo,
          distance: Math.hypot(rect.left - viewportX, rect.top - viewportY),
        };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, count)
      .forEach(({ echo }) => echo.classList.add("is-deleted-by-life"));
  }

  function createRepairActionLabel(repairer) {
    const pulse = document.createElement("span");
    pulse.className = "nvi-repair-pulse";
    pulse.style.left = `${repairer.x}%`;
    pulse.style.top = `${repairer.y}%`;
    pulse.style.width = `${Math.min(repairer.repairRadius || 180, 260)}px`;
    pulse.style.height = pulse.style.width;
    state.root.querySelector(".nvi-repair-layer").append(pulse);
    state.timers.push(window.setTimeout(() => pulse.remove(), 1150));

    const point = repairLabelPoint(repairer);
    const label = document.createElement("span");
    label.className = "nvi-repair-action";
    label.textContent = repairLabelFor(repairer.role);
    label.style.left = `${point.x}%`;
    label.style.top = `${point.y}%`;
    state.root.querySelector(".nvi-repair-layer").append(label);
    state.timers.push(window.setTimeout(() => label.remove(), 1400));
  }

  function repairLabelPoint(repairer) {
    const candidates = [...state.domTextTargets, ...state.domNumberTargets]
      .filter((target) => target.element?.isConnected)
      .map((target) => {
        const point = elementViewportPoint(target.element);
        return {
          point,
          distance: Math.hypot(point.x - repairer.x, point.y - repairer.y),
        };
      })
      .sort((a, b) => a.distance - b.distance);

    const nearest = candidates[0]?.point;
    if (!nearest) return { x: repairer.x, y: repairer.y };
    return {
      x: clamp(nearest.x + 2, 5, 92),
      y: clamp(nearest.y - 4, 8, 88),
    };
  }

  function elementViewportPoint(element) {
    const rect = element.getBoundingClientRect();
    return {
      x: ((rect.left + rect.width / 2) / window.innerWidth) * 100,
      y: ((rect.top + rect.height / 2) / window.innerHeight) * 100,
    };
  }

  function destabilizeElsewhere(repairer, seed) {
    const distantDomText = distantDomTargets(
      state.domTextTargets,
      repairer,
      1,
      seed,
      state.repairedDomText
    );
    const distantDomNumbers = distantDomTargets(
      state.domNumberTargets,
      repairer,
      1,
      seed + 2,
      state.repairedDomNumbers
    );
    const distantText = distantTargets(state.textTargets, repairer, 2, seed);
    const distantNumbers = distantTargets(
      state.numberTargets,
      repairer,
      1,
      seed + 3
    );
    distantDomText.forEach((target) => {
      target.element.classList.add("nvi-dom-severe");
      target.element.textContent = symbolMutate(target.element.textContent);
      target.element.dataset.nviRule =
        "DOM repair spillover: fixed here, broken there";
    });
    distantDomNumbers.forEach((target) => {
      target.element.classList.add("nvi-dom-severe");
      target.element.textContent = "•• | || : loop";
      target.element.dataset.nviRule = "DOM repair spillover: value lost";
    });
    distantText.forEach((target, index) => {
      if (state.repairedTargets.has(target)) return;
      target.wrapper.classList.add("is-contested", "is-severe");
      target.node.nodeValue =
        index % 2
          ? partiallyMutate(target.node.nodeValue, 5, seed)
          : symbolMutate(target.node.nodeValue);
      target.wrapper.dataset.rule =
        "repair spillover: order elsewhere destabilized";
    });
    distantNumbers.forEach((target) => {
      if (state.repairedNumbers.has(target)) return;
      target.wrapper.classList.add("is-contested", "is-severe");
      target.node.nodeValue = "•• | || : loop";
      target.wrapper.dataset.rule = "repair spillover: number lost to pattern";
    });
  }

  function distantTargets(targets, repairer, count, seed) {
    const safeTargets = Array.isArray(targets) ? targets : [];
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    return safeTargets
      .filter(
        (target) =>
          target?.wrapper && !target.wrapper.classList.contains("is-repaired")
      )
      .map((target, index) => {
        const rect = target.wrapper.getBoundingClientRect();
        const distance = Math.hypot(
          rect.left - viewportX,
          rect.top - viewportY
        );
        return { target, score: distance + ((index + seed) % 7) * 25 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map((item) => item.target);
  }

  function distantDomTargets(targets, repairer, count, seed, repairedSet) {
    const safeTargets = Array.isArray(targets) ? targets : [];
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    return safeTargets
      .filter(
        (target) => target?.element?.isConnected && !repairedSet.has(target)
      )
      .map((target, index) => {
        const rect = target.element.getBoundingClientRect();
        const distance = Math.hypot(
          rect.left - viewportX,
          rect.top - viewportY
        );
        return { target, score: distance + ((index + seed) % 7) * 25 };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map((item) => item.target);
  }

  function reduceCodeStreamNoise(count) {
    Array.from(
      state.root.querySelectorAll(
        ".nvi-code-line.is-active:not(.is-repaired-code)"
      )
    )
      .slice(0, count)
      .forEach((line) => line.classList.add("is-repaired-code"));
  }

  function pushNearbyOverlays(repairer) {
    nearestOverlayNodes(repairer, 4).forEach((node, index) => {
      node.classList.add("is-pushed-by-life");
      node.style.setProperty("--repair-shove", `${index % 2 ? 18 : -18}px`);
    });
  }

  function nearestOverlayNodes(repairer, count) {
    const nodes = Array.from(
      state.root.querySelectorAll(
        ".nvi-live-echo, .nvi-unit-fragment, .nvi-color-code.is-active"
      )
    );
    const viewportX = window.innerWidth * (repairer.x / 100);
    const viewportY = window.innerHeight * (repairer.y / 100);
    return nodes
      .map((node) => {
        const rect = node.getBoundingClientRect();
        return {
          node,
          distance: Math.hypot(rect.left - viewportX, rect.top - viewportY),
        };
      })
      .sort((a, b) => a.distance - b.distance)
      .slice(0, count)
      .map((item) => item.node);
  }

  function createRepairPulse(repairer) {
    const pulse = document.createElement("span");
    pulse.className = "nvi-repair-pulse";
    pulse.style.left = `${repairer.x}%`;
    pulse.style.top = `${repairer.y}%`;
    pulse.style.width = `min(${repairer.repairRadius}px, 46vw)`;
    pulse.style.height = `min(${repairer.repairRadius}px, 46vw)`;
    state.root.querySelector(".nvi-repair-layer").append(pulse);
    state.timers.push(window.setTimeout(() => pulse.remove(), 1700));
  }

  function dropVoyagerEvidence() {
    state.root.classList.add("is-evidence-dropping");
    showEvidencePanel();
    applyEarthLifeRepairs(6);
  }

  function launchVoyagerMockery(shouldEscalate = false) {
    dropVoyagerEvidence();
    state.root.classList.add("is-voyager-mocking");
    createVoyagerMockeryBurst();
    spawnMockeryFollower();
    state.intervals.push(
      window.setInterval(() => {
        if (state.currentPhase < 7 || state.currentPhase > 8) return;
        createVoyagerMockeryBurst();
        spawnMockeryFollower();
      }, Math.max(900, 1900 * state.cycleSpeed))
    );
    if (shouldEscalate) {
      escalateConflict();
    }
  }

  function createVoyagerMockeryBurst() {
    const layer = state.root.querySelector(".nvi-voyager-mockery-layer");
    const characters = Array.from(state.spawned.values()).filter(
      (item) => item.id !== "alien-error"
    );
    const earthLife = Array.isArray(CONFIG.earthLife) ? CONFIG.earthLife : [];
    const voyagerIds =
      Array.isArray(CONFIG.voyagerMockeryIds) && CONFIG.voyagerMockeryIds.length
        ? CONFIG.voyagerMockeryIds
        : ["01"];
    const targets = characters.length ? characters : earthLife.slice(0, 3);
    if (!targets.length) return;
    const copy = mockeryCopy();
    const variation = mockeryVariation();
    const count = Math.min(
      3 + state.cycle + variation.photoCountBoost,
      targets.length + 1 + variation.photoCountBoost
    );

    for (let index = 0; index < count; index += 1) {
      const target = targets[(index + state.cycle) % targets.length];
      const card = document.createElement("figure");
      const voyagerId =
        voyagerIds[
          (index + state.cycle * 3 + state.currentPhase) % voyagerIds.length
        ];
      const mode =
        index % 4 === 0
          ? "is-dropping"
          : index % 4 === 1
          ? "is-chasing"
          : index % 4 === 2
          ? "is-comparing"
          : "is-intrusive";
      const x = Math.max(
        7,
        Math.min(91, target.x + (index % 2 ? 1 : -1) * (8 + index * 3))
      );
      const y = Math.max(8, Math.min(84, target.y - 10 + index * 5));
      card.className = `nvi-voyager-mock ${mode}`;
      card.style.left = `${x}%`;
      card.style.top = `${mode === "is-dropping" ? -18 : y}%`;
      card.style.setProperty("--mock-y", `${y}%`);
      card.style.setProperty("--mock-rotate", `${index % 2 ? 8 : -10}deg`);
      card.innerHTML = `
        <img src="${asset(`record_img/${voyagerId}.gif`)}" alt="">
        <figcaption>${copy[(index + state.cycle) % copy.length]}</figcaption>
      `;
      layer.append(card);
      state.timers.push(
        window.setTimeout(
          () => card.remove(),
          Math.max(2200, 4300 * state.cycleSpeed)
        )
      );
    }
  }

  function spawnMockeryFollower() {
    const layer = state.root.querySelector(".nvi-voyager-mockery-layer");
    const characters = Array.from(state.spawned.values()).filter(
      (item) => item.id !== "alien-error"
    );
    if (!characters.length) return;

    const priority = ["runner", "child", "violin", "dog", "fish", "bird"];
    const sorted = characters.slice().sort((a, b) => {
      const ai = priority.includes(a.id) ? priority.indexOf(a.id) : 99;
      const bi = priority.includes(b.id) ? priority.indexOf(b.id) : 99;
      return ai - bi;
    });
    const target = sorted[state.mockeryTick % sorted.length];
    const voyagerIds =
      Array.isArray(CONFIG.voyagerMockeryIds) && CONFIG.voyagerMockeryIds.length
        ? CONFIG.voyagerMockeryIds
        : ["01"];
    const voyagerId =
      voyagerIds[
        (state.mockeryTick + state.cycle * 5 + state.currentPhase) %
          voyagerIds.length
      ];
    const copy = mockeryCopy();
    const variation = mockeryVariation();
    const lag = {
      x: target.x + (state.mockeryTick % 2 ? -9 : 10),
      y: target.y - 12,
    };
    const card = document.createElement("figure");
    card.className = "nvi-voyager-mock is-following";
    card.dataset.target = target.id;
    card.style.left = `${clamp(lag.x, 7, 93)}%`;
    card.style.top = `${clamp(lag.y, 8, 86)}%`;
    card.style.setProperty(
      "--mock-rotate",
      `${state.mockeryTick % 2 ? 9 : -11}deg`
    );
    card.innerHTML = `
      <img src="${asset(`record_img/${voyagerId}.gif`)}" alt="">
      <figcaption>${
        copy[(state.mockeryTick + variation.textOffset) % copy.length]
      }</figcaption>
    `;
    layer.append(card);

    const duration = Math.max(2400, 5200 * state.cycleSpeed);
    const start = performance.now();
    state.mockeryTick += 1;

    const follow = window.setInterval(() => {
      const elapsed = performance.now() - start;
      if (!target.element?.isConnected || elapsed > duration) {
        window.clearInterval(follow);
        card.classList.add("is-exiting");
        state.timers.push(window.setTimeout(() => card.remove(), 650));
        return;
      }

      const offsetX = state.mockeryTick % 2 ? -10 : 12;
      const offsetY = Math.sin(elapsed / 260) * 4 - 13;
      lag.x += (target.x + offsetX - lag.x) * 0.18;
      lag.y += (target.y + offsetY - lag.y) * 0.18;
      card.style.left = `${clamp(lag.x, 7, 93)}%`;
      card.style.top = `${clamp(lag.y, 8, 86)}%`;
      card.style.setProperty(
        "--mock-scale",
        elapsed > duration * 0.68 ? "1.18" : "1"
      );
    }, 120);
    state.intervals.push(follow);
  }

  function mockeryCopy() {
    const base = [
      "You carved yourselves like this?",
      "This is what you said you looked like.",
      "This is how you inscribed yourselves.",
      "Why are you not like this now?",
      "Behavior mismatch.",
      "Incorrect body.",
      "Incorrect motion.",
      "Why is your form unstable?",
    ];
    const variation = mockeryVariation();
    return base.slice(0, 4 + variation.textCountBoost);
  }

  function mockeryVariation() {
    const variants = [
      { photoCountBoost: 0, textCountBoost: 0, textOffset: 0, whiteness: 0.86 },
      { photoCountBoost: 1, textCountBoost: 1, textOffset: 1, whiteness: 0.92 },
      { photoCountBoost: 2, textCountBoost: 2, textOffset: 2, whiteness: 0.96 },
    ];
    return variants[(state.recordVariantTick + state.cycle) % variants.length];
  }

  function showEvidencePanel() {
    const panel = state.root.querySelector(".nvi-evidence-panel");
    if (!panel) return;
    const variation = mockeryVariation();
    const copy = [
      "You carved yourselves like this?",
      "This is what you said you looked like.",
      "This is how you inscribed yourselves.",
    ];
    const strong = panel.querySelector("strong");
    const spans = panel.querySelectorAll("span");
    if (strong) strong.textContent = copy[0];
    spans[0] && (spans[0].textContent = copy[1]);
    spans[1] && (spans[1].textContent = copy[2]);
    panel.classList.add("is-visible");
    panel.dataset.variant =
      variation.whiteness >= 0.95
        ? "ghost"
        : variation.whiteness >= 0.9
        ? "soft"
        : "base";
    panel.style.background = `rgba(255, 255, 255, ${variation.whiteness})`;
  }

  function hideEvidencePanel() {
    const panel = state.root.querySelector(".nvi-evidence-panel");
    if (!panel) return;
    panel.classList.remove("is-visible");
    panel.dataset.variant = "base";
    panel.style.removeProperty("background");
    state.root.classList.remove("is-evidence-dropping");
  }

  function escalateConflict() {
    state.root.classList.add("is-conflict-escalating");
    mutateLanguage(6 + state.cycle);
    mutateUnits(6 + state.cycle);
    removeColorAndShowCodes(6 + state.cycle);
    spawnEarthLife(6 + state.cycle);
    state.intervals.push(
      window.setInterval(() => {
        if (state.currentPhase < 6 || state.currentPhase > 8) return;
        oscillateContestedText();
        applyEarthLifeRepairs(state.currentPhase);
      }, Math.max(850, 1700 * state.cycleSpeed))
    );
  }

  function restorePartialOrder() {
    state.root.classList.add("is-partial-recovery");
    document.body.classList.add("nvi-partial-recovery");
    document.body.style.setProperty("--nvi-drain", "0.45");
    applyEarthLifeRepairs(10);

    state.domTextTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (index % 3 === 0) {
        target.element.textContent = target.original;
        target.element.classList.add("nvi-dom-repaired");
      }
    });

    state.domNumberTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (index % 4 === 0) {
        target.element.textContent = target.original;
        target.element.classList.add("nvi-dom-repaired");
      }
    });

    state.textTargets.forEach((target, index) => {
      if (index % 3 === 0) {
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.add("is-repaired", "is-active");
      } else if (index % 4 === 0) {
        target.wrapper.classList.add("is-contested");
      }
    });

    state.numberTargets.forEach((target, index) => {
      if (index % 4 === 0) {
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.add("is-repaired", "is-active");
      }
    });

    state.root.querySelectorAll(".nvi-color-code").forEach((code, index) => {
      code.classList.toggle("is-repaired-code", index % 3 === 0);
      code.classList.toggle("is-active", index < CONFIG.denseCodeCount * 0.62);
    });
  }

  function restoreNearOriginalForLoop() {
    state.root.classList.add("is-loop-resetting");
    document.body.classList.add("nvi-partial-recovery");
    document.body.style.setProperty("--nvi-drain", "0.18");
    state.domTextTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (index % 4 !== state.cycle % 4) {
        target.element.textContent = target.original;
        clearTypographyDamage(target.element);
        target.element.classList.remove("nvi-dom-severe");
        target.element.classList.add("nvi-dom-repaired");
      }
    });
    state.domNumberTargets.forEach((target, index) => {
      if (!target.element.isConnected) return;
      if (index % 3 !== state.cycle % 3) {
        target.element.textContent = target.original;
        clearTypographyDamage(target.element);
        target.element.classList.remove("nvi-dom-severe");
        target.element.classList.add("nvi-dom-repaired");
      }
    });
    state.textTargets.forEach((target, index) => {
      if (index % 4 !== state.cycle % 4) {
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.remove("is-severe", "is-contested");
        target.wrapper.classList.add("is-repaired", "is-active");
      }
    });
    state.numberTargets.forEach((target, index) => {
      if (index % 3 !== state.cycle % 3) {
        target.node.nodeValue = target.original;
        clearTypographyDamage(target.wrapper);
        target.wrapper.classList.remove("is-severe", "is-contested");
        target.wrapper.classList.add("is-repaired", "is-active");
      }
    });
    state.root.querySelectorAll(".nvi-color-code").forEach((code, index) => {
      code.classList.toggle("is-active", index < 12 + state.cycle * 8);
      code.classList.add("is-repaired-code");
    });
  }

  function resetAndLoopFaster() {
    state.cycle += 1;
    if (state.cycle >= CONFIG.maxCycles) {
      state.root.classList.add("is-loop-holding");
      return;
    }

    state.cycleSpeed *= CONFIG.acceleration;
    state.root.classList.add("is-cycle-restarting");
    state.timers.push(
      window.setTimeout(() => {
        scheduleCycle();
      }, Math.max(650, 1800 * state.cycleSpeed))
    );
  }

  function resetSceneForCycle() {
    document.body.classList.remove(
      "nvi-color-drain",
      "nvi-local-repair-active",
      "nvi-mediation-freeze",
      "nvi-partial-recovery"
    );
    document.body.style.removeProperty("--nvi-drain");
    state.spawned.clear();
    state.repairedDomText.clear();
    state.repairedDomNumbers.clear();
    state.repairedTargets.clear();
    state.repairedNumbers.clear();
    state.repairLoopActive = false;
    state.recordSequenceActive = false;
    state.currentCharacterStage = null;
    state.currentFlowStage = null;
    stopRecordAudioSystem();
    clearStageSpawnIntervals();
    if (!state.root) return;
    state.root.className = "";
    const mediator = state.root.querySelector(".nvi-record-mediator");
    if (mediator) {
      mediator.style.display = "grid";
      mediator.style.opacity = "";
      mediator.style.visibility = "visible";
      mediator.style.pointerEvents = "";
      mediator.style.transform = "";
    }
    hideEvidencePanel();
    state.root.querySelector(".nvi-character-layer")?.replaceChildren();
    state.root.querySelector(".nvi-repair-layer")?.replaceChildren();
    state.root.querySelector(".nvi-voyager-mockery-layer")?.replaceChildren();
    state.root.querySelector(".nvi-number-layer")?.replaceChildren();
    state.root.querySelector(".nvi-unit-layer")?.replaceChildren();
    state.root
      .querySelectorAll(".nvi-live-echo")
      .forEach((item) => item.remove());
    state.root.style.removeProperty("--nvi-code-density");
    state.root
      .querySelectorAll(".nvi-color-code, .nvi-code-line")
      .forEach((item) =>
        item.classList.remove(
          "is-active",
          "is-aggressive",
          "is-warning",
          "is-repaired-code"
        )
      );
    state.root
      .querySelectorAll(".is-deleted-by-life, .is-pushed-by-life")
      .forEach((item) => {
        item.classList.remove("is-deleted-by-life", "is-pushed-by-life");
        item.style.removeProperty("--repair-shove");
      });
    state.domTextTargets.forEach((target) => {
      if (!target.element.isConnected) return;
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove(
        "nvi-dom-mutated",
        "nvi-dom-language",
        "nvi-dom-number",
        "nvi-dom-severe",
        "nvi-dom-repaired",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.element.dataset.nviRule;
    });
    state.domNumberTargets.forEach((target) => {
      if (!target.element.isConnected) return;
      target.element.textContent = target.original;
      clearTypographyDamage(target.element);
      target.element.classList.remove(
        "nvi-dom-mutated",
        "nvi-dom-language",
        "nvi-dom-number",
        "nvi-dom-severe",
        "nvi-dom-repaired",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.element.dataset.nviRule;
    });
    state.textTargets.forEach((target) => {
      target.node.nodeValue = target.original;
      clearTypographyDamage(target.wrapper);
      target.wrapper.classList.remove(
        "is-active",
        "is-severe",
        "is-repaired",
        "is-contested",
        "is-unit-mutated",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.wrapper.dataset.echo;
      delete target.wrapper.dataset.rule;
    });
    state.numberTargets.forEach((target) => {
      target.node.nodeValue = target.original;
      clearTypographyDamage(target.wrapper);
      target.wrapper.classList.remove(
        "is-active",
        "is-severe",
        "is-repaired",
        "is-contested",
        "is-role-baseline",
        "is-role-kerning",
        "is-role-axis",
        "is-role-lineheight",
        "is-role-meaning",
        "is-role-rhythm",
        "is-role-collision",
        "is-role-capture",
        "is-role-flow",
        "is-role-translate",
        "is-role-delete"
      );
      delete target.wrapper.dataset.rule;
    });
  }

  function seedAmbientLabels() {
    const copy = [
      "Our Planet Home",
      "Distance -> Range",
      "Temperature -> Condition",
      "Earth = 기준",
      "learning record...",
      "duplicate label",
      "duplicate label",
      "human order mismatch",
      "letters not stable",
      "spacing damaged",
      "line-height unknown",
      "readability contested",
    ];
    const layer = state.root.querySelector(".nvi-language-layer");
    copy.forEach((text, index) => {
      const span = document.createElement("span");
      span.textContent = text;
      span.style.left = `${8 + ((index * 13) % 82)}%`;
      span.style.top = `${14 + ((index * 19) % 70)}%`;
      span.style.setProperty("--delay", `${index * 0.45}s`);
      layer.append(span);
    });
  }

  function seedDenseColorCodes() {
    const snippets = [
      "rgb(37,91,144)->removed",
      "COLOR_REF[plant]=#43A65B",
      "status: grayscale correction",
      "hue memory unresolved",
      "debug.color.loss=true",
      "skin tone record mismatch",
      "green=living? uncertain",
      "red channel conflict high",
      "sky blue -> code only",
      "saturation not trusted",
      "metadata replaces color",
      "visual body denied",
      "Earth signal present",
      "reference: golden record",
      "condition: washed out",
      "RGB? -> orbit condition",
      "sample[human] incomplete",
      "color translated to text",
    ];

    const layer = state.root.querySelector(".nvi-color-code-layer");
    for (let index = 0; index < CONFIG.denseCodeCount; index += 1) {
      const x = 3 + ((index * 17) % 94);
      const y = 5 + ((index * 11 + Math.floor(index / 7) * 9) % 88);
      const span = document.createElement("span");
      span.className = "nvi-color-code";
      span.textContent = `${snippets[index % snippets.length]} // ${String(
        index
      ).padStart(2, "0")}`;
      span.dataset.x = String(x);
      span.dataset.y = String(y);
      span.style.left = `${x}%`;
      span.style.top = `${y}%`;
      span.style.setProperty("--delay", `${(index % 9) * 0.12}s`);
      layer.append(span);
    }
  }

  function seedCodeStream() {
    const snippets = [
      "source.color[0] = rgb(37,91,144) -> grayscale_token;",
      "warn: blue channel removed; saving as text;",
      "translation.log: Exoplanets => Our Planets;",
      "condition.temperature = density('••••••');",
      "mass.body_tag.attach(runner, dog, tree);",
      "time.value = loop(loop(loop));",
      "warning: human-readable layout not trusted;",
      "duplicate.metadata.emit('Our Planet Home');",
      "status: grayscale correction active;",
      "parser.note: color is not evidence;",
      "record.reference = voyager.golden.shared_data;",
      "range.convert(km) = 2.9 : 1 : 0.25;",
      "layout.baseline mismatch; awaiting repair agent;",
      "symbolize.number(5) => ||| + •;",
      "body.meaning conflict: lived != recorded;",
    ];
    const layer = state.root.querySelector(".nvi-code-stream");
    for (let index = 0; index < 84; index += 1) {
      const line = document.createElement("span");
      line.className = "nvi-code-line";
      line.textContent = `${String(index).padStart(3, "0")} ${
        snippets[index % snippets.length]
      }`;
      line.style.setProperty("--delay", `${(index % 11) * 0.08}s`);
      layer.append(line);
    }
  }

  function addLanguageEcho(phase) {
    if (state.domTextTargets.length) return;
    const layer = state.root.querySelector(".nvi-language-layer");
    const echo = document.createElement("span");
    echo.className = "nvi-live-echo";
    echo.textContent =
      phase > 7
        ? "Our Pl@n3ts / R@nge / C0nd1t10n / repeat"
        : phase > 3
        ? "Our Planets / Our Planets / Range"
        : "Our Planets / Range / Condition";
    echo.style.left = `${14 + phase * 7}%`;
    echo.style.top = `${17 + phase * 5}%`;
    layer.append(echo);
  }

  function addNumberGlyphs(phase) {
    if (state.domNumberTargets.length) return;
    const layer = state.root.querySelector(".nvi-number-layer");
    for (let index = 0; index < phase + 2; index += 1) {
      const span = document.createElement("span");
      span.textContent = index % 2 === 0 ? "•• | ••• / 1:3" : "0.72 Earth-ref";
      span.style.left = `${12 + ((index * 18 + phase * 4) % 78)}%`;
      span.style.top = `${22 + ((index * 13 + phase * 8) % 60)}%`;
      layer.append(span);
    }
  }

  function reinterpretNumber(text, index, phase) {
    let mutated = text.replace(/\d+(?:,\d{3})*(?:\.\d+)?/g, (match) => {
      const value = Number(match.replace(/,/g, "")) || index + 3;
      if (phase >= 6 && index % 3 === 0) return numberToGlyph(value);
      if (phase >= 4 && index % 4 === 0) return "••• | || + •";
      if (phase >= 3) return ratioFromNumber(value, index);
      return `${match}:Earth`;
    });

    mutated = mutated
      .replace(/\bkm\b/gi, "relation-unit")
      .replace(/\b(light[-\s]?years?|years?|days?|hours?)\b/gi, "loop-cycle")
      .replace(/\b(mass|masses|kg|kilograms?)\b/gi, "body-tag")
      .replace(
        /\btemperature\b/gi,
        phase >= 4 ? "Condition(••••••)" : "Condition"
      )
      .replace(/\b(°?[CFK]|degrees?|hot|cold|warm)\b/gi, (match) =>
        temperaturePattern(match, phase)
      );
    return mutated;
  }

  function fallbackLanguageRule(index) {
    const stages = [
      ["Earth text?", "Recorded Planet", "R3c0rded Pl@n3t"],
      ["human label?", "Our Planet", "0ur Pl@n3t"],
      ["site word?", "Our Planets", "0ur Pl@n3ts"],
      ["NASA text?", "Record Home", "R3c0rd H0me"],
    ];
    return { test: /[A-Za-z]{4,}/, stages: stages[index % stages.length] };
  }

  function partiallyMutate(text, phase, index) {
    if (phase < 2)
      return text.replace(
        /[aeiou]/i,
        (letter) => `${letter}/${symbolMutate(letter)}`
      );
    if (phase < 4 || index % 2) return text;
    return text.replace(/[aeios]/gi, (letter, offset) =>
      (offset + index) % 3 === 0 ? symbolMutate(letter) : letter
    );
  }

  function ratioFromNumber(value, index) {
    if (value >= 1000) return "2.9 : 1 : 0.25";
    const a = Math.max(1.1, (value % 29) / 10 + 1).toFixed(1);
    const b = 1;
    const c = [0.25, 0.5, 0.75, 1.25][index % 4];
    return `${a} : ${b} : ${c}`;
  }

  function numberToGlyph(value) {
    const dots = "•".repeat(
      Math.max(1, Math.min(5, Math.round(value) % 6 || 3))
    );
    const lines = "|".repeat(
      Math.max(1, Math.min(4, Math.round(value / 3) % 5 || 2))
    );
    return `${dots} ${lines}`;
  }

  function temperaturePattern(match, phase) {
    const lower = match.toLowerCase();
    if (phase < 4) return "Condition";
    if (lower.includes("cold")) return "Condition(•     •     •)";
    if (
      lower.includes("hot") ||
      lower.includes("f") ||
      lower.includes("c") ||
      lower.includes("k")
    )
      return "Condition(••••••••)";
    return "Condition(•••   •••)";
  }

  function sampleText(text) {
    return String(text).replace(/\s+/g, " ").trim().slice(0, 34);
  }

  function numberRuleLabel(original, mutated, phase) {
    if (/condition|••|°|degrees?|hot|cold|warm/i.test(mutated)) {
      return `temperature rule: ${sampleText(original)} -> density / spacing`;
    }
    if (phase >= 6 || /[•|]/.test(mutated)) {
      return `number rule: ${sampleText(original)} -> dots / lines`;
    }
    return `number rule: ${sampleText(original)} -> ${sampleText(mutated)}`;
  }

  function repairLabelFor(role) {
    const labels = {
      baseline: "repair: align baseline",
      kerning: "repair: clear spacing",
      axis: "repair: restore grid",
      delete: "repair: remove duplicate",
      collision: "repair: separate overlap",
      lineheight: "repair: readable lines",
      capture: "repair: pin fragments",
      translate: "repair: translate back",
      flow: "repair: restore flow",
      rhythm: "repair: quiet noise",
      meaning: "repair: Earth meaning",
    };
    return labels[role] || "repair: local readability";
  }

  function roleClassFor(role) {
    return `is-role-${role || "flow"}`;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function oscillateContestedText() {
    state.textTargets.forEach((target, index) => {
      if (!target.wrapper.classList.contains("is-active")) return;
      if (target.wrapper.classList.contains("is-repaired") && index % 2 === 0)
        return;
      target.wrapper.classList.toggle("is-contested");
    });

    state.numberTargets.forEach((target, index) => {
      if (!target.wrapper.classList.contains("is-active")) return;
      if (index % 3 === 0) target.wrapper.classList.toggle("is-contested");
    });
  }

  function symbolMutate(text) {
    return text
      .replace(/a/gi, "@")
      .replace(/e/gi, "3")
      .replace(/i/gi, "1")
      .replace(/o/gi, "0")
      .replace(/s/gi, "$");
  }

  function readoutForPhase(phase) {
    return [
      "Phase 0 / base state",
      "Phase 1 / alien linguistic intervention",
      "Phase 2 / number-unit reinterpretation",
      "Phase 3 / unit system mutation",
      "Phase 4 / dense color metadata flood",
      "Phase 5 / Earth life appears + local repair",
      "Phase 6 / repair creates more chaos",
      "Phase 7 / Voyager mockery interrupts",
      "Phase 8 / Golden Record mediation + near reset",
    ][phase];
  }

  function runIntroSequence() {
    const intro = CONFIG.introDurations;
    let elapsed = 0;
    setIntroState("original");
    state.timers.push(
      window.setTimeout(() => {
        setIntroState("micro");
        applyIntroIntervention("micro");
      }, elapsed + intro.original)
    );
    elapsed += intro.original;
    state.timers.push(
      window.setTimeout(() => {
        setIntroState("partial");
        applyIntroIntervention("partial");
      }, elapsed + intro.micro)
    );
    elapsed += intro.micro;
    state.timers.push(
      window.setTimeout(() => {
        state.introState = "";
        delete state.root.dataset.introState;
      }, elapsed + intro.partial)
    );
    return elapsed + intro.partial;
  }

  function setIntroState(nextState) {
    state.introState = nextState;
    state.root.dataset.introState = nextState;
  }

  function applyIntroIntervention(stage) {
    const plans = {
      micro: { domLimit: 2, textLimit: 1, echo: false },
      partial: { domLimit: 6, textLimit: 4, echo: false },
      full: { domLimit: 12, textLimit: 8, echo: true },
    };
    const plan = plans[stage];
    if (!plan) return;

    applyIntroDomMutation(plan.domLimit, stage);
    applyIntroTextMutation(plan.textLimit, stage);
    if (plan.echo && !state.domTextTargets.length) {
      addLanguageEcho(1);
    }
  }

  function applyIntroDomMutation(limit, stage) {
    if (!state.domTextTargets.length) return;
    let count = 0;
    state.domTextTargets.forEach((target, index) => {
      if (count >= limit) return;
      if (!target.element?.isConnected) return;
      if (shouldDeferIntroMenuMutation(target.element, stage)) return;
      const mutated = introMutateText(target.original, stage, index);
      if (mutated === target.original) return;
      target.element.textContent = mutated;
      target.element.classList.add("nvi-dom-mutated", "nvi-dom-language");
      clearTypographyDamage(target.element);
      if (stage !== "micro") {
        applyTypographyDamage(target.element, 1, 1.5, index);
      }
      count += 1;
    });
  }

  function applyIntroTextMutation(limit, stage) {
    if (!state.textTargets.length) return;
    let count = 0;
    state.textTargets.forEach((target, index) => {
      if (count >= limit) return;
      if (!target.node?.isConnected) return;
      if (shouldDeferIntroMenuMutation(target.wrapper, stage)) return;
      const mutated = introMutateText(target.original, stage, index);
      if (mutated === target.original) return;
      target.node.nodeValue = mutated;
      target.wrapper.classList.add("is-active");
      clearTypographyDamage(target.wrapper);
      if (stage !== "micro") {
        applyTypographyDamage(target.wrapper, 1, 1.5, index);
      }
      count += 1;
    });
  }

  function introMutateText(text, stage, index) {
    if (!text || !/[A-Za-z]/.test(text)) return text;
    if (stage === "micro") {
      return text.replace(/\b([A-Za-z]{4,})\s+([A-Za-z]{3,})\b/, "$1 $2");
    }
    if (stage === "partial") {
      return partiallyMutate(text, 1, index);
    }
    return partiallyMutate(text, 2, index);
  }

  function shouldDeferIntroMenuMutation(element, stage) {
    if (!element?.closest) return false;
    if (
      element.closest(
        "header, nav, [role='navigation'], [class*='nav'], [class*='menu'], [class*='header']"
      )
    ) {
      return true;
    }
    const rect = element.getBoundingClientRect?.();
    return Boolean(rect && rect.top < 220);
  }

  function startRecordAudioSystem() {
    console.log("startRecordAudioSystem called");
    if (!voices.length) return;
    if (recordAudioSystemActive && currentVoice) {
      const replayPromise = currentVoice.play?.();
      console.log("audio play start");
      if (replayPromise?.catch) {
        replayPromise.catch((error) => {
          console.error("audio play failed", error);
        });
      }
      return;
    }
    recordAudioSystemActive = true;
    isSwitchingVoice = false;
    recordAudioFadeLevel = 1;
    pendingRecordVoiceData = null;
    staticNoise.pause();
    staticNoise.currentTime = 0;
    staticNoise.preload = "auto";
    staticNoise.loop = false;
    staticNoise.volume = 0.18;
    const nextVoice = getNextVoice();
    if (!nextVoice) {
      stopRecordAudioSystem();
      return;
    }
    playVoice(nextVoice);
  }

  function getNextVoice() {
    if (!voices.length) return null;
    if (voices.length === 1) {
      currentVoiceIndex = 0;
      return voices[0];
    }
    let nextIndex = currentVoiceIndex;
    while (nextIndex === currentVoiceIndex) {
      nextIndex = Math.floor(Math.random() * voices.length);
    }
    currentVoiceIndex = nextIndex;
    return voices[nextIndex];
  }

  function applyRecordAudioVolume() {
    const recordLevel = Math.max(0, state.recordVariantTick - 1);
    const repeatVolume = clamp(1 - recordLevel * 0.12, 0.28, 1);
    const baseVolume = clamp(recordAudioFadeLevel, 0, 1) * repeatVolume;
    if (currentVoice) currentVoice.volume = 0.56 * baseVolume;
    staticNoise.volume = 0.18 * baseVolume;
  }

  function scheduleNextVoiceSwitch() {
    window.clearTimeout(voiceSwitchTimer);
    if (!recordAudioSystemActive) return;
    const nextDelayMs = 4000 + Math.random() * 3000;
    voiceSwitchTimer = window.setTimeout(() => {
      switchVoiceWithStatic();
    }, nextDelayMs);
  }

  function playVoice(voiceData) {
    if (!recordAudioSystemActive || !voiceData) return;
    const voice = voiceData.audio;
    if (!voice) return;
    if (currentVoice && currentVoice !== voice) {
      currentVoice.pause();
      currentVoice.currentTime = 0;
    }
    currentVoice = voice;
    state.recordTrackInfo = voiceData;
    applyRecordAudioVolume();
    voice.onended = () => {
      if (!recordAudioSystemActive || isSwitchingVoice) return;
      switchVoiceWithStatic();
    };
    showTrackInfo(voiceData);
    scheduleNextVoiceSwitch();
    voice.currentTime = 0;
    const playPromise = voice.play();
    console.log("audio play start");
    if (playPromise?.catch) {
      playPromise
        .then(() => {
          recordAudioStartedAt = performance.now();
        })
        .catch((error) => {
          pendingRecordVoiceData = voiceData;
          console.error("audio play failed", error);
        });
    } else {
      recordAudioStartedAt = performance.now();
    }
  }

  function switchVoiceWithStatic() {
    if (!recordAudioSystemActive || isSwitchingVoice) return;
    if (recordAudioStartedAt && performance.now() - recordAudioStartedAt < 1200) {
      window.clearTimeout(voiceSwitchTimer);
      voiceSwitchTimer = window.setTimeout(() => {
        switchVoiceWithStatic();
      }, 1200);
      return;
    }
    isSwitchingVoice = true;
    window.clearTimeout(voiceSwitchTimer);
    if (currentVoice) currentVoice.pause();
    state.recordTrackInfo = {
      title: "STATIC NOISE",
      sourceLabel: "Channel Drift",
      nowPlayingLabel: "Signal Switching",
    };
    showTrackInfo(state.recordTrackInfo);
    staticNoise.currentTime = 0;
    applyRecordAudioVolume();
    const noisePlay = staticNoise.play();
    if (noisePlay?.catch) {
      noisePlay.catch((error) => {
        console.error("audio play failed", error);
        isSwitchingVoice = false;
        const nextVoice = getNextVoice();
        pendingRecordVoiceData = nextVoice;
        hideTrackInfo();
        staticNoise.pause();
        staticNoise.currentTime = 0;
        playVoice(nextVoice);
      });
    }
    const noiseDurationMs = 500 + Math.random() * 500;
    staticNoiseTimer = window.setTimeout(() => {
      staticNoise.pause();
      staticNoise.currentTime = 0;
      isSwitchingVoice = false;
      if (!recordAudioSystemActive) return;
      const nextVoice = getNextVoice();
      playVoice(nextVoice);
    }, noiseDurationMs);
  }

  function stopRecordAudioSystem() {
    recordAudioSystemActive = false;
    isSwitchingVoice = false;
    recordAudioFadeLevel = 1;
    state.recordTrackInfo = null;
    pendingRecordVoiceData = null;
    window.clearTimeout(voiceSwitchTimer);
    window.clearTimeout(staticNoiseTimer);
    voiceSwitchTimer = null;
    staticNoiseTimer = null;
    if (currentVoice) {
      currentVoice.pause();
      currentVoice.currentTime = 0;
      currentVoice = null;
    }
    staticNoise.pause();
    staticNoise.currentTime = 0;
    currentVoiceIndex = -1;
    hideTrackInfo();
  }

  async function primeRecordAudio() {
    if (recordAudioPrimed) return;
    recordAudioPrimed = true;
    const primeAudio = async (audio) => {
      if (!audio) return;
      const previousMuted = audio.muted;
      const previousVolume = audio.volume;
      try {
        audio.load?.();
        audio.muted = true;
        audio.volume = 0;
        audio.currentTime = 0;
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
      } catch (error) {
        recordAudioPrimed = false;
      } finally {
        audio.muted = previousMuted;
        audio.volume = previousVolume;
      }
    };
    await Promise.all(
      voices.map((voiceData) => primeAudio(voiceData.audio)).concat(primeAudio(staticNoise))
    );
  }

  function retryPendingRecordAudio() {
    primeRecordAudio().finally(() => {
      if (!recordAudioSystemActive) return;
      if (pendingRecordVoiceData) {
        const voiceData = pendingRecordVoiceData;
        pendingRecordVoiceData = null;
        playVoice(voiceData);
        return;
      }
      if (isSwitchingVoice && staticNoise.paused) {
        staticNoise.currentTime = 0;
        applyRecordAudioVolume();
        const noisePlay = staticNoise.play();
        if (noisePlay?.catch) noisePlay.catch(() => {});
        return;
      }
      if (currentVoice?.paused) {
        currentVoice.currentTime = currentVoice.currentTime || 0;
        applyRecordAudioVolume();
        const voicePlay = currentVoice.play();
        if (voicePlay?.catch) voicePlay.catch(() => {});
      }
    });
  }

  function fadeOutRecordAudio(level = recordAudioFadeLevel) {
    recordAudioFadeLevel = clamp(level, 0, 1);
    applyRecordAudioVolume();
  }

  function showTrackInfo(voiceData) {
    const readout = state.root?.querySelector(".nvi-phase-readout");
    if (!readout || !voiceData) return;
    const nowPlayingLabel = voiceData.nowPlayingLabel || "Now Playing";
    readout.dataset.mode = "track";
    readout.classList.add("is-track-visible");
    readout.innerHTML = `
      <span class="nvi-track-kicker">${nowPlayingLabel}</span>
      <strong class="nvi-track-title">${voiceData.title}</strong>
      <span class="nvi-track-source">${
        voiceData.sourceLabel || "Voyager Relay"
      }</span>
    `;
  }

  function hideTrackInfo() {
    const readout = state.root?.querySelector(".nvi-phase-readout");
    if (!readout) return;
    readout.classList.remove("is-track-visible");
    readout.dataset.mode = "phase";
    readout.textContent = readoutForPhase(state.currentPhase || 0);
  }

  function restart() {
    clearRunningTimers();
    state.cycle = 0;
    state.cycleSpeed = 1;
    resetSceneForCycle();
    startAlienIntervention();
  }

  function clearRunningTimers() {
    state.timers.forEach((timer) => window.clearTimeout(timer));
    state.intervals.forEach((interval) => window.clearInterval(interval));
    state.timers = [];
    state.intervals = [];
  }

  initScene();
  startAlienIntervention();

  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "v") restart();
    retryPendingRecordAudio();
  });
  window.addEventListener("pointerdown", retryPendingRecordAudio, {
    passive: true,
  });
  window.addEventListener("touchstart", retryPendingRecordAudio, {
    passive: true,
  });
})();
