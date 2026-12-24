import json
import unittest
from io import BytesIO
from urllib.error import HTTPError
from unittest.mock import patch
import pocket_desk_cli as m
import openai_client as ai


class Tests(unittest.TestCase):
    def setUp(self):
        m.todos.clear()
        m.expenses.clear()
        m.listed = False

    def test_plan(self):
        msgs = [m.make_message("system", "JSON")]
        calls = [("add_todo", dict(task="milk", priority="high")), ("list_todos", {}),
                 ("complete_todo", dict(number=1)), ("missing", {})]
        replies = [json.dumps(dict(type="tool_call_request", tool_name=n, tool_parameters=p))
                   for n,p in calls] + ['{"type":"response_to_human","message":"OK"}']
        with patch.object(m,"call_gpt",side_effect=replies) as model:
            self.assertEqual(m.turn(m.TODO_AGENT,msgs,"test"),"OK")
            self.assertIn("Tool result: Unknown tool: missing", model.call_args.args[0])
            self.assertIn("1. milk (high)", model.call_args.args[0])
            self.assertEqual(m.todos, [])

    def test_limit(self):
        with patch.object(m,"call_gpt",return_value='{"type":"tool_call_request","tool_name":"list_todos","tool_parameters":{}}') as model:
            self.assertIn("stopped",m.turn(m.TODO_AGENT,[m.make_message("system","JSON")],"list"))
            self.assertEqual(model.call_count,5)

    def test_tools(self):
        m.add_todo(dict(task="test",priority="low"))
        self.assertIn("first",m.complete_todo(dict(number=1)))
        self.assertIn("no task",m.complete_todo(dict(number=0)))
        for amount in [0.1,0.2,-1,1.001]:
            m.add_expense(dict(amount=amount,category="Lunch"))
        self.assertEqual(m.get_total({}),"Total: 0.30\nlunch: 0.30")

    def test_api(self):
        with patch.object(ai,"API_KEY","sk-fake"), patch.object(ai,"urlopen") as http:
            http.return_value.__enter__.return_value.read.return_value = json.dumps(
                dict(status="completed",output=[{},dict(content=[dict(type="output_text",text="hello")])]))
            self.assertEqual(ai.call_gpt("Hi"),"hello")
            payload = json.loads(http.call_args.args[0].data)
            self.assertFalse(payload["store"])
            self.assertEqual(payload["model"], "gpt-6-luna")
            self.assertEqual(payload["reasoning"]["effort"], "none")

    def test_json_request_and_error(self):
        body = BytesIO(b'{"error":{"message":"Invalid input sk-fake"}}')
        with patch.object(ai,"API_KEY","sk-fake"), patch.object(ai,"urlopen") as http:
            http.side_effect = HTTPError("url",400,"Bad Request",{},body)
            with self.assertRaisesRegex(RuntimeError,r"400 .*Invalid input \[redacted\]$"):
                ai.call_gpt("Hello",instructions="Reply in JSON")
            messages = json.loads(http.call_args.args[0].data)["input"]
            self.assertEqual(messages[0],dict(role="developer",content="Reply in JSON"))
            self.assertEqual(messages[1],dict(role="user",content="Hello"))
