"""Exercise the release binary with legacy and modern MCP requests. Standard library only."""
import base64
import json
from pathlib import Path
import struct
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
MODERN = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientInfo": {"name": "lukis-test", "version": "1"},
    "io.modelcontextprotocol/clientCapabilities": {},
}
STORY = "K17-ms-story"


def run(folder):
    proc = subprocess.Popen(
        [ROOT / "target/release/lukis", "mcp", "--workspace", folder],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8",
    )
    seq = 0

    def send(req):
        proc.stdin.write((req if isinstance(req, str) else json.dumps(req)) + "\n")
        proc.stdin.flush()

    def rpc(method, params=None, err=None):
        nonlocal seq
        seq += 1
        send({"jsonrpc": "2.0", "id": seq, "method": method, "params": params or {}})
        answer = json.loads(proc.stdout.readline())
        assert answer["id"] == seq and answer["jsonrpc"] == "2.0", answer
        if err is not None:
            assert answer["error"]["code"] == err, answer
            return answer["error"]
        return answer["result"]

    def call(name, fail=False, **args):
        got = rpc("tools/call", {"name": "lukis_" + name, "arguments": args})
        assert got["isError"] == fail, got["content"][0]
        if not fail:
            assert got["structuredContent"] == json.loads(got["content"][0]["text"])
            return got["structuredContent"]
        return got["content"][0]["text"]

    try:
        send("{")
        assert json.loads(proc.stdout.readline())["error"]["code"] == -32700
        send("x" * 140000)
        assert json.loads(proc.stdout.readline())["error"]["code"] == -32600
        discover = rpc("server/discover", {"_meta": MODERN})
        assert discover["supportedVersions"] == ["2026-07-28"]
        assert discover["resultType"] == "complete"
        invalid = dict(MODERN)
        invalid["io.modelcontextprotocol/protocolVersion"] = "9999-99-99"
        rpc("tools/list", {"_meta": invalid}, -32022)
        assert len(rpc("tools/list", {"_meta": MODERN})["tools"]) == 4
        rpc("tools/list", err=-32600)
        init = rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                  "clientInfo": {"name": "lukis-test", "version": "1"}})
        assert init["protocolVersion"] == "2025-06-18"
        send({"jsonrpc": "2.0", "method": "notifications/initialized"})
        send({"jsonrpc": "2.0", "method": "tools/call", "params": {
            "name": "lukis_save_copy", "arguments": {"output": "ignored.lukis"}}})
        assert rpc("ping") == {}
        assert [x["annotations"]["readOnlyHint"] for x in rpc("tools/list")["tools"]] == [True, True, False, False]
        rpc("tools/call", {"name": "missing_tool"}, -32602)
        inspect = call("inspect", design=STORY)
        assert inspect["designs"] == 180 and inspect["linked"]["price_myr"] == "12.90"
        assert len(inspect["product_codes"]) == 30
        changes = {"price_myr": "10.90", "layer": "title", "y": 234}
        args = {"design": STORY, "changes": changes}
        preview = rpc("tools/call", {"_meta": MODERN, "name": "lukis_preview", "arguments": args})
        assert preview["resultType"] == "complete"
        image = preview["content"][1]
        png = base64.b64decode(image["data"], validate=True)
        assert image["mimeType"] == "image/png" and len(png) < 1024 * 1024
        assert struct.unpack(">II", png[16:24]) == (360, 640)
        assert list(folder.iterdir()) == []

        original = folder / "original.lukis"
        call("save_copy", design=STORY, changes={"layer": "title", "y": 234}, output=original.name)
        project = json.loads(original.read_bytes())
        project["approved"] = {f"K{i:02}-{lang}-{size}": True for i in range(1, 31)
                               for lang in ("en", "ms") for size in ("square", "portrait", "story")}
        project["guides"] = {STORY: {"x": [5], "y": [18]}}
        project["scenes"][STORY]["layers"][2]["label"] = "Manually adjusted"
        original.write_text(json.dumps(project))
        before = original.read_bytes()
        copy = folder / "review.lukis"
        saved = call("save_copy", source=original.name, output=copy.name, **args)
        assert saved["changed"] == preview["structuredContent"]["changed"]
        assert saved["unchanged"] == 174 and len(saved["approvals_cleared"]) == 6
        after = json.loads(copy.read_bytes())
        assert after["mcpChanges"] == saved["changed"]
        assert after["mcpSource"] == original.name
        assert len(after["approved"]) == 174 and after["guides"] == project["guides"]
        assert after["scenes"][STORY]["layers"][2]["label"] == "Manually adjusted"
        assert original.read_bytes() == before
        reopened = call("inspect", source=copy.name)
        assert reopened["design"] == STORY and reopened["layers"][2]["y"] == 234
        assert reopened["linked"]["price_myr"] == "10.90"
        assert not call("preview", source=copy.name, **args)["changed"]
        assert not call("preview", design=STORY, changes={"layer": "title", "y": 206})["changed"]
        assert len(call("preview", design=STORY, changes={"title": "Kopi"})["changed"]) == 3
        assert call("preview", design=STORY, changes={"bg": "#fefefe"})["changed"] == [STORY]
        call("export", source=copy.name, output="B.png")
        call("export", source=copy.name, output="B.svg")
        assert struct.unpack(">II", (folder / "B.png").read_bytes()[16:24]) == (1080, 1920)
        assert 'data-price="10.90"' in (folder / "B.svg").read_text()

        csv = folder / "shelf.csv"
        csv.write_bytes((ROOT / "fixtures/products.csv").read_bytes().replace(b"K17,", b"MY-K17,"))
        assert call("inspect", source=csv.name, design="MY-K17-ms-story")["designs"] == 180
        board = dict(project["products"][16], sku="extra", independent=True, lang="ms", size="story")
        extra = "extra-ms-story"
        project["boards"] = [board]
        project["scenes"][extra] = dict(project["scenes"][STORY], sku="extra")
        (folder / "boards.lukis").write_text(json.dumps(project))
        assert call("inspect", source="boards.lukis")["board_ids"] == [extra]
        call("preview", True, source="boards.lukis", design=extra, changes={"price_myr": "10.90"})
        standalone = call("save_copy", source="boards.lukis", output="extra.lukis",
                          design=extra, changes={"layer": "title", "text": "Sunrise"})
        assert standalone["changed"] == [extra] and standalone["unchanged"] == 180
        assert call("inspect", source="extra.lukis")["layers"][2]["text"] == "Sunrise"
        project["scenes"][STORY]["layers"][2]["locked"] = True
        (folder / "locked.lukis").write_text(json.dumps(project))
        call("preview", True, source="locked.lukis", **args)
        for patch in [{"price_myr": "na"}, {"unknown": 1}, {"x": 0}, {"layer": "missing"},
                      {"layer": "price", "text": "bad"}, {"layer": "art", "text": "bad"},
                      {"layer": "title", "x": 100000}, {"bg": "red"}]:
            call("preview", True, changes=patch)
        bad = {"layer": "title", "y": -1}
        assert call("preview", design=STORY, changes=bad)["text_overflow"] == [STORY]
        call("save_copy", True, design=STORY, changes=bad, output="overflow.lukis")
        call("inspect", True, output="ignored.lukis")
        call("inspect", True, design="unknown")
        call("preview", True, output="ignored.lukis")
        call("save_copy", True, output=original.name)
        call("save_copy", True, output="a.svg")
        call("export", True, output="a.lukis")
        call("export", True, output="../escape.png")
        assert original.read_bytes() == before
        assert not (folder / "overflow.lukis").exists()
        outside = folder.parent / "outside.lukis"
        outside.write_bytes(before)
        (folder / "alias.lukis").symlink_to(outside)
        for source in ["alias.lukis", "../outside.lukis", str(outside), ".hidden.lukis", "a.txt"]:
            call("inspect", True, source=source)
        call("save_copy", True, output="alias.lukis")
        assert outside.read_bytes() == before
        print(json.dumps({"requests": seq, "result": "passed", "preview_bytes": len(png),
                          "changed": saved["changed"], "unchanged": saved["unchanged"],
                          "preserved_approvals": len(after["approved"])}))
    finally:
        proc.stdin.close()
        assert proc.wait(timeout=10) == 0


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as tmp:
        workspace = Path(tmp) / "designs"
        workspace.mkdir()
        run(workspace)
