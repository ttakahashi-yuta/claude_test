(() => {
  "use strict";

  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;

  const COLORS = {
    I: "#4dd0e1",
    J: "#4d7cff",
    L: "#ff9f43",
    O: "#ffe14d",
    S: "#5dea6e",
    T: "#c56dff",
    Z: "#ff5d5d",
  };

  // Each shape defined for 4 rotation states (SRS-like simplified).
  const SHAPES = {
    I: [
      [[0,1],[1,1],[2,1],[3,1]],
      [[2,0],[2,1],[2,2],[2,3]],
      [[0,2],[1,2],[2,2],[3,2]],
      [[1,0],[1,1],[1,2],[1,3]],
    ],
    J: [
      [[0,0],[0,1],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[1,2]],
      [[0,1],[1,1],[2,1],[2,2]],
      [[1,0],[1,1],[1,2],[0,2]],
    ],
    L: [
      [[2,0],[0,1],[1,1],[2,1]],
      [[1,0],[1,1],[1,2],[2,2]],
      [[0,1],[1,1],[2,1],[0,2]],
      [[0,0],[1,0],[1,1],[1,2]],
    ],
    O: [
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
      [[1,0],[2,0],[1,1],[2,1]],
    ],
    S: [
      [[1,0],[2,0],[0,1],[1,1]],
      [[1,0],[1,1],[2,1],[2,2]],
      [[1,1],[2,1],[0,2],[1,2]],
      [[0,0],[0,1],[1,1],[1,2]],
    ],
    T: [
      [[1,0],[0,1],[1,1],[2,1]],
      [[1,0],[1,1],[2,1],[1,2]],
      [[0,1],[1,1],[2,1],[1,2]],
      [[1,0],[0,1],[1,1],[1,2]],
    ],
    Z: [
      [[0,0],[1,0],[1,1],[2,1]],
      [[2,0],[1,1],[2,1],[1,2]],
      [[0,1],[1,1],[1,2],[2,2]],
      [[1,0],[0,1],[1,1],[0,2]],
    ],
  };

  const KICKS = [
    [0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [0, 1],
  ];

  const LINE_SCORES = [0, 100, 300, 500, 800];

  function createBag() {
    const pieces = Object.keys(SHAPES);
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    return pieces;
  }

  class Piece {
    constructor(type) {
      this.type = type;
      this.rotation = 0;
      this.x = 3;
      this.y = -2;
    }
    cells(rotation = this.rotation) {
      return SHAPES[this.type][rotation].map(([cx, cy]) => [this.x + cx, this.y + cy]);
    }
  }

  class Game {
    constructor() {
      this.boardCanvas = document.getElementById("board-canvas");
      this.boardCtx = this.boardCanvas.getContext("2d");
      this.nextCanvas = document.getElementById("next-canvas");
      this.nextCtx = this.nextCanvas.getContext("2d");
      this.holdCanvas = document.getElementById("hold-canvas");
      this.holdCtx = this.holdCanvas.getContext("2d");

      this.scoreEl = document.getElementById("score");
      this.levelEl = document.getElementById("level");
      this.linesEl = document.getElementById("lines");
      this.overlay = document.getElementById("overlay");
      this.overlayTitle = document.getElementById("overlay-title");
      this.overlaySub = document.getElementById("overlay-sub");
      this.overlayBtn = document.getElementById("overlay-btn");

      this.reset();
      this.bindInput();
      this.showOverlay("WEB テトリス", "Enter または スタートボタンで開始", "スタート");
      this.render();
    }

    reset() {
      this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      this.bag = createBag();
      this.nextQueue = [this.bag.shift(), this.bag.shift(), this.bag.shift()];
      this.refillBag();
      this.current = new Piece(this.nextQueue.shift());
      this.refillBag();
      this.nextQueue.push(this.bag.shift());
      this.holdType = null;
      this.canHold = true;
      this.score = 0;
      this.level = 1;
      this.lines = 0;
      this.dropInterval = 1000;
      this.dropTimer = 0;
      this.lastTime = 0;
      this.running = false;
      this.paused = false;
      this.gameOver = false;
      this.updateStats();
    }

    refillBag() {
      if (this.bag.length < 4) {
        this.bag.push(...createBag());
      }
    }

    start() {
      if (this.gameOver) this.reset();
      this.running = true;
      this.paused = false;
      this.hideOverlay();
      this.lastTime = performance.now();
      requestAnimationFrame(this.loop.bind(this));
    }

    togglePause() {
      if (!this.running || this.gameOver) return;
      this.paused = !this.paused;
      if (this.paused) {
        this.showOverlay("PAUSED", "P キーで再開", "再開");
      } else {
        this.hideOverlay();
        this.lastTime = performance.now();
        requestAnimationFrame(this.loop.bind(this));
      }
    }

    showOverlay(title, sub, btnText) {
      this.overlayTitle.textContent = title;
      this.overlaySub.textContent = sub || "";
      this.overlayBtn.textContent = btnText || "スタート";
      this.overlay.classList.remove("hidden");
    }

    hideOverlay() {
      this.overlay.classList.add("hidden");
    }

    loop(time) {
      if (!this.running || this.paused) return;
      const delta = time - this.lastTime;
      this.lastTime = time;
      this.dropTimer += delta;
      if (this.dropTimer > this.dropInterval) {
        this.dropTimer = 0;
        this.softDrop(false);
      }
      this.render();
      if (this.running && !this.paused) {
        requestAnimationFrame(this.loop.bind(this));
      }
    }

    isValid(piece, rotation, x, y) {
      const shape = SHAPES[piece.type][rotation];
      for (const [cx, cy] of shape) {
        const bx = x + cx;
        const by = y + cy;
        if (bx < 0 || bx >= COLS || by >= ROWS) return false;
        if (by < 0) continue;
        if (this.board[by][bx]) return false;
      }
      return true;
    }

    move(dx) {
      if (!this.active()) return;
      if (this.isValid(this.current, this.current.rotation, this.current.x + dx, this.current.y)) {
        this.current.x += dx;
        this.render();
      }
    }

    rotate(dir) {
      if (!this.active()) return;
      const newRotation = (this.current.rotation + dir + 4) % 4;
      for (const [kx, ky] of KICKS) {
        if (this.isValid(this.current, newRotation, this.current.x + kx, this.current.y + ky)) {
          this.current.rotation = newRotation;
          this.current.x += kx;
          this.current.y += ky;
          this.render();
          return;
        }
      }
    }

    softDrop(byUser) {
      if (!this.active()) return;
      if (this.isValid(this.current, this.current.rotation, this.current.x, this.current.y + 1)) {
        this.current.y += 1;
        if (byUser) {
          this.score += 1;
          this.updateStats();
        }
        this.dropTimer = 0;
        this.render();
      } else {
        this.lockPiece();
      }
    }

    hardDrop() {
      if (!this.active()) return;
      let dist = 0;
      while (this.isValid(this.current, this.current.rotation, this.current.x, this.current.y + 1)) {
        this.current.y += 1;
        dist += 1;
      }
      this.score += dist * 2;
      this.updateStats();
      this.lockPiece();
    }

    ghostY() {
      let y = this.current.y;
      while (this.isValid(this.current, this.current.rotation, this.current.x, y + 1)) {
        y += 1;
      }
      return y;
    }

    hold() {
      if (!this.active() || !this.canHold) return;
      const currentType = this.current.type;
      if (this.holdType) {
        this.current = new Piece(this.holdType);
      } else {
        this.current = new Piece(this.nextQueue.shift());
        this.refillBag();
        this.nextQueue.push(this.bag.shift());
      }
      this.holdType = currentType;
      this.canHold = false;
      if (!this.isValid(this.current, this.current.rotation, this.current.x, this.current.y)) {
        this.endGame();
      }
      this.render();
    }

    lockPiece() {
      const cells = this.current.cells();
      for (const [x, y] of cells) {
        if (y < 0) {
          this.endGame();
          return;
        }
        this.board[y][x] = COLORS[this.current.type];
      }
      const cleared = this.clearLines();
      if (cleared > 0) {
        this.lines += cleared;
        this.score += LINE_SCORES[cleared] * this.level;
        this.level = 1 + Math.floor(this.lines / 10);
        this.dropInterval = Math.max(100, 1000 - (this.level - 1) * 80);
        this.updateStats();
      }
      this.current = new Piece(this.nextQueue.shift());
      this.refillBag();
      this.nextQueue.push(this.bag.shift());
      this.canHold = true;
      if (!this.isValid(this.current, this.current.rotation, this.current.x, this.current.y)) {
        this.endGame();
      }
      this.render();
    }

    clearLines() {
      let cleared = 0;
      for (let y = ROWS - 1; y >= 0; y--) {
        if (this.board[y].every((cell) => cell)) {
          this.board.splice(y, 1);
          this.board.unshift(Array(COLS).fill(null));
          cleared += 1;
          y += 1;
        }
      }
      return cleared;
    }

    endGame() {
      this.running = false;
      this.gameOver = true;
      this.showOverlay("GAME OVER", `スコア: ${this.score}\nもう一度プレイするにはボタンを押してください`, "リトライ");
    }

    active() {
      return this.running && !this.paused && !this.gameOver;
    }

    updateStats() {
      this.scoreEl.textContent = this.score;
      this.levelEl.textContent = this.level;
      this.linesEl.textContent = this.lines;
    }

    render() {
      this.drawBoard();
      this.drawNext();
      this.drawHold();
    }

    drawCell(ctx, x, y, color, size) {
      ctx.fillStyle = color;
      ctx.fillRect(x * size, y * size, size, size);
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x * size + 1, y * size + 1, size - 2, size - 2);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(x * size, y * size, size, size * 0.25);
    }

    drawBoard() {
      const ctx = this.boardCtx;
      ctx.clearRect(0, 0, this.boardCanvas.width, this.boardCanvas.height);

      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * CELL, 0);
        ctx.lineTo(x * CELL, ROWS * CELL);
        ctx.stroke();
      }
      for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * CELL);
        ctx.lineTo(COLS * CELL, y * CELL);
        ctx.stroke();
      }

      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const cell = this.board[y][x];
          if (cell) this.drawCell(ctx, x, y, cell, CELL);
        }
      }

      if (this.active() || this.paused) {
        const ghostY = this.ghostY();
        ctx.globalAlpha = 0.25;
        for (const [cx, cy] of this.current.cells()) {
          const gy = cy + (ghostY - this.current.y);
          if (gy >= 0) this.drawCell(ctx, cx, gy, COLORS[this.current.type], CELL);
        }
        ctx.globalAlpha = 1;

        for (const [x, y] of this.current.cells()) {
          if (y >= 0) this.drawCell(ctx, x, y, COLORS[this.current.type], CELL);
        }
      }
    }

    drawPreviewPiece(ctx, canvas, type, size) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!type) return;
      const shape = SHAPES[type][0];
      const xs = shape.map((c) => c[0]);
      const ys = shape.map((c) => c[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = (maxX - minX + 1) * size;
      const h = (maxY - minY + 1) * size;
      const offsetX = (canvas.width - w) / 2 - minX * size;
      const offsetY = (canvas.height / (canvas === this.holdCanvas ? 1 : 3) - h) / 2 - minY * size;
      return { offsetX, offsetY };
    }

    drawNext() {
      const ctx = this.nextCtx;
      ctx.clearRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
      const size = 22;
      const slotHeight = this.nextCanvas.height / 3;
      this.nextQueue.slice(0, 3).forEach((type, i) => {
        const shape = SHAPES[type][0];
        const xs = shape.map((c) => c[0]);
        const ys = shape.map((c) => c[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const w = (maxX - minX + 1) * size;
        const h = (maxY - minY + 1) * size;
        const offsetX = (this.nextCanvas.width - w) / 2 - minX * size;
        const offsetY = i * slotHeight + (slotHeight - h) / 2 - minY * size;
        for (const [cx, cy] of shape) {
          ctx.save();
          ctx.translate(offsetX, offsetY);
          this.drawCell(ctx, cx, cy, COLORS[type], size);
          ctx.restore();
        }
      });
    }

    drawHold() {
      const ctx = this.holdCtx;
      ctx.clearRect(0, 0, this.holdCanvas.width, this.holdCanvas.height);
      if (!this.holdType) return;
      const size = 22;
      const shape = SHAPES[this.holdType][0];
      const xs = shape.map((c) => c[0]);
      const ys = shape.map((c) => c[1]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minY = Math.min(...ys), maxY = Math.max(...ys);
      const w = (maxX - minX + 1) * size;
      const h = (maxY - minY + 1) * size;
      const offsetX = (this.holdCanvas.width - w) / 2 - minX * size;
      const offsetY = (this.holdCanvas.height - h) / 2 - minY * size;
      ctx.globalAlpha = this.canHold ? 1 : 0.4;
      for (const [cx, cy] of shape) {
        ctx.save();
        ctx.translate(offsetX, offsetY);
        this.drawCell(ctx, cx, cy, COLORS[this.holdType], size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    bindInput() {
      const keyActions = {
        ArrowLeft: () => this.move(-1),
        ArrowRight: () => this.move(1),
        ArrowDown: () => this.softDrop(true),
        ArrowUp: () => this.rotate(1),
        KeyX: () => this.rotate(1),
        KeyZ: () => this.rotate(-1),
        Space: () => this.hardDrop(),
        KeyC: () => this.hold(),
        KeyP: () => this.togglePause(),
      };

      document.addEventListener("keydown", (e) => {
        if (e.code === "KeyP") {
          e.preventDefault();
          this.togglePause();
          return;
        }
        if (e.code === "Enter" && !this.running) {
          e.preventDefault();
          this.start();
          return;
        }
        if (!this.active()) return;
        const action = keyActions[e.code];
        if (action) {
          e.preventDefault();
          action();
        }
      });

      this.overlayBtn.addEventListener("click", () => {
        if (this.paused) {
          this.togglePause();
        } else {
          this.start();
        }
      });

      const touchActions = {
        left: () => this.move(-1),
        right: () => this.move(1),
        rotateLeft: () => this.rotate(-1),
        rotateRight: () => this.rotate(1),
        softDrop: () => this.softDrop(true),
        hardDrop: () => this.hardDrop(),
        hold: () => this.hold(),
        pause: () => this.togglePause(),
      };

      document.getElementById("touch-controls").addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        const action = touchActions[btn.dataset.action];
        if (action) {
          if (btn.dataset.action !== "pause" && !this.active()) return;
          action();
        }
      });
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    new Game();
  });
})();
