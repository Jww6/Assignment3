function find(id){
  return document.getElementById(id);
}

const stages = ["cover", "colour", "draw", "note", "memory"];
const palette = [
  { name: "Peony", tint: "#f2b9ca", ink: "#cf779b" },
  { name: "Buttercream", tint: "#f8dfa0", ink: "#d4a440" },
  { name: "Mist", tint: "#bdd0f4", ink: "#7896d3" },
  { name: "Mint", tint: "#c7dfcb", ink: "#76a88a" },
  { name: "Lilac", tint: "#dbcbef", ink: "#a184c5" },
  { name: "Peach", tint: "#f5cab3", ink: "#d59175" }
];
const brushPalette = palette.slice();

brushPalette.push({ 
    name: "Plum", 
    ink: "#614867" 
});

const canvas = find("drawing");
const ctx = canvas.getContext("2d");
const size = find("brushSize");
const note = find("diaryText");
const seal = find("seal");
const music = find("music");
const artWidth = canvas.width;
const artHeight = canvas.height;
const actions = [];
let stage;
let mood;
let brushColour;
let isErasing = false;
let activeStroke = null;
let pointerId = null;
let entryDate = new Date();

function dateLabel(date) {
    return date.toLocaleDateString("en-CA", {
        month: "long",
        day: "numeric",
        year: "numeric"
    });
}

const localDate = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  .map((value) => String(value).padStart(2, "0")).join("-");

function show(next) {
    finishStroke();
    stage = next;
    document.body.dataset.stage = next;
    for (let i = 0; i < stages.length; i++) {
        if (stages[i] === next) {
            find(stages[i]).hidden = false;
        } else {
            find(stages[i]).hidden = true;
        }
    }
    if (next === "note") {
        find("drawingPreview").src = makeArtwork().toDataURL();
    }
    window.scrollTo(0, 0);
}

find("start").addEventListener("click", () => {
  if (!mood) entryDate = new Date();
  show("colour");
});
document.querySelectorAll("[data-go]").forEach((button) => {
  button.addEventListener("click", () => show(button.dataset.go));
});

function setInk(ink, erase = false) {
  brushColour = ink;
  isErasing = erase;
  find("brush").setAttribute("aria-pressed", String(!erase));
  find("eraser").setAttribute("aria-pressed", String(erase));
  find("customColour").value = ink;
  find("brushColours").querySelectorAll("button").forEach((button) => {
    button.setAttribute("aria-pressed", String(!erase && button.dataset.ink === ink));
  });
}

function chooseMood(colour, button) {
    const box = button.getBoundingClientRect();
    mood = colour;
    document.documentElement.style.setProperty("--mood", colour.tint);
    document.querySelectorAll("[data-mood-name]").forEach(function (label) {
        label.textContent = colour.name;
    });
    setInk(colour.ink);
    show("draw");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const bloom = document.createElement("div");
        bloom.className = "colour-bloom";
        bloom.style.background = colour.tint;
        bloom.style.left = box.left + box.width / 2 + "px";
        bloom.style.top = box.top + box.height / 2 + "px";
        document.body.append(bloom);
        setTimeout(function () {
            bloom.remove();
        }, 540);
    }
}

palette.forEach((colour) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "mood-option";
  button.style.setProperty("--swatch", colour.tint);
  const swatch = document.createElement("i");
  swatch.setAttribute("aria-hidden", "true");
  button.append(swatch, colour.name);
  find("moodColours").append(button);
  button.addEventListener("click", () => chooseMood(colour, swatch));
});

brushPalette.forEach((colour) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "brush-pick";
  button.dataset.ink = colour.ink;
  button.title = colour.name;
  button.setAttribute("aria-label", colour.name);
  button.style.setProperty("--swatch", colour.ink);
  find("brushColours").append(button);
  button.addEventListener("click", () => setInk(colour.ink));
});
find("customColour").addEventListener("input", (event) => setInk(event.target.value));
find("brush").addEventListener("click", () => setInk(brushColour));
find("eraser").addEventListener("click", () => setInk(brushColour, true));

function paintSegment(stroke, from, to) {
  if (stroke.erase) {
    ctx.globalCompositeOperation = "destination-out";
} else {
    ctx.globalCompositeOperation = "source-over";
}
  ctx.strokeStyle = stroke.colour;
  ctx.fillStyle = stroke.colour;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (!from) {
    ctx.arc(to.x, to.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
}

function updateDrawingTools() {
    let hasStrokes = false;
    if (actions.length > 0) {
        const lastAction = actions[actions.length - 1];
        if (lastAction.kind !== "clear") {
            hasStrokes = true;
        }
    }
    find("canvasHint").hidden = hasStrokes || activeStroke !== null;
    find("undo").disabled = actions.length === 0;
    find("clear").disabled = !hasStrokes;
}

function replay() {
  ctx.clearRect(0, 0, artWidth, artHeight);
  for (const action of actions) {
    if (action.kind === "clear") {
      ctx.clearRect(0, 0, artWidth, artHeight);
      continue;
    }
    action.points.forEach((point, index) => paintSegment(action, action.points[index - 1], point));
  }
  updateDrawingTools();
}

function startStroke(point) {
  activeStroke = {
    kind: "stroke", colour: brushColour, erase: isErasing,
    width: Number(size.value), points: []
  };
  extendStroke(point);
  updateDrawingTools();
}

function extendStroke(point) {
    const points = activeStroke.points;
    const last = points[points.length - 1];
    if (last && last.x === point.x && last.y === point.y) {
        return;
    }
    paintSegment(activeStroke, last, point);
    points.push(point);
}

function finishStroke() {
  if (activeStroke) {
    actions.push(activeStroke);
    activeStroke = null;
  }
  if (pointerId !== null && canvas.hasPointerCapture(pointerId)) {
    canvas.releasePointerCapture(pointerId);
  }
  pointerId = null;
  if (stage === "draw") updateDrawingTools();
}

function pointerPoint(event, rect) {
  return {
    x: (event.clientX - rect.left) * artWidth / rect.width,
    y: (event.clientY - rect.top) * artHeight / rect.height
  };
}

canvas.addEventListener("pointerdown", (event) => {
  if (pointerId !== null || event.button !== 0) return;
  finishStroke();
  pointerId = event.pointerId;
  canvas.setPointerCapture(pointerId);
  startStroke(pointerPoint(event, canvas.getBoundingClientRect()));
});
canvas.addEventListener("pointermove", function (event) {
    if (event.pointerId !== pointerId || !activeStroke) {
        return;
    }
    const rect = canvas.getBoundingClientRect();
    extendStroke(pointerPoint(event, rect));
});
canvas.addEventListener("pointerup", (event) => {
  if (event.pointerId !== pointerId || !activeStroke) return;
  extendStroke(pointerPoint(event, canvas.getBoundingClientRect()));
  finishStroke();
});
["pointercancel", "lostpointercapture"].forEach((type) => {
  canvas.addEventListener(type, (event) => {
    if (event.pointerId === pointerId) finishStroke();
  });
});

find("undo").addEventListener("click", () => {
  finishStroke();
  actions.pop();
  replay();
});
find("clear").addEventListener("click", () => {
  finishStroke();
  actions.push({ kind: "clear" });
  replay();
});
find("toNote").addEventListener("click", () => show("note"));

function makeArtwork() {
    const paper = document.createElement("canvas");
    paper.width = artWidth;
    paper.height = artHeight;
    const ink = paper.getContext("2d");
    ink.fillStyle = "#fffdf8";
    ink.fillRect(0, 0, artWidth, artHeight);
    ink.drawImage(canvas, 0, 0);
    return paper;
}

function revealMemory() {
    if (stage !== "note") return;
    find("memoryDrawing").src = makeArtwork().toDataURL();
    find("memoryDate").dateTime = localDate(entryDate);
    find("memoryDate").textContent = dateLabel(entryDate);
    find("memoryNote").textContent = note.value.trim();
    find("memoryNote").hidden = !note.value.trim();
    find("envelope").hidden = false;
    find("memoryCard").hidden = true;
    find("memoryActions").hidden = true;
    show("memory");
}

seal.addEventListener("click", revealMemory);
find("envelope").addEventListener("click", function () {
    find("envelope").hidden = true;
    find("memoryCard").hidden = false;
    find("memoryActions").hidden = false;
});

find("newEntry").addEventListener("click", () => {
  actions.length = 0;
  note.value = "";
  mood = null;
  entryDate = new Date();
  document.documentElement.style.removeProperty("--mood");
  replay();
  show("cover");
});

function wrapNote(context, text, width) {
    if (!text) return [];
    const lines = [];
    let line = "";
    for (let character of text) {
        if (character === "\n") {
            lines.push(line);
            line = "";
        } else if (context.measureText(line + character).width > width) {
            lines.push(line);
            line = character;
        } else {
            line += character;
        }
    }
    lines.push(line);
    return lines;
}

find("download").addEventListener("click", () => {
  const card = document.createElement("canvas");
  const margin = 44;
  const noteFont = '27px Georgia, "PingFang SC", serif';
  const ink = card.getContext("2d");
  ink.font = noteFont;
  const lines = wrapNote(ink, note.value.trim(), artWidth);
  card.width = artWidth + margin * 2;
  card.height = 155 + artHeight + (lines.length ? lines.length * 38 + 10 : 0);
  ink.fillStyle = "#fff9f3";
  ink.fillRect(0, 0, card.width, card.height);
  ink.fillStyle = "#413045";
  ink.font = "italic 42px Georgia, serif";
  ink.fillText("A colour for today.", margin, 62);
  ink.font = "20px system-ui, sans-serif";
  ink.fillText(dateLabel(entryDate), margin, 95);
  ink.fillStyle = mood.ink;
  ink.textAlign = "right";
  ink.fillText(mood.name, card.width - margin, 95);
  ink.textAlign = "left";
  ink.drawImage(makeArtwork(), margin, 114);
  ink.strokeStyle = "#e8dbe5";
  ink.strokeRect(margin, 114, artWidth, artHeight);
  ink.fillStyle = "#413045";
  ink.font = noteFont;
  lines.forEach((line, index) => ink.fillText(line, margin, 720 + index * 38));
  const link = document.createElement("a");
  link.href = card.toDataURL("image/png");
  link.download = `emotional-diary-${localDate(entryDate)}.png`;
  link.click();
});

music.volume = 0.38;
find("musicButton").addEventListener("click", function () {

    if (music.paused) {
        music.play().then(function () {
            find("musicButton").textContent = "Sound on";
        }).catch(function () {
            find("musicButton").textContent = "Sound unavailable";
        });
    } else {
        music.pause();
        find("musicButton").textContent = "Sound off";
    }
});

setInk(palette[0].ink);
updateDrawingTools();
show("cover");