// Takes the traffic light pictures out of a drive recording, for a look and for tests. Local only.
//   node tools/signal-pictures.mjs <recording.jsonl> <new folder>
import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export async function unpack(file, folder) {
  if (existsSync(folder)) throw Error("The folder is already there: " + folder);
  mkdirSync(folder, { recursive: true });
  const stream = createReadStream(file), list = [];
  for await (const line of createInterface({ input: file.endsWith(".gz") ? stream.pipe(createGunzip()) : stream })) {
    if (!line.includes('"signalPicture"')) continue;
    const { t, decoded: { jpeg, ...rest } } = JSON.parse(line);
    const name = `s${String(Math.max(0, Math.round(t * 1000))).padStart(7, "0")}.jpg`;
    writeFileSync(join(folder, name), Buffer.from(jpeg, "base64"));
    list.push({ name, t, ...rest });
  }
  writeFileSync(join(folder, "pictures.json"), JSON.stringify(list, null, 1));
  return list;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = await unpack(process.argv[2], process.argv[3]);
  console.log(list.length + " pictures, " + list.filter(p => p.mapped).length + " near a mapped light");
}
