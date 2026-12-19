import argparse
import base64
import json
import sys
from pathlib import Path
from types import SimpleNamespace

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

RESULTS = {"pass", "fail", "skip"}
PRIORITIES = {"blocker": "Fix before launch", "should-fix": "Should fix", "decide": "Client decision"}
ROW_KEYS = {
    "section": {"section"},
    "note": {"note"},
    "test": {"test", "site", "result", "issue", "priority", "owner", "client_note"},
}
EVENT_KEYS = {"event", "trigger", "result", "issue"}
BROWSER_KEYS = {"device", "browser", "result", "issue"}
BRAND_DEFAULTS = {
    "color": "#1F2937",
    "text_color": "#FFFFFF",
    "tint": "#E8ECF2",
    "heading_font": "Arial",
    "body_font": "Arial",
}

wrap = Alignment(wrap_text=True, vertical="top")
center = Alignment(horizontal="center", vertical="top")
bar = Alignment(wrap_text=True, vertical="center")
S = SimpleNamespace()


def fail(message):
    sys.exit(f"build-sheet: {message}")


def check_keys(item, allowed, where):
    extra = set(item) - allowed
    if extra:
        fail(f"{where}: unknown keys {sorted(extra)}")
    result = item.get("result")
    if result is not None and result not in RESULTS:
        fail(f"{where}: result must be one of {sorted(RESULTS)}, not {result!r}")


def row_kind(row, where):
    kinds = [k for k in ROW_KEYS if k in row]
    if len(kinds) != 1:
        fail(f"{where}: a row needs exactly one of section, note, or test")
    check_keys(row, ROW_KEYS[kinds[0]], where)
    if row.get("priority") and row["priority"] not in PRIORITIES:
        fail(f"{where}: priority must be one of {sorted(PRIORITIES)}")
    return kinds[0]


def hex_color(value, where):
    hex_value = str(value).lstrip("#").upper()
    if len(hex_value) != 6 or any(c not in "0123456789ABCDEF" for c in hex_value):
        fail(f"{where} {value!r} is not a #RRGGBB color")
    return hex_value


def apply_brand(spec):
    given = spec.get("brand") or {}
    extra = set(given) - set(BRAND_DEFAULTS)
    if extra:
        fail(f"brand: unknown keys {sorted(extra)}")
    b = {**BRAND_DEFAULTS, **given}
    color = hex_color(b["color"], "brand.color")
    text = hex_color(b["text_color"], "brand.text_color")
    tint = hex_color(b["tint"], "brand.tint")
    heading, body = b["heading_font"], b["body_font"]
    S.base = Font(name=body, size=10)
    S.bold = Font(name=body, size=10, bold=True)
    S.note = Font(name=body, size=10, italic=True, color="555555")
    S.title = Font(name=heading, size=14, bold=True, color=text)
    S.bar_header = Font(name=heading, size=10, bold=True, color=text)
    S.group = Font(name=heading, size=12, bold=True, color=text)
    S.section = Font(name=heading, size=10, bold=True, color=color)
    S.bar_fill = PatternFill("solid", fgColor=color)
    S.section_fill = PatternFill("solid", fgColor=tint)


def title_bar(ws, title, headers, last_col):
    ws.row_dimensions[1].height = 28
    for col in range(1, last_col + 1):
        ws.cell(1, col).fill = S.bar_fill
    set_cell(ws, 1, 2, title, S.title, bar)
    for col, text in headers:
        set_cell(ws, 1, col, text, S.bar_header, bar)


def issue_text(item):
    issue = (item.get("issue") or "").strip()
    if item.get("result") == "skip" and not issue.lower().startswith("not checked"):
        issue = f"Not checked: {issue}" if issue else "Not checked"
    return issue


def ranges(rows):
    out, start, prev = [], None, None
    for r in rows:
        if start is None:
            start = prev = r
        elif r == prev + 1:
            prev = r
        else:
            out.append(f"A{start}:A{prev}" if start != prev else f"A{start}")
            start = prev = r
    if start is not None:
        out.append(f"A{start}:A{prev}" if start != prev else f"A{start}")
    return out


def set_cell(ws, row, col, value, font=None, align=wrap, fill=None, fmt=None):
    cell = ws.cell(row, col, value)
    cell.font = font or S.base
    cell.alignment = align
    if fill:
        cell.fill = fill
    if fmt:
        cell.number_format = fmt
    return cell


def build_testing(wb, spec, internal):
    ws = wb.active
    ws.title = "Testing"
    done = "Pass" if internal else "Done"
    client_notes = not internal and any(
        r.get("client_note") for g in spec["groups"] for r in g["rows"] if "test" in r
    )
    sites = any(r.get("site") for g in spec["groups"] for r in g["rows"] if "test" in r)
    status = 4 if sites else 3
    headers = (["TEST ON"] if sites else []) + ["STATUS", "ISSUES FOUND"]
    widths = [8, 95] + ([14] if sites else []) + [34, 70]
    if internal:
        headers += ["PRIORITY", "OWNER"]
        widths += [20, 16]
    elif client_notes:
        headers += ["CADENCE LABS NOTES"]
        widths += [60]
    last_col = 2 + len(headers)
    for i, width in enumerate(widths):
        ws.column_dimensions[chr(65 + i)].width = width

    heading = spec.get("heading") or f"{spec['client']} Testing"
    if internal:
        heading = f"{heading} (Cadence Labs internal)"
    title_bar(ws, heading, [(3 + i, text) for i, text in enumerate(headers)], last_col)
    set_cell(ws, 2, status, f"Status will autofill ({done}) on check", S.note)
    if internal:
        set_cell(ws, 2, 2, "Checked means the item passed our QA. Unchecked items have the issue, or why it wasn't checked, beside them.", S.note)
        row = 4
    else:
        set_cell(ws, 3, 1, True, S.note, center)
        set_cell(ws, 3, 2, "Example: Home page banner looks right", S.note)
        set_cell(ws, 3, status, f'=IF(A3=TRUE,"{done}","")', S.note, center)
        set_cell(ws, 3, status + 1, "Example of an issue: the second banner button opens the wrong page", S.note)
        row = 5
    ws.freeze_panes = "A2"

    test_rows, summary = [], []
    for g_index, group in enumerate(spec["groups"]):
        header_row = row
        row += 1
        first = last = None
        for r_index, item in enumerate(group["rows"]):
            where = f"groups[{g_index}].rows[{r_index}]"
            kind = row_kind(item, where)
            if kind == "section":
                row += 1
                set_cell(ws, row, 2, item["section"], S.section)
                for col in range(1, last_col + 1):
                    ws.cell(row, col).fill = S.section_fill
                row += 1
            elif kind == "note":
                set_cell(ws, row, 2, item["note"], S.note)
                row += 1
            else:
                checked = internal and item.get("result") == "pass"
                set_cell(ws, row, 1, checked, S.base, center)
                set_cell(ws, row, 2, item["test"])
                if sites:
                    set_cell(ws, row, 3, item.get("site"), S.base, center)
                set_cell(ws, row, status, f'=IF(A{row}=TRUE,"{done}","")', S.base, center)
                set_cell(ws, row, status + 1, issue_text(item) if internal else None)
                if internal:
                    set_cell(ws, row, status + 2, PRIORITIES.get(item.get("priority"), None))
                    set_cell(ws, row, status + 3, item.get("owner"))
                elif client_notes:
                    set_cell(ws, row, status + 2, item.get("client_note"))
                test_rows.append(row)
                first = first or row
                last = row
                row += 1
        if first is None:
            fail(f"groups[{g_index}] ({group['name']}) has no test rows")
        set_cell(ws, header_row, 2, group["name"], S.group)
        span = f"A{first}:A{last}"
        set_cell(
            ws, header_row, status,
            f"=IFERROR(COUNTIF({span},TRUE)/(COUNTIF({span},TRUE)+COUNTIF({span},FALSE)),0)",
            S.group, center, fmt="0%",
        )
        for col in range(1, last_col + 1):
            ws.cell(header_row, col).fill = S.bar_fill
        summary.append(f"{group['name']}: {sum(1 for r in test_rows if first <= r <= last)} test rows")
        row += 1
    return ws.title, test_rows, summary


def build_ga4(wb, spec, internal):
    ga4 = spec.get("ga4")
    if not ga4:
        return None
    ws = wb.create_sheet("GA4")
    done = "Pass"
    for col, width in zip("ABCDE", (8, 46, 56, 30, 60)):
        ws.column_dimensions[col].width = width
    title_bar(ws, "GA4 Event Testing", [(4, "STATUS")] + ([(5, "NOTES")] if internal else []), 4 + internal)
    set_cell(ws, 2, 2, "Event", S.bold)
    set_cell(ws, 2, 3, "Trigger", S.bold)
    set_cell(ws, 2, 4, f"Status will autofill ({done}) on check", S.note)
    note = ga4.get("note") or (
        f"Check each event in GA4 > Admin > DebugView (property {ga4['measurement_id']}) while browsing the site you're testing."
        if ga4.get("measurement_id") else "Check each event in GA4 > Admin > DebugView while browsing the site you're testing."
    )
    set_cell(ws, 3, 2, note, S.note)
    ws.freeze_panes = "A3"
    row, test_rows = 4, []
    for g_index, group in enumerate(ga4.get("groups", [])):
        row += 1
        set_cell(ws, row, 2, group["name"], S.section)
        for col in range(1, 5 + internal):
            ws.cell(row, col).fill = S.section_fill
        row += 1
        for e_index, event in enumerate(group.get("events", [])):
            check_keys(event, EVENT_KEYS, f"ga4.groups[{g_index}].events[{e_index}]")
            set_cell(ws, row, 1, internal and event.get("result") == "pass", S.base, center)
            set_cell(ws, row, 2, event["event"])
            set_cell(ws, row, 3, event.get("trigger"))
            set_cell(ws, row, 4, f'=IF(A{row}=TRUE,"{done}","")', S.base, center)
            if internal:
                set_cell(ws, row, 5, issue_text(event))
            test_rows.append(row)
            row += 1
    return ws.title, test_rows


def build_browsers(wb, spec):
    browsers = spec.get("browsers")
    if not browsers:
        return None
    ws = wb.create_sheet("Cross-browser")
    for col, width in zip("ABCDE", (8, 36, 30, 16, 80)):
        ws.column_dimensions[col].width = width
    title_bar(ws, "Cross-browser Testing", [], 5)
    for col, text in zip((2, 3, 4, 5), ("Device / OS", "Browser", "STATUS", "Notes")):
        set_cell(ws, 2, col, text, S.bold)
    ws.freeze_panes = "A3"
    row, test_rows = 3, []
    for index, item in enumerate(browsers):
        check_keys(item, BROWSER_KEYS, f"browsers[{index}]")
        set_cell(ws, row, 1, item.get("result") == "pass", S.base, center)
        set_cell(ws, row, 2, item["device"])
        set_cell(ws, row, 3, item.get("browser"))
        set_cell(ws, row, 4, f'=IF(A{row}=TRUE,"Pass","")', S.base, center)
        set_cell(ws, row, 5, issue_text(item))
        test_rows.append(row)
        row += 1
    return ws.title, test_rows


def main():
    parser = argparse.ArgumentParser(
        prog="build-sheet",
        description="Build a QA testing sheet (.xlsx) from a JSON spec, plus a .b64 copy for a Drive upload.",
    )
    parser.add_argument("spec", type=Path)
    parser.add_argument("--internal", action="store_true",
                        help="build the internal copy: results, issues, priority, owner, and the Cross-browser tab")
    parser.add_argument("-o", "--output", type=Path, help="output .xlsx path (default: beside the spec, named after the sheet title)")
    args = parser.parse_args()

    try:
        spec = json.loads(args.spec.read_text())
    except (OSError, json.JSONDecodeError) as error:
        fail(f"can't read {args.spec}: {error}")
    if not spec.get("client") or not spec.get("groups"):
        fail("the spec needs a client and at least one group")

    apply_brand(spec)

    if args.internal:
        title = spec.get("internal_title") or f"{spec['client']} Internal QA"
    else:
        title = spec.get("title") or f"{spec['client']} QA Testing Sheet"
    output = args.output or args.spec.with_name(f"{title}.xlsx")

    wb = Workbook()
    tabs = [build_testing(wb, spec, args.internal)]
    ga4 = build_ga4(wb, spec, args.internal)
    if ga4:
        tabs.append((*ga4, []))
    if args.internal:
        browsers = build_browsers(wb, spec)
        if browsers:
            tabs.append((*browsers, []))

    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)
    encoded = base64.b64encode(output.read_bytes()).decode()
    b64_path = output.with_name(output.name + ".b64")
    b64_path.write_text(encoded)

    print(f"title: {title}")
    print(f"xlsx: {output} ({output.stat().st_size} bytes)")
    print(f"base64: {b64_path} ({len(encoded)} chars)")
    if len(encoded) > 40000:
        print("warning: uploads this large are slow through the Drive connector; trim notes or split the sheet")
    for name, rows, summary in tabs:
        print(f"tab {name}: {len(rows)} checkbox rows; column A ranges {', '.join(ranges(rows))}")
        for line in summary:
            print(f"  {line}")


if __name__ == "__main__":
    main()
