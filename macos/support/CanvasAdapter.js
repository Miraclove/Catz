// Record the Canvas 2D operations used by the shared Catz renderer. Paths and
// transforms are kept separate so Core Graphics sees the original curves.
(() => {
  const identity = [1, 0, 0, 1, 0, 0];

  class Matrix {
    constructor(values = identity) {
      [this.a, this.b, this.c, this.d, this.e, this.f] = values;
    }

    get values() { return [this.a, this.b, this.c, this.d, this.e, this.f]; }

    multiply(other) {
      const [a, b, c, d, e, f] = this.values;
      const [g, h, i, j, k, l] = other.values;
      return new Matrix([a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j,
        a * k + c * l + e, b * k + d * l + f]);
    }

    translate(x, y) { return this.multiply(new Matrix([1, 0, 0, 1, x, y])); }
    scale(x, y) { return this.multiply(new Matrix([x, 0, 0, y, 0, 0])); }
    rotate(angle) {
      const cos = Math.cos(angle), sin = Math.sin(angle);
      return this.multiply(new Matrix([cos, sin, -sin, cos, 0, 0]));
    }

    inverse() {
      const [a, b, c, d, e, f] = this.values;
      const determinant = a * d - b * c;
      return new Matrix([d, -b, -c, a, c * f - d * e, b * e - a * f].map(x => x / determinant));
    }
  }

  const pathMethods = ["moveTo", "lineTo", "bezierCurveTo", "quadraticCurveTo", "arc", "arcTo", "ellipse",
    "rect", "roundRect", "closePath"];

  class Path {
    constructor(source) { this.parts = source ? [...source.parts] : []; }
    addPath(path, matrix = new Matrix()) {
      const { a = 1, b = 0, c = 0, d = 1, e = 0, f = 0 } = matrix;
      this.parts.push({ kind: "addPath", parts: [...path.parts], transform: [a, b, c, d, e, f] });
    }
  }

  for (const kind of pathMethods) {
    Path.prototype[kind] = function (...values) { this.parts.push({ kind, values }); };
  }

  class Gradient {
    constructor(kind, values) {
      this.kind = kind;
      this.values = values;
      this.stops = [];
    }
    addColorStop(offset, color) { this.stops.push({ offset, color }); }
  }

  class Recorder {
    constructor(canvas) {
      this.canvas = canvas;
      this.commands = [];
      this.stack = [];
      this.matrix = new Matrix();
      this.path = new Path();
      this.state = {
        fillStyle: "#000000", strokeStyle: "#000000", lineWidth: 1, lineJoin: "miter", lineCap: "butt",
        globalAlpha: 1, shadowColor: "#00000000", shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
        font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic",
      };
    }

    save() {
      this.stack.push({ matrix: this.matrix, state: { ...this.state } });
      this.commands.push({ kind: "save" });
    }
    restore() {
      const record = this.stack.pop();
      if (!record) return;
      this.matrix = record.matrix;
      this.state = record.state;
      this.commands.push({ kind: "restore" });
    }
    setTransform(...values) { this.matrix = new Matrix(values); }
    transform(...values) { this.matrix = this.matrix.multiply(new Matrix(values)); }
    getTransform() { return this.matrix; }
    translate(x, y) { this.matrix = this.matrix.translate(x, y); }
    scale(x, y) { this.matrix = this.matrix.scale(x, y); }
    rotate(angle) { this.matrix = this.matrix.rotate(angle); }
    beginPath() { this.path = new Path(); }
    createLinearGradient(...values) { return new Gradient("linear", values); }
    createRadialGradient(...values) { return new Gradient("radial", values); }
    clearRect(...values) { this.commands.push({ kind: "clear", values, transform: this.matrix.values }); }
    fill(...options) { this.drawPath("fill", ...options); }
    stroke(...options) { this.drawPath("stroke", ...options); }
    clip(...options) { this.drawPath("clip", ...options); }

    fillRect(x, y, width, height) {
      const rect = new Path();
      rect.rect(x, y, width, height);
      this.fill(rect);
    }

    drawPath(kind, path, rule) {
      const external = path instanceof Path;
      const { shadowOffsetX, shadowOffsetY, shadowBlur } = this.state;
      // Catz paints fur with a shadow from a path moved beyond the canvas.
      // The release's Canvas gives that shadow the full opacity of its color.
      const furShadow = kind === "fill" && shadowOffsetX === this.canvas.width + 16
        && shadowOffsetY === 0 && shadowBlur > 0;
      this.commands.push({
        kind, parts: [...(external ? path : this.path).parts], external,
        rule: external ? rule : path, furShadow,
        transform: this.matrix.values, style: { ...this.state },
      });
    }

    fillText(text, x, y) {
      this.commands.push({ kind: "text", text, values: [x, y], transform: this.matrix.values, style: { ...this.state } });
    }
    measureText(text) { return { width: globalThis.catzMeasureText(this.font, text) }; }
    takeCommands() {
      if (this.stack.length) throw new Error("Unbalanced Catz drawing state");
      return this.commands.splice(0);
    }
  }

  for (const kind of pathMethods) {
    Recorder.prototype[kind] = function (...values) {
      this.path.parts.push({ kind, values, transform: this.matrix.values });
    };
  }

  for (const key of Object.keys(new Recorder({}).state)) {
    Object.defineProperty(Recorder.prototype, key, {
      get() { return this.state[key]; },
      set(value) { this.state[key] = value; },
    });
  }

  globalThis.Path2D = Path;
  globalThis.DOMMatrix = Matrix;
  globalThis.window = { devicePixelRatio: 1, addEventListener() {} };
  globalThis.document = {
    documentElement: {}, body: null, querySelector: () => null,
    createElement: () => ({ relList: { supports: () => true } }),
  };
  globalThis.catzMakeCanvas = (width, height) => {
    const canvas = { width, height, style: {} };
    const context = new Recorder(canvas);
    canvas.getContext = () => context;
    return canvas;
  };
})();
