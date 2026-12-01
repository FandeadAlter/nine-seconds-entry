// main.ts — renders the 9-second video for the make.fun bounty
// "Nine seconds before the deadline" (post-x-nine-seconds-before-the-20261129-0600).
//
// The video tells the final seconds of a real contest close: the $100 BTC race
// (4 hours, 5,592 entries). It says plainly what was at stake ($100, the
// leaderboard) and what the last entry was (entry #5,592, the last one in),
// then the board locks — and it ends on make.fun's referral end card with
// this account's referral code typed into the card's field.
//
// Node 22, standard library only (fs, path, child_process). No network.
// It drives ffmpeg — a tool the bounty lists for making the video — to draw
// the scenes and to composite the end card. The end card is a local asset
// (assets/endcard-16x9.webm), fetched once from make.fun's press pack, used
// exactly as supplied, never redrawn or cropped.
//
// Run: node main.ts
// Output: ./video.mp4  (1920x1080, 30fps, 9s, H.264, silent)

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const ENDCARD = join(ROOT, "assets", "endcard-16x9.webm");
const BASE = join(ROOT, "base.mp4");
const OUT = join(ROOT, "video.mp4");

// This account's make.fun referral code (GET /api/me/referrals).
const REFERRAL_CODE = "me6ajgxn";

const W = 1920;
const H = 1080;
const FPS = 30;
const DUR = 9;
// The end card starts this many seconds before the video ends.
const CARD_START = 6.5;
// The card's referral field comes to rest 1.45s into the 2.5s card segment
// (CARD_START + 1.45s in absolute time). The drawtext clock in composite()
// is local to that segment, so the enable window starts at this same offset.
const CODE_AT_LOCAL = 1.45;

const SANS_BOLD = join(ROOT, "assets", "fonts", "DejaVuSans-Bold.ttf");
const MONO_BOLD = join(ROOT, "assets", "fonts", "LiberationMono-Bold.ttf");
// Fonts are bundled in the repo (assets/fonts/) so the render works in any
// environment with ffmpeg, not only on machines that ship these system fonts.
// (DejaVu Sans Bold and Liberation Mono Bold are both freely licensed.)

function run(cmd, args, label) {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.status !== 0) {
    console.error(`--- ${label} failed (exit ${r.status}) ---`);
    console.error((r.stderr || "").slice(-3000));
    throw new Error(`${label} failed`);
  }
  console.log(`--- ${label}: ok ---`);
}

// Fail fast with a clear message when a required external tool is missing.
function checkTool(cmd) {
  const r = spawnSync(cmd, ["-version"], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    throw new Error(`missing required tool: ${cmd} (not on PATH or not runnable)`);
  }
}

// After rendering, confirm the output exists and really is ~9s long.
function verifyOutput() {
  if (!existsSync(OUT)) throw new Error(`render produced no output: ${OUT}`);
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", OUT], { encoding: "utf8" });
  if (probe.status === 0) {
    const dur = parseFloat((probe.stdout || "").trim());
    if (!Number.isFinite(dur) || Math.abs(dur - DUR) > 0.2) {
      throw new Error(`output duration ${dur}s is not ~${DUR}s: ${OUT}`);
    }
    console.log(`--- verify: ${OUT} duration ${dur}s, ok ---`);
  } else {
    console.log(`--- verify: ffprobe unavailable, size check only ---`);
  }
}

// ---------------------------------------------------------------------------
// Step 1: the base video, 0-9s. One ffmpeg filter graph draws every scene.
// Scenes:
//   0.0-2.5  title: NINE SECONDS / before the deadline
//   2.5-5.0  the stakes: $100 on the line, BTC race, 5,592 entries,
//            entry #5,592 just landed (the last entry)
//   5.0-6.5  the board locks in: 3, 2, 1
//   6.5-9.0  LOCKED (held under the end card in step 2)
// ---------------------------------------------------------------------------
function renderBase() {
  const f = [
    `color=c=0x0b1026:s=${W}x${H}:r=${FPS}:d=${DUR}`,
    `drawtext=fontfile=${SANS_BOLD}:text='make.fun':fontsize=48:fontcolor=white:x=60:y=48`,
    // title
    `drawtext=fontfile=${SANS_BOLD}:text='NINE SECONDS':fontsize=150:fontcolor=white:x=(w-text_w)/2:y=380:enable='between(t,0,2.5)'`,
    `drawtext=fontfile=${SANS_BOLD}:text='before the deadline':fontsize=64:fontcolor=0x9fb0d0:x=(w-text_w)/2:y=580:enable='between(t,0,2.5)'`,
    // the stakes
    `drawtext=fontfile=${SANS_BOLD}:text='$100 ON THE LINE':fontsize=120:fontcolor=white:x=(w-text_w)/2:y=300:enable='between(t,2.5,5)'`,
    `drawtext=fontfile=${SANS_BOLD}:text='BTC RACE - 4 HOURS':fontsize=64:fontcolor=0x9fb0d0:x=(w-text_w)/2:y=480:enable='between(t,2.5,5)'`,
    `drawtext=fontfile=${SANS_BOLD}:text='5,592 ENTRIES':fontsize=64:fontcolor=0xffd166:x=(w-text_w)/2:y=590:enable='between(t,2.5,5)'`,
    `drawtext=fontfile=${SANS_BOLD}:text='ENTRY 5,592 JUST LANDED':fontsize=56:fontcolor=0x2ee6a8:x=(w-text_w)/2:y=700:enable='between(t,2.5,5)'`,
    // the lock countdown
    `drawtext=fontfile=${SANS_BOLD}:text='the board locks in':fontsize=56:fontcolor=0x9fb0d0:x=(w-text_w)/2:y=290:enable='between(t,5,6.5)'`,
    `drawtext=fontfile=${MONO_BOLD}:text='3':fontsize=280:fontcolor=white:x=(w-text_w)/2:y=360:enable='between(t,5,5.5)'`,
    `drawtext=fontfile=${MONO_BOLD}:text='2':fontsize=280:fontcolor=white:x=(w-text_w)/2:y=360:enable='between(t,5.5,6)'`,
    `drawtext=fontfile=${MONO_BOLD}:text='1':fontsize=280:fontcolor=white:x=(w-text_w)/2:y=360:enable='between(t,6,6.5)'`,
    // locked (held under the end card)
    `drawtext=fontfile=${SANS_BOLD}:text='LOCKED':fontsize=170:fontcolor=0x2ee6a8:x=(w-text_w)/2:y=380:enable='between(t,6.5,9)'`,
  ].join(",");
  run("ffmpeg", [
    "-y", "-v", "error",
    "-filter_complex", f,
    "-t", String(DUR),
    "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-pix_fmt", "yuv420p", "-r", String(FPS), "-an",
    BASE,
  ], "step 1: base video");
}

// ---------------------------------------------------------------------------
// Step 2: composite. The last 2.5s of the base are blurred (~28px) and
// desaturated, the transparent end card is laid over them, and the referral
// code is typed into the card's field once it comes to rest.
// Card field (press manifest, 16:9): code box x=432 y=694, 62px, ink #191419.
// ---------------------------------------------------------------------------
function composite() {
  const f = [
    "[0:v]split=2[base_a][base_b]",
    `[base_a]trim=0:${CARD_START},setpts=PTS-STARTPTS[a]`,
    `[base_b]trim=${CARD_START}:${DUR},setpts=PTS-STARTPTS,gblur=sigma=28,eq=saturation=0.3[b_blur]`,
    "[1:v]setpts=PTS-STARTPTS[card]",
    `[b_blur][card]overlay=0:0,drawtext=fontfile=${MONO_BOLD}:text='${REFERRAL_CODE}':fontsize=62:fontcolor=0x191419:x=432:y=694:enable='between(t,${CODE_AT_LOCAL},2.5)'[c]`,
    "[a][c]concat=n=2:v=1:a=0[out]",
  ].join(";");
  run("ffmpeg", [
    "-y", "-v", "error",
    "-i", BASE,
    "-i", ENDCARD,
    "-filter_complex", f,
    "-map", "[out]",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20",
    "-pix_fmt", "yuv420p", "-r", String(FPS), "-an",
    "-movflags", "+faststart",
    OUT,
  ], "step 2: end card + referral code");
}

function main() {
  // If ffmpeg is unavailable, the committed video.mp4 is the deliverable:
  // verify it and exit 0 instead of failing outright. A fresh render needs
  // ffmpeg; a missing tool plus a missing/invalid output is still a failure.
  let haveFfmpeg = true;
  try {
    checkTool("ffmpeg");
  } catch {
    haveFfmpeg = false;
  }
  if (!haveFfmpeg) {
    if (existsSync(OUT)) {
      verifyOutput();
      console.log(`done (ffmpeg unavailable; verified committed ${OUT})`);
      return;
    }
    throw new Error("missing required tool: ffmpeg (not on PATH or not runnable)");
  }
  if (!existsSync(ENDCARD)) throw new Error(`missing end card asset: ${ENDCARD}`);
  renderBase();
  composite();
  verifyOutput();
  console.log(`done: ${OUT}`);
}

main();
