"""Extract the numbered exam body; never publish the DOCX or its appended key."""
import base64
import hashlib
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main", "a": "http://schemas.openxmlformats.org/drawingml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
SOURCE = ROOT / "bank-soal/sd/Soal_SAS_Pendidikan_Pancasila_IV-A_2026.docx"
KEY = ROOT / "bank-soal/sd/Kunci_Jawaban_SAS_Pendidikan_Pancasila_IV-A_2026.docx"
OUT = ROOT / ".private/import"
OUT.mkdir(parents=True, exist_ok=True)

def text(p):
    return "".join(n.text or "" if n.tag.endswith("}t") else "\t" if n.tag.endswith("}tab") else "\n" for n in p.iter() if n.tag.rsplit("}", 1)[-1] in ("t", "tab", "br")).strip()

def quote(value):
    return "'" + str(value).replace("'", "''") + "'"

source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
exam_id = "pancasila-iv-a-2026-" + source_hash[:12]
questions, assets = [], {}
skip = {"B. ISIAN SINGKAT", "C. URAIAN", "Isilah titik-titik berikut dengan jawaban yang tepat!", "Jawablah pertanyaan berikut dengan jelas!"}
with ZipFile(SOURCE) as z:
    rels = {r.attrib["Id"]: r.attrib["Target"] for r in ET.fromstring(z.read("word/_rels/document.xml.rels"))}
    current = None
    for p in ET.fromstring(z.read("word/document.xml")).findall(".//w:body//w:p", NS):
        t = text(p)
        if "SELAMAT BEKERJA" in t: break
        num = p.find("w:pPr/w:numPr/w:numId", NS)
        if num is not None and num.get("{" + NS["w"] + "}val") == "8":
            current = {"number": len(questions) + 1, "parts": [], "options": {}, "media": []}
            questions.append(current)
        if current is None or t in skip: continue
        if re.match(r"^[A-D]\.\s", t):
            matches = list(re.finditer(r"(?:^|\t+)\s*([A-D])\.\s*", t))
            for i, match in enumerate(matches):
                current["options"][match.group(1)] = t[match.end():matches[i+1].start() if i+1 < len(matches) else len(t)].strip()
        elif t:
            current["parts"].append(t)
        for image in p.findall(".//a:blip", NS):
            rid = image.get("{" + NS["r"] + "}embed")
            target = rels[rid]
            content = z.read("word/" + target)
            asset_id = "asset-" + hashlib.sha256(content).hexdigest()[:20]
            mime = "image/webp" if target.endswith(".webp") else "image/jpeg"
            assets[asset_id] = {"mime": mime, "base64": base64.b64encode(content).decode()}
            current["media"].append(asset_id)

assert len(questions) == 40, f"Expected 40 questions, found {len(questions)}"
alts = {4: "Bangunan bertuliskan Kantor Lurah Paliwara.", 12: "Pertunjukan tari daerah yang disaksikan masyarakat.", 14: "Warga bersama-sama membersihkan rumput di tepi jalan.", 26: "Selokan yang dipenuhi berbagai sampah."}
for q in questions:
    n = q["number"]
    q["id"] = f"pancasila-{n:02}"
    q["prompt"] = "\n\n".join(q.pop("parts"))
    options = q.pop("options")
    assert (sorted(options) == list("ABCD")) if n <= 30 else not options
    q["options"] = [options[l] for l in "ABCD"] if n <= 30 else []
    q["type"] = "Pilihan ganda" if n <= 30 else "Isian singkat" if n <= 35 else "Uraian"
    q["maxScore"] = 1 if n <= 30 else 5
    q["media"] = [{"id": asset, "alt": alts[n]} for asset in q["media"]]
    assert q["prompt"] and "KUNCI JAWABAN" not in q["prompt"]
assert sum(q["maxScore"] for q in questions) == 80
assert [q["number"] for q in questions if q["media"]] == [4, 12, 14, 26]

with ZipFile(KEY) as z:
    lines = [text(p) for p in ET.fromstring(z.read("word/document.xml")).findall(".//w:body//w:p", NS) if text(p)]
answers = {}
for i, line in enumerate(lines[:-1]):
    if line.isdigit() and 1 <= int(line) <= 35:
        n = int(line)
        value = lines[i+1]
        assert (value in "ABCD" and len(value) == 1) if n <= 30 else value not in ("No.", "Jawaban")
        answers[f"pancasila-{n:02}"] = {"correctIndex": "ABCD".index(value)} if n <= 30 else {"rubric": value}
current = None
for line in lines[lines.index("URAIAN")+1:]:
    if line.startswith("Penskoran"): break
    match = re.match(r"^(3[6-9]|40)\.\s*(.*)", line)
    if match:
        current = f"pancasila-{int(match.group(1)):02}"
        answers[current] = {"rubric": match.group(2)}
    elif current: answers[current]["rubric"] += "\n" + line
assert len(answers) == 40
catalog = {"id": exam_id, "title": "SAS Ganjil Pendidikan Pancasila IV-A 2026/2027", "subject": "Pendidikan Pancasila", "classroom": "IV-A", "duration": 90, "questions": questions, "answerKey": answers, "sourceSha256": source_hash}
(OUT / "catalog.json").write_text(json.dumps(catalog, ensure_ascii=False, indent=2))
sql = ["INSERT INTO ruang_ujian.exams (id,title,subject,classroom,duration_minutes,questions_json,answer_key_json,source_sha256,bank_id) VALUES (" + ",".join(quote(v) for v in [exam_id,catalog["title"],catalog["subject"],catalog["classroom"],90,json.dumps(questions,ensure_ascii=False),json.dumps(answers,ensure_ascii=False),source_hash,exam_id]) + ") ON CONFLICT(id) DO NOTHING;"]
for asset_id, asset in assets.items():
    sql.append("INSERT INTO ruang_ujian.media (id,exam_id,mime,base64) VALUES (" + ",".join(quote(v) for v in [asset_id,exam_id,asset["mime"],asset["base64"]]) + ") ON CONFLICT(id) DO NOTHING;")
(OUT / "catalog.sql").write_text("\n".join(sql))
(OUT / "manifest.json").write_text(json.dumps({"examId":exam_id,"sourceSha256":source_hash,"questions":len(questions),"multipleChoice":30,"shortAnswer":5,"essay":5,"maxScore":80,"questionMedia":len(assets)},indent=2))
print((OUT / "manifest.json").read_text())
