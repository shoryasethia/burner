"""Run only the peer classifiers against JSON input. No personal logs are loaded."""
import ast
import json
import pathlib
import re
import runpy
import sys

dashboard, ledger = map(pathlib.Path, sys.argv[1:])
source = dashboard / "claude_dashboard.py"
tree = ast.parse(source.read_text(encoding="utf-8"))
# Import only the intent function and its rules to avoid dashboard startup.
nodes = [node for node in tree.body if
         (isinstance(node, ast.FunctionDef) and node.name == "_classify_intent") or
         (isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
          and node.targets[0].id == "_INTENT_RULES")]
scope = {"re": re}
exec(compile(ast.Module(body=nodes, type_ignores=[]), str(source), "exec"), scope)
classify = runpy.run_path(str(ledger / "claude_conversation_viewer/classifier.py"))["classify_turn"]
results = {}
for row in json.load(sys.stdin):
    message = row["prompt"]
    tools = row["tools"]
    results[row["id"]] = {
        "dashboard": scope["_classify_intent"](message),
        "ledger": classify({"user_message": message, "tools": tools})["category"],
        "ledgerPrompt": classify({"user_message": message, "tools": []})["category"],
    }
json.dump(results, sys.stdout)
