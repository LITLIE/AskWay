"""问途 AskWay 讲解音频批量生成。

流程：SQLite 读取讲解文本 -> Windows SAPI (Microsoft Huihui 中文语音) 合成 WAV
      -> ffmpeg 转 MP3 -> 同时输出到服务端 data/audio 与安卓 assets/audio

产物：20 个 ZS-00X.mp3，安卓端可离线播放。
"""
import os
import sqlite3
import subprocess
import sys

import win32com.client

BASE = r"D:/AAA大三上/软件工程/问途立项/开发"
DB = os.path.join(BASE, "askway-server", "data", "askway.db")
OUT_SERVER = os.path.join(BASE, "askway-server", "data", "audio")
OUT_ANDROID = os.path.join(BASE, "askway-android", "app", "src", "main", "assets", "audio")
TMP_DIR = os.path.join(BASE, "_tools", "_tts_tmp")
FFMPEG = r"D:/anaconda/Library/bin/ffmpeg.exe"

os.makedirs(OUT_SERVER, exist_ok=True)
os.makedirs(OUT_ANDROID, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

# ---- 1. 选取中文语音 ----
speaker = win32com.client.Dispatch("SAPI.SpVoice")
voices = speaker.GetVoices()
picked = None
for i in range(voices.Count):
    v = voices.Item(i)
    if "Huihui" in v.GetDescription() or "Chinese" in v.GetDescription():
        speaker.Voice = v
        picked = v.GetDescription()
        break
if picked is None:
    print("FAIL 未找到中文语音")
    sys.exit(1)
print(f"语音引擎：{picked}")
speaker.Rate = 0
speaker.Volume = 100

# ---- 2. 读取讲解文本 ----
con = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
rows = con.execute(
    "SELECT g.attraction_id, a.name, g.text "
    "FROM GUIDE_CONTENT g JOIN ATTRACTION a ON a.attraction_id = g.attraction_id "
    "ORDER BY g.attraction_id"
).fetchall()
con.close()
print(f"待生成讲解：{len(rows)} 条\n")

# ---- 3. 逐条合成 ----
ok, failed = [], []
for aid, name, text in rows:
    full_text = f"您已到达{name}。{text}"
    wav = os.path.join(TMP_DIR, f"{aid}.wav")
    mp3 = os.path.join(OUT_SERVER, f"{aid}.mp3")
    try:
        # 已有可用 WAV 则直接复用，避免重复合成
        need_synth = not (os.path.isfile(wav) and os.path.getsize(wav) > 10000)
        if need_synth:
            stream = win32com.client.Dispatch("SAPI.SpFileStream")
            stream.Open(wav, 3)          # 3 = SSFMCreateForWrite
            speaker.AudioOutputStream = stream
            speaker.Speak(full_text)
            stream.Close()
            speaker.AudioOutputStream = None

        if not os.path.isfile(wav) or os.path.getsize(wav) < 1000:
            raise RuntimeError("WAV 生成失败或过小")

        # 本机 ffmpeg 无 libmp3lame，使用 Windows MediaFoundation 的 mp3_mf
        # 注意：mp3_mf 不支持 22050Hz 单声道，必须 44100Hz + 立体声，否则静默产出空文件
        r = subprocess.run(
            [FFMPEG, "-y", "-loglevel", "error", "-i", wav,
             "-codec:a", "mp3_mf", "-b:a", "64k", "-ar", "44100", "-ac", "2", mp3],
            capture_output=True, text=True,
        )
        if r.returncode != 0:
            raise RuntimeError(f"ffmpeg: {r.stderr.strip()[:200]}")
        if os.path.getsize(mp3) < 20000:
            raise RuntimeError(f"MP3 过小（{os.path.getsize(mp3)} 字节），疑似编码失败")

        # mp3_mf 的输出可能带有过短的 Info 帧计数，导致播放器提前显示100%。
        # 仅重新封装并重建时长/索引，不重新编码声音。
        indexed_mp3 = os.path.join(TMP_DIR, f"{aid}-indexed.mp3")
        r = subprocess.run(
            [FFMPEG, "-y", "-loglevel", "error", "-i", mp3,
             "-map", "0:a:0", "-codec:a", "copy", "-write_xing", "1", indexed_mp3],
            capture_output=True, text=True,
        )
        if r.returncode != 0:
            raise RuntimeError(f"MP3 时长索引修复失败: {r.stderr.strip()[:200]}")
        os.replace(indexed_mp3, mp3)

        # 复制到安卓 assets
        with open(mp3, "rb") as f_in, open(os.path.join(OUT_ANDROID, f"{aid}.mp3"), "wb") as f_out:
            f_out.write(f_in.read())

        size_kb = os.path.getsize(mp3) / 1024
        print(f"  OK  {aid}  {name}  {size_kb:.0f} KB  ({len(full_text)} 字)")
        ok.append(aid)
    except Exception as exc:
        print(f"  FAIL {aid}  {name}  -> {exc}")
        failed.append((aid, str(exc)))

print(f"\n完成：成功 {len(ok)} / 失败 {len(failed)}")
if failed:
    for aid, err in failed:
        print(f"  失败 {aid}: {err}")
    sys.exit(1)
