"""Small OpenAI Responses API client using the Python standard library."""
import json
import os
import re
from getpass import getpass
from urllib.error import HTTPError
from urllib.request import Request, urlopen

API_KEY = os.getenv("OPENAI_API_KEY")


def call_gpt(prompt, *, instructions=None):
    global API_KEY
    if not API_KEY:
        API_KEY = getpass("OpenAI API key (hidden): ").strip()
    if not API_KEY.startswith("sk-") or not API_KEY.isprintable() or not API_KEY.isascii():
        API_KEY = None
        raise ValueError("Enter an OpenAI secret key starting with sk-.")
    body = dict(model="gpt-6-luna", input=prompt, store=False,
                reasoning={"effort": "none"}, max_output_tokens=1200)
    if instructions:
        body["input"] = [{"role": "developer", "content": instructions},
                         {"role": "user", "content": prompt}]
        body["text"] = {"format": {"type": "json_object"}}
    request = Request("https://api.openai.com/v1/responses",
                      data=json.dumps(body).encode(),
                      headers={"Authorization": "Bearer " + API_KEY,
                               "Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=60) as response:
            data = json.load(response)
    except HTTPError as error:
        if error.code == 400:
            try:
                detail = json.load(error)["error"]["message"]
            except (ValueError, KeyError, TypeError):
                detail = None
            if not isinstance(detail, str) or not detail.strip():
                detail = "Request rejected. Try restarting the session."
            detail = re.sub(r"sk-[\w-]+", "[redacted]", detail.replace(API_KEY, "[redacted]"), flags=re.I)
            safe = "".join(c for c in detail if c.isprintable())[:400]
            raise RuntimeError("OpenAI HTTP 400 - " + safe) from None
        if error.code == 401:
            API_KEY = None
        raise RuntimeError(f"OpenAI HTTP {error.code}. Check key, access and quota.") from None
    answer = "".join(part["text"] for item in data.get("output", [])
                     for part in item.get("content", []) if part["type"] == "output_text")
    if data.get("status") != "completed" or not answer:
        raise ValueError("No complete answer. Try a shorter message.")
    return answer
