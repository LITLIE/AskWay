/** Run with Node 22, TEST_BROWSER and FFMPEG_PATH pointing to local executables. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createBrowserContext, insideProject } from '../tests/helpers/browser-runtime.mjs';

const fps = 24;
const temporary = insideProject('.agent_tmp/coast-film');
const output = insideProject('public/assets/cinematic');
await mkdir(temporary, { recursive: true });
const previews = process.argv.includes('--preview');
const variants = [
  { suffix: '', width: 1600, height: 900 },
  { suffix: '-portrait', width: 720, height: 1280 },
];
const images = await Promise.all(['hero', 'architecture', 'theatre'].map(async name =>
  'data:image/webp;base64,' + (await readFile(insideProject(`public/assets/${name}.webp`))).toString('base64')));
const shader = await readFile(insideProject('scripts/coast-film.frag'), 'utf8');
const typeface = (await readFile(insideProject('public/assets/heading.ttf'))).toString('base64');

// Render offscreen. Only encoded frames go to FFmpeg.
async function setup({ width, height, images, shader, typeface }) {
  const canvas = document.createElement('canvas');
  const frame = document.createElement('canvas');
  canvas.width = frame.width = width;
  canvas.height = frame.height = height;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
  if (!gl) throw new Error('The film renderer requires a WebGL 2 context');
  const program = gl.createProgram();
  function addShader(type, code) {
    const stage = gl.createShader(type);
    gl.shaderSource(stage, code);
    gl.compileShader(stage);
    if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(stage));
    gl.attachShader(program, stage);
  }
  addShader(gl.VERTEX_SHADER, `#version 300 es
    void main(){
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1.,gl_VertexID == 2 ? 3. : -1.);
      gl_Position = vec4(p,0.,1.);
    }`);
  addShader(gl.FRAGMENT_SHADER, shader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform = name => gl.getUniformLocation(program, name);
  gl.uniform2f(uniform('size'), width, height);
  const inputs = ['coast', 'shell', 'theatre', 'ripples'];
  for (const [unit, name] of inputs.entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const wrap = name === 'ripples' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (name === 'ripples') {
      let seed = 301;
      const noise = Uint8Array.from({ length: 256 ** 2 }, () => {
        seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
        return seed >>> 24;
      });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise);
    } else {
      const image = new Image();
      image.src = images[unit];
      await image.decode();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
    gl.uniform1i(uniform(name),unit);
  }
  document.fonts.add(await new FontFace('AskWay', `url(data:font/ttf;base64,${typeface})`).load());
  const paint = frame.getContext('2d',{ alpha: false });
  const scale = Math.min(width,height) / 900;
  function endTitle(t) {
    const opacity = Math.min(1,Math.max(0,(t-12.9)/.85),Math.max(0,(15.9-t)/.55));
    paint.save();
    paint.translate(width/2,height*.52 + (1-opacity)*13);
    paint.scale(scale,scale);
    paint.globalAlpha = opacity;
    paint.textAlign = 'center';
    paint.fillStyle = '#ffda97';
    paint.font = '500 25px sans-serif';
    paint.letterSpacing = '10px';
    paint.fillText('ASKWAY',5,-49);
    paint.fillStyle = '#fff9ec';
    paint.letterSpacing = '2px';
    paint.font = '58px AskWay, serif';
    paint.fillText('让城市探索，自有方向。',19,48);
    paint.restore();
  }
  window.render = ({ time, film, poster }) => {
    gl.uniform1f(uniform('seconds'),time);
    gl.uniform1i(uniform('trailer'),Number(film));
    gl.drawArrays(gl.TRIANGLES,0,3);
    if (gl.isContextLost()) throw new Error('Lost rendering context');
    paint.drawImage(canvas,0,0);
    if (film && time > 12.9) endTitle(time);
    return frame.toDataURL(poster ? 'image/webp' : 'image/jpeg', poster ? .87 : .96).split(',')[1];
  };
}

async function frameAt(page, time, film = false, poster = false) {
  const data = await page.evaluate(settings => window.render(settings), { time, film, poster });
  return Buffer.from(data, 'base64');
}

// A soft electric piano and filtered surf for the user-initiated film only.
// Both cuts use the same stereo master, in signed 16-bit little-endian PCM.
function soundtrack() {
  const rate = 48000;
  const samples = new Float32Array(rate * 16 * 2);
  const chords = [[38,45,54,61,64],[35,42,50,57,61],[31,38,47,54,57],[33,40,50,54,57]];
  const notes = [[.68,69],[1.59,76],[2.9,73],[4.4,71],[5.3,66],[6.42,69],
    [8.24,74],[9.57,78],[10.53,76],[11.88,69],[12.94,62],[13.22,73],[13.56,74]];
  function voice(start, key, pad, pan) {
    const angular = 2 * Math.PI * 440 * 2 ** ((key - 69) / 12);
    const attack = pad ? .69 : .018;
    const release = pad ? 2.6 : 1.2;
    for (let i = Math.round(start * rate); i < samples.length / 2; i++) {
      const t = i / rate - start;
      const envelope = (1 - Math.exp(-t/attack)) * Math.exp(-t/release);
      const phase = t * angular;
      const wave = pad ? .07 * (Math.sin(phase) + .7*Math.sin(phase*1.002))
        : .116 * Math.sin(phase + .68*Math.sin(phase*2.005)*Math.exp(-t*6));
      samples[i*2] += envelope * wave * (1-pan);
      samples[i*2+1] += envelope * wave * (1+pan);
    }
  }
  chords.forEach((keys,index) => keys.forEach((key,n) => voice(index*3.93+n*.08, key, true, (n-2)*.14)));
  notes.forEach(([time,key],i) => voice(time,key,false,.24*Math.sin(i*1.7)));
  const data = Buffer.alloc(samples.length * 2);
  let seed = 942;
  for (let channel = 0; channel < 2; channel++) {
    let low = 0, high = 0;
    for (let i = channel; i < samples.length; i += 2) {
      const t = i / (rate*2);
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      low += .013 * (noise - low);
      high += .101 * (noise - high);
      const surf = (high - low) * (.053 + .045*Math.cos(t*1.59 + channel*.22));
      const fade = Math.min(1,t/.5,(16-t)/2);
      data.writeInt16LE(Math.round(29500 * fade * Math.tanh((samples[i]+surf)*1.65)),i*2);
    }
  }
  return data;
}

const audio = insideProject(`${temporary}/coast.pcm`);
if (!previews) await writeFile(audio,soundtrack());

async function encode(page, name, film) {
  const destination = insideProject(`${temporary}/${name}`);
  const portrait = name.includes('portrait');
  const maxRate = film ? (portrait ? 2150 : 3700) : (portrait ? 1050 : 2100);
  const encoderPath = process.env.FFMPEG_PATH || 'ffmpeg';
  const encoder = spawn(encoderPath, [
    '-v','error','-nostdin','-y','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','pipe:0',
    ...(film ? ['-f','s16le','-ar','48000','-ac','2','-i',audio,'-c:a','aac','-b:a','128k'] : ['-an']),
    '-c:v','libx264','-pix_fmt','yuv420p','-vf','scale=out_color_matrix=bt709:out_range=tv',
    '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
    '-crf',film ? '21' : '24','-maxrate',`${maxRate}k`,'-bufsize',`${2*maxRate}k`,
    '-g','48','-threads','8','-preset','slow','-movflags','+faststart',
    '-metadata','copyright=Photography: Charlie fong' + (film ? ', 钉钉' : '') + ' | CC BY-SA 4.0 | AskWay motion composite',
    destination,
  ], { stdio: ['pipe','ignore','inherit'], windowsHide: true });
  await once(encoder,'spawn');
  const finished = once(encoder, 'close');
  try {
    for (let i = 0; i < (film ? 16 : 8) * fps; i++) {
      const frame = await frameAt(page, i/fps, film);
      if (!encoder.stdin.write(frame)) await once(encoder.stdin,'drain');
    }
  } finally { encoder.stdin.end(); }
  const [code] = await finished;
  if (code !== 0) throw new Error(`FFmpeg exited with ${code}`);
  await rename(destination,insideProject(`${output}/${name}`));
  console.log('Encoded', name);
}

// A short GOP keeps reverse scrubbing cheap. Trim both transition flashes.
async function makeDetailClip() {
  const destination = insideProject(`${temporary}/shell.mp4`);
  const encoder = spawn(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-v','error','-nostdin','-y','-ss','4.75','-i',`${output}/askway-portrait.mp4`,
    '-an','-t','3','-vf','crop=720:960:0:70,scale=540:720',
    '-c:v','libx264','-crf','21','-g','4','-bf','0','-threads','6','-movflags','+faststart',
    '-metadata','copyright=Photography: 钉钉 | CC BY-SA 4.0 | AskWay motion composite',destination,
  ], { windowsHide: true, stdio: ['ignore','ignore','inherit'] });
  const [code] = await once(encoder,'close');
  if (code !== 0) throw new Error(`Detail encode failed with ${code}`);
  const file = insideProject(`${output}/shell.mp4`);
  await rename(destination,file);
  const bytes = await readFile(file);
  return { file: 'assets/cinematic/shell.mp4', width: 540, height: 720, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'), fps, duration: 3, sources: ['architecture.webp'] };
}

const context = await createBrowserContext('film33-render', { args: ['--enable-unsafe-swiftshader','--disable-logging'] });
const files = [];
try {
  for (const variant of variants) {
    const { suffix, width, height } = variant;
    const page = await context.newPage();
    await page.evaluate(setup, { width, height, images, shader, typeface });
    const cover = `coast${suffix}.webp`;
    const poster = await frameAt(page,0,false,true);
    if (previews) {
      await writeFile(`${temporary}/${cover}`,poster);
      for (const second of [4,6,10,14]) {
        await writeFile(`${temporary}/shot${suffix}-${second}.jpg`,await frameAt(page,second,true));
      }
    } else {
      const loop = `coast${suffix}.mp4`, film = `askway${suffix}.mp4`;
      await encode(page,loop,false);
      await encode(page,film,true);
      await writeFile(insideProject(`${output}/${cover}`),poster);
      for (const name of [cover,loop,film]) {
        const bytes = await readFile(`${output}/${name}`);
        files.push({ file: `assets/cinematic/${name}`, width, height, bytes: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          ...(name === cover ? {} : { fps, duration: name === loop ? 8 : 16 }),
          sources: name === film ? ['hero.webp','architecture.webp','theatre.webp'] : ['hero.webp'] });
      }
    }
    await page.close();
  }
} finally { await context.close(); }
if (!previews) {
  files.push(await makeDetailClip());
  const credits = JSON.parse(await readFile(insideProject('public/asset-credits.json'),'utf8'));
  const manifest = { license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    changes: 'Simulated evening light, procedural waves, moving coastal light, graded photograph montage and portrait reframing. Original synthetic piano and surf on 16-second films.',
    master: ['scripts/render-coast-film.mjs','scripts/coast-film.frag'],
    sources: credits.images.filter(credit => files.some(file => file.sources.some(name => credit.file === `assets/${name}`))),
    files };
  await writeFile(insideProject(`${output}/film.json`), JSON.stringify(manifest,null,2) + '\n');
}
