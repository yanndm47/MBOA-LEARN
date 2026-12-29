import type { PyodideInterface } from "pyodide";
import type { ExerciseObjective } from "../content/schema";
import type { ExecutionResult } from "./runner";

export async function evaluateCode(
  pyodide: PyodideInterface,
  code: string,
  objectives: ExerciseObjective[] = [],
): Promise<ExecutionResult> {
  pyodide.globals.set("_mboa_code", code);
  pyodide.globals.set("_mboa_objectives", JSON.stringify(objectives));

  try {
    const result = await pyodide.runPythonAsync(`
import ast
import contextlib
import io
import json
import re
import tokenize

_mboa_stdout = io.StringIO()
_mboa_namespace = {"__builtins__": __builtins__}
_mboa_results = []
_mboa_error = None

try:
    with contextlib.redirect_stdout(_mboa_stdout):
        exec(_mboa_code, _mboa_namespace)
except Exception as _mboa_exception:
    _mboa_error = str(_mboa_exception) or type(_mboa_exception).__name__

_mboa_output = _mboa_stdout.getvalue()
_mboa_objective_data = json.loads(_mboa_objectives)
if _mboa_error is None:
    for _mboa_index, _mboa_objective in enumerate(_mboa_objective_data):
        _mboa_test = _mboa_objective["test"]
        _mboa_message = _mboa_test.get("message", "Objectif non atteint.")
        _mboa_passed = False

        if "variable" in _mboa_test:
            _mboa_name = _mboa_test["variable"]
            _mboa_passed = (
                _mboa_name in _mboa_namespace
                and _mboa_namespace[_mboa_name] == _mboa_test.get("attendu")
            )
        elif "sortie" in _mboa_test:
            _mboa_expected_output = str(_mboa_test["sortie"]).strip()
            _mboa_actual_output = _mboa_output.strip()
            _mboa_passed = _mboa_actual_output == _mboa_expected_output
            if not _mboa_passed:
                _mboa_visible_expected = (
                    _mboa_expected_output
                    .replace(" ", "·")
                    .replace("\\t", "⇥")
                    .replace("\\n", "↵")
                    .replace("\\r", "␍")
                )
                _mboa_visible_actual = (
                    _mboa_actual_output
                    .replace(" ", "·")
                    .replace("\\t", "⇥")
                    .replace("\\n", "↵")
                    .replace("\\r", "␍")
                )
                _mboa_message += (
                    " Sortie attendue : "
                    + _mboa_visible_expected
                    + " ; sortie obtenue : "
                    + _mboa_visible_actual
                    + "."
                )
        elif "code_utilise" in _mboa_test:
            _mboa_names = {
                _mboa_node.id
                for _mboa_node in ast.walk(ast.parse(_mboa_code))
                if isinstance(_mboa_node, ast.Name)
            }
            _mboa_passed = set(_mboa_test["code_utilise"]).issubset(_mboa_names)
        elif "commentaire" in _mboa_test:
            _mboa_comments = {
                _mboa_token.string[1:].strip()
                for _mboa_token in tokenize.generate_tokens(
                    io.StringIO(_mboa_code).readline
                )
                if _mboa_token.type == tokenize.COMMENT
            }
            _mboa_passed = _mboa_test["commentaire"] in _mboa_comments
        elif "appel" in _mboa_test:
            _mboa_passed = any(
                isinstance(_mboa_node, ast.Call)
                and isinstance(_mboa_node.func, ast.Name)
                and _mboa_node.func.id == _mboa_test["appel"]
                for _mboa_node in ast.walk(ast.parse(_mboa_code))
            )
        elif "operateur" in _mboa_test:
            _mboa_operator_type = {
                "+": ast.Add,
                "*": ast.Mult,
            }.get(_mboa_test["operateur"])
            _mboa_passed = (
                _mboa_operator_type is not None
                and any(
                    isinstance(_mboa_node, ast.BinOp)
                    and isinstance(_mboa_node.op, _mboa_operator_type)
                    for _mboa_node in ast.walk(ast.parse(_mboa_code))
                )
            )
        elif "notation_scientifique" in _mboa_test:
            _mboa_expected_notation = _mboa_test["notation_scientifique"].casefold()
            _mboa_passed = any(
                _mboa_token.type == tokenize.NUMBER
                and _mboa_token.string.casefold() == _mboa_expected_notation
                and re.fullmatch(
                    r"(?:\\d+(?:\\.\\d*)?|\\.\\d+)[eE][+-]?\\d+",
                    _mboa_token.string,
                )
                is not None
                for _mboa_token in tokenize.generate_tokens(
                    io.StringIO(_mboa_code).readline
                )
            )
        elif "print_option" in _mboa_test:
            _mboa_print_option = _mboa_test["print_option"]
            _mboa_print_calls = [
                _mboa_node
                for _mboa_node in ast.walk(ast.parse(_mboa_code))
                if isinstance(_mboa_node, ast.Call)
                and isinstance(_mboa_node.func, ast.Name)
                and _mboa_node.func.id == "print"
            ]
            _mboa_passed = any(
                _mboa_keyword.arg == _mboa_print_option["nom"]
                and isinstance(_mboa_keyword.value, ast.Constant)
                and _mboa_keyword.value.value == _mboa_print_option["valeur"]
                for _mboa_call in _mboa_print_calls
                for _mboa_keyword in _mboa_call.keywords
            )
        elif "f_string" in _mboa_test:
            _mboa_print_calls = [
                _mboa_node
                for _mboa_node in ast.walk(ast.parse(_mboa_code))
                if isinstance(_mboa_node, ast.Call)
                and isinstance(_mboa_node.func, ast.Name)
                and _mboa_node.func.id == "print"
            ]
            _mboa_passed = any(
                isinstance(_mboa_node, ast.JoinedStr)
                and any(
                    isinstance(_mboa_part, ast.FormattedValue)
                    for _mboa_part in ast.walk(_mboa_node)
                )
                for _mboa_call in _mboa_print_calls
                for _mboa_argument in _mboa_call.args
                for _mboa_node in ast.walk(_mboa_argument)
            )
        elif "format_spec" in _mboa_test:
            _mboa_print_calls = [
                _mboa_node
                for _mboa_node in ast.walk(ast.parse(_mboa_code))
                if isinstance(_mboa_node, ast.Call)
                and isinstance(_mboa_node.func, ast.Name)
                and _mboa_node.func.id == "print"
            ]
            _mboa_passed = any(
                isinstance(_mboa_node.format_spec, ast.JoinedStr)
                and all(
                    isinstance(_mboa_part, ast.Constant)
                    and isinstance(_mboa_part.value, str)
                    for _mboa_part in _mboa_node.format_spec.values
                )
                and "".join(
                    _mboa_part.value for _mboa_part in _mboa_node.format_spec.values
                )
                == _mboa_test["format_spec"]
                for _mboa_call in _mboa_print_calls
                for _mboa_argument in _mboa_call.args
                for _mboa_node in ast.walk(_mboa_argument)
                if isinstance(_mboa_node, ast.FormattedValue)
                and _mboa_node.format_spec is not None
            )

        _mboa_results.append({
            "id": _mboa_objective.get("id", str(_mboa_index + 1)),
            "text": _mboa_objective["texte"],
            "passed": _mboa_passed,
            "message": "Objectif réussi." if _mboa_passed else _mboa_message,
        })

json.dumps({
    "output": _mboa_output,
    "error": _mboa_error,
    "objectives": _mboa_results,
})
`);

    return JSON.parse(String(result)) as ExecutionResult;
  } catch (error) {
    return {
      output: "",
      error: error instanceof Error ? error.message : String(error),
      objectives: [],
    };
  } finally {
    pyodide.globals.delete("_mboa_code");
    pyodide.globals.delete("_mboa_objectives");
  }
}
