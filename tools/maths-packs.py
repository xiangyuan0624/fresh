"""Serve Fresh and assemble private practice packs from local question papers.

Install PyMuPDF, then run:
    python tools/maths-packs.py --papers-dir PATH --port 8002

Place 0580_m25_qp_22.pdf (or 2025-qp-22.pdf) and the other question papers
in PATH. Source PDFs must live outside the web root.
"""

import argparse
from collections import defaultdict
from dataclasses import dataclass
from functools import lru_cache
from html import escape
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Lock
import re
from urllib.parse import parse_qs, urlencode, urlsplit

import pymupdf as pdf


ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / "subjects/elements/data/reviewed-papers.json"
SESSION_CODES = {"mar": "m", "jun": "s", "nov": "w"}
SESSION_LABELS = {"mar": "Feb/Mar", "jun": "May/Jun", "nov": "Oct/Nov"}
VARIANTS = {"core": {"1", "3"}, "extended": {"2", "4"}}
PAGE_LEFT = 44
PAGE_RIGHT = 550
PAGE_TOP = 49
PAGE_BOTTOM = 785
MAIN = re.compile(r"^(\d{1,2})(?:\s|$)")
LABEL = re.compile(r"^(\([a-z]+\))(?:\s*(\([a-z]+\)))?(?:\s|$)")
MARK = re.compile(r"^\[(\d+)\]$")

# Older papers sometimes print subparts inside a single question label. These
# aliases follow the order of the printed mark boxes in that specific question.
MARK_ALIASES = {
    (2018, "32", "6(b)(ii)"): ("6(b)(ii)(a)", "6(b)(ii)(b)", "6(b)(ii)(c)"),
    (2018, "32", "11(a)(i)"): ("11(a)(i)(a)", "11(a)(i)(b)", "11(a)(i)(c)"),
    (2019, "22", "20"): ("20(a)",),
    (2019, "32", "1(a)(iv)"): ("1(a)(iv)", "1(a)(v)"),
    (2019, "32", "4(d)(ii)"): ("4(d)(ii)(a)", "4(d)(ii)(b)"),
    (2019, "42", "11(a)(ii)"): ("11(a)(ii)(a)", "11(a)(ii)(b)"),
    (2020, "32", "1(a)(ii)"): ("1(a)(ii)(a)", "1(a)(ii)(b)"),
    (2020, "32", "5(a)(i)"): ("5(a)(i)(a)", "5(a)(i)(b)", "5(a)(i)(c)"),
    (2020, "32", "5(a)(ii)"): ("5(a)(ii)(a)", "5(a)(ii)(b)", "5(a)(ii)(c)", "5(a)(ii)(d)"),
    (2020, "32", "6(a)(i)"): ("6(a)(i)(a)", "6(a)(i)(b)"),
    (2020, "32", "9(a)(iii)"): ("9(a)(iii)(a)", "9(a)(iii)(b)", "9(a)(iii)(c)"),
    (2021, "32", "4(c)(i)"): ("4(c)(i)(a)", "4(c)(i)(b)"),
    (2023, "42", "1(a)(ii)"): ("1(a)(ii)(a)", "1(a)(ii)(b)"),
}


@dataclass(frozen=True, order=True)
class Position:
    page: int
    y: float


def question_events(document):
    """Yield paper body lines and right-margin mark boxes in reading order."""
    for page in list(document)[1:]:
        events = []
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                x, y, _, _ = line["bbox"]
                text = "".join(span["text"] for span in line["spans"]).strip()
                if PAGE_TOP <= y < PAGE_BOTTOM and 41 <= x < 245 and text and line["dir"][0] > .9:
                    events.append((y, x, text, 0, 0))
        for x, y, _, bottom, text, *_ in page.get_text("words"):
            mark = MARK.fullmatch(text)
            if x > 490 and PAGE_TOP <= y < 800 and mark:
                events.append((y, x, text, int(mark[1]), bottom))
        row = []
        for event in sorted(events):
            if row and event[0] - row[0][0] > 4:
                yield from ordered_row(page.number, row)
                row = []
            row.append(event)
        yield from ordered_row(page.number, row)


def ordered_row(page_num, row):
    for y, x, text, marks, bottom in sorted(row, key=lambda event: event[1]):
        yield Position(page_num, y), x, text, marks, bottom


def index_paper(path, year, session, variant):
    with pdf.open(path) as document:
        starts, ends = {}, {}
        number = ""
        part = ""
        for pos, x, text, marks, bottom in question_events(document):
            if marks and number:
                ref = number + part
                span = (starts.get(ref, starts.get(number)), Position(pos.page, bottom + 8), marks)
                ends.setdefault(ref, []).append(span)
                continue
            main = MAIN.match(text)
            if main and x < 63 and int(main[1]) == (int(number) + 1 if number else 1):
                number = main[1]
                part = ""
                starts[number] = pos
                text, x = text[main.end():].strip(), 72
            label = LABEL.match(text)
            if not number or not label or x >= 130:
                continue
            first, second = label.groups()
            roman = first.strip("()")
            if x < 87 and len(roman) == 1:
                part = first
                starts[number + part] = pos
                if second:
                    part += second
            elif part and roman in ("i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"):
                part = part.split(")")[0] + ")" + first
                starts[number + part] = pos
                if second:
                    part += second
            elif x >= 100 and part.count("(") >= 2 and len(roman) == 1:
                part = "".join(re.findall(r"\([a-z]+\)", part)[:2]) + first
            else:
                continue
            starts[number + part] = pos

        indexed = {}
        for ref, spans in ends.items():
            aliases = MARK_ALIASES.get((year, variant, ref), ()) if session == "mar" else ()
            if len(aliases) != len(spans):
                aliases = ()
            if aliases:
                for index, (alias, (start, stop, marks)) in enumerate(zip(aliases, spans)):
                    if index:
                        prior = spans[index - 1][1]
                        start = Position(prior.page, prior.y - 5)
                    indexed[alias] = (start, stop, marks)
            else:
                indexed[ref] = (spans[0][0], spans[-1][1], sum(span[2] for span in spans))
        # A mark scheme can supply a mark for a single part that lacks a
        # machine-readable bracket. Bind it to the next printed part boundary.
        sorted_starts = sorted(set(starts.values()))
        for ref, start in starts.items():
            if ref in indexed:
                continue
            stop = next((pos for pos in sorted_starts if pos > start), None)
            if stop and stop.page == start.page:
                indexed[ref] = (start, Position(stop.page, stop.y - 3), None)
        return starts, indexed


def part_clips(document, starts, span, ref):
    start, stop, _ = span
    chain = [ref[:m.start()] for m in re.finditer(r"\(", ref)]
    # Retain only the shared setup in each ancestor before its first subpart.
    setup = []
    for parent in chain:
        parent_start = starts.get(parent)
        if not parent_start:
            continue
        children = [pos for key, pos in starts.items() if key.startswith(parent + "(")]
        if not children:
            continue
        next_start = min(children)
        if next_start > parent_start and (next_start.page != parent_start.page or next_start.y - parent_start.y > 20):
            setup.extend(clip_range(document, parent_start, next_start, is_setup=True))
    # Do not let answer-space padding include the following question label.
    following = min((pos for key, pos in starts.items()
                     if start < pos < stop and not key.startswith(ref + "(")), default=None)
    if following:
        stop = Position(following.page, following.y - 2)
    return setup, clip_range(document, start, stop)


def clip_range(document, start, stop, is_setup=False):
    result = []
    for page_num in range(start.page, stop.page + 1):
        page = document[page_num]
        top = start.y - 4 if page_num == start.page else PAGE_TOP
        bottom = stop.y - (3 if is_setup else 0) if page_num == stop.page else PAGE_BOTTOM
        rect = pdf.Rect(PAGE_LEFT, max(top, PAGE_TOP), min(PAGE_RIGHT, page.rect.width), min(bottom, page.rect.height))
        if rect.height < 8 or not (page.get_text(clip=rect).strip() or any(d["rect"].intersects(rect) for d in page.get_drawings())):
            continue
        result.append((page_num, rect))
    return result


def paper_path(directory, year, session, variant):
    canonical = f"0580_{SESSION_CODES[session]}{year % 100:02d}_qp_{variant}.pdf"
    local_name = f"{year}-qp-{variant}.pdf" if session == "mar" else f"{year}-{session}-qp-{variant}.pdf"
    for name in (canonical, local_name):
        path = directory / name
        if path.is_file():
            return path
    return None


def selected_questions(data, code, tier, period, component):
    seen = set()
    for paper in sorted(data["papers"], key=lambda p: (-p["year"], p["variant"])):
        year, session, variant = paper["year"], paper["session"], paper["variant"]
        if year == 2020 and session == "jun":
            continue
        if variant[0] not in VARIANTS[tier] or component and component != variant[0]:
            continue
        if (period == "current" and year < 2025) or (period == "legacy" and year >= 2025):
            continue
        for ref, marks, source_page, codes in paper["questions"]:
            key = (year, session, variant, ref)
            if code in codes and key not in seen:
                seen.add(key)
                yield year, session, variant, ref, marks, source_page


def join_clips(clips):
    """Combine repeated setup and overlapping crops in source order."""
    merged = []
    for page, rect in sorted(clips, key=lambda clip: (clip[0], clip[1].y0)):
        if merged and merged[-1][0] == page and rect.y0 <= merged[-1][1].y1:
            merged[-1] = (page, merged[-1][1] | rect)
        else:
            merged.append((page, rect))
    return merged


def assemble_pack(directory, entries, title):
    missing = []
    grouped = defaultdict(dict)
    for year, session, variant, ref, marks, source_page in entries:
        main = ref.split("(", 1)[0]
        grouped[year, session, variant, main].setdefault(ref, (marks, source_page))

    with pdf.open() as output:
        for (year, session, variant, main), parts in grouped.items():
            paper_label = f"{SESSION_LABELS[session]} {year} / 0580-{variant}"
            path = paper_path(directory, year, session, variant)
            if not path:
                missing.append(f"{paper_label} / Q{main} (source file missing)")
                continue
            starts, index = cached_index(path, path.stat().st_mtime_ns, year, session, variant)
            clips = []
            subparts = {}
            with pdf.open(path) as source:
                for ref, (marks, source_page) in parts.items():
                    span = index.get(ref)
                    if (not span or not span[0] or not span[0] < span[1]
                            or span[2] not in (None, marks)
                            or abs(span[0].page + 1 - source_page) > (1 if span[2] is None else 2)):
                        missing.append(f"{paper_label} / Q{ref} (crop needs review)")
                        continue
                    setup, body = part_clips(source, starts, span, ref)
                    if not body:
                        missing.append(f"{paper_label} / Q{ref} (empty crop)")
                        continue
                    # Aliases can point to the same printed region. Keep one copy.
                    body_key = tuple((page, tuple(rect)) for page, rect in body)
                    if body_key in subparts:
                        continue
                    subparts[body_key] = marks
                    clips.extend(setup)
                    clips.extend(body)
                if subparts:
                    identity = f"{paper_label} / Q{main}"
                    if len(subparts) > 1 or main not in parts:
                        identity += " (selected parts)"
                    # These Core subparts refer to a graph drawn in an earlier part.
                    context = ""
                    if session == "mar" and variant == "32" and any("(a)(iii)" in ref for ref in parts):
                        context = {
                            (2022, "8"): "Graph for part (a): y = x^2 + 6x - 160",
                            (2024, "5"): "Graph for part (a): y = -x^2 + 5x + 7",
                        }.get((year, main), "")
                    add_question(output, source, join_clips(clips), title, identity, year, sum(subparts.values()), context)
        if not output.page_count:
            return None, missing
        output.set_metadata({"title": title + " - Past-paper practice", "subject": "Cambridge IGCSE Mathematics 0580"})
        return output.tobytes(deflate=True, garbage=4), missing


@lru_cache(maxsize=64)
def cached_index(path, modified, year, session, variant):
    return index_paper(path, year, session, variant)


def add_question(output, source, clips, title, identity, year, marks, context=""):
    page = None
    y = 0
    for number, rect in clips:
        scale = min(1, 510 / rect.width, 700 / rect.height)
        height = rect.height * scale
        if page is None or y + height > 786:
            page = output.new_page(width=595, height=842)
            page.insert_text((42, 38), title, fontname="hebo", fontsize=15)
            mark_label = "mark" if marks == 1 else "marks"
            page.insert_text((42, 57), f"{identity}  |  {marks} {mark_label}", fontsize=10)
            page.draw_line((42, 67), (553, 67), color=(.7, .7, .7))
            owner = "UCLES" if "UCLES" in source[number].get_text() else "Cambridge University Press & Assessment"
            page.insert_text((42, 814), f"Source: Cambridge IGCSE Mathematics 0580. Copyright {owner} {year}.", fontsize=8)
            page.insert_text((528, 814), str(output.page_count), fontsize=8)
            y = 77
            if context:
                page.insert_text((42, 84), context, fontsize=10)
                y = 97
        # Rasterize the clipped area only. Copying a PDF page and setting its
        # crop box would leave the rest of that page recoverable in the file.
        pixmap = source[number].get_pixmap(matrix=pdf.Matrix(2.5, 2.5), clip=rect, alpha=False)
        page.insert_image(pdf.Rect(42, y, 42 + rect.width * scale, y + height), pixmap=pixmap)
        y += height + 6


def viewer_html(title, filters, page_count):
    page_url = "/__fresh_maths_pack/page?" + escape(urlencode(filters), quote=True)
    images = "".join(
        f'<img src="{page_url}&amp;number={n}" alt="Practice PDF page {n} of {page_count}" '
        f'loading="{"eager" if n == 1 else "lazy"}" width="595" height="842">'
        for n in range(1, page_count + 1)
    )
    return f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} practice PDF</title>
<style>
html {{ color-scheme: dark; }}
body {{ margin: 0; background: #29292b; color: #fff; font: 14px system-ui, sans-serif; }}
p {{ margin: 0; padding: 10px 14px; text-align: center; }}
img {{ display: block; width: min(100%, 760px); height: auto; aspect-ratio: 595 / 842;
       margin: 0 auto 12px; background: #fff; }}
</style>
<main aria-label="{escape(title, quote=True)} practice PDF">
<p>{page_count} {'page' if page_count == 1 else 'pages'}</p>
{images}
</main></html>""".encode("utf-8")

def serve(directory, port):
    data = json.loads(DATASET.read_text(encoding="utf-8"))
    names = {code: title for skills in data["topics"].values() for code, title, _ in skills}
    # PyMuPDF operators must run in one thread at a time.
    pdf_lock = Lock()

    @lru_cache(maxsize=8)
    def compiled_pack(entries, title, versions):
        return assemble_pack(directory, entries, title)

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(ROOT), **kwargs)

        def do_GET(self):
            url = urlsplit(self.path)
            if url.path == "/__fresh_maths_pack/status":
                return self.send_payload(b'{"enabled":true}', "application/json")
            if url.path not in {"/__fresh_maths_pack/view", "/__fresh_maths_pack/page", "/__fresh_maths_pack/download"}:
                return super().do_GET()
            params = parse_qs(url.query)
            code = params.get("code", [""])[0]
            tier = params.get("tier", ["extended"])[0]
            period = params.get("period", ["all"])[0]
            component = params.get("component", [""])[0]
            if code not in names or tier not in VARIANTS or period not in {"all", "current", "legacy"}:
                return self.send_error(HTTPStatus.BAD_REQUEST, "Invalid concept or filters")
            entries = list(selected_questions(data, code, tier, period, component))
            if not entries:
                return self.send_error(HTTPStatus.NOT_FOUND, "No matching question parts")
            wants_page = url.path == "/__fresh_maths_pack/page"
            page_num = params.get("number", [""])[0]
            if wants_page and not re.fullmatch(r"[1-9][0-9]{0,3}", page_num):
                return self.send_error(HTTPStatus.BAD_REQUEST, "Invalid PDF page number")
            versions = []
            for year, session, variant in {entry[:3] for entry in entries}:
                source = paper_path(directory, year, session, variant)
                if source:
                    versions.append((str(source), source.stat().st_mtime_ns))
            with pdf_lock:
                pack, missing = compiled_pack(tuple(entries), names[code], tuple(sorted(versions)))
                if not missing and url.path != "/__fresh_maths_pack/download":
                    with pdf.open(stream=pack, filetype="pdf") as document:
                        page_count = len(document)
                        if wants_page and int(page_num) <= page_count:
                            page = document[int(page_num) - 1]
                            pixels = page.get_pixmap(matrix=pdf.Matrix(1.6, 1.6), alpha=False)
                            png = pixels.tobytes("png")
            if missing:
                message = "Could not include " + str(len(missing)) + " question part(s):\n" + "\n".join(missing)
                return self.send_payload(message.encode("utf-8"), "text/plain; charset=utf-8", HTTPStatus.UNPROCESSABLE_ENTITY)
            if wants_page:
                if int(page_num) > page_count:
                    return self.send_error(HTTPStatus.NOT_FOUND, "PDF page not found")
                return self.send_payload(png, "image/png")
            if url.path == "/__fresh_maths_pack/view":
                filters = {"code": code, "tier": tier, "period": period, "component": component}
                return self.send_payload(viewer_html(names[code], filters, page_count), "text/html; charset=utf-8")
            slug = re.sub(r"[^a-z0-9]+", "-", names[code].lower()).strip("-")
            return self.send_payload(pack, "application/pdf", filename=f"{slug}-{tier}-past-questions.pdf")

        def send_payload(self, content, mime, status=HTTPStatus.OK, filename=None):
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            if filename:
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.end_headers()
            self.wfile.write(content)

    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        print(f"Fresh practice packs: http://127.0.0.1:{port}/subjects/elements/#frequency", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--papers-dir", type=Path, required=True)
    parser.add_argument("--port", type=int, default=8002)
    args = parser.parse_args()
    folder = args.papers_dir.resolve(strict=True)
    if not folder.is_dir() or folder.is_relative_to(ROOT):
        parser.error("--papers-dir must be a directory outside the website")
    serve(folder, args.port)
