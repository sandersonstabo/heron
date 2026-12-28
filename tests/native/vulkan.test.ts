import { spawn } from "node:child_process";
import { once } from "node:events";
import { chmodSync, copyFileSync, cpSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Array, Effect } from "effect";
import { beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { compiler, new_path, run, write_files, type Files } from "../heron.ts";

const distribution = process.env["HERON_VULKAN"] ?? "";
const windows = process.env["HERON_VULKAN_WINDOW"] ?? "";
const driver = process.env["VK_DRIVER_FILES"] ?? "/usr/share/vulkan/icd.d/lvp_icd.json";
const read = (path: string) => Effect.runSync(Effect.try(() => readFileSync(path, "utf8")));
const library = (name: string) => read("packages/vulkan/src/" + name + ".heron");
const source = library("main");
const renderer = library("drawing");
const scene = library("scene");

const source_folder = (files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = write_files({ "scene.heron": scene, "shader.heron": library("shader"), "triangle.wgsl": read("packages/vulkan/src/triangle.wgsl"), ...files });
    cpSync("packages/vulkan/src/shader", join(root, "shader"), { recursive: true });
    return root;
  }));

const project = (location: string, files: Files) =>
  Effect.runSync(Effect.try(() => {
    const root = source_folder(files);
    chmodSync(root, 0o700);
    copyFileSync(join(location, "heron.native"), join(root, "heron.native"));
    cpSync(join(location, "vendor"), join(root, "vendor"), { recursive: true });
    return root;
  }));

const built = (root: string, profile: string) => {
  const path = join(root, "app");
  const result = run("env", "", "PATH=", compiler(), "build", "--profile=" + profile, join(root, "main.heron"), path);
  expect(result.status, result.stderr).toBe(0);
  return path;
};

const program = (profile: string, main = source, drawing = renderer) => {
  const root = project(distribution, { "main.heron": main, "drawing.heron": drawing });
  const path = built(root, profile);
  return (image: string, icd = driver) =>
    run("env", "", "-u", "DISPLAY", "-u", "WAYLAND_DISPLAY", "-u", "VK_ICD_FILENAMES", "XDG_RUNTIME_DIR=" + root, "VK_DRIVER_FILES=" + icd, "LP_NUM_THREADS=2", path, image);
};

const ink = (i: number) => [i % 11 / 10, i % 7 / 6, i % 5 / 4];
const batch = (n: number) => {
  const cleared = n - n % 13;
  const shape = (i: number) => [i, i + 3, 2 * i].flatMap((v) => [2 * (v - 5) / (n + 1) - 1, 1 - 2 * (v * v / 9) / (n + 7), ...ink(v)]);
  const values = [...ink(cleared), 1, 0, ...Array.range(0, n).slice(cleared + 1).flatMap(shape)];
  const bytes = Buffer.alloc(4 * values.length);
  values.forEach((value, i) => bytes.writeFloatLE(value, i * 4));
  bytes.writeUInt32LE(3 * (n - cleared), 16);
  return bytes;
};

test.each(["debug", "release"])("the %s encoder preserves draw order, logical coordinates and only the last clear", (profile) => {
  const root = source_folder({ "main.heron": read("tests/native/vulkan/commands.heron") });
  const expected = Buffer.concat(Array.range(0, 64).map(batch));
  const result = run(built(root, profile));
  expect(result.status, result.stderr).toBe(0);
  expect(result.bytes.length).toBe(expected.length);
  expect(result.bytes.findIndex((value, i) => value !== expected[i])).toBe(-1);
});

const samples = [[3, 1], [7, 3], [1, 5], [5, 7]] as const;

const first_difference = (pixels: Buffer, width: number, height: number) => {
  const peak = Math.round(0.09 * height * 256);
  const base = Math.round(0.86 * height * 256);
  const half = Math.round(0.37 * width * 256);
  for (let y = 0; y < height; y++) {
    const top = (0.72 - (2 * (y + 0.5) / height - 1)) / 1.54;
    for (let x = 0; x < width; x++) {
      const offset = 4 * (y * width + x);
      let covered = 0;
      for (const [sx, sy] of samples) {
        const px = (x - width / 2) * 256 + sx * 32;
        const py = y * 256 + sy * 32;
        if (py < base && Math.abs(px) * (base - peak) <= half * (py - peak)) covered++;
      }
      if (covered === 0) {
        if (pixels.readUInt32BE(offset) !== 0x091021ff) return `wrong background at (${x}, ${y})`;
        continue;
      }
      const right = (1 - top + (2 * (x + 0.5) / width - 1) / 0.74) / 2;
      const left = 1 - top - right;
      const channel = (i: number, background: number, value: number) => {
        const resolved = (background * (4 - covered) + Math.round(255 * value) * covered) / 4;
        return Math.abs(pixels.readUInt8(offset + i) - Math.round(resolved));
      };
      const error = Math.max(
        channel(0, 9, top + 0.04 * left + right),
        channel(1, 16, 0.19 * top + 0.91 * left + 0.78 * right),
        channel(2, 33, 0.52 * top + 0.91 * left + 0.08 * right));
      if (error > 1 || pixels.readUInt8(offset + 3) !== 255) return `wrong triangle at (${x}, ${y})`;
    }
  }
  return undefined;
};

const check_image = (path: string) => {
  const png = Effect.runSync(Effect.try(() => readFileSync(path)));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([768, 640]);
  const decoded = run("convert", "", path, "-depth", "8", "rgba:-");
  expect(decoded.status, decoded.stderr).toBe(0);
  expect(decoded.bytes.length).toBe(768 * 640 * 4);
  expect(first_difference(decoded.bytes, 768, 640)).toBeUndefined();
};

describe.each(["debug", "release"])("Vulkan through lavapipe in a %s build", { skip: distribution === "" }, (profile) => {
  test("all pixels match the four-sample coverage and interpolated colours without a window", () => {
    const draw = program(profile);
    const image = new_path("image.png");
    const missing = draw(image, new_path("missing.json"));
    expect(missing).toMatchObject({ status: 1, stderr: expect.stringContaining("vkCreateInstance failed") });
    expect(existsSync(image)).toBe(false);
    const result = draw(image);
    expect(result).toMatchObject({ status: 0, stdout: expect.stringMatching(/llvmpipe|lavapipe/iu), stderr: "" });
    check_image(image);
  });

  test("overlapping triangles cover a shared edge and later commands cover earlier ones", () => {
    const draw = program(profile, read("tests/native/vulkan/layers.heron"));
    const result = draw("");
    expect(result.status, result.stderr).toBe(0);
    const row = "ff0000ff".repeat(13) + "00ff00ff".repeat(18) + "0000ffff".repeat(6);
    expect(result.bytes.toString("hex")).toBe(row.repeat(23));
  });

  test("readback survives growing and reusing the vertex buffer and clearing the scene", () => {
    const several = renderer.replace("use scene (Command, draw)", "use scene (Command, draw, example)\nuse std/data/list (rest_of)").replace("    ← gpu @ close_renderer\n    ! (name, pixels)", `    commands = example width height
    more = draw width height (commands ⧺ rest_of (example width height))
    (gpu, larger) ← (gpu, pipeline more, payload more) @ draw_scene
    (gpu, again) ← (gpu, pipeline frame, payload frame) @ draw_scene
    (gpu, blank) ← (gpu, pipeline frame, payload (draw width height [])) @ draw_scene
    ← gpu @ close_renderer
    ! (pixels = larger ∧ pixels = again ∧ pixels ≠ blank ▷ (True ↦ name; False ↦ "corrupt image"), pixels)`);
    expect(several).not.toBe(renderer);
    const image = new_path("first.png");
    const result = program(profile, source, several)(image);
    expect(result).toMatchObject({ status: 0, stdout: expect.stringMatching(/llvmpipe|lavapipe/iu), stderr: "" });
    check_image(image);
  });

  test.each([
    ["[0, 0]", "missing background, draw count or uniform data"],
    ["freeze (array 20 255)", "coordinates and colours must be finite"],
  ])("refused commands (%s) release the device without returning a partial image", (bytes, error) => {
    const invalid = renderer.replace("payload frame", bytes);
    const image = new_path("invalid.png");
    expect(program(profile, source, invalid)(image)).toMatchObject({ status: 1, stderr: error + " (-22)\n" });
    expect(existsSync(image)).toBe(false);
  });

  test("a failed open reports the device limit and writes no image", () => {
    const large = source.replace("= 768", "= 4294967295");
    const image = new_path("large.png");
    expect(program(profile, large)(image)).toMatchObject({ status: 1, stderr: "image exceeds device limits (-22)\n" });
    expect(existsSync(image)).toBe(false);
  });
});

const client = read("tests/native/vulkan/client.heron");
const window_project = (main: string) => project(windows, {
  "events.heron": read("packages/wayland/src/events.heron"),
  "screen.heron": library("screen"),
  "main.heron": main,
});

test.skipIf(windows === "")("the same frame cannot be presented twice, dropped or bypassed through the window", () => {
  const line = "surface ← present frame (example v.width v.height)";
  for (const [before, after, diagnostic] of [
    [line, "w ← skip frame\n    ← close_window w\n    " + line, "ONCE_REPEATED"],
    [line + "\n    ⇒ watch_frame surface Capture", "! ()", "ONCE_UNUSED"],
    ["turn ← next surface", "← close_window surface\n    turn ← next surface", "ONCE_REPEATED"],
  ] as const) {
    const bad = client.replace(before, after);
    expect(bad).not.toBe(client);
    expect(run(compiler(), "", "check", join(window_project(bad), "main.heron")).stderr).toContain(diagnostic);
  }
});

const start = (...words: string[]) => {
  const child = spawn("env", ["-u", "DISPLAY", "-u", "WAYLAND_DISPLAY", "-u", "SWAYSOCK", "-u", "WAYLAND_SOCKET", "-u", "VK_ICD_FILENAMES", ...words]);
  const exited = once(child, "close");
  const errors: Buffer[] = [];
  child.stderr.on("data", (part: Buffer) => errors.push(part));
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  onTestFinished(async () => {
    child.kill();
    await exited;
  });
  return {
    read: async () => (await lines.next()).value as string | undefined,
    resume: () => child.stdin.end("\n"),
    errors: () => Buffer.concat(errors).toString(),
    status: async () => (await exited)[0],
  };
};

const desktop = async () => {
  const config = `output * mode 768x640
default_border none
default_floating_border none
for_window [app_id="org.heron.window"] floating enable, move position center
xwayland disable
exec echo "$WAYLAND_DISPLAY"
`;
  const folder = write_files({ "sway.conf": config });
  Effect.runSync(Effect.try(() => chmodSync(folder, 0o700)));
  const runtime = "XDG_RUNTIME_DIR=" + folder;
  const server = start(runtime, "WLR_BACKENDS=headless", "WLR_HEADLESS_OUTPUTS=1", "WLR_RENDERER=pixman", "WLR_LIBINPUT_NO_DEVICES=1",
    "sway", "--unsupported-gpu", "-c", join(folder, "sway.conf"));
  const display = await server.read();
  expect(display, server.errors()).toMatch(/^wayland-\d+$/u);
  return [runtime, "WAYLAND_DISPLAY=" + display, "LP_NUM_THREADS=2", "VK_DRIVER_FILES=" + driver];
};

describe.each(["debug", "release"])("Wayland swapchain in a %s build", { skip: windows === "" }, (profile) => {
  let exe: string;
  beforeAll(() => {
    exe = built(window_project(client), profile);
  });

  test("replay takes the event loop through skip, draw and close with no driver or display", () => {
    const result = run("env", "", "-u", "WAYLAND_SOCKET", "WAYLAND_DISPLAY=/absent", "VK_DRIVER_FILES=/absent", exe, "recorded");
    expect(result).toMatchObject({ status: 0, stderr: "", stdout: "15 remaining\n" });
  });

  test("skip, reuse the swapchain, capture a full frame, then draw at the new size", async () => {
    const env = await desktop();
    const app = start(...env, exe);
    expect(await app.read(), app.errors()).toBe("capture");
    const image = new_path("screen.png");
    const shot = run("env", "", "-u", "WAYLAND_SOCKET", ...env, "grim", "-o", "HEADLESS-1", image);
    expect(shot.status, shot.stderr).toBe(0);
    check_image(image);
    app.resume();
    expect(await app.read(), app.errors()).toBe("420 310");
    expect(await app.read(), app.errors()).toBe("closed");
    expect(await app.status(), app.errors()).toBe(0);
    expect(app.errors()).toBe("");
  });

  test("a missing driver at the first paint reports the Vulkan error", async () => {
    const result = run("env", "", "-u", "WAYLAND_SOCKET", "-u", "VK_ICD_FILENAMES", ...await desktop(), "VK_DRIVER_FILES=/absent", exe);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("vkCreateInstance failed");
    expect(result.stderr).not.toMatch(/VUID-|Validation Error/u);
  });

  test("cancelling with an acquired image closes the connection without presenting", async () => {
    const app = start(...await desktop(), exe, "cancel");
    expect(await app.read(), app.errors()).toBe("holding");
    app.resume();
    expect(await app.read(), app.errors()).toBe("cancelled");
    expect(await app.status(), app.errors()).toBe(0);
    expect(app.errors()).toBe("");
  });
});
