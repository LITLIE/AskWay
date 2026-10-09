"""列出本机 SAPI 语音库，检测中文语音可用性。"""
import sys

try:
    import win32com.client
except ImportError:
    print("NO_PYWIN32")
    sys.exit(1)

speaker = win32com.client.Dispatch("SAPI.SpVoice")
voices = speaker.GetVoices()
print(f"共 {voices.Count} 个语音：")
zh_found = []
for i in range(voices.Count):
    v = voices.Item(i)
    desc = v.GetDescription()
    # 语言标记位：中文简体的 Language 属性通常为 804 (0x0804)
    try:
        lang = v.GetAttribute("Language")
    except Exception:
        lang = "?"
    print(f"  [{i}] {desc} | Language={lang}")
    if "Chinese" in desc or "中文" in desc or "Huihui" in desc or "Yaoyao" in desc or "Kangkang" in desc:
        zh_found.append((i, desc))

print()
if zh_found:
    print("检测到中文语音：")
    for i, d in zh_found:
        print(f"  -> 索引 {i}: {d}")
else:
    print("未检测到中文语音（只有英文语音）")
