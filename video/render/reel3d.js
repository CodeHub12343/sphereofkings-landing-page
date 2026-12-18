/* Build the labelled style-sheet reel for the 3D set.
   Each clip is stamped with its number, name and the technique it
   carries, so the set can be reviewed without a separate key. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const FF = process.env.FFDIR;
const ffmpeg = path.join(FF, 'ffmpeg.exe');
const ffprobe = path.join(FF, 'ffprobe.exe');
const HERE = __dirname;
const OUT = path.join(HERE, 'out');
const TAG = path.join(HERE, 'tagged3d');
fs.mkdirSync(TAG, { recursive: true });

const FONT = 'C\\:/Windows/Fonts/arialbd.ttf';
const ORDER = [
  ['chessHero',    '01 - IMPERIAL KINGS',   'hero orbit - four beats',
   'low rise, long arc, push to macro, pull away'],
  ['checkersHero', '02 - ROYAL CHECKERS',   'five-beat arc - pulsing key',
   'faster, harder lit, drops under the equator'],
  ['burst',        '03 - THE BURST',        'Rapier rigid-body physics',
   'every piece thrown off, tumbling, landing for real'],
  ['assemble',     '04 - THE ASSEMBLY',     'staggered seating - overshoot',
   'pieces fly in along their normals and snap onto pegs'],
  ['maze',         '05 - MARBLE MAZE',      'tracked marble - light follows it',
   'glass shell, labyrinth inside, the ball runs it'],
  ['risk',         '06 - RISK IT ALL',      'territory claim - flags and armies',
   'the globe is taken one territory at a time'],
  ['mind',         '07 - MINDSPHERE QUEST', 'disc flip wave',
   'the wave travels up the sphere, crowns face out'],
  ['strateo',      '08 - STRATEOSPHERE',    'armies lift - ranks revealed',
   'blue lifts, then red, and the hidden ranks show'],
  ['canvas',       '09 - CANVAS SPHERE',    'paint sweep - animated alpha mask',
   'a blank sphere, and paint taking it over'],
];

const dur = f => parseFloat(execFileSync(ffprobe,
  ['-v','error','-show_entries','format=duration','-of','csv=p=0', f]).toString().trim());
const esc = t => String(t).replace(/\\/g,'\\\\').replace(/'/g,'\u2019')
  .replace(/:/g,'\\:').replace(/,/g,'\\,').replace(/%/g,'\\%');

const tagged = [];
for (const [name, label, fx, desc] of ORDER) {
  const src = path.join(OUT, `scene_${name}.mp4`);
  if (!fs.existsSync(src)) { console.log(`  !! missing ${src}`); continue; }
  const dst = path.join(TAG, `t_${name}.mp4`);
  const vf = [
    `drawbox=x=0:y=0:w=iw:h=120:color=0x000000@0.66:t=fill`,
    `drawtext=fontfile='${FONT}':text='${esc(label)}':fontcolor=0xE8C77A:fontsize=40:x=46:y=18`,
    `drawtext=fontfile='${FONT}':text='${esc(fx)}':fontcolor=0xFFFFFF:fontsize=26:x=46:y=66`,
    `drawtext=fontfile='${FONT}':text='${esc(desc)}':fontcolor=0x8A8A8A:fontsize=24:x=46:y=96`,
  ].join(',');
  execFileSync(ffmpeg, ['-y','-v','error','-i',src,'-vf',vf,
    '-c:v','libx264','-preset','medium','-crf','16','-pix_fmt','yuv420p', dst],
    { stdio:['ignore','inherit','inherit'] });
  tagged.push(dst);
  console.log(`  tagged ${name.padEnd(10)} ${dur(dst).toFixed(1)}s`);
}

const XD = 0.35;
const args = ['-y','-v','error'];
tagged.forEach(f => args.push('-i', f));
let fc = [], cur = '[0:v]', acc = dur(tagged[0]);
for (let i = 1; i < tagged.length; i++) {
  const lbl = (i === tagged.length - 1) ? '[vout]' : `[v${i}]`;
  fc.push(`${cur}[${i}:v]xfade=transition=fade:duration=${XD}:offset=${(acc - XD).toFixed(3)}${lbl}`);
  cur = lbl; acc = acc + dur(tagged[i]) - XD;
}
const dest = 'C:/Users/HP/sphereofkings-landing-page/video/SOK_3D_Scene_Reel.mp4';
args.push('-filter_complex', fc.join(';'), '-map', '[vout]',
  '-c:v','libx264','-preset','slow','-crf','18','-pix_fmt','yuv420p','-r','30',
  '-movflags','+faststart', dest);
execFileSync(ffmpeg, args, { stdio:['ignore','inherit','inherit'] });
console.log(`reel -> ${dest}  ${dur(dest).toFixed(2)}s  ${tagged.length} scenes`);
