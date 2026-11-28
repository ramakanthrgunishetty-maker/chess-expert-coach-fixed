import { readdir, copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const binDir = path.resolve("node_modules/stockfish/bin");
const outDir = path.resolve("public/engine");

try {
  const files = await readdir(binDir);
  const js = files.find(name => /lite-single\.js$/i.test(name));
  const wasm = files.find(name => /lite-single\.wasm$/i.test(name));

  if (!js || !wasm) {
    throw new Error(
      `Could not find Stockfish lite-single browser files in ${binDir}. Found: ${files.join(", ")}`
    );
  }

  await mkdir(outDir, { recursive: true });
  await copyFile(path.join(binDir, js), path.join(outDir, "stockfish.js"));
  await copyFile(path.join(binDir, wasm), path.join(outDir, "stockfish.wasm"));
  console.log(`Stockfish browser engine installed: ${js} + ${wasm}`);
} catch (error) {
  console.error("Stockfish setup failed:", error.message);
  process.exitCode = 1;
}
