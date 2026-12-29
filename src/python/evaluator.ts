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

class _MboaCappedOutput(io.StringIO):
    limit = 20000

    def __init__(self):
        super().__init__()
        self.truncated = False

    def write(self, text):
        remaining = self.limit - self.tell()
        if remaining <= 0:
            self.truncated = True
        else:
            super().write(text[:remaining])
            if len(text) > remaining:
                self.truncated = True
        return len(text)

    def getvalue(self):
        value = super().getvalue()
        if self.truncated:
            return value + "\\n[Sortie tronquée : limite de 20 000 caractères atteinte.]\\n"
        return value

_mboa_stdout = _MboaCappedOutput()
_mboa_namespace = {"__builtins__": __builtins__}
_mboa_results = []
_mboa_error = None
_mboa_objective_data = json.loads(_mboa_objectives)
_mboa_loop_counts = {}

def _mboa_record_loop(loop_id):
    _mboa_loop_counts[loop_id] = _mboa_loop_counts.get(loop_id, 0) + 1

class _MboaLoopInstrumenter(ast.NodeTransformer):
    def __init__(self):
        self.next_id = 0

    def _instrument(self, node):
        self.generic_visit(node)
        loop_id = self.next_id
        self.next_id += 1
        node._mboa_loop_id = loop_id
        record_call = ast.Expr(
            value=ast.Call(
                func=ast.Name(id="_mboa_record_loop", ctx=ast.Load()),
                args=[ast.Constant(value=loop_id)],
                keywords=[],
            )
        )
        node.body.insert(0, ast.copy_location(record_call, node.body[0]))
        return node

    def visit_For(self, node):
        return self._instrument(node)

    def visit_While(self, node):
        return self._instrument(node)

def _mboa_decode_expected(value):
    if isinstance(value, list):
        return [_mboa_decode_expected(item) for item in value]
    if (
        isinstance(value, dict)
        and set(value) == {"type", "valeur"}
        and value["type"] == "float"
    ):
        return float(value["valeur"])
    return value

def _mboa_lists_equal(actual, expected):
    if type(actual) is not type(expected):
        return False
    if type(actual) is list:
        return (
            len(actual) == len(expected)
            and all(
                _mboa_lists_equal(actual_item, expected_item)
                for actual_item, expected_item in zip(actual, expected)
            )
        )
    return actual == expected

def _mboa_target_contains_name(target, name):
    if isinstance(target, ast.Name):
        return target.id == name
    if isinstance(target, (ast.Tuple, ast.List)):
        return any(_mboa_target_contains_name(item, name) for item in target.elts)
    return False

def _mboa_assignment_targets(statement, name):
    if isinstance(statement, ast.Assign):
        targets = statement.targets
    elif isinstance(statement, (ast.AnnAssign, ast.AugAssign)):
        targets = [statement.target]
    else:
        return False
    return any(_mboa_target_contains_name(target, name) for target in targets)

def _mboa_last_assignment(tree, name):
    found = False
    value = None
    for statement in tree.body:
        if _mboa_assignment_targets(statement, name):
            found = True
            value = (
                statement.value
                if isinstance(statement, (ast.Assign, ast.AnnAssign))
                else None
            )
    return found, value

def _mboa_loop_type(loop_type):
    return ast.For if loop_type == "for" else ast.While

def _mboa_loop_contains(loop, node):
    return any(
        candidate is node
        for statement in loop.body
        for candidate in ast.walk(statement)
    )

def _mboa_last_assignment_in_loop(tree, name):
    assignments = [
        node
        for node in ast.walk(tree)
        if _mboa_assignment_targets(node, name)
    ]
    if not assignments:
        return None, []
    last_assignment = max(
        assignments,
        key=lambda node: (node.lineno, node.col_offset),
    )
    containing_loops = [
        node
        for node in ast.walk(tree)
        if isinstance(node, (ast.For, ast.While))
        and _mboa_loop_contains(node, last_assignment)
    ]
    return last_assignment, containing_loops

def _mboa_has_name(node, name):
    return any(
        isinstance(candidate, ast.Name) and candidate.id == name
        for candidate in ast.walk(node)
    )

def _mboa_operation_matches(statement, loop_test):
    variable = loop_test["variable"]
    operation = loop_test["operation"]
    operation_type = ast.Add if operation == "+" else ast.Mult
    source = loop_test.get("source")
    if isinstance(statement, ast.AugAssign):
        if not (
            _mboa_assignment_targets(statement, variable)
            and isinstance(statement.op, operation_type)
        ):
            return False
        if source is not None:
            return _mboa_has_name(statement.value, source)
        neutral_value = 0 if operation == "+" else 1
        return not (
            isinstance(statement.value, ast.Constant)
            and statement.value.value == neutral_value
        )
    if not isinstance(statement, (ast.Assign, ast.AnnAssign)):
        return False
    if not _mboa_assignment_targets(statement, variable):
        return False
    value = statement.value
    if value is None:
        return False
    return any(
        isinstance(node, ast.BinOp)
        and isinstance(node.op, operation_type)
        and (
            not loop_test.get("cumul", False)
            or _mboa_has_name(node, variable)
        )
        and (source is None or _mboa_has_name(node, source))
        and (
            source is not None
            or not (
                isinstance(node.left, ast.Constant)
                and node.left.value == (0 if operation == "+" else 1)
                or isinstance(node.right, ast.Constant)
                and node.right.value == (0 if operation == "+" else 1)
            )
        )
        for node in ast.walk(value)
    )

def _mboa_loop_action_matches(loop, tree, loop_test, loop_counts):
    if loop_counts.get(getattr(loop, "_mboa_loop_id", -1), 0) == 0:
        return False
    if "appel" in loop_test:
        return any(
            isinstance(node, ast.Call)
            and (
                isinstance(node.func, ast.Name)
                and node.func.id == loop_test["appel"]
                or isinstance(node.func, ast.Attribute)
                and node.func.attr == loop_test["appel"]
            )
            for statement in loop.body
            for node in ast.walk(statement)
        )
    assignment, containing_loops = _mboa_last_assignment_in_loop(
        tree,
        loop_test["variable"],
    )
    return (
        assignment is not None
        and loop in containing_loops
        and _mboa_operation_matches(assignment, loop_test)
    )

def _mboa_nested_loop_action_matches(loop, tree, loop_test, loop_counts, depth):
    if not isinstance(loop, _mboa_loop_type(loop_test["type"])):
        return False
    if depth == 1:
        return _mboa_loop_action_matches(loop, tree, loop_test, loop_counts)
    return any(
        _mboa_nested_loop_action_matches(
            candidate,
            tree,
            loop_test,
            loop_counts,
            depth - 1,
        )
        for statement in loop.body
        for candidate in ast.walk(statement)
        if isinstance(candidate, (ast.For, ast.While))
    )

def _mboa_dans_boucle(tree, loop_test, loop_counts):
    depth = loop_test.get("niveau", 1)
    return any(
        _mboa_nested_loop_action_matches(node, tree, loop_test, loop_counts, depth)
        for node in ast.walk(tree)
        if isinstance(node, _mboa_loop_type(loop_test["type"]))
    )

def _mboa_is_source_slice(value, source, full_copy=False):
    if not (
        isinstance(value, ast.Subscript)
        and isinstance(value.value, ast.Name)
        and value.value.id == source
        and isinstance(value.slice, ast.Slice)
    ):
        return False
    return not full_copy or (
        value.slice.lower is None
        and value.slice.upper is None
        and value.slice.step is None
    )

def _mboa_is_independent_copy(value, source):
    if _mboa_is_source_slice(value, source, full_copy=True):
        return True
    if not isinstance(value, ast.Call) or value.keywords:
        return False
    if (
        isinstance(value.func, ast.Name)
        and value.func.id == "list"
        and len(value.args) == 1
        and isinstance(value.args[0], ast.Name)
        and value.args[0].id == source
    ):
        return True
    return (
        isinstance(value.func, ast.Attribute)
        and value.func.attr == "copy"
        and isinstance(value.func.value, ast.Name)
        and value.func.value.id == source
        and not value.args
    )

try:
    _mboa_tree = ast.parse(_mboa_code)
    _mboa_has_loop_tests = any(
        "dans_boucle" in objective["test"]
        for objective in _mboa_objective_data
    )
    if _mboa_has_loop_tests:
        _mboa_namespace["_mboa_record_loop"] = _mboa_record_loop
        _mboa_tree = _MboaLoopInstrumenter().visit(_mboa_tree)
        ast.fix_missing_locations(_mboa_tree)
    with contextlib.redirect_stdout(_mboa_stdout):
        exec(compile(_mboa_tree, "<mboa-exercice>", "exec"), _mboa_namespace)
except Exception as _mboa_exception:
    _mboa_error = str(_mboa_exception) or type(_mboa_exception).__name__

_mboa_output = _mboa_stdout.getvalue()
_mboa_truncated = _mboa_stdout.truncated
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
        elif "liste_exacte" in _mboa_test:
            _mboa_list_test = _mboa_test["liste_exacte"]
            _mboa_name = _mboa_list_test["variable"]
            _mboa_expected_list = _mboa_decode_expected(_mboa_list_test["attendu"])
            _mboa_passed = (
                _mboa_name in _mboa_namespace
                and type(_mboa_expected_list) is list
                and _mboa_lists_equal(
                    _mboa_namespace[_mboa_name],
                    _mboa_expected_list,
                )
            )
        elif "sortie" in _mboa_test:
            _mboa_expected_output = str(_mboa_test["sortie"]).strip()
            _mboa_actual_output = _mboa_output.strip()
            _mboa_passed = (
                not _mboa_truncated
                and _mboa_actual_output == _mboa_expected_output
            )
            if not _mboa_passed:
                if _mboa_truncated:
                    _mboa_message += " La sortie a été tronquée."
                else:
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
                for _mboa_node in ast.walk(_mboa_tree)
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
                for _mboa_node in ast.walk(_mboa_tree)
            )
        elif "tranche" in _mboa_test:
            _mboa_slice_test = _mboa_test["tranche"]
            _mboa_found, _mboa_value = _mboa_last_assignment(
                _mboa_tree,
                _mboa_slice_test["variable"],
            )
            _mboa_passed = (
                _mboa_found
                and _mboa_is_source_slice(
                    _mboa_value,
                    _mboa_slice_test["source"],
                )
            )
        elif "copie_liste" in _mboa_test:
            _mboa_copy_test = _mboa_test["copie_liste"]
            _mboa_variable = _mboa_copy_test["variable"]
            _mboa_source = _mboa_copy_test["source"]
            _mboa_found, _mboa_value = _mboa_last_assignment(
                _mboa_tree,
                _mboa_variable,
            )
            _mboa_passed = (
                _mboa_found
                and _mboa_is_independent_copy(_mboa_value, _mboa_source)
                and _mboa_variable in _mboa_namespace
                and _mboa_source in _mboa_namespace
                and type(_mboa_namespace[_mboa_variable]) is list
                and type(_mboa_namespace[_mboa_source]) is list
                and _mboa_namespace[_mboa_variable] is not _mboa_namespace[_mboa_source]
            )
        elif "dans_boucle" in _mboa_test:
            _mboa_passed = _mboa_dans_boucle(
                _mboa_tree,
                _mboa_test["dans_boucle"],
                _mboa_loop_counts,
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
                    for _mboa_node in ast.walk(_mboa_tree)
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
                for _mboa_node in ast.walk(_mboa_tree)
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
                for _mboa_node in ast.walk(_mboa_tree)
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
                for _mboa_node in ast.walk(_mboa_tree)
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
